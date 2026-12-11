import {
  TYPES, TEMP_ORDER, scoreAnswers, parseType, temperament, pairScore, grade, topMatches,
  pairKey, teamScore, teamType, missingTemps, axisCounts, axisComments, bestAndWorst,
  encodeTeam, decodeTeam
} from './logic.js';
import { QUESTIONS, CHARACTERS, TEMPS, TEMP_PAIRS, TEAM_TYPES, AXIS_COMMENTS } from './data.js';

const MAX_MEMBERS = 12;
const STORE_KEY = 'bct.mine';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let answers = [];
let cur = 0;
let members = [];

function getMine() {
  try { return parseType(localStorage.getItem(STORE_KEY)); } catch { return null; }
}
function setMine(t) {
  try { localStorage.setItem(STORE_KEY, t); } catch { /* 저장 못 해도 동작에는 문제 없음 */ }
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

async function saveImage(el, filename) {
  if (!window.html2canvas) return;
  try {
    const canvas = await window.html2canvas(el, { backgroundColor: '#DCEEFF', scale: 2, useCORS: true });
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename;
    a.click();
  } catch {
    toast('이미지를 만들지 못했어요. 화면 캡처를 이용해 주세요.');
  }
}

const charLabel = t => `${CHARACTERS[t].emoji} ${CHARACTERS[t].person} (${t})`;

/* ---------- 시작 ---------- */
function goStart() {
  history.replaceState(null, '', baseUrl());
  $('btn-mine').hidden = !getMine();
  show('sc-start');
}

/* ---------- 질문 ---------- */
function startQuiz() {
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
  for (const [id, opt] of [['choice-a', q.a], ['choice-b', q.b]]) {
    const b = $(id);
    b.querySelector('span').textContent = opt.t;
    b.classList.toggle('picked', answers[cur] === opt.v);
  }
  $('btn-prev').hidden = cur === 0;
}

function pick(side) {
  answers[cur] = QUESTIONS[cur][side].v;
  if (cur < QUESTIONS.length - 1) {
    cur++;
    renderQ();
    return;
  }
  const type = scoreAnswers(answers);
  setMine(type);
  history.replaceState(null, '', `${baseUrl()}?type=${type}`);
  renderResult(type, false);
}

/* ---------- 개인 결과 ---------- */
function renderResult(type, shared) {
  const c = CHARACTERS[type];
  const temp = TEMPS[temperament(type)];
  $('res-eyebrow').textContent = shared ? '친구의 성경 속 부캐는' : '당신의 성경 속 부캐는';
  $('res-tag').style.setProperty('--accent', c.color);
  $('res-emoji').textContent = c.emoji;
  $('res-name').textContent = `${c.animal} ${c.person}`;
  $('res-nick').textContent = c.nickname;
  $('res-badges').innerHTML =
    `<span class="badge">${type}</span><span class="badge" style="background:${temp.color}">${temp.emoji} ${esc(temp.name)}</span>`;
  $('res-summary').textContent = c.summary;
  $('res-shine').innerHTML = c.shine.map(s => `<li>${esc(s)}</li>`).join('');
  $('res-roles').innerHTML = c.roles.map(s => `<span class="chip">${esc(s)}</span>`).join('');
  $('res-ask').innerHTML = c.askMe.map(s => `<li>${esc(s)}</li>`).join('');
  $('res-prayer-title').textContent = `${c.emoji} ${c.person}${hasBatchim(c.person) ? '은' : '는'} 이렇게 기도해요`;
  $('res-prayer').textContent = c.prayer;
  $('res-reading').textContent = `${c.person} 이야기가 궁금하다면 ${c.reading}을 읽어 보세요.`;
  $('res-verse-ref').textContent = c.verse.ref;
  $('res-verse-gist').textContent = c.verse.gist;
  $('res-mates').innerHTML = topMatches(type).map(t => {
    const m = CHARACTERS[t];
    return `<div class="mate"><span class="e">${m.emoji}</span>${esc(m.animal)} ${esc(m.person)}<small>${t} · ${pairScore(type, t)}점</small></div>`;
  }).join('');
  $('btn-retry').textContent = shared ? '나도 테스트하기' : '다시 하기';
  $('btn-copy-result').dataset.type = type;
  const tag = $('res-tag');
  tag.classList.remove('stamp'); void tag.offsetWidth; tag.classList.add('stamp');
  show('sc-result');
}

function hasBatchim(word) {
  const code = word.charCodeAt(word.length - 1) - 0xAC00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}

/* ---------- 우리 조 궁합 ---------- */
function openTeam(fromHash) {
  if (fromHash) {
    members = fromHash.slice(0, MAX_MEMBERS);
  } else if (!members.length) {
    const mine = getMine();
    members = [{ name: '', type: mine || '' }, { name: '', type: '' }];
  }
  renderMembers();
  renderTeam();
  show('sc-team');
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
  const hashed = members.filter(m => m.type).map(m => ({ name: m.name.trim(), type: m.type }));
  history.replaceState(null, '', hashed.length ? `${baseUrl()}#${encodeTeam(hashed)}` : baseUrl());

  const enough = active.length >= 2;
  $('team-empty').hidden = enough;
  $('team-result').hidden = !enough;
  if (!enough) return;

  const types = active.map(m => m.type);
  const score = teamScore(types);
  const tname = $('team-name').value.trim();
  $('team-title').textContent = `${tname || '우리 조'}의 궁합 점수`;
  $('team-score').textContent = score;
  $('team-grade').textContent = grade(score);
  $('team-roster').innerHTML = active.map(m => `<span>${CHARACTERS[m.type].emoji} ${esc(m.name)}</span>`).join('');

  const tt = TEAM_TYPES[teamType(types)];
  $('team-type-name').textContent = `${tt.emoji} ${tt.name}`;
  $('team-type-tag').textContent = tt.tag;
  $('team-type-text').textContent = tt.text;
  $('team-type-activity').textContent = `추천 활동: ${tt.activity}`;

  const tc = Object.fromEntries(TEMP_ORDER.map(k => [k, 0]));
  types.forEach(t => tc[temperament(t)]++);
  $('temp-bars').innerHTML = TEMP_ORDER.map(k => `
    <div class="bar"><span>${TEMPS[k].emoji} ${esc(TEMPS[k].name)}</span>
      <div class="track"><i style="width:${(tc[k] / types.length) * 100}%;background:${TEMPS[k].color}"></i></div>
      <span>${tc[k]}</span></div>`).join('');

  const ac = axisCounts(types);
  $('axis-bars').innerHTML = [['E', 'I', '외향', '내향'], ['S', 'N', '현실', '상상'], ['T', 'F', '논리', '감성'], ['J', 'P', '계획', '즉흥']]
    .map(([a, b, la, lb]) => `
    <div class="axis-row"><span>${la} ${ac[a]}</span>
      <div class="split"><i style="width:${(ac[a] / types.length) * 100}%"></i><i style="width:${(ac[b] / types.length) * 100}%"></i></div>
      <span>${ac[b]} ${lb}</span></div>`).join('');

  const warns = [...missingTemps(types).map(k => TEMPS[k].missing), ...axisComments(types).map(k => AXIS_COMMENTS[k])];
  $('warn-block').hidden = warns.length === 0;
  $('team-warns').innerHTML = warns.map(w => `<li>${esc(w)}</li>`).join('');

  const bw = bestAndWorst(active);
  const cards = [];
  if (active.length === 2) cards.push(['우리 둘의 케미', bw.best]);
  else {
    cards.push(['💞 베스트 케미 짝', bw.best]);
    if (bw.worst[2] < bw.best[2]) cards.push(['🔥 티격태격 성장 짝', bw.worst]);
  }
  $('pair-highlights').innerHTML = cards.map(([title, [i, j, s]]) => pairCard(title, active[i], active[j], s)).join('');

  const rows = [];
  for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) {
    const a = active[i], b = active[j], s = pairScore(a.type, b.type);
    const p = TEMP_PAIRS[pairKey(temperament(a.type), temperament(b.type))];
    rows.push({ s, html: `<li><b>${CHARACTERS[a.type].emoji} ${esc(a.name)} ↔ ${CHARACTERS[b.type].emoji} ${esc(b.name)}</b> · ${s}점 ${grade(s)}<br>${esc(p.nick)}</li>` });
  }
  $('pair-list').innerHTML = rows.sort((x, y) => y.s - x.s).map(r => r.html).join('');
}

function pairCard(title, a, b, s) {
  const p = TEMP_PAIRS[pairKey(temperament(a.type), temperament(b.type))];
  return `<div class="block pair-card">
    <h3>${title}</h3>
    <p class="who">${CHARACTERS[a.type].emoji} ${esc(a.name)} ↔ ${CHARACTERS[b.type].emoji} ${esc(b.name)}</p>
    <p class="pscore">${s}점 · ${grade(s)} · ${esc(p.nick)}</p>
    <p>${esc(p.text)}</p>
    <p class="activity">같이 해 보세요: ${esc(p.activity)}<br>주의: ${esc(p.caution)}</p>
    <p class="q">서로에게 물어보세요: ${esc(p.question)}</p>
  </div>`;
}

/* ---------- 이벤트 ---------- */
function bind() {
  $('btn-start').onclick = startQuiz;
  $('btn-mine').onclick = () => { const t = getMine(); if (t) { history.replaceState(null, '', `${baseUrl()}?type=${t}`); renderResult(t, false); } };
  $('btn-team-from-start').onclick = () => openTeam();
  $('choice-a').onclick = () => pick('a');
  $('choice-b').onclick = () => pick('b');
  $('btn-prev').onclick = () => { if (cur > 0) { cur--; renderQ(); } };
  $('btn-retry').onclick = startQuiz;
  $('btn-to-team').onclick = () => {
    const t = getMine();
    if (t && members.length && !members.some(m => m.type === t)) {
      const empty = members.find(m => !m.type);
      if (empty) empty.type = t; else if (members.length < MAX_MEMBERS) members.unshift({ name: '', type: t });
    }
    openTeam();
  };
  $('btn-copy-result').onclick = e => copyText(`${baseUrl()}?type=${e.currentTarget.dataset.type}`, '결과 링크를 복사했어요!');
  $('btn-save-result').onclick = () => saveImage($('result-capture'), 'my-bible-animal.png');
  $('btn-copy-team').onclick = () => copyText(location.href, '조 링크를 복사했어요! 단톡방에 붙여 넣어 보세요.');
  $('btn-save-team').onclick = () => saveImage($('team-capture'), 'our-group.png');
  $('btn-home').onclick = goStart;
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
}

/* ---------- 시작 라우팅 ---------- */
function route() {
  const fromHash = decodeTeam(location.hash);
  if (fromHash.length) { openTeam(fromHash); return; }
  const shared = parseType(new URLSearchParams(location.search).get('type'));
  if (shared) { renderResult(shared, shared !== getMine()); return; }
  goStart();
}

bind();
route();
