import React, { useMemo } from 'react';
import type { PublicSocialWorkQuestion, SocialWorkQuestion } from '../../shared/quiz-engine';
import type { KnowledgePoint } from '../../shared/knowledge-base';
import type { AnswerRecord } from '../types';
import { IconArrowR, IconCheck, IconClose, IconDots, IconX, StepProgress, TUTOR_CONSOLE, TUTOR_PRAISE } from '../components/ui';

export const QuizScreen: React.FC<{
  session: PublicSocialWorkQuestion[];
  currentIndex: number;
  selected: unknown;
  submitted: boolean;
  lastResult: AnswerRecord | null;
  knowledgePoint?: KnowledgePoint;
  onSelect: (q: PublicSocialWorkQuestion, id: string) => void;
  onSubmit: () => void;
  onNext: () => void;
  onQuit: () => void;
  submitting: boolean;
}> = ({ session, currentIndex, selected, submitted, lastResult, knowledgePoint, onSelect, onSubmit, onNext, onQuit, submitting }) => {
  const q = session[currentIndex];
  if (!q) return null;
  const total = session.length;
  const isMulti = q.questionType === 'multiple';
  const hasPick = isMulti
    ? Array.isArray(selected) && (selected as string[]).length > 0
    : selected !== null && selected !== undefined;

  const line = useMemo(() => {
    if (!submitted || !lastResult) return null;
    const list = lastResult.isCorrect ? TUTOR_PRAISE : TUTOR_CONSOLE;
    return list[(q.id.length + currentIndex) % list.length];
  }, [submitted, lastResult, q.id, currentIndex]);

  return (
    <div className="app app-fixed">
      <div style={{
        padding: 'calc(var(--top-safe) + 14px) 18px 14px',
        background: 'var(--paper)', borderBottom: '1px solid var(--rule)',
        position: 'relative', zIndex: 5,
      }}>
        <div className="row-between" style={{ marginBottom: 12 }}>
          <button className="icon-btn" onClick={onQuit} aria-label="退出">
            <IconClose size={16} color="var(--ink-2)" />
          </button>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, color: 'var(--ink-3)', letterSpacing: '0.1em' }}>{q.examCategory || q.subject}</div>
            <div style={{ fontFamily: 'var(--serif)', fontSize: 14, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ fontWeight: 600 }}>{currentIndex + 1}</span>
              <span style={{ color: 'var(--ink-4)', margin: '0 4px' }}>/</span>
              <span style={{ color: 'var(--ink-3)' }}>{total}</span>
            </div>
          </div>
        </div>
        <StepProgress current={currentIndex + (submitted ? 1 : 0)} total={total} />
      </div>

      <div className="app-scroll">
        <div style={{ padding: '20px 18px 12px' }}>
          <div className="card" style={{ padding: 22 }}>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              <span className={`tag ${isMulti ? 'cobalt' : 'daisy'}`}>{isMulti ? '多选' : '单选'}</span>
              {q.practiceFocus && <span className="tag">{q.practiceFocus}</span>}
              {q.difficulty && <span className="tag">{q.difficulty}</span>}
            </div>
            <p className="kicker" style={{ fontSize: 13 }}>{q.title}</p>
            <h1 style={{ marginTop: 8, fontFamily: 'var(--serif)', fontWeight: 500, fontSize: 21, lineHeight: 1.45, color: 'var(--ink)' }}>
              {q.question}
            </h1>
            {isMulti && !submitted && (
              <div style={{
                marginTop: 14, padding: '8px 12px',
                background: 'var(--cobalt-soft)', border: '1px dashed var(--cobalt)',
                borderRadius: 10, fontSize: 12, color: 'var(--cobalt)',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
                <IconDots size={14} color="var(--cobalt)" />多选题 · 至少选两个
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: '4px 18px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {q.options.map((opt) => {
            const pickedThis  = isPicked(q, selected, opt.id);
            const correctThis = submitted && lastResult ? isCorrectId(lastResult.correctAnswer, opt.id) : false;
            const wrongThis   = submitted && pickedThis && !correctThis;
            return (
              <OptionRow key={opt.id} opt={opt} multi={isMulti}
                picked={pickedThis} correct={correctThis} wrong={wrongThis}
                submitted={submitted} onClick={() => onSelect(q, opt.id)} />
            );
          })}
        </div>

        {submitted && lastResult && (
          <div style={{ padding: '4px 18px 24px' }}>
            <FeedbackCard result={lastResult} q={q} knowledgePoint={knowledgePoint} tutorLine={line} />
          </div>
        )}
        <div style={{ height: 110 }} />
      </div>

      <div className="sticky-cta">
        <button className={`btn full ${submitted ? 'daisy' : ''}`} style={{ height: 56 }}
          disabled={submitting || (!submitted && !hasPick)}
          onClick={submitted ? onNext : onSubmit}>
          {submitting
            ? '提交中…'
            : submitted
            ? currentIndex >= total - 1
              ? <><span>查看本轮战况</span><IconArrowR size={18} color="var(--daisy-ink)" /></>
              : <><span>下一题</span><IconArrowR size={18} color="var(--daisy-ink)" /></>
            : isMulti ? '提交本题（多选）' : '提交答案'}
        </button>
      </div>
    </div>
  );
};

const OptionRow: React.FC<{
  opt: { id: string; text: string }; multi: boolean;
  picked: boolean; correct: boolean; wrong: boolean;
  submitted: boolean; onClick: () => void;
}> = ({ opt, multi, picked, correct, wrong, submitted, onClick }) => {
  let borderColor = 'var(--rule)', bg = 'var(--card)';
  let letterBg = 'var(--card-2)', letterBorder = 'var(--rule-strong)', letterColor = 'var(--ink-2)';
  if (picked && !submitted)  { borderColor = 'var(--ink)'; letterBg = 'var(--ink)'; letterColor = 'var(--paper)'; letterBorder = 'var(--ink)'; }
  if (correct) { borderColor = 'var(--sage)'; bg = 'var(--sage-soft)'; letterBg = 'var(--sage)'; letterColor = '#fff'; letterBorder = 'var(--sage)'; }
  if (wrong)   { borderColor = 'var(--brick)'; bg = 'var(--brick-soft)'; letterBg = 'var(--brick)'; letterColor = '#fff'; letterBorder = 'var(--brick)'; }
  return (
    <button onClick={onClick} disabled={submitted}
      style={{
        display: 'grid', gridTemplateColumns: '40px 1fr', gap: 12, alignItems: 'center',
        padding: '14px 14px', background: bg, border: `1px solid ${borderColor}`,
        borderRadius: 'var(--r-2)', textAlign: 'left', transition: 'all 140ms',
        cursor: submitted ? 'default' : 'pointer',
      }}>
      <div style={{
        width: 32, height: 32, borderRadius: multi ? 8 : 999,
        background: letterBg, border: `1px solid ${letterBorder}`, color: letterColor,
        display: 'grid', placeItems: 'center',
        fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 15,
      }}>
        {correct ? <IconCheck size={16} color="#fff" sw={2} />
          : wrong ? <IconClose size={16} color="#fff" sw={2} />
          : opt.id}
      </div>
      <div style={{ fontSize: 15, lineHeight: 1.5, color: 'var(--ink)' }}>{opt.text}</div>
    </button>
  );
};

const FeedbackCard: React.FC<{
  result: AnswerRecord;
  q: PublicSocialWorkQuestion;
  knowledgePoint?: KnowledgePoint;
  tutorLine: string | null;
}> = ({ result, q, knowledgePoint, tutorLine }) => {
  const accent = result.isCorrect ? 'var(--sage)' : 'var(--brick)';
  const accentBg = result.isCorrect ? 'var(--sage-soft)' : 'var(--brick-soft)';
  const ans = Array.isArray(result.correctAnswer) ? result.correctAnswer.join(' · ') : result.correctAnswer;
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', borderColor: accent }}>
      <div style={{ background: accentBg, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: `1px solid ${accent}` }}>
        {result.isCorrect ? <IconCheck size={20} color={accent} sw={2} /> : <IconX size={20} color={accent} sw={2} />}
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 16, color: accent }}>
            {result.isCorrect ? '答对了' : '答错了'}
          </div>
          {tutorLine && (
            <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 2, fontStyle: 'italic' }}>老师：{tutorLine}</div>
          )}
        </div>
      </div>
      <div style={{ padding: '16px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, paddingBottom: 10, borderBottom: '1px dashed var(--rule-strong)' }}>
          <span className="eyebrow">正确答案</span>
          <span style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 18, color: 'var(--ink)' }}>{ans}</span>
        </div>
        <p style={{ marginTop: 12, fontSize: 14, lineHeight: 1.7, color: 'var(--ink-2)' }}>{result.explanation}</p>
        {knowledgePoint && (
          <details style={{ marginTop: 14, border: '1px solid var(--rule)', borderRadius: 'var(--r-2)', background: 'var(--card-2)', padding: '12px 14px' }}>
            <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--ink)', letterSpacing: '0.04em' }}>
              知识点详情 · {knowledgePoint.title}
            </summary>
            <div style={{ marginTop: 10, display: 'grid', gap: 8, fontSize: 12, lineHeight: 1.65, color: 'var(--ink-2)' }}>
              <div><strong style={{ color: 'var(--ink)' }}>核心</strong> · {knowledgePoint.core}</div>
              <div><strong style={{ color: 'var(--ink)' }}>训练定位</strong> · {knowledgePoint.application}</div>
              <div><strong style={{ color: 'var(--ink)' }}>易错点</strong> · {knowledgePoint.commonTrap}</div>
              <div><strong style={{ color: 'var(--ink)' }}>权威依据</strong> · {knowledgePoint.sourceAuthority}</div>
            </div>
          </details>
        )}
        <div style={{ marginTop: 14, fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.65 }}>
          <div><strong style={{ color: 'var(--ink-2)' }}>训练定位</strong> · {[q.examCategory, q.practiceFocus].filter(Boolean).join(' · ')}</div>
          <div style={{ marginTop: 4 }}><strong style={{ color: 'var(--ink-2)' }}>权威依据</strong> · {q.sourceAuthority ?? q.source}</div>
          {q.evidenceNote && <div style={{ marginTop: 4 }}><strong style={{ color: 'var(--ink-2)' }}>记忆点</strong> · {q.evidenceNote}</div>}
        </div>
      </div>
    </div>
  );
};

function isPicked(q: PublicSocialWorkQuestion, sel: unknown, id: string): boolean {
  if (q.questionType === 'multiple') return Array.isArray(sel) && (sel as string[]).map(String).includes(id);
  return String(sel) === id;
}
function isCorrectId(answer: SocialWorkQuestion['answer'], id: string): boolean {
  const ans = Array.isArray(answer) ? answer.map(String) : [String(answer)];
  return ans.includes(id);
}

// ═══════════════════════════════════════════════════════════════
