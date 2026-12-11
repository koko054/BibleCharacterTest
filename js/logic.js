// 순수 계산 로직: 채점, 궁합 점수, 조 유형 판정, 조 링크 인코딩
import { DEFAULT_SETTINGS } from './content.js';

export const TYPES = [
  'ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP',
  'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'
];
const AXES = [['E', 'I'], ['S', 'N'], ['T', 'F'], ['J', 'P']];
export const TEMP_ORDER = ['NF', 'NT', 'SJ', 'SP'];

const AXIS_KEYS = ['EI', 'SN', 'TF', 'JP'];

// answers[i] = i번째 문항에서 고른 선택지 번호(0부터). 축마다 고른 선택지의 가중치를 글자별로 더해
// 큰 쪽이 결과, 동점이면 그 축 첫 문항에서 고른 글자. 비율 = 첫 글자 합 / 전체 합
export function scoreAnswers(answers, questions) {
  let type = '';
  const ratios = {};
  AXES.forEach(([a, b], k) => {
    let wa = 0, wb = 0, first = null;
    questions.forEach((q, i) => {
      if (q.axis !== a + b) return;
      const c = q.choices[answers[i]];
      if (!c) return;
      if (first === null) first = c.v;
      if (c.v === a) wa += c.w; else if (c.v === b) wb += c.w;
    });
    const total = wa + wb;
    ratios[AXIS_KEYS[k]] = total ? wa / total : 0.5;
    type += wa > wb ? a : wb > wa ? b : (first || a);
  });
  return { type, ratios };
}

// 다수 쪽 비율이 threshold 이하인 축 중 가장 아슬아슬한 축 하나를 뒤집은 유형
export function subType(type, ratios, threshold) {
  let best = -1, bestMajor = Infinity;
  AXIS_KEYS.forEach((key, k) => {
    const r = ratios[key];
    if (typeof r !== 'number') return;
    const major = Math.max(r, 1 - r);
    if (major <= threshold && major < bestMajor) { best = k; bestMajor = major; }
  });
  if (best < 0) return null;
  const [a, b] = AXES[best];
  const flipped = type[best] === a ? b : a;
  return type.slice(0, best) + flipped + type.slice(best + 1);
}

// 테스터 이름: 앞뒤 공백·줄바꿈 정리, 최대 12자
export const NAME_MAX = 12;
export function cleanName(s) {
  return [...String(s ?? '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
}

export function parseType(s) {
  if (!s) return null;
  const t = String(s).trim().toUpperCase();
  return TYPES.includes(t) ? t : null;
}

export function temperament(type) {
  return type[1] === 'N' ? 'N' + type[2] : 'S' + type[3];
}

export function pairScore(a, b, s = DEFAULT_SETTINGS) {
  if (a === b) return s.same_type;
  let score = s.pair_base;
  if (a[1] === b[1]) score += s.sn_same;
  if (a[2] === b[2]) score += s.tf_same;
  if (a[0] !== b[0]) score += s.ei_diff;
  score += a[3] === b[3] ? s.jp_same : s.jp_diff;
  return score;
}

export function grade(score, s = DEFAULT_SETTINGS) {
  if (score >= s.grade_1) return '천생연분';
  if (score >= s.grade_2) return '찰떡궁합';
  if (score >= s.grade_3) return '환상의 콤비';
  return '티격태격 성장형';
}

export function topMatches(type, n = 2, s = DEFAULT_SETTINGS) {
  return TYPES.filter(t => t !== type)
    .sort((x, y) => pairScore(type, y, s) - pairScore(type, x, s) || x.localeCompare(y))
    .slice(0, n);
}

export function pairKey(t1, t2) {
  return [t1, t2].sort().join('-');
}

function eachPair(list, fn) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) fn(i, j);
}

export function teamScore(types, s = DEFAULT_SETTINGS) {
  if (types.length < 2) return null;
  let sum = 0, n = 0;
  eachPair(types, (i, j) => { sum += pairScore(types[i], types[j], s); n++; });
  const distinct = new Set(types.map(temperament)).size;
  return Math.max(s.team_min, Math.min(s.team_max, Math.round(sum / n + (distinct - 2) * s.team_diversity_bonus)));
}

function tempCounts(types) {
  const c = { NF: 0, NT: 0, SJ: 0, SP: 0 };
  for (const t of types) c[temperament(t)]++;
  return c;
}

export function teamType(types) {
  const c = tempCounts(types);
  const major = TEMP_ORDER.find(k => c[k] * 2 > types.length);
  if (major) return major;
  if (TEMP_ORDER.every(k => c[k] > 0)) return 'ARK';
  return 'BALANCE';
}

export function missingTemps(types) {
  const c = tempCounts(types);
  return TEMP_ORDER.filter(k => c[k] === 0);
}

export function axisCounts(types) {
  const c = { E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 };
  for (const t of types) for (const l of t) c[l]++;
  return c;
}

export function axisComments(types) {
  if (types.length < 3) return [];
  const c = axisCounts(types);
  const allowedOutliers = types.length >= 5 ? 1 : 0;
  const out = [];
  for (const [a, b] of AXES) {
    if (Math.min(c[a], c[b]) <= allowedOutliers) out.push(c[a] >= c[b] ? a : b);
  }
  return out;
}

export function bestAndWorst(members, s = DEFAULT_SETTINGS) {
  if (members.length < 2) return null;
  let best = null, worst = null;
  eachPair(members, (i, j) => {
    const sc = pairScore(members[i].type, members[j].type, s);
    if (!best || sc > best[2]) best = [i, j, sc];
    if (!worst || sc < worst[2]) worst = [i, j, sc];
  });
  return { best, worst };
}

// 링크 형식: team=이름:유형,이름:유형[&name=조이름] (조 이름이 없으면 예전 형식 그대로)
export function encodeTeam(members, teamName = '') {
  const base = 'team=' + members.map(m => `${encodeURIComponent(m.name)}:${m.type}`).join(',');
  const t = String(teamName || '').trim();
  return t ? `${base}&name=${encodeURIComponent(t)}` : base;
}

export function decodeTeamName(hash) {
  const s = String(hash || '').replace(/^#/, '');
  const k = s.indexOf('&name=');
  if (!s.startsWith('team=') || k < 0) return '';
  try { return decodeURIComponent(s.slice(k + 6)).trim(); } catch { return ''; }
}

export function decodeTeam(hash) {
  const s = String(hash || '').replace(/^#/, '');
  if (!s.startsWith('team=')) return [];
  const body = s.slice(5).split('&')[0];
  if (!body) return [];
  const out = [];
  for (const part of body.split(',')) {
    const k = part.lastIndexOf(':');
    if (k < 0) continue;
    const type = parseType(part.slice(k + 1));
    if (!type) continue;
    let name;
    try { name = decodeURIComponent(part.slice(0, k)); } catch { continue; }
    out.push({ name, type });
  }
  return out;
}
