import { useState } from 'react';
import { allFacts, factProgress, factTrend, rows, type Progress } from './model';

const labels = { better: 'Лучше', worse: 'Хуже', stable: 'Без изменений', mixed: 'Разнонаправленно' };
const symbols = { better: '+', worse: '-', stable: '=', mixed: '+/-' };

export default function Heatmap({ selectedRows, progress, onBack, onProblems }: { selectedRows: number[]; progress: Progress; onBack: () => void; onProblems: () => void }) {
  const [selected, setSelected] = useState(allFacts[0].id);
  const fact = allFacts.find(item => item.id === selected)!;
  const value = factProgress(progress, fact);
  const trend = factTrend(value);
  const times = value.responseTimes ?? [];
  const average = times.length ? (times.reduce((sum, time) => sum + time, 0) / times.length / 1000).toFixed(1) : null;
  const counts = allFacts.reduce((result, item) => {
    const direction = factTrend(factProgress(progress, item))?.direction;
    if (direction) result[direction]++;
    return result;
  }, { better: 0, worse: 0, stable: 0, mixed: 0 });
  return <section className="heatmap">
    <button className="back" onClick={onBack}>← Статистика</button>
    <p className="kicker">ТЕПЛОВАЯ КАРТА</p><h1>Что стало<br /><em>получаться лучше?</em></h1>
    <p className="lead">Цвет показывает текущие трудности. Знак показывает динамику последних попыток. Нажми на пример, чтобы увидеть подробности.</p>
    <p className="trend-summary">Лучше: {counts.better} · Хуже: {counts.worse} · Без изменений: {counts.stable} · Смешанная динамика: {counts.mixed}</p>
    <div className="heat-grid"><div />{Array.from({ length: 10 }, (_, i) => <b key={i}>×{i + 1}</b>)}
      {rows.map(row => <div className="heat-row" key={row}><b>×{row}</b>{allFacts.filter(item => item.row === row).map(item => {
        const state = factProgress(progress, item); const change = factTrend(state);
        const recent = state.attempts?.slice(-5) ?? [];
        const timed = recent.filter(attempt => attempt.duration > 0);
        const ms = timed.length ? timed.reduce((sum, attempt) => sum + attempt.duration, 0) / timed.length : 0;
        const errors = recent.length ? recent.filter(attempt => !attempt.correct).length / recent.length : state.wrong / Math.max(state.correct + state.wrong, 1);
        const intensity = Math.min(4, Math.ceil(errors * 3 + Math.min(ms / 10000, 1)));
        return <button key={item.id} className={`heat-cell heat-${intensity}`} aria-pressed={selected === item.id} onClick={() => setSelected(item.id)} aria-label={`${item.row} на ${item.multiplier}. ${change ? labels[change.direction] : 'Недостаточно данных'}`}>
          {state.status === 'new' ? '·' : item.answer}<small className={`trend-${change?.direction ?? 'unknown'}`}>{change ? symbols[change.direction] : '?'}</small>
        </button>;
      })}</div>)}
    </div>
    <p className="heat-legend">+ лучше · − хуже · = стабильно · +/− смешанная динамика · ? мало данных</p>
    <article className="trend-detail" aria-live="polite">
      <h2>{fact.row} × {fact.multiplier} = {fact.answer}</h2>
      <p>Среднее время: {average ? `${average} с` : 'пока нет данных'}. Ошибок всего: {value.wrong}. Подсказок: {value.hints}.</p>
      {trend ? <><strong>{labels[trend.direction]}</strong><p>Сравниваем последние {trend.size} попыток с предыдущими {trend.size}.</p><p>Точность без подсказки: {trend.accuracyChange > 0 ? '+' : ''}{trend.accuracyChange} п. п.<br />Время правильного самостоятельного ответа: {trend.speedChange === null ? 'недостаточно данных' : `${trend.speedChange > 0 ? '+' : ''}${trend.speedChange}% (меньше — лучше)`}.</p></> : <p>Для динамики нужно минимум 6 новых попыток по этому примеру. Старые ошибки и время сохранены, но их порядок неизвестен, поэтому динамика по ним не вычисляется.</p>}
    </article>
    <button className="check-button problem-button" onClick={onProblems}>Проблемная тренировка ({selectedRows.map(row => `×${row}`).join(', ')})</button>
  </section>;
}
