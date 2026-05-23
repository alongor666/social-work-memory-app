import { readFileSync } from 'node:fs';
import { getQuestionBankPath } from './paths.js';
import type { PublicSocialWorkQuestion, SocialWorkQuestion } from '../shared/quiz-engine.js';

let cachedBank: SocialWorkQuestion[] | null = null;
let cachedPublicBank: PublicSocialWorkQuestion[] | null = null;

export function loadQuestionBank(): SocialWorkQuestion[] {
  if (cachedBank) return cachedBank;
  cachedBank = JSON.parse(readFileSync(getQuestionBankPath(), 'utf8')) as SocialWorkQuestion[];
  return cachedBank;
}

export function loadPublicQuestionBank(): PublicSocialWorkQuestion[] {
  if (cachedPublicBank) return cachedPublicBank;
  cachedPublicBank = loadQuestionBank().map(toPublicQuestion);
  return cachedPublicBank;
}

export function findQuestionById(questionId: string): SocialWorkQuestion | null {
  return loadQuestionBank().find((question) => question.id === questionId) ?? null;
}

export function toPublicQuestion(question: SocialWorkQuestion): PublicSocialWorkQuestion {
  const { answer: _answer, explanation: _explanation, sourceExcerpt: _sourceExcerpt, ...publicQuestion } = question;
  return publicQuestion;
}
