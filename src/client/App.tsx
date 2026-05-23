import React, { useEffect, useMemo, useState } from 'react';
import { BookMarked, BookOpen, CheckCircle2, LogOut, XCircle } from 'lucide-react';
import {
  QUESTION_COUNTS,
  SUBJECT_CATEGORIES,
  createSession,
  filterQuestionsByCategory,
  getCategoryLabel,
  gradeAnswer,
  updateProgressAfterAnswer,
  type ProgressMap,
  type SocialWorkQuestion,
  type SubjectCategory,
} from '../shared/quiz-engine';
import {
  clearStoredAuth,
  fetchMistakes,
  fetchProgress,
  fetchQuestions,
  loadStoredAuth,
  loginLearner,
  recordAnswer,
  saveStoredAuth,
  type MistakeBookItem,
  type StudyLearner,
} from './api';

type Mode = 'home' | 'quiz' | 'result' | 'mistakes';

interface AnswerRecord {
  question: SocialWorkQuestion;
  selectedAnswer: unknown;
  isCorrect: boolean;
}

export const App: React.FC = () => {
  const [questions, setQuestions] = useState<SocialWorkQuestion[]>([]);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [mistakes, setMistakes] = useState<MistakeBookItem[]>([]);
  const [learner, setLearner] = useState<StudyLearner | null>(null);
  const [token, setToken] = useState('');
  const [mode, setMode] = useState<Mode>('home');
  const [session, setSession] = useState<SocialWorkQuestion[]>([]);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selected, setSelected] = useState<unknown>(null);
  const [submitted, setSubmitted] = useState(false);
  const [lastResult, setLastResult] = useState<AnswerRecord | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<SubjectCategory>('comprehensive');
  const [activeCategory, setActiveCategory] = useState<SubjectCategory>('comprehensive');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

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
    const attempts = rows.reduce((sum, item) => sum + item.attempts, 0);
    const correct = rows.reduce((sum, item) => sum + item.correct, 0);
    return {
      attempts,
      accuracy: attempts === 0 ? 0 : Math.round((correct / attempts) * 100),
    };
  }, [progress]);

  async function handleAuth(displayName: string, studyCode: string) {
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

  function startQuiz(category = selectedCategory, nextSession?: SocialWorkQuestion[]) {
    const sessionRows = nextSession ?? createSession(questions, progress, Math.random, category);
    setSession(sessionRows);
    setAnswers([]);
    setCurrentIndex(0);
    setSelected(null);
    setSubmitted(false);
    setLastResult(null);
    setActiveCategory(category);
    setMode('quiz');
  }

  async function submitAnswer() {
    const question = session[currentIndex];
    if (!question || !hasSelection(question, selected)) return;

    const isCorrect = gradeAnswer(question, selected);
    const answeredAt = Date.now();
    const localProgress = {
      ...progress,
      [question.knowledgePointId]: updateProgressAfterAnswer(progress[question.knowledgePointId], isCorrect, answeredAt),
    };
    const result = { question, selectedAnswer: selected, isCorrect };

    setProgress(localProgress);
    setLastResult(result);
    setAnswers((items) => [...items, result]);
    setSubmitted(true);
    try {
      setProgress(await recordAnswer(token, {
        questionId: question.id,
        knowledgePointId: question.knowledgePointId,
        questionType: question.questionType,
        selectedAnswer: selected,
        correctAnswer: question.answer,
        isCorrect,
        answeredAt,
      }));
      setMistakes(await fetchMistakes(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存答题记录失败');
    }
  }

  function nextQuestion() {
    if (currentIndex >= session.length - 1) {
      setMode('result');
      return;
    }
    setCurrentIndex((value) => value + 1);
    setSelected(null);
    setSubmitted(false);
    setLastResult(null);
  }

  function toggleOption(question: SocialWorkQuestion, optionId: string) {
    if (submitted) return;
    if (question.questionType === 'multiple') {
      const selectedSet = new Set(Array.isArray(selected) ? selected.map(String) : []);
      if (selectedSet.has(optionId)) selectedSet.delete(optionId);
      else selectedSet.add(optionId);
      setSelected([...selectedSet]);
      return;
    }
    setSelected(optionId);
  }

  if (loading) return <Frame><div className="notice">题库加载中...</div></Frame>;

  return (
    <Frame>
      {error && <div className="error">{error}</div>}
      {!learner ? (
        <AuthPanel onSubmit={handleAuth} />
      ) : mode === 'quiz' ? (
        <QuizPanel
          question={session[currentIndex]}
          currentIndex={currentIndex}
          total={session.length}
          selected={selected}
          submitted={submitted}
          lastResult={lastResult}
          onSelect={toggleOption}
          onSubmit={submitAnswer}
          onNext={nextQuestion}
          onQuit={() => setMode('home')}
        />
      ) : mode === 'result' ? (
        <ResultPanel
          answers={answers}
          category={activeCategory}
          onRestart={() => startQuiz()}
          onRetryWrong={(wrongQuestions) => startQuiz(activeCategory, wrongQuestions)}
          onHome={() => setMode('home')}
        />
      ) : mode === 'mistakes' ? (
        <MistakesPanel
          mistakes={mistakes}
          onPractice={(wrongQuestions) => startQuiz(selectedCategory, wrongQuestions)}
          onHome={() => setMode('home')}
        />
      ) : (
        <HomePanel
          learner={learner}
          questions={questions}
          stats={stats}
          mistakeCount={mistakes.length}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          onStart={() => startQuiz()}
          onOpenMistakes={() => setMode('mistakes')}
          onLogout={() => {
            clearStoredAuth();
            setLearner(null);
            setToken('');
            setProgress({});
            setMistakes([]);
          }}
        />
      )}
    </Frame>
  );
};

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="page">{children}</div>
);

const AuthPanel: React.FC<{ onSubmit: (displayName: string, studyCode: string) => Promise<void> }> = ({ onSubmit }) => {
  const [displayName, setDisplayName] = useState('');
  const [studyCode, setStudyCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  async function submit() {
    setBusy(true);
    setAuthError('');
    try {
      await onSubmit(displayName, studyCode);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '登录失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="panel">
        <p className="eyebrow">社工中级</p>
        <h1>记忆刷题</h1>
        <p className="muted">仅限授权用户使用。登录后答题记录会保存到服务器，换设备也能继续。</p>
        {authError && <div className="error in-panel">{authError}</div>}
        <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="用户名" />
        <input value={studyCode} onChange={(event) => setStudyCode(event.target.value)} placeholder="密码" type="password" />
        <button disabled={busy || !displayName || studyCode.length < 4} onClick={submit}>登录</button>
      </section>
    </main>
  );
};

const HomePanel: React.FC<{
  learner: StudyLearner;
  questions: SocialWorkQuestion[];
  stats: { attempts: number; accuracy: number };
  mistakeCount: number;
  selectedCategory: SubjectCategory;
  onSelectCategory: (category: SubjectCategory) => void;
  onStart: () => void;
  onOpenMistakes: () => void;
  onLogout: () => void;
}> = ({ learner, questions, stats, mistakeCount, selectedCategory, onSelectCategory, onStart, onOpenMistakes, onLogout }) => {
  const scopedQuestions = filterQuestionsByCategory(questions, selectedCategory);
  const knowledgePointCount = new Set(scopedQuestions.map((question) => question.knowledgePointId)).size;
  const roundTitle = `${getCategoryLabel(selectedCategory)}练习 50 题`;
  const roundMeta = `${QUESTION_COUNTS.single} 单选 · ${QUESTION_COUNTS.multiple} 多选 · ${knowledgePointCount} 个知识点 · ${scopedQuestions.length} 道题`;

  return (
    <main className="container">
      <section className="topbar">
        <div>
          <p className="eyebrow">{learner.displayName}</p>
          <h1>社工记忆刷题</h1>
        </div>
        <button className="icon-button" onClick={onLogout} aria-label="退出登录"><LogOut size={18} /></button>
      </section>
      <section className="stats">
        <StatCard value={stats.attempts} label="已答" />
        <StatCard value={`${stats.accuracy}%`} label="正确率" />
        <StatCard value={mistakeCount} label="错题本" />
      </section>
      <section className="panel">
        <p className="eyebrow">选择大类</p>
        <div className="category-grid">
          {SUBJECT_CATEGORIES.map((category) => {
            const rows = filterQuestionsByCategory(questions, category.id);
            const selected = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                className={`category ${selected ? 'selected' : ''}`}
                onClick={() => onSelectCategory(category.id)}
              >
                <strong>{category.label}</strong>
                <span>{rows.length} 题</span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="panel feature">
        <BookMarked className="amber" size={24} />
        <div>
          <h2>自动错题本</h2>
          <p className="muted">{mistakeCount} 个知识点需要回炉，连续答对两次后自动移出</p>
        </div>
        <button className="secondary" disabled={mistakeCount === 0} onClick={onOpenMistakes}>查看错题本</button>
      </section>
      <section className="panel feature">
        <BookOpen className="green" size={24} />
        <div>
          <h2>{roundTitle}</h2>
          <p className="muted">{roundMeta}</p>
        </div>
        <button disabled={scopedQuestions.length === 0} onClick={onStart}>开始练习</button>
      </section>
    </main>
  );
};

const QuizPanel: React.FC<{
  question: SocialWorkQuestion;
  currentIndex: number;
  total: number;
  selected: unknown;
  submitted: boolean;
  lastResult: AnswerRecord | null;
  onSelect: (question: SocialWorkQuestion, optionId: string) => void;
  onSubmit: () => void;
  onNext: () => void;
  onQuit: () => void;
}> = ({ question, currentIndex, total, selected, submitted, lastResult, onSelect, onSubmit, onNext, onQuit }) => (
  <main className="container quiz">
    <header className="quiz-header">
      <button className="close" onClick={onQuit}>×</button>
      <div className="progress-wrap">
        <div className="progress-meta">
          <span>{typeLabel(question.questionType)} · {question.practiceFocus ?? question.questionStyle ?? '基础能力'}</span>
          <strong>{currentIndex + 1} / {total}</strong>
        </div>
        <div className="progress"><span style={{ width: `${((currentIndex + 1) / total) * 100}%` }} /></div>
      </div>
    </header>
    <section className="panel">
      <p className="eyebrow">{question.subject}</p>
      <h1 className="question">{question.question}</h1>
      <p className="muted">{question.title}</p>
    </section>
    <section className="options">
      {question.options.map((option) => {
        const selectedThis = isSelected(question, selected, option.id);
        const correctThis = submitted && isCorrectOption(question, option.id);
        const wrongThis = submitted && selectedThis && !correctThis;
        return (
          <button
            key={option.id}
            className={`option ${selectedThis ? 'picked' : ''} ${correctThis ? 'correct' : ''} ${wrongThis ? 'wrong' : ''}`}
            disabled={submitted}
            onClick={() => onSelect(question, option.id)}
          >
            <span>{option.id}</span>
            <strong>{option.text}</strong>
          </button>
        );
      })}
    </section>
    {submitted && lastResult && (
      <section className="panel feedback">
        <div className="feedback-title">
          {lastResult.isCorrect ? <CheckCircle2 className="green" /> : <XCircle className="red" />}
          <h2>{lastResult.isCorrect ? '答对了' : '答错了'}</h2>
        </div>
        <p><strong>正确答案：</strong>{formatAnswer(question)}</p>
        <p>{question.explanation}</p>
        <div className="micro">
          <p>训练定位：{formatTrainingFocus(question)}</p>
          <p>权威依据：{question.sourceAuthority ?? question.source}</p>
          {question.evidenceNote && <p>{question.evidenceNote}</p>}
        </div>
      </section>
    )}
    <footer className="action-bar">
      <button disabled={!submitted && !hasSelection(question, selected)} onClick={submitted ? onNext : onSubmit}>
        {submitted ? '下一题' : '提交答案'}
      </button>
    </footer>
  </main>
);

const ResultPanel: React.FC<{
  answers: AnswerRecord[];
  category: SubjectCategory;
  onRestart: () => void;
  onRetryWrong: (wrongQuestions: SocialWorkQuestion[]) => void;
  onHome: () => void;
}> = ({ answers, category, onRestart, onRetryWrong, onHome }) => {
  const correct = answers.filter((item) => item.isCorrect).length;
  const accuracy = answers.length === 0 ? 0 : Math.round((correct / answers.length) * 100);
  const wrongRecords = answers.filter((item) => !item.isCorrect);
  return (
    <main className="container">
      <section className="panel result">
        <p className="eyebrow">本轮完成</p>
        <h1>{accuracy}%</h1>
        <p className="muted">{getCategoryLabel(category)} · {correct} / {answers.length} 答对</p>
      </section>
      <section className="panel">
        <h2>错题知识点</h2>
        {wrongRecords.length === 0 ? <p className="muted">本轮没有错题。</p> : wrongRecords.slice(0, 12).map(({ question }) => (
          <article className="compact" key={question.id}>
            <strong>{question.title}</strong>
            <p className="micro">{question.subject} · {question.sourceAuthority ?? question.source}</p>
          </article>
        ))}
      </section>
      <div className="stack">
        <button onClick={onRestart}>再来一轮</button>
        <button className="secondary" disabled={wrongRecords.length === 0} onClick={() => onRetryWrong(wrongRecords.map((item) => item.question))}>重练错题</button>
        <button className="secondary" onClick={onHome}>返回首页</button>
      </div>
    </main>
  );
};

const MistakesPanel: React.FC<{
  mistakes: MistakeBookItem[];
  onPractice: (wrongQuestions: SocialWorkQuestion[]) => void;
  onHome: () => void;
}> = ({ mistakes, onPractice, onHome }) => (
  <main className="container">
    <section className="panel">
      <p className="eyebrow amber">自动错题本</p>
      <h1>待巩固知识点</h1>
      <p className="muted">答错后自动进入错题本，后续练习会提高抽中权重；同一知识点连续答对两次后自动移出。</p>
      <button disabled={mistakes.length === 0} onClick={() => onPractice(mistakes.map((item) => item.question))}>重练错题</button>
    </section>
    <section className="stack">
      {mistakes.length === 0 ? <div className="panel muted">暂无错题。</div> : mistakes.map((item) => (
        <article className="panel" key={item.knowledgePointId}>
          <p className="eyebrow amber">{item.question.examCategory ?? item.question.subject}</p>
          <h2>{item.question.title}</h2>
          <p>{item.question.explanation}</p>
          <p className="micro">{formatTrainingFocus(item.question)} · {item.variants} 种问法 · 错 {item.wrong} 次 · 连对 {item.streakCorrect} 次</p>
        </article>
      ))}
    </section>
    <button className="secondary full" onClick={onHome}>返回首页</button>
  </main>
);

const StatCard: React.FC<{ value: React.ReactNode; label: string }> = ({ value, label }) => (
  <article className="stat"><strong>{value}</strong><span>{label}</span></article>
);

function hasSelection(question: SocialWorkQuestion, selected: unknown): boolean {
  if (question.questionType === 'multiple') return Array.isArray(selected) && selected.length > 0;
  return selected !== null && selected !== undefined;
}

function isSelected(question: SocialWorkQuestion, selected: unknown, optionId: string): boolean {
  if (question.questionType === 'multiple') {
    return Array.isArray(selected) && selected.map(String).includes(optionId);
  }
  return String(selected) === optionId;
}

function isCorrectOption(question: SocialWorkQuestion, optionId: string): boolean {
  const answer = Array.isArray(question.answer) ? question.answer.map(String) : [String(question.answer)];
  const option = question.options.find((item) => item.id === optionId);
  return answer.includes(optionId) || (option ? answer.includes(option.text) : false);
}

function formatAnswer(question: SocialWorkQuestion): string {
  const answerValues = Array.isArray(question.answer) ? question.answer : [question.answer];
  return answerValues.map((answer) => {
    const option = question.options.find((item) => item.id === answer);
    return option ? option.text : answer;
  }).join('；');
}

function typeLabel(type: string): string {
  return { single: '单选', multiple: '多选' }[type] ?? type;
}

function formatTrainingFocus(question: SocialWorkQuestion): string {
  return [question.examCategory, question.practiceFocus].filter(Boolean).join(' · ') || typeLabel(question.questionType);
}
