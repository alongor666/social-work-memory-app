import crypto from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import bcrypt from 'bcrypt';
import type { ProgressRow, SubjectCategory } from '../shared/quiz-engine.js';

const STORE_WARN_THRESHOLD_BYTES = 10 * 1024 * 1024;
const DEFAULT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface StudyLearner {
  id: string;
  displayName: string;
}

export interface AnswerInput {
  learnerId: string;
  questionId: string;
  knowledgePointId: string;
  questionType: string;
  selectedAnswer: unknown;
  correctAnswer: unknown;
  isCorrect: boolean;
  answeredAt: number;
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
  history: MistakeHistoryItem[];
}

export interface MistakeHistoryItem {
  questionId: string;
  selectedAnswer: unknown;
  correctAnswer: unknown;
  answeredAt: number;
}

interface MistakeState {
  learnerId: string;
  knowledgePointId: string;
  bookmarked: boolean;
  masteredAt?: number;
  updatedAt: number;
}

export interface StoredQuizSession {
  id: string;
  learnerId: string;
  category: SubjectCategory;
  questionIds: string[];
  currentIndex: number;
  answerIds: string[];
  startedAt: number;
  completedAt?: number;
}

interface StoredLearner extends StudyLearner {
  studyCodeHash: string;
  createdAt: string;
  updatedAt: string;
  disabledAt?: string;
}

interface StoredSession {
  token: string;
  learnerId: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt?: string;
}

interface StoreData {
  learners: StoredLearner[];
  sessions: StoredSession[];
  quizSessions: StoredQuizSession[];
  mistakeStates: MistakeState[];
  answerHistory: AnswerInput[];
  progress: Record<string, Record<string, ProgressRow>>;
}

export class StudyStore {
  private data: StoreData;

  constructor(private readonly storePath: string) {
    mkdirSync(dirname(storePath), { recursive: true });
    this.data = this.load();
  }

  ensureLearnerWithHash(displayName: string, studyCodeHash: string): StudyLearner {
    const normalizedName = normalizeDisplayName(displayName);
    const existing = this.findStoredLearnerByName(normalizedName);
    if (existing) {
      if (existing.studyCodeHash !== studyCodeHash) {
        existing.studyCodeHash = studyCodeHash;
        existing.updatedAt = nowIso();
        this.flush();
      }
      return toPublicLearner(existing);
    }

    const learner: StoredLearner = {
      id: crypto.randomUUID(),
      displayName: normalizedName,
      studyCodeHash,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.data.learners.push(learner);
    this.flush();
    return toPublicLearner(learner);
  }

  createLearner(displayName: string, studyCodeHash: string): StudyLearner {
    const normalizedName = normalizeDisplayName(displayName);
    const existing = this.findStoredLearnerByName(normalizedName);
    if (existing) {
      throw new Error('用户已存在');
    }
    const learner: StoredLearner = {
      id: crypto.randomUUID(),
      displayName: normalizedName,
      studyCodeHash,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    this.data.learners.push(learner);
    this.flush();
    return toPublicLearner(learner);
  }

  loginLearner(displayName: string, studyCode: string): StudyLearner {
    const normalizedName = normalizeDisplayName(displayName);
    const learner = this.findStoredLearnerByName(normalizedName);
    if (!learner || learner.disabledAt || !bcrypt.compareSync(studyCode, learner.studyCodeHash)) {
      throw new Error('用户名或密码错误');
    }
    return toPublicLearner(learner);
  }

  hasLearnerDisplayName(displayName: string): boolean {
    return Boolean(this.findStoredLearnerByName(normalizeDisplayName(displayName)));
  }

  isLearnerDisabled(learnerId: string): boolean {
    return Boolean(this.getStoredLearner(learnerId).disabledAt);
  }

  isLearnerDisplayNameDisabled(displayName: string): boolean {
    return Boolean(this.findStoredLearnerByName(normalizeDisplayName(displayName))?.disabledAt);
  }

  createSession(learnerId: string, ttlMs = DEFAULT_SESSION_TTL_MS): string {
    if (this.getStoredLearner(learnerId).disabledAt) {
      throw new Error('用户已禁用');
    }
    const createdAt = Date.now();
    const token = `sws_${crypto.randomBytes(32).toString('hex')}`;
    this.data.sessions.push({
      token,
      learnerId,
      createdAt: isoFromMs(createdAt),
      lastSeenAt: isoFromMs(createdAt),
      expiresAt: isoFromMs(createdAt + ttlMs),
    });
    this.flush();
    return token;
  }

  getLearnerBySession(token: string): StudyLearner | null {
    this.cleanupExpiredSessions();
    const session = this.data.sessions.find((item) => item.token === token);
    if (!session) return null;
    if (session.revokedAt || isExpired(session.expiresAt)) return null;
    const learner = this.data.learners.find((item) => item.id === session.learnerId);
    if (!learner || learner.disabledAt) return null;
    session.lastSeenAt = nowIso();
    this.flush();
    return toPublicLearner(learner);
  }

  revokeSession(token: string): boolean {
    const session = this.data.sessions.find((item) => item.token === token);
    if (!session || session.revokedAt) return false;
    session.revokedAt = nowIso();
    this.flush();
    return true;
  }

  cleanupExpiredSessions(now = Date.now()): number {
    const before = this.data.sessions.length;
    this.data.sessions = this.data.sessions.filter((session) =>
      !session.revokedAt && new Date(session.expiresAt).getTime() > now,
    );
    const removed = before - this.data.sessions.length;
    if (removed > 0) this.flush();
    return removed;
  }

  createQuizSession(input: {
    learnerId: string;
    category: SubjectCategory;
    questionIds: string[];
    startedAt?: number;
  }): StoredQuizSession {
    this.ensureLearner(input.learnerId);
    const session: StoredQuizSession = {
      id: crypto.randomUUID(),
      learnerId: input.learnerId,
      category: input.category,
      questionIds: [...input.questionIds],
      currentIndex: 0,
      answerIds: [],
      startedAt: input.startedAt ?? Date.now(),
    };
    this.data.quizSessions.push(session);
    this.flush();
    return cloneJson(session);
  }

  getCurrentQuizSession(learnerId: string): StoredQuizSession | null {
    this.ensureLearner(learnerId);
    const session = [...this.data.quizSessions]
      .filter((item) => item.learnerId === learnerId && !item.completedAt)
      .sort((a, b) => b.startedAt - a.startedAt)[0];
    return session ? cloneJson(session) : null;
  }

  advanceCurrentQuizSession(learnerId: string, questionId: string, answeredAt = Date.now()): StoredQuizSession | null {
    this.ensureLearner(learnerId);
    const session = this.data.quizSessions
      .filter((item) => item.learnerId === learnerId && !item.completedAt)
      .sort((a, b) => b.startedAt - a.startedAt)[0];
    if (!session || session.questionIds[session.currentIndex] !== questionId) return session ? cloneJson(session) : null;

    session.answerIds.push(questionId);
    session.currentIndex += 1;
    if (session.currentIndex >= session.questionIds.length) {
      session.completedAt = answeredAt;
    }
    this.flush();
    return cloneJson(session);
  }

  recordAnswer(input: AnswerInput): void {
    this.ensureLearner(input.learnerId);
    this.data.answerHistory.push({
      ...input,
      selectedAnswer: cloneJson(input.selectedAnswer),
      correctAnswer: cloneJson(input.correctAnswer),
    });

    const learnerProgress = this.data.progress[input.learnerId] ?? {};
    const current = learnerProgress[input.knowledgePointId];
    learnerProgress[input.knowledgePointId] = {
      attempts: (current?.attempts ?? 0) + 1,
      correct: (current?.correct ?? 0) + (input.isCorrect ? 1 : 0),
      wrong: (current?.wrong ?? 0) + (input.isCorrect ? 0 : 1),
      streakCorrect: input.isCorrect ? (current?.streakCorrect ?? 0) + 1 : 0,
      lastAnsweredAt: input.answeredAt,
    };
    this.data.progress[input.learnerId] = learnerProgress;
    this.flush();
  }

  getProgress(learnerId: string): Record<string, ProgressRow> {
    this.ensureLearner(learnerId);
    return cloneJson(this.data.progress[learnerId] ?? {});
  }

  listLearners(): Array<StudyLearner & { createdAt: string; updatedAt: string; disabledAt?: string }> {
    return this.data.learners.map((learner) => ({
      id: learner.id,
      displayName: learner.displayName,
      createdAt: learner.createdAt,
      updatedAt: learner.updatedAt,
      disabledAt: learner.disabledAt,
    }));
  }

  setLearnerDisabled(learnerId: string, disabled: boolean, updatedAt = Date.now()): StudyLearner & { disabledAt?: string } {
    const learner = this.getStoredLearner(learnerId);
    if (disabled) {
      learner.disabledAt = isoFromMs(updatedAt);
      this.revokeLearnerSessions(learnerId);
    } else {
      delete learner.disabledAt;
    }
    learner.updatedAt = isoFromMs(updatedAt);
    this.flush();
    return { ...toPublicLearner(learner), disabledAt: learner.disabledAt };
  }

  resetLearnerPassword(learnerId: string, studyCodeHash: string): StudyLearner {
    const learner = this.getStoredLearner(learnerId);
    learner.studyCodeHash = studyCodeHash;
    learner.updatedAt = nowIso();
    this.revokeLearnerSessions(learnerId);
    this.flush();
    return toPublicLearner(learner);
  }

  getLearnerSummary(learnerId: string): {
    learner: StudyLearner & { disabledAt?: string };
    attempts: number;
    correct: number;
    accuracy: number;
    mistakeKnowledgePoints: number;
  } {
    const learner = this.getStoredLearner(learnerId);
    const progress = Object.values(this.data.progress[learnerId] ?? {});
    const attempts = progress.reduce((sum, row) => sum + row.attempts, 0);
    const correct = progress.reduce((sum, row) => sum + row.correct, 0);
    return {
      learner: { ...toPublicLearner(learner), disabledAt: learner.disabledAt },
      attempts,
      correct,
      accuracy: attempts === 0 ? 0 : correct / attempts,
      mistakeKnowledgePoints: this.getMistakeBook(learnerId).length,
    };
  }

  getMistakeBook(learnerId: string, options: { bookmarkedOnly?: boolean } = {}): MistakeBookItem[] {
    this.ensureLearner(learnerId);
    const progress = this.data.progress[learnerId] ?? {};
    const wrongHistoryByKnowledgePoint = new Map<string, AnswerInput[]>();
    for (const answer of this.data.answerHistory) {
      if (answer.learnerId !== learnerId || answer.isCorrect) continue;
      const rows = wrongHistoryByKnowledgePoint.get(answer.knowledgePointId) ?? [];
      rows.push(answer);
      wrongHistoryByKnowledgePoint.set(answer.knowledgePointId, rows);
    }

    return [...wrongHistoryByKnowledgePoint.entries()]
      .map(([knowledgePointId, history]) => {
        const sortedHistory = [...history].sort((a, b) => b.answeredAt - a.answeredAt);
        const answer = sortedHistory[0];
        const state = this.getMistakeState(learnerId, knowledgePointId);
        const row = progress[knowledgePointId] ?? {
          attempts: 0,
          correct: 0,
          wrong: 0,
          streakCorrect: 0,
          lastAnsweredAt: 0,
        };
        return {
          knowledgePointId,
          latestQuestionId: answer.questionId,
          wrong: row.wrong,
          correct: row.correct,
          attempts: row.attempts,
          streakCorrect: row.streakCorrect,
          lastAnsweredAt: row.lastAnsweredAt,
          lastWrongAt: answer.answeredAt,
          bookmarked: state.bookmarked,
          masteredAt: state.masteredAt,
          history: sortedHistory.map((item) => ({
            questionId: item.questionId,
            selectedAnswer: cloneJson(item.selectedAnswer),
            correctAnswer: cloneJson(item.correctAnswer),
            answeredAt: item.answeredAt,
          })),
        };
      })
      .filter((item) => options.bookmarkedOnly
        ? item.bookmarked
        : item.wrong > 0 && item.streakCorrect < 2 && !item.masteredAt)
      .sort((a, b) => b.lastWrongAt - a.lastWrongAt);
  }

  updateMistakeState(input: {
    learnerId: string;
    knowledgePointId: string;
    bookmarked?: boolean;
    mastered?: boolean;
    updatedAt?: number;
  }): MistakeState {
    this.ensureLearner(input.learnerId);
    const existing = this.data.mistakeStates.find((item) =>
      item.learnerId === input.learnerId && item.knowledgePointId === input.knowledgePointId);
    const updatedAt = input.updatedAt ?? Date.now();
    const state = existing ?? {
      learnerId: input.learnerId,
      knowledgePointId: input.knowledgePointId,
      bookmarked: false,
      updatedAt,
    };
    if (input.bookmarked !== undefined) state.bookmarked = input.bookmarked;
    if (input.mastered !== undefined) {
      if (input.mastered) state.masteredAt = updatedAt;
      else delete state.masteredAt;
    }
    state.updatedAt = updatedAt;
    if (!existing) this.data.mistakeStates.push(state);
    this.flush();
    return cloneJson(state);
  }

  private getMistakeState(learnerId: string, knowledgePointId: string): MistakeState {
    return this.data.mistakeStates.find((item) =>
      item.learnerId === learnerId && item.knowledgePointId === knowledgePointId)
      ?? { learnerId, knowledgePointId, bookmarked: false, updatedAt: 0 };
  }

  private findStoredLearnerByName(displayName: string): StoredLearner | undefined {
    return this.data.learners.find((item) => item.displayName === displayName);
  }

  private ensureLearner(learnerId: string): void {
    if (!this.data.learners.some((item) => item.id === learnerId)) {
      throw new Error('学习用户不存在');
    }
  }

  private getStoredLearner(learnerId: string): StoredLearner {
    const learner = this.data.learners.find((item) => item.id === learnerId);
    if (!learner) throw new Error('学习用户不存在');
    return learner;
  }

  private revokeLearnerSessions(learnerId: string): void {
    const revokedAt = nowIso();
    for (const session of this.data.sessions) {
      if (session.learnerId === learnerId && !session.revokedAt) {
        session.revokedAt = revokedAt;
      }
    }
  }

  private load(): StoreData {
    try {
      return normalizeStoreData(JSON.parse(readFileSync(this.storePath, 'utf8')) as Partial<StoreData>);
    } catch {
      return { learners: [], sessions: [], quizSessions: [], mistakeStates: [], answerHistory: [], progress: {} };
    }
  }

  private flush(): void {
    const tmpPath = `${this.storePath}.tmp`;
    const serialized = `${JSON.stringify(this.data, null, 2)}\n`;
    if (Buffer.byteLength(serialized, 'utf8') > STORE_WARN_THRESHOLD_BYTES) {
      console.warn(`StudyStore data file exceeds ${STORE_WARN_THRESHOLD_BYTES} bytes; consider migrating storage.`);
    }
    writeFileSync(tmpPath, serialized, 'utf8');
    renameSync(tmpPath, this.storePath);
  }
}

function normalizeDisplayName(value: string): string {
  const displayName = value.trim();
  if (displayName.length < 1 || displayName.length > 32) {
    throw new Error('用户名长度需为1到32个字符');
  }
  return displayName;
}

function toPublicLearner(learner: StoredLearner): StudyLearner {
  return { id: learner.id, displayName: learner.displayName };
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function nowIso(): string {
  return new Date().toISOString();
}

function isoFromMs(value: number): string {
  return new Date(value).toISOString();
}

function isExpired(expiresAt: string): boolean {
  return new Date(expiresAt).getTime() <= Date.now();
}

function normalizeStoreData(data: Partial<StoreData>): StoreData {
  return {
    learners: data.learners ?? [],
    sessions: (data.sessions ?? []).map((session) => ({
      ...session,
      expiresAt: session.expiresAt ?? isoFromMs(new Date(session.createdAt).getTime() + DEFAULT_SESSION_TTL_MS),
    })),
    quizSessions: data.quizSessions ?? [],
    mistakeStates: data.mistakeStates ?? [],
    answerHistory: data.answerHistory ?? [],
    progress: data.progress ?? {},
  };
}
