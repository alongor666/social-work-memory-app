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
} = {}): Promise<TestServer> {
  vi.resetModules();
  process.env.SOCIAL_WORK_USERS_JSON = JSON.stringify({
    alice: bcrypt.hashSync('secret', 4),
  });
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
