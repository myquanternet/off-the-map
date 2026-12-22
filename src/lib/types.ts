export type JudgeOutcome =
  | "off_map"
  | "predicted"
  | "already_played"
  | "too_far"
  | "need_more";

export type CardSource = "answer" | "dispute" | "deck";

export type InviteStatus = "open" | "closed" | "cancelled";

export const OUTCOME_HE: Record<JudgeOutcome, string> = {
  off_map: "יצאת מהמפה!",
  predicted: "הבינה צפתה את זה",
  already_played: "הקלף הזה כבר שוחק",
  too_far: "רחוק מדי מהשאלה",
  need_more: "צריך לומר קצת יותר",
};

export type Player = {
  id: string;
  name: string;
  color: string;
};

export type Prediction = {
  id: string;
  questionId: string;
  idx: number;
  text: string;
  hidden: boolean;
  revealed: boolean;
  takenCardId: string | null;
};

export type Question = {
  id: string;
  gameId: string;
  parentCardId: string | null;
  text: string;
  createdAt: string;
};

export type Card = {
  id: string;
  gameId: string;
  questionId: string;
  playerId: string;
  text: string;
  justification: string;
  source: CardSource;
  predictionId: string | null;
  opensQuestionId: string | null;
  usedJoker: boolean;
  removed: boolean;
  continuationAwarded: boolean;
  createdAt: string;
};

export type Attempt = {
  id: string;
  gameId: string;
  questionId: string;
  playerId: string;
  text: string;
  outcome: JudgeOutcome;
  justification: string;
  matchedPredictionId: string | null;
  matchedCardId: string | null;
  counted: boolean;
  usedJoker: boolean;
  inviteId: string | null;
  createdAt: string;
};

export type Invite = {
  id: string;
  gameId: string;
  questionId: string;
  inviterId: string;
  token: string;
  status: InviteStatus;
  inviteeId: string | null;
  createdAt: string;
};

export type ScoreRow = {
  gameId: string;
  playerId: string;
  points: number;
};

export type Game = {
  id: string;
  openingQuestion: string;
  createdBy: string;
  createdAt: string;
  version: number;
};

export type JudgeResult = {
  outcome: JudgeOutcome;
  justification: string;
  matchedPredictionId: string | null;
  matchedCardId: string | null;
  clarify: string | null;
};

export type ScoreDelta = {
  playerId: string;
  delta: number;
  reason: string;
};
