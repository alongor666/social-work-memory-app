import type { PublicSocialWorkQuestion, SocialWorkQuestion } from '../shared/quiz-engine';

export interface KpItem {
  id: string;
  label: string;
  mastery: number;
  subject: string;
  attempts: number;
}

export interface AnswerRecord {
  question: PublicSocialWorkQuestion;
  selectedAnswer: unknown;
  isCorrect: boolean;
  correctAnswer: SocialWorkQuestion['answer'];
  explanation: string;
}
