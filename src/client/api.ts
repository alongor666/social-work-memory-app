import type { ProgressMap, PublicSocialWorkQuestion, SocialWorkQuestion } from '../shared/quiz-engine';
import type { KnowledgePoint } from '../shared/knowledge-base';
import type { ReviewPlanItem } from '../shared/review-scheduler';

const TOKEN_KEY = 'sw-study-token-v1';
const LEARNER_KEY = 'sw-study-learner-v1';

export interface StudyLearner {
  id: string;
  displayName: string;
}

export interface MistakeBookItem {
  knowledgePointId: string;
  latestQuestionId: string;
  wrong: number;
  correct: number;
  attempts: number;
  streakCorrect: number;
  lastAnsweredAt: number;
  lastWrongAt: number;
  bookmarked: boolean;
  masteredAt?: number;
  history: Array<{
    questionId: string;
    selectedAnswer: unknown;
    correctAnswer: SocialWorkQuestion['answer'];
    answeredAt: number;
  }>;
  variants: number;
  question: PublicSocialWorkQuestion & { explanation?: string };
}

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: { message: string };
}

interface AuthPayload {
  learner: StudyLearner;
  token: string;
  progress: ProgressMap;
}

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export interface AnswerFeedback {
  isCorrect: boolean;
  correctAnswer: SocialWorkQuestion['answer'];
  explanation: string;
  progress: ProgressMap;
}

export interface QuizSessionPayload {
  id: string;
  category: string;
  currentIndex: number;
  questionIds: string[];
  answerIds: string[];
  startedAt: number;
  completedAt?: number;
  questions: PublicSocialWorkQuestion[];
}

export interface ReviewPlanPayload {
  dueCount: number;
  completedCount: number;
  items: Array<ReviewPlanItem & {
    title: string;
    subject?: string;
    examCategory?: string;
  }>;
}

export interface AdminUser {
  id: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
  disabledAt?: string;
}

export interface AdminUserSummary {
  learner: Pick<AdminUser, 'id' | 'displayName' | 'disabledAt'>;
  attempts: number;
  correct: number;
  accuracy: number;
  mistakeKnowledgePoints: number;
  todayReviewDueCount: number;
}

export function loadStoredAuth(): { token: string; learner: StudyLearner } | null {
  const token = localStorage.getItem(TOKEN_KEY);
  const learnerRaw = localStorage.getItem(LEARNER_KEY);
  if (!token || !learnerRaw) return null;
  try {
    return { token, learner: JSON.parse(learnerRaw) as StudyLearner };
  } catch {
    clearStoredAuth();
    return null;
  }
}

export function saveStoredAuth(token: string, learner: StudyLearner): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(LEARNER_KEY, JSON.stringify(learner));
}

export function clearStoredAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(LEARNER_KEY);
}

export async function loginLearner(displayName: string, studyCode: string): Promise<AuthPayload> {
  return request<AuthPayload>('/api/social-work/login', {
    method: 'POST',
    body: JSON.stringify({ displayName, studyCode }),
  });
}

export async function logoutLearner(token: string): Promise<void> {
  await request<{ revoked: boolean }>('/api/social-work/logout', { method: 'POST' }, token);
}

export async function fetchQuestions(token: string): Promise<PublicSocialWorkQuestion[]> {
  const payload = await request<{ questions: PublicSocialWorkQuestion[] }>('/api/social-work/questions', {}, token);
  return payload.questions;
}

export async function fetchProgress(token: string): Promise<ProgressMap> {
  const payload = await request<{ progress: ProgressMap }>('/api/social-work/progress', {}, token);
  return payload.progress;
}

export async function fetchMistakes(token: string, filter?: 'bookmarked'): Promise<MistakeBookItem[]> {
  const path = filter ? `/api/social-work/mistakes?filter=${filter}` : '/api/social-work/mistakes';
  const payload = await request<{ mistakes: MistakeBookItem[] }>(path, {}, token);
  return payload.mistakes;
}

export async function updateMistakeState(
  token: string,
  knowledgePointId: string,
  body: { bookmarked?: boolean; mastered?: boolean; updatedAt?: number },
): Promise<void> {
  await request<{ state: unknown }>(`/api/social-work/mistakes/${encodeURIComponent(knowledgePointId)}/state`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  }, token);
}

export async function createQuizSession(
  token: string,
  category: string,
  knowledgePointIds?: string[],
): Promise<QuizSessionPayload> {
  const payload = await request<{ session: QuizSessionPayload }>('/api/social-work/quiz-sessions', {
    method: 'POST',
    body: JSON.stringify({ category, knowledgePointIds }),
  }, token);
  return payload.session;
}

export async function fetchCurrentQuizSession(token: string): Promise<QuizSessionPayload | null> {
  const payload = await request<{ session: QuizSessionPayload | null }>('/api/social-work/quiz-sessions/current', {}, token);
  return payload.session;
}

export async function fetchKnowledgePoints(token: string): Promise<KnowledgePoint[]> {
  const payload = await request<{ knowledgePoints: KnowledgePoint[] }>('/api/social-work/knowledge-points', {}, token);
  return payload.knowledgePoints;
}

export async function fetchKnowledgePoint(token: string, id: string): Promise<KnowledgePoint> {
  const payload = await request<{ knowledgePoint: KnowledgePoint }>(`/api/social-work/knowledge-points/${encodeURIComponent(id)}`, {}, token);
  return payload.knowledgePoint;
}

export async function fetchReviewPlan(token: string): Promise<ReviewPlanPayload> {
  return request<ReviewPlanPayload>('/api/social-work/review-plan/today', {}, token);
}

export async function fetchAdminUsers(adminToken: string): Promise<AdminUser[]> {
  const payload = await request<{ users: AdminUser[] }>('/api/social-work/admin/users', {
    headers: adminHeaders(adminToken),
  });
  return payload.users;
}

export async function createAdminUser(
  adminToken: string,
  body: { displayName: string; studyCode: string },
): Promise<AdminUser> {
  const payload = await request<{ user: AdminUser }>('/api/social-work/admin/users', {
    method: 'POST',
    headers: adminHeaders(adminToken),
    body: JSON.stringify(body),
  });
  return payload.user;
}

export async function setAdminUserDisabled(
  adminToken: string,
  learnerId: string,
  disabled: boolean,
): Promise<AdminUser> {
  const payload = await request<{ user: AdminUser }>(`/api/social-work/admin/users/${encodeURIComponent(learnerId)}/disabled`, {
    method: 'PATCH',
    headers: adminHeaders(adminToken),
    body: JSON.stringify({ disabled }),
  });
  return payload.user;
}

export async function resetAdminUserPassword(
  adminToken: string,
  learnerId: string,
  studyCode: string,
): Promise<AdminUser> {
  const payload = await request<{ user: AdminUser }>(`/api/social-work/admin/users/${encodeURIComponent(learnerId)}/reset-password`, {
    method: 'POST',
    headers: adminHeaders(adminToken),
    body: JSON.stringify({ studyCode }),
  });
  return payload.user;
}

export async function fetchAdminUserSummary(adminToken: string, learnerId: string): Promise<AdminUserSummary> {
  const payload = await request<{ summary: AdminUserSummary }>(`/api/social-work/admin/users/${encodeURIComponent(learnerId)}/summary`, {
    headers: adminHeaders(adminToken),
  });
  return payload.summary;
}

function adminHeaders(adminToken: string): Record<string, string> {
  return { 'X-Social-Work-Admin-Token': adminToken };
}

export async function recordAnswer(
  token: string,
  body: {
    questionId: string;
    selectedAnswer: unknown;
    answeredAt: number;
  },
): Promise<AnswerFeedback> {
  return request<AnswerFeedback>('/api/social-work/answers', {
    method: 'POST',
    body: JSON.stringify(body),
  }, token);
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const payload = await response.json() as ApiEnvelope<T>;
  if (response.status === 401 && token) {
    clearStoredAuth();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sw-auth-expired'));
    }
    throw new ApiError(payload.error?.message ?? '学习会话已失效，请重新登录', 401);
  }
  if (!response.ok || !payload.success || !payload.data) {
    throw new ApiError(payload.error?.message ?? '请求失败', response.status);
  }
  return payload.data;
}
