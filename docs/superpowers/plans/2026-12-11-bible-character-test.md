# 성경 동물 캐릭터 테스트 MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 12문항 테스트 → 성경 인물 동물 캐릭터 결과 → 리더가 조원을 입력하면 조 궁합을 보여주는 정적 웹페이지 MVP.

**Architecture:** 정적 파일만. 순수 계산 로직(`js/logic.js`)과 문구 데이터(`js/data.js`)를 ES 모듈로 분리해 Node 내장 테스트러너로 검증하고, 화면(`js/app.js` + `index.html` + `css/style.css`)은 이 둘을 import 한다. 서버·저장소 없음. GitHub Pages 루트 배포.

**Tech Stack:** HTML/CSS/vanilla JS (ES modules), Node 18+ `node --test` (테스트 전용, 의존성 없음), html2canvas 1.4.1 CDN, Google Fonts(Jua + Noto Sans KR).

**Spec:** `docs/superpowers/specs/2026-12-11-bible-character-test-design.md`

## Global Constraints
- 결과/조원 정보를 서버로 보내지 않는다. localStorage 키 하나(`bct.mine`)만 사용.
- 문항 12개, 축당 3개, A/B 2지선다, 축별 다수결.
- 짝 점수: 기본 72 / S·N 같음 +10 / T·F 같음 +5 / E·I 다름 +5 / J·P 같음 +4, 다름 +2 / 같은 유형끼리 89 고정.
- 등급: 93+ "천생연분" · 87+ "찰떡궁합" · 81+ "환상의 콤비" · 그 외 "티격태격 성장형".
- 조 점수: 짝 평균 + (서로 다른 기질 수 − 2) × 1.5, 반올림, 70~99로 제한. 멤버 2~12명.
- 조 유형 우선순위: 한 기질 과반(>50%) → 왕국 / 4기질 모두 → 노아의 방주형 / 그 외 → 밸런스 조. "없는 기질" 경고는 항상.
- 기질: NF 💛 공감러, NT 💙 전략가, SJ 💚 살림꾼, SP 🧡 행동파.
- 캐릭터 매핑은 spec 표 그대로(ISTJ 누가 🦉 … ENTP 에스더 🦚).
- 성경 구절은 따옴표 인용 금지: 장절 + 우리 말 한 줄 요약.
- 문구: "~해요" 체, 과장·밈 OK, 비하·외모·성별 고정관념·말씀 조롱 금지. IVF 문구 복제 금지.
- 모바일 우선(375px 폭에서 가로 스크롤 없음).

## Review Focus
1. 이름에 `,` `:` `#` 공백·이모지가 들어간 조원 → 조 링크 왕복 후 이름 그대로 복원 (Task 1 테스트).
2. 잘못된 `?type=ABCD` 또는 소문자 `?type=enfp` → 소문자는 대문자로 처리, 잘못된 값은 시작 화면 (Task 1 `parseType` 테스트).
3. 조원 1명 이하 → 점수 대신 "2명 이상 넣어주세요" 안내, 12명 초과 추가 버튼 비활성 (Task 1 `teamScore` null 테스트 + Task 3 수동 확인).
4. 조원 2명일 때 축 쏠림 코멘트가 매번 뜨지 않게 → 3명 이상일 때만 (Task 1 `axisComments` 테스트).
5. html2canvas CDN 실패/오프라인 → 이미지 저장 버튼만 숨김, 나머지 동작 (Task 3 수동 확인).

---

### Task 1: 계산 로직 모듈

**Files:**
- Create: `package.json` (`{"type":"module","scripts":{"test":"node --test tests/"}}`)
- Create: `js/logic.js`
- Test: `tests/logic.test.js`

**Interfaces:**
- Produces (모두 named export, 순수 함수):
  - `scoreAnswers(answers: string[]) -> string` — 글자 배열(예 `['E','N','I',…]`, 12개) → `'ENFP'`. 축 순서 EI, SN, TF, JP.
  - `parseType(s: string|null) -> string|null` — 대문자화 후 16유형 중 하나면 반환, 아니면 null.
  - `temperament(type) -> 'NF'|'NT'|'SJ'|'SP'`
  - `pairScore(a, b) -> number`
  - `grade(score) -> string`
  - `topMatches(type, n=2) -> string[]` — 자기 자신 제외 점수 내림차순, 동점은 유형 문자열 오름차순.
  - `pairKey(t1, t2) -> string` — 기질 두 개를 정렬해 `'NF-SJ'` 형태.
  - `teamScore(types: string[]) -> number|null` — 2명 미만 null.
  - `teamType(types) -> 'NF'|'NT'|'SJ'|'SP'|'ARK'|'BALANCE'`
  - `missingTemps(types) -> string[]` — 없는 기질 코드, 순서 NF,NT,SJ,SP.
  - `axisCounts(types) -> {E,I,S,N,T,F,J,P}`
  - `axisComments(types) -> string[]` — 키 `'E'|'I'|…` 목록: 3명 이상이고 한 축의 소수 쪽이 0~1명이면 다수 쪽 글자를 반환. (문구는 data.js에서 키로 조회)
  - `bestAndWorst(members:{name,type}[]) -> {best:[i,j,score], worst:[i,j,score]}|null` — 2명 미만 null. 동점은 먼저 나온 쌍.
  - `encodeTeam(members:{name,type}[]) -> string`, `decodeTeam(hash: string) -> {name,type}[]` — 형식 `team=<encodeURIComponent(name)>:<TYPE>,...`; 잘못된 항목은 건너뜀.

- [ ] **Step 1: 실패하는 테스트 작성** (`node:test` + `node:assert/strict`)
  - `scoreAnswers(['E','E','I','S','N','N','T','F','F','J','J','P'])` → `'ENFJ'` (순서 섞여도 글자만 셈: 입력 배열을 섞어도 같은 결과)
  - `parseType('enfp')==='ENFP'`, `parseType('ABCD')===null`, `parseType(null)===null`
  - `temperament('ENFP')==='NF'`, `('INTJ')==='NT'`, `('ISFJ')==='SJ'`, `('ESTP')==='SP'`
  - `pairScore('ENFP','INFJ')===94` (72+10+5+5+2)
  - `pairScore('INFJ','ENFJ')===96` (72+10+5+5+4)
  - `pairScore('ESTJ','INFP')===79` (72+0+0+5+2)
  - `pairScore('ISTJ','ISFP')===84` (72+10+0+0+2)
  - `pairScore('ISTJ','INFP')===74` (최저: 72+0+0+0+2)
  - `pairScore('ENFP','ENFP')===89`, `pairScore(a,b)===pairScore(b,a)` (16×16 전수 대칭 확인), 모든 값 74~96 범위
  - `grade(93)==='천생연분'`, `grade(87)==='찰떡궁합'`, `grade(81)==='환상의 콤비'`, `grade(80)==='티격태격 성장형'`
  - `topMatches('ESTJ')` 길이 2, `'ESTJ'` 미포함
  - `pairKey('SJ','NF')==='NF-SJ'`
  - `teamScore(['ENFP'])===null`; `teamScore(['ENFP','INFJ'])===93` (둘 다 NF라 서로 다른 기질 1개: 94 − 1.5 = 92.5 → 93)
  - `teamType(['ENFP','INFP','INFJ','ISTJ','ESTP','INTJ','ENFJ'])==='NF'` (NF 4/7 과반이 방주형보다 우선)
  - `teamType(['ENFP','INTJ','ISTJ','ESTP'])==='ARK'`, `teamType(['ENFP','INTJ','ISTJ','ISFJ'])==='BALANCE'`, `teamType(['ENFP','INFP','ISTJ','ISFJ'])==='BALANCE'` (2/4는 과반 아님)
  - `missingTemps(['ENFP','ISTJ'])` deep-equals `['NT','SP']`
  - `axisComments(['ENFP','INFP'])` → `[]`; `axisComments(['ENFP','ENTP','ESFP'])` 에 `'E'`,`'P'` 포함, `'N'` 포함(소수 1명)
  - `bestAndWorst([{name:'a',type:'ENFP'}])===null`; 3명 입력 시 best[2] ≥ worst[2]
  - `decodeTeam(encodeTeam(m))` deep-equals `m` where `m=[{name:'김, 도:범#1 🐧',type:'ENFP'},{name:'이',type:'ISTJ'}]`
  - `decodeTeam('team=a:XXXX,b:ISTJ')` → `[{name:'b',type:'ISTJ'}]`; `decodeTeam('')` → `[]`
- [ ] **Step 2: 실패 확인** — Run: `npm test` / Expected: FAIL (module not found)
- [ ] **Step 3: `js/logic.js` 구현** — 위 시그니처대로. `TYPES` 16개 배열도 export.
- [ ] **Step 4: 통과 확인** — Run: `npm test` / Expected: 모든 테스트 PASS
- [ ] **Step 5: Commit** — `git init`(최초 1회) 후 `git add package.json js/logic.js tests/logic.test.js && git commit -m "feat: scoring and compatibility logic"`

### Task 2: 문구 데이터

**Files:**
- Create: `js/data.js`
- Test: `tests/data.test.js`

**Interfaces:**
- Consumes: `TYPES`, `pairKey` from `js/logic.js`
- Produces (named export):
  - `QUESTIONS: {q:string, emo:string, a:{t:string,v:Letter}, b:{t:string,v:Letter}}[]` (12개)
  - `CHARACTERS: Record<Type,{person, animal, emoji, nickname, color, summary:string(3~4문장), shine:string[3], roles:string[2..3], prayer:string, reading:string, verse:{ref:string, gist:string}, askMe:string[2]}>`
  - `TEMPS: Record<'NF'|'NT'|'SJ'|'SP',{name, emoji, color, missing:string}>`
  - `TEMP_PAIRS: Record<pairKey,{nick, text, activity, caution, question}>` (10개)
  - `TEAM_TYPES: Record<'NF'|'NT'|'SJ'|'SP'|'ARK'|'BALANCE',{name, emoji, tag, text, activity}>`
  - `AXIS_COMMENTS: Record<'E'|'I'|'S'|'N'|'T'|'F'|'J'|'P', string>` (예: P → "모임 장소는 당일에 정해집니다")

- [ ] **Step 1: 실패하는 데이터 검증 테스트**
  - `QUESTIONS.length===12`; 각 문항 `a.v`,`b.v`는 같은 축의 서로 다른 글자; 축별 3문항; `a.v`가 E/S/T/J인 문항 수가 12개 전부는 아님(위치 섞임); 같은 축이 연속 두 문항 이상 붙지 않음
  - `Object.keys(CHARACTERS)` 정렬 == `TYPES` 정렬; 각 캐릭터 필드 존재·비어있지 않음, `shine.length===3`, `askMe.length===2`; `verse.gist`에 `"` 또는 `“` 없음
  - spec 매핑 일치: `CHARACTERS.ENFP.person==='베드로' && emoji==='🐧'`, `CHARACTERS.ESTJ.person==='드보라' && emoji==='🐝'`, `CHARACTERS.INTJ.person==='노아' && emoji==='🦫'` (16개 전부 표로 검증)
  - `TEMP_PAIRS` 키 10개 = 4기질 모든 조합의 `pairKey`
  - `TEAM_TYPES` 키 6개, `AXIS_COMMENTS` 키 8개, `TEMPS` 4개 각 `missing` 존재
- [ ] **Step 2: 실패 확인** — `npm test` → FAIL
- [ ] **Step 3: `js/data.js` 작성** — spec의 톤 가이드·상황(소그룹, 수련회, 단톡방, 예배 후 식사 메뉴, 직장/학교, 봉사 준비) 반영. 기질 이름·동물은 Global Constraints 그대로. 새 그룹원 간 대화 질문(`askMe`, `question`)은 가볍고 답하기 쉬운 것으로.
- [ ] **Step 4: 통과 확인** — `npm test` → PASS
- [ ] **Step 5: Commit** — `git commit -m "feat: questions, characters and compatibility copy"`

### Task 3: 화면 (시작·질문·결과·조 궁합)

**Files:**
- Create: `index.html`, `css/style.css`, `js/app.js`

**Interfaces:**
- Consumes: Task 1 전체 export, Task 2 전체 export
- Produces: 없음 (최종 화면)

동작 요구 (spec "화면 구성" 1~4 그대로):
- 화면 4개를 `<section class="screen">`로 두고 한 번에 하나만 보임.
- 라우팅: 로드 시 `?type=` → `parseType` 유효하면 결과 화면(공유받은 결과, "나도 해보기" 버튼); `#team=` 있으면 조 궁합 화면에 `decodeTeam` 결과 채움; 둘 다 없으면 시작. localStorage `bct.mine`(유형 문자열) 있으면 시작 화면에 "내 결과 다시 보기" 버튼.
- 질문: 진행바 `n / 12`, A/B 버튼 탭 시 바로 다음 문항, 이전 버튼(1번에선 숨김). 끝나면 `scoreAnswers` → localStorage 저장 → 결과.
- 결과: spec 3)항 요소 전부 + `topMatches` 2개 카드 + `askMe` 2개.
- 조 궁합: 멤버 행(이름 input + 16유형 select "🐧 베드로 (ENFP)" + 삭제). 내 결과 있으면 첫 행 자동(이름 빈칸). 최대 12행, 초과 시 추가 버튼 disabled. 입력이 바뀔 때마다 즉시 재계산 + `history.replaceState`로 `#team=` 갱신. 2명 미만이면 결과 영역 대신 안내문.
- 결과 영역 순서: 조 점수+등급 → 조 유형(TEAM_TYPES) → 기질 분포 바 → 4축 바 → `missingTemps` 경고 + `axisComments` 코멘트 → 베스트/티격태격 짝(TEMP_PAIRS 문구 + question) → 전체 짝 목록 `<details>`.
- 링크 복사: `navigator.clipboard.writeText`, 실패 시 `prompt` 대신 화면 안 텍스트 박스 선택. 이미지 저장: `window.html2canvas` 없으면 버튼 `hidden`.
- 디자인: 귀엽고 밝게, 캐릭터별 `color`를 이모지 배경 원에 사용, 기질 색 배지, 둥근 카드, 큰 터치 영역(최소 44px).

- [ ] **Step 1: 마크업·스타일·app.js 작성**
- [ ] **Step 2: 로컬 서버로 확인** — Run: `python3 -m http.server 8000` → 브라우저(375px 폭)에서:
  - 12문항 전부 A만 선택 → 결과 유형이 `scoreAnswers`와 일치, 모든 섹션 표시, 콘솔 에러 없음
  - `?type=enfp` → 베드로 결과, `?type=ZZZZ` → 시작 화면
  - 조 화면에 Review Focus 1번 이름 포함 4명 입력 → 링크 새 탭에서 열어 동일 복원
  - 1명만 → 안내문, 12명 → 추가 버튼 비활성
  - html2canvas 스크립트 태그 주석 처리 후 새로고침 → 이미지 버튼만 사라짐
- [ ] **Step 3: `npm test` 재실행** → PASS
- [ ] **Step 4: Commit** — `git commit -m "feat: quiz, result and team screens"`

### Task 4: 배포 안내

**Files:**
- Create: `README.md` (테스트 실행법, 로컬 실행, GitHub Pages 배포: 저장소 생성 → push → Settings › Pages › Deploy from branch `main` / root, 문구 수정 위치 `js/data.js`)

- [ ] **Step 1: README 작성**
- [ ] **Step 2: Commit** — `git commit -m "docs: readme with deploy steps"`
- GitHub 저장소 생성·push는 사용자 확인 후 진행 (외부 공개 동작).
