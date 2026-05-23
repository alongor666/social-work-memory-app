import type { ProgressMap, ProgressRow } from './quiz-engine.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export type ReviewPriority = 'urgent' | 'high' | 'medium' | 'low';

export interface ReviewPlanItem {
  knowledgePointId: string;
  attempts: number;
  correct: number;
  wrong: number;
  streakCorrect: number;
  lastAnsweredAt: number;
  accuracy: number;
  dueAt: number;
  priority: ReviewPriority;
  reason: string;
  completedToday: boolean;
}

export interface ReviewPlan {
  dueCount: number;
  completedCount: number;
  items: ReviewPlanItem[];
}

export function buildReviewPlan(progress: ProgressMap, now = Date.now()): ReviewPlan {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const items = Object.entries(progress)
    .filter(([, row]) => row.attempts > 0)
    .map(([knowledgePointId, row]) => toReviewItem(knowledgePointId, row, now, startOfToday.getTime()))
    .sort((a, b) => compareReviewItems(a, b, now));

  return {
    dueCount: items.filter((item) => item.dueAt <= now).length,
    completedCount: items.filter((item) => item.completedToday).length,
    items,
  };
}

function toReviewItem(
  knowledgePointId: string,
  row: ProgressRow,
  now: number,
  startOfToday: number,
): ReviewPlanItem {
  const accuracy = row.attempts === 0 ? 0 : row.correct / row.attempts;
  const schedule = getSchedule(row, accuracy, now);
  return {
    knowledgePointId,
    attempts: row.attempts,
    correct: row.correct,
    wrong: row.wrong,
    streakCorrect: row.streakCorrect,
    lastAnsweredAt: row.lastAnsweredAt,
    accuracy,
    dueAt: schedule.dueAt,
    priority: schedule.priority,
    reason: schedule.reason,
    completedToday: row.lastAnsweredAt >= startOfToday && schedule.dueAt > now,
  };
}

function getSchedule(
  row: ProgressRow,
  accuracy: number,
  now: number,
): Pick<ReviewPlanItem, 'dueAt' | 'priority' | 'reason'> {
  if (row.wrong > 0 && row.streakCorrect === 0) {
    return {
      dueAt: row.lastAnsweredAt,
      priority: 'urgent',
      reason: '最近答错，需要当天回炉',
    };
  }

  if (accuracy < 0.6) {
    return {
      dueAt: row.lastAnsweredAt + DAY_MS,
      priority: 'high',
      reason: '正确率低于 60%',
    };
  }

  if (row.wrong > 0 && now - row.lastAnsweredAt >= 7 * DAY_MS) {
    return {
      dueAt: row.lastAnsweredAt + 7 * DAY_MS,
      priority: 'medium',
      reason: '曾经答错且 7 天未练',
    };
  }

  const intervalDays = getIntervalDays(row.streakCorrect);
  return {
    dueAt: row.lastAnsweredAt + intervalDays * DAY_MS,
    priority: 'low',
    reason: `连续答对 ${row.streakCorrect} 次，按 ${intervalDays} 天间隔复习`,
  };
}

function getIntervalDays(streakCorrect: number): number {
  if (streakCorrect <= 1) return 1;
  if (streakCorrect === 2) return 3;
  if (streakCorrect === 3) return 7;
  return 14;
}

function compareReviewItems(a: ReviewPlanItem, b: ReviewPlanItem, now: number): number {
  const priorityOrder: Record<ReviewPriority, number> = {
    urgent: 0,
    high: 1,
    medium: 2,
    low: 3,
  };
  const dueDelta = Number(a.dueAt > now) - Number(b.dueAt > now);
  if (dueDelta !== 0) return dueDelta;
  const priorityDelta = priorityOrder[a.priority] - priorityOrder[b.priority];
  if (priorityDelta !== 0) return priorityDelta;
  if (a.dueAt !== b.dueAt) return a.dueAt - b.dueAt;
  return a.knowledgePointId.localeCompare(b.knowledgePointId);
}
