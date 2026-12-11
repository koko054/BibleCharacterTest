import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildContent, CONTENT_FILES, DEFAULT_SETTINGS, parseSources } from '../js/content.js';
import { TYPES } from '../js/logic.js';

const texts = Object.fromEntries(CONTENT_FILES.map(f => [f, readFileSync(new URL(`../content/${f}.csv`, import.meta.url), 'utf8')]));
const { content, errors } = buildContent(texts);
const AXIS_OF = { E: 'EI', I: 'EI', S: 'SN', N: 'SN', T: 'TF', F: 'TF', J: 'JP', P: 'JP' };

test('content files build without errors', () => {
  assert.deepEqual(errors, []);
});

test('every csv starts with a # comment line', () => {
  for (const f of CONTENT_FILES) assert.ok(texts[f].replace(/^﻿/, '').startsWith('#'), f);
});

test('20 questions, 5 per axis, no axis twice in a row, first choice side mixed', () => {
  const q = content.QUESTIONS;
  assert.equal(q.length, 20);
  const per = {};
  q.forEach(x => { per[x.axis] = (per[x.axis] || 0) + 1; });
  assert.deepEqual(per, { EI: 5, SN: 5, TF: 5, JP: 5 });
  for (let i = 1; i < q.length; i++) assert.notEqual(q[i].axis, q[i - 1].axis, `Q${i}-Q${i + 1}`);
  const firstA = q.filter(x => 'ESTJ'.includes(x.choices[0].v)).length;
  assert.ok(firstA >= 1 && firstA <= 19);
});

test('question 1 is the 4-choice example with stronger ends', () => {
  const q = content.QUESTIONS[0];
  assert.equal(q.choices.length, 4);
  assert.deepEqual(q.choices.map(c => c.v + c.w), ['E2', 'E1', 'I1', 'I2']);
});

const MAPPING = {
  ISTJ: ['누가', '🦉'], ISFJ: ['마리아', '🐑'], ESTJ: ['드보라', '🐝'], ESFJ: ['다윗', '🐻'],
  ISTP: ['라합', '🦊'], ISFP: ['아담', '🐰'], ESTP: ['리브가', '🐆'], ESFP: ['야곱', '🦦'],
  INFJ: ['예레미야', '🦌'], INFP: ['바나바', '🐨'], ENFJ: ['요나단', '🐶'], ENFP: ['베드로', '🐧'],
  INTJ: ['노아', '🦫'], INTP: ['솔로몬', '🐙'], ENTJ: ['바울', '🦁'], ENTP: ['에스더', '🦚']
};

test('characters keep the person/emoji mapping', () => {
  assert.deepEqual(Object.keys(content.CHARACTERS).sort(), [...TYPES].sort());
  for (const [t, [person, emoji]] of Object.entries(MAPPING)) {
    assert.equal(content.CHARACTERS[t].person, person, t);
    assert.equal(content.CHARACTERS[t].emoji, emoji, t);
  }
});

test('animal-side copy never names the bible person', () => {
  for (const [t, c] of Object.entries(content.CHARACTERS)) {
    const animalSide = [c.title, c.summary, c.prayer, ...c.shine, ...c.roles, ...c.askMe].join(' ');
    assert.ok(!animalSide.includes(c.person), `${t}: ${c.person}`);
  }
});

test('settings.csv matches the defaults', () => {
  assert.deepEqual(content.SETTINGS, DEFAULT_SETTINGS);
});

test('sources.csv parses without errors', () => {
  const r = parseSources(readFileSync(new URL('../content/sources.csv', import.meta.url), 'utf8'));
  assert.deepEqual(r.errors, []);
});

test('ground rules use 리더, never 조장, and have all 9 fields', () => {
  assert.ok(!texts.ground_rules.includes('조장'));
  assert.equal(content.RULES.fields.length, 9);
  assert.ok(content.RULES.intro.length > 0);
  assert.ok(content.RULES.fields.every(f => f.title && f.emoji));
});
