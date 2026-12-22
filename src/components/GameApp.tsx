"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { POLL_MS, SCORE_CAP } from "@/lib/config";
import { scoreBarPercent } from "@/lib/scoring";
import { GamesMap } from "./GamesMap";

type Player = { id: string; name: string; color: string; token?: string };
type Game = { id: string; openingQuestion: string; createdBy: string; version: number };
type Question = { id: string; gameId: string; parentCardId: string | null; text: string };
type Prediction = {
  id: string;
  idx: number;
  text: string;
  hidden: boolean;
  revealed: boolean;
  takenCardId: string | null;
  faceDown?: boolean;
};
type Card = {
  id: string;
  questionId: string;
  playerId: string;
  text: string;
  justification: string;
  source: string;
  usedJoker: boolean;
  removed: boolean;
  opensQuestionId: string | null;
};
type Attempt = {
  outcome: string;
  justification: string;
  text: string;
  matchedPredictionId: string | null;
  playerId: string;
};
type Invite = { id: string; token: string; inviterId: string; status: string; questionId: string };
type TableState = {
  demoMode: boolean;
  game: Game | null;
  games: Game[];
  question: Question;
  questions: Question[];
  predictions: Prediction[];
  cards: Card[];
  questionCards: Card[];
  attempts: Attempt[];
  rejected: Attempt[];
  players: Player[];
  scores: { playerId: string; points: number; player: Player | null }[];
  parentCard: Card | null;
  path: Card[];
  invite: Invite | null;
  lastAttempt: Attempt | null;
  myScore: number;
  jokerEligible: boolean;
  jokerPreview: { current: number; success: number; fail: number } | null;
  showScores: boolean;
  hasPlayed: boolean;
  canInvite: boolean;
};
type ResultState = {
  title: string;
  justification: string;
  pointsNote?: string;
  nextQuestionId?: string | null;
  keepText?: boolean;
  clarify?: string | null;
  matchedPredictionId?: string | null;
  outcome?: string;
};

const PLAYER_KEY = "otm_player";
const HOWTO_KEY = "otm_howto";

function draftKey(questionId: string) {
  return `otm_draft_${questionId}`;
}

async function api(path: string, token?: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "שגיאה");
  return data;
}

function CompassSigil() {
  return (
    <svg className="sigil" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2L15.2 8.8L22 12L15.2 15.2L12 22L8.8 15.2L2 12L8.8 8.8L12 2Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
    </svg>
  );
}

function extractDelta(pointsNote?: string): string | null {
  if (!pointsNote) return null;
  const m = pointsNote.match(/[+-]d+/);
  return m ? m[0] : null;
}

export function GameApp() {
  const [player, setPlayer] = useState<Player | null>(null);
  const [name, setName] = useState("");
  const [tab, setTab] = useState<"table" | "map">("table");
  const [drawer, setDrawer] = useState<"none" | "games" | "scores">("none");
  const [table, setTable] = useState<TableState | null>(null);
  const [mapData, setMapData] = useState<{ games: never[]; players: Player[] } | null>(null);
  const [gameId, setGameId] = useState<string | null>(null);
  const [questionId, setQuestionId] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [opening, setOpening] = useState("");
  const [result, setResult] = useState<ResultState | null>(null);
  const [resultSeq, setResultSeq] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [howto, setHowto] = useState(true);
  const [useJoker, setUseJoker] = useState(false);
  const [inviteText, setInviteText] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [confirmDeck, setConfirmDeck] = useState<Prediction | null>(null);
  const [undoCardId, setUndoCardId] = useState<string | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [scoreBump, setScoreBump] = useState(false);
  const prevScoreRef = useRef<number | null>(null);

  const token = player?.token;

  const loadTable = useCallback(async () => {
    if (!player?.token) return;
    const params = new URLSearchParams();
    if (gameId) params.set("gameId", gameId);
    if (questionId) params.set("questionId", questionId);
    const data = (await api(`/api/table?${params}`, player.token)) as TableState;
    setTable(data);
    if (data.game && !gameId) setGameId(data.game.id);
    if (data.question && !questionId) setQuestionId(data.question.id);
  }, [player?.token, gameId, questionId]);

  useEffect(() => {
    const raw = localStorage.getItem(PLAYER_KEY);
    if (raw) {
      try {
        setPlayer(JSON.parse(raw) as Player);
      } catch {
        localStorage.removeItem(PLAYER_KEY);
      }
    }
    setHowto(localStorage.getItem(HOWTO_KEY) !== "1");
    const params = new URLSearchParams(window.location.search);
    const invite = params.get("invite");
    if (invite) setInviteToken(invite);
  }, []);

  useEffect(() => {
    if (!questionId) return;
    setAnswer(localStorage.getItem(draftKey(questionId)) ?? "");
  }, [questionId]);

  useEffect(() => {
    if (!questionId) return;
    localStorage.setItem(draftKey(questionId), answer);
  }, [answer, questionId]);

  useEffect(() => {
    if (!player?.token) return;
    loadTable().catch((err: Error) => setError(err.message));
    const timer = window.setInterval(() => {
      loadTable().catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [player?.token, loadTable]);

  useEffect(() => {
    if (!player?.token || !inviteToken) return;
    api("/api/invites", player.token, {
      method: "POST",
      body: JSON.stringify({ action: "claim", token: inviteToken }),
    })
      .then((data: { invite: Invite & { gameId: string } }) => {
        setGameId(data.invite.gameId);
        setQuestionId(data.invite.questionId);
        setTab("table");
      })
      .catch((err: Error) => setError(err.message));
  }, [player?.token, inviteToken]);

  useEffect(() => {
    if (tab !== "map" || !player?.token) return;
    api("/api/map", player.token)
      .then((data) => setMapData(data))
      .catch((err: Error) => setError(err.message));
  }, [tab, player?.token, table?.game?.version]);

  useEffect(() => {
    const score = table?.myScore;
    if (typeof score !== "number") return;
    if (prevScoreRef.current !== null && score > prevScoreRef.current) {
      setScoreBump(true);
      const t = window.setTimeout(() => setScoreBump(false), 260);
      prevScoreRef.current = score;
      return () => window.clearTimeout(t);
    }
    prevScoreRef.current = score;
  }, [table?.myScore]);

  const playersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const item of table?.players ?? []) map.set(item.id, item);
    return map;
  }, [table?.players]);

  const sortedScores = useMemo(() => {
    return [...(table?.scores ?? [])].sort((a, b) => b.points - a.points);
  }, [table?.scores]);

  async function register() {
    setBusy(true);
    setError("");
    try {
      const created = (await api("/api/players", undefined, {
        method: "POST",
        body: JSON.stringify({ name }),
      })) as Player & { token: string };
      localStorage.setItem(PLAYER_KEY, JSON.stringify(created));
      setPlayer(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  async function startGame() {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const created = (await api("/api/games", token, {
        method: "POST",
        body: JSON.stringify({ question: opening }),
      })) as { gameId: string; questionId: string };
      setGameId(created.gameId);
      setQuestionId(created.questionId);
      setOpening("");
      setResult(null);
      setDrawer("none");
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  async function play() {
    if (!token || !table) return;
    setBusy(true);
    setError("");
    try {
      const data = (await api("/api/answer", token, {
        method: "POST",
        body: JSON.stringify({
          questionId: table.question.id,
          answer,
          useJoker,
          inviteToken,
        }),
      })) as ResultState;
      setResult(data);
      setResultSeq((n) => n + 1);
      setUseJoker(false);
      if (!data.keepText) {
        setAnswer("");
        localStorage.removeItem(draftKey(table.question.id));
      }
      if (data.nextQuestionId) {
        setQuestionId(data.nextQuestionId);
      }
      await loadTable();
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  const currentQuestionId = table?.question.id;
  useEffect(() => {
    if (!currentQuestionId) return;
    document.getElementById("current-question")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [currentQuestionId]);

  async function dispute() {
    if (!token || !table) return;
    setBusy(true);
    try {
      const data = (await api("/api/dispute", token, {
        method: "POST",
        body: JSON.stringify({ questionId: table.question.id, answer }),
      })) as ResultState;
      setResult(data);
      setResultSeq((n) => n + 1);
      if (data.nextQuestionId) setQuestionId(data.nextQuestionId);
      await loadTable();
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  async function takeDeck(prediction: Prediction) {
    if (!token || !table) return;
    setBusy(true);
    try {
      const data = (await api("/api/deck", token, {
        method: "POST",
        body: JSON.stringify({ questionId: table.question.id, predictionId: prediction.id }),
      })) as { nextQuestionId?: string | null; justification?: string; title?: string };
      setConfirmDeck(null);
      if (data.nextQuestionId) setQuestionId(data.nextQuestionId);
      setResult({
        title: data.title || "קלף מהחפיסה",
        justification: data.justification || "עברת לשאלה שהקלף פתח.",
      });
      setResultSeq((n) => n + 1);
      await loadTable();
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  async function makeInvite() {
    if (!token || !table) return;
    setBusy(true);
    try {
      const data = (await api("/api/invites", token, {
        method: "POST",
        body: JSON.stringify({ questionId: table.question.id }),
      })) as { invite: Invite };
      const copy = (await api("/api/invites", token, {
        method: "POST",
        body: JSON.stringify({
          action: "copy",
          token: data.invite.token,
          origin: window.location.origin,
        }),
      })) as { text: string; url: string };
      setInviteText(copy.text);
      setInviteUrl(copy.url);
      await loadTable();
    } catch (err) {
      setError(err instanceof Error ? err.message : "שגיאה");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!table?.invite || !token) return;
    const copy = (await api("/api/invites", token, {
      method: "POST",
      body: JSON.stringify({
        action: "copy",
        token: table.invite.token,
        origin: window.location.origin,
      }),
    })) as { text: string; url: string };
    setInviteText(copy.text);
    setInviteUrl(copy.url);
    await navigator.clipboard.writeText(copy.text).catch(() => undefined);
  }

  if (!player) {
    return (
      <main className="app entry-shell">
        <header className="entry-hero">
          <div className="fan-cards" aria-hidden="true">
            <div className="fan-card back">
              <CompassSigil />
            </div>
            <div className="fan-card win">
              <span>יצאת מהמפה!</span>
              <span className="delta-pill" dir="ltr">
                +1
              </span>
            </div>
          </div>
          <h1 className="brand">מחוץ למפה</h1>
          <p className="lede">משחק חשיבה בקלפים — ענו תשובה שהבינה לא צפתה.</p>
        </header>
        <section className="onboard stack">
          <h2>הכניסה לשולחן</h2>
          <p className="muted">השם נשמר בדפדפן, והמשחקים משותפים לכל השחקנים.</p>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !busy) register();
            }}
            placeholder="שם השחקן"
            maxLength={40}
          />
          <button className="btn" type="button" onClick={register} disabled={busy}>
            התחל משחק
          </button>
          {error ? <p className="error">{error}</p> : null}
        </section>
      </main>
    );
  }

  const showHowto = howto && !table?.hasPlayed;
  const rejected =
    table?.lastAttempt &&
    table.lastAttempt.outcome !== "off_map" &&
    table.lastAttempt.outcome !== "need_more";
  const revealedPreds = (table?.predictions ?? []).filter((prediction) => !prediction.faceDown);
  const facedownPreds = (table?.predictions ?? []).filter((prediction) => prediction.faceDown);
  const totalSlots = table?.predictions.length || 10;
  const revealedCount = revealedPreds.length;

  const isWinResult =
    result?.outcome === "off_map" || Boolean(result?.title && result.title.includes("יצאת מהמפה"));
  const isHitResult =
    result?.outcome === "predicted" ||
    result?.outcome === "already_played" ||
    result?.outcome === "too_far" ||
    Boolean(result?.matchedPredictionId);
  const resultDelta = extractDelta(result?.pointsNote);

  return (
    <main className="app">
      {/* Slim sticky top HUD */}
      <nav className="hud" aria-label="סרגל משחק">
        <div className="hud-group">
          <button
            type="button"
            className={`hud-pill hud-score tabular-nums ${scoreBump ? "bump" : ""}`}
            onClick={() => setDrawer((d) => (d === "scores" ? "none" : "scores"))}
            title="נקודות ודירוג"
          >
            <span>★</span>
            <span>{table?.myScore ?? 0}</span>
          </button>
          <div className="hud-pill tabular-nums" title="קלפים גלויים במפה">
            <span>
              {revealedCount}/{totalSlots}
            </span>
            <span className="hud-segbar" aria-hidden="true">
              {Array.from({ length: totalSlots }).map((_, idx) => (
                <span key={idx} className={`hud-seg ${idx < revealedCount ? "on" : ""}`} />
              ))}
            </span>
          </div>
        </div>
        <div className="hud-group">
          <button
            type="button"
            className={`hud-btn ${drawer === "games" ? "active" : ""}`}
            onClick={() => {
              setTab("table");
              setDrawer((d) => (d === "games" ? "none" : "games"));
            }}
          >
            משחקים
          </button>
          <button
            type="button"
            className={`hud-btn ${tab === "map" ? "active" : ""}`}
            onClick={() => {
              setDrawer("none");
              setTab((t) => (t === "map" ? "table" : "map"));
            }}
          >
            {tab === "map" ? "שולחן" : "מפה"}
          </button>
          <button
            type="button"
            className={`hud-btn ${drawer === "scores" ? "active" : ""}`}
            onClick={() => setDrawer((d) => (d === "scores" ? "none" : "scores"))}
          >
            דירוג
          </button>
        </div>
      </nav>

      {table?.demoMode ? (
        <p className="demo-banner">מצב הדגמה: הבינה המקומית פועלת עד שיוגדר מפתח OpenAI.</p>
      ) : null}
      {error ? <p className="error">{error}</p> : null}

      {/* Games selector drawer */}
      {drawer === "games" ? (
        <section className="panel stack">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2>בחירת משחק</h2>
            <button className="link-btn" type="button" onClick={() => setDrawer("none")}>
              סגור
            </button>
          </div>
          <div className="stack">
            {(table?.games ?? []).map((game) => (
              <button
                key={game.id}
                className={`btn small ${table?.game?.id === game.id ? "" : "secondary"}`}
                type="button"
                onClick={() => {
                  setGameId(game.id);
                  setQuestionId(null);
                  setResult(null);
                  setDrawer("none");
                }}
              >
                {game.openingQuestion}
              </button>
            ))}
          </div>
          <textarea
            value={opening}
            onChange={(event) => setOpening(event.target.value)}
            placeholder="שאלה פותחת חדשה"
          />
          <button className="btn gold" type="button" onClick={startGame} disabled={busy}>
            לחלק קלפים
          </button>
        </section>
      ) : null}

      {/* Leaderboard drawer */}
      {drawer === "scores" && table ? (
        <section className="scores">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2>דירוג שחקנים</h2>
            <button className="link-btn" type="button" onClick={() => setDrawer("none")}>
              סגור
            </button>
          </div>
          <div className="leader-list">
            {sortedScores.map((row, idx) => {
              const rank = idx + 1;
              const isMe = row.playerId === player.id;
              return (
                <div className={`leader-row ${isMe ? "me" : ""}`} key={row.playerId}>
                  <span className={`rank-pill ${rank <= 3 ? `r${rank}` : ""}`}>{rank}</span>
                  <span>
                    {row.player?.name ?? "שחקן"}
                    {isMe ? " (אתם)" : ""}
                  </span>
                  <strong className="score-num tabular-nums">{row.points}</strong>
                  <div className="bar">
                    <span style={{ width: `${scoreBarPercent(row.points)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {tab === "map" && mapData ? (
        <GamesMap
          games={mapData.games}
          players={mapData.players}
          onOpen={(nextGame, nextQuestion) => {
            setGameId(nextGame);
            setQuestionId(nextQuestion);
            setTab("table");
          }}
        />
      ) : null}

      {tab === "table" ? (
        <>
          {showHowto ? (
            <section className="howto stack">
              <h2>איך משחקים</h2>
              <ol>
                <li>פותחים שאלה, והבינה רושמת עשר תשובות צפויות.</li>
                <li>כותבים תשובה אחת. רק תשובה שלא הייתה ברשימה פותחת ענף.</li>
                <li>אפשר לנסות שוב, לחלוק על הבינה, או לקחת קלף מהחפיסה.</li>
              </ol>
              <button
                className="btn small"
                type="button"
                onClick={() => {
                  localStorage.setItem(HOWTO_KEY, "1");
                  setHowto(false);
                }}
              >
                הבנתי, בואו נשחק
              </button>
            </section>
          ) : null}

          {table ? (
            <>
              {/* Compact breadcrumb path */}
              {table.path.length > 0 ? (
                <div className="path" aria-label="מסלול הענף">
                  <button
                    className="chip"
                    type="button"
                    onClick={() => {
                      const root = table.questions.find((item) => !item.parentCardId);
                      if (root) setQuestionId(root.id);
                    }}
                  >
                    {table.game?.openingQuestion}
                  </button>
                  {table.path.map((card) => (
                    <button
                      key={card.id}
                      className="chip"
                      type="button"
                      onClick={() => card.opensQuestionId && setQuestionId(card.opensQuestionId)}
                    >
                      {card.text}
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Compact parent card if branching */}
              {table.parentCard ? (
                <section className="parent-mini">
                  <div className="parent-mini-head">
                    <span>הקלף שפתח את השאלה · {playersById.get(table.parentCard.playerId)?.name}</span>
                    <button className="link-btn" type="button" onClick={() => setWhyOpen((v) => !v)}>
                      {whyOpen ? "הסתר" : "למה התקבל?"}
                    </button>
                  </div>
                  <div>{table.parentCard.text}</div>
                  {whyOpen ? (
                    <div className="stack" style={{ paddingTop: 4 }}>
                      <p className="muted">{table.parentCard.justification}</p>
                      <p className="muted">
                        השאלה הקודמת:{" "}
                        {table.questions.find((item) => item.id === table.parentCard?.questionId)?.text}
                      </p>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {/* Hero Active Question Card */}
              <section className="question-card" id="current-question">
                <div className="question-kicker">
                  <span>קלף השאלה</span>
                  <span>{table.game?.openingQuestion === table.question.text ? "פתיחה" : "ענף פעיל"}</span>
                </div>
                <p className="question-text">{table.question.text}</p>
              </section>

              {/* Recessed AI 10-Card Map Tray */}
              <section className="map-tray">
                <div className="tray-header">
                  <span className="tray-title">
                    <span className="pulse-dot" aria-hidden="true" />
                    המפה של הבינה
                  </span>
                  <span className="tray-count tabular-nums">
                    {revealedCount}/{totalSlots}
                  </span>
                </div>
                <div className="pred-grid" key={table.question.id}>
                  {revealedPreds.map((prediction, index) => (
                    <button
                      key={prediction.id}
                      type="button"
                      style={{ ["--stagger" as string]: index }}
                      className={`pred ${prediction.takenCardId ? "taken" : ""} ${
                        result?.matchedPredictionId === prediction.id ? "hit" : ""
                      }`}
                      onClick={() => setConfirmDeck(prediction)}
                    >
                      {prediction.text}
                      {prediction.takenCardId ? <span className="pred-badge">· נלקח</span> : null}
                    </button>
                  ))}
                </div>
                {facedownPreds.length > 0 ? (
                  <div className="facedown-row">
                    {facedownPreds.map((prediction) => (
                      <button
                        key={prediction.id}
                        type="button"
                        className="facedown"
                        onClick={() => setConfirmDeck(prediction)}
                        aria-label="קלף הפוך בחפיסה"
                      >
                        <CompassSigil />
                      </button>
                    ))}
                  </div>
                ) : null}
              </section>

              {confirmDeck ? (
                <section className="panel stack">
                  <p>
                    {confirmDeck.takenCardId
                      ? "הקלף כבר נלקח. לעבור לשאלה שהוא פתח?"
                      : "לקחת את הקלף מהחפיסה במחיר נקודה אחת?"}
                  </p>
                  <div className="row">
                    <button className="btn small" type="button" onClick={() => takeDeck(confirmDeck)} disabled={busy}>
                      לאשר
                    </button>
                    <button className="btn secondary small" type="button" onClick={() => setConfirmDeck(null)}>
                      לבטל
                    </button>
                  </div>
                </section>
              ) : null}

              {/* Inline Win / Hit Result Banner */}
              {result ? (
                <section
                  key={resultSeq}
                  className={`result-banner ${isWinResult ? "win" : isHitResult ? "hit" : ""}`}
                >
                  {isWinResult ? (
                    <div className="burst" aria-hidden="true">
                      {Array.from({ length: 12 }).map((_, i) => (
                        <i key={i} />
                      ))}
                    </div>
                  ) : null}
                  <div className="result-head">
                    <h2 className="result-title">{result.title}</h2>
                    {resultDelta ? (
                      <span className="delta-pill" dir="ltr">
                        {resultDelta}
                      </span>
                    ) : null}
                  </div>
                  <p style={{ fontSize: "0.92rem", lineHeight: 1.45 }}>{result.justification}</p>
                  {result.clarify ? <p className="muted">{result.clarify}</p> : null}
                  {result.pointsNote && !resultDelta ? <p className="muted">{result.pointsNote}</p> : null}
                </section>
              ) : null}

              {/* Bottom Answer Dock */}
              <section className={`answer-dock ${useJoker ? "joker-active" : ""}`}>
                <div className="dock-head">
                  <h2>התשובה שלך</h2>
                  {table.jokerEligible && table.jokerPreview ? (
                    <button
                      type="button"
                      className={`joker-chip ${useJoker ? "on" : ""}`}
                      onClick={() => setUseJoker((v) => !v)}
                    >
                      <span>★</span>
                      <span>ג׳וקר</span>
                    </button>
                  ) : null}
                </div>
                <p className="dock-q">השאלה: {table.question.text}</p>
                {table.jokerEligible && table.jokerPreview && useJoker ? (
                  <p className="muted tabular-nums">
                    עכשיו {table.jokerPreview.current} · הצלחה {table.jokerPreview.success} · כישלון{" "}
                    {table.jokerPreview.fail}
                  </p>
                ) : null}
                <textarea
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  placeholder="כתבו תשובה שהבינה לא צפתה"
                />
                <button className="btn" type="button" onClick={play} disabled={busy}>
                  {busy ? "בודק מול המפה…" : "לשחק את הקלף"}
                </button>
                {rejected ? (
                  <div className="row">
                    <button
                      className="btn secondary small"
                      type="button"
                      onClick={() => setAnswer(table.lastAttempt?.text ?? "")}
                    >
                      לנסות שוב
                    </button>
                    <button className="btn gold small" type="button" onClick={dispute} disabled={busy}>
                      לחלוק על הבינה ולפתוח ענף
                    </button>
                  </div>
                ) : null}
              </section>

              {/* Inline Leaderboard when showScores */}
              {table.showScores && drawer !== "scores" ? (
                <section className="scores">
                  <h2>דירוג שחקנים</h2>
                  <div className="leader-list">
                    {sortedScores.map((row, idx) => {
                      const rank = idx + 1;
                      const isMe = row.playerId === player.id;
                      return (
                        <div className={`leader-row ${isMe ? "me" : ""}`} key={row.playerId}>
                          <span className={`rank-pill ${rank <= 3 ? `r${rank}` : ""}`}>{rank}</span>
                          <span>
                            {row.player?.name ?? "שחקן"}
                            {isMe ? " (אתם)" : ""}
                          </span>
                          <strong className="score-num tabular-nums">{row.points}</strong>
                          <div className="bar">
                            <span style={{ width: `${scoreBarPercent(row.points)}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {table.canInvite || table.invite ? (
                <section className="invite stack">
                  <h2>הזמנה</h2>
                  {table.invite ? (
                    <>
                      <p className="muted">יש הזמנה פתוחה לשאלה הזאת.</p>
                      <button className="btn small" type="button" onClick={copyInvite}>
                        להעתיק את טקסט ההזמנה
                      </button>
                      {inviteText ? <textarea readOnly value={inviteText} /> : null}
                      {inviteUrl ? <p className="muted">{inviteUrl}</p> : null}
                      {table.invite.inviterId === player.id ? (
                        <button
                          className="btn danger small"
                          type="button"
                          onClick={async () => {
                            if (!token) return;
                            await api("/api/invites", token, {
                              method: "POST",
                              body: JSON.stringify({ action: "cancel", inviteId: table.invite?.id }),
                            });
                            await loadTable();
                          }}
                        >
                          לבטל הזמנה
                        </button>
                      ) : null}
                    </>
                  ) : (
                    <button className="btn small" type="button" onClick={makeInvite} disabled={busy}>
                      להזמין שחקן
                    </button>
                  )}
                </section>
              ) : null}

              <section className="panel stack">
                <h2>השאלות הבאות</h2>
                <div className="next-list">
                  {table.questionCards.map((card) => (
                    <button
                      key={card.id}
                      className="tree-card"
                      type="button"
                      onClick={() => card.opensQuestionId && setQuestionId(card.opensQuestionId)}
                    >
                      <strong style={{ fontSize: "0.84rem", color: "var(--emerald-hi)" }}>
                        {playersById.get(card.playerId)?.name}
                      </strong>
                      <div>{card.text}</div>
                    </button>
                  ))}
                  {table.questionCards.length === 0 ? <p className="muted">עוד לא נענתה תשובה שהתקבלה.</p> : null}
                </div>
              </section>

              {table.myScore >= SCORE_CAP ? (
                <section className="panel stack">
                  <h2>תיבת 10 הנקודות</h2>
                  <p className="muted">מכאן רק הזמנה של שחקן חדש מוסיפה נקודות.</p>
                  <button className="btn gold" type="button" onClick={makeInvite} disabled={!table.canInvite || busy}>
                    להזמין שחקן חדש
                  </button>
                </section>
              ) : null}

              <section className="more stack">
                <button className="btn secondary small" type="button" onClick={() => setMoreOpen((value) => !value)}>
                  {moreOpen ? "הסתר ענפים וחוקים" : "עוד: הענפים והחוקים"}
                </button>
                {moreOpen ? (
                  <>
                    <h3>ענפי המשחק</h3>
                    {table.cards.map((card) => (
                      <div className="tree-card" key={card.id}>
                        <strong>{playersById.get(card.playerId)?.name}</strong>
                        <div>{card.text}</div>
                        <p className="muted">{card.justification}</p>
                        {card.playerId === player.id && card.source !== "deck" ? (
                          <button
                            className="btn secondary small"
                            type="button"
                            onClick={async () => {
                              if (!token) return;
                              try {
                                const data = (await api("/api/cards", token, {
                                  method: "POST",
                                  body: JSON.stringify({ cardId: card.id }),
                                })) as { undoCardId: string };
                                setUndoCardId(data.undoCardId);
                                await loadTable();
                              } catch (err) {
                                setError(err instanceof Error ? err.message : "שגיאה");
                              }
                            }}
                          >
                            להסיר את הקלף
                          </button>
                        ) : null}
                      </div>
                    ))}
                    {undoCardId ? (
                      <button
                        className="btn gold small"
                        type="button"
                        onClick={async () => {
                          if (!token) return;
                          await api("/api/cards", token, {
                            method: "POST",
                            body: JSON.stringify({ action: "undo", cardId: undoCardId }),
                          });
                          setUndoCardId(null);
                          await loadTable();
                        }}
                      >
                        להחזיר את הקלף
                      </button>
                    ) : null}
                    <h3>החוקים</h3>
                    <ol>
                      <li>נקודה אחת על הפתעה בניסיון הראשון.</li>
                      <li>שתי נקודות לכל צד כשממשיכים מקלף של שחקן אחר, פעם אחת לקלף.</li>
                      <li>קלף מהחפיסה עולה נקודה, ולא נחשב ניסיון.</li>
                      <li>מ־10 נקודות רק הזמנה של שחקן חדש מוסיפה נקודות.</li>
                      <li>ג׳וקר רק בניסיון הראשון, בין נקודה אחת ל־9.</li>
                    </ol>
                    {table.rejected.length > 0 ? (
                      <>
                        <h3>תשובות שנדחו</h3>
                        {table.rejected.map((item, index) => (
                          <p className="muted" key={`${item.text}-${index}`}>
                            {item.text} · {item.justification}
                          </p>
                        ))}
                      </>
                    ) : null}
                  </>
                ) : null}
              </section>
            </>
          ) : (
            <p className="lede">טוען את השולחן…</p>
          )}
        </>
      ) : null}
    </main>
  );
}
