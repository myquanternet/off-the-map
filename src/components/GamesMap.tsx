"use client";

import { useMemo, useState } from "react";

type Player = { id: string; name: string; color: string };
type Question = { id: string; gameId: string; parentCardId: string | null; text: string };
type Card = {
  id: string;
  gameId: string;
  questionId: string;
  playerId: string;
  text: string;
  source: string;
  usedJoker: boolean;
  removed: boolean;
  opensQuestionId: string | null;
  createdAt: string;
};
type Invite = { questionId: string; status: string };
type GameMap = {
  id: string;
  openingQuestion: string;
  questions: Question[];
  cards: Card[];
  invites: Invite[];
};

export function GamesMap({
  games,
  players,
  onOpen,
}: {
  games: GameMap[];
  players: Player[];
  onOpen: (gameId: string, questionId: string) => void;
}) {
  const events = useMemo(() => {
    const list: { gameId: string; kind: "question" | "card"; id: string; at: string }[] = [];
    for (const game of games) {
      for (const question of game.questions) {
        list.push({ gameId: game.id, kind: "question", id: question.id, at: question.id });
      }
      for (const card of game.cards) {
        list.push({ gameId: game.id, kind: "card", id: card.id, at: card.createdAt });
      }
    }
    return list;
  }, [games]);
  const [step, setStep] = useState(events.length);
  const visible = new Set(events.slice(0, step).map((event) => event.id));

  return (
    <section className="map-board">
      <div className="panel stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>מפת המשחקים</h2>
          <span className="tray-count tabular-nums">
            {step}/{events.length}
          </span>
        </div>
        <div className="legend">
          <span>
            <i className="swatch q" /> שאלה
          </span>
          <span style={{ color: "var(--emerald-hi)" }}>● יציאה מהמפה</span>
          <span style={{ color: "var(--gold-hi)" }}>★ ג׳וקר</span>
          <span>
            <i className="swatch deck" /> מהחפיסה
          </span>
          <span>
            <i className="swatch invite" /> הזמנה פתוחה
          </span>
        </div>
        <label className="muted">צמיחת העץ קלף אחר קלף</label>
        <input
          type="range"
          min={0}
          max={Math.max(events.length, 1)}
          value={step}
          onChange={(event) => setStep(Number(event.target.value))}
        />
        <div className="row">
          <button className="btn secondary small" type="button" onClick={() => setStep(0)}>
            מההתחלה
          </button>
          <button
            className="btn small"
            type="button"
            onClick={() => setStep((value) => Math.min(events.length, value + 1))}
          >
            הקלף הבא
          </button>
          <button className="btn secondary small" type="button" onClick={() => setStep(events.length)}>
            הכול
          </button>
        </div>
      </div>

      {games.map((game) => (
        <article key={game.id} className="panel stack">
          <h2>{game.openingQuestion}</h2>
          <div className="timeline-rail">
            <Tree
              game={game}
              players={players}
              visible={visible}
              onOpen={onOpen}
            />
          </div>
        </article>
      ))}
    </section>
  );
}

function Tree({
  game,
  players,
  visible,
  onOpen,
}: {
  game: GameMap;
  players: Player[];
  visible: Set<string>;
  onOpen: (gameId: string, questionId: string) => void;
}) {
  const root = game.questions.find((question) => !question.parentCardId);
  if (!root) return null;
  return (
    <QuestionNode
      game={game}
      question={root}
      players={players}
      visible={visible}
      onOpen={onOpen}
    />
  );
}

function QuestionNode({
  game,
  question,
  players,
  visible,
  onOpen,
}: {
  game: GameMap;
  question: Question;
  players: Player[];
  visible: Set<string>;
  onOpen: (gameId: string, questionId: string) => void;
}) {
  if (!visible.has(question.id)) return null;
  const cards = game.cards.filter((card) => card.questionId === question.id && !card.removed);
  const inviteOpen = game.invites.some(
    (invite) => invite.questionId === question.id && invite.status === "open",
  );
  return (
    <div className="stack">
      <div className="timeline-item">
        <span className="timeline-dot" />
        <button
          type="button"
          className="tree-card"
          onClick={() => onOpen(game.id, question.id)}
          style={{
            borderRightColor: "#6366f1",
            outline: inviteOpen ? "1px dashed #34d399" : undefined,
          }}
        >
          <span className="muted" style={{ fontSize: "0.75rem" }}>
            שאלה {inviteOpen ? "· הזמנה פתוחה" : ""}
          </span>
          <strong>{question.text}</strong>
        </button>
      </div>
      {cards.map((card) => {
        if (!visible.has(card.id)) return null;
        const player = players.find((item) => item.id === card.playerId);
        const child = game.questions.find((item) => item.id === card.opensQuestionId);
        const isDeck = card.source === "deck";
        return (
          <div key={card.id} className="timeline-rail" style={{ marginRight: 6 }}>
            <div className="timeline-item">
              <span className={`timeline-dot ${isDeck ? "deck" : "win"}`} />
              <div
                className="tree-card"
                style={{ borderRightColor: isDeck ? "#f59e0b" : "#10b981" }}
              >
                <div className="row" style={{ fontSize: "0.8rem" }}>
                  <span
                    className="swatch"
                    style={{
                      background: isDeck ? "transparent" : player?.color ?? "#34d399",
                      border: isDeck ? `2px solid ${player?.color ?? "#f59e0b"}` : undefined,
                    }}
                  />
                  <strong>{player?.name ?? "שחקן"}</strong>
                  {card.usedJoker ? <span style={{ color: "var(--gold-hi)" }}>★ ג׳וקר</span> : null}
                  {isDeck ? <span className="muted">· מהחפיסה</span> : null}
                </div>
                <div style={{ fontSize: "0.92rem" }}>{card.text}</div>
              </div>
            </div>
            {child ? (
              <QuestionNode
                game={game}
                question={child}
                players={players}
                visible={visible}
                onOpen={onOpen}
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
