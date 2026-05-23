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
