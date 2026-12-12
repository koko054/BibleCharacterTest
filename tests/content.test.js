import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV, buildContent, CONTENT_FILES, DEFAULT_SETTINGS, parseSources, chooseContent } from '../js/content.js';
import { validTexts, withCell } from './fixture.js';

test('parseCSV handles BOM, CRLF, quotes, embedded newline, comments and empty rows', () => {
  const r = parseCSV('﻿# 설명\r\na,b\r\n"x, ""y""",2\r\n"줄\n바꿈",3\r\n,,\r\n');
  assert.deepEqual(r.header, ['a', 'b']);
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0].cells.a, 'x, "y"');
  assert.equal(r.rows[0].cells.b, '2');
  assert.equal(r.rows[0].line, 3);
  assert.equal(r.rows[1].cells.a, '줄\n바꿈');
  assert.equal(r.rows[1].line, 4);
});

test('parseCSV ignores trailing empty columns Excel adds', () => {
  const r = parseCSV('a,b,,\n1,2,,\n');
  assert.deepEqual(r.header, ['a', 'b']);
  assert.deepEqual(r.rows[0].cells, { a: '1', b: '2' });
});

test('CONTENT_FILES lists the 8 csv files', () => {
  assert.deepEqual(CONTENT_FILES, ['questions', 'characters', 'temperaments', 'temp_pairs', 'team_types', 'axis_comments', 'settings', 'ground_rules']);
});

const RULE_ORDER = ['goal', 'meet', 'roles', 'secret', 'prayer', 'disagree', 'hurt', 'absent', 'own'];

test('ground rules build in screen order with chips split by |', () => {
  const { content, errors } = buildContent(validTexts());
  assert.deepEqual(errors, []);
  assert.deepEqual(content.RULES.fields.map(f => f.key), RULE_ORDER);
  assert.deepEqual(content.RULES.fields[0], { key: 'goal', emoji: '✨', title: 'tgoal', placeholder: 'pgoal', chips: ['c1', 'c2'] });
  assert.deepEqual(content.RULES.fields[1].chips, []);
  assert.equal(content.RULES.intro, '소개');
});

test('ground rules: unknown key, missing key, duplicate key, empty title are reported', () => {
  const t = validTexts();
  const unknown = buildContent({ ...t, ground_rules: t.ground_rules.replace('\nmeet,', '\nmeat,') }).errors;
  assert.ok(unknown.some(e => e.includes('ground_rules.csv') && e.includes('meat')), unknown.join('|'));
  assert.ok(unknown.some(e => e.includes('ground_rules.csv') && e.includes('meet')), unknown.join('|'));
  const dup = buildContent({ ...t, ground_rules: t.ground_rules.replace('\nmeet,', '\ngoal,') }).errors;
  assert.ok(dup.some(e => e.includes('ground_rules.csv') && e.includes('goal') && e.includes('두 번')), dup.join('|'));
  const noTitle = buildContent(withCell(t, 'ground_rules', 3, 'title', '')).errors;
  assert.ok(noTitle.some(e => e.includes('ground_rules.csv') && e.includes('title')), noTitle.join('|'));
});

test('valid fixture builds without errors', () => {
  const { content, errors } = buildContent(validTexts());
  assert.deepEqual(errors, []);
  assert.equal(content.QUESTIONS.length, 4);
  assert.deepEqual(content.QUESTIONS[0], { emo: '👋', q: 'q1', axis: 'EI', choices: [
    { t: 'a', v: 'E', w: 2 }, { t: 'b', v: 'E', w: 1 }, { t: 'c', v: 'I', w: 1 }, { t: 'd', v: 'I', w: 2 }] });
  assert.deepEqual(content.QUESTIONS[1].choices, [{ t: 'a', v: 'N', w: 1 }, { t: 'b', v: 'S', w: 1 }]);
  assert.equal(content.QUESTIONS[1].axis, 'SN');
  assert.equal(content.QUESTIONS[2].choices[0].w, 1.5);
  assert.equal(content.QUESTIONS[3].choices.length, 3);
  const c = content.CHARACTERS.ENFP;
  assert.equal(c.person, '인물ENFP');
  assert.equal(c.personWhy, '이유');
  assert.deepEqual(c.shine, ['s1', 's2', 's3']);
  assert.deepEqual(c.roles, ['r1', 'r2']);
  assert.deepEqual(c.askMe, ['q1', 'q2']);
  assert.deepEqual(c.verse, { ref: '창세기 1:1', gist: '요약 구절' });
  assert.equal(content.TEMPS.NF.name, '공감러');
  assert.equal(content.TEMP_PAIRS['NF-SJ'].nick, 'n');
  assert.equal(content.TEAM_TYPES.ARK.name, 'n');
  assert.equal(content.AXIS_COMMENTS.P, 'cP');
  assert.deepEqual(content.SETTINGS, DEFAULT_SETTINGS);
});

test('question letters must all be on one axis, with line number', () => {
  const { errors } = buildContent(withCell(validTexts(), 'questions', 0, 'c3_letter', 'S'));
  assert.equal(errors.length, 1);
  assert.ok(errors[0].startsWith('content/questions.csv 3번째 줄'), errors[0]);
  assert.match(errors[0], /같은 축/);
});

test('a question must offer both letters of its axis', () => {
  const t = withCell(withCell(validTexts(), 'questions', 0, 'c3_letter', 'E'), 'questions', 0, 'c4_letter', 'E');
  const { errors } = buildContent(t);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /3번째 줄.*E.*I/);
});

test('choices 1 and 2 are required; a choice with text needs a letter', () => {
  const noC2 = buildContent(withCell(validTexts(), 'questions', 1, 'c2_text', ''));
  assert.equal(noC2.errors.length, 1);
  assert.match(noC2.errors[0], /c2_text/);
  const noLetter = buildContent(withCell(validTexts(), 'questions', 3, 'c3_letter', ''));
  assert.equal(noLetter.errors.length, 1);
  assert.match(noLetter.errors[0], /c3_letter/);
});

test('a letter or weight without text is reported, not silently dropped', () => {
  const { errors } = buildContent(withCell(validTexts(), 'questions', 3, 'c3_text', ''));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /c3_text/);
});

test('choice weight must be a positive number', () => {
  for (const w of ['0', '-1', 'abc']) {
    const { errors } = buildContent(withCell(validTexts(), 'questions', 1, 'c2_weight', w));
    assert.equal(errors.length, 1, w);
    assert.match(errors[0], /c2_weight/);
  }
});

test('missing or duplicate character types are reported', () => {
  const t = validTexts();
  const noEnfp = { ...t, characters: t.characters.split('\n').filter(l => !l.startsWith('ENFP,')).join('\n') };
  assert.ok(buildContent(noEnfp).errors.some(e => e.includes('ENFP')));
  const dupLine = t.characters.split('\n').find(l => l.startsWith('ISTJ,'));
  const dup = { ...t, characters: t.characters + dupLine + '\n' };
  assert.ok(buildContent(dup).errors.some(e => e.includes('ISTJ')));
});

test('required character field empty is reported', () => {
  const { errors } = buildContent(withCell(validTexts(), 'characters', 0, 'title', ''));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /title/);
});

test('temp pair key must be in alphabetical order', () => {
  const t = validTexts();
  const bad = { ...t, temp_pairs: t.temp_pairs.replace('NF-SJ,', 'SJ-NF,') };
  assert.ok(buildContent(bad).errors.length >= 1);
});

test('verse_gist must not contain quotes', () => {
  const t = validTexts();
  const bad = { ...t, characters: t.characters.replace('요약 구절', '"""인용"""') };
  assert.ok(buildContent(bad).errors.some(e => e.includes('verse_gist')));
});

test('settings override defaults and must be numbers', () => {
  const t = validTexts();
  const ok = { ...t, settings: 'key,value,설명\nsn_same,12,\n' };
  const r = buildContent(ok);
  assert.deepEqual(r.errors, []);
  assert.equal(r.content.SETTINGS.sn_same, 12);
  assert.equal(r.content.SETTINGS.pair_base, 72);
  const bad = { ...t, settings: 'key,value,설명\nsn_same,열,\n' };
  assert.equal(buildContent(bad).errors.length, 1);
  const unknown = { ...t, settings: 'key,value,설명\nfoo,1,\n' };
  assert.equal(buildContent(unknown).errors.length, 1);
});

test('missing file text is reported', () => {
  const t = validTexts();
  delete t.settings;
  const { errors } = buildContent(t);
  assert.ok(errors.includes('content/settings.csv 파일이 없어요'));
});

test('broken encoding (U+FFFD) is reported per file', () => {
  const t = validTexts();
  const bad = { ...t, characters: t.characters.replace('제목', '��') };
  const { errors } = buildContent(bad);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^content\/characters\.csv: 한글이 깨졌어요/);
  assert.match(errors[0], /CSV UTF-8/);
});

test('line numbers count rows like Excel, not physical lines inside quoted cells', () => {
  const r = parseCSV('# c\na,b\n"x\ny\nz",1\n\n2,3\n');
  assert.equal(r.rows[0].line, 3);
  assert.equal(r.rows[1].line, 5);
});

test('sub_threshold must be between 0.5 and 1', () => {
  const t = validTexts();
  for (const v of ['60', '0.4']) {
    const { errors } = buildContent({ ...t, settings: `key,value,설명\nsub_threshold,${v},\n` });
    assert.equal(errors.length, 1, v);
    assert.match(errors[0], /sub_threshold/);
  }
  assert.deepEqual(buildContent({ ...t, settings: 'key,value,설명\nsub_threshold,0.5,\n' }).errors, []);
});

/* ---------- 구글 시트 소스 ---------- */

const SHEET = 'https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?gid=1&single=true&output=csv';

test('parseSources reads file/url pairs and ignores empty urls', () => {
  const r = parseSources(`# 설명\nfile,url\nquestions,${SHEET}\ncharacters,\n`);
  assert.deepEqual(r.urls, { questions: SHEET });
  assert.deepEqual(r.errors, []);
});

test('parseSources reports unknown file names and non-https urls', () => {
  const r = parseSources('file,url\nquestion,https://x.example/a.csv\nsettings,http://x.example/a.csv\n');
  assert.deepEqual(r.urls, {});
  assert.equal(r.errors.length, 2);
  assert.match(r.errors[0], /content\/sources\.csv 2번째 줄/);
});

test('parseSources tolerates a missing sources file', () => {
  assert.deepEqual(parseSources(undefined), { urls: {}, errors: [] });
});

test('chooseContent uses local files when no sheet is configured', () => {
  const r = chooseContent(validTexts(), null, []);
  assert.equal(r.source, 'local');
  assert.deepEqual(r.localErrors, []);
  assert.equal(r.content.QUESTIONS.length, 4);
});

test('chooseContent prefers a valid sheet, filling unconfigured files from local', () => {
  const local = validTexts();
  const sheetQuestions = local.questions.replace('q1', '시트 질문');
  const r = chooseContent(local, { questions: sheetQuestions }, []);
  assert.equal(r.source, 'sheet');
  assert.equal(r.content.QUESTIONS[0].q, '시트 질문');
  assert.deepEqual(r.sheetErrors, []);
});

test('chooseContent falls back to all local files when the sheet has errors', () => {
  const local = validTexts();
  const broken = withCell(local, 'questions', 0, 'c1_letter', '').questions;
  const r = chooseContent(local, { questions: broken }, []);
  assert.equal(r.source, 'local');
  assert.equal(r.content.QUESTIONS[0].q, 'q1');
  assert.equal(r.sheetErrors.length, 1);
  assert.match(r.sheetErrors[0], /questions\.csv 3번째 줄/);
});

test('chooseContent falls back when a sheet could not be fetched', () => {
  const local = validTexts();
  const r = chooseContent(local, { questions: local.questions }, ['characters']);
  assert.equal(r.source, 'local');
  assert.ok(r.sheetErrors.some(e => e.includes('characters')));
});

test('character summary turns a typed \\n into a line break', () => {
  const t = withCell(validTexts(), 'characters', 0, 'summary', '첫 줄\\n둘째 줄');
  const { content, errors } = buildContent(t);
  assert.deepEqual(errors, []);
  assert.equal(content.CHARACTERS.ISTJ.summary, '첫 줄\n둘째 줄');
});

test('a typed \\n becomes a line break in every long text column', () => {
  let t = validTexts();
  t = withCell(t, 'questions', 0, 'question', 'q\\n1');
  t = withCell(t, 'characters', 0, 'prayer', 'p\\n1');
  t = withCell(t, 'characters', 0, 'person_why', 'w\\n1');
  t = withCell(t, 'characters', 0, 'verse_gist', 'g\\n1');
  t = withCell(t, 'temperaments', 0, 'missing', 'm\\n1');
  for (const col of ['text', 'activity', 'caution', 'question']) t = withCell(t, 'temp_pairs', 0, col, col + '\\n1');
  for (const col of ['text', 'activity']) t = withCell(t, 'team_types', 0, col, col + '\\n1');
  t = withCell(t, 'axis_comments', 0, 'comment', 'c\\n1');
  t = withCell(t, 'ground_rules', 0, 'placeholder', 'i\\n1');
  const { content: c, errors } = buildContent(t);
  assert.deepEqual(errors, []);
  assert.equal(c.QUESTIONS[0].q, 'q\n1');
  assert.equal(c.CHARACTERS.ISTJ.prayer, 'p\n1');
  assert.equal(c.CHARACTERS.ISTJ.personWhy, 'w\n1');
  assert.equal(c.CHARACTERS.ISTJ.verse.gist, 'g\n1');
  assert.equal(c.TEMPS.NF.missing, 'm\n1');
  assert.deepEqual(['text', 'activity', 'caution', 'question'].map(k => c.TEMP_PAIRS['NF-NF'][k]),
    ['text\n1', 'activity\n1', 'caution\n1', 'question\n1']);
  assert.equal(c.TEAM_TYPES.ARK.text, 'text\n1');
  assert.equal(c.TEAM_TYPES.ARK.activity, 'activity\n1');
  assert.equal(c.AXIS_COMMENTS.E, 'c\n1');
  assert.equal(c.RULES.intro, 'i\n1');
});
