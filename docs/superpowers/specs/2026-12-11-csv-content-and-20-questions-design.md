# 추가 설계: CSV 콘텐츠 관리 + 20문항 + 서브 캐릭터

작성일: 2026-12-11 · 기반: 2026-12-11-bible-character-test-design.md (MVP)

## 왜
- 리더가 코드 없이 엑셀로 질문·캐릭터·궁합·총평·가중치를 고치고 GitHub에 올리면 바로 반영되게 하고 싶다.
- 축당 3문항이라 답 하나에 결과가 뒤집힌다(이상치에 휘둘림). IVF처럼 문항을 늘리고, 경계선인 사람도 납득할 결과를 보여 주고 싶다.

## 고려한 접근 (콘텐츠 관리)
| 방식 | 장단점 | 결정 |
|---|---|---|
| A. CSV 7개를 사이트가 런타임에 fetch | 설치·변환 없음, 업로드 즉시 반영 / "CSV UTF-8" 저장 필요 | **채택 (사용자 선택)** |
| B. xlsx 1개 + 변환 스크립트 | 한 파일로 보기 편함 / 수정마다 Node 명령 필요 | 기각 |
| C. 구글 시트 공개 CSV | 공동 편집·즉시 반영 / 공개·구글 의존 | 기각 |

## 콘텐츠 파일 (`content/`)
모두 UTF-8(BOM 허용), 쉼표 구분, 큰따옴표 인용(엑셀 기본 형식). **첫 칸이 `#`으로 시작하는 줄은 주석**으로 무시. 주석이 아닌 첫 줄이 헤더.

| 파일 | 행 | 칸 |
|---|---|---|
| questions.csv | 문항 1개 = 1행, 표시 순서 = 행 순서 | emoji, question, a_text, a_letter, b_text, b_letter, weight |
| characters.csv | 16행 | type, animal, emoji, title, color, summary, shine1, shine2, shine3, role1, role2, role3(선택), prayer, ask1, ask2, person, person_why, reading, verse_ref, verse_gist |
| temperaments.csv | 4행 | code(NF/NT/SJ/SP), name, emoji, color, missing |
| temp_pairs.csv | 10행 | pair(NF-SJ 처럼 알파벳순), nick, text, activity, caution, question |
| team_types.csv | 6행 | code(ARK/BALANCE/NF/NT/SJ/SP), name, emoji, tag, text, activity |
| axis_comments.csv | 8행 | letter, comment |
| settings.csv | 설정 1개 = 1행 | key, value, 설명 |

settings 키(기본값 = 현재 MVP 값): pair_base 72, sn_same 10, tf_same 5, ei_diff 5, jp_same 4, jp_diff 2, same_type 89, grade_1 93, grade_2 87, grade_3 81, team_diversity_bonus 1.5, team_min 70, team_max 99, sub_threshold 0.6

## 검증
- 같은 검증 함수를 브라우저와 `npm test`가 함께 사용.
- 규칙: 필수 칸 비어 있음, 16유형·4기질·10조합·6조유형·8글자 누락/중복, 문항의 a/b 글자가 같은 축의 서로 다른 글자인지, weight가 0보다 큰 숫자인지, 각 축 최소 1문항, settings 숫자 여부, verse_gist에 따옴표 금지.
- 브라우저에서 오류가 있으면 시작 화면 대신 "content/파일명 N번째 줄: 무엇이 잘못됨" 목록을 보여 준다(편집자가 바로 고칠 수 있게).
- 파일을 못 불러오면 "로컬에서는 서버로 열어야 한다 / 파일 이름 확인" 안내.

## 채점 변경
- 20문항, 축당 5개, A/B 위치 섞음, 같은 축 연속 금지 (권장, 검증은 경고 없이 테스트에서만 확인)
- 축 점수 = 선택한 글자의 weight 합. 더 큰 쪽이 결과. **동점이면 그 축의 첫 문항 답**을 따름
- 축 비율 = 한쪽 weight 합 / 그 축 전체 weight 합

## 캐릭터 표현 변경: 동물이 메인, 성경 인물은 "나와 닮은 인물"
이유: "공작 에스더"처럼 붙여 쓰면 동물과 인물 사이에 관계가 있는 것처럼 읽히지만 실제로는 임의 배정이라 어색하다.
- 메인 정체성 = 동물 캐릭터: 큰 이모지 + `title`(예: "일단 뛰어드는 펭귄") + 동물 성격으로 쓴 `summary`. summary·title·prayer·shine·roles·ask 에는 성경 인물 이름을 쓰지 않는다.
- 그 아래 별도 카드 **"나와 닮은 성경 인물"**: `person` 이름 + `person_why`(이 성향이 왜 그 인물과 닮았는지 2~3문장, 성경 이야기 근거) + 더 읽어볼 본문(`reading`) + 구절(`verse_ref` + `verse_gist`).
- 기도문 제목: "[동물]은(는) 이렇게 기도해요".
- 찰떡 짝꿍·조 궁합 화면·캐릭터 선택 목록은 동물로 표시 (예: "🐧 펭귄 (ENFP)"), 성경 인물은 결과 화면 카드에만.
- 시작 화면 소개 문구도 "나와 닮은 동물 캐릭터 + 닮은 성경 인물"로 수정. 타이틀은 "내 안의 성경 동물 찾기" → 빌더가 어울리게 조정 가능.

## 결과 화면 추가
- "나의 성향 비율" 막대 4개 (예: 외향 60% · 내향 40%)
- **서브 캐릭터**: 다수 쪽 비율이 sub_threshold(0.6) 이하인 축 중 가장 아슬아슬한 축 하나(동률이면 E/I→S/N→T/F→J/P 순)를 뒤집은 유형을 "이런 모습도 있어요"로 작게 표시. 해당 축이 없으면 표시 안 함
- 서브 캐릭터는 결과 링크(`?type=`)로 열었을 때는 비율 정보가 없으므로 표시하지 않음 (막대도 숨김)

## 문서
- `content/README.md`: 파일별 용도, 각 칸이 화면 어디에 나오는지, 가중치·설정 의미, 엑셀 "CSV UTF-8" 저장법, GitHub 웹 업로드 방법, 오류 메시지 읽는 법
- 루트 README에서 content/README.md로 연결

## 비목표
- 관리자 화면, 구글 시트 연동, 문항 무작위 순서
