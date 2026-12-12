import {
  TYPES, TEMP_ORDER, scoreAnswers, parseType, temperament, pairScore, grade, topMatches,
  pairKey, teamScore, teamType, missingTemps, axisCounts, axisComments, bestAndWorst,
  encodeTeam, decodeTeamSlots, decodeTeamName, subType, cleanName,
  RULE_KEYS, RULE_MAX, ROLE_MAX, decodeTeamRulesValue, encodeRules, decodeRules, appendChip
} from './logic.js';
import { CONTENT_FILES, parseSources, chooseContent } from './content.js';
import { mountRoulette } from './roulette.js';

// content/*.csv 에서 불러와 채워지는 데이터
let QUESTIONS, CHARACTERS, TEMPS, TEMP_PAIRS, TEAM_TYPES, AXIS_COMMENTS, SETTINGS, RULES;

const MAX_MEMBERS = 12;
const STORE_KEY = 'bct.mine';
const RATIO_KEY = 'bct.ratios';
const NAME_KEY = 'bct.name';
const AXIS_LABELS = [['EI', 'E', 'I', '외향', '내향'], ['SN', 'S', 'N', '현실', '상상'], ['TF', 'T', 'F', '논리', '감성'], ['JP', 'J', 'P', '계획', '즉흥']];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let answers = [];
let cur = 0;
let members = [];
let roulette = null;   // 시작 화면 동물 룰렛
let step = 1;          // 우리 조 화면의 현재 단계 (1 궁합, 2 알아가기, 3 약속 정하기, 4 약속 카드)
let teamReady = false; // 캐릭터를 고른 조원이 2명 이상인지
let rules = {};        // 그라운드 룰 (RULE_KEYS). 역할은 조원 객체의 role 에
let ownExtras = [];    // '우리 조만의 규칙' 추천에 덧붙일 주의보·추천 활동

function getMine() {
  try { return parseType(localStorage.getItem(STORE_KEY)); } catch { return null; }
}
function setMine(t, ratios) {
  try {
    localStorage.setItem(STORE_KEY, t);
    localStorage.setItem(RATIO_KEY, JSON.stringify(ratios));
  } catch { /* 저장 못 해도 동작에는 문제 없음 */ }
}
function getName() {
  try { return cleanName(localStorage.getItem(NAME_KEY)); } catch { return ''; }
}
function setName(n) {
  try { localStorage.setItem(NAME_KEY, n); } catch { /* 저장 못 해도 동작에는 문제 없음 */ }
}
// 결과 링크: ?type=ENFP&name=이름 (이름이 없으면 type 만)
function resultUrl(type, name) {
  return `${baseUrl()}?type=${type}${name ? `&name=${encodeURIComponent(name)}` : ''}`;
}

function getRatios() {
  try {
    const r = JSON.parse(localStorage.getItem(RATIO_KEY));
    return r && AXIS_LABELS.every(([k]) => typeof r[k] === 'number') ? r : null;
  } catch { return null; }
}

function show(id) {
  document.querySelectorAll('.screen').forEach(s => { s.hidden = s.id !== id; });
  window.scrollTo(0, 0);
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 1800);
}

function baseUrl() { return location.origin + location.pathname; }

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    $('copybox-input').value = text;
    $('copybox').hidden = false;
    $('copybox-input').select();
  }
}

// 휴대폰이고 이미지 파일 공유가 되면, 내려받기 대신 시스템 공유 창으로 보낸다
// (아이폰은 내려받은 파일이 파일 앱으로 가서 찾기 어렵다. 공유 창의 「이미지 저장」은 사진첩으로 간다)
const SHARE_IMAGES = (() => {
  try {
    return window.matchMedia('(pointer: coarse)').matches && !!navigator.canShare
      && navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.png', { type: 'image/png' })] });
  } catch { return false; }
})();

function renderCanvas(el) {
  return window.html2canvas(el, {
    backgroundColor: '#DCEEFF', scale: 2, useCORS: true,
    onclone: doc => {
      // html2canvas 는 복사본을 그리는데, 거기서 도장 애니메이션이 처음부터 다시 시작돼
      // 기울고 흐린 중간 모습이 찍힘 → 애니메이션을 끔.
      // 또 번짐 없는 그림자(4px 4px 0)를 카드 안쪽에 검은 판으로 잘못 그림 → 그림자를 끔.
      const st = doc.createElement('style');
      st.textContent = '.stamp { animation: none !important; } '
        + '#result-capture, #result-capture *, #team-capture, #team-capture *, #rules-capture, #rules-capture * { box-shadow: none !important; }';
      doc.head.appendChild(st);
    },
  });
}

// 이미지를 만드는 동안 버튼에 로딩 표시
function setBusy(btn, busy) {
  if (!btn) return;
  if (busy) {
    if (btn.classList.contains('busy')) return;
    btn.dataset.label = btn.textContent;
    btn.classList.add('busy');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner" aria-hidden="true"></span>이미지 만드는 중…';
  } else if (btn.classList.contains('busy')) {
    btn.classList.remove('busy');
    btn.disabled = false;
    btn.textContent = btn.dataset.label;
  }
}

async function saveImage(el, filename, btn) {
  if (!window.html2canvas) return;
  if (SHARE_IMAGES) { shareImage(el, filename, btn); return; }
  setBusy(btn, true);
  try {
    const canvas = await renderCanvas(el);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename;
    a.click();
  } catch {
    toast('이미지를 만들지 못했어요. 화면 캡처를 이용해 주세요.');
  } finally {
    setBusy(btn, false);
  }
}

/* ---------- 휴대폰: 이미지 공유 ---------- */
// 사파리는 '누른 그 순간'에만 공유 창을 열어 준다. 이미지를 만드는 데 시간이 걸리므로
// 화면 내용이 같으면 미리 만들어 둔 파일을 바로 공유하고, 늦어서 막히면 한 번 더 누르게 한다
const imageCache = new Map();   // 캡처 영역 id → { sig, file }
const imagePending = new Map(); // 캡처 영역 id → { sig, name, promise } (만드는 중)
const captureSig = el => el.innerHTML;

function prepareImage(el, filename) {
  const sig = captureSig(el);
  const hit = imageCache.get(el.id);
  if (hit && hit.sig === sig && hit.file.name === filename) return Promise.resolve(hit.file);
  const pend = imagePending.get(el.id);
  if (pend && pend.sig === sig && pend.name === filename) return pend.promise;   // 미리 만들기가 진행 중이면 그걸 기다림
  const promise = (async () => {
    const canvas = await renderCanvas(el);
    const blob = await new Promise((ok, bad) => canvas.toBlob(b => (b ? ok(b) : bad(new Error('blob'))), 'image/png'));
    const file = new File([blob], filename, { type: 'image/png' });
    imageCache.set(el.id, { sig, file });
    return file;
  })();
  imagePending.set(el.id, { sig, name: filename, promise });
  promise.finally(() => { if (imagePending.get(el.id)?.promise === promise) imagePending.delete(el.id); }).catch(() => {});
  return promise;
}

function shareFile(file) {
  navigator.share({ files: [file] }).catch(err => {
    if (err && err.name === 'NotAllowedError') toast('이미지가 준비됐어요. 한 번 더 눌러 주세요!');
    else if (err && err.name !== 'AbortError') toast('공유하지 못했어요. 화면 캡처를 이용해 주세요.');
  });
}

function shareImage(el, filename, btn) {
  const hit = imageCache.get(el.id);
  if (hit && hit.sig === captureSig(el) && hit.file.name === filename) { shareFile(hit.file); return; }
  setBusy(btn, true);
  prepareImage(el, filename)
    .then(file => { setBusy(btn, false); shareFile(file); })
    .catch(() => { setBusy(btn, false); toast('이미지를 만들지 못했어요. 화면 캡처를 이용해 주세요.'); });
}

// 화면이 뜬 뒤 미리 만들어 둔다 (도장 애니메이션이 끝난 뒤)
function prewarmImage(el, filename) {
  if (!SHARE_IMAGES || !window.html2canvas) return;
  setTimeout(() => { if (el.offsetParent !== null) prepareImage(el, filename).catch(() => {}); }, 700);
}
const resultFilename = name => (name ? `${name}-bible-animal.png` : 'my-bible-animal.png');

const charLabel = t => `${CHARACTERS[t].emoji} ${CHARACTERS[t].animal} (${t})`;

/* ---------- 시작 ---------- */
function goStart() {
  cancelSync();
  history.replaceState(null, '', baseUrl());
  $('btn-mine').hidden = !getMine();
  $('tester-name').value = getName();
  show('sc-start');
  roulette?.start();
}

/* ---------- 질문 ---------- */
function startQuiz() {
  setName(cleanName($('tester-name').value));
  answers = [];
  cur = 0;
  renderQ();
  show('sc-quiz');
}

function renderQ() {
  const q = QUESTIONS[cur];
  $('prog-count').textContent = `${cur + 1} / ${QUESTIONS.length}`;
  $('prog-fill').style.width = `${(cur / QUESTIONS.length) * 100}%`;
  $('q-emo').textContent = q.emo;
  $('q-text').textContent = q.q;
  // 선택지 수(2~4)만큼 A, B, C, D 버튼
  $('choices').innerHTML = q.choices.map((c, i) => `
    <button class="choice${answers[cur] === i ? ' picked' : ''}" data-choice="${i}"><b>${'ABCD'[i]}</b><span>${esc(c.t)}</span></button>`).join('');
  // 첫 질문에서는 처음 화면으로 돌아가는 버튼
  $('btn-prev').textContent = cur === 0 ? '처음 화면으로' : '이전 질문';
}

function pick(i) {
  answers[cur] = i;
  if (cur < QUESTIONS.length - 1) {
    cur++;
    renderQ();
    return;
  }
  const { type, ratios } = scoreAnswers(answers, QUESTIONS);
  setMine(type, ratios);
  const name = getName();
  history.replaceState(null, '', resultUrl(type, name));
  renderResult(type, false, ratios, name);
}

/* ---------- 개인 결과 ---------- */
// ratios 가 있으면 성향 비율과 서브 캐릭터를 보여 준다 (남의 결과 링크에선 null)
// name 이 있으면 이미지에 찍히는 첫 줄에 이름을 넣고, 남의 결과에선 '나' 대신 이름으로 부른다
function renderResult(type, shared, ratios, name = '') {
  const c = CHARACTERS[type];
  const temp = TEMPS[temperament(type)];
  const who = name ? `${name}님` : (shared ? '친구' : '나');      // 첫 줄(이미지)
  const you = shared ? (name ? `${name}님` : '친구') : '나';      // 아래 카드 제목
  const josa = (w, a, b) => (hasBatchim(w) ? a : b);
  $('res-eyebrow').textContent = `${who}${josa(who, '과', '와')} 닮은 동물은`;
  $('res-shine-title').textContent = shared ? `${you}${josa(you, '이', '가')} 빛나는 순간` : '이럴 때 빛나요';
  $('res-ask-title').textContent = `${you}에게 이렇게 물어봐 주세요`;
  $('res-person-label').textContent = `${you}${josa(you, '과', '와')} 닮은 성경 인물`;
  $('res-mates-title').textContent = shared ? `${you}의 찰떡 짝꿍` : '찰떡 짝꿍';
  $('res-tag').style.setProperty('--accent', c.color);
  $('res-emoji').textContent = c.emoji;
  $('res-name').textContent = c.title;
  $('res-nick').hidden = true;
  $('res-badges').innerHTML =
    `<span class="badge">${type}</span><span class="badge" style="background:${esc(temp.color)}">${esc(temp.emoji)} ${esc(temp.name)}</span>`;
  $('res-summary').textContent = c.summary;

  $('ratio-block').hidden = !ratios;
  if (ratios) {
    $('res-ratios').innerHTML = AXIS_LABELS.map(([k, , , la, lb]) => {
      const pa = Math.round(ratios[k] * 100), pb = 100 - pa;
      return `<div class="axis-row"><span>${la} ${pa}%</span>
        <div class="split"><i style="width:${pa}%"></i><i style="width:${pb}%"></i></div>
        <span>${pb}% ${lb}</span></div>`;
    }).join('');
    const sub = subType(type, ratios, SETTINGS.sub_threshold);
    $('res-sub').hidden = !sub;
    if (sub) {
      const sc = CHARACTERS[sub];
      $('res-sub').innerHTML = `<b>이런 모습도 있어요</b><br><span class="e">${esc(sc.emoji)}</span>${esc(sc.title)} (${sub})<br><small>한쪽으로 크게 기울지 않은 성향이 있어서, 이 캐릭터의 모습도 꽤 보여요.</small>`;
    }
  }

  $('res-shine').innerHTML = c.shine.map(x => `<li>${esc(x)}</li>`).join('');
  $('res-roles').innerHTML = c.roles.map(x => `<span class="chip">${esc(x)}</span>`).join('');
  $('res-ask').innerHTML = c.askMe.map(x => `<li>${esc(x)}</li>`).join('');
  $('res-prayer-title').textContent = `${c.emoji} ${c.animal}${hasBatchim(c.animal) ? '은' : '는'} 이렇게 기도해요`;
  $('res-prayer').textContent = c.prayer;
  $('res-person').textContent = c.person;
  $('res-person-why').textContent = c.personWhy;
  $('res-reading').textContent = `더 읽어보기: ${c.reading}`;
  $('res-verse-ref').textContent = c.verse.ref;
  $('res-verse-gist').textContent = c.verse.gist;
  $('res-mates').innerHTML = topMatches(type, 2, SETTINGS).map(t => {
    const m = CHARACTERS[t];
    return `<div class="mate"><span class="e">${esc(m.emoji)}</span>${esc(m.animal)}<small>${t} · ${pairScore(type, t, SETTINGS)}점</small></div>`;
  }).join('');
  $('btn-retry').textContent = shared ? '나도 테스트하기' : '다시 하기';
  $('btn-retry').dataset.shared = shared ? '1' : '';
  $('btn-copy-result').dataset.type = type;
  $('btn-copy-result').dataset.name = name;
  $('btn-save-result').dataset.name = name;
  prewarmImage($('result-capture'), resultFilename(name));
  const tag = $('res-tag');
  tag.classList.remove('stamp'); void tag.offsetWidth; tag.classList.add('stamp');
  show('sc-result');
}

function hasBatchim(word) {
  const code = word.charCodeAt(word.length - 1) - 0xAC00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}

/* ---------- 우리 조 궁합 ---------- */
function openTeam(fromHash, teamName = '') {
  if (fromHash) {
    members = fromHash.slice(0, MAX_MEMBERS);
    $('team-name').value = teamName.slice(0, 20);
  } else if (!members.length) {
    const mine = getMine();
    members = [{ name: mine ? getName() : '', type: mine || '' }, { name: '', type: '' }];
  }
  // 링크로 들어오면 결과가 바로 보이게 조원 입력을 접어 둔다
  $('team-edit').open = !(fromHash && fromHash.length >= 2);
  step = 1;
  renderMembers();
  renderTeam();
  show('sc-team');
  goStep(step, false);
}

// 단계 이동: 단계 표시 갱신, 그 단계만 보이기
function goStep(n, scroll = true) {
  step = n;
  document.querySelectorAll('#steps [data-step]').forEach(b => {
    b.disabled = !teamReady;
    b.classList.toggle('on', teamReady && Number(b.dataset.step) === step);
    if (teamReady && Number(b.dataset.step) === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  document.querySelectorAll('#sc-team .step').forEach(el => { el.hidden = !teamReady || el.id !== `step-${step}`; });
  if (teamReady && step === 4) { renderRulesCard(); prewarmImage($('rules-capture'), 'our-group-rules.png'); }
  if (scroll && teamReady) $('steps').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function renderMembers() {
  const options = TYPES.map(t => `<option value="${t}">${charLabel(t)}</option>`).join('');
  $('members').innerHTML = members.map((m, i) => `
    <div class="member">
      <span class="m-emo" aria-hidden="true">${m.type ? CHARACTERS[m.type].emoji : '❔'}</span>
      <input data-i="${i}" data-f="name" maxlength="12" placeholder="조원 ${i + 1}" value="${esc(m.name)}" aria-label="조원 ${i + 1} 이름">
      <select data-i="${i}" data-f="type" aria-label="조원 ${i + 1} 캐릭터">
        <option value="">캐릭터 선택</option>${options}
      </select>
      <button class="del" data-del="${i}" aria-label="조원 ${i + 1} 빼기">✕</button>
    </div>`).join('');
  members.forEach((m, i) => { $('members').querySelector(`select[data-i="${i}"]`).value = m.type; });
  $('btn-add').disabled = members.length >= MAX_MEMBERS;
  $('btn-add').textContent = members.length >= MAX_MEMBERS ? `최대 ${MAX_MEMBERS}명까지예요` : '+ 조원 추가';
}

const displayName = (m, i) => m.name.trim() || `조원 ${i + 1}`;

function renderTeam() {
  const active = members
    .map((m, i) => ({ name: displayName(m, i), type: m.type }))
    .filter(m => m.type);
  syncUrl(true);

  teamReady = active.length >= 2;
  $('team-empty').hidden = teamReady;
  goStep(step, false);
  if (!teamReady) return;

  const types = active.map(m => m.type);
  const score = teamScore(types, SETTINGS);
  const tname = $('team-name').value.trim();
  $('team-title').textContent = `${tname || '우리 조'}의 궁합 점수`;
  $('team-score').textContent = score;
  $('team-grade').textContent = grade(score, SETTINGS);
  $('team-roster').innerHTML = active.map(m => `<span>${CHARACTERS[m.type].emoji} ${esc(m.name)}</span>`).join('');

  const tt = TEAM_TYPES[teamType(types)];
  $('team-type-name').textContent = `${tt.emoji} ${tt.name}`;
  $('team-type-tag').textContent = tt.tag;
  $('team-type-text').textContent = tt.text;
  $('team-type-activity').textContent = `추천 활동: ${tt.activity}`;

  // 기질 지도: 4칸, 칸마다 그 기질 조원 이름표. 아무도 없으면 점선 + 비어 있어요
  $('temp-map').innerHTML = TEMP_ORDER.map(k => {
    const who = active.filter(m => temperament(m.type) === k);
    return `<div class="temp-cell${who.length ? '' : ' empty'}" style="--tc:${esc(TEMPS[k].color)}">
      <div class="temp-name">${esc(TEMPS[k].emoji)} ${esc(TEMPS[k].name)}</div>
      ${who.length ? who.map(m => `<span class="temp-who">${CHARACTERS[m.type].emoji} ${esc(m.name)}</span>`).join('') : '<span class="temp-none">비어 있어요</span>'}
    </div>`;
  }).join('');

  // 조원 소개 카드
  $('member-cards').innerHTML = active.map(m => {
    const c = CHARACTERS[m.type];
    return `<div class="member-card">
      <p class="mc-head"><span class="e">${esc(c.emoji)}</span><b>${esc(m.name)}</b> · ${esc(c.title)}</p>
      <div class="chips">${c.roles.map(r => `<span class="chip">${esc(r)}</span>`).join('')}</div>
      <p class="mc-ask">「${esc(c.askMe[0])}」</p>
    </div>`;
  }).join('');

  const ac = axisCounts(types);
  $('axis-bars').innerHTML = [['E', 'I', '외향', '내향'], ['S', 'N', '현실', '상상'], ['T', 'F', '논리', '감성'], ['J', 'P', '계획', '즉흥']]
    .map(([a, b, la, lb]) => `
    <div class="axis-row"><span>${la} ${ac[a]}</span>
      <div class="split"><i style="width:${(ac[a] / types.length) * 100}%"></i><i style="width:${(ac[b] / types.length) * 100}%"></i></div>
      <span>${ac[b]} ${lb}</span></div>`).join('');

  const warns = [...missingTemps(types).map(k => TEMPS[k].missing), ...axisComments(types).map(k => AXIS_COMMENTS[k])];
  ownExtras = [...warns, tt.activity].map(s => s.replace(/\s*\n\s*/g, ' '));  // 칩은 한 줄로
  $('warn-block').hidden = warns.length === 0;
  $('team-warns').innerHTML = warns.map(w => `<li>${esc(w)}</li>`).join('');

  const bw = bestAndWorst(active, SETTINGS);
  const cards = [];
  if (active.length === 2) cards.push(['우리 둘의 케미', bw.best]);
  else {
    cards.push(['💞 베스트 케미 짝', bw.best]);
    if (bw.worst[2] < bw.best[2]) cards.push(['🔥 티격태격 성장 짝', bw.worst]);
  }
  $('pair-highlights').innerHTML = cards.map(([title, [i, j, s]]) => pairCard(title, active[i], active[j], s)).join('');

  const rows = [];
  for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
    const a = active[i], b = active[j], s = pairScore(a.type, b.type, SETTINGS);
    const p = TEMP_PAIRS[pairKey(temperament(a.type), temperament(b.type))];
    rows.push({ s, html: `<li><b>${CHARACTERS[a.type].emoji} ${esc(a.name)} ↔ ${CHARACTERS[b.type].emoji} ${esc(b.name)}</b> · ${s}점 ${grade(s, SETTINGS)}<br>${esc(p.nick)}</li>` });
  }
  $('pair-list').innerHTML = rows.sort((x, y) => y.s - x.s).map(r => r.html).join('');
  renderRulesForm();
}

/* ---------- ③ 약속 정하기 ---------- */
const chipBtn = (attrs, text) => `<button type="button" class="rchip" ${attrs} data-chip="${esc(text)}">${esc(text)}</button>`;
const uniq = list => [...new Set(list.filter(Boolean))];

function renderRulesForm() {
  $('rules-intro').textContent = RULES.intro;
  $('rules-form').innerHTML = RULES.fields.map(f => {
    const title = `${esc(f.emoji)} ${esc(f.title)}`;
    if (f.key === 'roles') {
      const rows = members.map((m, i) => {
        if (!m.type) return '';
        const c = CHARACTERS[m.type];
        return `<div class="role-row">
          <label for="role-${i}">${esc(c.emoji)} ${esc(displayName(m, i))}</label>
          <input id="role-${i}" data-role="${i}" maxlength="${ROLE_MAX}" placeholder="${esc(f.placeholder)}" value="${esc(m.role || '')}">
          <div class="rule-chips">${uniq([...c.roles, ...f.chips]).map(t => chipBtn(`data-chip-role="${i}"`, t)).join('')}</div>
        </div>`;
      }).join('');
      return `<div class="block rule"><p class="rule-title">${title}</p>${rows}</div>`;
    }
    const chips = f.key === 'own' ? uniq([...f.chips, ...ownExtras]) : f.chips;
    return `<div class="block rule">
      <label class="rule-title" for="rule-${f.key}">${title}</label>
      <textarea id="rule-${f.key}" data-rule="${f.key}" maxlength="${RULE_MAX}" rows="2" placeholder="${esc(f.placeholder)}">${esc(rules[f.key] || '')}</textarea>
      <div class="rule-chips">${chips.map(t => chipBtn(`data-chip-rule="${f.key}"`, t)).join('')}</div>
    </div>`;
  }).join('');
}

/* ---------- ④ 약속 카드 ---------- */
const teamTitle = () => `${$('team-name').value.trim() || '우리 조'}의 약속`;

// 채운 항목만 [제목, 내용] 으로. 역할은 '이름 — 역할' 줄들
function filledRules() {
  return RULES.fields.map(f => {
    const text = f.key === 'roles'
      ? members.map((m, i) => (m.type && (m.role || '').trim() ? `${displayName(m, i)} — ${m.role.trim()}` : '')).filter(Boolean).join('\n')
      : (rules[f.key] || '').trim();
    return { head: `${f.emoji} ${f.title}`, text };
  }).filter(r => r.text);
}

function renderRulesCard() {
  const filled = rulesFilled();
  $('rules-none').hidden = filled;
  $('rules-done').hidden = !filled;
  if (!filled) return;
  const typed = members.map((m, i) => ({ name: displayName(m, i), type: m.type })).filter(m => m.type);
  const tt = TEAM_TYPES[teamType(typed.map(m => m.type))];
  $('rc-title').textContent = `📌 ${teamTitle()}`;
  $('rc-type').textContent = `${tt.emoji} ${tt.name}`;
  $('rc-roster').innerHTML = typed.map(m => `<span>${CHARACTERS[m.type].emoji} ${esc(m.name)}</span>`).join('');
  $('rc-list').innerHTML = filledRules().map(r => `<dt>${esc(r.head)}</dt><dd>${esc(r.text)}</dd>`).join('');
}

// 단톡방에 붙여 넣을 글
function rulesText() {
  return [`📌 ${teamTitle()}`, ...filledRules().map(r => `${r.head}\n${r.text}`), location.href].join('\n\n');
}

function rulesFilled() {
  return RULE_KEYS.some(k => (rules[k] || '').trim()) || members.some(m => m.type && (m.role || '').trim());
}

/* ---------- 조 링크 (주소) 갱신 ---------- */
// 입력할 때마다 0.4초 모아서 주소를 바꾼다. 압축이 비동기라 마지막 요청만 반영
let syncTimer = null, syncSeq = 0, syncPending = false;
function syncUrl(soon = false) {
  syncPending = true;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(writeUrl, soon ? 0 : 400);
}
function cancelSync() { clearTimeout(syncTimer); syncSeq++; syncPending = false; }
async function writeUrl() {
  syncPending = false;
  const seq = ++syncSeq;
  const typed = members.filter(m => m.type);
  const hashed = typed.map(m => ({ name: m.name.trim(), type: m.type }));
  const value = hashed.length ? await encodeRules({ ...rules, roles: typed.map(m => m.role || '') }) : '';
  if (seq !== syncSeq) return;
  history.replaceState(null, '', hashed.length ? `${baseUrl()}#${encodeTeam(hashed, $('team-name').value, value)}` : baseUrl());
}
// 주소를 최신으로 만든 뒤 fn 실행. 기다릴 게 없으면 바로 실행해서
// 복사가 '누른 그 순간'에 일어나게 한다 (iOS 사파리는 await 뒤 복사를 막기도 함)
function withFreshUrl(fn) {
  if (!syncPending) { fn(); return; }
  clearTimeout(syncTimer);
  writeUrl().then(fn);
}

// 링크로 열기: 약속 내용을 풀어 넣고, 약속이 있으면 ④부터
// slots: 링크의 조원 칸 순서 그대로 (못 읽은 칸은 null). 역할은 이 순서로 맞춘다
async function openTeamFromLink(slots, teamName, rulesValue) {
  const list = slots.filter(Boolean);
  rules = {};
  let broken = false;
  if (rulesValue) {
    const d = await decodeRules(rulesValue);
    if (d) {
      RULE_KEYS.forEach(k => { if (d[k]) rules[k] = d[k]; });
      (d.roles || []).forEach((r, i) => { if (slots[i]) slots[i].role = r; });
    } else broken = true;
  }
  openTeam(list, teamName);
  if (broken) toast('약속 내용을 읽지 못했어요');
  // 캐릭터를 고른 조원이 2명 미만이면 단계가 안 보이므로 ①에 그대로 둔다
  if (teamReady && rulesFilled()) goStep(4, false);
}

function pairCard(title, a, b, s) {
  const p = TEMP_PAIRS[pairKey(temperament(a.type), temperament(b.type))];
  return `<div class="block pair-card">
    <h3>${title}</h3>
    <p class="who">${CHARACTERS[a.type].emoji} ${esc(a.name)} ↔ ${CHARACTERS[b.type].emoji} ${esc(b.name)}</p>
    <p class="pscore">${s}점 · ${grade(s, SETTINGS)} · ${esc(p.nick)}</p>
    <p>${esc(p.text)}</p>
    <p class="activity">같이 해 보세요: ${esc(p.activity)}<br>주의: ${esc(p.caution)}</p>
    <p class="q">서로에게 물어보세요: ${esc(p.question)}</p>
  </div>`;
}

/* ---------- 이벤트 ---------- */
function bind() {
  $('btn-start').onclick = startQuiz;
  $('tester-name').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) startQuiz(); });
  $('btn-mine').onclick = () => {
    const t = getMine();
    if (!t) return;
    const name = getName();
    history.replaceState(null, '', resultUrl(t, name));
    renderResult(t, false, getRatios(), name);
  };
  $('btn-team-from-start').onclick = () => openTeam();
  $('choices').onclick = e => {
    const b = e.target.closest('[data-choice]');
    if (b) pick(Number(b.dataset.choice));
  };
  $('btn-prev').onclick = () => { if (cur > 0) { cur--; renderQ(); } else goStart(); };
  // 남의 결과에서 '나도 테스트하기' → 이름부터 적도록 시작 화면으로
  $('btn-retry').onclick = () => { if ($('btn-retry').dataset.shared) goStart(); else { $('tester-name').value = getName(); startQuiz(); } };
  $('btn-to-team').onclick = () => {
    const t = getMine();
    if (t && members.length && !members.some(m => m.type === t)) {
      const empty = members.find(m => !m.type);
      if (empty) { empty.type = t; if (!empty.name.trim()) empty.name = getName(); }
      else if (members.length < MAX_MEMBERS) members.unshift({ name: getName(), type: t });
    }
    openTeam();
  };
  $('btn-copy-result').onclick = e => copyText(resultUrl(e.currentTarget.dataset.type, e.currentTarget.dataset.name), '결과 링크를 복사했어요!');
  $('btn-save-result').onclick = e => saveImage($('result-capture'), resultFilename(e.currentTarget.dataset.name), e.currentTarget);
  $('btn-copy-team').onclick = () => withFreshUrl(() => copyText(location.href, '조 링크를 복사했어요! 단톡방에 붙여 넣어 보세요.'));
  $('btn-copy-rules-text').onclick = () => withFreshUrl(() => copyText(rulesText(), '약속 글을 복사했어요! 단톡방에 붙여 넣어 보세요.'));
  $('btn-copy-rules-link').onclick = () => withFreshUrl(() => copyText(location.href, '약속 링크를 복사했어요!'));
  $('btn-save-rules').onclick = e => saveImage($('rules-capture'), 'our-group-rules.png', e.currentTarget);
  $('rules-form').addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.rule) rules[t.dataset.rule] = t.value;
    else if (t.dataset.role) members[Number(t.dataset.role)].role = t.value;
    else return;
    syncUrl();
  });
  $('rules-form').addEventListener('click', e => {
    const b = e.target.closest('[data-chip]');
    if (!b) return;
    const role = b.dataset.chipRole, key = b.dataset.chipRule;
    const field = role !== undefined ? $(`role-${role}`) : $(`rule-${key}`);
    const next = role !== undefined
      ? appendChip(field.value, b.dataset.chip, ROLE_MAX, ', ')
      : appendChip(field.value, b.dataset.chip, RULE_MAX);
    if (next === field.value) { if (!field.value.includes(b.dataset.chip)) toast('글자 수가 넘쳐서 넣지 못했어요'); return; }
    field.value = next;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  $('btn-save-team').onclick = e => saveImage($('team-capture'), 'our-group.png', e.currentTarget);
  $('btn-home').onclick = goStart;
  $('steps').addEventListener('click', e => {
    const b = e.target.closest('[data-step]');
    if (b && !b.disabled) goStep(Number(b.dataset.step));
  });
  $('sc-team').addEventListener('click', e => {
    const b = e.target.closest('[data-go]');
    if (b) goStep(Number(b.dataset.go));
  });
  $('btn-add').onclick = () => {
    if (members.length >= MAX_MEMBERS) return;
    members.push({ name: '', type: '' });
    renderMembers();
    $('members').querySelector(`input[data-i="${members.length - 1}"]`).focus();
  };
  $('members').addEventListener('input', e => {
    const i = Number(e.target.dataset.i);
    if (Number.isNaN(i)) return;
    members[i][e.target.dataset.f] = e.target.value;
    if (e.target.dataset.f === 'type') {
      e.target.closest('.member').querySelector('.m-emo').textContent = e.target.value ? CHARACTERS[e.target.value].emoji : '❔';
    }
    renderTeam();
  });
  $('members').addEventListener('click', e => {
    const d = e.target.closest('[data-del]');
    if (!d) return;
    members.splice(Number(d.dataset.del), 1);
    renderMembers();
    renderTeam();
  });
  $('team-name').addEventListener('input', renderTeam);
  $('copybox-close').onclick = () => { $('copybox').hidden = true; };
  if (!window.html2canvas) document.querySelectorAll('[data-needs-canvas]').forEach(b => { b.hidden = true; });
  if (SHARE_IMAGES) {
    $('btn-save-result').textContent = '결과 이미지 공유';
    $('btn-save-team').textContent = '조 결과 이미지 공유';
    $('btn-save-rules').textContent = '약속 카드 이미지 공유';
  }
}

/* ---------- 시작 라우팅 ---------- */
function route() {
  const slots = decodeTeamSlots(location.hash);
  if (slots.some(Boolean)) { openTeamFromLink(slots, decodeTeamName(location.hash), decodeTeamRulesValue(location.hash)); return; }
  const params = new URLSearchParams(location.search);
  const shared = parseType(params.get('type'));
  if (shared) {
    const name = cleanName(params.get('name'));
    // 같은 유형이어도 이름이 다르면 친구 결과로 본다
    const mine = shared === getMine() && (!name || name === getName());
    renderResult(shared, !mine, mine ? getRatios() : null, name);
    return;
  }
  goStart();
}

/* ---------- CSV 불러오기 ---------- */
function showErrors(lead, list) {
  $('err-lead').textContent = lead;
  $('err-list').innerHTML = list.map(e => `<li>${esc(e)}</li>`).join('');
  show('sc-error');
}

const SHEET_TIMEOUT_MS = 5000;

async function fetchText(url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = timeoutMs ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, { cache: 'no-cache', signal: ctrl.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.text();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 저장소 content/*.csv 읽기. 못 읽은 파일 이름 목록도 돌려준다
async function loadLocal() {
  const texts = {}, failed = [];
  await Promise.all(CONTENT_FILES.map(async f => {
    try { texts[f] = await fetchText(`content/${f}.csv`); } catch { failed.push(`content/${f}.csv`); }
  }));
  let sourcesText;
  try { sourcesText = await fetchText('content/sources.csv'); } catch { sourcesText = undefined; }
  return { texts, failed, sourcesText };
}

// sources.csv 에 주소가 있는 파일만 구글 시트에서 읽기
async function loadSheets(urls) {
  const names = Object.keys(urls);
  if (!names.length) return { sheetTexts: null, failed: [] };
  const sheetTexts = {}, failed = [];
  await Promise.all(names.map(async f => {
    try { sheetTexts[f] = await fetchText(urls[f], SHEET_TIMEOUT_MS); } catch { failed.push(f); }
  }));
  return { sheetTexts, failed };
}

function showCheck(source, problems) {
  $('check-lead').textContent = source === 'sheet'
    ? (problems.length
      ? '지금 사이트는 구글 시트 내용을 보여 주고 있어요. 다만 content/sources.csv 에 고칠 곳이 있어요.'
      : '구글 시트 내용에 문제가 없어요. 지금 사이트는 구글 시트 내용을 보여 주고 있어요. (시트를 고친 뒤 반영까지 몇 분 걸릴 수 있어요)')
    : problems.length
      ? '아래 문제 때문에 지금 사이트는 저장소의 content 폴더 파일을 대신 보여 주고 있어요. 고치고 몇 분 뒤 다시 확인해 보세요.'
      : '구글 시트 주소가 설정되어 있지 않아서 저장소의 content 폴더 파일을 쓰고 있어요.';
  $('check-list').innerHTML = problems.map(e => `<li>${esc(e)}</li>`).join('');
  $('btn-check-start').onclick = () => { history.replaceState(null, '', baseUrl()); route(); };
  show('sc-check');
}

async function boot() {
  const { texts, failed, sourcesText } = await loadLocal();
  if (failed.length) {
    showErrors('글 파일을 불러오지 못했어요. 인터넷 주소(서버)로 열었는지, 파일 이름이 맞는지 확인해 주세요. (index.html 파일을 바로 열면 동작하지 않아요)', failed);
    return;
  }
  const sources = parseSources(sourcesText);
  const { sheetTexts, failed: sheetFailed } = await loadSheets(sources.urls);
  const chosen = chooseContent(texts, sheetTexts, sheetFailed);
  if (chosen.localErrors.length && chosen.source === 'local') {
    showErrors('글 파일에 고칠 곳이 있어요. 아래 위치를 엑셀에서 고친 뒤 다시 올려 주세요.', [...chosen.sheetErrors, ...chosen.localErrors]);
    return;
  }
  const problems = [...sources.errors, ...chosen.sheetErrors];
  if (problems.length) console.warn('[content] 구글 시트 대신 저장소 파일을 사용합니다:', problems);
  ({ QUESTIONS, CHARACTERS, TEMPS, TEMP_PAIRS, TEAM_TYPES, AXIS_COMMENTS, SETTINGS, RULES } = chosen.content);
  $('start-lead').textContent = `질문 ${QUESTIONS.length}개에 답하면 나와 닮은 동물 캐릭터와, 나와 성향이 닮은 성경 인물을 알려 줘요. 조원들 결과를 모으면 우리 조 궁합도 볼 수 있어요.`;
  roulette = mountRoulette($('roulette'), TYPES.map(t => CHARACTERS[t].emoji));
  bind();
  if (new URLSearchParams(location.search).has('check')) { showCheck(chosen.source, problems); return; }
  route();
}

boot();
