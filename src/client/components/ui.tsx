import React from 'react';

const Ic: React.FC<{
  size?: number; sw?: number; color?: string; style?: React.CSSProperties; children: React.ReactNode;
}> = ({ size = 20, sw = 1.5, color, style, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke={color || 'currentColor'} strokeWidth={sw}
    strokeLinecap="round" strokeLinejoin="round"
    style={{ flexShrink: 0, ...style }}>
    {children}
  </svg>
);

const IconDaisy: React.FC<{ size?: number; color?: string; center?: string; style?: React.CSSProperties }> =
  ({ size = 24, color = '#f1c12c', center = '#5a3f08', style }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0, ...style }}>
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <ellipse key={deg} cx="12" cy="6" rx="2.6" ry="4.6"
          fill={color} transform={`rotate(${deg} 12 12)`} />
      ))}
      <circle cx="12" cy="12" r="2.4" fill={center} />
    </svg>
  );

export type IcProps = { size?: number; sw?: number; color?: string };
const IconCheck   = (p: IcProps) => <Ic {...p}><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></Ic>;
const IconX       = (p: IcProps) => <Ic {...p}><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></Ic>;
const IconClose   = (p: IcProps) => <Ic {...p}><path d="M6 6l12 12M18 6L6 18"/></Ic>;
const IconArrowR  = (p: IcProps) => <Ic {...p}><path d="M5 12h14M13 6l6 6-6 6"/></Ic>;
const IconArrowL  = (p: IcProps) => <Ic {...p}><path d="M19 12H5M11 18l-6-6 6-6"/></Ic>;
const IconLogout  = (p: IcProps) => <Ic {...p}><path d="M14 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8"/><path d="M17 8l4 4-4 4M21 12H10"/></Ic>;
const IconCheck2  = (p: IcProps) => <Ic {...p}><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></Ic>;
const IconBookmark= (p: IcProps) => <Ic {...p}><path d="M6 3h12v18l-6-4-6 4V3z"/></Ic>;
const IconClock   = (p: IcProps) => <Ic {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></Ic>;
const IconQuill   = (p: IcProps) => <Ic {...p}><path d="M20 4c-7 2-12 7-14 14"/><path d="M6 18l-2 2"/><path d="M14 4l6 6"/><path d="M10 8l6 6"/></Ic>;
const IconDots    = (p: IcProps) => <Ic {...p} sw={2}><circle cx="6" cy="6" r="0.5"/><circle cx="12" cy="6" r="0.5"/><circle cx="18" cy="6" r="0.5"/><circle cx="6" cy="12" r="0.5"/><circle cx="12" cy="12" r="0.5"/><circle cx="18" cy="12" r="0.5"/><circle cx="6" cy="18" r="0.5"/><circle cx="12" cy="18" r="0.5"/><circle cx="18" cy="18" r="0.5"/></Ic>;
const IconTrendUp = (p: IcProps) => <Ic {...p}><path d="M4 18l6-6 4 4 6-8"/><path d="M14 8h6v6"/></Ic>;
const IconTrendDn = (p: IcProps) => <Ic {...p}><path d="M4 6l6 6 4-4 6 8"/><path d="M14 16h6v-6"/></Ic>;
const IconChart   = (p: IcProps) => <Ic {...p}><path d="M4 20h16"/><path d="M7 16V9M12 16V5M17 16v-4"/></Ic>;
const IconMoon    = (p: IcProps) => <Ic {...p}><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></Ic>;
const IconSun     = (p: IcProps) => <Ic {...p}><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></Ic>;

// ═══════════════════════════════════════════════════════════════
// Viz components
// ═══════════════════════════════════════════════════════════════

const RingMastery: React.FC<{
  value: number; size?: number; stroke?: number; label?: string; sub?: string; accent?: string;
}> = ({ value, size = 168, stroke = 12, label, sub, accent }) => {
  const v = Math.max(0, Math.min(1, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const cx = size / 2;
  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block' }}>
        <circle cx={cx} cy={cx} r={r} stroke="var(--rule)" strokeWidth={stroke} fill="none" />
        {Array.from({ length: 60 }).map((_, i) => {
          const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
          const inner = r - stroke / 2 - 4;
          const outer = r - stroke / 2 - 1;
          return (
            <line key={i}
              x1={cx + Math.cos(a) * inner} y1={cx + Math.sin(a) * inner}
              x2={cx + Math.cos(a) * outer} y2={cx + Math.sin(a) * outer}
              stroke="var(--rule-strong)"
              strokeWidth={i % 5 === 0 ? 1 : 0.5}
              strokeLinecap="round"
            />
          );
        })}
        <circle cx={cx} cy={cx} r={r}
          stroke={accent || 'var(--daisy)'}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          transform={`rotate(-90 ${cx} ${cx})`}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(.2,.7,.2,1)' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', gap: 2,
      }}>
        <div style={{
          fontFamily: 'var(--serif)', fontWeight: 600,
          fontSize: 48, lineHeight: 1, color: 'var(--ink)',
          fontVariantNumeric: 'tabular-nums lining-nums', letterSpacing: '-0.03em',
        }}>
          {Math.round(v * 100)}<span style={{ fontSize: 18, color: 'var(--ink-3)' }}>%</span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--ink-3)', letterSpacing: '0.08em' }}>{label || '掌握度'}</div>
        {sub && <div style={{ fontSize: 11, color: 'var(--ink-4)', marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
};

const StepProgress: React.FC<{ current: number; total: number; accent?: string }> = ({
  current, total, accent = 'var(--daisy)',
}) => (
  <div style={{ display: 'flex', gap: 3, width: '100%' }}>
    {Array.from({ length: total }).map((_, i) => (
      <div key={i} style={{
        flex: 1, height: 4, borderRadius: 2,
        background: i < current ? accent : 'var(--rule)',
        transition: 'background 220ms',
      }} />
    ))}
  </div>
);

const TrendBars: React.FC<{
  values: number[]; height?: number; accent?: string; track?: string;
}> = ({ values, height = 36, accent = 'var(--brick)', track = 'var(--rule)' }) => {
  const max = Math.max(1, ...values);
  return (
    <div style={{ display: 'flex', gap: 4, alignItems: 'flex-end', height }}>
      {values.map((v, i) => (
        <div key={i} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
          <div style={{
            height: Math.max(2, (v / max) * height),
            background: v === 0 ? track : accent,
            opacity: v === 0 ? 0.5 : (i === values.length - 1 ? 1 : 0.7),
            borderRadius: 2,
          }} />
        </div>
      ))}
    </div>
  );
};

const MasteryBars: React.FC<{ items: Array<{ label: string; value: number }> }> = ({ items }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
    {items.map((it) => (
      <div key={it.label} style={{ display: 'grid', gridTemplateColumns: '64px 1fr 40px', gap: 10, alignItems: 'center' }}>
        <div style={{ fontSize: 13, color: 'var(--ink-2)', fontWeight: 500 }}>{it.label}</div>
        <div style={{ height: 8, background: 'var(--rule)', borderRadius: 999, position: 'relative', overflow: 'hidden' }}>
          <div style={{
            position: 'absolute', inset: 0,
            width: `${Math.round(it.value * 100)}%`,
            background: it.value < 0.34 ? 'var(--brick)' : it.value < 0.67 ? 'var(--daisy)' : 'var(--sage)',
            borderRadius: 999,
            transition: 'width 600ms cubic-bezier(.2,.7,.2,1)',
          }} />
        </div>
        <div className="num" style={{ fontSize: 13, color: 'var(--ink-3)', textAlign: 'right', fontFamily: 'var(--serif)' }}>
          {Math.round(it.value * 100)}%
        </div>
      </div>
    ))}
  </div>
);

const KpHeatmap: React.FC<{
  items: Array<{ id: string; label: string; mastery: number }>;
  columns?: number;
}> = ({ items, columns = 6 }) => {
  const colorFor = (m: number) => {
    if (m === 0) return { bg: 'var(--rule-soft)', border: 'var(--rule)' };
    if (m < 0.34) return { bg: 'var(--brick-soft)', border: 'var(--brick)' };
    if (m < 0.67) return { bg: 'var(--daisy-wash)', border: 'var(--daisy)' };
    return { bg: 'var(--sage-soft)', border: 'var(--sage)' };
  };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 8 }}>
      {items.map((kp) => {
        const c = colorFor(kp.mastery);
        return (
          <div key={kp.id} title={`${kp.label} · ${Math.round(kp.mastery * 100)}%`}
            style={{
              aspectRatio: '1 / 1', borderRadius: 8,
              background: c.bg, border: `1px solid ${c.border}`,
              position: 'relative', overflow: 'hidden',
            }}>
            <div style={{
              position: 'absolute', left: 0, right: 0, bottom: 0,
              height: `${Math.max(8, kp.mastery * 100)}%`,
              background: c.border, opacity: 0.18,
            }} />
            <div style={{
              position: 'absolute', inset: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: 'var(--serif)', fontWeight: 600,
              color: 'var(--ink-2)', fontSize: 11,
              padding: 2, lineHeight: 1.1, textAlign: 'center',
            }}>
              {kp.label}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const TypeDonut: React.FC<{
  single: { correct: number; wrong: number };
  multiple: { correct: number; wrong: number };
  size?: number; stroke?: number;
}> = ({ single, multiple, size = 120, stroke = 14 }) => {
  const total = single.correct + single.wrong + multiple.correct + multiple.wrong || 1;
  const segs = [
    { v: single.correct, color: 'var(--sage)' },
    { v: single.wrong, color: 'var(--brick)' },
    { v: multiple.correct, color: 'var(--cobalt)' },
    { v: multiple.wrong, color: 'var(--daisy-deep)' },
  ];
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const cx = size / 2;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block', flexShrink: 0 }}>
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="var(--rule)" strokeWidth={stroke} />
      {segs.map((s, i) => {
        if (s.v === 0) return null;
        const len = (s.v / total) * c;
        const node = (
          <circle key={i} cx={cx} cy={cx} r={r} fill="none"
            stroke={s.color} strokeWidth={stroke}
            strokeDasharray={`${len} ${c - len}`}
            strokeDashoffset={-offset}
            transform={`rotate(-90 ${cx} ${cx})`}
            strokeLinecap="butt"
          />
        );
        offset += len;
        return node;
      })}
    </svg>
  );
};

// ═══════════════════════════════════════════════════════════════
// Shared UI helpers
// ═══════════════════════════════════════════════════════════════

const IconButton: React.FC<{ onClick?: () => void; label?: string; children: React.ReactNode }> = ({ onClick, label, children }) => (
  <button className="icon-btn" aria-label={label} onClick={onClick}>{children}</button>
);

const SectionHead: React.FC<{ title: string; right?: React.ReactNode }> = ({ title, right }) => (
  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '0 2px' }}>
    <h2 className="h2-serif" style={{ fontSize: 17 }}>{title}</h2>
    {right}
  </div>
);

const PaperInput: React.FC<{
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string;
}> = ({ label, value, onChange, placeholder, type = 'text' }) => (
  <label className="paper-input">
    <div className="paper-input-label">{label}</div>
    <input type={type} value={value} placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)} />
  </label>
);

// ═══════════════════════════════════════════════════════════════
// Greeting
// ═══════════════════════════════════════════════════════════════

function getGreeting(streak: number): { kicker: string; title: string; body: string } {
  const hour = new Date().getHours();
  let kicker = '今日小灶', title = '准备好了吗。';
  let body = '记忆刷题，只为社工中级。今天的 50 题在等你。';
  if (hour >= 17) {
    kicker = '今晚加点料'; title = '收个尾，再走 50 题。';
    body = '晚上的脑子比早上慢半拍，慢慢来。';
  } else if (hour >= 12) {
    kicker = '午后温习'; title = '咖啡放一边。';
    body = '先看看错题本里有没有最近反复栽的知识点。';
  }
  if (streak >= 3) body = `连续 ${streak} 天，比昨天的你更稳了一点。`;
  return { kicker, title, body };
}

const TUTOR_PRAISE  = ['思路对了。', '稳。', '这道你拿住了。', '记忆点对了。'];
const TUTOR_CONSOLE = ['没关系，错题是用来认识的。', '这个知识点很多人栽过。', '记下来，下回它跑不掉。'];

// ═══════════════════════════════════════════════════════════════

export {
  IconArrowL,
  IconArrowR,
  IconBookmark,
  IconChart,
  IconCheck,
  IconCheck2,
  IconClock,
  IconClose,
  IconDaisy,
  IconDots,
  IconLogout,
  IconMoon,
  IconQuill,
  IconSun,
  IconTrendDn,
  IconTrendUp,
  IconX,
  IconButton,
  KpHeatmap,
  MasteryBars,
  PaperInput,
  RingMastery,
  SectionHead,
  StepProgress,
  TrendBars,
  TypeDonut,
  TUTOR_CONSOLE,
  TUTOR_PRAISE,
  getGreeting,
};
