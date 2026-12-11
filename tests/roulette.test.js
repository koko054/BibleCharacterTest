import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wrapOffset, releaseTarget, settleDuration, easeOut } from '../js/roulette.js';

test('wrapOffset puts each item within half a loop of the current position', () => {
  assert.equal(wrapOffset(0, 15.5, 16), 0.5);
  assert.equal(wrapOffset(15, 0, 16), -1);
  assert.equal(wrapOffset(3, 3, 16), 0);
  assert.equal(wrapOffset(11, 3, 16), -8);
});

test('releaseTarget pages one animal on a short drag', () => {
  assert.equal(releaseTarget(3.1, 3, 0.001), 4);
  assert.equal(releaseTarget(2.95, 3, -0.001), 2);
  assert.equal(releaseTarget(3.05, 3, 0), 3);
  assert.equal(releaseTarget(5.4, 3, 0.001), 5);
});

test('releaseTarget spins like a roulette on a hard flick and lands on a whole animal', () => {
  const t = releaseTarget(3.2, 3, 0.03);
  assert.ok(Number.isInteger(t));
  assert.ok(t >= 18, String(t));
  const back = releaseTarget(2.8, 3, -0.03);
  assert.ok(Number.isInteger(back) && back <= -12, String(back));
});

test('settleDuration grows with distance within 300..2600ms; easeOut runs 0..1 and only rises', () => {
  assert.equal(settleDuration(0), 300);
  assert.equal(settleDuration(1000), 2600);
  assert.ok(settleDuration(1) < settleDuration(10));
  assert.equal(easeOut(0), 0);
  assert.equal(easeOut(1), 1);
  for (let i = 1; i <= 10; i++) assert.ok(easeOut(i / 10) > easeOut((i - 1) / 10));
});
