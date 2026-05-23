import React, { useEffect, useMemo, useState } from 'react';
import { SUBJECT_CATEGORIES, type ProgressMap, type PublicSocialWorkQuestion, type SubjectCategory } from '../shared/quiz-engine';
import type { KnowledgePoint } from '../shared/knowledge-base';
import { clearStoredAuth, createQuizSession, fetchCurrentQuizSession, fetchKnowledgePoints, fetchMistakes, fetchProgress, fetchQuestions, fetchReviewPlan, loadStoredAuth, loginLearner, logoutLearner, recordAnswer, saveStoredAuth, updateMistakeState, type MistakeBookItem, type QuizSessionPayload, type ReviewPlanPayload, type StudyLearner } from './api';
import { IconDaisy } from './components/ui';
import { HomeScreen } from './screens/HomeScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MistakesScreen } from './screens/MistakesScreen';
import { QuizScreen } from './screens/QuizScreen';
import { ResultScreen } from './screens/ResultScreen';
import type { AnswerRecord, KpItem } from './types';

type Mode = 'home' | 'quiz' | 'result' | 'mistakes';

export const App: React.FC = () => {
  const [questions, setQuestions] = useState<PublicSocialWorkQuestion[]>([]);
  const [knowledgePoints, setKnowledgePoints] = useState<KnowledgePoint[]>([]);
  const [progress,  setProgress]  = useState<ProgressMap>({});
  const [mistakes,  setMistakes]  = useState<MistakeBookItem[]>([]);
  const [bookmarkedMistakes, setBookmarkedMistakes] = useState<MistakeBookItem[]>([]);
  const [reviewPlan, setReviewPlan] = useState<ReviewPlanPayload | null>(null);
  const [learner,   setLearner]   = useState<StudyLearner | null>(null);
  const [token,     setToken]     = useState('');
  const [mode,      setMode]      = useState<Mode>('home');
  const [session,   setSession]   = useState<PublicSocialWorkQuestion[]>([]);
  const [serverSession, setServerSession] = useState<QuizSessionPayload | null>(null);
  const [answers,   setAnswers]   = useState<AnswerRecord[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected,  setSelected]  = useState<unknown>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult,setLastResult]= useState<AnswerRecord | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<SubjectCategory>('comprehensive');
  const [activeCategory,   setActiveCategory]   = useState<SubjectCategory>('comprehensive');
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(true);
  const [quizStartedAt, setQuizStartedAt] = useState(0);
  const [quizElapsed,   setQuizElapsed]   = useState(0);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    (localStorage.getItem('daisy-theme') as 'light' | 'dark') || 'light',
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('daisy-theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleAuthExpired = () => {
      setLearner(null);
      setToken('');
      setProgress({});
      setMistakes([]);
      setBookmarkedMistakes([]);
      setKnowledgePoints([]);
      setReviewPlan(null);
      setMode('home');
      setError('学习会话已失效，请重新登录');
    };
    window.addEventListener('sw-auth-expired', handleAuthExpired);
    return () => window.removeEventListener('sw-auth-expired', handleAuthExpired);
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const stored = loadStoredAuth();
        if (stored) {
          const [questionRows, progressRows, mistakeRows, bookmarkedRows, knowledgeRows, reviewRows, currentSession] = await Promise.all([
            fetchQuestions(stored.token),
            fetchProgress(stored.token),
            fetchMistakes(stored.token),
            fetchMistakes(stored.token, 'bookmarked'),
            fetchKnowledgePoints(stored.token),
            fetchReviewPlan(stored.token),
            fetchCurrentQuizSession(stored.token),
          ]);
          if (!active) return;
          setQuestions(questionRows);
          setLearner(stored.learner);
          setToken(stored.token);
          setProgress(progressRows);
          setMistakes(mistakeRows);
          setBookmarkedMistakes(bookmarkedRows);
          setKnowledgePoints(knowledgeRows);
          setReviewPlan(reviewRows);
          setServerSession(currentSession);
        }
      } catch (err) {
        clearStoredAuth();
        setError(err instanceof Error ? err.message : '加载失败');
      } finally {
        if (active) setLoading(false);
      }
    }
    bootstrap();
    return () => { active = false; };
  }, []);

  const stats = useMemo(() => {
    const rows = Object.values(progress);
    return {
      attempts: rows.reduce((s, r) => s + r.attempts, 0),
      correct:  rows.reduce((s, r) => s + r.correct, 0),
    };
  }, [progress]);

  const kpItems: KpItem[] = useMemo(() => {
    const map = new Map<string, { label: string; subject: string; attempts: number; correct: number }>();
    questions.forEach((q) => {
      if (!map.has(q.knowledgePointId)) {
        map.set(q.knowledgePointId, {
          label: q.title.length > 5 ? q.title.slice(0, 5) : q.title,
          subject: q.subject, attempts: 0, correct: 0,
        });
      }
    });
    for (const [id, kp] of map) {
      const p = progress[id];
      if (p) { kp.attempts = p.attempts; kp.correct = p.correct; }
    }
    return Array.from(map.entries()).map(([id, kp]) => ({
      id, label: kp.label, subject: kp.subject,
      mastery: kp.attempts === 0 ? 0 : kp.correct / kp.attempts,
      attempts: kp.attempts,
    }));
  }, [questions, progress]);

  const knowledgePointMap = useMemo(() =>
    Object.fromEntries(knowledgePoints.map((item) => [item.id, item])),
    [knowledgePoints],
  );

  async function handleLogin(displayName: string, studyCode: string) {
    setError('');
    const payload = await loginLearner(displayName, studyCode);
    const [questionRows, mistakeRows, bookmarkedRows, knowledgeRows, reviewRows] = await Promise.all([
      fetchQuestions(payload.token),
      fetchMistakes(payload.token),
      fetchMistakes(payload.token, 'bookmarked'),
      fetchKnowledgePoints(payload.token),
      fetchReviewPlan(payload.token),
    ]);
    const currentSession = await fetchCurrentQuizSession(payload.token);
    setQuestions(questionRows);
    setLearner(payload.learner);
    setToken(payload.token);
    setProgress(payload.progress);
    setMistakes(mistakeRows);
    setBookmarkedMistakes(bookmarkedRows);
    setKnowledgePoints(knowledgeRows);
    setReviewPlan(reviewRows);
    setServerSession(currentSession);
    saveStoredAuth(payload.token, payload.learner);
  }

  function openQuizSession(nextSession: QuizSessionPayload) {
    setServerSession(nextSession);
    setSession(nextSession.questions);
    setAnswers([]);
    setCurrentIndex(nextSession.currentIndex);
    setSelected(null);
    setSubmitted(false);
    setLastResult(null);
    setActiveCategory(nextSession.category as SubjectCategory);
    setQuizStartedAt(Date.now());
    setQuizElapsed(0);
    setMode('quiz');
  }

  async function startQuiz(category = selectedCategory, next?: PublicSocialWorkQuestion[]) {
    if (next) {
      setServerSession(null);
      setSession(next);
      setAnswers([]);
      setCurrentIndex(0);
      setSelected(null);
      setSubmitted(false);
      setLastResult(null);
      setActiveCategory(category);
      setQuizStartedAt(Date.now());
      setQuizElapsed(0);
      setMode('quiz');
      return;
    }
    openQuizSession(await createQuizSession(token, category));
  }

  async function startReviewQuiz() {
    if (!reviewPlan) return;
    const dueKnowledgePointIds = reviewPlan.items
      .filter((item) => item.dueAt <= Date.now())
      .map((item) => item.knowledgePointId)
      .slice(0, 50);
    if (dueKnowledgePointIds.length === 0) return;
    openQuizSession(await createQuizSession(token, 'comprehensive', dueKnowledgePointIds));
  }

  function toggleOption(question: PublicSocialWorkQuestion, optionId: string) {
    if (submitted) return;
    if (question.questionType === 'multiple') {
      const set = new Set(Array.isArray(selected) ? (selected as string[]).map(String) : []);
      set.has(optionId) ? set.delete(optionId) : set.add(optionId);
      setSelected([...set]);
    } else {
      setSelected(optionId);
    }
  }

  async function submitAnswer() {
    const question = session[currentIndex];
    if (!question || submitting) return;
    const answeredAt = Date.now();
    setSubmitting(true);
    try {
      const feedback = await recordAnswer(token, {
        questionId: question.id,
        selectedAnswer: selected,
        answeredAt,
      });
      const result: AnswerRecord = {
        question,
        selectedAnswer: selected,
        isCorrect: feedback.isCorrect,
        correctAnswer: feedback.correctAnswer,
        explanation: feedback.explanation,
      };
      setProgress(feedback.progress);
      setLastResult(result);
      setAnswers((items) => [...items, result]);
      setSubmitted(true);
      const [mistakeRows, bookmarkedRows, reviewRows, currentSession] = await Promise.all([
        fetchMistakes(token),
        fetchMistakes(token, 'bookmarked'),
        fetchReviewPlan(token),
        fetchCurrentQuizSession(token),
      ]);
      setMistakes(mistakeRows);
      setBookmarkedMistakes(bookmarkedRows);
      setReviewPlan(reviewRows);
      setServerSession(currentSession);
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    const currentToken = token;
    clearStoredAuth();
    setLearner(null);
    setToken('');
    setProgress({});
    setMistakes([]);
    setBookmarkedMistakes([]);
    setKnowledgePoints([]);
    setReviewPlan(null);
    setMode('home');
    if (!currentToken) return;
    try {
      await logoutLearner(currentToken);
    } catch {
      // 本地退出优先，服务端 401/网络失败不阻塞用户离开当前会话。
    }
  }

  async function refreshMistakesAndReview() {
    const [mistakeRows, bookmarkedRows, reviewRows] = await Promise.all([
      fetchMistakes(token),
      fetchMistakes(token, 'bookmarked'),
      fetchReviewPlan(token),
    ]);
    setMistakes(mistakeRows);
    setBookmarkedMistakes(bookmarkedRows);
    setReviewPlan(reviewRows);
  }

  async function toggleMistakeBookmark(item: MistakeBookItem) {
    try {
      await updateMistakeState(token, item.knowledgePointId, { bookmarked: !item.bookmarked });
      await refreshMistakesAndReview();
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新错题状态失败');
    }
  }

  async function markMistakeMastered(item: MistakeBookItem) {
    try {
      await updateMistakeState(token, item.knowledgePointId, { mastered: true });
      await refreshMistakesAndReview();
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新错题状态失败');
    }
  }

  function nextQuestion() {
    if (currentIndex >= session.length - 1) {
      setQuizElapsed(Date.now() - quizStartedAt);
      setMode('result');
      setServerSession(null);
      return;
    }
    setCurrentIndex((v) => v + 1);
    setSelected(null);
    setSubmitted(false);
    setSubmitting(false);
    setLastResult(null);
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-inner">
          <IconDaisy size={48} />
          <p style={{ fontFamily: 'var(--serif)', fontSize: 15, color: 'var(--ink-3)', letterSpacing: '0.08em' }}>
            题库加载中…
          </p>
        </div>
      </div>
    );
  }

  if (!learner) {
    return (
      <>
        {error && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100, padding: '12px 18px', background: 'var(--brick-soft)', color: 'var(--brick-deep)', fontSize: 13 }}>
            {error}
          </div>
        )}
        <LoginScreen onLogin={handleLogin} />
      </>
    );
  }

  if (mode === 'quiz') {
    return (
      <QuizScreen
        session={session} currentIndex={currentIndex}
        selected={selected} submitted={submitted} lastResult={lastResult}
        knowledgePoint={qKnowledgePoint(session[currentIndex], knowledgePointMap)}
        onSelect={toggleOption} onSubmit={submitAnswer} onNext={nextQuestion}
        onQuit={() => setMode('home')}
        submitting={submitting}
      />
    );
  }

  if (mode === 'result') {
    return (
      <ResultScreen
        answers={answers} category={activeCategory}
        elapsedMs={quizElapsed || (Date.now() - quizStartedAt)}
        onRestart={() => { void startQuiz(); }}
        onRetryWrong={(wrongQs) => { void startQuiz(activeCategory, wrongQs); }}
        onHome={() => setMode('home')}
      />
    );
  }

  if (mode === 'mistakes') {
    return (
      <MistakesScreen
        mistakes={mistakes}
        bookmarkedMistakes={bookmarkedMistakes}
        knowledgePoints={knowledgePointMap}
        onPractice={(wrongQs) => { void startQuiz(selectedCategory, wrongQs); }}
        onToggleBookmark={(item) => { void toggleMistakeBookmark(item); }}
        onMarkMastered={(item) => { void markMistakeMastered(item); }}
        onHome={() => setMode('home')}
      />
    );
  }

  return (
    <HomeScreen
      learner={learner} stats={stats} kpItems={kpItems}
      subjects={SUBJECT_CATEGORIES} questions={questions} mistakes={mistakes}
      reviewPlan={reviewPlan}
      selectedCategory={selectedCategory} onSelectCategory={setSelectedCategory}
      resumableSession={serverSession ? {
        currentIndex: serverSession.currentIndex,
        total: serverSession.questions.length,
        category: serverSession.category as SubjectCategory,
      } : null}
      onStart={() => { void startQuiz(); }}
      onStartReview={() => { void startReviewQuiz(); }}
      onResume={() => { if (serverSession) openQuizSession(serverSession); }}
      onOpenMistakes={() => setMode('mistakes')}
      onLogout={handleLogout}
      onToggleTheme={() => setTheme((t) => t === 'light' ? 'dark' : 'light')}
      theme={theme}
    />
  );
};

function qKnowledgePoint(
  question: PublicSocialWorkQuestion | undefined,
  knowledgePoints: Record<string, KnowledgePoint>,
): KnowledgePoint | undefined {
  return question ? knowledgePoints[question.knowledgePointId] : undefined;
}
