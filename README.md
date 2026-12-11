# 나는 어떤 동물일까? 성향 테스트

청년부 소그룹 아이스브레이킹용 성향 테스트입니다. 질문 20개에 답하면 나와 닮은 동물 캐릭터와 성향이 닮은 성경 인물이 나오고, 조원들 결과를 한 화면에 넣으면 조 궁합을 보여 줍니다. 서버나 저장소 없이 정적 파일만으로 동작합니다.

## 글 고치기 (엑셀)
- 질문, 가중치, 캐릭터 설명, 기도문, 성경 인물, 궁합 글, 조 유형 글, 점수 숫자는 모두 `content/` 폴더의 CSV 파일에 있습니다.
- 어떤 파일의 어떤 칸이 화면 어디에 나오는지, 엑셀 저장·업로드 방법은 **[content/README.md](content/README.md)** 에 정리해 두었습니다.
- 코드: CSV 읽기·검사는 `js/content.js`, 점수 계산은 `js/logic.js`, 화면은 `js/app.js`.
- `npm test` 로 코드와 글 파일을 함께 검사할 수 있습니다 (Node 18 이상).

## 로컬에서 보기
```bash
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```
`index.html` 을 파일로 바로 열면 글 파일(CSV)을 불러오지 못하니 꼭 서버로 여세요.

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
- 설계 문서: `docs/superpowers/specs/`
