// 순수 계산 로직: 채점, 궁합 점수, 조 유형 판정, 조 링크 인코딩

export const TYPES = [
  'ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP',
  'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'
];
const AXES = [['E', 'I'], ['S', 'N'], ['T', 'F'], ['J', 'P']];
export const TEMP_ORDER = ['NF', 'NT', 'SJ', 'SP'];

export function scoreAnswers(answers) {
  const n = {};
  for (const l of answers) n[l] = (n[l] || 0) + 1;
  return AXES.map(([a, b]) => ((n[a] || 0) >= (n[b] || 0) ? a : b)).join('');
}

export function parseType(s) {
  if (!s) return null;
  const t = String(s).trim().toUpperCase();
  return TYPES.includes(t) ? t : null;
}

export function temperament(type) {
  return type[1] === 'N' ? 'N' + type[2] : 'S' + type[3];
}

export function pairScore(a, b) {
  if (a === b) return 89;
  let s = 72;
  if (a[1] === b[1]) s += 10;
  if (a[2] === b[2]) s += 5;
  if (a[0] !== b[0]) s += 5;
  s += a[3] === b[3] ? 4 : 2;
  return s;
}

export function grade(score) {
  if (score >= 93) return '천생연분';
  if (score >= 87) return '찰떡궁합';
  if (score >= 81) return '환상의 콤비';
  return '티격태격 성장형';
}

export function topMatches(type, n = 2) {
  return TYPES.filter(t => t !== type)
    .sort((x, y) => pairScore(type, y) - pairScore(type, x) || x.localeCompare(y))
    .slice(0, n);
}

export function pairKey(t1, t2) {
  return [t1, t2].sort().join('-');
}

function eachPair(list, fn) {
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) fn(i, j);
}

export function teamScore(types) {
  if (types.length < 2) return null;
  let sum = 0, n = 0;
  eachPair(types, (i, j) => { sum += pairScore(types[i], types[j]); n++; });
  const distinct = new Set(types.map(temperament)).size;
  return Math.max(70, Math.min(99, Math.round(sum / n + (distinct - 2) * 1.5)));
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

export function bestAndWorst(members) {
  if (members.length < 2) return null;
  let best = null, worst = null;
  eachPair(members, (i, j) => {
    const s = pairScore(members[i].type, members[j].type);
    if (!best || s > best[2]) best = [i, j, s];
    if (!worst || s < worst[2]) worst = [i, j, s];
  });
  return { best, worst };
}

export function encodeTeam(members) {
  return 'team=' + members.map(m => `${encodeURIComponent(m.name)}:${m.type}`).join(',');
}

export function decodeTeam(hash) {
  const s = String(hash || '').replace(/^#/, '');
  if (!s.startsWith('team=')) return [];
  const body = s.slice(5);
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
