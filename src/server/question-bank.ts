import { readFileSync } from 'node:fs';
import { getQuestionBankPath } from './paths.js';
import type { SocialWorkQuestion } from '../shared/quiz-engine.js';

let cachedBank: SocialWorkQuestion[] | null = null;

export function loadQuestionBank(): SocialWorkQuestion[] {
  if (cachedBank) return cachedBank;
  cachedBank = JSON.parse(readFileSync(getQuestionBankPath(), 'utf8')) as SocialWorkQuestion[];
  return cachedBank;
}

