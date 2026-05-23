import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchProgress, loginLearner, saveStoredAuth } from '../src/client/api';

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('client API auth handling', () => {
  it('does not dispatch auth-expired for failed login requests', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {
      dispatchEvent,
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: false,
      error: { message: '用户名或密码错误' },
    }), { status: 401 })));

    await expect(loginLearner('alice', 'wrong')).rejects.toMatchObject({ status: 401 });

    expect(dispatchEvent).not.toHaveBeenCalled();
  });

  it('dispatches auth-expired and clears auth for token-backed 401 requests', async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {
      dispatchEvent,
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: false,
      error: { message: '学习会话已失效，请重新登录' },
    }), { status: 401 })));
    saveStoredAuth('sws_expired', { id: 'learner-1', displayName: 'alice' });

    await expect(fetchProgress('sws_expired')).rejects.toMatchObject({ status: 401 });

    expect(storage.size).toBe(0);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
  });
});
