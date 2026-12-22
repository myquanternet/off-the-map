import type { Card, JudgeResult, Prediction } from "./types";
import {
  extractTopic,
  isClearlyUnrelated,
  isTooShort,
  oneSentence,
  rewriteOpenQuestion,
  textsMatch,
} from "./text";

const COMMON_TAILS = [
  "בצורה זהירה ומדודה",
  "תוך שמירה על ערכים אנושיים",
  "עם דגש על חינוך והסברה",
  "בלי לוותר על אחריות אישית",
  "מתוך שיתוף פעולה רחב",
  "תוך הגנה על החלשים",
  "עם שקיפות מלאה",
  "בלי ריכוז כוח בידי מעטים",
  "תוך שמירה על פרטיות",
  "מתוך סקרנות ואחריות יחד",
];

export function demoDeal(question: string): string[] {
  const topic = extractTopic(question);
  return COMMON_TAILS.map((tail, index) => {
    const n = index + 1;
    return `תשובה ${n} על ${topic}: לפעול ${tail}`;
  });
}

export function demoJudge(opts: {
  question: string;
  answer: string;
  predictions: Prediction[];
  cards: Card[];
  pathCards: Card[];
}): JudgeResult {
  const { question, answer, predictions, cards, pathCards } = opts;
  if (isClearlyUnrelated(question, answer) && !isTooShort(answer)) {
    return {
      outcome: "too_far",
      justification: "אין קשר ברור בין התשובה לשאלה שעל השולחן.",
      matchedPredictionId: null,
      matchedCardId: null,
      clarify: null,
    };
  }

  if (isTooShort(answer)) {
    return {
      outcome: "need_more",
      justification: "התשובה קצרה מדי. למה הכוונה, ובאיזה מובן?",
      matchedPredictionId: null,
      matchedCardId: null,
      clarify: "אפשר לפרט קצת יותר למה התכוונת?",
    };
  }

  const played = [...cards, ...pathCards];
  const matchedCard = played.find((card) => !card.removed && textsMatch(card.text, answer));
  if (matchedCard) {
    return {
      outcome: "already_played",
      justification: oneSentence(`התשובה חוזרת על הקלף שכבר שוחק: ${matchedCard.text}.`),
      matchedPredictionId: null,
      matchedCardId: matchedCard.id,
      clarify: null,
    };
  }

  const matchedPrediction = predictions.find((prediction) => textsMatch(prediction.text, answer));
  if (matchedPrediction) {
    return {
      outcome: "predicted",
      justification: oneSentence(`התשובה תואמת את התחזית: ${matchedPrediction.text}.`),
      matchedPredictionId: matchedPrediction.id,
      matchedCardId: null,
      clarify: null,
    };
  }

  return {
    outcome: "off_map",
    justification: "התשובה לא הופיעה ברשימת התחזיות, ולכן היא פותחת כיוון חדש.",
    matchedPredictionId: null,
    matchedCardId: null,
    clarify: null,
  };
}

export function demoAsk(opts: {
  openingQuestion: string;
  cardText: string;
}): string {
  const topic = extractTopic(opts.openingQuestion);
  const card = extractTopic(opts.cardText);
  return rewriteOpenQuestion(`מה המשמעות של ${card} בתוך ${topic}?`, topic);
}
