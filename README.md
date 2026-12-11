# 내 안의 성경 동물 찾기

청년부 소그룹 아이스브레이킹용 성향 테스트입니다. 질문 12개에 답하면 성경 인물이 동물 캐릭터로 나오고, 조원들 결과를 한 화면에 넣으면 조 궁합을 보여 줍니다. 서버나 저장소 없이 정적 파일만으로 동작합니다.

## 문구 고치기
- 질문, 캐릭터 설명, 기도문, 궁합 총평, 조 유형 글은 모두 `js/data.js` 에 있습니다.
- 점수 규칙은 `js/logic.js` 의 `pairScore`, `teamScore`, `teamType` 에 있습니다.
- 고친 뒤에는 `npm test` 로 형식이 맞는지 확인하세요 (Node 18 이상).

## 로컬에서 보기
```bash
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```
`index.html` 을 파일로 바로 열면 모듈 로딩이 막히니 꼭 서버로 여세요.

## GitHub Pages 배포
1. GitHub에서 새 저장소를 만듭니다 (Public).
2. 이 폴더를 push 합니다.
   ```bash
   git remote add origin https://github.com/<계정>/<저장소>.git
   git push -u origin main
   ```
3. 저장소 Settings → Pages → Source를 "Deploy from a branch", Branch를 `main` / `/ (root)` 로 저장합니다.
4. 1~2분 뒤 `https://<계정>.github.io/<저장소>/` 에서 열립니다.

## 공유 링크
- 개인 결과: `.../?type=ENFP`
- 조 궁합: 조 화면의 "조 링크 복사" 버튼 (조원 이름과 캐릭터가 링크 안에 담겨요. 서버에 저장되지 않습니다)

## 참고
- 조사 자료: `research/`
- 설계 문서: `docs/superpowers/specs/2026-12-11-bible-character-test-design.md`
