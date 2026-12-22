import type { Card } from "./types";

export function canRemoveCard(opts: {
  card: Card;
  playerId: string;
  childCards: Card[];
}): { ok: boolean; reason?: string } {
  if (opts.card.removed) return { ok: false, reason: "missing" };
  if (opts.card.playerId !== opts.playerId) return { ok: false, reason: "not_owner" };
  if (opts.card.source === "deck") return { ok: false, reason: "deck" };
  if (opts.childCards.some((card) => !card.removed)) return { ok: false, reason: "continued" };
  return { ok: true };
}

export function inviteeHasAttemptsLeft(countedAttempts: number): boolean {
  return countedAttempts < 1;
}

export function deckTakeIsFreeNavigation(takenCardId: string | null): boolean {
  return Boolean(takenCardId);
}

export function needMoreCountsAsAttempt(): boolean {
  return false;
}

export function rejectedCountsAsAttempt(): boolean {
  return true;
}
