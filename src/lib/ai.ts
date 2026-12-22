import { demoAsk, demoDeal, demoJudge } from "./demo-ai";
import { openaiAsk, openaiDeal, openaiJudge } from "./openai-ai";
import type { Card, JudgeResult, Prediction } from "./types";

export function isDemoMode(): boolean {
  return (process.env.OPENAI_API_KEY?.trim() ?? "") === "";
}

export async function dealPredictions(question: string, openingQuestion: string): Promise<string[]> {
  if (isDemoMode()) return demoDeal(question);
  return openaiDeal(question, openingQuestion);
}

export async function judgeAnswer(opts: {
  openingQuestion: string;
  question: string;
  answer: string;
  predictions: Prediction[];
  cards: Card[];
  pathCards: Card[];
}): Promise<JudgeResult> {
  if (isDemoMode()) return demoJudge(opts);
  return openaiJudge(opts);
}

export async function askFollowUp(opts: {
  openingQuestion: string;
  question: string;
  cardText: string;
}): Promise<string> {
  if (isDemoMode()) return demoAsk(opts);
  return openaiAsk(opts);
}
