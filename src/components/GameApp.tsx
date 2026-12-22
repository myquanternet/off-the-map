"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

export function GameApp() {
  const [player, setPlayer] = useState<Player | null>(null);
  const [name, setName] = useState("");
  const [tab, setTab] = useState<"table" | "map">("table");
  const [table, setTable] = useState<TableState | null>(null);
  const [mapData, setMapData] = useState<{ games: never[]; players: Player[] } | null>(null);
  const [gameId, setGameId] = useState<string | null>(null);
  const [questionId, setQuestionId] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [opening, setOpening] = useState("");
  const [result, setResult] = useState<ResultState | null>(null);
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

  const playersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const item of table?.players ?? []) map.set(item.id, item);
    return map;
  }, [table?.players]);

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
      <main className="app">
        <header>
          <h1 className="brand">מחוץ למפה</h1>
          <p className="lede">משחק חשיבה בקלפים. מנצחים כשעונים תשובה שהבינה לא צפתה.</p>
        </header>
        <section className="onboard stack">
          <h2>איך קוראים לך?</h2>
          <p className="muted">השם נשמר בדפדפן, והמשחקים משותפים לכל מי שפותח את האפליקציה.</p>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="שם השחקן"
            maxLength={40}
          />
          <button className="btn" type="button" onClick={register} disabled={busy}>
            להיכנס לשולחן
          </button>
          {error ? <p className="error">{error}</p> : null}
        </section>
      </main>
    );
  }

  const showHowto = howto && !table?.hasPlayed;
  const rejected = table?.lastAttempt && table.lastAttempt.outcome !== "off_map" && table.lastAttempt.outcome !== "need_more";

  return (
    <main className="app">
      <header className="stack">
        <h1 className="brand">מחוץ למפה</h1>
        <p className="lede">משחק חשיבה בקלפים. מנצחים כשעונים תשובה שהבינה לא צפתה.</p>
        <div className="tabs">
          <button className={`tab ${tab === "table" ? "active" : ""}`} type="button" onClick={() => setTab("table")}>
            שולחן
          </button>
          <button className={`tab ${tab === "map" ? "active" : ""}`} type="button" onClick={() => setTab("map")}>
            מפת המשחקים
          </button>
        </div>
      </header>

      {table?.demoMode ? (
        <p className="demo-banner">מצב הדגמה: הבינה המקומית פועלת עד שיוגדר מפתח OpenAI.</p>
      ) : null}
      {error ? <p className="error">{error}</p> : null}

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
              <p>דוגמה: אם הבינה צפתה ״לחזק את החינוך״, תשובה על סקרנות כערך עצמאי יכולה לצאת מהמפה.</p>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  localStorage.setItem(HOWTO_KEY, "1");
                  setHowto(false);
                }}
              >
                הבנתי
              </button>
            </section>
          ) : null}

          <section className="panel stack">
            <h2>בחירת משחק</h2>
            <div className="stack">
              {(table?.games ?? []).map((game) => (
                <button
                  key={game.id}
                  className={`btn ${table?.game?.id === game.id ? "" : "secondary"}`}
                  type="button"
                  onClick={() => {
                    setGameId(game.id);
                    setQuestionId(null);
                    setResult(null);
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

          {table?.showScores ? (
            <section className="scores">
              <h2>נקודות</h2>
              {table.scores.map((row) => (
                <div className="score-row" key={row.playerId}>
                  <span>{row.player?.name ?? "שחקן"}</span>
                  <strong>{row.points}</strong>
                  <div className="bar">
                    <span style={{ width: `${scoreBarPercent(row.points)}%` }} />
                  </div>
                </div>
              ))}
            </section>
          ) : null}

          {table ? (
            <>
              <section className="stack">
                <h2 style={{ color: "#fff8e8" }}>המסלול</h2>
                <div className="path">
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
              </section>

              {table.parentCard ? (
                <section className="card played-outside stack">
                  <h2>הקלף ששוחק</h2>
                  <p className="muted">{playersById.get(table.parentCard.playerId)?.name}</p>
                  <p>{table.parentCard.text}</p>
                  <button className="btn secondary" type="button" onClick={() => setWhyOpen((value) => !value)}>
                    למה הקלף הזה התקבל?
                  </button>
                  {whyOpen ? (
                    <div className="stack">
                      <p>{table.parentCard.justification}</p>
                      <p className="muted">השאלה: {table.questions.find((item) => item.id === table.parentCard?.questionId)?.text}</p>
                    </div>
                  ) : null}
                </section>
              ) : null}

              <section className="card question-card" id="current-question">
                <p className="muted">קלף השאלה</p>
                <p className="question-text">{table.question.text}</p>
              </section>

              <section className="map-frame">
                <h2>המפה של הבינה</h2>
                <div className="pred-grid">
                  {table.predictions
                    .filter((prediction) => !prediction.faceDown)
                    .map((prediction) => (
                      <button
                        key={prediction.id}
                        type="button"
                        className={`pred ${prediction.takenCardId ? "taken" : ""} ${
                          result?.matchedPredictionId === prediction.id ? "hit" : ""
                        }`}
                        onClick={() => setConfirmDeck(prediction)}
                      >
                        {prediction.text}
                        {prediction.takenCardId ? " · כבר נלקח" : ""}
                      </button>
                    ))}
                </div>
                <div className="facedown-row">
                  {table.predictions
                    .filter((prediction) => prediction.faceDown)
                    .map((prediction) => (
                      <button
                        key={prediction.id}
                        type="button"
                        className="facedown"
                        onClick={() => setConfirmDeck(prediction)}
                        aria-label="קלף הפוך"
                      />
                    ))}
                </div>
              </section>

              {confirmDeck ? (
                <section className="panel stack">
                  <p>
                    {confirmDeck.takenCardId
                      ? "הקלף כבר נלקח. לעבור לשאלה שהוא פתח?"
                      : "לקחת את הקלף מהחפיסה במחיר נקודה אחת?"}
                  </p>
                  <div className="row">
                    <button className="btn" type="button" onClick={() => takeDeck(confirmDeck)} disabled={busy}>
                      לאשר
                    </button>
                    <button className="btn secondary" type="button" onClick={() => setConfirmDeck(null)}>
                      לבטל
                    </button>
                  </div>
                </section>
              ) : null}

              {result ? (
                <section className="result stack">
                  <h2>{result.title}</h2>
                  <p>{result.justification}</p>
                  {result.clarify ? <p>{result.clarify}</p> : null}
                  {result.pointsNote ? <p>{result.pointsNote}</p> : null}
                </section>
              ) : null}

              <section className="card played-outside stack">
                <h2>התשובה שלך</h2>
                <p className="muted">השאלה: {table.question.text}</p>
                <textarea
                  value={answer}
                  onChange={(event) => setAnswer(event.target.value)}
                  placeholder="כתבו תשובה שהבינה לא צפתה"
                />
                {table.jokerEligible && table.jokerPreview ? (
                  <div className="stack">
                    <label className="row">
                      <input
                        type="checkbox"
                        checked={useJoker}
                        onChange={(event) => setUseJoker(event.target.checked)}
                      />
                      לשחק ג׳וקר
                    </label>
                    <p className="muted">
                      עכשיו {table.jokerPreview.current} · אחרי הצלחה {table.jokerPreview.success} · אחרי כישלון{" "}
                      {table.jokerPreview.fail}
                    </p>
                  </div>
                ) : null}
                <button className="btn" type="button" onClick={play} disabled={busy}>
                  לשחק את הקלף
                </button>
                {rejected ? (
                  <div className="row">
                    <button className="btn secondary" type="button" onClick={() => setAnswer(table.lastAttempt?.text ?? "")}>
                      לנסות שוב
                    </button>
                    <button className="btn gold" type="button" onClick={dispute} disabled={busy}>
                      לחלוק על הבינה ולפתוח את הענף
                    </button>
                  </div>
                ) : null}
              </section>

              {table.canInvite || table.invite ? (
                <section className="invite stack">
                  <h2>הזמנה</h2>
                  {table.invite ? (
                    <>
                      <p className="muted">יש הזמנה פתוחה לשאלה הזאת.</p>
                      <button className="btn" type="button" onClick={copyInvite}>
                        להעתיק את טקסט ההזמנה
                      </button>
                      {inviteText ? <textarea readOnly value={inviteText} /> : null}
                      {inviteUrl ? <p className="muted">{inviteUrl}</p> : null}
                      {table.invite.inviterId === player.id ? (
                        <button
                          className="btn danger"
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
                    <button className="btn" type="button" onClick={makeInvite} disabled={busy}>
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
                      <strong>{playersById.get(card.playerId)?.name}</strong>
                      <div>{card.text}</div>
                    </button>
                  ))}
                  {table.questionCards.length === 0 ? <p className="muted">עוד לא נענתה תשובה שהתקבלה.</p> : null}
                </div>
              </section>

              {table.myScore >= SCORE_CAP ? (
                <section className="panel stack">
                  <h2>תיבת 10 הנקודות</h2>
                  <p>מכאן רק הזמנה של שחקן חדש מוסיפה נקודות.</p>
                  <button className="btn gold" type="button" onClick={makeInvite} disabled={!table.canInvite || busy}>
                    להזמין שחקן חדש
                  </button>
                </section>
              ) : null}

              <section className="more stack">
                <button className="btn secondary" type="button" onClick={() => setMoreOpen((value) => !value)}>
                  עוד: הענפים והחוקים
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
                            className="btn secondary"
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
                        className="btn gold"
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
                          <p key={`${item.text}-${index}`}>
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
