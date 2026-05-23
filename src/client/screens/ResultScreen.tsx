import React from 'react';
import type { PublicSocialWorkQuestion, SubjectCategory } from '../../shared/quiz-engine';
import type { AnswerRecord } from '../types';
import { IconBookmark, IconClock, IconClose, IconDaisy, IconQuill, IconArrowR, RingMastery, SectionHead, TypeDonut } from '../components/ui';

export const ResultScreen: React.FC<{
  answers: AnswerRecord[];
  category: SubjectCategory;
  elapsedMs: number;
  onRestart: () => void;
  onRetryWrong: (qs: PublicSocialWorkQuestion[]) => void;
  onHome: () => void;
}> = ({ answers, elapsedMs, onRestart, onRetryWrong, onHome }) => {
  const correct  = answers.filter((a) => a.isCorrect).length;
  const total    = answers.length;
  const accuracy = total === 0 ? 0 : correct / total;
  const wrong    = answers.filter((a) => !a.isCorrect);
  const minutes  = Math.max(1, Math.round(elapsedMs / 60000));
  const avgSec   = total === 0 ? 0 : Math.round(elapsedMs / 1000 / total);
  const single   = breakdownOf(answers, 'single');
  const multi    = breakdownOf(answers, 'multiple');
  const verdict  = verdictFor(accuracy);

  return (
    <div className="app app-fixed">
      <div className="app-scroll">
        <div style={{ padding: 'calc(var(--top-safe) + 14px) 18px 6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="icon-btn" onClick={onHome} aria-label="返回"><IconClose size={16} color="var(--ink-2)" /></button>
          <div className="kicker" style={{ fontSize: 14 }}>本轮战报</div>
          <div style={{ width: 36 }} />
        </div>

        <div style={{ padding: '8px 18px 4px', textAlign: 'center' }}>
          <RingMastery value={accuracy} size={196} stroke={14} label="本轮正确率" sub={`${correct} / ${total} 答对`}
            accent={accuracy >= 0.85 ? 'var(--sage)' : accuracy >= 0.6 ? 'var(--daisy)' : 'var(--brick)'} />
          <div style={{ marginTop: 14 }}>
            <div className="tape" style={{ fontSize: 14 }}>{verdict.tag}</div>
            <p style={{ marginTop: 14, maxWidth: 320, marginLeft: 'auto', marginRight: 'auto', fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 17, lineHeight: 1.5, color: 'var(--ink-2)' }}>
              {verdict.line}
            </p>
          </div>
        </div>

        <div style={{ padding: '18px 18px 4px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            <ResultStat label="用时" value={`${minutes}`} unit="分钟" icon={<IconClock size={14} color="var(--cobalt)" />} />
            <ResultStat label="平均" value={`${avgSec}`} unit="秒/题" icon={<IconQuill size={14} color="var(--ink-3)" />} />
            <ResultStat label="错题" value={`${wrong.length}`} unit={`/${total}`} icon={<IconBookmark size={14} color="var(--brick)" />} />
          </div>
        </div>

        <div className="page-pad" style={{ paddingTop: 18 }}>
          <SectionHead title="题型拆解" />
          <div className="card" style={{ padding: 18, marginTop: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <TypeDonut single={single} multiple={multi} size={108} stroke={14} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <BreakdownRow color="var(--sage)"       label="单选 · 对" value={single.correct} />
                <BreakdownRow color="var(--brick)"      label="单选 · 错" value={single.wrong} />
                <BreakdownRow color="var(--cobalt)"     label="多选 · 对" value={multi.correct} />
                <BreakdownRow color="var(--daisy-deep)" label="多选 · 错" value={multi.wrong} />
              </div>
            </div>
          </div>
        </div>

        <div className="page-pad" style={{ paddingTop: 18 }}>
          <SectionHead title={`错题速览 · ${wrong.length}`} right={wrong.length > 0 ? <span className="micro">已自动入错题本</span> : undefined} />
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {wrong.length === 0 ? (
              <div className="card-flat" style={{ textAlign: 'center', padding: 24 }}>
                <IconDaisy size={32} />
                <p className="muted" style={{ marginTop: 8, fontSize: 14 }}>这一轮没有错题。挺稳。</p>
              </div>
            ) : wrong.slice(0, 10).map(({ question, explanation }, i) => (
              <article key={question.id} className="card" style={{ padding: 14 }}>
                <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--brick-soft)', color: 'var(--brick-deep)', display: 'grid', placeItems: 'center', fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 13 }}>{i + 1}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                      <span className="tag brick">{question.examCategory || question.subject}</span>
                      <span className="tag">{question.questionType === 'multiple' ? '多选' : '单选'}</span>
                    </div>
                    <div style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 15 }}>{question.title}</div>
                    <p className="micro" style={{ marginTop: 4 }}>
                      {question.evidenceNote || explanation.slice(0, 48) + '…'}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
        <div style={{ height: 168 }} />
      </div>

      <div className="sticky-cta">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn daisy full" style={{ height: 52 }} disabled={wrong.length === 0}
            onClick={() => onRetryWrong(wrong.map((w) => w.question))}>
            重练 {wrong.length} 道错题
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn ghost" style={{ flex: 1 }} onClick={onRestart}>再来一轮</button>
            <button className="btn ghost" style={{ flex: 1 }} onClick={onHome}>返回首页</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const ResultStat: React.FC<{ label: string; value: string; unit: string; icon: React.ReactNode }> = ({ label, value, unit, icon }) => (
  <div className="card-flat" style={{ padding: '12px 12px' }}>
    <div style={{ fontSize: 11, color: 'var(--ink-3)', display: 'flex', alignItems: 'center', gap: 4, letterSpacing: '0.08em' }}>
      {icon}{label}
    </div>
    <div style={{ marginTop: 6, display: 'flex', alignItems: 'baseline', gap: 4 }}>
      <span style={{ fontFamily: 'var(--serif)', fontSize: 24, color: 'var(--ink)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{value}</span>
      <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>{unit}</span>
    </div>
  </div>
);

const BreakdownRow: React.FC<{ color: string; label: string; value: number }> = ({ color, label, value }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '10px 1fr 28px', gap: 10, alignItems: 'center' }}>
    <span style={{ width: 10, height: 10, background: color, borderRadius: 2 }} />
    <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{label}</span>
    <span style={{ fontFamily: 'var(--serif)', fontSize: 13, color: 'var(--ink)', textAlign: 'right', fontWeight: 600 }}>{value}</span>
  </div>
);

function breakdownOf(answers: AnswerRecord[], type: string) {
  const rows = answers.filter((a) => a.question.questionType === type);
  return { correct: rows.filter((a) => a.isCorrect).length, wrong: rows.filter((a) => !a.isCorrect).length };
}

function verdictFor(acc: number): { tag: string; line: string } {
  if (acc >= 0.95) return { tag: '神手感', line: '别飘。神手感的下一轮往往会摔一跤。' };
  if (acc >= 0.85) return { tag: '稳了', line: '错的几道我标好了，五分钟看一眼就行。' };
  if (acc >= 0.70) return { tag: '可以', line: '错题在路上的，下一轮你会更熟。' };
  if (acc >= 0.50) return { tag: '回炉', line: '这几道知识点我们一起把关键词圈出来。' };
  return { tag: '别急', line: '一轮看不出什么，明天再来一次，记忆是被重复养出来的。' };
}

// ═══════════════════════════════════════════════════════════════
