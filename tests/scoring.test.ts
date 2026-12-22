import { describe, expect, it } from "vitest";
import { JOKER_CAP_AT_10, SCORE_CAP } from "../src/lib/config";
import {
  applyDeckCost,
  applyJokerFail,
  applyJokerSuccess,
  applyPositivePoints,
  collectAcceptedDeltas,
  collectMissInviteDeltas,
  continuationEligible,
  inviteAwards,
  jokerEligible,
  previewJoker,
  surpriseGain,
} from "../src/lib/scoring";
import { demoJudge } from "../src/lib/demo-ai";
import {
  canRemoveCard,
  deckTakeIsFreeNavigation,
  inviteeHasAttemptsLeft,
  needMoreCountsAsAttempt,
} from "../src/lib/rules";
import type { Card, Prediction } from "../src/lib/types";

describe("scoring rules", () => {
  it("awards one point for a first-attempt surprise", () => {
    expect(
      surpriseGain({ isFirstAttempt: true, alreadyClaimedSurprise: false, accepted: true }),
    ).toBe(1);
  });

  it("does not award a surprise point on a later attempt", () => {
    expect(
      surpriseGain({ isFirstAttempt: false, alreadyClaimedSurprise: false, accepted: true }),
    ).toBe(0);
  });

  it("does not re-earn a surprise point after removing a card", () => {
    expect(
      surpriseGain({ isFirstAttempt: true, alreadyClaimedSurprise: true, accepted: true }),
    ).toBe(0);
  });

  it("gives two points to each player when continuing another player's card once", () => {
    expect(
      continuationEligible({
        parentOwnerId: "a",
        playerId: "b",
        continuationAlreadyAwarded: false,
        source: "answer",
      }),
    ).toBe(true);
    expect(
      continuationEligible({
        parentOwnerId: "a",
        playerId: "b",
        continuationAlreadyAwarded: true,
        source: "answer",
      }),
    ).toBe(false);
  });

  it("does not award continuation points for a deck draw", () => {
    expect(
      continuationEligible({
        parentOwnerId: "a",
        playerId: "b",
        continuationAlreadyAwarded: false,
        source: "deck",
      }),
    ).toBe(false);
  });

  it("charges one point for a deck card and never goes below zero", () => {
    expect(applyDeckCost(3)).toBe(2);
    expect(applyDeckCost(0)).toBe(0);
  });

  it("caps ordinary gains at 10", () => {
    expect(applyPositivePoints(10, 1)).toBe(10);
    expect(applyPositivePoints(9, 1)).toBe(10);
    expect(SCORE_CAP).toBe(10);
  });

  it("lets a capped inviter gain points only when inviting a new player", () => {
    const fresh = collectMissInviteDeltas({
      inviterId: "host",
      inviterScore: 10,
      inviteeHasPlayedBefore: false,
    });
    expect(fresh).toEqual([{ playerId: "host", delta: 1, reason: "invite_miss" }]);
    const veteran = collectMissInviteDeltas({
      inviterId: "host",
      inviterScore: 10,
      inviteeHasPlayedBefore: true,
    });
    expect(veteran).toEqual([]);
  });

  it("gives the invitee 3 points on a surprise and 2 to the inviter", () => {
    expect(inviteAwards({ surprised: true, inviteeHasPlayedBefore: false })).toEqual({
      invitee: 3,
      inviter: 2,
      inviterAllowAtCap: true,
    });
    const deltas = collectAcceptedDeltas({
      playerId: "guest",
      playerScore: 0,
      isFirstAttempt: true,
      alreadyClaimedSurprise: false,
      parentOwnerId: "host",
      parentOwnerScore: 4,
      continuationAlreadyAwarded: true,
      isInvitee: true,
      inviterId: "host",
      inviterScore: 4,
      inviteeHasPlayedBefore: false,
    });
    expect(deltas.find((item) => item.playerId === "guest")?.delta).toBe(3);
    expect(deltas.find((item) => item.playerId === "host")?.delta).toBe(2);
  });
});

describe("joker", () => {
  it("is available only on the first attempt with 1 to 9 points", () => {
    expect(jokerEligible(0, true)).toBe(false);
    expect(jokerEligible(1, true)).toBe(true);
    expect(jokerEligible(9, true)).toBe(true);
    expect(jokerEligible(10, true)).toBe(false);
    expect(jokerEligible(4, false)).toBe(false);
  });

  it("previews current, success, and zero on failure", () => {
    const preview = previewJoker(4, 1);
    expect(preview.current).toBe(4);
    expect(preview.fail).toBe(0);
    expect(preview.success).toBe(applyJokerSuccess(5));
  });

  it("doubles freely on success unless the open cap is enabled", () => {
    expect(applyJokerSuccess(8)).toBe(JOKER_CAP_AT_10 ? 10 : 16);
    expect(applyJokerFail()).toBe(0);
  });
});

describe("five judging outcomes", () => {
  const predictions: Prediction[] = [
    {
      id: "p1",
      questionId: "q",
      idx: 0,
      text: "אנושות ששומרת על ערכים אנושיים",
      hidden: false,
      revealed: false,
      takenCardId: null,
    },
  ];
  const cards: Card[] = [
    {
      id: "c1",
      gameId: "g",
      questionId: "q",
      playerId: "a",
      text: "אנושות ששומרת על סקרנות גם כשהמכונות יודעות יותר",
      justification: "ok",
      source: "answer",
      predictionId: null,
      opensQuestionId: "q2",
      usedJoker: false,
      removed: false,
      continuationAwarded: false,
      createdAt: "",
    },
  ];

  it("returns off_map for an unforeseen answer", () => {
    const result = demoJudge({
      question: "איזו אנושות אנחנו רוצים להיות בעידן ה-ASI?",
      answer: "אנושות שמודדת הצלחה לפי איכות הקשב בין אנשים",
      predictions,
      cards,
      pathCards: [],
    });
    expect(result.outcome).toBe("off_map");
  });

  it("returns predicted when the answer matches a forecast", () => {
    const result = demoJudge({
      question: "איזו אנושות אנחנו רוצים להיות בעידן ה-ASI?",
      answer: "אנושות ששומרת על ערכים אנושיים",
      predictions,
      cards,
      pathCards: [],
    });
    expect(result.outcome).toBe("predicted");
    expect(result.matchedPredictionId).toBe("p1");
  });

  it("returns already_played when the card was already used", () => {
    const result = demoJudge({
      question: "איזו אנושות אנחנו רוצים להיות בעידן ה-ASI?",
      answer: "אנושות ששומרת על סקרנות גם כשהמכונות יודעות יותר",
      predictions,
      cards,
      pathCards: [],
    });
    expect(result.outcome).toBe("already_played");
  });

  it("returns too_far when the answer is unrelated", () => {
    const result = demoJudge({
      question: "איזו אנושות אנחנו רוצים להיות בעידן ה-ASI?",
      answer: "פיצה עם זיתים ביום שלישי",
      predictions,
      cards,
      pathCards: [],
    });
    expect(result.outcome).toBe("too_far");
  });

  it("returns need_more for a short answer that is not an attempt", () => {
    const result = demoJudge({
      question: "איזו אנושות אנחנו רוצים להיות בעידן ה-ASI?",
      answer: "כן",
      predictions,
      cards,
      pathCards: [],
    });
    expect(result.outcome).toBe("need_more");
    expect(needMoreCountsAsAttempt()).toBe(false);
  });
});

describe("deck, invites, and card removal", () => {
  const leaf: Card = {
    id: "c1",
    gameId: "g",
    questionId: "q",
    playerId: "a",
    text: "תשובה",
    justification: "ok",
    source: "answer",
    predictionId: null,
    opensQuestionId: "q2",
    usedJoker: false,
    removed: false,
    continuationAwarded: false,
    createdAt: "",
  };

  it("lets a player remove an unused leaf and undo immediately", () => {
    expect(canRemoveCard({ card: leaf, playerId: "a", childCards: [] }).ok).toBe(true);
    expect(canRemoveCard({ card: { ...leaf, removed: true }, playerId: "a", childCards: [] }).ok).toBe(
      false,
    );
  });

  it("blocks removal of a deck card or a card someone continued", () => {
    expect(canRemoveCard({ card: { ...leaf, source: "deck" }, playerId: "a", childCards: [] }).ok).toBe(
      false,
    );
    expect(
      canRemoveCard({
        card: leaf,
        playerId: "a",
        childCards: [{ ...leaf, id: "c2", playerId: "b" }],
      }).ok,
    ).toBe(false);
  });

  it("treats a taken deck card as free navigation and limits invitees to one attempt", () => {
    expect(deckTakeIsFreeNavigation("card-1")).toBe(true);
    expect(deckTakeIsFreeNavigation(null)).toBe(false);
    expect(inviteeHasAttemptsLeft(0)).toBe(true);
    expect(inviteeHasAttemptsLeft(1)).toBe(false);
  });
});
