import React, { useMemo } from 'react';
import { QUESTION_COUNTS, SUBJECT_CATEGORIES, filterQuestionsByCategory, type PublicSocialWorkQuestion, type SubjectCategory } from '../../shared/quiz-engine';
import type { MistakeBookItem, ReviewPlanPayload, StudyLearner } from '../api';
import type { KpItem } from '../types';
import { getGreeting, IconBookmark, IconChart, IconCheck2, IconDaisy, IconLogout, IconMoon, IconSun, IconButton, KpHeatmap, MasteryBars, RingMastery, SectionHead, TrendBars } from '../components/ui';

const StatLine: React.FC<{ icon: React.ReactNode; label: string; value: React.ReactNode }> = ({ icon, label, value }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--ink-3)' }}>
      {icon}{label}
    </span>
    <span style={{ display: 'inline-flex', alignItems: 'baseline', color: 'var(--ink)' }}>{value}</span>
  </div>
);

const KpLegend: React.FC = () => {
  const dot = (c: string) => <span style={{ width: 8, height: 8, background: c, borderRadius: 2, display: 'inline-block' }} />;
  return (
    <div style={{ display: 'flex', gap: 10, fontSize: 11, color: 'var(--ink-3)' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{dot('var(--brick)')}弱</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{dot('var(--daisy)')}中</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{dot('var(--sage)')}稳</span>
    </div>
  );
};

export const HomeScreen: React.FC<{
  learner: StudyLearner;
  stats: { attempts: number; correct: number };
  kpItems: KpItem[];
  subjects: typeof SUBJECT_CATEGORIES;
  questions: PublicSocialWorkQuestion[];
  mistakes: MistakeBookItem[];
  reviewPlan: ReviewPlanPayload | null;
  selectedCategory: SubjectCategory;
  resumableSession: { currentIndex: number; total: number; category: SubjectCategory } | null;
  onSelectCategory: (c: SubjectCategory) => void;
  onStart: () => void;
  onStartReview: () => void;
  onResume: () => void;
  onOpenMistakes: () => void;
  onLogout: () => void;
  onToggleTheme: () => void;
  theme: string;
}> = ({
  learner, stats, kpItems, subjects, questions, mistakes,
  reviewPlan, selectedCategory, resumableSession, onSelectCategory, onStart, onStartReview, onResume, onOpenMistakes, onLogout, onToggleTheme, theme,
}) => {
  const overallMastery = useMemo(() => {
    if (!kpItems.length) return 0;
    const weighted = kpItems.reduce((s, k) => s + k.mastery * (k.attempts || 1), 0);
    const totalW   = kpItems.reduce((s, k) => s + (k.attempts || 1), 0);
    return totalW === 0 ? 0 : weighted / totalW;
  }, [kpItems]);

  const subjectMastery = useMemo(() =>
    subjects.map((s) => {
      const matched = kpItems.filter((k) => k.subject === (s.subject || s.label));
      const avg = matched.length === 0 ? 0
        : matched.reduce((sum, k) => sum + k.mastery, 0) / matched.length;
      return { id: s.id, label: s.label, value: avg };
    }),
    [kpItems, subjects],
  );

  const greet = getGreeting(0);

  const mistakeTrend = useMemo(() => {
    const total = mistakes.reduce((s, m) => s + m.wrong, 0);
    return [0, 1, 0, 1, 0, 0, total].map((v, i) =>
      i === 6 ? total : Math.round(total * (i / 10)),
    );
  }, [mistakes]);

  const dueReviewItems = useMemo(() =>
    reviewPlan?.items.filter((item) => item.dueAt <= Date.now()) ?? [],
    [reviewPlan],
  );

  return (
    <div className="app app-fixed">
      <div className="app-scroll">
        {/* Topbar */}
        <div style={{
          padding: 'calc(var(--top-safe) + 18px) 20px 8px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <IconDaisy size={28} />
            <div>
              <div style={{ fontSize: 11, letterSpacing: '0.16em', color: 'var(--daisy-deep)', fontWeight: 600 }}>好社工</div>
              <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 1 }}>有爱心</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <IconButton onClick={onToggleTheme} label="切换主题">
              {theme === 'dark' ? <IconSun size={18} color="var(--ink-2)" /> : <IconMoon size={18} color="var(--ink-2)" />}
            </IconButton>
            <IconButton onClick={onLogout} label="退出">
              <IconLogout size={18} color="var(--ink-2)" />
            </IconButton>
          </div>
        </div>

        {/* Greeting */}
        <div className="page-pad" style={{ paddingTop: 18, paddingBottom: 4 }}>
          <p className="kicker" style={{ fontSize: 15 }}>{greet.kicker}</p>
          <h1 className="h1-serif" style={{ marginTop: 6, fontSize: 28 }}>{greet.title}</h1>
          <p style={{ marginTop: 8, fontSize: 14, color: 'var(--ink-2)', lineHeight: 1.65, maxWidth: 320 }}>
            {greet.body}
          </p>
        </div>

        {/* Mastery ring */}
        <div className="page-pad" style={{ paddingTop: 16 }}>
          <div className="card" style={{ padding: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <RingMastery value={overallMastery} size={148} stroke={12} label="整体掌握度" sub={`${kpItems.length} 个知识点`} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <StatLine
                  icon={<IconChart size={16} color="var(--daisy-deep)" />}
                  label="累计作答"
                  value={<><span style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 26 }}>{stats.attempts}</span><span style={{ fontSize: 13, color: 'var(--ink-3)', marginLeft: 4 }}>题</span></>}
                />
                <div style={{ height: 1, background: 'var(--rule)' }} />
                <StatLine
                  icon={<IconCheck2 size={16} color="var(--sage)" />}
                  label="累计答对"
                  value={<><span style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 26 }}>{stats.correct}</span><span style={{ fontSize: 13, color: 'var(--ink-3)', marginLeft: 4 }}>/ {stats.attempts}</span></>}
                />
                <div style={{ height: 1, background: 'var(--rule)' }} />
                <StatLine
                  icon={<IconBookmark size={16} color="var(--brick)" />}
                  label="错题本"
                  value={<><span style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 26 }}>{mistakes.length}</span><span style={{ fontSize: 13, color: 'var(--ink-3)', marginLeft: 4 }}>个</span></>}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Subject mastery */}
        <div className="page-pad" style={{ paddingTop: 18 }}>
          <SectionHead title="三科手感" right={<span className="micro">圈一个开始</span>} />
          <div className="card" style={{ padding: 18, marginTop: 8 }}>
            <MasteryBars items={subjectMastery} />
            <div style={{ height: 14 }} />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {subjects.map((s) => {
                const isSel = selectedCategory === s.id;
                const cnt = filterQuestionsByCategory(questions, s.id as SubjectCategory).length;
                return (
                  <button key={s.id} onClick={() => onSelectCategory(s.id as SubjectCategory)}
                    style={{
                      padding: '12px 10px', borderRadius: 'var(--r-2)',
                      border: `1px solid ${isSel ? 'var(--ink)' : 'var(--rule)'}`,
                      background: isSel ? 'var(--ink)' : 'var(--card-2)',
                      color: isSel ? 'var(--paper)' : 'var(--ink-2)',
                      textAlign: 'left', transition: 'all 140ms',
                    }}>
                    <div style={{ fontFamily: 'var(--serif)', fontWeight: 600, fontSize: 15 }}>{s.label}</div>
                    <div style={{ fontSize: 11, opacity: 0.7, marginTop: 2 }}>{cnt} 题</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* KP Heatmap */}
        {kpItems.length > 0 && (
          <div className="page-pad" style={{ paddingTop: 18 }}>
            <SectionHead title="知识点打点" right={<KpLegend />} />
            <div className="card" style={{ padding: 16, marginTop: 8 }}>
              <KpHeatmap items={kpItems.slice(0, 18)} columns={6} />
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink-3)' }}>
                <span>共 {kpItems.length} 个</span>
                <span>
                  {kpItems.filter(k => k.mastery >= 0.67).length} 掌握 · {kpItems.filter(k => k.mastery > 0 && k.mastery < 0.34).length} 待巩固 · {kpItems.filter(k => k.mastery === 0).length} 未练
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Mistakes hook */}
        {resumableSession && (
          <div className="page-pad" style={{ paddingTop: 18 }}>
            <button onClick={onResume} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 0 }}>
              <div className="card" style={{ padding: 18 }}>
                <div className="row-between" style={{ alignItems: 'center', gap: 14 }}>
                  <div>
                    <div className="eyebrow" style={{ color: 'var(--cobalt)' }}>未完成练习</div>
                    <h3 className="h2-serif" style={{ marginTop: 4, fontSize: 18 }}>
                      继续第 {resumableSession.currentIndex + 1} / {resumableSession.total} 题
                    </h3>
                    <p className="micro" style={{ marginTop: 4 }}>刷新后已保存本轮进度。</p>
                  </div>
                  <IconChart size={22} color="var(--cobalt)" />
                </div>
              </div>
            </button>
          </div>
        )}

        {reviewPlan && (
          <div className="page-pad" style={{ paddingTop: 18 }}>
            <button
              onClick={onStartReview}
              disabled={dueReviewItems.length === 0}
              style={{ display: 'block', width: '100%', textAlign: 'left', padding: 0, opacity: dueReviewItems.length === 0 ? 0.72 : 1 }}
            >
              <div className="card" style={{ padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  <div style={{
                    width: 42, height: 42, borderRadius: 10, background: 'var(--sage-soft)',
                    display: 'grid', placeItems: 'center', flexShrink: 0,
                  }}>
                    <IconCheck2 size={20} color="var(--sage)" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="eyebrow" style={{ color: 'var(--sage-deep)' }}>今日复习</div>
                    <h3 className="h2-serif" style={{ marginTop: 4, fontSize: 18 }}>
                      {reviewPlan.dueCount} 个知识点到期
                    </h3>
                    <p className="micro" style={{ marginTop: 4 }}>
                      已完成 {reviewPlan.completedCount} 个
                      {dueReviewItems[0] ? ` · 优先：${dueReviewItems[0].title}` : ' · 今天没有待复习项'}
                    </p>
                  </div>
                  <IconChart size={22} color="var(--sage)" />
                </div>
              </div>
            </button>
          </div>
        )}

        <div className="page-pad" style={{ paddingTop: 18 }}>
          <button onClick={onOpenMistakes} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 0 }}>
            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div style={{
                  width: 42, height: 42, borderRadius: 10, background: 'var(--brick-soft)',
                  display: 'grid', placeItems: 'center', flexShrink: 0,
                }}>
                  <IconBookmark size={20} color="var(--brick)" />
                </div>
                <div style={{ flex: 1 }}>
                  <div className="eyebrow" style={{ color: 'var(--brick)' }}>错题本</div>
                  <h3 className="h2-serif" style={{ marginTop: 4, fontSize: 18 }}>
                    {mistakes.length} 个知识点回炉
                  </h3>
                  <p className="micro" style={{ marginTop: 4 }}>连对两次自动出本。点击进入查看 →</p>
                </div>
                <div style={{ minWidth: 84 }}>
                  <TrendBars values={mistakeTrend} height={42} />
                </div>
              </div>
            </div>
          </button>
        </div>

        <div style={{ height: 120 }} />
      </div>

      <div className="sticky-cta">
        <button className="btn daisy full" onClick={onStart} style={{ height: 56 }}>
          <span>开始今天的 {QUESTION_COUNTS.single + QUESTION_COUNTS.multiple} 题</span>
          <span style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 14, opacity: 0.7, marginLeft: 4 }}>
            · {QUESTION_COUNTS.single} 单 · {QUESTION_COUNTS.multiple} 多
          </span>
        </button>
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════
