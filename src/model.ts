export type FactStatus = 'new' | 'learning' | 'review' | 'mastered';
export type Fact = { id: string; row: number; multiplier: number; answer: number };
export type Attempt = { at: number; correct: boolean; usedHint: boolean; duration: number };
export type FactProgress = { correct: number; wrong: number; hints: number; streak: number; nextReview: number; status: FactStatus; lastSeen?: number; lastSeenDate?: string; masteryLevel?: number; responseTimes?: number[]; attempts?: Attempt[] };
export type Progress = Record<string, FactProgress>;

export const rows = Array.from({ length: 8 }, (_, index) => index + 2);
export const sessionSize = 8;
export const dailyNewCount = 10;
export const dailyMinimum = 20;
export const dailyMaximum = 30;
export const allFacts: Fact[] = rows.flatMap(row => Array.from({ length: 10 }, (_, index) => ({ id: `${row}x${index + 1}`, row, multiplier: index + 1, answer: row * (index + 1) })));

export function factsForRow(row: number) { return allFacts.filter(fact => fact.row === row); }
export function emptyProgress(): Progress { return Object.fromEntries(allFacts.map(fact => [fact.id, { correct: 0, wrong: 0, hints: 0, streak: 0, nextReview: 0, status: 'new' as const }])); }
export function factProgress(progress: Progress, fact: Fact): FactProgress { return progress[fact.id] ?? { correct: 0, wrong: 0, hints: 0, streak: 0, nextReview: 0, status: 'new' }; }
export function dueFacts(row: number, progress: Progress, now = Date.now()) {
  return factsForRow(row).filter(fact => factProgress(progress, fact).nextReview <= now);
}
export function sessionFacts(row: number, progress: Progress, now = Date.now(), limit = sessionSize) {
  const facts = factsForRow(row);
  return [...facts].sort((a, b) => {
    const pa = factProgress(progress, a); const pb = factProgress(progress, b);
    const dueA = pa.nextReview <= now; const dueB = pb.nextReview <= now;
    if (dueA !== dueB) return dueA ? -1 : 1;
    if (pa.status !== pb.status) return pa.status === 'new' ? -1 : 1;
    return (pa.streak - pb.streak) || (pa.nextReview - pb.nextReview);
  }).slice(0, limit);
}

export function factsForRows(selectedRows: readonly number[]) { return allFacts.filter(fact => selectedRows.includes(fact.row)); }

export function shuffleFacts<T>(facts: readonly T[]) {
  return [...facts].sort(() => Math.random() - 0.5);
}

export function excludeFacts(facts: readonly Fact[], excludeOne = false, excludeTen = false) {
  return facts.filter(fact => !(excludeOne && fact.multiplier === 1) && !(excludeTen && fact.multiplier === 10));
}

export function trackFacts(selectedRows: readonly number[], progress: Progress, now = Date.now(), limit = 20) {
  const facts = factsForRows(selectedRows);
  return [...facts].sort((a, b) => {
    const pa = factProgress(progress, a); const pb = factProgress(progress, b);
    const dueA = pa.nextReview <= now; const dueB = pb.nextReview <= now;
    if (dueA !== dueB) return dueA ? -1 : 1;
    if (pa.status !== pb.status) return pa.status === 'new' ? -1 : 1;
    return (pa.streak - pb.streak) || (pa.nextReview - pb.nextReview);
  }).slice(0, limit);
}

// The first ten items move the learning frontier forward. Older facts then test retention.
export function dailyTrackFacts(progress: Progress, now = Date.now(), selectedRows = rows) {
  const available = factsForRows(selectedRows);
  const newFacts = available.filter(fact => factProgress(progress, fact).status === 'new').slice(0, dailyNewCount);
  const seenFacts = available.filter(fact => factProgress(progress, fact).status !== 'new');
  const dueFacts = seenFacts.filter(fact => factProgress(progress, fact).nextReview <= now)
    .sort((a, b) => factProgress(progress, a).nextReview - factProgress(progress, b).nextReview);
  const reviewFacts = dueFacts.slice(0, dailyMaximum - dailyNewCount);
  const reinforcement = [...newFacts];
  while (newFacts.length + reviewFacts.length + reinforcement.length < dailyMinimum && reinforcement.length < dailyMaximum - dailyNewCount) {
    const candidate = newFacts[reinforcement.length % Math.max(newFacts.length, 1)] ?? available[reinforcement.length % available.length];
    if (candidate) reinforcement.push(candidate);
    else break;
  }
  return [...newFacts, ...reviewFacts, ...reinforcement].slice(0, dailyMaximum);
}

export function updateFact(progress: Progress, fact: Fact, correct: boolean, usedHint: boolean, now = Date.now(), duration = 0): Progress {
  const old = factProgress(progress, fact);
  const date = new Date(now).toISOString().slice(0, 10);
  const newDay = old.lastSeenDate !== date;
  const streak = correct && !usedHint && newDay ? old.streak + 1 : correct && !usedHint ? old.streak : 0;
  const masteryLevel = correct && !usedHint && newDay ? Math.min((old.masteryLevel ?? 0) + 1, 4) : old.masteryLevel ?? 0;
  const status: FactStatus = !correct ? 'learning' : masteryLevel >= 4 ? 'mastered' : old.correct > 0 ? 'review' : 'learning';
  const intervals = [1, 3, 7, 30];
  const intervalDays = correct ? intervals[Math.min(Math.max(masteryLevel - 1, 0), intervals.length - 1)] : 0;
  const nextReview = correct ? now + intervalDays * 86_400_000 : now + (usedHint ? 0 : 600_000);
  const responseTimes = duration > 0 ? [...(old.responseTimes ?? []), duration].slice(-20) : old.responseTimes;
  const attempts = [...(old.attempts ?? []), { at: now, correct, usedHint, duration }].slice(-40);
  return { ...progress, [fact.id]: { correct: old.correct + (correct ? 1 : 0), wrong: old.wrong + (correct ? 0 : 1), hints: old.hints + (usedHint ? 1 : 0), streak, masteryLevel, nextReview, status, lastSeen: now, lastSeenDate: date, responseTimes, attempts } };
}

export function factTrend(value: FactProgress) {
  const attempts = value.attempts ?? [];
  // Equal, non-overlapping windows prevent a single repeat from becoming a trend.
  const size = Math.min(5, Math.floor(attempts.length / 2));
  if (size < 3) return null;
  const previous = attempts.slice(-size * 2, -size);
  const recent = attempts.slice(-size);
  const rate = (items: Attempt[]) => items.filter(item => item.correct && !item.usedHint).length / items.length;
  const independentTime = (items: Attempt[]) => {
    const timed = items.filter(item => item.correct && !item.usedHint && item.duration > 0 && Number.isFinite(item.duration));
    return timed.length >= 2 ? timed.reduce((sum, item) => sum + item.duration, 0) / timed.length : null;
  };
  const accuracyChange = Math.round((rate(recent) - rate(previous)) * 100);
  const before = independentTime(previous); const after = independentTime(recent);
  const speedChange = before !== null && after !== null ? Math.round((after / before - 1) * 100) : null;
  const accuracyDirection = accuracyChange > 0 ? 1 : accuracyChange < 0 ? -1 : 0;
  const speedDirection = speedChange !== null && Math.abs(speedChange) >= 15 ? speedChange < 0 ? 1 : -1 : 0;
  const direction: 'mixed' | 'better' | 'worse' | 'stable' = accuracyDirection && speedDirection && accuracyDirection !== speedDirection ? 'mixed' : (accuracyDirection || speedDirection) > 0 ? 'better' : (accuracyDirection || speedDirection) < 0 ? 'worse' : 'stable';
  return { direction, accuracyChange, speedChange, size };
}

export function hintSteps(fact: Fact): string[] {
  const { row, multiplier } = fact;
  if (row === 2) return [`Удвоим число: ${multiplier} + ${multiplier}`, `${multiplier} + ${multiplier} = ?`, `${multiplier} × 2 = ${fact.answer}`];
  if (row === 3) return [`Возьмём 2 группы и ещё одну`, `${multiplier} × 2 = ${multiplier * 2}`, `${multiplier * 2} + ${multiplier} = ${fact.answer}`];
  if (row === 4) return [`Удвоим дважды`, `${multiplier} × 2 = ${multiplier * 2}`, `${multiplier * 2} × 2 = ${fact.answer}`];
  if (row === 5) return [`Умножим на 10 и разделим пополам`, `${multiplier} × 10 = ${multiplier * 10}`, `${multiplier * 10} ÷ 2 = ${fact.answer}`];
  if (row === 6) return [`Возьмём умножение на 5 и добавим ещё одну группу`, `${multiplier} × 5 = ${multiplier * 5}`, `${multiplier * 5} + ${multiplier} = ${fact.answer}`];
  if (row === 7) return [`Возьмём 5 групп и ещё 2 группы`, `${multiplier} × 5 = ${multiplier * 5}`, `${multiplier * 5} + ${multiplier * 2} = ${fact.answer}`];
  if (row === 8) return [`Умножим на 4 и удвоим`, `${multiplier} × 4 = ${multiplier * 4}`, `${multiplier * 4} × 2 = ${fact.answer}`];
  if (row === 9) return [`Умножим на 10 и вычтем одну группу`, `${multiplier} × 10 = ${multiplier * 10}`, `${multiplier * 10} − ${multiplier} = ${fact.answer}`];
  return [`Десять одинаковых групп по ${multiplier}`, `${multiplier} × 10 = ${fact.answer}`];
}

export function problemFacts(selectedRows: readonly number[], progress: Progress, now = Date.now()) {
  return factsForRows(selectedRows).filter(fact => {
    const value = factProgress(progress, fact); const average = (value.responseTimes ?? []).reduce((sum, time) => sum + time, 0) / Math.max(value.responseTimes?.length ?? 0, 1);
    return value.wrong > 0 || value.hints > 0 || average >= 4500 || (value.nextReview <= now && value.status !== 'new');
  }).sort((a, b) => {
    const pa = factProgress(progress, a); const pb = factProgress(progress, b);
    const score = (value: FactProgress) => value.wrong * 5 + value.hints * 2 + ((value.responseTimes ?? []).reduce((sum, time) => sum + time, 0) / Math.max(value.responseTimes?.length ?? 0, 1) / 1000);
    return score(pb) - score(pa);
  });
}

export function rowStats(row: number, progress: Progress) {
  const facts = factsForRow(row); const values = facts.map(fact => factProgress(progress, fact));
  return { mastered: values.filter(value => value.status === 'mastered').length, due: values.filter(value => value.nextReview <= Date.now()).length, correct: values.reduce((sum, value) => sum + value.correct, 0), wrong: values.reduce((sum, value) => sum + value.wrong, 0) };
}
