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
      <div className="legend">
        <span>
          <i className="swatch q" /> שאלה
        </span>
        <span>★ ג׳וקר</span>
        <span>
          <i className="swatch deck" /> קלף מהחפיסה
        </span>
        <span>
          <i className="swatch invite" /> הזמנה פתוחה
        </span>
      </div>
      <div className="panel stack">
        <label className="muted">צמיחת העץ קלף אחר קלף</label>
        <input
          type="range"
          min={0}
          max={Math.max(events.length, 1)}
          value={step}
          onChange={(event) => setStep(Number(event.target.value))}
        />
        <div className="row">
          <button className="btn secondary" type="button" onClick={() => setStep(0)}>
            מההתחלה
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => setStep((value) => Math.min(events.length, value + 1))}
          >
            הקלף הבא
          </button>
        </div>
      </div>
      {games.map((game) => (
        <article key={game.id} className="panel stack">
          <h2>{game.openingQuestion}</h2>
          <Tree
            game={game}
            players={players}
            visible={visible}
            onOpen={onOpen}
          />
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
      <button
        type="button"
        className="tree-card"
        onClick={() => onOpen(game.id, question.id)}
        style={{
          borderRightColor: "#c62828",
          outline: inviteOpen ? "2px dashed #c9a227" : undefined,
        }}
      >
        <strong>■ {question.text}</strong>
      </button>
      {cards.map((card) => {
        if (!visible.has(card.id)) return null;
        const player = players.find((item) => item.id === card.playerId);
        const child = game.questions.find((item) => item.id === card.opensQuestionId);
        return (
          <div key={card.id} style={{ paddingRight: 14 }}>
            <div
              className="tree-card"
              style={{ borderRightColor: player?.color ?? "#c62828" }}
            >
              <div className="row">
                <span
                  className="swatch"
                  style={{
                    background: card.source === "deck" ? "transparent" : player?.color,
                    border: card.source === "deck" ? `2px solid ${player?.color}` : undefined,
                    borderRadius: "50%",
                  }}
                />
                <strong>{player?.name ?? "שחקן"}</strong>
                {card.usedJoker ? <span>★</span> : null}
                {card.source === "deck" ? <span>קלף מהחפיסה</span> : null}
              </div>
              <div>{card.text}</div>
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
