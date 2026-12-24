import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyTrackFacts, emptyProgress, excludeFacts, factTrend, factsForRow, factsForRows, hintSteps, problemFacts, sessionFacts, updateFact } from '../src/model.ts';

test('creates ten facts for every row', () => assert.equal(factsForRow(7).length, 10));
test('session prioritizes new and due facts', () => {
  const progress = emptyProgress(); const facts = sessionFacts(3, progress, 1000, 8);
  assert.equal(facts.length, 8); assert.equal(facts[0].id, '3x1');
});
test('four independent answers on different days master a fact', () => {
  const fact = factsForRow(2)[3]; let progress = emptyProgress();
  for (const day of [1, 2, 5, 12]) progress = updateFact(progress, fact, true, false, day * 86_400_000);
  assert.equal(progress[fact.id].status, 'mastered');
});
test('wrong answer is returned quickly', () => {
  const fact = factsForRow(6)[6]; const progress = updateFact(emptyProgress(), fact, false, false, 1000);
  assert.equal(progress[fact.id].wrong, 1); assert.equal(progress[fact.id].nextReview, 601000);
});
test('hints contain a concrete path to the answer', () => assert.ok(hintSteps(factsForRow(4)[2]).some(step => step.includes('12'))));
test('daily track starts with ten new facts and fills the first day', () => {
  const facts = dailyTrackFacts(emptyProgress(), 1000);
  assert.equal(facts.length, 20);
  assert.equal(new Set(facts.slice(0, 10).map(fact => fact.id)).size, 10);
});
test('daily track includes due facts from previous days and caps at thirty', () => {
  let progress = emptyProgress(); const now = 1000000;
  for (const fact of factsForRow(2)) progress = updateFact(progress, fact, true, false, now - 90_000_000);
  const facts = dailyTrackFacts(progress, now);
  assert.ok(facts.some(fact => fact.row === 2));
  assert.ok(facts.length <= 30);
});
test('track can combine several selected rows', () => assert.equal(factsForRows([2, 5]).length, 20));
test('hints use the agreed strategies for five, nine and ten', () => {
  assert.ok(hintSteps(factsForRow(5)[2]).some(step => step.includes('÷ 2')));
  assert.ok(hintSteps(factsForRow(9)[2]).some(step => step.includes('−')));
  assert.ok(hintSteps(factsForRow(8)[2]).some(step => step.includes('× 4')));
});
test('can exclude the simplest multipliers', () => {
  const filtered = excludeFacts(factsForRows([2]), true, true);
  assert.equal(filtered.length, 8); assert.ok(filtered.every(fact => fact.multiplier > 1 && fact.multiplier < 10));
});
test('slow and wrong facts become problem facts', () => {
  const fact = factsForRow(7)[7]; const progress = updateFact(emptyProgress(), fact, true, false, 1000, 7000);
  assert.ok(problemFacts([7], progress, 2000).some(item => item.id === fact.id));
});

test('trend does not infer historical mistakes from totals', () => {
  const value = emptyProgress()['2x1'];
  assert.equal(factTrend({ ...value, wrong: 10, responseTimes: [10000, 1000] }), null);
});

test('trend detects faster independent answers', () => {
  const value = emptyProgress()['2x1'];
  const attempts = [6000, 6000, 6000, 3000, 3000, 3000].map((duration, at) => ({ at, duration, correct: true, usedHint: false }));
  const trend = factTrend({ ...value, attempts });
  assert.equal(trend?.direction, 'better');
  assert.equal(trend?.speedChange, -50);
});

test('faster answers with worse accuracy are a mixed trend', () => {
  const value = emptyProgress()['2x1'];
  const attempts = [6000, 6000, 6000, 3000, 3000, 1000].map((duration, at) => ({ at, duration, correct: at !== 5, usedHint: false }));
  assert.equal(factTrend({ ...value, attempts })?.direction, 'mixed');
});

test('trend detects deterioration and ignores tiny speed changes', () => {
  const value = emptyProgress()['2x1'];
  const attempts = [3000, 3000, 3000, 6000, 6000, 6000].map((duration, at) => ({ at, duration, correct: true, usedHint: false }));
  assert.equal(factTrend({ ...value, attempts })?.direction, 'worse');
  assert.equal(factTrend({ ...value, attempts: attempts.map(item => ({ ...item, duration: item.at < 3 ? 3000 : 3100 })) })?.direction, 'stable');
});

test('attempts persist with a bounded history and preserve old data', () => {
  const fact = factsForRow(2)[0]; let progress = emptyProgress();
  for (let i = 0; i < 45; i++) progress = updateFact(progress, fact, true, false, i + 1, 1000);
  assert.equal(progress[fact.id].attempts?.length, 40);
  assert.equal(progress[fact.id].correct, 45);
});
