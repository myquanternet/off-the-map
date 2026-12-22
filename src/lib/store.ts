import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, head, put } from "@vercel/blob";
import { hashToken } from "./ids";
import type {
  Attempt,
  Card,
  Game,
  Invite,
  Player,
  Prediction,
  Question,
} from "./types";

export type PlayerRecord = Player & {
  tokenHash: string;
  createdAt: string;
};

export type ScoreRow = {
  gameId: string;
  playerId: string;
  points: number;
};

export type ScoreEvent = {
  id: string;
  gameId: string;
  playerId: string;
  delta: number;
  reason: string;
  cardId: string | null;
  createdAt: string;
};

export type SurpriseClaim = {
  gameId: string;
  questionId: string;
  playerId: string;
};

export type JokerPlay = {
  id: string;
  gameId: string;
  questionId: string;
  playerId: string;
  success: boolean;
  scoreBefore: number;
  scoreAfter: number;
  createdAt: string;
};

export type RateLimitRow = {
  key: string;
  windowStart: string;
  count: number;
};

export type GameState = {
  revision: number;
  players: PlayerRecord[];
  games: Game[];
  questions: Question[];
  predictions: Prediction[];
  cards: Card[];
  attempts: Attempt[];
  invites: Invite[];
  scores: ScoreRow[];
  scoreEvents: ScoreEvent[];
  surpriseClaims: SurpriseClaim[];
  jokerPlays: JokerPlay[];
  rateLimits: RateLimitRow[];
};

const STATE_PATH = "off-the-map/state.json";
const LOCAL_FILE = path.join(process.cwd(), ".data", "state.json");

type Snapshot = { state: GameState; etag: string | null };

const cache = globalThis as unknown as {
  otmMemory?: GameState;
  otmQueue?: Promise<unknown>;
  otmBlobAccess?: "public" | "private";
};

function blobToken(): string {
  return process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
}

function shouldUseMemory(): boolean {
  return process.env.NODE_ENV === "test" || process.env.OFF_THE_MAP_STORE === "memory";
}

function preferredAccess(): "public" | "private" {
  return process.env.BLOB_ACCESS?.trim() === "public" ? "public" : "private";
}

export function emptyState(): GameState {
  return {
    revision: 0,
    players: [],
    games: [],
    questions: [],
    predictions: [],
    cards: [],
    attempts: [],
    invites: [],
    scores: [],
    scoreEvents: [],
    surpriseClaims: [],
    jokerPlays: [],
    rateLimits: [],
  };
}

export function createSeedState(): GameState {
  const now = "2026-12-22T12:00:00.000Z";
  const state = emptyState();
  state.players = [
    { id: "seed_noa", name: "נועה", color: "#e85d4c", tokenHash: hashToken("seed-locked-seed_noa"), createdAt: now },
    { id: "seed_yoav", name: "יואב", color: "#f0b429", tokenHash: hashToken("seed-locked-seed_yoav"), createdAt: now },
    { id: "seed_maya", name: "מאיה", color: "#3cb371", tokenHash: hashToken("seed-locked-seed_maya"), createdAt: now },
  ];
  const opening = "איזו אנושות אנחנו רוצים להיות בעידן ה-ASI?";
  state.games.push({
    id: "game_seed_asi",
    openingQuestion: opening,
    createdBy: "seed_noa",
    createdAt: now,
    version: 4,
  });
  addQuestion(state, "q_seed_root", "game_seed_asi", null, opening, now, [
    "אנושות שמשתמשת בבינה כדי לשפר את החיים",
    "אנושות שנשארת בשליטה על הטכנולוגיה",
    "אנושות ששומרת על ערכים אנושיים",
    "אנושות שמשקיעה בחינוך",
    "אנושות שמונעת ריכוז כוח",
    "אנושות שעובדת פחות",
    "אנושות שמאריכה חיים",
    "אנושות שחיה בשלום",
    "אנושות שחוקרת את החלל",
    "אנושות ששומרת על פרטיות",
  ]);
  state.cards.push({
    id: "c_seed_1",
    gameId: "game_seed_asi",
    questionId: "q_seed_root",
    playerId: "seed_noa",
    text: "אנושות ששומרת על סקרנות גם כשהמכונות יודעות יותר",
    justification: "התשובה לא הופיעה ברשימת התחזיות, ולכן היא פותחת כיוון חדש.",
    source: "answer",
    predictionId: null,
    opensQuestionId: "q_seed_2",
    usedJoker: false,
    removed: false,
    continuationAwarded: true,
    createdAt: now,
  });
  addQuestion(state, "q_seed_2", "game_seed_asi", "c_seed_1", "איך סקרנות נשארת חיה כשהידע כבר לא נדיר?", now, [
    "שואלים שאלות חדשות כל הזמן",
    "לומדים גם בלי צורך מעשי",
    "משאירים מקום לטעות ולניסוי",
    "מחנכים ילדים לשאול",
    "שומרים על מחקר חופשי",
    "יוצרים טקסים של גילוי",
    "מעודדים ויכוח פתוח",
    "נותנים זמן פנוי למחשבה",
    "מתעדים כישלונות כחלק מהלמידה",
    "מחברים בין תחומים רחוקים",
  ]);
  state.cards.push({
    id: "c_seed_2",
    gameId: "game_seed_asi",
    questionId: "q_seed_2",
    playerId: "seed_yoav",
    text: "סקרנות נשארת כשאנשים עדיין אחראים על השאלות עצמן",
    justification: "התשובה מדגישה אחריות על השאלה, ולא רק על הידע, ולכן היא מחוץ למפה.",
    source: "answer",
    predictionId: null,
    opensQuestionId: "q_seed_3",
    usedJoker: true,
    removed: false,
    continuationAwarded: false,
    createdAt: now,
  });
  addQuestion(state, "q_seed_3", "game_seed_asi", "c_seed_2", "מה נשאר בידי אדם כשהוא עדיין בוחר את השאלות?", now, [
    "האחריות על ההשלכות",
    "הבחירה במה חשוב",
    "היכולת לשנות כיוון",
    "הקשר בין אנשים",
    "השיפוט המוסרי",
    "הזיכרון המשותף",
    "האומץ לסרב",
    "הדמיון",
    "הטיפול באחרים",
    "המשמעות של המאמץ",
  ]);
  state.cards.push({
    id: "c_seed_3",
    gameId: "game_seed_asi",
    questionId: "q_seed_root",
    playerId: "seed_maya",
    text: "אנושות שמודדת הצלחה לפי איכות הקשב בין אנשים",
    justification: "התשובה מציעה מדד חדש להצלחה, ולכן היא לא הייתה ברשימה.",
    source: "answer",
    predictionId: null,
    opensQuestionId: "q_seed_4",
    usedJoker: false,
    removed: false,
    continuationAwarded: false,
    createdAt: now,
  });
  addQuestion(state, "q_seed_4", "game_seed_asi", "c_seed_3", "איך נראה קשב בין אנשים כשהמסכים כבר לא גונבים אותו?", now, [
    "שיחות בלי הפרעה",
    "זמן משותף בלי מטרה",
    "הקשבה בלי לתקן מיד",
    "נוכחות בגוף ובמקום",
    "פחות התראות",
    "ארוחות משותפות",
    "משחק בלי תיעוד",
    "שקט מוסכם",
    "עזרה בלי פרסום",
    "זיכרון של פרטים קטנים",
  ]);
  state.scores.push(
    { gameId: "game_seed_asi", playerId: "seed_noa", points: 3 },
    { gameId: "game_seed_asi", playerId: "seed_yoav", points: 4 },
    { gameId: "game_seed_asi", playerId: "seed_maya", points: 1 },
  );
  state.surpriseClaims.push(
    { gameId: "game_seed_asi", questionId: "q_seed_root", playerId: "seed_noa" },
    { gameId: "game_seed_asi", questionId: "q_seed_2", playerId: "seed_yoav" },
    { gameId: "game_seed_asi", questionId: "q_seed_root", playerId: "seed_maya" },
  );
  state.invites.push({
    id: "inv_seed_1",
    gameId: "game_seed_asi",
    questionId: "q_seed_4",
    inviterId: "seed_maya",
    token: "seedinviteopen",
    status: "open",
    inviteeId: null,
    createdAt: now,
  });
  state.attempts.push({
    id: "att_seed_reject",
    gameId: "game_seed_asi",
    questionId: "q_seed_root",
    playerId: "seed_yoav",
    text: "אנושות ששומרת על ערכים אנושיים",
    outcome: "predicted",
    justification: "התשובה תואמת תחזית גלויה.",
    matchedPredictionId: "q_seed_root_p2",
    matchedCardId: null,
    counted: true,
    usedJoker: false,
    inviteId: null,
    createdAt: now,
  });
  state.revision = 1;
  return state;
}

function addQuestion(
  state: GameState,
  id: string,
  gameId: string,
  parentCardId: string | null,
  text: string,
  createdAt: string,
  predictions: string[],
): void {
  state.questions.push({ id, gameId, parentCardId, text, createdAt });
  predictions.forEach((prediction, idx) => {
    state.predictions.push({
      id: `${id}_p${idx}`,
      questionId: id,
      idx,
      text: prediction,
      hidden: idx >= 5,
      revealed: false,
      takenCardId: null,
    });
  });
}

function ensureSeeded(state: GameState): GameState {
  if (state.games.length > 0) return state;
  return createSeedState();
}

async function readBlob(): Promise<Snapshot> {
  const accessOrder: Array<"public" | "private"> = cache.otmBlobAccess
    ? [cache.otmBlobAccess]
    : [preferredAccess(), preferredAccess() === "private" ? "public" : "private"];
  let lastError: unknown;
  for (const access of accessOrder) {
    try {
      const result = await get(STATE_PATH, { access, useCache: false });
      cache.otmBlobAccess = access;
      if (!result || result.statusCode !== 200 || !result.stream) {
        return { state: ensureSeeded(emptyState()), etag: null };
      }
      const text = await new Response(result.stream).text();
      const parsed = JSON.parse(text) as GameState;
      // The etag on a get() response can differ from the one the store checks
      // for ifMatch (CDN/proxy etag), so take it from head().
      let etag: string | null = null;
      try {
        etag = (await head(STATE_PATH)).etag ?? null;
      } catch {
        etag = null;
      }
      return { state: ensureSeeded(parsed), etag };
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : "";
      if (/not found|404/i.test(message)) {
        cache.otmBlobAccess = access;
        return { state: ensureSeeded(emptyState()), etag: null };
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("לא ניתן לקרוא את מאגר המשחק");
}

async function writeBlob(state: GameState, etag: string | null | undefined): Promise<void> {
  const access = cache.otmBlobAccess ?? preferredAccess();
  await put(STATE_PATH, JSON.stringify(state), {
    access,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 0,
    ...(etag ? { ifMatch: etag } : {}),
  });
}

async function readLocal(): Promise<GameState> {
  if (shouldUseMemory()) {
    cache.otmMemory ??= createSeedState();
    return structuredClone(cache.otmMemory);
  }
  try {
    const raw = await readFile(LOCAL_FILE, "utf8");
    return ensureSeeded(JSON.parse(raw) as GameState);
  } catch {
    const seeded = createSeedState();
    await writeLocal(seeded);
    return structuredClone(seeded);
  }
}

async function writeLocal(state: GameState): Promise<void> {
  if (shouldUseMemory()) {
    cache.otmMemory = structuredClone(state);
    return;
  }
  await mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await writeFile(LOCAL_FILE, JSON.stringify(state, null, 2));
}

async function loadSnapshot(): Promise<Snapshot> {
  if (blobToken()) return readBlob();
  return { state: await readLocal(), etag: null };
}

async function saveSnapshot(state: GameState, etag: string | null | undefined): Promise<void> {
  if (blobToken()) {
    await writeBlob(state, etag);
    return;
  }
  await writeLocal(state);
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = (cache.otmQueue ?? Promise.resolve()).then(fn, fn);
  cache.otmQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function readState(): Promise<GameState> {
  return enqueue(async () => {
    const snapshot = await loadSnapshot();
    if (snapshot.state.games.length === 0 || snapshot.etag === null) {
      const seeded = ensureSeeded(snapshot.state);
      if (snapshot.etag === null || seeded.revision !== snapshot.state.revision) {
        seeded.revision = Math.max(seeded.revision, 1);
        try {
          await saveSnapshot(seeded, snapshot.etag);
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          if (!/precondition|etag|412|conflict|already exists/i.test(message)) throw error;
        }
      }
      return structuredClone(seeded);
    }
    return structuredClone(snapshot.state);
  });
}

export async function mutateState<T>(fn: (state: GameState) => T | Promise<T>): Promise<T> {
  return enqueue(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const snapshot = await loadSnapshot();
      const state = ensureSeeded(structuredClone(snapshot.state));
      const result = await fn(state);
      state.revision = (snapshot.state.revision ?? 0) + 1;
      try {
        await saveSnapshot(state, snapshot.etag);
        return result;
      } catch (error) {
        lastError = error;
        const message = error instanceof Error ? error.message : "";
        if (!/precondition|etag|412|conflict/i.test(message)) throw error;
        await new Promise((r) => setTimeout(r, 100 * (attempt + 1)));
      }
    }
    // Last resort: writes are already serialized per instance by enqueue(),
    // so write without ifMatch rather than fail the player's action.
    {
      const snapshot = await loadSnapshot();
      const state = ensureSeeded(structuredClone(snapshot.state));
      const result = await fn(state);
      state.revision = (snapshot.state.revision ?? 0) + 1;
      await saveSnapshot(state, undefined);
      return result;
    }
    throw lastError instanceof Error ? lastError : new Error("המאגר עסוק, נסו שוב");
  });
}

export function resetMemoryStore(): void {
  cache.otmMemory = createSeedState();
}
