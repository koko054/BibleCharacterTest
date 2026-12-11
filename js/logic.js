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
// 그라운드 룰이 있으면 &rules=<encodeRules 값> 이 뒤에 붙는다 (base64url 이라 추가 인코딩 없음)
export function encodeTeam(members, teamName = '', rulesValue = '') {
  const base = 'team=' + members.map(m => `${encodeURIComponent(m.name)}:${m.type}`).join(',');
  const t = String(teamName || '').trim();
  const named = t ? `${base}&name=${encodeURIComponent(t)}` : base;
  return rulesValue ? `${named}&rules=${rulesValue}` : named;
}

// 링크 뒤의 &key=값 하나를 꺼낸다 (값은 다음 & 전까지)
function hashParam(hash, key) {
  const s = String(hash || '').replace(/^#/, '');
  if (!s.startsWith('team=')) return null;
  const k = s.indexOf(`&${key}=`);
  if (k < 0) return null;
  const rest = s.slice(k + key.length + 2);
  const end = rest.indexOf('&');
  return end < 0 ? rest : rest.slice(0, end);
}

export function decodeTeamName(hash) {
  const v = hashParam(hash, 'name');
  if (v === null) return '';
  try { return decodeURIComponent(v).trim(); } catch { return ''; }
}

export function decodeTeamRulesValue(hash) {
  return hashParam(hash, 'rules') || '';
}

/* ---------- 그라운드 룰 (조 링크의 &rules=) ---------- */
// 값 = 'z' + base64url(deflate-raw(UTF-8 JSON)), 압축을 못 하는 브라우저면 'u' + base64url(UTF-8 JSON)
export const RULE_KEYS = ['goal', 'meet', 'secret', 'prayer', 'disagree', 'hurt', 'absent', 'own'];
export const RULE_MAX = 200;
export const ROLE_MAX = 40;

// 글자 수는 입력칸 maxlength 와 같은 방식(UTF-16)으로 센다. 이모지를 반으로 자르지 않음
const clip = (s, max) => {
  let t = String(s ?? '').slice(0, max);
  if (/[\uD800-\uDBFF]$/.test(t)) t = t.slice(0, -1);
  return t;
};

function cleanRules(r) {
  const out = { v: 1 };
  for (const k of RULE_KEYS) {
    const v = clip(r?.[k], RULE_MAX);
    if (v.trim()) out[k] = v;
  }
  const roles = Array.isArray(r?.roles) ? r.roles.map(x => clip(typeof x === 'string' ? x : '', ROLE_MAX)) : [];
  if (roles.some(x => x.trim())) out.roles = roles;
  return out;
}

const toB64url = bytes => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = s => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};
const pipe = async (bytes, stream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function encodeRules(rules) {
  const clean = cleanRules(rules);
  if (Object.keys(clean).length === 1) return '';
  const bytes = new TextEncoder().encode(JSON.stringify(clean));
  if (typeof CompressionStream === 'undefined') return 'u' + toB64url(bytes);
  return 'z' + toB64url(await pipe(bytes, new CompressionStream('deflate-raw')));
}

export async function decodeRules(value) {
  try {
    const s = String(value || '');
    if (!/^[zu][A-Za-z0-9_-]+$/.test(s)) return null;
    let bytes = fromB64url(s.slice(1));
    if (s[0] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    const obj = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    return cleanRules(obj);
  } catch {
    return null;
  }
}

// 추천 문구를 칸 끝에 붙인다. 이미 있으면 그대로, 최대 길이를 넘기면 붙이지 않음
// sep: 여러 줄 칸은 줄바꿈, 한 줄 칸(역할)은 ', ' (한 줄 입력칸은 줄바꿈을 지워 버림)
export function appendChip(text, chip, max = RULE_MAX, sep = '\n') {
  const t = String(text ?? '');
  if (t.split(sep.trim() || '\n').some(part => part.trim() === chip)) return t;
  const next = t.trim() ? `${t.replace(/\s+$/, '')}${sep}${chip}` : chip;
  return next.length > max ? t : next;
}

// 링크의 조원 칸을 순서대로 읽는다. 못 읽은 칸은 null 로 남겨, 역할(rules.roles)과 순서가 어긋나지 않게 한다
export function decodeTeamSlots(hash) {
  const s = String(hash || '').replace(/^#/, '');
  if (!s.startsWith('team=')) return [];
  const body = s.slice(5).split('&')[0];
  if (!body) return [];
  return body.split(',').map(part => {
    const k = part.lastIndexOf(':');
    if (k < 0) return null;
    const type = parseType(part.slice(k + 1));
    if (!type) return null;
    try { return { name: decodeURIComponent(part.slice(0, k)), type }; } catch { return null; }
  });
}

export function decodeTeam(hash) {
  return decodeTeamSlots(hash).filter(Boolean);
}
