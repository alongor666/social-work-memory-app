import { describe, expect, it } from 'vitest';
import { buildReviewPlan } from '../src/shared/review-scheduler';
import type { ProgressMap } from '../src/shared/quiz-engine';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 4, 23, 9, 0, 0);

describe('review scheduler', () => {
  it('prioritizes wrong, low-accuracy, stale-wrong, and spaced review items deterministically', () => {
    const progress: ProgressMap = {
      'kp-wrong-today': row({ attempts: 3, correct: 1, wrong: 2, streakCorrect: 0, lastAnsweredAt: NOW - 2 * 60 * 60 * 1000 }),
      'kp-low-accuracy': row({ attempts: 5, correct: 2, wrong: 3, streakCorrect: 1, lastAnsweredAt: NOW - 2 * DAY }),
      'kp-stale-wrong': row({ attempts: 4, correct: 3, wrong: 1, streakCorrect: 3, lastAnsweredAt: NOW - 8 * DAY }),
      'kp-spaced': row({ attempts: 4, correct: 4, wrong: 0, streakCorrect: 4, lastAnsweredAt: NOW - 10 * DAY }),
      'kp-fresh': row({ attempts: 2, correct: 2, wrong: 0, streakCorrect: 2, lastAnsweredAt: NOW - 2 * 60 * 60 * 1000 }),
    };

    const plan = buildReviewPlan(progress, NOW);

    expect(plan.dueCount).toBe(3);
    expect(plan.completedCount).toBe(1);
    expect(plan.items.map((item) => item.knowledgePointId)).toEqual([
      'kp-wrong-today',
      'kp-low-accuracy',
      'kp-stale-wrong',
      'kp-fresh',
      'kp-spaced',
    ]);
    expect(plan.items[0]).toMatchObject({
      knowledgePointId: 'kp-wrong-today',
      dueAt: NOW - 2 * 60 * 60 * 1000,
      priority: 'urgent',
      reason: '最近答错，需要当天回炉',
    });
    expect(plan.items[1]).toMatchObject({
      knowledgePointId: 'kp-low-accuracy',
      dueAt: NOW - DAY,
      priority: 'high',
      reason: '正确率低于 60%',
    });
    expect(plan.items[2]).toMatchObject({
      knowledgePointId: 'kp-stale-wrong',
      dueAt: NOW - DAY,
      priority: 'medium',
      reason: '曾经答错且 7 天未练',
    });
    expect(plan.items.find((item) => item.knowledgePointId === 'kp-spaced')).toMatchObject({
      knowledgePointId: 'kp-spaced',
      dueAt: NOW + 4 * DAY,
      priority: 'low',
      reason: '连续答对 4 次，按 14 天间隔复习',
    });
  });
});

function row(input: ProgressMap[string]): ProgressMap[string] {
  return input;
}
