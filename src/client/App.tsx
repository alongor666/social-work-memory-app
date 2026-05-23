import React, { useEffect, useMemo, useState } from 'react';
import { SUBJECT_CATEGORIES, createSession, type ProgressMap, type PublicSocialWorkQuestion, type SubjectCategory } from '../shared/quiz-engine';
import { clearStoredAuth, fetchMistakes, fetchProgress, fetchQuestions, loadStoredAuth, loginLearner, logoutLearner, recordAnswer, saveStoredAuth, type MistakeBookItem, type StudyLearner } from './api';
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
  const [progress,  setProgress]  = useState<ProgressMap>({});
  const [mistakes,  setMistakes]  = useState<MistakeBookItem[]>([]);
  const [learner,   setLearner]   = useState<StudyLearner | null>(null);
  const [token,     setToken]     = useState('');
  const [mode,      setMode]      = useState<Mode>('home');
  const [session,   setSession]   = useState<PublicSocialWorkQuestion[]>([]);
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
          const [questionRows, progressRows, mistakeRows] = await Promise.all([
            fetchQuestions(stored.token),
            fetchProgress(stored.token),
            fetchMistakes(stored.token),
          ]);
          if (!active) return;
          setQuestions(questionRows);
          setLearner(stored.learner);
          setToken(stored.token);
          setProgress(progressRows);
          setMistakes(mistakeRows);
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

  async function handleLogin(displayName: string, studyCode: string) {
    setError('');
    const payload = await loginLearner(displayName, studyCode);
    const [questionRows, mistakeRows] = await Promise.all([
      fetchQuestions(payload.token),
      fetchMistakes(payload.token),
    ]);
    setQuestions(questionRows);
    setLearner(payload.learner);
    setToken(payload.token);
    setProgress(payload.progress);
    setMistakes(mistakeRows);
    saveStoredAuth(payload.token, payload.learner);
  }

  function startQuiz(category = selectedCategory, next?: PublicSocialWorkQuestion[]) {
    const sess = next ?? createSession(questions, progress, Math.random, category);
    setSession(sess);
    setAnswers([]);
    setCurrentIndex(0);
    setSelected(null);
    setSubmitted(false);
    setLastResult(null);
    setActiveCategory(category);
    setQuizStartedAt(Date.now());
    setQuizElapsed(0);
    setMode('quiz');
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
      setMistakes(await fetchMistakes(token));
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
    setMode('home');
    if (!currentToken) return;
    try {
      await logoutLearner(currentToken);
    } catch {
      // 本地退出优先，服务端 401/网络失败不阻塞用户离开当前会话。
    }
  }

  function nextQuestion() {
    if (currentIndex >= session.length - 1) {
      setQuizElapsed(Date.now() - quizStartedAt);
      setMode('result');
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
        onRestart={() => startQuiz()}
        onRetryWrong={(wrongQs) => startQuiz(activeCategory, wrongQs)}
        onHome={() => setMode('home')}
      />
    );
  }

  if (mode === 'mistakes') {
    return (
      <MistakesScreen
        mistakes={mistakes}
        onPractice={(wrongQs) => startQuiz(selectedCategory, wrongQs)}
        onHome={() => setMode('home')}
      />
    );
  }

  return (
    <HomeScreen
      learner={learner} stats={stats} kpItems={kpItems}
      subjects={SUBJECT_CATEGORIES} questions={questions} mistakes={mistakes}
      selectedCategory={selectedCategory} onSelectCategory={setSelectedCategory}
      onStart={() => startQuiz()} onOpenMistakes={() => setMode('mistakes')}
      onLogout={handleLogout}
      onToggleTheme={() => setTheme((t) => t === 'light' ? 'dark' : 'light')}
      theme={theme}
    />
  );
};
