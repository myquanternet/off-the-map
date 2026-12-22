import { JOKER_CAP_AT_10, SCORE_CAP } from "./config";
import type { ScoreDelta } from "./types";

export function isCapped(score: number): boolean {
  return score >= SCORE_CAP;
}

export function applyPositivePoints(
  score: number,
  amount: number,
  opts: { allowAtCap?: boolean } = {},
): number {
  if (amount <= 0) return score;
  if (isCapped(score) && !opts.allowAtCap) return score;
  return score + amount;
}

export function applyDeckCost(score: number): number {
  return Math.max(0, score - 1);
}

export function applyJokerSuccess(scoreAfterMove: number): number {
  const doubled = scoreAfterMove * 2;
  return JOKER_CAP_AT_10 ? Math.min(SCORE_CAP, doubled) : doubled;
}

export function applyJokerFail(): number {
  return 0;
}

export function jokerEligible(score: number, isFirstAttempt: boolean): boolean {
  return isFirstAttempt && score >= 1 && score < SCORE_CAP;
}

export function previewJoker(
  score: number,
  expectedGain: number,
): { current: number; success: number; fail: number } {
  const afterGain = applyPositivePoints(score, expectedGain);
  return {
    current: score,
    success: applyJokerSuccess(afterGain),
    fail: applyJokerFail(),
  };
}

export function surpriseGain(opts: {
  isFirstAttempt: boolean;
  alreadyClaimedSurprise: boolean;
  accepted: boolean;
}): number {
  if (!opts.accepted) return 0;
  if (!opts.isFirstAttempt) return 0;
  if (opts.alreadyClaimedSurprise) return 0;
  return 1;
}

export function continuationEligible(opts: {
  parentOwnerId: string | null;
  playerId: string;
  continuationAlreadyAwarded: boolean;
  source: "answer" | "dispute" | "deck";
}): boolean {
  if (opts.source !== "answer") return false;
  if (!opts.parentOwnerId) return false;
  if (opts.parentOwnerId === opts.playerId) return false;
  if (opts.continuationAlreadyAwarded) return false;
  return true;
}

export function inviteAwards(opts: {
  surprised: boolean;
  inviteeHasPlayedBefore: boolean;
}): { invitee: number; inviter: number; inviterAllowAtCap: boolean } {
  const inviterAllowAtCap = !opts.inviteeHasPlayedBefore;
  if (opts.surprised) {
    return { invitee: 3, inviter: 2, inviterAllowAtCap };
  }
  return { invitee: 0, inviter: 1, inviterAllowAtCap };
}

export function expectedJokerGain(opts: {
  isFirstAttempt: boolean;
  alreadyClaimedSurprise: boolean;
  continuation: boolean;
  isInvitee: boolean;
}): number {
  if (opts.isInvitee) {
    return 3 + (opts.continuation ? 2 : 0);
  }
  let gain = surpriseGain({
    isFirstAttempt: opts.isFirstAttempt,
    alreadyClaimedSurprise: opts.alreadyClaimedSurprise,
    accepted: true,
  });
  if (opts.continuation) gain += 2;
  return gain;
}

export function collectAcceptedDeltas(opts: {
  playerId: string;
  playerScore: number;
  isFirstAttempt: boolean;
  alreadyClaimedSurprise: boolean;
  parentOwnerId: string | null;
  parentOwnerScore: number;
  continuationAlreadyAwarded: boolean;
  isInvitee: boolean;
  inviterId: string | null;
  inviterScore: number;
  inviteeHasPlayedBefore: boolean;
}): ScoreDelta[] {
  const deltas: ScoreDelta[] = [];

  if (opts.isInvitee && opts.inviterId) {
    const awards = inviteAwards({
      surprised: true,
      inviteeHasPlayedBefore: opts.inviteeHasPlayedBefore,
    });
    const inviteeNext = applyPositivePoints(opts.playerScore, awards.invitee);
    if (inviteeNext !== opts.playerScore) {
      deltas.push({
        playerId: opts.playerId,
        delta: inviteeNext - opts.playerScore,
        reason: "invite_surprise",
      });
    }
    const inviterNext = applyPositivePoints(opts.inviterScore, awards.inviter, {
      allowAtCap: awards.inviterAllowAtCap,
    });
    if (inviterNext !== opts.inviterScore) {
      deltas.push({
        playerId: opts.inviterId,
        delta: inviterNext - opts.inviterScore,
        reason: "invite_surprise_inviter",
      });
    }
  } else {
    const surprise = surpriseGain({
      isFirstAttempt: opts.isFirstAttempt,
      alreadyClaimedSurprise: opts.alreadyClaimedSurprise,
      accepted: true,
    });
    const next = applyPositivePoints(opts.playerScore, surprise);
    if (next !== opts.playerScore) {
      deltas.push({
        playerId: opts.playerId,
        delta: next - opts.playerScore,
        reason: "surprise",
      });
    }
  }

  if (
    continuationEligible({
      parentOwnerId: opts.parentOwnerId,
      playerId: opts.playerId,
      continuationAlreadyAwarded: opts.continuationAlreadyAwarded,
      source: "answer",
    }) &&
    opts.parentOwnerId
  ) {
    const continuerScore =
      opts.playerScore +
      (deltas.find((d) => d.playerId === opts.playerId)?.delta ?? 0);
    const continuerNext = applyPositivePoints(continuerScore, 2);
    if (continuerNext !== continuerScore) {
      deltas.push({
        playerId: opts.playerId,
        delta: continuerNext - continuerScore,
        reason: "continuation",
      });
    }
    const ownerBase =
      opts.parentOwnerId === opts.inviterId
        ? opts.inviterScore +
          (deltas.find((d) => d.playerId === opts.parentOwnerId)?.delta ?? 0)
        : opts.parentOwnerScore;
    const ownerNext = applyPositivePoints(ownerBase, 2);
    if (ownerNext !== ownerBase) {
      deltas.push({
        playerId: opts.parentOwnerId,
        delta: ownerNext - ownerBase,
        reason: "continuation_owner",
      });
    }
  }

  return deltas;
}

export function collectMissInviteDeltas(opts: {
  inviterId: string;
  inviterScore: number;
  inviteeHasPlayedBefore: boolean;
}): ScoreDelta[] {
  const awards = inviteAwards({
    surprised: false,
    inviteeHasPlayedBefore: opts.inviteeHasPlayedBefore,
  });
  const next = applyPositivePoints(opts.inviterScore, awards.inviter, {
    allowAtCap: awards.inviterAllowAtCap,
  });
  if (next === opts.inviterScore) return [];
  return [
    {
      playerId: opts.inviterId,
      delta: next - opts.inviterScore,
      reason: "invite_miss",
    },
  ];
}

export function applyDeltas(
  scores: Record<string, number>,
  deltas: ScoreDelta[],
): Record<string, number> {
  const next = { ...scores };
  for (const delta of deltas) {
    next[delta.playerId] = (next[delta.playerId] ?? 0) + delta.delta;
  }
  return next;
}

export function scoreBarPercent(score: number): number {
  return Math.max(0, Math.min(100, (score / SCORE_CAP) * 100));
}
