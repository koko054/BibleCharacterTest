// content/*.csv 를 읽어 화면에서 쓰는 데이터로 조립하고 검증한다. 브라우저와 테스트가 함께 쓴다.

export const CONTENT_FILES = ['questions', 'characters', 'temperaments', 'temp_pairs', 'team_types', 'axis_comments', 'settings', 'ground_rules'];

export const DEFAULT_SETTINGS = {
  pair_base: 72, sn_same: 10, tf_same: 5, ei_diff: 5, jp_same: 4, jp_diff: 2, same_type: 89,
  grade_1: 93, grade_2: 87, grade_3: 81,
  team_diversity_bonus: 1.5, team_min: 70, team_max: 99,
  sub_threshold: 0.6
};

const TYPES = ['ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP',
  'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'];
const TEMP_CODES = ['NF', 'NT', 'SJ', 'SP'];
const TEMP_PAIR_KEYS = [];
for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) TEMP_PAIR_KEYS.push(`${TEMP_CODES[i]}-${TEMP_CODES[j]}`);
const TEAM_CODES = ['ARK', 'BALANCE', 'NF', 'NT', 'SJ', 'SP'];
const LETTERS = 'EISNTFJP'.split('');
// 그라운드 룰 항목 (화면 순서). intro 는 맨 위 설명 문단
const RULE_FIELDS = ['goal', 'meet', 'roles', 'secret', 'prayer', 'disagree', 'hurt', 'absent', 'own'];
const AXIS_OF = { E: 'E/I', I: 'E/I', S: 'S/N', N: 'S/N', T: 'T/F', F: 'T/F', J: 'J/P', P: 'J/P' };

// 긴 글 칸에 적은 \n (역슬래시+n) 은 줄바꿈으로 바꾼다. 셀 안의 실제 줄바꿈은 그대로 둔다
const br = s => String(s).replace(/\\n/g, '\n');

/* ---------- CSV ---------- */
function splitRecords(text) {
  const records = [];
  // line 은 엑셀에서 보이는 행 번호 (칸 안의 줄바꿈은 행을 늘리지 않음)
  let field = '', record = [], inQuotes = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      record.push(field); field = '';
    } else if (ch === '\r') {
      // CRLF 의 \r 은 무시
    } else if (ch === '\n') {
      record.push(field); records.push({ line: records.length + 1, values: record });
      field = ''; record = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || record.length) { record.push(field); records.push({ line: records.length + 1, values: record }); }
  return records;
}

export function parseCSV(text) {
  const records = splitRecords(String(text || ''))
    .map(r => ({ line: r.line, values: r.values.map(v => v.replace(/\r/g, '').trim()) }))
    .filter(r => r.values.some(v => v !== '') && !r.values[0].startsWith('#'));
  if (!records.length) return { header: [], rows: [] };
  const header = records[0].values.slice();
  while (header.length && header[header.length - 1] === '') header.pop();
  const rows = records.slice(1).map(r => {
    const cells = {};
    header.forEach((h, i) => { cells[h] = r.values[i] ?? ''; });
    return { line: r.line, cells };
  });
  return { header, rows };
}

/* ---------- 조립 + 검증 ---------- */
function makeReader(file, text, errors, columns) {
  const { header, rows } = parseCSV(text);
  const missing = columns.filter(c => !header.includes(c));
  if (missing.length) {
    errors.push(`content/${file}.csv: 첫 줄(제목 줄)에 ${missing.join(', ')} 칸이 없어요`);
    return null;
  }
  const where = row => `content/${file}.csv ${row.line}번째 줄`;
  const need = (row, cols) => {
    const empty = cols.filter(c => !row.cells[c]);
    if (empty.length) { errors.push(`${where(row)}: ${empty.join(', ')} 칸이 비어 있어요`); return false; }
    return true;
  };
  return { rows, where, need };
}

function keyed(file, reader, keyCol, validKeys, errors, build) {
  const out = {};
  if (!reader) return out;
  for (const row of reader.rows) {
    const key = row.cells[keyCol].toUpperCase();
    if (!validKeys.includes(key)) {
      errors.push(`${reader.where(row)}: ${keyCol} 값 '${row.cells[keyCol]}'은(는) 쓸 수 없어요 (가능한 값: ${validKeys.join(', ')})`);
      continue;
    }
    if (out[key]) { errors.push(`${reader.where(row)}: ${key}가 두 번 나와요`); continue; }
    const v = build(row);
    if (v) out[key] = v;
  }
  for (const k of validKeys) {
    if (!out[k] && !reader.rows.some(r => r.cells[keyCol].toUpperCase() === k)) {
      errors.push(`content/${file}.csv: ${k} 줄이 없어요`);
    }
  }
  return out;
}

export function buildContent(texts) {
  const errors = [];
  for (const f of CONTENT_FILES) {
    if (typeof texts[f] !== 'string') errors.push(`content/${f}.csv 파일이 없어요`);
  }
  const read = (file, cols) => {
    if (typeof texts[file] !== 'string') return null;
    if (texts[file].includes('\uFFFD')) {
      errors.push(`content/${file}.csv: 한글이 깨졌어요. 엑셀에서 'CSV UTF-8(쉼표로 분리)' 형식으로 다시 저장해 주세요`);
      return null;
    }
    return makeReader(file, texts[file], errors, cols);
  };

  // questions: 선택지 c1~c4 (c1, c2 필수, c3, c4 는 선택). 선택지마다 글자와 가중치
  const QUESTIONS = [];
  const qCols = ['emoji', 'question', 'c1_text', 'c1_letter', 'c1_weight', 'c2_text', 'c2_letter', 'c2_weight'];
  const qr = read('questions', qCols);
  if (qr) {
    const before = errors.length;
    for (const row of qr.rows) {
      if (!qr.need(row, ['emoji', 'question', 'c1_text', 'c1_letter', 'c2_text', 'c2_letter'])) continue;
      const cell = k => (row.cells[k] || '').trim();
      const choices = [];
      let bad = false;
      for (let n = 1; n <= 4 && !bad; n++) {
        const t = cell(`c${n}_text`), l = cell(`c${n}_letter`).toUpperCase(), wRaw = cell(`c${n}_weight`);
        if (!t) {
          if (l || wRaw) { errors.push(`${qr.where(row)}: c${n}_text 칸이 비어 있어요 (선택지를 지우려면 c${n}_letter, c${n}_weight 칸도 비워 주세요)`); bad = true; }
          continue;
        }
        if (!l) { errors.push(`${qr.where(row)}: c${n}_letter 칸이 비어 있어요`); bad = true; continue; }
        const w = wRaw === '' ? 1 : Number(wRaw);
        if (!Number.isFinite(w) || w <= 0) {
          errors.push(`${qr.where(row)}: c${n}_weight는 0보다 큰 숫자여야 해요 (지금 값: ${wRaw})`); bad = true; continue;
        }
        choices.push({ t, v: l, w });
      }
      if (bad) continue;
      const axes = new Set(choices.map(c => AXIS_OF[c.v]));
      if (axes.has(undefined) || axes.size !== 1) {
        errors.push(`${qr.where(row)}: 선택지 글자(${choices.map(c => c.v).join(', ')})는 모두 같은 축이어야 해요 (E/I, S/N, T/F, J/P 중 하나)`);
        continue;
      }
      const axis = [...axes][0];
      const [x, y] = axis.split('/');
      if (!choices.some(c => c.v === x) || !choices.some(c => c.v === y)) {
        errors.push(`${qr.where(row)}: 선택지에 ${x}와 ${y}가 둘 다 한 번 이상 있어야 해요`);
        continue;
      }
      QUESTIONS.push({ emo: cell('emoji'), q: br(cell('question')), axis: x + y, choices });
    }
    // 행 오류가 있으면 먼저 그것부터 고치게 하고, 축 검사는 건너뛴다
    if (errors.length === before) for (const axis of ['E/I', 'S/N', 'T/F', 'J/P']) {
      if (!QUESTIONS.some(q => q.axis === axis.replace('/', ''))) errors.push(`content/questions.csv: ${axis} 축 문항이 하나도 없어요`);
    }
  }

  // characters
  const cCols = ['type', 'animal', 'emoji', 'title', 'color', 'summary', 'shine1', 'shine2', 'shine3', 'role1', 'role2', 'role3',
    'prayer', 'ask1', 'ask2', 'person', 'person_why', 'reading', 'verse_ref', 'verse_gist'];
  const cr = read('characters', cCols);
  const CHARACTERS = keyed('characters', cr, 'type', TYPES, errors, row => {
    if (!cr.need(row, cCols.filter(c => c !== 'role3'))) return null;
    const x = row.cells;
    if (/["“”]/.test(x.verse_gist)) {
      errors.push(`${cr.where(row)}: verse_gist는 따옴표 없이 우리 말 요약으로 써 주세요`);
      return null;
    }
    return {
      animal: x.animal, emoji: x.emoji, title: x.title, color: x.color, summary: br(x.summary),
      shine: [x.shine1, x.shine2, x.shine3], roles: [x.role1, x.role2, x.role3].filter(Boolean),
      prayer: br(x.prayer), askMe: [x.ask1, x.ask2],
      person: x.person, personWhy: br(x.person_why), reading: x.reading, verse: { ref: x.verse_ref, gist: br(x.verse_gist) }
    };
  });

  // temperaments
  const tCols = ['code', 'name', 'emoji', 'color', 'missing'];
  const tr = read('temperaments', tCols);
  const TEMPS = keyed('temperaments', tr, 'code', TEMP_CODES, errors, row =>
    tr.need(row, tCols) ? { name: row.cells.name, emoji: row.cells.emoji, color: row.cells.color, missing: br(row.cells.missing) } : null);

  // temp_pairs
  const pCols = ['pair', 'nick', 'text', 'activity', 'caution', 'question'];
  const pr = read('temp_pairs', pCols);
  const TEMP_PAIRS = keyed('temp_pairs', pr, 'pair', TEMP_PAIR_KEYS, errors, row =>
    pr.need(row, pCols) ? { nick: row.cells.nick, text: br(row.cells.text), activity: br(row.cells.activity), caution: br(row.cells.caution), question: br(row.cells.question) } : null);

  // team_types
  const yCols = ['code', 'name', 'emoji', 'tag', 'text', 'activity'];
  const yr = read('team_types', yCols);
  const TEAM_TYPES = keyed('team_types', yr, 'code', TEAM_CODES, errors, row =>
    yr.need(row, yCols) ? { name: row.cells.name, emoji: row.cells.emoji, tag: row.cells.tag, text: br(row.cells.text), activity: br(row.cells.activity) } : null);

  // axis_comments
  const ar = read('axis_comments', ['letter', 'comment']);
  const AXIS_COMMENTS = keyed('axis_comments', ar, 'letter', LETTERS, errors, row =>
    ar.need(row, ['letter', 'comment']) ? br(row.cells.comment) : null);

  // settings
  const SETTINGS = { ...DEFAULT_SETTINGS };
  const sr = read('settings', ['key', 'value']);
  if (sr) {
    for (const row of sr.rows) {
      const key = row.cells.key;
      if (!(key in DEFAULT_SETTINGS)) {
        errors.push(`${sr.where(row)}: '${key}'는 모르는 설정 이름이에요 (content/README.md 참고)`);
        continue;
      }
      const v = Number(row.cells.value);
      if (row.cells.value === '' || !Number.isFinite(v)) {
        errors.push(`${sr.where(row)}: ${key} 값은 숫자여야 해요 (지금 값: ${row.cells.value})`);
        continue;
      }
      if (key === 'sub_threshold' && (v < 0.5 || v > 1)) {
        errors.push(`${sr.where(row)}: sub_threshold는 0.5에서 1 사이 소수로 써 주세요 (60%는 0.6, 지금 값: ${row.cells.value})`);
        continue;
      }
      SETTINGS[key] = v;
    }
  }

  // ground_rules: key 는 소문자 그대로, chips 는 | 로 나눔
  const RULES = { intro: '', fields: [] };
  const gr = read('ground_rules', ['key', 'emoji', 'title', 'placeholder', 'chips']);
  if (gr) {
    const valid = ['intro', ...RULE_FIELDS];
    const seen = {};
    for (const row of gr.rows) {
      const key = row.cells.key;
      if (!valid.includes(key)) {
        errors.push(`${gr.where(row)}: key 값 '${key}'은(는) 쓸 수 없어요 (가능한 값: ${valid.join(', ')})`);
        continue;
      }
      if (seen[key]) { errors.push(`${gr.where(row)}: ${key}가 두 번 나와요`); continue; }
      seen[key] = true;
      if (key === 'intro') { if (gr.need(row, ['placeholder'])) RULES.intro = br(row.cells.placeholder); continue; }
      if (!gr.need(row, ['emoji', 'title'])) continue;
      seen[key] = {
        key, emoji: row.cells.emoji, title: row.cells.title, placeholder: row.cells.placeholder,
        chips: row.cells.chips.split('|').map(c => c.trim()).filter(Boolean)
      };
    }
    for (const k of valid) if (!seen[k]) errors.push(`content/ground_rules.csv: ${k} 줄이 없어요`);
    RULES.fields = RULE_FIELDS.map(k => seen[k]).filter(f => f && typeof f === 'object');
  }

  return { content: { QUESTIONS, CHARACTERS, TEMPS, TEMP_PAIRS, TEAM_TYPES, AXIS_COMMENTS, SETTINGS, RULES }, errors };
}

/* ---------- 구글 시트 소스 ---------- */
// content/sources.csv: file,url. url 이 있는 파일은 구글 시트(웹에 게시한 CSV)에서 읽는다.
export function parseSources(text) {
  const urls = {}, errors = [];
  if (typeof text !== 'string') return { urls, errors };
  const { rows } = parseCSV(text);
  for (const row of rows) {
    const file = (row.cells.file || '').trim(), url = (row.cells.url || '').trim();
    const where = `content/sources.csv ${row.line}번째 줄`;
    if (!CONTENT_FILES.includes(file)) {
      errors.push(`${where}: file 값 '${file}'은(는) 쓸 수 없어요 (가능한 값: ${CONTENT_FILES.join(', ')})`);
      continue;
    }
    if (!url) continue;
    if (!/^https:\/\//.test(url)) {
      errors.push(`${where}: url은 https:// 로 시작하는 주소여야 해요`);
      continue;
    }
    urls[file] = url;
  }
  return { urls, errors };
}

// 시트 내용이 온전하면 시트를, 아니면 저장소 파일 전체를 쓴다 (섞지 않음)
// sheetTexts: 시트에서 읽은 파일들 (시트 설정이 없으면 null), failed: 못 읽은 파일 이름들
export function chooseContent(localTexts, sheetTexts, failed = []) {
  const local = buildContent(localTexts);
  if (!sheetTexts) {
    return { content: local.content, source: 'local', sheetErrors: [], localErrors: local.errors };
  }
  const sheetErrors = failed.map(f => `content/${f}.csv: 구글 시트 주소에서 불러오지 못했어요 (웹에 게시했는지, 주소가 맞는지 확인)`);
  if (!sheetErrors.length) {
    const sheet = buildContent({ ...localTexts, ...sheetTexts });
    if (!sheet.errors.length) {
      return { content: sheet.content, source: 'sheet', sheetErrors: [], localErrors: [] };
    }
    sheetErrors.push(...sheet.errors);
  }
  return { content: local.content, source: 'local', sheetErrors, localErrors: local.errors };
}
