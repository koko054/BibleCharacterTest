# 우리 조 단계 화면 + 그라운드 룰 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 「우리 조 궁합」 화면을 ① 궁합 ② 알아가기 ③ 약속 정하기 ④ 약속 카드 4단계로 나누고, 그라운드 룰을 압축해 조 링크에 저장한다.

**Architecture:** 정적 사이트(빌드 없음, ES 모듈). 순수 함수는 `js/logic.js`(링크·압축), 글 파일 조립/검증은 `js/content.js`, 화면은 `js/app.js` + `index.html` + `css/style.css`. 새 글 파일 `content/ground_rules.csv`.

**Tech Stack:** 바닐라 JS, CompressionStream(deflate-raw), html2canvas(이미 있음), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-11-team-steps-and-ground-rules-design.md`

## Global Constraints
- 호칭은 「리더」. 화면·문구 어디에도 「조장」을 쓰지 않는다.
- 필수 항목 없음. 칸을 다 채워야 넘어가거나 복사되게 막지 않는다.
- 옛 조 링크(`#team=…[&name=…]`)는 그대로 열려야 한다.
- 주소 형식: `#team=…&name=…&rules=<값>`, 값 = `z`+base64url(deflate-raw(UTF-8(JSON))) 또는 (CompressionStream 없을 때) `u`+base64url(UTF-8(JSON)).
- JSON: `{ v:1, goal, meet, secret, prayer, disagree, hurt, absent, own, roles:[…] }`, 빈 항목은 넣지 않음. 모두 비면 `rules`를 붙이지 않음.
- 입력 최대 길이: 항목 textarea 200자, 역할 칸 40자.
- 글 파일은 BOM 있는 UTF-8, 첫 줄은 `#` 주석(기존 파일과 같게).
- 시트 문구를 고쳐도 옛 링크 내용이 바뀌지 않게 문구 자체를 저장한다(번호 저장 금지).

## Review Focus
1. 조 이름에 `&`·`#`·한글이 있고 rules도 있는 링크 → 조 이름·조원·약속이 모두 그대로 복원 (Task 1 테스트).
2. `rules` 값이 깨졌거나 잘린 링크 → 조 궁합은 열리고 약속만 비고 토스트 (Task 1 디코드 테스트 + Task 4 확인).
3. 약속을 채운 뒤 조원을 빼거나 추가 → 남은 조원의 역할이 다른 사람에게 옮겨가지 않음 (Task 4 브라우저 확인).
4. 같은 추천 문구를 두 번 누름 → 한 번만 들어감, 200자를 넘기지 않음 (Task 1 `appendChip` 테스트).
5. 캐릭터 고른 조원이 2명 미만 → 단계 표시 비활성, 안내 문구만 (Task 3 브라우저 확인).

---

### Task 1: 링크·압축 순수 함수 (logic.js)

**Files:**
- Modify: `js/logic.js` (encodeTeam/decodeTeamName 근처)
- Test: `tests/logic.test.js`

**Interfaces:**
- Produces:
  - `RULE_KEYS = ['goal','meet','secret','prayer','disagree','hurt','absent','own']` (roles 제외 8개)
  - `RULE_MAX = 200`, `ROLE_MAX = 40`
  - `encodeTeam(members, teamName = '', rulesValue = '')` → 기존 결과 + (`rulesValue` 있으면) `&rules=${rulesValue}` (base64url 이라 추가 인코딩 불필요)
  - `decodeTeamName(hash)` → `&name=` 다음부터 **다음 `&` 전까지**만 디코드
  - `decodeTeamRulesValue(hash): string` → `&rules=` 뒤 원문, 없으면 `''`
  - `async encodeRules(rules: {…, roles?: string[]}): Promise<string>` → 빈 값 정리 후 아무것도 없으면 `''`
  - `async decodeRules(value: string): Promise<object|null>` → 실패 시 `null`. 결과의 각 문자열은 길이 제한으로 자름, roles는 문자열 배열로 정규화.
  - `appendChip(text: string, chip: string, max = RULE_MAX): string` → 이미 포함이면 그대로, 아니면 빈칸이면 chip, 아니면 `text + '\n' + chip`; 결과가 max를 넘으면 원래 text 반환.

- [ ] **Step 1: 실패하는 테스트 작성**

```js
test('team link keeps name and members when rules are appended', () => {
  const m = [{ name: '도범', type: 'ENFP' }, { name: 'a&b', type: 'ISTJ' }];
  const h = encodeTeam(m, '3조 & 사랑방, #1', 'zAbC-_');
  assert.deepEqual(decodeTeam(h), m);
  assert.equal(decodeTeamName(h), '3조 & 사랑방, #1');
  assert.equal(decodeTeamRulesValue('#' + h), 'zAbC-_');
  assert.equal(decodeTeamRulesValue(encodeTeam(m, '3조')), '');
  assert.equal(encodeTeam(m, '', ''), encodeTeam(m));
});

test('rules round-trip through compression and drop empty fields', async () => {
  const r = { goal: '1년 동안 끝까지 함께하기', meet: '', own: '칭찬\n밥', roles: ['간식', ''] };
  const v = await encodeRules(r);
  assert.match(v, /^[zu][A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeRules(v), { v: 1, goal: r.goal, own: r.own, roles: ['간식', ''] });
  assert.equal(await encodeRules({ goal: ' ', roles: ['', ''] }), '');
});

test('compressed rules are shorter than plain encoding for long text', async () => {
  const long = Object.fromEntries(RULE_KEYS.map(k => [k, '나눔에서 들은 이야기는 조 밖에서 하지 않기\n'.repeat(3)]));
  assert.ok((await encodeRules(long)).length < encodeURIComponent(JSON.stringify(long)).length / 2);
});

test('decodeRules returns null for broken values and clamps lengths', async () => {
  assert.equal(await decodeRules('zNOT_VALID'), null);
  assert.equal(await decodeRules('q123'), null);
  assert.equal(await decodeRules(''), null);
  const v = await encodeRules({ goal: '가'.repeat(500), roles: ['나'.repeat(99)] });
  const d = await decodeRules(v);
  assert.equal(d.goal.length, RULE_MAX);
  assert.equal(d.roles[0].length, ROLE_MAX);
});

test('appendChip adds once, on a new line, within max', () => {
  assert.equal(appendChip('', '간식'), '간식');
  assert.equal(appendChip('간식', '찬양'), '간식\n찬양');
  assert.equal(appendChip('간식\n찬양', '찬양'), '간식\n찬양');
  assert.equal(appendChip('가'.repeat(199), '나나'), '가'.repeat(199));
});
```

- [ ] **Step 2:** `npm test` → 새 테스트가 import 실패로 FAIL.
- [ ] **Step 3:** 위 Interfaces대로 구현. base64url: 바이트 → `btoa` 후 `+`→`-`, `/`→`_`, `=` 제거 (Node 22·브라우저 모두 `btoa/atob` 있음). 압축: `new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()`. `typeof CompressionStream === 'undefined'` 이면 `u` 형식. decode는 try/catch 전체를 감싸 `null`.
- [ ] **Step 4:** `npm test` → 모두 PASS (기존 decodeTeamName 테스트 포함).
- [ ] **Step 5:** 커밋 `feat: compressed ground rules in team link`.

---

### Task 2: 글 파일 content/ground_rules.csv

**Files:**
- Create: `content/ground_rules.csv`
- Modify: `js/content.js` (CONTENT_FILES, buildContent), `tests/fixture.js`, `tests/content.test.js`, `tests/content-files.test.js`, `content/README.md`

**Interfaces:**
- Produces: `buildContent(texts).content.RULES` =
  `{ intro: string, fields: [{ key, emoji, title, placeholder, chips: string[] }] }` — fields 순서는 `['goal','meet','roles','secret','prayer','disagree','hurt','absent','own']` (화면 순서, roles 포함 9개). `intro`는 `intro` 줄의 placeholder 칸.
- `CONTENT_FILES` 끝에 `'ground_rules'` 추가 (sources.csv 에 없으면 저장소 파일 사용 — 기존 동작).

- [ ] **Step 1: 실패하는 테스트**
  - content.test.js:
    - `'CONTENT_FILES lists the 8 csv files'` (기존 7개 테스트를 8개로 수정, 마지막이 `ground_rules`)
    - `'ground rules build in screen order with chips split by |'`: fixture로 build → `RULES.fields.map(f=>f.key)` 가 위 9개 순서, 첫 필드 `chips` 가 `['c1','c2']`, `RULES.intro === '소개'`.
    - `'ground rules: unknown key, missing key, empty title are reported'`: `withCell`(또는 직접 텍스트 변경)로 각각 오류 메시지에 `ground_rules.csv` 와 해당 key 포함.
  - fixture.js `validTexts()` 에 `ground_rules`: 헤더 `key,emoji,title,placeholder,chips`, `intro` 줄(placeholder `소개`) + 9개 key 줄(goal 의 chips `c1|c2`).
  - content-files.test.js: `'ground rules use 리더, never 조장'` — 실제 파일 텍스트에 `조장` 없음, `RULES.fields.length === 9`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** buildContent 에 ground_rules 읽기 추가: 칸 `key,emoji,title,placeholder,chips` 필수 헤더, key 는 소문자 그대로 비교(기존 `keyed` 는 대문자화하므로 쓰지 말 것), 중복/모르는 key/빠진 key/title 빈칸 → 오류 (기존 문구 스타일: `content/ground_rules.csv N번째 줄: …`). chips 는 `|` 로 나누고 trim, 빈 것 제거. 반환 content 에 `RULES` 추가.
- [ ] **Step 4:** `content/ground_rules.csv` 작성 — BOM + `#` 주석 2줄(칸 설명, key 바꾸지 말 것, chips 는 | 구분) + 스펙 「처음 넣을 추천 문구」 그대로. 제목·이모지는 스펙 표 그대로(goal 🎯 우리 조 1년 목표 (한 줄), meet 🗓 모임·연락 약속, roles 🙋 역할 나누기, secret 🤫 나눔 지키기, prayer 🙏 기도 제목, disagree 🤝 의견이 다를 때, hurt 💧 서운하거나 힘들 때, absent 🏃 빠지거나 늦을 때, own ✨ 우리 조만의 규칙). placeholder: goal「예: 1년 동안 한 명도 빠짐없이 끝까지 함께하기」, 나머지는 「…어떻게 할지 정해요」 형태로 짧게.
- [ ] **Step 5:** content/README.md 의 「파일별 칸 설명」에 `### ground_rules.csv — 그라운드 룰 추천 문구` 절 추가 (칸 설명, key 목록, `|` 구분, roles 칩은 캐릭터 역할과 합쳐진다는 것, own 칩에 주의보·추천 활동이 자동으로 붙는다는 것, 구글 시트 탭을 새로 연결하려면 sources.csv 에 `ground_rules` 줄 추가).
- [ ] **Step 6:** `npm test` → PASS. 커밋 `content: ground rules csv`.

---

### Task 3: 단계 화면 뼈대 + ① 궁합 + ② 알아가기

**Files:** `index.html` (sc-team), `js/app.js` (openTeam/renderTeam/bind), `css/style.css`

**Interfaces:**
- Consumes: Task 1 `encodeTeam(members, teamName, rulesValue)`, `decodeTeamRulesValue`; Task 2 `RULES`.
- Produces (app.js 내부, Task 4·5 가 씀): `let step = 1`; `goStep(n: 1|2|3|4)` — 단계 표시 갱신·해당 패널만 보이기·`#sc-team` 단계 영역 맨 위로 스크롤; 각 패널 id `step-1`…`step-4`; 단계 표시 버튼 `[data-step]`; 조원 입력은 `<details id="team-edit">` 안.

- [ ] **Step 1:** index.html: 조 이름·조원 입력·추가 버튼을 `<details id="team-edit"><summary>조원 고치기</summary>…</details>` 로 감싼다. 그 아래 `<nav class="steps">` 에 `① 궁합 / ② 알아가기 / ③ 약속 정하기 / ④ 약속 카드` 버튼, 그 아래 `step-1`~`step-4` 섹션, 각 섹션 끝에 이전/다음 버튼(①은 다음만, ④는 이전만).
  - step-1: 지금의 `team-capture`(점수·조 유형) + 「조 결과 이미지 저장」·「조 링크 복사」 + 기질 지도(`#temp-map`) + 성향 밸런스 + 주의보.
  - step-2: 안내 「이제 조끼리 이야기해 봐요」 3줄(스펙 문구 그대로), 조원 카드 `#member-cards`, 짝 카드 `#pair-highlights` + `details.all-pairs`(①에서 이동).
- [ ] **Step 2:** app.js: `#temp-bars` 렌더를 `#temp-map` 4칸으로 교체 — 칸마다 `TEMPS[k].emoji/name`, 테두리 `TEMPS[k].color`, 그 기질 조원 이름표들, 0명이면 class `empty` + 「비어 있어요」. 조원 카드: `이모지 · 이름 · CHARACTERS[t].title`, roles 칩, `「${askMe[0]}」`.
- [ ] **Step 3:** 2명 미만이면 `.steps` 버튼 disabled + 모든 step 패널 hidden + `#team-empty` 표시. 2명 이상이면 현재 `step` 패널 표시.
- [ ] **Step 4:** openTeam: 링크로 열렸고 조원이 있으면 `team-edit.open = false`, 아니면 `true`. 시작 단계는 Task 4 가 rules 유무로 정하므로 여기선 1.
- [ ] **Step 5:** css: `.steps`(가로 4칸, 현재 단계 강조, 좁은 화면에서 줄바꿈 없이 글자 축소), `.temp-map`(2×2 그리드, `.empty` 점선), `.member-card`. 기존 변수(`--line`, `--pop`, `--paper`, 폰트) 재사용.
- [ ] **Step 6:** `npm test` PASS 유지 + 브라우저(로컬 서버, 사용자가 켜 줌)에서: 조원 1명 → 단계 비활성; 2명 → ①·② 이동, 기질 지도 빈 칸 표시, 짝 카드가 ②에만 있음, 「조 결과 이미지 저장」 정상.
- [ ] **Step 7:** 커밋 `feat: split team screen into steps with temperament map`.

---

### Task 4: ③ 약속 정하기 + 링크 저장/복원

**Files:** `index.html` (step-3), `js/app.js`, `css/style.css`

**Interfaces:**
- Consumes: Task 1 `RULE_KEYS, RULE_MAX, ROLE_MAX, encodeRules, decodeRules, appendChip, decodeTeamRulesValue`; Task 2 `RULES`; Task 3 `goStep`.
- Produces: `let rules = {}` (8개 key 문자열), 조원 객체에 `role` 문자열; `rulesFilled(): boolean` (8개 중 하나 또는 역할 중 하나라도 비어 있지 않음); `syncUrl()` — 0.4초 디바운스로 `encodeRules({...rules, roles: 캐릭터 고른 조원의 role 배열})` 후 `history.replaceState`.

- [ ] **Step 1:** step-3 를 `RULES` 로 렌더: 맨 위 `RULES.intro` 와 「추천 문구를 누르면 바로 들어가요. 다 채우지 않아도 괜찮아요.」, 그 뒤 fields 순서대로 제목 + textarea(maxlength 200, placeholder) + 칩 버튼들. roles 필드는 textarea 대신 캐릭터 고른 조원마다 `이름 | input(maxlength 40)` + 그 조원 칩(= `CHARACTERS[t].roles` + `RULES` roles chips, 중복 제거). own 필드 칩 = 파일 chips + 현재 주의보 문장들 + `TEAM_TYPES[teamType(types)].activity`.
- [ ] **Step 2:** 칩 클릭 → `appendChip` 결과를 칸에 넣고 `input` 이벤트와 같은 처리(roles 칩은 `ROLE_MAX`). 입력 → `rules[key]` 또는 `members[i].role` 갱신 → `syncUrl()`. 조원 입력이 바뀌어도 `renderTeam` 이 `syncUrl()` 을 거치도록 기존 `history.replaceState` 호출을 대체.
- [ ] **Step 3:** route/openTeam: `decodeTeamRulesValue(location.hash)` 가 있으면 `await decodeRules` → `null` 이면 토스트 「약속 내용을 읽지 못했어요」 하고 rules 비움; 성공하면 `rules` 채우고 `roles[i]` 를 캐릭터 고른 조원 i번째의 `role` 로. `rulesFilled()` 면 `goStep(4)`, 아니면 `goStep(1)`. (route 는 async 가 되므로 boot 에서 `await` 불필요 — 호출만 유지)
- [ ] **Step 4:** 브라우저 확인: 칩 두 번 → 한 번만; 내용 입력 후 새로고침 → ④로 열리고 내용 그대로; 조원 2번을 빼면 3번의 역할이 3번에 그대로; 주소 끝 rules 값 일부를 지우고 열기 → 토스트 + ①부터 + 궁합 정상; 옛 형식 링크(`#team=a:ENFP,b:ISTJ`) 정상.
- [ ] **Step 5:** `npm test` PASS, 커밋 `feat: ground rules step saved in team link`.

---

### Task 5: ④ 약속 카드 + 공유

**Files:** `index.html` (step-4), `js/app.js`, `css/style.css`

**Interfaces:**
- Consumes: Task 4 `rules`, `rulesFilled()`, 조원 `role`; 기존 `copyText`, `saveImage`.
- Produces: `rulesText(): string` (단톡방용 글).

- [ ] **Step 1:** step-4 에 `<div id="rules-capture" class="capture">`: 제목 「{조 이름 || 우리 조}의 약속」, 조 유형 `emoji name`, 조원 `이모지 이름` 줄, 채운 항목만 `이모지 제목` + 내용(줄바꿈 유지, roles 는 `이름 — 역할` 줄들, 역할 빈 조원은 생략). `rulesFilled()` 가 false 면 카드 대신 「아직 정한 약속이 없어요」 + ③으로 가기 버튼.
- [ ] **Step 2:** 버튼: 「단톡방에 붙여 넣기용 글 복사」(`copyText(rulesText(), …)`), 「약속 카드 이미지 저장」(`saveImage(rules-capture, 'our-group-rules.png')`; saveImage onclone 의 box-shadow 끄기 선택자에 `#rules-capture` 추가), 「이 약속 링크 복사」(`location.href`), 「고치기」(`goStep(3)`). 링크 버튼 아래 안내 「이 링크만 있으면 언제든 다시 볼 수 있어요. 링크를 가진 사람은 누구나 볼 수 있어요.」
- [ ] **Step 3:** `rulesText()`: 첫 줄 `📌 {조 이름 || 우리 조}의 약속`, 빈 줄, 항목마다 `{emoji} {title}` 다음 줄에 내용, 항목 사이 빈 줄, 마지막에 링크.
- [ ] **Step 4:** 브라우저 확인: ④ 카드에 채운 항목만, 이미지 저장 결과가 기울거나 검은 판 없이 나옴, 복사한 글 형식.
- [ ] **Step 5:** `npm test` PASS, 커밋 `feat: ground rules card with text, image and link sharing`.

---

### Task 6: 마무리 확인
- [ ] `grep -rn 조장 index.html js content` → 없음.
- [ ] 개인 결과 → 「우리 조 궁합 보러 가기」 → ①~④ 전체 흐름을 브라우저로 한 번 진행, 모바일 폭(390px)에서 단계 표시·기질 지도 깨짐 없음.
- [ ] 결과를 사용자에게 보고. push 는 사용자에게 물어본 뒤.
