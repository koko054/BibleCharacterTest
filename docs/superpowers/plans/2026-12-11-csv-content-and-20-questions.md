# CSV 콘텐츠 + 20문항 + 동물 메인 표현 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 문구·가중치를 `content/*.csv`로 옮겨 엑셀로 관리하게 하고, 20문항 가중 채점 + 서브 캐릭터 + 동물 메인/성경 인물 카드 표현으로 바꾼다.

**Architecture:** `js/content.js`가 CSV 파싱·검증·조립을 맡는 순수 모듈(브라우저와 Node 테스트가 공유). `js/logic.js`는 설정값(settings)과 문항 가중치를 인자로 받도록 확장. `js/app.js`는 시작 시 7개 CSV를 fetch → `buildContent` → 오류 있으면 오류 화면, 없으면 기존 흐름. `js/data.js`는 삭제.

**Tech Stack:** 기존과 동일 (vanilla ES modules, `node --test`, html2canvas CDN). 신규 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-11-csv-content-and-20-questions-design.md` (기반: `2026-12-11-bible-character-test-design.md`)

## Global Constraints
- CSV: UTF-8(BOM 허용), 쉼표, 큰따옴표 인용(`""` 이스케이프, 칸 안 줄바꿈 허용), CRLF/LF 모두. 첫 칸이 `#`으로 시작하는 줄과 완전히 빈 줄은 무시. 주석 아닌 첫 줄 = 헤더.
- 파일·칸 이름은 spec 표 그대로. settings 기본값: pair_base 72, sn_same 10, tf_same 5, ei_diff 5, jp_same 4, jp_diff 2, same_type 89, grade_1 93, grade_2 87, grade_3 81, team_diversity_bonus 1.5, team_min 70, team_max 99, sub_threshold 0.6.
- 오류 메시지 형식: `content/<파일> <N>번째 줄: <설명>` (N = 파일의 실제 줄 번호, 1부터).
- 동점: 그 축의 첫 문항(표시 순서상) 답을 따름.
- 서브 캐릭터: 다수 쪽 비율 ≤ sub_threshold 인 축 중 다수 비율이 가장 낮은 축 하나 뒤집기, 동률이면 EI→SN→TF→JP 순. `?type=` 공유 결과에선 비율 막대·서브 캐릭터 숨김.
- 동물 메인: title/summary/prayer/shine/roles/ask 에 성경 인물 이름 금지. 인물은 "나와 닮은 성경 인물" 카드(person, person_why, reading, verse)에만. 조 화면·짝꿍·선택 목록은 `🐧 펭귄 (ENFP)` 형식.
- 기존 금지사항 유지: 서버 전송 없음, 구절 따옴표 인용 금지, 비하·고정관념·말씀 조롱 금지.

## Review Focus
1. 엑셀이 저장한 CSV(BOM + CRLF + 칸 안 줄바꿈·쉼표·따옴표) → 원문 그대로 읽힘 (Task 1 테스트).
2. 엑셀이 끝에 붙이는 빈 칸·빈 줄(`,,,,`) → 무시, 오류 아님 (Task 1 테스트).
3. weight 칸 비움 → 1로 처리; `0`, `-1`, `abc` → 오류 (Task 1 테스트).
4. 파일 하나 fetch 실패(404 / file://) → 어떤 파일인지와 서버로 열라는 안내가 화면에 (Task 4 수동 확인).
5. 축 전부 같은 weight에서 2.5:2.5 같은 동점 (weight 0.5 섞임) → 첫 문항 규칙 (Task 2 테스트).

---

### Task 1: CSV 파서 + 콘텐츠 조립·검증 모듈

**Files:**
- Create: `js/content.js`
- Test: `tests/content.test.js`

**Interfaces:**
- Produces:
  - `CONTENT_FILES = ['questions','characters','temperaments','temp_pairs','team_types','axis_comments','settings']`
  - `DEFAULT_SETTINGS` (Global Constraints 값)
  - `parseCSV(text: string) -> {header: string[], rows: {line: number, cells: Record<string,string>}[]}` — 값은 trim.
  - `buildContent(texts: Record<fileName, string>) -> {content, errors: string[]}` — `content = {QUESTIONS, CHARACTERS, TEMPS, TEMP_PAIRS, TEAM_TYPES, AXIS_COMMENTS, SETTINGS}`
    - QUESTIONS: `{emo, q, a:{t,v}, b:{t,v}, weight:number}[]`
    - CHARACTERS[type]: `{animal, emoji, title, color, summary, shine:[3], roles:[2..3], prayer, askMe:[2], person, personWhy, reading, verse:{ref,gist}}`
    - TEMPS / TEMP_PAIRS / TEAM_TYPES / AXIS_COMMENTS: MVP data.js와 같은 모양
    - SETTINGS: DEFAULT_SETTINGS 에 settings.csv 값 덮어쓰기(숫자)
- [ ] **Step 1: 실패하는 테스트** — 
  - `parseCSV('﻿# 설명\r\na,b\r\n"x, ""y""",2\r\n"줄\n바꿈",3\r\n,,\r\n')` → header `['a','b']`, rows 2개, `rows[0].cells.a==='x, "y"'`, `rows[0].line===3`, `rows[1].cells.a==='줄\n바꿈'`
  - 최소 유효 fixture(16유형 등 모두 갖춘 텍스트 묶음을 테스트 안 헬퍼로 생성) → `errors.length===0`, weight 빈칸 → 1
  - questions에서 `a_letter=E, b_letter=S` 행 → `'content/questions.csv 3번째 줄'` 로 시작하는 오류
  - weight `0` / `-1` / `abc` → 오류 각 1개
  - characters에서 ENFP 행 삭제 → 오류에 `ENFP` 포함; 중복 행 → 오류
  - temp_pairs 키 `SJ-NF`(정렬 안 됨) → 오류
  - verse_gist 에 `"` → 오류
  - settings `sn_same,열,` → 오류; `sn_same,12` → `SETTINGS.sn_same===12`, 나머지 기본값
  - 어떤 파일 텍스트가 없음 → `content/<파일>.csv 파일이 없어요` 오류
- [ ] **Step 2: 실패 확인** — `npm test` → content.js 없음 FAIL
- [ ] **Step 3: 구현** — 문자 단위 상태머신 파서(인용 안/밖). 검증은 파일별 함수, 행 번호는 `row.line`.
- [ ] **Step 4: 통과 확인** — `npm test` PASS (기존 logic 테스트 포함)
- [ ] **Step 5: Commit** — `feat: csv parser and content validation`

### Task 2: 가중 채점·설정 반영 로직

**Files:**
- Modify: `js/logic.js`, `tests/logic.test.js`

**Interfaces:**
- Consumes: `DEFAULT_SETTINGS` from `js/content.js`
- Produces (변경):
  - `scoreAnswers(answers: string[], questions) -> {type: string, ratios: {EI,SN,TF,JP: number}}` — ratios는 각 축 **첫 글자(E,S,T,J) 쪽 비율** 0~1.
  - `subType(type, ratios, threshold) -> string|null`
  - `pairScore(a, b, s = DEFAULT_SETTINGS)`, `grade(score, s = DEFAULT_SETTINGS)`, `topMatches(type, n=2, s)`, `teamScore(types, s)`, `bestAndWorst(members, s)` — 기본값이면 기존 테스트 값 그대로.
- [ ] **Step 1: 실패하는 테스트**
  - 문항 fixture(축당 5문항, weight 1) 전부 첫 글자 → `{type:'ESTJ', ratios:{EI:1,SN:1,TF:1,JP:1}}`
  - E 3개·I 2개 → `ratios.EI===0.6`
  - 가중 동점: E/I 축 weights [1,0.5,0.5,1,1], 답 I,E,E,E,I → I 2 vs E 2 → 첫 문항 답 I → 결과 첫 글자 `I`, `ratios.EI===0.5`
  - 가중 다수: 같은 weights, 답 E,I,I,E,E → E 3 vs I 1 → `E`, `ratios.EI===0.75`
  - `subType('ENFP',{EI:0.6,SN:0.2,TF:0.4,JP:0.4},0.6)==='INFP'` (EI 다수 0.6 ≤ 0.6, TF·JP 다수 0.6도 같음 → 동률 EI 우선)
  - `subType('ENFP',{EI:0.8,SN:0,TF:0,JP:0},0.6)===null`
  - `pairScore('ENFP','INFJ',{...DEFAULT_SETTINGS, sn_same:20})===104` 형태로 설정 반영 확인; 기존 테스트는 인자 없이 그대로 통과
- [ ] **Step 2: 실패 확인** — `npm test` FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `npm test` PASS
- [ ] **Step 5: Commit** — `feat: weighted scoring, settings and sub character`

### Task 3: CSV 콘텐츠 작성 (20문항, 동물 메인 문구)

**Files:**
- Create: `content/questions.csv`, `content/characters.csv`, `content/temperaments.csv`, `content/temp_pairs.csv`, `content/team_types.csv`, `content/axis_comments.csv`, `content/settings.csv`
- Delete: `js/data.js`, `tests/data.test.js`
- Test: `tests/content-files.test.js`

**Interfaces:**
- Consumes: `buildContent`, `CONTENT_FILES` (Task 1), `scoreAnswers`, `TYPES` (Task 2)
- [ ] **Step 1: 실패하는 테스트** — 디스크의 `content/*.csv`를 읽어 `buildContent` → `errors` 빈 배열; 20문항, 축당 5개; 같은 축 연속 없음; A가 E/S/T/J인 문항 수가 1~19; 각 CSV 첫 줄이 `#` 주석; 16캐릭터 person·emoji가 MVP 매핑 그대로; title/summary/prayer/shine/roles/ask 에 그 캐릭터 person 이름이 들어 있지 않음; settings 값이 DEFAULT_SETTINGS와 같음
- [ ] **Step 2: 실패 확인** — content 폴더 없음 FAIL
- [ ] **Step 3: 작성** — 기존 data.js 문구를 옮기되 캐릭터는 동물 메인으로 재작성(title·summary는 동물 성격, person_why는 성경 이야기 근거). 새 8문항은 청년부 상황. 각 파일 맨 위 `#` 주석 2~4줄(용도, 칸 설명 요약, content/README.md 참고). CSV는 scratchpad 생성 스크립트로 만들어 인용 오류를 피함(스크립트는 커밋하지 않음).
- [ ] **Step 4: 통과 확인** — `npm test` PASS
- [ ] **Step 5: Commit** — `feat: move content to csv, 20 questions, animal-first copy`

### Task 4: 앱을 CSV 로딩·새 결과 화면으로 전환

**Files:**
- Modify: `js/app.js`, `index.html`, `css/style.css`

**Interfaces:**
- Consumes: Task 1 `CONTENT_FILES`, `buildContent`; Task 2 전체
- 동작:
  - 시작 시 `content/<f>.csv`를 `fetch(..., {cache:'no-cache'})`로 병렬 로딩. 실패한 파일이 있으면 `sc-error`에 파일명 + "인터넷 주소(서버)로 열었는지, 파일 이름이 맞는지 확인" 표시. `errors`가 있으면 같은 화면에 목록.
  - 로딩 중엔 "불러오는 중…" 표시.
  - 결과: 이름표 = 동물 이모지 + title + 배지(유형, 기질). 비율 막대 4개(외향/내향, 현실/상상, 논리/감성, 계획/즉흥 + %), 서브 캐릭터 한 줄 카드. 기도 제목 `🐧 펭귄은 이렇게 기도해요`(받침 처리). "나와 닮은 성경 인물" 카드: person, personWhy, reading, verse.
  - 진행바 분모는 문항 수(20 고정 아님).
  - 비율은 localStorage `bct.ratios`(JSON)에 저장해 "내 결과 다시 보기"에서도 표시. `?type=`로 연 남의 결과는 숨김.
  - 조 화면 select·로스터·짝꿍은 `🐧 펭귄 (ENFP)` 형식.
  - 시작 화면 문구: 동물 캐릭터 + 닮은 성경 인물.
- [ ] **Step 1: 구현**
- [ ] **Step 2: 로컬 서버 확인** — `python3 -m http.server 8765`:
  - 20문항 전부 A → 결과 유형 = Node에서 `scoreAnswers` 로 계산한 값, 비율 막대·서브 캐릭터 조건대로
  - `?type=enfp` → 펭귄 + 베드로 카드, 비율·서브 숨김
  - `content/settings.csv`를 잠시 이름 바꿈 → 오류 화면에 settings.csv 언급, 되돌리면 정상
  - questions.csv 한 행 a_letter 비우기 → 오류 화면에 줄 번호, 되돌리면 정상
  - 조 화면 4명 → 동물 표기, 콘솔 에러 없음, 375px 가로 스크롤 없음
- [ ] **Step 3: `npm test`** PASS
- [ ] **Step 4: Commit** — `feat: load csv content, animal-first result with ratios and sub character`

### Task 5: 편집 가이드 문서

**Files:**
- Create: `content/README.md`
- Modify: `README.md`
- [ ] **Step 1: 작성** — 파일별: 무엇에 쓰이는지, 칸별 설명과 화면 위치, 행 수 규칙, 예시. settings 각 키 의미와 점수 계산 예. 가중치·동점·서브 캐릭터 규칙. 엑셀에서 열기/“CSV UTF-8(쉼표로 분리)” 저장, 주석 줄 규칙, GitHub 웹에서 파일 교체 업로드(Add file → Upload files → Commit), 반영 확인과 오류 화면 읽는 법, `npm test`(선택).
- [ ] **Step 2: Commit** — `docs: content editing guide`
