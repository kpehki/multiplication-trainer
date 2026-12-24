import { useEffect, useMemo, useState } from 'react';
import Heatmap from './Heatmap';
import AudioSupport from './AudioSupport';
import './enhancements.css';
import { allFacts, dailyTrackFacts, emptyProgress, excludeFacts, factProgress, factsForRow, factsForRows, hintSteps, problemFacts, rowStats, rows, shuffleFacts, trackFacts, updateFact, type Fact, type Progress } from './model';

type Screen = 'home' | 'practice' | 'results' | 'stats' | 'study' | 'reference' | 'heatmap';
type SessionResult = { fact: Fact; duration: number; correct: boolean; usedHint: boolean };
const STORAGE_KEY = 'multiplication-trainer-progress';
const AUTO_ADVANCE_KEY = 'multiplication-trainer-auto-advance';
const loadProgress = (): Progress => { try { return { ...emptyProgress(), ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') }; } catch { return emptyProgress(); } };

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [selectedRows, setSelectedRows] = useState<number[]>([2]);
  const [session, setSession] = useState<Fact[]>([]);
  const [sessionLabel, setSessionLabel] = useState('');
  const [newCount, setNewCount] = useState(0);
  const [position, setPosition] = useState(0);
  const [answer, setAnswer] = useState('');
  const [hintLevel, setHintLevel] = useState(0);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [results, setResults] = useState<SessionResult[]>([]);
  const [sessionLength, setSessionLength] = useState<number | 'all'>(20);
  const [history, setHistory] = useState<Array<{ fact: Fact; correct: boolean }>>([]);
  const [excludeOne, setExcludeOne] = useState(false);
  const [excludeTen, setExcludeTen] = useState(false);
  const [keyboardOnly, setKeyboardOnly] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(() => { try { return localStorage.getItem(AUTO_ADVANCE_KEY) === 'true'; } catch { return false; } });
  const [speaking, setSpeaking] = useState(false);
  const fact = session[position];
  const stats = useMemo(() => rows.map(row => ({ row, ...rowStats(row, progress) })), [progress]);
  const totalMastered = allFacts.filter(item => factProgress(progress, item).status === 'mastered').length;

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)), [progress]);
  useEffect(() => {
    try { localStorage.setItem(AUTO_ADVANCE_KEY, String(autoAdvance)); } catch { /* Continue without saving when storage is unavailable. */ }
  }, [autoAdvance]);
  useEffect(() => { if (screen === 'practice') setStartedAt(Date.now()); }, [screen, position]);
  useEffect(() => {
    if (screen !== 'practice' || !feedback || speaking || (!autoAdvance && feedback !== 'correct')) return;
    // Speech already provides confirmation; do not add another pause after it.
    const timer = window.setTimeout(() => next(), feedback === 'correct' ? 0 : 1000);
    return () => window.clearTimeout(timer);
  }, [autoAdvance, feedback, screen, speaking]);
  useEffect(() => {
    if (!autoAdvance || screen !== 'practice' || feedback || !answer || !fact || answer.length < String(fact.answer).length) return;
    const timer = window.setTimeout(submit, 350);
    return () => window.clearTimeout(timer);
  }, [answer, autoAdvance, feedback, fact, screen]);

  function begin(facts: Fact[], label: string, count = 0) {
    setSession(facts); setSessionLabel(label); setNewCount(count); setPosition(0); setAnswer(''); setFeedback(null); setHintLevel(0); setShowAnswer(false); setResults([]); setHistory([]); setScreen('practice');
  }
  function startDaily() {
    const daily = dailyTrackFacts(progress, Date.now(), selectedRows); const count = Math.min(10, daily.length);
    const newFacts = shuffleFacts(daily.slice(0, count)); const reviewFacts = shuffleFacts(daily.slice(count));
    const facts = sessionLength === 'all' ? shuffleFacts(excludeFacts(factsForRows(selectedRows), excludeOne, excludeTen)) : excludeFacts([...newFacts, ...reviewFacts], excludeOne, excludeTen).slice(0, sessionLength);
    begin(facts, `Сегодня: ×${selectedRows.join(', ×')}`, Math.min(count, facts.length));
  }
  function startRows() { const facts = sessionLength === 'all' ? excludeFacts(factsForRows(selectedRows), excludeOne, excludeTen) : excludeFacts(trackFacts(selectedRows, progress, Date.now(), sessionLength), excludeOne, excludeTen); begin(shuffleFacts(facts), selectedRows.length > 1 ? `Ряды: ×${selectedRows.join(', ×')}` : `Ряд на ${selectedRows[0]}`); }
  function startProblems() { const facts = problemFacts(selectedRows, progress); begin(shuffleFacts(excludeFacts(facts, excludeOne, excludeTen)).slice(0, sessionLength === 'all' ? undefined : sessionLength), 'Проблемные примеры'); }
  function startStudy() { setScreen('study'); }
  function submit() {
    if (!fact || feedback || !answer) return;
    const duration = Math.max(0, Date.now() - startedAt); const correct = Number(answer) === fact.answer; const usedHint = hintLevel > 0;
    setProgress(value => updateFact(value, fact, correct, usedHint, Date.now(), duration)); setResults(value => [...value, { fact, duration, correct, usedHint }]); setHistory(value => [...value, { fact, correct }]); setFeedback(correct ? 'correct' : 'wrong'); setShowAnswer(!correct);
    if (!correct) setSession(value => { const insertAt = Math.min(position + 3, value.length); return [...value.slice(0, insertAt), fact, ...value.slice(insertAt)]; });
  }
  function next() { if (position >= session.length - 1) setScreen('results'); else { setPosition(value => value + 1); setAnswer(''); setFeedback(null); setHintLevel(0); setShowAnswer(false); } }
  function toggleRow(row: number) { setSelectedRows(value => value.includes(row) ? value.filter(item => item !== row) : [...value, row].sort((a, b) => a - b)); }
  function chooseNumber(value: string) { if (!feedback && answer.length < 3) setAnswer(current => current + value); }
  function averageTime() { return results.length ? Math.round(results.reduce((sum, item) => sum + item.duration, 0) / results.length / 100) / 10 : 0; }

  return <div className="app"><header className="topbar"><button className="logo" onClick={() => setScreen('home')} aria-label="На главную"><span>×</span> умножение</button><nav><button className={screen === 'home' ? 'nav-active' : ''} onClick={() => setScreen('home')}>Сегодня</button><button className={screen === 'stats' ? 'nav-active' : ''} onClick={() => setScreen('stats')}>Статистика</button><button className={screen === 'reference' ? 'nav-active' : ''} onClick={() => setScreen('reference')}>Справочник</button></nav></header><main>
    <AudioSupport visible={screen === 'home' || screen === 'practice'} active={screen === 'practice'} factId={fact?.id} position={position} feedback={feedback} onQuestionRead={setStartedAt} onSpeakingChange={setSpeaking} />
    {screen === 'home' && <Home stats={stats} totalMastered={totalMastered} selectedRows={selectedRows} sessionLength={sessionLength} excludeOne={excludeOne} excludeTen={excludeTen} keyboardOnly={keyboardOnly} autoAdvance={autoAdvance} onToggle={toggleRow} onAll={() => setSelectedRows([...rows])} onLength={setSessionLength} onExcludeOne={setExcludeOne} onExcludeTen={setExcludeTen} onKeyboardOnly={setKeyboardOnly} onAutoAdvance={setAutoAdvance} onDaily={startDaily} onRows={startRows} onProblems={startProblems} onStudy={startStudy} />}
    {screen === 'study' && <Study selectedRows={selectedRows} onBack={() => setScreen('home')} onStart={row => begin(factsForRow(row), `Изучаем ряд на ${row}`)} />}
    {screen === 'practice' && fact && <Practice fact={fact} label={sessionLabel} newCount={newCount} position={position} total={session.length} answer={answer} feedback={feedback} hintLevel={hintLevel} showAnswer={showAnswer} history={history} keyboardOnly={keyboardOnly} autoAdvance={autoAdvance} onAnswer={setAnswer} onHint={() => setHintLevel(value => Math.min(value + 1, hintSteps(fact).length))} onSubmit={submit} onNext={next} onType={chooseNumber} onBackspace={() => setAnswer(value => value.slice(0, -1))} onExit={() => setScreen('home')} />}
    {screen === 'results' && <Results results={results} average={averageTime()} onHome={() => setScreen('home')} onRetry={() => begin(session, sessionLabel, newCount)} />}
    {screen === 'stats' && <Stats stats={stats} progress={progress} totalMastered={totalMastered} onProblems={startProblems} onHeatmap={() => setScreen('heatmap')} />}
    {screen === 'reference' && <Reference onBack={() => setScreen('home')} />}
    {screen === 'heatmap' && <Heatmap selectedRows={selectedRows} progress={progress} onBack={() => setScreen('stats')} onProblems={startProblems} />}
  </main><footer>Короткая практика каждый день. Без спешки.</footer></div>;
}

function Home({ stats, totalMastered, selectedRows, sessionLength, excludeOne, excludeTen, keyboardOnly, autoAdvance, onToggle, onAll, onLength, onExcludeOne, onExcludeTen, onKeyboardOnly, onAutoAdvance, onDaily, onRows, onProblems, onStudy }: { stats: Array<ReturnType<typeof rowStats> & { row: number }>; totalMastered: number; selectedRows: number[]; sessionLength: number | 'all'; excludeOne: boolean; excludeTen: boolean; keyboardOnly: boolean; autoAdvance: boolean; onToggle: (row: number) => void; onAll: () => void; onLength: (value: number | 'all') => void; onExcludeOne: (value: boolean) => void; onExcludeTen: (value: boolean) => void; onKeyboardOnly: (value: boolean) => void; onAutoAdvance: (value: boolean) => void; onDaily: () => void; onRows: () => void; onProblems: () => void; onStudy: () => void }) {
  const due = stats.filter(item => selectedRows.includes(item.row)).reduce((sum, item) => sum + item.due, 0);
  return <section className="home"><div className="hero"><p className="kicker">ТАБЛИЦА УМНОЖЕНИЯ</p><h1>Учим по одному ряду.<br /><em>Запоминаем надолго.</em></h1><p className="lead">Выбери один или несколько рядов. Каждый день будут новые примеры и проверка того, что осталось в памяти.</p><div className="overall"><strong>{totalMastered}</strong><span>из 80 примеров освоено</span><div className="overall-bar"><i style={{ width: `${totalMastered / 80 * 100}%` }} /></div></div></div><div className="selection"><div className="selection-title"><div><h2>Какие ряды изучаем?</h2><p>Можно выбрать несколько.</p></div><button className="select-all" onClick={onAll}>Все цифры</button></div><div className="row-select">{rows.map(row => <button key={row} className={selectedRows.includes(row) ? 'selected' : ''} onClick={() => onToggle(row)} aria-pressed={selectedRows.includes(row)}>×{row}<small>{stats[row - 2].mastered}/10</small></button>)}</div><div className="selection-actions"><button className="study-link" onClick={onStudy}>Изучить выбранные ряды</button><button className="secondary-action" onClick={onRows} disabled={!selectedRows.length}>Тренировать выборочно</button><button className="secondary-action" onClick={onProblems} disabled={!selectedRows.length}>Проблемные</button></div><div className="simple-facts"><span>Исключить простые:</span><button className={excludeOne ? 'active' : ''} onClick={() => onExcludeOne(!excludeOne)}>×1</button><button className={excludeTen ? 'active' : ''} onClick={() => onExcludeTen(!excludeTen)}>×10</button></div></div><button className="daily-card" onClick={onDaily} disabled={!selectedRows.length}><span className="daily-icon">●</span><span><b>Сегодняшний трек</b><small>10 новых + повторение {due ? `(${due} уже пора)` : ''}</small></span><strong>Начать →</strong></button><div className="length-control"><span>Длина занятия</span>{[10, 20, 30].map(value => <button key={value} className={sessionLength === value ? 'active' : ''} onClick={() => onLength(value)}>{value}</button>)}<button className={sessionLength === 'all' ? 'active' : ''} onClick={() => onLength('all')}>все</button></div><div className="mode-settings"><span>Режим ответа</span><label><input type="checkbox" checked={keyboardOnly} onChange={event => onKeyboardOnly(event.target.checked)} /> Только физическая клавиатура</label><label><input type="checkbox" checked={autoAdvance} onChange={event => onAutoAdvance(event.target.checked)} /> Сразу проверять и переходить дальше</label></div></section>;
}

function Study({ selectedRows, onBack, onStart }: { selectedRows: number[]; onBack: () => void; onStart: (row: number) => void }) { return <section className="study"><button className="back" onClick={onBack}>← Назад</button><p className="kicker">ИЗУЧЕНИЕ</p><h1>Сначала поймём,<br /><em>потом вспомним.</em></h1><p className="lead">Выбери ряд и посмотри его закономерность. После этого можно перейти к самостоятельным заданиям.</p><div className="study-grid">{selectedRows.map(row => <article key={row}><span className="row-number">×{row}</span><h2>Умножение на {row}</h2><p>{row === 2 ? 'Удваиваем число.' : row === 5 ? 'Половина от умножения на 10.' : row === 9 ? 'Умножить на 10 и вычесть одно число.' : `${row} групп одинакового размера.`}</p><div className="study-example">{row} × 4 = <b>{row * 4}</b><small>{Array.from({ length: row }, () => '● ● ● ●').join('  ')}</small></div><button className="secondary-action" onClick={() => onStart(row)}>Потренировать ×{row} →</button></article>)}</div></section>; }

function Practice({ fact, label, newCount, position, total, answer, feedback, hintLevel, showAnswer, history, keyboardOnly, autoAdvance, onAnswer, onHint, onSubmit, onNext, onType, onBackspace, onExit }: { fact: Fact; label: string; newCount: number; position: number; total: number; answer: string; feedback: 'correct' | 'wrong' | null; hintLevel: number; showAnswer: boolean; history: Array<{ fact: Fact; correct: boolean }>; keyboardOnly: boolean; autoAdvance: boolean; onAnswer: (value: string) => void; onHint: () => void; onSubmit: () => void; onNext: () => void; onType: (value: string) => void; onBackspace: () => void; onExit: () => void }) {
  const hints = hintSteps(fact); const hasPriorWrong = history.some(item => item.fact.id === fact.id && !item.correct); const currentHistory = history.filter(item => !(hasPriorWrong && item.fact.id === fact.id && !item.correct));
  return <section className="practice"><div className="practice-head"><button className="back" onClick={onExit}>← Выйти</button><span>{label}</span><span className="counter">{position + 1} / {total}</span></div><div className="progress-line"><i style={{ width: `${position / total * 100}%` }} /></div><div className="practice-layout"><aside className="question-history" aria-label="История ответов"><h2>История</h2>{currentHistory.slice(-12).map((item, index) => <div className={item.correct ? 'history-item correct' : 'history-item wrong'} key={`${item.fact.id}-${index}`}>{item.fact.row} × {item.fact.multiplier}</div>)}</aside><div className="question-area"><div className="track-label">{newCount && position < newCount ? 'Новые примеры' : newCount ? 'Повторение и закрепление' : ''}</div><div className="question"><p className="kicker">ПРИМЕР {position + 1}</p><h1>{fact.row} × {fact.multiplier} <span>=</span> <strong>{feedback && showAnswer ? fact.answer : answer || '?'}</strong></h1>{feedback && <div className={`feedback ${feedback}`}>{feedback === 'correct' ? 'Верно' : `Не получилось. Ответ: ${fact.answer}`}</div>}<div className="hint-area">{hintLevel > 0 && <div className="hint-box"><span>Подсказка {hintLevel} из {hints.length}</span><p>{hints.slice(0, hintLevel).map((hint, index) => <span key={index}>{hint}</span>)}</p></div>}{!feedback && <div className="practice-actions"><button className="hint-button" onClick={onHint}>{hintLevel ? 'Следующая подсказка' : 'Показать подсказку'}</button><button className="hint-button" onClick={onHint}>Не знаю, покажи способ</button></div>}</div>{feedback ? <button autoFocus className="next-button" onClick={onNext}>{position === total - 1 ? 'Завершить' : 'Следующий пример'} <span>→</span></button> : <div className="keypad"><input autoFocus inputMode="numeric" pattern="[0-9]*" className="answer-input" value={answer} onChange={event => onAnswer(event.target.value.replace(/\D/g, '').slice(0, 3))} onKeyDown={event => event.key === 'Enter' && onSubmit()} placeholder="ответ" aria-label="Ответ" />{!keyboardOnly && <div className="keys">{['1','2','3','4','5','6','7','8','9','⌫','0'].map(key => <button key={key} onClick={() => key === '⌫' ? onBackspace() : onType(key)}>{key}</button>)}</div>}{!autoAdvance && <button className="check-button" onClick={onSubmit} disabled={!answer}>Проверить</button>}</div>}</div></div></div></section>;
}

function Results({ results, average, onHome, onRetry }: { results: SessionResult[]; average: number; onHome: () => void; onRetry: () => void }) { const slow = [...results].sort((a, b) => b.duration - a.duration).slice(0, 3); return <section className="results"><p className="kicker">ЗАНЯТИЕ ЗАВЕРШЕНО</p><h1>Хорошая работа.<br /><em>Посмотрим, что закрепилось.</em></h1><div className="result-summary"><div><strong>{results.length}</strong><span>примеров</span></div><div><strong>{average} c</strong><span>среднее время ответа</span></div><div><strong>{results.filter(item => item.correct).length}</strong><span>правильных ответов</span></div></div><h2>Примеры, над которыми думали дольше всего</h2><div className="slow-list">{slow.map(item => <div key={`${item.fact.id}-${item.duration}`}><b>{item.fact.row} × {item.fact.multiplier} = {item.fact.answer}</b><span>{Math.round(item.duration / 100) / 10} с {item.correct ? '' : '· нужна практика'}</span></div>)}</div><div className="result-actions"><button className="check-button" onClick={onHome}>Вернуться к рядам</button><button className="secondary-action" onClick={onRetry}>Повторить занятие</button></div></section>; }

function Stats({ stats, totalMastered, progress, onProblems, onHeatmap }: { stats: Array<ReturnType<typeof rowStats> & { row: number }>; totalMastered: number; progress: Progress; onProblems: () => void; onHeatmap: () => void }) { const attempts = Object.values(progress).reduce((sum, item) => sum + item.correct + item.wrong, 0); const hints = Object.values(progress).reduce((sum, item) => sum + item.hints, 0); const errors = allFacts.filter(fact => factProgress(progress, fact).wrong > 0).sort((a, b) => factProgress(progress, b).wrong - factProgress(progress, a).wrong); return <section className="stats"><p className="kicker">СТАТИСТИКА</p><h1>Спокойно смотрим<br /><em>на прогресс.</em></h1><div className="stat-summary"><div><strong>{totalMastered}</strong><span>освоено из 80</span></div><div><strong>{attempts}</strong><span>ответов всего</span></div><div><strong>{hints}</strong><span>подсказок использовано</span></div></div><div className="stats-actions"><button className="secondary-action" onClick={onHeatmap}>Тепловая карта</button><button className="secondary-action" onClick={onProblems}>Проблемные примеры</button></div><h2>По рядам</h2><div className="stats-list">{stats.map(item => <div className="stats-row" key={item.row}><b>×{item.row}</b><div className="stats-track"><i style={{ width: `${item.mastered * 10}%` }} /></div><span>{item.mastered} / 10</span><small>{item.due ? `${item.due} к повторению` : 'всё повторено'}</small></div>)}</div><h2 className="stats-subtitle">Ошибки и повторение</h2><div className="error-list">{errors.length ? errors.slice(0, 8).map(fact => <div key={fact.id}><b>{fact.row} × {fact.multiplier} = {fact.answer}</b><span>ошибок: {factProgress(progress, fact).wrong}</span></div>) : <p>Ошибок пока нет.</p>}</div></section>; }


function Reference({ onBack }: { onBack: () => void }) { return <section className="reference"><button className="back" onClick={onBack}>← Назад</button><p className="kicker">СПРАВОЧНИК</p><h1>Таблица Пифагора</h1><p className="lead">Используй её, чтобы проверить закономерность. Потом закрой справочник и попробуй вспомнить сам.</p><div className="pit"><div />{Array.from({ length: 10 }, (_, i) => <b key={i}>{i + 1}</b>)}{Array.from({ length: 10 }, (_, row) => <div className="pit-row" key={row}><b>{row + 1}</b>{Array.from({ length: 10 }, (_, col) => <span key={col}>{(row + 1) * (col + 1)}</span>)}</div>)}</div></section>; }
