// 시작 화면 동물 룰렛: 16마리가 끝없이 이어지는 띠. 위치(pos)는 '칸' 단위 실수.
// 가만히 두면 천천히 흐르고, 살짝 밀면 한 칸, 세게 밀면 룰렛처럼 돌다 감속해 한 칸에 멈춘다.

export const VISIBLE = 5;          // 한 번에 보이는 동물 수
export const FLICK = 0.006;        // 이 속도(칸/ms) 이상으로 놓으면 룰렛
export const DECEL = 0.00002;      // 룰렛 감속도(칸/ms²): 더 갈 거리 = v²/(2·DECEL)
export const DRIFT = 0.0004;       // 저절로 흐르는 속도(칸/ms) ≈ 2.5초에 한 칸
export const IDLE = 3000;          // 손을 떼고 다시 흐르기까지(ms)
const CENTER_SCALE = 1.25;         // 가운데 동물 확대
const TILTS = [-8, 6, -4, 9, -7, 5, -3, 7];

// i번째 동물이 현재 위치에서 몇 칸 떨어져 있는지. 범위 [-n/2, n/2)
export function wrapOffset(i, pos, n) {
  let d = (((i - pos) % n) + n) % n;
  if (d >= n / 2) d -= n;
  return d;
}

// 손을 뗐을 때 멈출 칸(정수). v: 칸/ms (+ 는 다음 동물 쪽)
export function releaseTarget(pos, startPos, v) {
  if (Math.abs(v) >= FLICK) return Math.round(pos + Math.sign(v) * (v * v) / (2 * DECEL));
  const moved = pos - startPos;
  if (Math.abs(moved) >= 1) return Math.round(pos);
  const dir = Math.abs(v) > 0.0005 ? Math.sign(v) : (Math.abs(moved) > 0.15 ? Math.sign(moved) : 0);
  return Math.round(startPos) + dir;
}

// 멈추는 데 걸리는 시간(ms): 멀수록 길게, 300~2600
export function settleDuration(dist) {
  return Math.min(2600, Math.max(300, 300 + 450 * Math.sqrt(Math.abs(dist))));
}

// 빠르게 시작해서 천천히 멈춤
export function easeOut(t) {
  return 1 - (1 - t) ** 3;
}

/* ---------- 화면 ---------- */
export function mountRoulette(el, emojis) {
  const n = emojis.length;
  const track = el.querySelector('.roulette-track');
  track.innerHTML = emojis.map((e, i) => `<span style="--r:${TILTS[i % TILTS.length]}deg">${e}</span>`).join('');
  const items = [...track.children];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  let pos = 0;
  let mode = 'drift';                       // drift | drag | settle | idle
  let anim = null;                          // { from, to, t0, dur }
  let idleSince = 0;
  let running = false, lastT = null;
  let drag = null;                          // { id, x0, p0, samples }
  let wheelTimer = null;

  const slotW = () => el.clientWidth / VISIBLE;

  function render() {
    const w = slotW();
    items.forEach((it, i) => {
      const off = wrapOffset(i, pos, n);
      const far = Math.abs(off) > VISIBLE / 2 + 1;
      it.style.visibility = far ? 'hidden' : '';
      if (far) return;
      const s = 1 + (CENTER_SCALE - 1) * Math.max(0, 1 - Math.abs(off));
      it.style.transform = `translate(-50%, -50%) translateX(${off * w}px) scale(${s}) rotate(var(--r))`;
      it.style.zIndex = String(10 - Math.round(Math.abs(off)));
    });
  }

  function settleTo(target, now = performance.now()) {
    anim = { from: pos, to: target, t0: now, dur: settleDuration(target - pos) };
    mode = 'settle';
    start();
  }

  function frame(now) {
    if (el.offsetParent === null) { running = false; return; }   // 시작 화면이 안 보이면 멈춤
    const dt = lastT === null ? 0 : Math.min(now - lastT, 50);
    lastT = now;
    if (mode === 'drift' && !reduced.matches) pos += DRIFT * dt;
    if (mode === 'settle') {
      const t = Math.min(1, (now - anim.t0) / anim.dur);
      pos = anim.from + (anim.to - anim.from) * easeOut(t);
      if (t >= 1) { pos = ((anim.to % n) + n) % n; mode = 'idle'; idleSince = now; }
    }
    if (mode === 'idle' && now - idleSince > IDLE && !reduced.matches) mode = 'drift';
    render();
    requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    lastT = null;
    requestAnimationFrame(frame);
  }

  // 끌기 (터치·마우스). 세로 스크롤은 브라우저가 처리(touch-action: pan-y)
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag = { id: e.pointerId, x0: e.clientX, p0: pos, samples: [{ t: e.timeStamp, p: pos }] };
    mode = 'drag';
    el.setPointerCapture(e.pointerId);
    start();
  });
  el.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    pos = drag.p0 + (drag.x0 - e.clientX) / slotW();
    drag.samples.push({ t: e.timeStamp, p: pos });
    if (drag.samples.length > 20) drag.samples.shift();
  });
  const release = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const recent = drag.samples.filter(s => e.timeStamp - s.t <= 80);
    const a = recent[0], b = drag.samples[drag.samples.length - 1];
    const v = e.type === 'pointerup' && a && b.t > a.t ? (b.p - a.p) / (b.t - a.t) : 0;
    const p0 = drag.p0;
    drag = null;
    settleTo(releaseTarget(pos, p0, v));
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);

  // 트랙패드 가로 밀기: 따라가다가 멈추면 가장 가까운 칸으로 (트랙패드가 관성을 직접 줌)
  el.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    pos += e.deltaX / slotW();
    mode = 'drag';
    start();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => settleTo(Math.round(pos)), 140);
  }, { passive: false });

  render();
  return { start };
}
