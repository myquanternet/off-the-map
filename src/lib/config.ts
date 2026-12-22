/** Points at which a player is capped. From 10 up, only inviting a new player adds points. */
export const SCORE_CAP = 10;

/**
 * Open design question from the spec:
 * a Joker played below 10 can push a player above 10 (for example 8 → 16).
 * Leave false to keep doubling freely. Set true to stop a successful Joker at 10.
 */
export const JOKER_CAP_AT_10 = false;

export const MAX_NAME_LENGTH = 40;
export const MAX_QUESTION_LENGTH = 280;
export const MAX_ANSWER_LENGTH = 400;
export const MIN_ANSWER_CHARS = 8;
export const POLL_MS = 2500;
