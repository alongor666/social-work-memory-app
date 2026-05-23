import { describe, expect, it } from 'vitest';
import { QUESTION_COUNTS, createSession, getSubjectForCategory, gradeAnswer, updateProgressAfterAnswer, type SocialWorkQuestion } from '../src/shared/quiz-engine';

const bank: SocialWorkQuestion[] = [
  ...Array.from({ length: 100 }, (_, index) => ({
    id: `single-${index + 1}-a`,
    knowledgePointId: `kp-${index + 1}`,
    subject: index < 50 ? '社会工作综合能力' : '社会工作实务',
    title: `知识点${index + 1}`,
    questionType: 'single' as const,
    question: `单选题${index + 1}`,
    options: [{ id: 'A', text: '正确' }, { id: 'B', text: '错误' }],
    answer: 'A',
    explanation: '解析',
    source: '测试',
  })),
  ...Array.from({ length: 100 }, (_, index) => ({
    id: `single-${index + 1}-b`,
    knowledgePointId: `kp-${index + 1}`,
    subject: index < 50 ? '社会工作综合能力' : '社会工作实务',
    title: `知识点${index + 1}`,
    questionType: 'single' as const,
    question: `单选变体${index + 1}`,
    options: [{ id: 'A', text: '正确' }, { id: 'B', text: '错误' }],
    answer: 'A',
    explanation: '解析',
    source: '测试',
  })),
  ...Array.from({ length: 100 }, (_, index) => ({
    id: `multiple-${index + 1}`,
    knowledgePointId: `kp-${index + 1}`,
    subject: index < 50 ? '社会工作综合能力' : '社会工作实务',
    title: `知识点${index + 1}`,
    questionType: 'multiple' as const,
    question: `多选题${index + 1}`,
    options: [{ id: 'A', text: '正确一' }, { id: 'B', text: '错误' }, { id: 'C', text: '正确二' }],
    answer: ['A', 'C'],
    explanation: '解析',
    source: '测试',
  })),
];

describe('quiz engine', () => {
  it('creates fixed-count sessions with unique knowledge points', () => {
    const session = createSession(bank, {}, () => 0.3);
    const counts = session.reduce<Record<string, number>>((memo, question) => {
      memo[question.questionType] = (memo[question.questionType] ?? 0) + 1;
      return memo;
    }, {});

    expect(session).toHaveLength(50);
    expect(counts).toEqual(QUESTION_COUNTS);
    expect(new Set(session.map((question) => question.knowledgePointId)).size).toBe(50);
  });

  it('grades multiple-choice answers independent of order', () => {
    expect(gradeAnswer({ questionType: 'multiple', answer: ['A', 'C'] }, ['C', 'A'])).toBe(true);
    expect(gradeAnswer({ questionType: 'multiple', answer: ['A', 'C'] }, ['A'])).toBe(false);
  });

  it('updates progress after wrong answers', () => {
    expect(updateProgressAfterAnswer(undefined, false, 2)).toEqual({
      attempts: 1,
      correct: 0,
      wrong: 1,
      streakCorrect: 0,
      lastAnsweredAt: 2,
    });
  });

  it('maps comprehensive category to the question bank subject name', () => {
    expect(getSubjectForCategory('comprehensive')).toBe('社会工作综合能力');
  });
});
