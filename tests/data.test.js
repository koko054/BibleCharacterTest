import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, TEMP_ORDER, pairKey, temperament } from '../js/logic.js';
import { QUESTIONS, CHARACTERS, TEMPS, TEMP_PAIRS, TEAM_TYPES, AXIS_COMMENTS } from '../js/data.js';

const AXIS_OF = { E: 'EI', I: 'EI', S: 'SN', N: 'SN', T: 'TF', F: 'TF', J: 'JP', P: 'JP' };
const filled = s => typeof s === 'string' && s.trim().length > 0;

test('12 questions, 3 per axis, each A/B on the same axis with opposite letters', () => {
  assert.equal(QUESTIONS.length, 12);
  const perAxis = {};
  for (const q of QUESTIONS) {
    assert.ok(filled(q.q) && filled(q.emo) && filled(q.a.t) && filled(q.b.t));
    assert.equal(AXIS_OF[q.a.v], AXIS_OF[q.b.v]);
    assert.notEqual(q.a.v, q.b.v);
    perAxis[AXIS_OF[q.a.v]] = (perAxis[AXIS_OF[q.a.v]] || 0) + 1;
  }
  assert.deepEqual(perAxis, { EI: 3, SN: 3, TF: 3, JP: 3 });
});

test('A side is not always E/S/T/J', () => {
  const firstLetterA = QUESTIONS.filter(q => 'ESTJ'.includes(q.a.v)).length;
  assert.ok(firstLetterA > 0 && firstLetterA < 12);
});

test('same axis never appears in consecutive questions', () => {
  for (let i = 1; i < QUESTIONS.length; i++) {
    assert.notEqual(AXIS_OF[QUESTIONS[i].a.v], AXIS_OF[QUESTIONS[i - 1].a.v], `Q${i}-Q${i + 1}`);
  }
});

const MAPPING = {
  ISTJ: ['누가', '🦉'], ISFJ: ['마리아', '🐑'], ESTJ: ['드보라', '🐝'], ESFJ: ['다윗', '🐻'],
  ISTP: ['라합', '🦊'], ISFP: ['아담', '🐰'], ESTP: ['리브가', '🐆'], ESFP: ['야곱', '🦦'],
  INFJ: ['예레미야', '🦌'], INFP: ['바나바', '🐨'], ENFJ: ['요나단', '🐶'], ENFP: ['베드로', '🐧'],
  INTJ: ['노아', '🦫'], INTP: ['솔로몬', '🐙'], ENTJ: ['바울', '🦁'], ENTP: ['에스더', '🦚']
};

test('characters cover all 16 types with the spec mapping', () => {
  assert.deepEqual(Object.keys(CHARACTERS).sort(), [...TYPES].sort());
  for (const [type, [person, emoji]] of Object.entries(MAPPING)) {
    assert.equal(CHARACTERS[type].person, person, type);
    assert.equal(CHARACTERS[type].emoji, emoji, type);
  }
});

test('every character has all fields filled', () => {
  for (const [type, c] of Object.entries(CHARACTERS)) {
    for (const k of ['person', 'animal', 'emoji', 'nickname', 'color', 'summary', 'prayer', 'reading']) {
      assert.ok(filled(c[k]), `${type}.${k}`);
    }
    assert.equal(c.shine.length, 3, `${type}.shine`);
    assert.ok(c.roles.length >= 2 && c.roles.length <= 3, `${type}.roles`);
    assert.equal(c.askMe.length, 2, `${type}.askMe`);
    assert.ok(filled(c.verse.ref) && filled(c.verse.gist), `${type}.verse`);
    assert.ok(!/["“”]/.test(c.verse.gist), `${type}.verse.gist must not be a quote`);
  }
});

test('temperaments and pair copy', () => {
  assert.deepEqual(Object.keys(TEMPS).sort(), [...TEMP_ORDER].sort());
  for (const k of TEMP_ORDER) assert.ok(filled(TEMPS[k].name) && filled(TEMPS[k].missing) && filled(TEMPS[k].emoji));
  const keys = new Set();
  for (const a of TEMP_ORDER) for (const b of TEMP_ORDER) keys.add(pairKey(a, b));
  assert.deepEqual(Object.keys(TEMP_PAIRS).sort(), [...keys].sort());
  for (const [k, p] of Object.entries(TEMP_PAIRS)) {
    for (const f of ['nick', 'text', 'activity', 'caution', 'question']) assert.ok(filled(p[f]), `${k}.${f}`);
  }
});

test('team types and axis comments', () => {
  assert.deepEqual(Object.keys(TEAM_TYPES).sort(), ['ARK', 'BALANCE', 'NF', 'NT', 'SJ', 'SP']);
  for (const [k, t] of Object.entries(TEAM_TYPES)) {
    for (const f of ['name', 'emoji', 'tag', 'text', 'activity']) assert.ok(filled(t[f]), `${k}.${f}`);
  }
  assert.deepEqual(Object.keys(AXIS_COMMENTS).sort(), ['E', 'F', 'I', 'J', 'N', 'P', 'S', 'T']);
});

test('character temperament matches its type', () => {
  for (const t of TYPES) assert.ok(TEMPS[temperament(t)]);
});
