import React, { useState } from 'react';
import { IconArrowR, IconDaisy, PaperInput } from '../components/ui';

export const LoginScreen: React.FC<{ onLogin: (name: string, code: string) => Promise<void> }> = ({ onLogin }) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit() {
    setBusy(true); setErr('');
    try { await onLogin(name, code); }
    catch (e) { setErr(e instanceof Error ? e.message : '登录失败'); }
    finally { setBusy(false); }
  }

  const canSubmit = name.length > 0 && code.length >= 4 && !busy;

  return (
    <div className="app">
      <div className="app-scroll" style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: 'calc(var(--top-safe) + 56px) 22px 24px', textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <IconDaisy size={56} />
            <div style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 13, letterSpacing: '0.24em', color: 'var(--daisy-deep)', textTransform: 'uppercase' }}>
              Daisy · 社工记忆
            </div>
          </div>
        </div>

        <div style={{ padding: '8px 22px 24px' }}>
          <div className="card" style={{ padding: 24, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: -32, right: -22, opacity: 0.4 }}>
              <IconDaisy size={140} color="var(--daisy-soft)" center="var(--daisy)" />
            </div>
            <div style={{ position: 'relative' }}>
              <p className="kicker" style={{ fontSize: 14 }}>欢迎回来</p>
              <h1 className="h1-serif" style={{ marginTop: 6, fontSize: 30 }}>
                把题目<br/>
                <span style={{ fontStyle: 'italic', color: 'var(--daisy-deep)' }}>记住一点</span>。
              </h1>
              <p className="muted" style={{ fontSize: 13, marginTop: 14, lineHeight: 1.65 }}>
                记忆刷题，只为社工中级。<br/>
                登录后进度会保存，换设备也能续上。
              </p>
              {err && <div className="error-banner" style={{ marginTop: 18 }}>{err}</div>}
              <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <PaperInput label="用户名" value={name} onChange={setName} placeholder="登录名" />
                <PaperInput label="密码" value={code} onChange={setCode} placeholder="至少 4 位" type="password" />
              </div>
              <button className="btn daisy full" disabled={!canSubmit} onClick={submit} style={{ marginTop: 18 }}>
                {busy ? '登录中…' : '登录'}
                {!busy && <IconArrowR size={18} color="var(--daisy-ink)" />}
              </button>
              <p className="micro" style={{ marginTop: 14, textAlign: 'center' }}>未授权用户暂不开放注册。</p>
            </div>
          </div>
        </div>

        <div style={{ padding: '8px 22px 36px', textAlign: 'center' }}>
          <p className="micro" style={{ color: 'var(--ink-4)' }}>
            "记得越牢的，从来不是看过最多遍的，<br/>是错过又遇上的。"
          </p>
        </div>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════
