# 시작 화면 동물 룰렛 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 시작 화면 스티커 6개를 16마리 무한 룰렛 띠로 바꾼다.
**Architecture:** 순수 계산은 `js/roulette.js` 의 export 함수(테스트 대상), DOM·입력·루프는 같은 파일의 `mountRoulette(el, emojis)`. app.js 는 boot 에서 mount, goStart 에서 start.
**Spec:** `docs/superpowers/specs/2026-12-12-animal-roulette-design.md`

## Global Constraints
- 5마리 보임, 칸 너비 = 띠 너비/5. 가운데 확대 1.25배. 상수: FLICK=0.006 칸/ms, DECEL=0.00002 칸/ms², DRIFT=0.0004 칸/ms, IDLE=3000ms.
- 세로 페이지 스크롤을 막지 않는다. 장식이므로 aria-hidden 유지.

## Review Focus
1. 세게 밀어도 결과 위치가 항상 정수 칸 — releaseTarget 테스트.
2. 느린 짧은 끌기 → 정확히 1칸 — 테스트.
3. 시작 화면을 떠나면 루프 정지(배터리) — 브라우저 확인.
4. reduced-motion 에서 저절로 흐르지 않음 — 코드 확인.

### Task 1: 순수 함수 (js/roulette.js) + tests/roulette.test.js
- Produces: `wrapOffset(i, pos, n): number` ([-n/2, n/2) 범위의 i-pos), `releaseTarget(pos, startPos, v): number`(정수), `settleDuration(dist): number`(300~2600), `easeOut(t): number`.
- 테스트: wrapOffset(0, 15.5, 16)===0.5, wrapOffset(15, 0, 16)===-1; releaseTarget(3.1, 3, 0.001)===4, releaseTarget(2.95, 3, -0.001)===2, releaseTarget(3.05, 3, 0)===3, releaseTarget(5.4, 3, 0.001)===5, 세게(v=0.03)면 정수이고 ≥ 3+15; settleDuration(0)===300, settleDuration(1000)===2600; easeOut(0)=0, easeOut(1)=1, 단조 증가.
- [ ] RED → 구현 → GREEN → 커밋

### Task 2: mountRoulette + 화면 연결
- index.html: `.sticker-sheet` → `<div class="roulette" id="roulette" aria-hidden="true"><div class="roulette-track"></div></div>`
- app.js: boot 에서 `roulette = mountRoulette($('roulette'), TYPES.map(t => CHARACTERS[t].emoji))`; goStart 에서 `roulette.start()`; show() 가 sc-start 아닐 땐 루프가 스스로 멈춤(el.offsetParent===null 검사).
- css: mask 그라데이션, 스티커 원(지름 62px, 글자 34px, 기존 테두리·그림자·기울기), 높이 96px.
- [ ] npm test GREEN, 브라우저 확인(흐름, 살짝/세게 밀기, 세로 스크롤, 화면 이동 시 정지), 커밋
