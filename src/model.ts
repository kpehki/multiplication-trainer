export type FactStatus = 'new' | 'learning' | 'review' | 'mastered';
export type Fact = { id: string; row: number; multiplier: number; answer: number };
export type FactProgress = { correct: number; wrong: number; hints: number; streak: number; nextReview: number; status: FactStatus; lastSeen?: number };
export type Progress = Record<string, FactProgress>;

export const rows = Array.from({ length: 8 }, (_, index) => index + 2);
export const sessionSize = 8;
export const dailyNewCount = 10;
export const dailyMinimum = 20;
export const dailyMaximum = 30;
export const allFacts: Fact[] = rows.flatMap(row => Array.from({ length: 10 }, (_, index) => ({ id: `${row}x${index + 1}`, row, multiplier: index + 1, answer: row * (index + 1) })));

export function factsForRow(row: number) { return allFacts.filter(fact => fact.row === row); }
export function emptyProgress(): Progress { return Object.fromEntries(allFacts.map(fact => [fact.id, { correct: 0, wrong: 0, hints: 0, streak: 0, nextReview: 0, status: 'new' as const }])); }
export function factProgress(progress: Progress, fact: Fact) { return progress[fact.id] ?? emptyProgress()[fact.id]; }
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

// The first ten items move the learning frontier forward. Older facts then test retention.
export function dailyTrackFacts(progress: Progress, now = Date.now()) {
  const newFacts = allFacts.filter(fact => factProgress(progress, fact).status === 'new').slice(0, dailyNewCount);
  const seenFacts = allFacts.filter(fact => factProgress(progress, fact).status !== 'new');
  const dueFacts = seenFacts.filter(fact => factProgress(progress, fact).nextReview <= now)
    .sort((a, b) => factProgress(progress, a).nextReview - factProgress(progress, b).nextReview);
  const reviewFacts = dueFacts.slice(0, dailyMaximum - dailyNewCount);
  const reinforcement = [...newFacts];
  while (newFacts.length + reviewFacts.length + reinforcement.length < dailyMinimum && reinforcement.length < dailyMaximum - dailyNewCount) {
    reinforcement.push(newFacts[reinforcement.length % Math.max(newFacts.length, 1)] ?? allFacts[reinforcement.length]);
  }
  return [...newFacts, ...reviewFacts, ...reinforcement].slice(0, dailyMaximum);
}

export function updateFact(progress: Progress, fact: Fact, correct: boolean, usedHint: boolean, now = Date.now()): Progress {
  const old = factProgress(progress, fact);
  const streak = correct && !usedHint ? old.streak + 1 : 0;
  const status: FactStatus = !correct ? 'learning' : streak >= 3 ? 'mastered' : old.correct > 0 ? 'review' : 'learning';
  const intervals = status === 'mastered' ? [7, 14, 30] : [0, 1, 3];
  const intervalDays = correct ? intervals[Math.min(streak - 1, intervals.length - 1)] : 0;
  const nextReview = correct ? now + intervalDays * 86_400_000 : now + (usedHint ? 0 : 600_000);
  return { ...progress, [fact.id]: { correct: old.correct + (correct ? 1 : 0), wrong: old.wrong + (correct ? 0 : 1), hints: old.hints + (usedHint ? 1 : 0), streak, nextReview, status, lastSeen: now } };
}

export function hintSteps(fact: Fact): string[] {
  const { row, multiplier } = fact;
  if (row === 2) return [`${multiplier} + ${multiplier}`, `2 группы по ${multiplier}`, `${multiplier} + ${multiplier} = ${fact.answer}`];
  if (row === 5) return [`Половина от 10 × ${multiplier}`, `10 × ${multiplier} = ${multiplier * 10}`, `Половина ${multiplier * 10} = ${fact.answer}`];
  if (row === 10) return [`10 × ${multiplier} — это ${multiplier} десятков`, `Добавь ноль к ${multiplier}`];
  const anchor = row % 2 === 0 ? row / 2 : row - 1;
  const anchorAnswer = anchor * multiplier;
  return [`Вспомни ${anchor} × ${multiplier} = ${anchorAnswer}`, `Добавь ещё ${multiplier}`, `${anchorAnswer} + ${multiplier} × ${row - anchor} = ${fact.answer}`];
}

export function rowStats(row: number, progress: Progress) {
  const facts = factsForRow(row); const values = facts.map(fact => factProgress(progress, fact));
  return { mastered: values.filter(value => value.status === 'mastered').length, due: values.filter(value => value.nextReview <= Date.now()).length, correct: values.reduce((sum, value) => sum + value.correct, 0), wrong: values.reduce((sum, value) => sum + value.wrong, 0) };
}
