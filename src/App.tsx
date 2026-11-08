import { useEffect, useMemo, useState } from 'react';
import { allFacts, dailyTrackFacts, emptyProgress, factsForRow, factProgress, hintSteps, rowStats, rows, sessionFacts, updateFact, type Fact, type Progress } from './model';

type Screen = 'home' | 'practice' | 'stats';
const STORAGE_KEY = 'multiplication-trainer-progress';
const loadProgress = (): Progress => {
  try { return { ...emptyProgress(), ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') }; } catch { return emptyProgress(); }
};

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [activeRow, setActiveRow] = useState(2);
  const [practiceLabel, setPracticeLabel] = useState('Ряд на 2');
  const [newCount, setNewCount] = useState(0);
  const [session, setSession] = useState<Fact[]>([]);
  const [position, setPosition] = useState(0);
  const [answer, setAnswer] = useState('');
  const [hintLevel, setHintLevel] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)), [progress]);
  const fact = session[position];
  const stats = useMemo(() => rows.map(row => ({ row, ...rowStats(row, progress) })), [progress]);
  const totalMastered = allFacts.filter(item => factProgress(progress, item).status === 'mastered').length;

  function start(row: number) {
    setActiveRow(row); setPracticeLabel(`Ряд на ${row}`); setNewCount(0); setSession(sessionFacts(row, progress)); setPosition(0); setAnswer(''); setFeedback(null); setHintLevel(0); setShowAnswer(false); setScreen('practice');
  }
  function startTrack() {
    const facts = dailyTrackFacts(progress);
    setPracticeLabel('Сегодняшний трек'); setNewCount(Math.min(10, facts.length)); setSession(facts); setPosition(0); setAnswer(''); setFeedback(null); setHintLevel(0); setShowAnswer(false); setScreen('practice');
  }
  function submit() {
    if (!fact || feedback) return;
    const correct = Number(answer) === fact.answer;
    setProgress(value => updateFact(value, fact, correct, hintLevel > 0));
    setFeedback(correct ? 'correct' : 'wrong');
    if (!correct) setShowAnswer(true);
  }
  function next() {
    if (position >= session.length - 1) { setScreen('home'); return; }
    setPosition(value => value + 1); setAnswer(''); setFeedback(null); setHintLevel(0); setShowAnswer(false);
  }
  function typeNumber(value: string) { if (!feedback && answer.length < 3) setAnswer(current => current + value); }
  function backspace() { if (!feedback) setAnswer(current => current.slice(0, -1)); }

  return <div className="app">
    <header className="topbar"><button className="logo" onClick={() => setScreen('home')} aria-label="На главную"><span>×</span> умножение</button><nav><button className={screen === 'home' ? 'nav-active' : ''} onClick={() => setScreen('home')}>Ряды</button><button className={screen === 'stats' ? 'nav-active' : ''} onClick={() => setScreen('stats')}>Статистика</button></nav></header>
    <main>
      {screen === 'home' && <Home stats={stats} totalMastered={totalMastered} onStart={start} onTrack={startTrack} />}
      {screen === 'stats' && <Stats stats={stats} totalMastered={totalMastered} progress={progress} />}
      {screen === 'practice' && fact && <Practice fact={fact} practiceLabel={practiceLabel} newCount={newCount} position={position} total={session.length} answer={answer} feedback={feedback} hintLevel={hintLevel} showAnswer={showAnswer} onHint={() => setHintLevel(value => Math.min(value + 1, hintSteps(fact).length))} onSubmit={submit} onNext={next} onType={typeNumber} onBackspace={backspace} onExit={() => setScreen('home')} />}
    </main>
    <footer>Короткая практика каждый день. Без спешки.</footer>
  </div>;
}

function Home({ stats, totalMastered, onStart, onTrack }: { stats: Array<ReturnType<typeof rowStats> & { row: number }>; totalMastered: number; onStart: (row: number) => void; onTrack: () => void }) {
  const due = stats.reduce((sum, item) => sum + item.due, 0);
  return <section className="home"><div className="hero"><p className="kicker">ТАБЛИЦА УМНОЖЕНИЯ</p><h1>Учим по одному ряду.<br /><em>Запоминаем надолго.</em></h1><p className="lead">Короткие задания, понятные подсказки и повторение именно тех примеров, которые пока не закрепились.</p><div className="overall"><strong>{totalMastered}</strong><span>из 80 примеров освоено</span><div className="overall-bar"><i style={{ width: `${totalMastered / 80 * 100}%` }} /></div></div></div><button className="daily-card" onClick={onTrack}><span className="daily-icon">●</span><span><b>Сегодняшний трек</b><small>10 новых примеров + {Math.max(10, Math.min(20, due))} на повторение</small></span><strong>Начать →</strong></button><div className="row-heading"><div><h2>Или выбери ряд</h2><p>Точечно потренируй одну таблицу.</p></div></div><div className="rows">{stats.map(item => <button className="row-card" key={item.row} onClick={() => onStart(item.row)}><span className="row-number">×{item.row}</span><span className="row-info"><b>{item.mastered === 10 ? 'Ряд освоен' : item.mastered ? `${item.mastered} из 10 освоено` : 'Новый ряд'}</b><small>{item.due ? `${item.due} нужно повторить` : 'Можно потренироваться'}</small></span><span className="row-arrow">→</span><span className="row-progress"><i style={{ width: `${item.mastered * 10}%` }} /></span></button>)}</div></section>;
}

function Practice({ fact, practiceLabel, newCount, position, total, answer, feedback, hintLevel, showAnswer, onHint, onSubmit, onNext, onType, onBackspace, onExit }: { fact: Fact; practiceLabel: string; newCount: number; position: number; total: number; answer: string; feedback: 'correct' | 'wrong' | null; hintLevel: number; showAnswer: boolean; onHint: () => void; onSubmit: () => void; onNext: () => void; onType: (value: string) => void; onBackspace: () => void; onExit: () => void }) {
  const hints = hintSteps(fact); const done = feedback === 'correct';
  return <section className="practice"><div className="practice-head"><button className="back" onClick={onExit}>← Все ряды</button><span>{practiceLabel}</span><span className="counter">{position + 1} / {total}</span></div><div className="progress-line"><i style={{ width: `${(position / total) * 100}%` }} /></div><div className="track-label">{newCount > 0 && position < newCount ? 'Новые примеры' : newCount > 0 ? 'Повторение и закрепление' : ''}</div><div className="question"><p className="kicker">ПРИМЕР {position + 1}</p><h1>{fact.row} × {fact.multiplier} <span>=</span> <strong>{feedback && showAnswer ? fact.answer : answer || '?'}</strong></h1>{feedback && <div className={`feedback ${feedback}`}>{done ? 'Верно' : `Пока не получилось. Правильный ответ: ${fact.answer}`}</div>}<div className="hint-area">{hintLevel > 0 && <div className="hint-box"><span>Подсказка {hintLevel} из {hints.length}</span><p>{hints.slice(0, hintLevel).map((hint, index) => <span key={index}>{hint}</span>)}</p></div>}{!feedback && hintLevel < hints.length && <button className="hint-button" onClick={onHint}>Показать подсказку</button>}</div>{feedback ? <button className="next-button" onClick={onNext}>{position === total - 1 ? 'Завершить' : 'Следующий пример'} <span>→</span></button> : <><div className="keypad"><div className="answer-input" aria-live="polite">{answer || <span>ответ</span>}</div><div className="keys">{['1','2','3','4','5','6','7','8','9','⌫','0'].map(key => <button key={key} onClick={() => key === '⌫' ? onBackspace() : onType(key)}>{key}</button>)}</div><button className="check-button" onClick={onSubmit} disabled={!answer}>Проверить</button></div></>}</div></section>;
}

function Stats({ stats, totalMastered, progress }: { stats: { row: number; mastered: number; due: number; correct: number; wrong: number }[]; totalMastered: number; progress: Progress }) {
  const attempts = Object.values(progress).reduce((sum, item) => sum + item.correct + item.wrong, 0); const hints = Object.values(progress).reduce((sum, item) => sum + item.hints, 0);
  return <section className="stats"><p className="kicker">СТАТИСТИКА</p><h1>Спокойно смотрим<br /><em>на прогресс.</em></h1><div className="stat-summary"><div><strong>{totalMastered}</strong><span>освоено из 80</span></div><div><strong>{attempts}</strong><span>ответов всего</span></div><div><strong>{hints}</strong><span>подсказок использовано</span></div></div><h2>По рядам</h2><div className="stats-list">{stats.map(item => <div className="stats-row" key={item.row}><b>×{item.row}</b><div className="stats-track"><i style={{ width: `${item.mastered * 10}%` }} /></div><span>{item.mastered} / 10</span><small>{item.due ? `${item.due} к повторению` : 'всё повторено'}</small></div>)}</div></section>;
}
