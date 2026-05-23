import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { createSession as createQuestionSession, gradeAnswer } from '../shared/quiz-engine.js';
import type { PublicSocialWorkQuestion } from '../shared/quiz-engine.js';
import { isAllowedDisplayName, verifyAllowedUser } from './auth.js';
import { asyncHandler, AppError, errorHandler } from './errors.js';
import { findKnowledgePointById, KnowledgeBaseMissingError, loadKnowledgeBase } from './knowledge-base.js';
import { getClientDistDir, getStudyStorePath } from './paths.js';
import { findQuestionById, loadPublicQuestionBank, loadQuestionBank, toPublicQuestion } from './question-bank.js';
import { StudyStore } from './study-store.js';

const DEFAULT_LOGIN_RATE_LIMIT = {
  maxAttempts: 5,
  windowMs: 60_000,
};
const DEFAULT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const credentialsSchema = z.object({
  displayName: z.string().min(1).max(32),
  studyCode: z.string().min(4).max(128),
});

const answerSchema = z.object({
  questionId: z.string().min(1),
  selectedAnswer: z.unknown(),
  answeredAt: z.number().int().positive().optional(),
});
const quizSessionSchema = z.object({
  category: z.enum(['law', 'practice', 'comprehensive']).default('comprehensive'),
});

interface StudyRequest extends Request {
  learner?: { id: string; displayName: string };
  sessionToken?: string;
}

interface CreateAppOptions {
  storePath?: string;
  sessionTtlMs?: number;
  adminCleanupToken?: string;
  loginRateLimit?: {
    maxAttempts: number;
    windowMs: number;
  };
}

export function createSocialWorkApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  const store = new StudyStore(options.storePath ?? getStudyStorePath());
  const loginRateLimiter = createLoginRateLimiter(options.loginRateLimit ?? DEFAULT_LOGIN_RATE_LIMIT);
  const sessionTtlMs = options.sessionTtlMs ?? DEFAULT_SESSION_TTL_MS;
  const adminCleanupToken = options.adminCleanupToken ?? process.env.SOCIAL_WORK_ADMIN_CLEANUP_TOKEN;

  app.use(express.json({ limit: '1mb' }));
  app.use(cors({
    origin: process.env.CORS_ORIGIN?.split(',').map((item) => item.trim()).filter(Boolean) ?? true,
    credentials: false,
  }));

  app.get('/health', (_req, res) => {
    res.json({ success: true, message: 'Server is running', timestamp: new Date().toISOString() });
  });

  app.post('/api/social-work/login', asyncHandler(async (req, res) => {
    loginRateLimiter.assertAllowed(req);
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, parsed.error.issues[0].message);

    const allowedUser = verifyAllowedUser(parsed.data.displayName, parsed.data.studyCode);
    if (!allowedUser) {
      loginRateLimiter.recordFailure(req);
      throw new AppError(401, '用户名或密码错误');
    }

    loginRateLimiter.recordSuccess(req);
    const learner = store.ensureLearnerWithHash(allowedUser.displayName, allowedUser.studyCodeHash);
    const token = store.createSession(learner.id, sessionTtlMs);
    res.json({
      success: true,
      data: {
        learner,
        token,
        progress: store.getProgress(learner.id),
      },
    });
  }));

  app.post('/api/social-work/logout', requireStudySession, (req: StudyRequest, res) => {
    store.revokeSession(req.sessionToken!);
    res.json({ success: true, data: { revoked: true } });
  });

  app.post('/api/social-work/sessions/cleanup', (req, res, next) => {
    if (!adminCleanupToken || req.get('x-social-work-admin-token') !== adminCleanupToken) {
      next(new AppError(403, '无权清理登录会话'));
      return;
    }
    res.json({ success: true, data: { removed: store.cleanupExpiredSessions() } });
  });

  app.post('/api/social-work/quiz-sessions', requireStudySession, asyncHandler(async (req: StudyRequest, res) => {
    const parsed = quizSessionSchema.safeParse(req.body ?? {});
    if (!parsed.success) throw new AppError(400, parsed.error.issues[0].message);

    const questions = createQuestionSession(
      loadPublicQuestionBank(),
      store.getProgress(req.learner!.id),
      Math.random,
      parsed.data.category,
    );
    const session = store.createQuizSession({
      learnerId: req.learner!.id,
      category: parsed.data.category,
      questionIds: questions.map((question) => question.id),
    });
    res.json({ success: true, data: { session: toQuizSessionPayload(session, questions) } });
  }));

  app.get('/api/social-work/quiz-sessions/current', requireStudySession, (req: StudyRequest, res) => {
    const session = store.getCurrentQuizSession(req.learner!.id);
    res.json({
      success: true,
      data: {
        session: session ? toQuizSessionPayload(session, getPublicQuestionsById(session.questionIds)) : null,
      },
    });
  });

  app.get('/api/social-work/questions', requireStudySession, (_req, res) => {
    res.json({ success: true, data: { questions: loadPublicQuestionBank() } });
  });

  app.get('/api/social-work/knowledge-points', requireStudySession, (_req, res, next) => {
    try {
      res.json({ success: true, data: { knowledgePoints: loadKnowledgeBase() } });
    } catch (error) {
      next(toKnowledgeBaseError(error));
    }
  });

  app.get('/api/social-work/knowledge-points/:id', requireStudySession, (req, res, next) => {
    try {
      const knowledgePointId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const knowledgePoint = findKnowledgePointById(knowledgePointId);
      if (!knowledgePoint) {
        next(new AppError(404, '知识点不存在'));
        return;
      }
      res.json({ success: true, data: { knowledgePoint } });
    } catch (error) {
      next(toKnowledgeBaseError(error));
    }
  });

  app.get('/api/social-work/progress', requireStudySession, (req: StudyRequest, res) => {
    res.json({ success: true, data: { progress: store.getProgress(req.learner!.id) } });
  });

  app.get('/api/social-work/mistakes', requireStudySession, (req: StudyRequest, res) => {
    const bank = loadQuestionBank();
    const questionById = new Map(bank.map((question) => [question.id, question]));
    const questionsByKnowledgePoint = new Map<string, typeof bank>();
    for (const question of bank) {
      const rows = questionsByKnowledgePoint.get(question.knowledgePointId) ?? [];
      rows.push(question);
      questionsByKnowledgePoint.set(question.knowledgePointId, rows);
    }

    const mistakes = store.getMistakeBook(req.learner!.id)
      .map((item) => ({
        ...item,
        question: toMistakeQuestion(
          questionById.get(item.latestQuestionId)
            ?? questionsByKnowledgePoint.get(item.knowledgePointId)?.[0]
            ?? null,
        ),
        variants: questionsByKnowledgePoint.get(item.knowledgePointId)?.length ?? 0,
      }))
      .filter((item) => item.question);

    res.json({ success: true, data: { mistakes } });
  });

  app.post('/api/social-work/answers', requireStudySession, asyncHandler(async (req: StudyRequest, res) => {
    const parsed = answerSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, parsed.error.issues[0].message);

    const question = findQuestionById(parsed.data.questionId);
    if (!question) throw new AppError(404, '题目不存在');

    const answeredAt = parsed.data.answeredAt ?? Date.now();
    const isCorrect = gradeAnswer(question, parsed.data.selectedAnswer);
    store.recordAnswer({
      learnerId: req.learner!.id,
      questionId: question.id,
      knowledgePointId: question.knowledgePointId,
      questionType: question.questionType,
      selectedAnswer: parsed.data.selectedAnswer,
      correctAnswer: question.answer,
      isCorrect,
      answeredAt,
    });
    store.advanceCurrentQuizSession(req.learner!.id, question.id, answeredAt);

    res.json({
      success: true,
      data: {
        isCorrect,
        correctAnswer: question.answer,
        explanation: question.explanation,
        progress: store.getProgress(req.learner!.id),
      },
    });
  }));

  const clientDist = getClientDistDir();
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.resolve(clientDist, 'index.html'));
  });

  app.use(errorHandler);

  function requireStudySession(req: StudyRequest, _res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : '';
    if (!token || !token.startsWith('sws_')) {
      next(new AppError(401, '学习会话不存在，请先登录'));
      return;
    }

    const learner = store.getLearnerBySession(token);
    if (!learner) {
      next(new AppError(401, '学习会话已失效，请重新登录'));
      return;
    }
    if (!isAllowedDisplayName(learner.displayName)) {
      next(new AppError(403, '当前用户无权使用社工刷题应用'));
      return;
    }
    req.learner = learner;
    req.sessionToken = token;
    next();
  }

  return app;
}

function toKnowledgeBaseError(error: unknown): unknown {
  return error instanceof KnowledgeBaseMissingError
    ? new AppError(503, error.message)
    : error;
}

function toQuizSessionPayload(
  session: {
    id: string;
    category: string;
    currentIndex: number;
    questionIds: string[];
    answerIds: string[];
    startedAt: number;
    completedAt?: number;
  },
  questions: PublicSocialWorkQuestion[],
) {
  return {
    id: session.id,
    category: session.category,
    currentIndex: session.currentIndex,
    questionIds: session.questionIds,
    answerIds: session.answerIds,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    questions,
  };
}

function getPublicQuestionsById(questionIds: string[]): PublicSocialWorkQuestion[] {
  const questionById = new Map(loadPublicQuestionBank().map((question) => [question.id, question]));
  return questionIds
    .map((questionId) => questionById.get(questionId))
    .filter((question): question is PublicSocialWorkQuestion => Boolean(question));
}

function toMistakeQuestion(question: ReturnType<typeof findQuestionById>) {
  if (!question) return null;
  return {
    ...toPublicQuestion(question),
    explanation: question.explanation,
  };
}

export function createLoginRateLimiter(config: { maxAttempts: number; windowMs: number }) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  function getKey(req: Request): string {
    return req.ip || req.socket.remoteAddress || 'unknown';
  }

  function getBucket(req: Request) {
    const key = getKey(req);
    const now = Date.now();
    pruneExpiredBuckets(now);
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      const next = { count: 0, resetAt: now + config.windowMs };
      buckets.set(key, next);
      return next;
    }
    return current;
  }

  function pruneExpiredBuckets(now = Date.now()): void {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }

  return {
    assertAllowed(req: Request): void {
      if (getBucket(req).count >= config.maxAttempts) {
        throw new AppError(429, '登录失败次数过多，请稍后再试');
      }
    },
    recordFailure(req: Request): void {
      getBucket(req).count += 1;
    },
    recordSuccess(req: Request): void {
      buckets.delete(getKey(req));
    },
    bucketCount(): number {
      pruneExpiredBuckets();
      return buckets.size;
    },
  };
}
