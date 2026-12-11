import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TYPES, scoreAnswers, parseType, temperament, pairScore, grade, topMatches,
  pairKey, teamScore, teamType, missingTemps, axisCounts, axisComments,
  bestAndWorst, encodeTeam, decodeTeam
} from '../js/logic.js';

test('TYPES has the 16 MBTI types', () => {
  assert.equal(TYPES.length, 16);
  assert.equal(new Set(TYPES).size, 16);
});

test('scoreAnswers uses majority per axis regardless of order', () => {
  const a = ['E', 'E', 'I', 'S', 'N', 'N', 'T', 'F', 'F', 'J', 'J', 'P'];
  assert.equal(scoreAnswers(a), 'ENFJ');
  assert.equal(scoreAnswers([...a].reverse()), 'ENFJ');
  assert.equal(scoreAnswers(['I', 'P', 'S', 'T', 'I', 'P', 'S', 'T', 'E', 'J', 'N', 'F']), 'ISTP');
});

test('parseType uppercases valid types and rejects others', () => {
  assert.equal(parseType('enfp'), 'ENFP');
  assert.equal(parseType('ABCD'), null);
  assert.equal(parseType(null), null);
  assert.equal(parseType(''), null);
});

test('temperament groups', () => {
  assert.equal(temperament('ENFP'), 'NF');
  assert.equal(temperament('INTJ'), 'NT');
  assert.equal(temperament('ISFJ'), 'SJ');
  assert.equal(temperament('ESTP'), 'SP');
});

test('pairScore follows axis rules', () => {
  assert.equal(pairScore('ENFP', 'INFJ'), 94);
  assert.equal(pairScore('INFJ', 'ENFJ'), 96);
  assert.equal(pairScore('ESTJ', 'INFP'), 79);
  assert.equal(pairScore('ISTJ', 'ISFP'), 84);
  assert.equal(pairScore('ISTJ', 'INFP'), 74);
  assert.equal(pairScore('ENFP', 'ENFP'), 89);
});

test('pairScore is symmetric and within 74..96 for all pairs', () => {
  for (const a of TYPES) for (const b of TYPES) {
    const s = pairScore(a, b);
    assert.equal(s, pairScore(b, a));
    assert.ok(s >= 74 && s <= 96, `${a}-${b}=${s}`);
  }
});

test('grade labels', () => {
  assert.equal(grade(93), '천생연분');
  assert.equal(grade(87), '찰떡궁합');
  assert.equal(grade(81), '환상의 콤비');
  assert.equal(grade(80), '티격태격 성장형');
});

test('topMatches returns 2 other types, best first', () => {
  const m = topMatches('ESTJ');
  assert.equal(m.length, 2);
  assert.ok(!m.includes('ESTJ'));
  assert.ok(pairScore('ESTJ', m[0]) >= pairScore('ESTJ', m[1]));
});

test('pairKey sorts temperaments', () => {
  assert.equal(pairKey('SJ', 'NF'), 'NF-SJ');
  assert.equal(pairKey('NF', 'SJ'), 'NF-SJ');
});

test('teamScore', () => {
  assert.equal(teamScore(['ENFP']), null);
  assert.equal(teamScore([]), null);
  assert.equal(teamScore(['ENFP', 'INFJ']), 93);
  const s = teamScore(['ENFP', 'INTJ', 'ISTJ', 'ESTP', 'ISFP']);
  assert.ok(s >= 70 && s <= 99);
});

test('teamType priority: majority kingdom > ark > balance', () => {
  assert.equal(teamType(['ENFP', 'INFP', 'INFJ', 'ISTJ', 'ESTP', 'INTJ', 'ENFJ']), 'NF');
  assert.equal(teamType(['ENFP', 'INTJ', 'ISTJ', 'ESTP']), 'ARK');
  assert.equal(teamType(['ENFP', 'INTJ', 'ISTJ', 'ISFJ']), 'BALANCE');
  assert.equal(teamType(['ENFP', 'INFP', 'ISTJ', 'ISFJ']), 'BALANCE');
  assert.equal(teamType(['ESTP', 'ISFP', 'ISTJ']), 'SP');
});

test('missingTemps in NF,NT,SJ,SP order', () => {
  assert.deepEqual(missingTemps(['ENFP', 'ISTJ']), ['NT', 'SP']);
  assert.deepEqual(missingTemps(['ENFP', 'INTJ', 'ISTJ', 'ESTP']), []);
});

test('axisCounts', () => {
  assert.deepEqual(axisCounts(['ENFP', 'ISTJ', 'ENTJ']),
    { E: 2, I: 1, S: 1, N: 2, T: 2, F: 1, J: 2, P: 1 });
});

test('axisComments only for 3+ members with minority 0..1', () => {
  assert.deepEqual(axisComments(['ENFP', 'INFP']), []);
  assert.deepEqual(axisComments(['ENFP', 'ENTP', 'ESFP']), ['E', 'P']);
  assert.deepEqual(axisComments(['ENFP', 'ISTJ', 'ENTJ', 'ISFP']), []);
});

test('axisComments: teams of 3-4 need a unanimous axis, 5+ allow one outlier', () => {
  assert.deepEqual(axisComments(['ENFP', 'ISTJ', 'ESTP']), []);
  assert.deepEqual(axisComments(['ENFP', 'ISTJ', 'ESTP', 'INTJ']), []);
  assert.deepEqual(axisComments(['ENFP', 'ENTJ', 'ISFP']), []);
  assert.deepEqual(axisComments(['ENFP', 'ESTJ', 'ESFP', 'ENTP']), ['E']);
  assert.deepEqual(axisComments(['ENFP', 'ESTJ', 'ESFP', 'ENTP', 'ISTJ']), ['E']);
});

test('bestAndWorst', () => {
  assert.equal(bestAndWorst([{ name: 'a', type: 'ENFP' }]), null);
  const r = bestAndWorst([
    { name: 'a', type: 'ENFP' }, { name: 'b', type: 'INFJ' }, { name: 'c', type: 'ISTJ' }
  ]);
  assert.deepEqual(r.best, [0, 1, 94]);
  assert.ok(r.best[2] >= r.worst[2]);
});

test('team encode/decode round-trips special names', () => {
  const m = [{ name: '김, 도:범#1 🐧', type: 'ENFP' }, { name: '이', type: 'ISTJ' }, { name: '', type: 'INTJ' }];
  assert.deepEqual(decodeTeam(encodeTeam(m)), m);
  assert.deepEqual(decodeTeam('#' + encodeTeam(m)), m);
});

test('decodeTeam skips invalid entries', () => {
  assert.deepEqual(decodeTeam('team=a:XXXX,b:ISTJ'), [{ name: 'b', type: 'ISTJ' }]);
  assert.deepEqual(decodeTeam(''), []);
  assert.deepEqual(decodeTeam('garbage'), []);
});
