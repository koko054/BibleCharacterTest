import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TYPES, scoreAnswers, parseType, cleanName, temperament, pairScore, grade, topMatches,
  pairKey, teamScore, teamType, missingTemps, axisCounts, axisComments,
  bestAndWorst, encodeTeam, decodeTeam, decodeTeamName, subType,
  RULE_KEYS, RULE_MAX, ROLE_MAX, decodeTeamRulesValue, decodeTeamSlots, encodeRules, decodeRules, appendChip
} from '../js/logic.js';
import { DEFAULT_SETTINGS } from '../js/content.js';

test('TYPES has the 16 MBTI types', () => {
  assert.equal(TYPES.length, 16);
  assert.equal(new Set(TYPES).size, 16);
});

const AXES4 = [['E', 'I'], ['S', 'N'], ['T', 'F'], ['J', 'P']];
// 축당 5문항, 선택지 0 = 첫 글자, 1 = 둘째 글자. weights[axis] 로 문항별 가중치 지정
function makeQs(weights = {}) {
  const qs = [];
  for (const [a, b] of AXES4) {
    const w = weights[a] || [1, 1, 1, 1, 1];
    for (let i = 0; i < 5; i++) qs.push({ axis: a + b, choices: [{ t: '', v: a, w: w[i] }, { t: '', v: b, w: w[i] }] });
  }
  return qs;
}
// 축별 글자 목록 → 선택지 번호 목록
const answersFor = (qs, perAxis) => qs.map((q, i) => q.choices.findIndex(c => c.v === perAxis[AXES4.findIndex(x => x[0] === q.choices[0].v)][i % 5]));

test('scoreAnswers: all first letters -> ESTJ with ratio 1', () => {
  const qs = makeQs();
  const r = scoreAnswers(qs.map(() => 0), qs);
  assert.deepEqual(r, { type: 'ESTJ', ratios: { EI: 1, SN: 1, TF: 1, JP: 1 } });
});

test('scoreAnswers: 3 vs 2 gives ratio 0.6', () => {
  const qs = makeQs();
  const ans = answersFor(qs, [['E', 'E', 'E', 'I', 'I'], ['N', 'N', 'N', 'N', 'N'], ['F', 'T', 'F', 'T', 'F'], ['P', 'P', 'J', 'P', 'P']]);
  const r = scoreAnswers(ans, qs);
  assert.equal(r.type, 'ENFP');
  assert.equal(r.ratios.EI, 0.6);
  assert.equal(r.ratios.SN, 0);
  assert.equal(r.ratios.JP, 0.2);
});

test('scoreAnswers: weighted tie follows the first question of that axis', () => {
  const qs = makeQs({ E: [1, 0.5, 0.5, 1, 1] });
  const rest = [['S', 'S', 'S', 'S', 'S'], ['T', 'T', 'T', 'T', 'T'], ['J', 'J', 'J', 'J', 'J']];
  const tie = scoreAnswers(answersFor(qs, [['I', 'E', 'E', 'E', 'I'], ...rest]), qs);
  assert.equal(tie.type, 'ISTJ');
  assert.equal(tie.ratios.EI, 0.5);
  const major = scoreAnswers(answersFor(qs, [['E', 'I', 'I', 'E', 'E'], ...rest]), qs);
  assert.equal(major.type, 'ESTJ');
  assert.equal(major.ratios.EI, 0.75);
});

test('scoreAnswers: four choices add their own weights per letter', () => {
  const four = { axis: 'EI', choices: [{ v: 'E', w: 2 }, { v: 'E', w: 1 }, { v: 'I', w: 1 }, { v: 'I', w: 2 }] };
  const two = l => ({ axis: l, choices: [{ v: l[0], w: 1 }, { v: l[1], w: 1 }] });
  const qs = [four, four, four, two('SN'), two('TF'), two('JP')];
  // E 강(2) + I 약(1) + I 약(1) → E 2 : I 2 동점 → 첫 문항 E
  let r = scoreAnswers([0, 2, 2, 0, 0, 0], qs);
  assert.equal(r.type, 'ESTJ');
  assert.equal(r.ratios.EI, 0.5);
  // I 강(2) + E 강(2) + I 약(1) → E 2 : I 3 → I, 비율 0.4
  r = scoreAnswers([3, 0, 2, 1, 1, 1], qs);
  assert.equal(r.type, 'INFP');
  assert.equal(r.ratios.EI, 0.4);
});

test('subType flips the closest axis within threshold', () => {
  assert.equal(subType('ENFP', { EI: 0.6, SN: 0.2, TF: 0.4, JP: 0.4 }, 0.6), 'INFP');
  assert.equal(subType('ENFP', { EI: 0.8, SN: 0.3, TF: 0.4, JP: 0.2 }, 0.6), 'ENTP');
  assert.equal(subType('ENFP', { EI: 0.8, SN: 0, TF: 0, JP: 0 }, 0.6), null);
  assert.equal(subType('ISTJ', { EI: 0.5, SN: 1, TF: 1, JP: 1 }, 0.6), 'ESTJ');
});

test('pairScore and grade use settings when given', () => {
  const s = { ...DEFAULT_SETTINGS, sn_same: 20, grade_1: 99 };
  assert.equal(pairScore('ENFP', 'INFJ', s), 104);
  assert.equal(grade(96, s), '찰떡궁합');
  assert.equal(teamScore(['ENFP', 'INFJ'], { ...DEFAULT_SETTINGS, team_max: 90 }), 90);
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

test('team link carries the team name', () => {
  const m = [{ name: '민수', type: 'ENFP' }, { name: '지연', type: 'ISTJ' }];
  const h = encodeTeam(m, '3조 & 사랑방, #1');
  assert.deepEqual(decodeTeam(h), m);
  assert.equal(decodeTeamName(h), '3조 & 사랑방, #1');
  assert.equal(decodeTeamName('#' + h), '3조 & 사랑방, #1');
});

test('team link without a name stays in the old format', () => {
  const m = [{ name: 'a', type: 'ENFP' }];
  assert.equal(encodeTeam(m), 'team=a:ENFP');
  assert.equal(encodeTeam(m, '  '), 'team=a:ENFP');
  assert.equal(decodeTeamName('team=a:ENFP'), '');
  assert.equal(decodeTeamName('team=a:ENFP&name=%E0%A4%A'), '');
});

test('cleanName trims, collapses spaces and caps at 12 chars', () => {
  assert.equal(cleanName('  김 도범 '), '김 도범');
  assert.equal(cleanName('a\n\nb'), 'a b');
  assert.equal(cleanName('가나다라마바사아자차카타파하'), '가나다라마바사아자차카타');
  assert.equal(cleanName(null), '');
  assert.equal(cleanName(undefined), '');
});

test('team link keeps name and members when rules are appended', () => {
  const m = [{ name: '도범', type: 'ENFP' }, { name: 'a&b', type: 'ISTJ' }];
  const h = encodeTeam(m, '3조 & 사랑방, #1', 'zAbC-_');
  assert.deepEqual(decodeTeam(h), m);
  assert.equal(decodeTeamName(h), '3조 & 사랑방, #1');
  assert.equal(decodeTeamRulesValue('#' + h), 'zAbC-_');
  assert.equal(decodeTeamRulesValue(encodeTeam(m, '3조')), '');
  assert.equal(encodeTeam(m, '', ''), encodeTeam(m));
});

test('rules round-trip through compression and drop empty fields', async () => {
  const r = { goal: '1년 동안 끝까지 함께하기', meet: '', own: '칭찬\n밥', roles: ['간식', ''] };
  const v = await encodeRules(r);
  assert.match(v, /^[zu][A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeRules(v), { v: 1, goal: r.goal, own: r.own, roles: ['간식', ''] });
  assert.equal(await encodeRules({ goal: ' ', roles: ['', ''] }), '');
});

test('compressed rules are shorter than plain encoding for long text', async () => {
  const long = Object.fromEntries(RULE_KEYS.map(k => [k, '나눔에서 들은 이야기는 조 밖에서 하지 않기\n'.repeat(3)]));
  assert.ok((await encodeRules(long)).length < encodeURIComponent(JSON.stringify(long)).length / 2);
});

test('decodeRules returns null for broken values and clamps lengths', async () => {
  assert.equal(await decodeRules('zNOT_VALID'), null);
  assert.equal(await decodeRules('q123'), null);
  assert.equal(await decodeRules(''), null);
  const v = await encodeRules({ goal: '가'.repeat(500), roles: ['나'.repeat(99)] });
  const d = await decodeRules(v);
  assert.equal(d.goal.length, RULE_MAX);
  assert.equal(d.roles[0].length, ROLE_MAX);
});

test('appendChip adds once, on a new line, within max', () => {
  assert.equal(appendChip('', '간식'), '간식');
  assert.equal(appendChip('간식', '찬양'), '간식\n찬양');
  assert.equal(appendChip('간식\n찬양', '찬양'), '간식\n찬양');
  assert.equal(appendChip('가'.repeat(199), '나나'), '가'.repeat(199));
});

test('appendChip with a comma separator for one-line fields dedupes and keeps words apart', () => {
  assert.equal(appendChip('', '리더', 40, ', '), '리더');
  assert.equal(appendChip('리더', '간식', 40, ', '), '리더, 간식');
  assert.equal(appendChip('리더, 간식', '간식', 40, ', '), '리더, 간식');
  assert.equal(appendChip('리더,간식 ', '리더', 40, ', '), '리더,간식 ');
});

test('decodeTeamSlots keeps a null where a member could not be read, so roles stay aligned', () => {
  assert.deepEqual(decodeTeamSlots('team=a:XXXX,b:ISTJ,%E0%A4%A:ENFP,c:INTP'),
    [null, { name: 'b', type: 'ISTJ' }, null, { name: 'c', type: 'INTP' }]);
  assert.deepEqual(decodeTeamSlots('garbage'), []);
  assert.deepEqual(decodeTeam('team=a:XXXX,b:ISTJ'), [{ name: 'b', type: 'ISTJ' }]);
});

test('lengths count like the browser maxlength (UTF-16), never splitting an emoji', async () => {
  assert.equal(appendChip('가'.repeat(198), '🙏'), '가'.repeat(198));
  assert.equal(appendChip('가'.repeat(197), '🙏'), '가'.repeat(197) + '\n🙏');
  const d = await decodeRules(await encodeRules({ goal: '가'.repeat(199) + '🙏🙏', roles: ['🙏'.repeat(30)] }));
  assert.equal(d.goal, '가'.repeat(199));
  assert.ok(d.goal.length <= RULE_MAX);
  assert.equal(d.roles[0], '🙏'.repeat(20));
});
