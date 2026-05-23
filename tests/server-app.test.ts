import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import bcrypt from 'bcrypt';
import type { Request as ExpressRequest } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SocialWorkQuestion } from '../src/shared/quiz-engine';

interface TestServer {
  request: (path: string, init?: RequestInit) => Promise<Response>;
  close: () => Promise<void>;
}

const servers: TestServer[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
  vi.resetModules();
  delete process.env.SOCIAL_WORK_USERS_JSON;
  delete process.env.DATA_DIR;
});

describe('social work API', () => {
  it('does not expose answer fields from the questions endpoint', async () => {
    const server = await startServer();
    const token = await login(server);

    const response = await server.request('/api/social-work/questions', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as { data: { questions: Array<Record<string, unknown>> } };

    expect(response.status).toBe(200);
    expect(payload.data.questions.length).toBeGreaterThan(0);
    expect(payload.data.questions[0]).not.toHaveProperty('answer');
    expect(payload.data.questions[0]).not.toHaveProperty('explanation');
    expect(payload.data.questions[0]).not.toHaveProperty('sourceExcerpt');
  });

  it('grades answers on the server and returns feedback', async () => {
    const server = await startServer();
    const token = await login(server);
    const { loadQuestionBank } = await import('../src/server/question-bank');
    const question = loadQuestionBank().find((item) => item.questionType === 'single' && item.options.length > 1);
    expect(question).toBeDefined();

    const selectedAnswer = question!.options.find((option) => option.id !== question!.answer)!.id;
    const response = await server.request('/api/social-work/answers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        questionId: question!.id,
        knowledgePointId: question!.knowledgePointId,
        questionType: question!.questionType,
        selectedAnswer,
        correctAnswer: question!.answer,
        isCorrect: true,
        answeredAt: 1_700_000_000_000,
      }),
    });
    const payload = await response.json() as {
      data: {
        isCorrect: boolean;
        correctAnswer: SocialWorkQuestion['answer'];
        explanation: string;
      };
    };

    expect(response.status).toBe(200);
    expect(payload.data.isCorrect).toBe(false);
    expect(payload.data.correctAnswer).toEqual(question!.answer);
    expect(payload.data.explanation).toBe(question!.explanation);
  });

  it('does not expose answer fields from mistake questions', async () => {
    const server = await startServer();
    const token = await login(server);
    const { loadQuestionBank } = await import('../src/server/question-bank');
    const question = loadQuestionBank().find((item) => item.questionType === 'single' && item.options.length > 1)!;
    const selectedAnswer = question.options.find((option) => option.id !== question.answer)!.id;

    await server.request('/api/social-work/answers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        questionId: question.id,
        selectedAnswer,
        answeredAt: 1_700_000_000_000,
      }),
    });
    const response = await server.request('/api/social-work/mistakes', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as { data: { mistakes: Array<{ question: Record<string, unknown> }> } };

    expect(response.status).toBe(200);
    expect(payload.data.mistakes[0].question).not.toHaveProperty('answer');
    expect(payload.data.mistakes[0].question).not.toHaveProperty('sourceExcerpt');
    expect(payload.data.mistakes[0].question.explanation).toBe(question.explanation);
  });

  it('returns mistake history with wrong answers and correct answers', async () => {
    const server = await startServer();
    const token = await login(server);
    const { loadQuestionBank } = await import('../src/server/question-bank');
    const question = loadQuestionBank().find((item) => item.questionType === 'single' && item.options.length > 1)!;
    const wrongOptions = question.options.filter((option) => option.id !== question.answer).slice(0, 2);

    for (const [index, option] of wrongOptions.entries()) {
      const answer = await server.request('/api/social-work/answers', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          questionId: question.id,
          selectedAnswer: option.id,
          answeredAt: 1_700_000_000_000 + index,
        }),
      });
      expect(answer.status).toBe(200);
    }

    const response = await server.request('/api/social-work/mistakes', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as {
      data: {
        mistakes: Array<{
          latestQuestionId: string;
          history: Array<{ selectedAnswer: unknown; correctAnswer: unknown; answeredAt: number }>;
        }>;
      };
    };

    expect(response.status).toBe(200);
    expect(payload.data.mistakes[0].latestQuestionId).toBe(question.id);
    expect(payload.data.mistakes[0].history).toHaveLength(2);
    expect(payload.data.mistakes[0].history[0]).toMatchObject({
      selectedAnswer: wrongOptions[1].id,
      correctAnswer: question.answer,
      answeredAt: 1_700_000_000_001,
    });
  });

  it('persists mistake bookmarks and hides manually mastered items from the default list', async () => {
    const server = await startServer();
    const token = await login(server);
    const { loadQuestionBank } = await import('../src/server/question-bank');
    const question = loadQuestionBank().find((item) => item.questionType === 'single' && item.options.length > 1)!;
    const wrongAnswer = question.options.find((option) => option.id !== question.answer)!.id;

    await server.request('/api/social-work/answers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        questionId: question.id,
        selectedAnswer: wrongAnswer,
        answeredAt: 1_700_000_000_000,
      }),
    });

    const bookmarked = await server.request(`/api/social-work/mistakes/${question.knowledgePointId}/state`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ bookmarked: true }),
    });
    expect(bookmarked.status).toBe(200);

    const mastered = await server.request(`/api/social-work/mistakes/${question.knowledgePointId}/state`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ mastered: true, updatedAt: 1_700_000_000_100 }),
    });
    expect(mastered.status).toBe(200);

    const defaults = await server.request('/api/social-work/mistakes', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const defaultPayload = await defaults.json() as { data: { mistakes: unknown[] } };
    expect(defaultPayload.data.mistakes).toHaveLength(0);

    const filtered = await server.request('/api/social-work/mistakes?filter=bookmarked', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const filteredPayload = await filtered.json() as {
      data: { mistakes: Array<{ knowledgePointId: string; bookmarked: boolean; masteredAt?: number }> };
    };
    expect(filteredPayload.data.mistakes).toHaveLength(1);
    expect(filteredPayload.data.mistakes[0]).toMatchObject({
      knowledgePointId: question.knowledgePointId,
      bookmarked: true,
      masteredAt: 1_700_000_000_100,
    });
  });

  it('rate limits repeated failed login attempts by IP', async () => {
    const server = await startServer({ loginRateLimit: { maxAttempts: 2, windowMs: 60_000 } });

    for (let index = 0; index < 2; index += 1) {
      const response = await server.request('/api/social-work/login', {
        method: 'POST',
        body: JSON.stringify({ displayName: 'alice', studyCode: 'wrong' }),
      });
      expect(response.status).toBe(401);
    }

    const limited = await server.request('/api/social-work/login', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'alice', studyCode: 'wrong' }),
    });
    expect(limited.status).toBe(429);
  });

  it('rejects expired session tokens on protected routes', async () => {
    const server = await startServer({ sessionTtlMs: -1 });
    const token = await login(server);

    const response = await server.request('/api/social-work/progress', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as { error: { message: string } };

    expect(response.status).toBe(401);
    expect(payload.error.message).toBe('学习会话已失效，请重新登录');
  });

  it('revokes the current session on logout', async () => {
    const server = await startServer();
    const token = await login(server);

    const logout = await server.request('/api/social-work/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(logout.status).toBe(200);

    const progress = await server.request('/api/social-work/progress', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(progress.status).toBe(401);
  });

  it('requires an admin cleanup token before pruning expired sessions', async () => {
    const server = await startServer({ sessionTtlMs: -1, adminCleanupToken: 'cleanup-secret' });
    await login(server);

    const forbidden = await server.request('/api/social-work/sessions/cleanup', { method: 'POST' });
    expect(forbidden.status).toBe(403);

    const cleanup = await server.request('/api/social-work/sessions/cleanup', {
      method: 'POST',
      headers: { 'X-Social-Work-Admin-Token': 'cleanup-secret' },
    });
    const payload = await cleanup.json() as { data: { removed: number } };

    expect(cleanup.status).toBe(200);
    expect(payload.data.removed).toBe(1);
  });

  it('creates and restores a server-side quiz session without answer fields', async () => {
    const server = await startServer();
    const token = await login(server);

    const created = await server.request('/api/social-work/quiz-sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ category: 'comprehensive' }),
    });
    const createdPayload = await created.json() as {
      data: {
        session: {
          id: string;
          category: string;
          currentIndex: number;
          questions: Array<Record<string, unknown>>;
        };
      };
    };

    expect(created.status).toBe(200);
    expect(createdPayload.data.session.currentIndex).toBe(0);
    expect(createdPayload.data.session.questions).toHaveLength(50);
    expect(createdPayload.data.session.questions[0]).not.toHaveProperty('answer');
    expect(createdPayload.data.session.questions[0]).not.toHaveProperty('explanation');

    const current = await server.request('/api/social-work/quiz-sessions/current', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const currentPayload = await current.json() as typeof createdPayload;
    expect(current.status).toBe(200);
    expect(currentPayload.data.session.id).toBe(createdPayload.data.session.id);
  });

  it('advances the current quiz session from answer submission and clears it after completion', async () => {
    const server = await startServer();
    const token = await login(server);
    const { loadQuestionBank } = await import('../src/server/question-bank');
    const questionById = new Map(loadQuestionBank().map((question) => [question.id, question]));

    const created = await server.request('/api/social-work/quiz-sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ category: 'comprehensive' }),
    });
    const createdPayload = await created.json() as {
      data: {
        session: {
          questions: Array<{ id: string }>;
        };
      };
    };
    const questions = createdPayload.data.session.questions;

    for (const [index, publicQuestion] of questions.entries()) {
      const fullQuestion = questionById.get(publicQuestion.id);
      expect(fullQuestion).toBeDefined();
      const answer = await server.request('/api/social-work/answers', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          questionId: publicQuestion.id,
          selectedAnswer: fullQuestion!.answer,
          answeredAt: 1_700_000_000_000 + index,
        }),
      });
      expect(answer.status).toBe(200);

      if (index === 0) {
        const current = await server.request('/api/social-work/quiz-sessions/current', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const currentPayload = await current.json() as { data: { session: { currentIndex: number } } };
        expect(currentPayload.data.session.currentIndex).toBe(1);
      }
    }

    const current = await server.request('/api/social-work/quiz-sessions/current', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const currentPayload = await current.json() as { data: { session: null } };
    expect(current.status).toBe(200);
    expect(currentPayload.data.session).toBeNull();
  });

  it('returns knowledge point list and detail without answer data', async () => {
    const server = await startServer();
    const token = await login(server);

    const list = await server.request('/api/social-work/knowledge-points', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const listPayload = await list.json() as {
      data: {
        knowledgePoints: Array<{ id: string; core: string }>;
      };
    };

    expect(list.status).toBe(200);
    expect(listPayload.data.knowledgePoints.length).toBeGreaterThan(0);

    const id = listPayload.data.knowledgePoints[0].id;
    const detail = await server.request(`/api/social-work/knowledge-points/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const detailPayload = await detail.json() as { data: { knowledgePoint: { id: string; core: string } } };

    expect(detail.status).toBe(200);
    expect(detailPayload.data.knowledgePoint.id).toBe(id);
    expect(detailPayload.data.knowledgePoint.core).toBeTruthy();
  });

  it('returns 503 when the knowledge base file is missing', async () => {
    const server = await startServer({ dataDir: join(tmpdir(), 'missing-social-work-data') });
    const token = await login(server);

    const response = await server.request('/api/social-work/knowledge-points', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = await response.json() as { error: { message: string } };

    expect(response.status).toBe(503);
    expect(payload.error.message).toBe('知识库文件不存在');
  });

  it('returns a due review plan and creates a review quiz session from due knowledge points', async () => {
    const server = await startServer();
    const token = await login(server);
    const { loadQuestionBank } = await import('../src/server/question-bank');
    const question = loadQuestionBank().find((item) => item.questionType === 'single' && item.options.length > 1)!;
    const wrongAnswer = question.options.find((option) => option.id !== question.answer)!.id;

    const answer = await server.request('/api/social-work/answers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        questionId: question.id,
        selectedAnswer: wrongAnswer,
        answeredAt: Date.now(),
      }),
    });
    expect(answer.status).toBe(200);

    const review = await server.request('/api/social-work/review-plan/today', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const reviewPayload = await review.json() as {
      data: {
        dueCount: number;
        completedCount: number;
        items: Array<{ knowledgePointId: string; title: string; dueAt: number }>;
      };
    };

    expect(review.status).toBe(200);
    expect(reviewPayload.data.dueCount).toBe(1);
    expect(reviewPayload.data.completedCount).toBe(0);
    expect(reviewPayload.data.items[0].knowledgePointId).toBe(question.knowledgePointId);
    expect(reviewPayload.data.items[0].title).toBeTruthy();

    const created = await server.request('/api/social-work/quiz-sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ category: 'comprehensive', knowledgePointIds: [question.knowledgePointId] }),
    });
    const createdPayload = await created.json() as {
      data: { session: { questions: Array<{ knowledgePointId: string; answer?: unknown }> } };
    };

    expect(created.status).toBe(200);
    expect(createdPayload.data.session.questions).toHaveLength(1);
    expect(createdPayload.data.session.questions[0].knowledgePointId).toBe(question.knowledgePointId);
    expect(createdPayload.data.session.questions[0]).not.toHaveProperty('answer');
  });

  it('requires admin token to list users without exposing password hashes', async () => {
    const server = await startServer({ adminToken: 'admin-secret' });
    await login(server);

    const forbidden = await server.request('/api/social-work/admin/users');
    expect(forbidden.status).toBe(403);

    const response = await server.request('/api/social-work/admin/users', {
      headers: { 'X-Social-Work-Admin-Token': 'admin-secret' },
    });
    const payload = await response.json() as { data: { users: Array<Record<string, unknown>> } };

    expect(response.status).toBe(200);
    expect(payload.data.users).toHaveLength(1);
    expect(payload.data.users[0].displayName).toBe('alice');
    expect(payload.data.users[0]).not.toHaveProperty('studyCodeHash');
  });

  it('creates users, disables them, and rejects disabled logins and sessions', async () => {
    const server = await startServer({ adminToken: 'admin-secret' });

    const created = await server.request('/api/social-work/admin/users', {
      method: 'POST',
      headers: { 'X-Social-Work-Admin-Token': 'admin-secret' },
      body: JSON.stringify({ displayName: 'bob', studyCode: 'bob-secret' }),
    });
    const createdPayload = await created.json() as { data: { user: { id: string; displayName: string } } };
    expect(created.status).toBe(200);
    expect(createdPayload.data.user.displayName).toBe('bob');

    const loginResponse = await server.request('/api/social-work/login', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'bob', studyCode: 'bob-secret' }),
    });
    const loginPayload = await loginResponse.json() as { data: { token: string } };
    expect(loginResponse.status).toBe(200);

    const disabled = await server.request(`/api/social-work/admin/users/${createdPayload.data.user.id}/disabled`, {
      method: 'PATCH',
      headers: { 'X-Social-Work-Admin-Token': 'admin-secret' },
      body: JSON.stringify({ disabled: true, updatedAt: 1_700_000_000_000 }),
    });
    expect(disabled.status).toBe(200);

    const oldSession = await server.request('/api/social-work/progress', {
      headers: { Authorization: `Bearer ${loginPayload.data.token}` },
    });
    expect(oldSession.status).toBe(401);

    const disabledLogin = await server.request('/api/social-work/login', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'bob', studyCode: 'bob-secret' }),
    });
    expect(disabledLogin.status).toBe(403);
  });

  it('resets passwords, revokes old sessions, and returns user learning summaries', async () => {
    const server = await startServer({ adminToken: 'admin-secret' });
    const aliceToken = await login(server);
    const users = await server.request('/api/social-work/admin/users', {
      headers: { 'X-Social-Work-Admin-Token': 'admin-secret' },
    });
    const usersPayload = await users.json() as { data: { users: Array<{ id: string; displayName: string }> } };
    const alice = usersPayload.data.users.find((item) => item.displayName === 'alice')!;

    const { loadQuestionBank } = await import('../src/server/question-bank');
    const question = loadQuestionBank().find((item) => item.questionType === 'single' && item.options.length > 1)!;
    await server.request('/api/social-work/answers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${aliceToken}` },
      body: JSON.stringify({
        questionId: question.id,
        selectedAnswer: question.answer,
        answeredAt: Date.now(),
      }),
    });

    const reset = await server.request(`/api/social-work/admin/users/${alice.id}/reset-password`, {
      method: 'POST',
      headers: { 'X-Social-Work-Admin-Token': 'admin-secret' },
      body: JSON.stringify({ studyCode: 'new-secret' }),
    });
    expect(reset.status).toBe(200);

    const oldTokenResponse = await server.request('/api/social-work/progress', {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    expect(oldTokenResponse.status).toBe(401);

    const oldPassword = await server.request('/api/social-work/login', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'alice', studyCode: 'secret' }),
    });
    expect(oldPassword.status).toBe(401);

    const newPassword = await server.request('/api/social-work/login', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'alice', studyCode: 'new-secret' }),
    });
    expect(newPassword.status).toBe(200);

    const summary = await server.request(`/api/social-work/admin/users/${alice.id}/summary`, {
      headers: { 'X-Social-Work-Admin-Token': 'admin-secret' },
    });
    const summaryPayload = await summary.json() as {
      data: { summary: Record<string, unknown> };
    };

    expect(summary.status).toBe(200);
    expect(summaryPayload.data.summary).toMatchObject({
      attempts: 1,
      correct: 1,
      mistakeKnowledgePoints: 0,
    });
    expect(summaryPayload.data.summary).not.toHaveProperty('token');
    expect(summaryPayload.data.summary).not.toHaveProperty('answer');
  });
});

describe('login rate limiter', () => {
  it('prunes expired buckets when handling new requests', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);
    const { createLoginRateLimiter } = await import('../src/server/create-app');
    const limiter = createLoginRateLimiter({ maxAttempts: 5, windowMs: 60_000 });

    limiter.recordFailure(fakeRequest('192.0.2.1'));
    limiter.recordFailure(fakeRequest('192.0.2.2'));
    expect(limiter.bucketCount()).toBe(2);

    vi.advanceTimersByTime(60_001);
    limiter.assertAllowed(fakeRequest('192.0.2.3'));

    expect(limiter.bucketCount()).toBe(1);
    vi.useRealTimers();
  });
});

async function startServer(options: {
  loginRateLimit?: { maxAttempts: number; windowMs: number };
  sessionTtlMs?: number;
  adminCleanupToken?: string;
  adminToken?: string;
  dataDir?: string;
} = {}): Promise<TestServer> {
  vi.resetModules();
  process.env.SOCIAL_WORK_USERS_JSON = JSON.stringify({
    alice: bcrypt.hashSync('secret', 4),
  });
  if (options.dataDir) process.env.DATA_DIR = options.dataDir;
  else delete process.env.DATA_DIR;
  const storePath = join(mkdtempSync(join(tmpdir(), 'social-work-test-')), 'store.json');
  const { createSocialWorkApp } = await import('../src/server/create-app');
  const app = createSocialWorkApp({
    storePath,
    loginRateLimit: options.loginRateLimit,
    sessionTtlMs: options.sessionTtlMs,
    adminCleanupToken: options.adminCleanupToken,
    adminToken: options.adminToken,
  });
  const server = await new Promise<Server>((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('测试服务启动失败');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const testServer = {
    request: (path: string, init?: RequestInit) => requestJson(`${baseUrl}${path}`, init),
    close: () => new Promise<void>((resolve, reject) => {
      server.close((error) => {
        rmSync(storePath.replace(/\/store\.json$/, ''), { recursive: true, force: true });
        if (error) reject(error);
        else resolve();
      });
    }),
  };
  servers.push(testServer);
  return testServer;
}

async function login(server: TestServer): Promise<string> {
  const response = await server.request('/api/social-work/login', {
    method: 'POST',
    body: JSON.stringify({ displayName: 'alice', studyCode: 'secret' }),
  });
  const payload = await response.json() as { data: { token: string } };
  expect(response.status).toBe(200);
  return payload.data.token;
}

function requestJson(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init.headers,
    },
  });
}

function fakeRequest(ip: string) {
  return {
    ip,
    socket: { remoteAddress: ip },
  } as unknown as ExpressRequest;
}
