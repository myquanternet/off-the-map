import { askFollowUp, dealPredictions, isDemoMode, judgeAnswer } from "./ai";
import { newId, newToken } from "./ids";
import { MAX_ANSWER_LENGTH, MAX_QUESTION_LENGTH } from "./config";
import {
  applyDeckCost,
  applyJokerFail,
  applyJokerSuccess,
  collectAcceptedDeltas,
  collectMissInviteDeltas,
  expectedJokerGain,
  jokerEligible,
  previewJoker,
} from "./scoring";
import { canRemoveCard } from "./rules";
import { mutateState, readState, type GameState } from "./store";
import { sanitizePlayerText } from "./text";
import type {
  Card,
  Game,
  Invite,
  JudgeOutcome,
  Player,
  Prediction,
  Question,
  ScoreDelta,
} from "./types";
import { OUTCOME_HE } from "./types";

function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

function nowIso(): string {
  return new Date().toISOString();
}

function bump(state: GameState, gameId: string): void {
  const game = state.games.find((item) => item.id === gameId);
  if (game) game.version += 1;
}

function getScore(state: GameState, gameId: string, playerId: string): number {
  return state.scores.find((row) => row.gameId === gameId && row.playerId === playerId)?.points ?? 0;
}

function setScore(state: GameState, gameId: string, playerId: string, points: number): void {
  const row = state.scores.find((item) => item.gameId === gameId && item.playerId === playerId);
  if (row) row.points = points;
  else state.scores.push({ gameId, playerId, points });
}

function applyScoreDeltas(
  state: GameState,
  gameId: string,
  deltas: ScoreDelta[],
  cardId: string | null,
): void {
  for (const delta of deltas) {
    setScore(state, gameId, delta.playerId, getScore(state, gameId, delta.playerId) + delta.delta);
    state.scoreEvents.push({
      id: newId(),
      gameId,
      playerId: delta.playerId,
      delta: delta.delta,
      reason: delta.reason,
      cardId,
      createdAt: nowIso(),
    });
  }
}

function loadQuestion(state: GameState, questionId: string): Question {
  const question = state.questions.find((item) => item.id === questionId);
  if (!question) fail("השאלה לא נמצאה", 404);
  return question;
}

function loadGame(state: GameState, gameId: string): Game {
  const game = state.games.find((item) => item.id === gameId);
  if (!game) fail("המשחק לא נמצא", 404);
  return game;
}

function loadPredictions(state: GameState, questionId: string): Prediction[] {
  return state.predictions.filter((item) => item.questionId === questionId).sort((a, b) => a.idx - b.idx);
}

function loadCard(state: GameState, cardId: string): Card | null {
  return state.cards.find((item) => item.id === cardId) ?? null;
}

function pathCards(state: GameState, question: Question): Card[] {
  const cards: Card[] = [];
  let current: Question | null = question;
  const guard = new Set<string>();
  while (current?.parentCardId && !guard.has(current.id)) {
    guard.add(current.id);
    const card = loadCard(state, current.parentCardId);
    if (!card) break;
    cards.unshift(card);
    current = state.questions.find((item) => item.id === card.questionId) ?? null;
  }
  return cards;
}

function countedAttempts(state: GameState, questionId: string, playerId: string): number {
  return state.attempts.filter(
    (item) => item.questionId === questionId && item.playerId === playerId && item.counted,
  ).length;
}

function hasPlayedInGame(state: GameState, gameId: string, playerId: string): boolean {
  return (
    state.attempts.some((item) => item.gameId === gameId && item.playerId === playerId) ||
    state.cards.some((item) => item.gameId === gameId && item.playerId === playerId)
  );
}

function claimedSurprise(state: GameState, gameId: string, questionId: string, playerId: string): boolean {
  return state.surpriseClaims.some(
    (item) => item.gameId === gameId && item.questionId === questionId && item.playerId === playerId,
  );
}

function openInviteForQuestion(state: GameState, questionId: string): Invite | null {
  return (
    [...state.invites]
      .reverse()
      .find((item) => item.questionId === questionId && item.status === "open") ?? null
  );
}

function persistPredictions(state: GameState, questionId: string, texts: string[]): void {
  for (let idx = 0; idx < 10; idx += 1) {
    state.predictions.push({
      id: newId(),
      questionId,
      idx,
      text: texts[idx],
      hidden: idx >= 5,
      revealed: false,
      takenCardId: null,
    });
  }
}

async function prepareFollowUp(
  game: Game,
  parentQuestion: Question,
  cardText: string,
): Promise<{ nextText: string; predictions: string[] }> {
  const nextText = await askFollowUp({
    openingQuestion: game.openingQuestion,
    question: parentQuestion.text,
    cardText,
  });
  const predictions = await dealPredictions(nextText, game.openingQuestion);
  return { nextText, predictions };
}

function persistFollowUp(
  state: GameState,
  game: Game,
  cardId: string,
  prepared: { nextText: string; predictions: string[] },
): string {
  const questionId = newId();
  state.questions.push({
    id: questionId,
    gameId: game.id,
    parentCardId: cardId,
    text: prepared.nextText,
    createdAt: nowIso(),
  });
  persistPredictions(state, questionId, prepared.predictions);
  const card = loadCard(state, cardId);
  if (card) card.opensQuestionId = questionId;
  return questionId;
}

export async function createGame(player: Player, openingRaw: string): Promise<{ gameId: string; questionId: string }> {
  const opening = sanitizePlayerText(openingRaw, MAX_QUESTION_LENGTH);
  if (opening.length < 8) fail("צריך שאלה פותחת ברורה יותר");
  const questionText = opening.endsWith("?") ? opening : `${opening}?`;
  const predictions = await dealPredictions(questionText, questionText);
  const gameId = newId();
  const questionId = newId();
  await mutateState((state) => {
    state.games.push({
      id: gameId,
      openingQuestion: questionText,
      createdBy: player.id,
      createdAt: nowIso(),
      version: 1,
    });
    state.questions.push({
      id: questionId,
      gameId,
      parentCardId: null,
      text: questionText,
      createdAt: nowIso(),
    });
    persistPredictions(state, questionId, predictions);
    setScore(state, gameId, player.id, 0);
  });
  return { gameId, questionId };
}

export async function playAnswer(opts: {
  player: Player;
  questionId: string;
  answerRaw: string;
  useJoker: boolean;
  inviteToken?: string | null;
}): Promise<Record<string, unknown>> {
  const answer = sanitizePlayerText(opts.answerRaw, MAX_ANSWER_LENGTH);
  if (!answer) fail("צריך לכתוב תשובה");
  const snapshot = await readState();
  const question = loadQuestion(snapshot, opts.questionId);
  const game = loadGame(snapshot, question.gameId);
  const predictions = loadPredictions(snapshot, question.id);
  const cards = snapshot.cards.filter((card) => card.questionId === question.id && !card.removed);
  const path = pathCards(snapshot, question);
  const prior = countedAttempts(snapshot, question.id, opts.player.id);
  const isFirstAttempt = prior === 0;
  const score = getScore(snapshot, game.id, opts.player.id);

  let invite: Invite | null = null;
  if (opts.inviteToken) {
    invite = snapshot.invites.find((item) => item.token === opts.inviteToken) ?? null;
  } else {
    invite = openInviteForQuestion(snapshot, question.id);
    if (invite && invite.inviteeId !== opts.player.id) invite = null;
  }
  const isInvitee = Boolean(
    invite &&
      invite.status === "open" &&
      invite.questionId === question.id &&
      invite.inviterId !== opts.player.id &&
      (!invite.inviteeId || invite.inviteeId === opts.player.id),
  );
  if (isInvitee && prior >= 1) fail("למוזמן יש ניסיון אחד בלבד");
  if (opts.useJoker && !jokerEligible(score, isFirstAttempt)) fail("אי אפשר לשחק ג׳וקר עכשיו");

  const judged = await judgeAnswer({
    openingQuestion: game.openingQuestion,
    question: question.text,
    answer,
    predictions,
    cards,
    pathCards: path,
  });

  if (judged.outcome === "need_more") {
    await mutateState((state) => {
      state.attempts.push({
        id: newId(),
        gameId: game.id,
        questionId: question.id,
        playerId: opts.player.id,
        text: answer,
        outcome: judged.outcome,
        justification: judged.justification,
        matchedPredictionId: null,
        matchedCardId: null,
        counted: false,
        usedJoker: false,
        inviteId: isInvitee ? invite?.id ?? null : null,
        createdAt: nowIso(),
      });
      bump(state, game.id);
    });
    return resultPayload(judged.outcome, judged.justification, {
      keepText: true,
      clarify: judged.clarify,
      nextQuestionId: null,
      pointsNote: "",
    });
  }

  const parentCard = question.parentCardId ? loadCard(snapshot, question.parentCardId) : null;
  const alreadyClaimed = claimedSurprise(snapshot, game.id, question.id, opts.player.id);
  const inviteeHasPlayedBefore = isInvitee ? hasPlayedInGame(snapshot, game.id, opts.player.id) : false;
  const prepared = judged.outcome === "off_map" ? await prepareFollowUp(game, question, answer) : null;
  const openInvite = invite ?? openInviteForQuestion(snapshot, question.id);

  let nextQuestionId: string | null = null;
  let cardId: string | null = null;
  const pointsNotes: string[] = [];

  await mutateState((state) => {
    state.attempts.push({
      id: newId(),
      gameId: game.id,
      questionId: question.id,
      playerId: opts.player.id,
      text: answer,
      outcome: judged.outcome,
      justification: judged.justification,
      matchedPredictionId: judged.matchedPredictionId,
      matchedCardId: judged.matchedCardId,
      counted: true,
      usedJoker: opts.useJoker,
      inviteId: isInvitee ? invite?.id ?? null : null,
      createdAt: nowIso(),
    });

    if (judged.outcome === "predicted" && judged.matchedPredictionId) {
      const prediction = state.predictions.find((item) => item.id === judged.matchedPredictionId);
      if (prediction) prediction.revealed = true;
    }

    if (openInvite && openInvite.status === "open" && openInvite.inviterId !== opts.player.id) {
      const liveInvite = state.invites.find((item) => item.id === openInvite.id);
      if (isInvitee && invite && judged.outcome !== "off_map") {
        applyScoreDeltas(
          state,
          game.id,
          collectMissInviteDeltas({
            inviterId: invite.inviterId,
            inviterScore: getScore(state, game.id, invite.inviterId),
            inviteeHasPlayedBefore,
          }),
          null,
        );
        pointsNotes.push("ההזמנה לא הופתעה: נקודה אחת למזמין.");
      }
      if (liveInvite) {
        liveInvite.status = "closed";
        liveInvite.inviteeId = liveInvite.inviteeId ?? opts.player.id;
      }
    }

    if (judged.outcome === "off_map") {
      cardId = newId();
      state.cards.push({
        id: cardId,
        gameId: game.id,
        questionId: question.id,
        playerId: opts.player.id,
        text: answer,
        justification: judged.justification,
        source: "answer",
        predictionId: null,
        opensQuestionId: null,
        usedJoker: opts.useJoker,
        removed: false,
        continuationAwarded: false,
        createdAt: nowIso(),
      });
      const deltas = collectAcceptedDeltas({
        playerId: opts.player.id,
        playerScore: getScore(state, game.id, opts.player.id),
        isFirstAttempt,
        alreadyClaimedSurprise: alreadyClaimed,
        parentOwnerId: parentCard && !parentCard.removed ? parentCard.playerId : null,
        parentOwnerScore: parentCard ? getScore(state, game.id, parentCard.playerId) : 0,
        continuationAlreadyAwarded: parentCard?.continuationAwarded ?? true,
        isInvitee: Boolean(isInvitee && invite),
        inviterId: invite?.inviterId ?? null,
        inviterScore: invite ? getScore(state, game.id, invite.inviterId) : 0,
        inviteeHasPlayedBefore,
      });
      applyScoreDeltas(state, game.id, deltas, cardId);
      if (deltas.some((delta) => delta.reason === "surprise" || delta.reason === "invite_surprise")) {
        state.surpriseClaims.push({ gameId: game.id, questionId: question.id, playerId: opts.player.id });
      }
      if (deltas.some((delta) => delta.reason.startsWith("continuation")) && parentCard) {
        const liveParent = loadCard(state, parentCard.id);
        if (liveParent) liveParent.continuationAwarded = true;
      }
      for (const delta of deltas) pointsNotes.push(`${delta.delta > 0 ? "+" : ""}${delta.delta}`);

      if (opts.useJoker) {
        const before = getScore(state, game.id, opts.player.id);
        const after = applyJokerSuccess(before);
        setScore(state, game.id, opts.player.id, after);
        state.scoreEvents.push({
          id: newId(),
          gameId: game.id,
          playerId: opts.player.id,
          delta: after - before,
          reason: "joker_success",
          cardId,
          createdAt: nowIso(),
        });
        state.jokerPlays.push({
          id: newId(),
          gameId: game.id,
          questionId: question.id,
          playerId: opts.player.id,
          success: true,
          scoreBefore: score,
          scoreAfter: after,
          createdAt: nowIso(),
        });
        pointsNotes.push(`ג׳וקר הצליח: ${after} נקודות`);
      }

      if (prepared && cardId) nextQuestionId = persistFollowUp(state, game, cardId, prepared);
    } else if (opts.useJoker) {
      const before = getScore(state, game.id, opts.player.id);
      setScore(state, game.id, opts.player.id, applyJokerFail());
      state.scoreEvents.push({
        id: newId(),
        gameId: game.id,
        playerId: opts.player.id,
        delta: -before,
        reason: "joker_fail",
        cardId: null,
        createdAt: nowIso(),
      });
      state.jokerPlays.push({
        id: newId(),
        gameId: game.id,
        questionId: question.id,
        playerId: opts.player.id,
        success: false,
        scoreBefore: score,
        scoreAfter: 0,
        createdAt: nowIso(),
      });
      pointsNotes.push("הג׳וקר נכשל: כל הנקודות אבדו.");
    }

    bump(state, game.id);
  });

  return resultPayload(judged.outcome, judged.justification, {
    keepText: false,
    clarify: null,
    nextQuestionId,
    pointsNote: pointsNotes.join(" · "),
    matchedPredictionId: judged.matchedPredictionId,
    cardId,
  });
}

export async function disputeAnswer(opts: {
  player: Player;
  questionId: string;
  answerRaw: string;
}): Promise<Record<string, unknown>> {
  const answer = sanitizePlayerText(opts.answerRaw, MAX_ANSWER_LENGTH);
  const snapshot = await readState();
  const question = loadQuestion(snapshot, opts.questionId);
  const game = loadGame(snapshot, question.gameId);
  const last = [...snapshot.attempts]
    .reverse()
    .find((item) => item.questionId === question.id && item.playerId === opts.player.id && item.counted);
  if (!last) fail("אפשר לחלוק רק אחרי תשובה שנדחתה");
  if (last.outcome === "off_map") fail("התשובה כבר התקבלה");
  if (last.text !== answer && answer.length === 0) fail("חסרה התשובה שעליה חולקים");
  const text = answer || last.text;
  const cardId = newId();
  const prepared = await prepareFollowUp(game, question, text);
  const nextQuestionId = await mutateState((state) => {
    state.cards.push({
      id: cardId,
      gameId: game.id,
      questionId: question.id,
      playerId: opts.player.id,
      text,
      justification: "השחקן חלק על הבינה, והענף נפתח בלי נקודה.",
      source: "dispute",
      predictionId: null,
      opensQuestionId: null,
      usedJoker: false,
      removed: false,
      continuationAwarded: false,
      createdAt: nowIso(),
    });
    const opened = persistFollowUp(state, game, cardId, prepared);
    bump(state, game.id);
    return opened;
  });
  return {
    outcome: "off_map",
    title: "הענף נפתח",
    justification: "חלקת על הבינה. הענף נפתח בלי נקודה.",
    nextQuestionId,
    keepText: false,
  };
}

export async function takeDeckCard(opts: {
  player: Player;
  questionId: string;
  predictionId: string;
}): Promise<Record<string, unknown>> {
  const snapshot = await readState();
  const question = loadQuestion(snapshot, opts.questionId);
  const game = loadGame(snapshot, question.gameId);
  const prediction = loadPredictions(snapshot, question.id).find((item) => item.id === opts.predictionId);
  if (!prediction) fail("הקלף לא נמצא", 404);
  if (prediction.takenCardId) {
    const taken = loadCard(snapshot, prediction.takenCardId);
    return { navigated: true, nextQuestionId: taken?.opensQuestionId ?? null, cost: 0 };
  }

  const cardId = newId();
  const prepared = await prepareFollowUp(game, question, prediction.text);
  const nextQuestionId = await mutateState((state) => {
    const live = state.predictions.find((item) => item.id === prediction.id);
    if (!live) fail("הקלף לא נמצא", 404);
    if (live.takenCardId) fail("הקלף כבר נלקח");
    const score = getScore(state, game.id, opts.player.id);
    const next = applyDeckCost(score);
    setScore(state, game.id, opts.player.id, next);
    state.scoreEvents.push({
      id: newId(),
      gameId: game.id,
      playerId: opts.player.id,
      delta: next - score,
      reason: "deck_cost",
      cardId,
      createdAt: nowIso(),
    });
    state.cards.push({
      id: cardId,
      gameId: game.id,
      questionId: question.id,
      playerId: opts.player.id,
      text: prediction.text,
      justification: "השחקן לקח קלף מהחפיסה. הלקיחה לא מזכה בנקודות.",
      source: "deck",
      predictionId: prediction.id,
      opensQuestionId: null,
      usedJoker: false,
      removed: false,
      continuationAwarded: false,
      createdAt: nowIso(),
    });
    live.takenCardId = cardId;
    live.revealed = true;
    const opened = persistFollowUp(state, game, cardId, prepared);
    bump(state, game.id);
    return opened;
  });

  return {
    navigated: false,
    nextQuestionId,
    cost: 1,
    title: "קלף מהחפיסה",
    justification: "הקלף נלקח, והבינה פתחה ממנו שאלה חדשה.",
  };
}

export async function removeCard(player: Player, cardId: string): Promise<{ undoCardId: string }> {
  await mutateState((state) => {
    const card = loadCard(state, cardId);
    if (!card || card.removed) fail("הקלף לא נמצא", 404);
    const children = card.opensQuestionId
      ? state.cards.filter((item) => item.questionId === card.opensQuestionId)
      : [];
    const allowed = canRemoveCard({ card, playerId: player.id, childCards: children });
    if (!allowed.ok) {
      if (allowed.reason === "not_owner") fail("אפשר להסיר רק קלף שלך");
      if (allowed.reason === "deck") fail("אי אפשר להסיר קלף מהחפיסה");
      if (allowed.reason === "continued") fail("אי אפשר להסיר קלף שמישהו כבר המשיך ממנו");
      fail("אי אפשר להסיר את הקלף");
    }
    card.removed = true;
    bump(state, card.gameId);
  });
  return { undoCardId: cardId };
}

export async function undoRemove(player: Player, cardId: string): Promise<void> {
  await mutateState((state) => {
    const card = loadCard(state, cardId);
    if (!card) fail("הקלף לא נמצא", 404);
    if (card.playerId !== player.id) fail("אפשר להחזיר רק קלף שלך");
    card.removed = false;
    bump(state, card.gameId);
  });
}

export async function createInvite(player: Player, questionId: string): Promise<Invite> {
  return mutateState((state) => {
    const question = loadQuestion(state, questionId);
    const game = loadGame(state, question.gameId);
    const parent = question.parentCardId ? loadCard(state, question.parentCardId) : null;
    const ownerId = parent?.playerId ?? game.createdBy;
    if (ownerId !== player.id) fail("רק מי שהקלף שלו פתח את השאלה יכול להזמין");
    if (openInviteForQuestion(state, questionId)) fail("כבר יש הזמנה פתוחה לשאלה הזאת");
    const invite: Invite = {
      id: newId(),
      gameId: game.id,
      questionId,
      inviterId: player.id,
      token: newToken(),
      status: "open",
      inviteeId: null,
      createdAt: nowIso(),
    };
    state.invites.push(invite);
    bump(state, game.id);
    return invite;
  });
}

export async function cancelInvite(player: Player, inviteId: string): Promise<void> {
  await mutateState((state) => {
    const invite = state.invites.find((item) => item.id === inviteId);
    if (!invite) fail("ההזמנה לא נמצאה", 404);
    if (invite.inviterId !== player.id) fail("רק המזמין יכול לבטל");
    if (invite.status !== "open") fail("ההזמנה כבר סגורה");
    invite.status = "cancelled";
    bump(state, invite.gameId);
  });
}

export async function claimInvite(player: Player, token: string): Promise<Invite> {
  return mutateState((state) => {
    const invite = state.invites.find((item) => item.token === token);
    if (!invite) fail("ההזמנה לא נמצאה", 404);
    if (invite.status !== "open") fail("ההזמנה כבר נסגרה");
    if (invite.inviterId === player.id) return invite;
    if (invite.inviteeId && invite.inviteeId !== player.id) fail("ההזמנה כבר נלקחה");
    if (!invite.inviteeId) {
      invite.inviteeId = player.id;
      bump(state, invite.gameId);
    }
    return invite;
  });
}

export async function findInviteByToken(token: string): Promise<Invite | null> {
  const state = await readState();
  return state.invites.find((item) => item.token === token) ?? null;
}

export async function inviteCopy(invite: Invite, origin: string): Promise<{ text: string; url: string }> {
  const state = await readState();
  const question = loadQuestion(state, invite.questionId);
  const predictions = loadPredictions(state, question.id).filter((item) => !item.hidden || item.revealed);
  const url = `${origin}/?invite=${invite.token}`;
  const visible = predictions.map((item) => `• ${item.text}`).join("\n");
  const text = [
    "הוזמנת לשחק ב״מחוץ למפה״.",
    `השאלה: ${question.text}`,
    "התשובות שהבינה מצפה להן:",
    visible,
    "יש לך ניסיון אחד. אם תפתיע את הבינה, שנינו נקבל נקודות.",
    url,
  ].join("\n");
  return { text, url };
}

function resultPayload(
  outcome: JudgeOutcome,
  justification: string,
  extra: Record<string, unknown>,
): Record<string, unknown> {
  return { outcome, title: OUTCOME_HE[outcome], justification, ...extra };
}

export async function bootstrap(player: Player | null) {
  const state = await readState();
  return {
    demoMode: isDemoMode(),
    player,
    games: [...state.games].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    players: state.players.map(({ id, name, color }) => ({ id, name, color })),
  };
}

export async function loadTable(opts: {
  player: Player | null;
  gameId?: string | null;
  questionId?: string | null;
}) {
  const state = await readState();
  const games = [...state.games].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const game = opts.gameId
    ? games.find((item) => item.id === opts.gameId) ?? games[0]
    : games.find((item) => item.id === "game_seed_asi") ?? games[0];
  if (!game) return { game: null, demoMode: isDemoMode() };

  const questions = state.questions
    .filter((item) => item.gameId === game.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const root = questions.find((item) => !item.parentCardId) ?? questions[0];
  const question = (opts.questionId ? questions.find((item) => item.id === opts.questionId) : null) ?? root;
  const predictions = loadPredictions(state, question.id);
  const allCards = state.cards
    .filter((item) => item.gameId === game.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const liveCards = allCards.filter((card) => !card.removed);
  const questionCards = liveCards.filter((card) => card.questionId === question.id);
  const attempts = state.attempts
    .filter((item) => item.questionId === question.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const players = state.players.map(({ id, name, color }) => ({ id, name, color }));
  const scores = state.scores
    .filter((row) => row.gameId === game.id)
    .map((row) => ({
      playerId: row.playerId,
      points: row.points,
      player: players.find((item) => item.id === row.playerId) ?? null,
    }));
  const parentCard = question.parentCardId
    ? liveCards.find((card) => card.id === question.parentCardId) ??
      allCards.find((card) => card.id === question.parentCardId) ??
      null
    : null;
  const path = pathCards(state, question);
  const invite = openInviteForQuestion(state, question.id);
  const lastAttempt = opts.player
    ? [...attempts].reverse().find((item) => item.playerId === opts.player?.id) ?? null
    : null;
  const myScore = opts.player ? getScore(state, game.id, opts.player.id) : 0;
  const firstAttempt = opts.player ? countedAttempts(state, question.id, opts.player.id) === 0 : true;
  const alreadyClaimed = opts.player ? claimedSurprise(state, game.id, question.id, opts.player.id) : false;
  const continuation = Boolean(
    parentCard && opts.player && parentCard.playerId !== opts.player.id && !parentCard.continuationAwarded,
  );
  const jokerPreview = opts.player
    ? previewJoker(
        myScore,
        expectedJokerGain({
          isFirstAttempt: firstAttempt,
          alreadyClaimedSurprise: alreadyClaimed,
          continuation,
          isInvitee: Boolean(invite && invite.inviteeId === opts.player.id),
        }),
      )
    : null;

  return {
    demoMode: isDemoMode(),
    game,
    games,
    question,
    questions,
    predictions: predictions.map((prediction) => ({
      ...prediction,
      text: prediction.hidden && !prediction.revealed ? "" : prediction.text,
      faceDown: prediction.hidden && !prediction.revealed,
    })),
    cards: liveCards,
    allCards,
    questionCards,
    attempts,
    rejected: attempts.filter((item) => item.counted && item.outcome !== "off_map"),
    players,
    scores,
    parentCard,
    path,
    invite,
    lastAttempt,
    myScore,
    firstAttempt,
    jokerEligible: opts.player ? jokerEligible(myScore, firstAttempt) : false,
    jokerPreview,
    showScores: state.attempts.some((item) => item.gameId === game.id) || liveCards.length > 0,
    hasPlayed: opts.player
      ? state.attempts.some((item) => item.gameId === game.id && item.playerId === opts.player?.id)
      : false,
    canInvite: Boolean(
      opts.player && (parentCard ? parentCard.playerId === opts.player.id : game.createdBy === opts.player.id),
    ),
    version: game.version,
  };
}

export async function loadMap() {
  const state = await readState();
  const games = [...state.games].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const players = state.players.map(({ id, name, color }) => ({ id, name, color }));
  return {
    games: games.map((game) => ({
      ...game,
      questions: state.questions.filter((question) => question.gameId === game.id),
      cards: state.cards.filter((card) => card.gameId === game.id),
      invites: state.invites.filter((invite) => invite.gameId === game.id),
      jokers: state.jokerPlays.filter((joker) => joker.gameId === game.id),
    })),
    players,
  };
}
