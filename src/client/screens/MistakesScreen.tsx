import React, { useMemo } from 'react';
import type { PublicSocialWorkQuestion } from '../../shared/quiz-engine';
import type { MistakeBookItem } from '../api';
import { IconArrowL, IconArrowR, IconDaisy, IconTrendDn, IconTrendUp, SectionHead } from '../components/ui';

export const MistakesScreen: React.FC<{
  mistakes: MistakeBookItem[];
  onPractice: (qs: PublicSocialWorkQuestion[]) => void;
  onHome: () => void;
}> = ({ mistakes, onPractice, onHome }) => {
  const sorted = useMemo(() =>
    [...mistakes].sort((a, b) => (b.wrong - b.correct * 0.5) - (a.wrong - a.correct * 0.5)),
    [mistakes],
  );

  return (
    <div className="app app-fixed">
      <div className="app-scroll">
        <div style={{ padding: 'calc(var(--top-safe) + 14px) 18px 6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="icon-btn" onClick={onHome} aria-label="返回"><IconArrowL size={16} color="var(--ink-2)" /></button>
          <div className="kicker" style={{ fontSize: 14 }}>错题本</div>
          <div style={{ width: 36 }} />
        </div>

        <div className="page-pad" style={{ paddingTop: 12 }}>
          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <p className="kicker" style={{ fontSize: 14 }}>需要回炉的知识点</p>
                <h1 style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 44, lineHeight: 1, marginTop: 6, letterSpacing: '-0.02em' }}>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{mistakes.length}</span>
                  <span style={{ fontSize: 18, color: 'var(--ink-3)', marginLeft: 6 }}>个</span>
                </h1>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <div className="card-flat" style={{ padding: 12 }}>
                  <div style={{ fontSize: 11, color: 'var(--ink-3)' }}>需重练</div>
                  <div style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 26, color: 'var(--brick-deep)', fontVariantNumeric: 'tabular-nums' }}>
                    {mistakes.filter(m => m.streakCorrect < 1).length}
                  </div>
                </div>
                <div className="card-flat" style={{ padding: 12 }}>
                  <div style={{ fontSize: 11, color: 'var(--ink-3)' }}>消化中</div>
                  <div style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 26, color: 'var(--sage-deep)', fontVariantNumeric: 'tabular-nums' }}>
                    {mistakes.filter(m => m.streakCorrect >= 1).length}
                  </div>
                </div>
              </div>
            </div>
            <div className="rule-dashed" />
            <p style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--ink-2)', fontStyle: 'italic', fontFamily: 'var(--serif)' }}>
              错误多的优先看。同一知识点连对两次后自动出本。
            </p>
          </div>
        </div>

        <div className="page-pad" style={{ paddingTop: 18 }}>
          <SectionHead title="按紧急度排序" />
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {sorted.length === 0 ? (
              <div className="card-flat" style={{ textAlign: 'center', padding: 28 }}>
                <IconDaisy size={36} />
                <p className="muted" style={{ marginTop: 10 }}>错题本空着。这种空，比满还难维持。</p>
              </div>
            ) : sorted.map((m) => <MistakeCard key={m.knowledgePointId} m={m} />)}
          </div>
        </div>
        <div style={{ height: 112 }} />
      </div>

      {sorted.length > 0 && (
        <div className="sticky-cta">
          <button className="btn daisy full" style={{ height: 56 }}
            onClick={() => onPractice(sorted.map((m) => m.question))}>
            集中重练 {sorted.length} 道
            <IconArrowR size={18} color="var(--daisy-ink)" />
          </button>
        </div>
      )}
    </div>
  );
};

const MistakeCard: React.FC<{ m: MistakeBookItem }> = ({ m }) => {
  const isWarm = m.streakCorrect === 0 && m.wrong > 2;
  const isCool = m.streakCorrect >= 1;
  const heatColor = isWarm ? 'var(--brick)' : isCool ? 'var(--sage)' : 'var(--daisy-deep)';
  const subjectTone = m.question.subject?.includes('法规') ? 'daisy' : m.question.subject?.includes('实务') ? 'sage' : 'cobalt';
  return (
    <article className="card" style={{ padding: 16, position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, background: heatColor }} />
      <div style={{ paddingLeft: 10 }}>
        <div className="row-between" style={{ alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row" style={{ gap: 6, marginBottom: 6 }}>
              <span className={`tag ${subjectTone}`}>{m.question.examCategory || m.question.subject}</span>
              {m.streakCorrect > 0 && <span className="tag sage">连对 {m.streakCorrect}</span>}
            </div>
            <h3 className="h2-serif" style={{ fontSize: 17 }}>{m.question.title}</h3>
            <p className="micro" style={{ marginTop: 4 }}>
              {m.question.evidenceNote || m.question.explanation?.slice(0, 60) + '…'}
            </p>
          </div>
        </div>
        <div className="rule" style={{ margin: '12px 0' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', gap: 16 }}>
            <MicroStat label="错过" value={m.wrong} />
            <MicroStat label="对过" value={m.correct} />
            <MicroStat label="问法" value={m.variants} suffix="种" />
          </div>
          <div>
            {isWarm && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, color: 'var(--brick)', fontWeight: 600 }}><IconTrendUp size={12} color="var(--brick)" />升温</span>}
            {isCool && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, color: 'var(--sage)', fontWeight: 600 }}><IconTrendDn size={12} color="var(--sage)" />消化中</span>}
            {!isWarm && !isCool && <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>平稳</span>}
          </div>
        </div>
        {m.streakCorrect > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--ink-3)', marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
              <span>连对两次出本</span><span>{m.streakCorrect} / 2</span>
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {[0, 1].map((i) => (
                <div key={i} style={{ flex: 1, height: 6, borderRadius: 3, background: i < m.streakCorrect ? 'var(--sage)' : 'var(--rule)' }} />
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
};

const MicroStat: React.FC<{ label: string; value: number; suffix?: string }> = ({ label, value, suffix }) => (
  <div>
    <div style={{ fontSize: 10, color: 'var(--ink-4)', letterSpacing: '0.08em' }}>{label}</div>
    <div style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 16, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
      {value}{suffix && <span style={{ fontSize: 10, color: 'var(--ink-3)', marginLeft: 2 }}>{suffix}</span>}
    </div>
  </div>
);

// ═══════════════════════════════════════════════════════════════
