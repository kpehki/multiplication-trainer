import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyTrackFacts, emptyProgress, excludeFacts, factsForRow, factsForRows, hintSteps, problemFacts, sessionFacts, updateFact } from '../src/model.ts';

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
