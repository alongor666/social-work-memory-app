import 'dotenv/config';
import path from 'node:path';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { asyncHandler, AppError, errorHandler } from './errors.js';
import { getClientDistDir, getStudyStorePath } from './paths.js';
import { isAllowedDisplayName, verifyAllowedUser } from './auth.js';
import { loadQuestionBank } from './question-bank.js';
import { StudyStore } from './study-store.js';

const app = express();
const store = new StudyStore(getStudyStorePath());

app.use(express.json({ limit: '1mb' }));
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',').map((item) => item.trim()).filter(Boolean) ?? true,
  credentials: false,
}));

const credentialsSchema = z.object({
  displayName: z.string().min(1).max(32),
  studyCode: z.string().min(4).max(128),
});

const answerSchema = z.object({
  questionId: z.string().min(1),
  knowledgePointId: z.string().min(1),
  questionType: z.enum(['single', 'multiple']),
  selectedAnswer: z.any(),
  correctAnswer: z.any(),
  isCorrect: z.boolean(),
  answeredAt: z.number().int().positive(),
});

interface StudyRequest extends Request {
  learner?: { id: string; displayName: string };
}

app.get('/health', (_req, res) => {
  res.json({ success: true, message: 'Server is running', timestamp: new Date().toISOString() });
});

app.post('/api/social-work/login', asyncHandler(async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues[0].message);

  const allowedUser = verifyAllowedUser(parsed.data.displayName, parsed.data.studyCode);
  if (!allowedUser) throw new AppError(401, '用户名或密码错误');

  const learner = store.ensureLearnerWithHash(allowedUser.displayName, allowedUser.studyCodeHash);
  const token = store.createSession(learner.id);
  res.json({
    success: true,
    data: {
      learner,
      token,
      progress: store.getProgress(learner.id),
    },
  });
}));

app.get('/api/social-work/questions', requireStudySession, (_req, res) => {
  res.json({ success: true, data: { questions: loadQuestionBank() } });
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
      question: questionById.get(item.latestQuestionId)
        ?? questionsByKnowledgePoint.get(item.knowledgePointId)?.[0]
        ?? null,
      variants: questionsByKnowledgePoint.get(item.knowledgePointId)?.length ?? 0,
    }))
    .filter((item) => item.question);

  res.json({ success: true, data: { mistakes } });
});

app.post('/api/social-work/answers', requireStudySession, asyncHandler(async (req: StudyRequest, res) => {
  const parsed = answerSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues[0].message);
  store.recordAnswer({
    learnerId: req.learner!.id,
    questionId: parsed.data.questionId,
    knowledgePointId: parsed.data.knowledgePointId,
    questionType: parsed.data.questionType,
    selectedAnswer: parsed.data.selectedAnswer,
    correctAnswer: parsed.data.correctAnswer,
    isCorrect: parsed.data.isCorrect,
    answeredAt: parsed.data.answeredAt,
  });
  res.json({ success: true, data: { progress: store.getProgress(req.learner!.id) } });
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
  next();
}

const port = Number(process.env.PORT ?? 3100);
app.listen(port, '127.0.0.1', () => {
  console.log(`social-work-memory-app listening on http://127.0.0.1:${port}`);
});
