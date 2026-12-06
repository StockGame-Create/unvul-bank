# unvul-bank
수학 문제를 모으고 한글(HWPX) 시험지로 내보내는 앱. Cloudflare Worker가 앱(`public/`), Google 로그인, 선생님 신청/승인, 문항 저장(GitHub Release), 학생용 자료실을 맡습니다.

## 화면
| 주소 | 누가 | 내용 |
|---|---|---|
| `/` | 누구나 | 소개 · 로그인 · 선생님 신청 |
| `/student.html` | 로그인한 누구나 | 자료실(검색·필터·북마크). 정답·풀이는 **확인 버튼을 눌러야** 보임 |
| `/teacher.html` | 승인된 선생님·관리자 | 내 문항(작성·수정·AI 업로드·HWPX 내보내기) / 자료실 탭 |
| `/admin.html` | 관리자 | 선생님 신청 승인·거절 |

## 문항의 필수 항목
비고(2028 수능 과목) · 단원 · 난이도 · 출제연도 · 본문 · 정답 · 풀이. 하나라도 비면 저장되지 않고, 업로드 화면에서도 저장 대상에서 빠집니다.
- 비고: 공통수학1·공통수학2(고1), 대수·미적분Ⅰ·확률과 통계(고2·3). 단원·소단원은 과목에 맞게 골라요. 목록은 `public/js/util.js`의 `CUR`.
- **자료실에는 필수 항목이 모두 채워진 문항만 공개**됩니다. 예전 문항은 "보완 필요"로 표시돼요.
- 정답·풀이는 자료실 목록 응답에 들어 있지 않고, 학생이 확인 버튼을 누르면 `/api/library/answer`로 따로 받아와요.

## 설정
1. Google Cloud Console → OAuth 클라이언트(웹 애플리케이션), 승인된 리디렉션 URI에 `https://<배포주소>/auth/callback`
2. `wrangler.toml`의 `ADMIN_EMAIL`, `GOOGLE_CLIENT_ID`, `GH_REPO`
3. `npx wrangler secret put GH_TOKEN` / `GOOGLE_CLIENT_SECRET` / `SESSION_SECRET` / `GEMINI_API_KEY`
4. `npx wrangler deploy`

## 개인정보 주의
선생님 이메일과 문항이 Release 파일에 저장됩니다. **private 저장소**를 `GH_REPO`로 쓰세요.

## AI(OCR·분류·풀이)
무료 Google Gemini 모델을 차례로 돌려 씁니다(`src/ai.js`의 `DEFAULT_MODELS`, 또는 `wrangler.toml`의 `GEMINI_MODELS`). 올린 내용이 Google의 서비스 개선에 쓰일 수 있으니 개인정보가 담긴 자료는 올리지 마세요. AI가 적은 정답·풀이는 틀릴 수 있으니 저장 전에 확인하세요.

## 아이콘
모든 아이콘은 Lucide(`lucide@1.71.0`)입니다. HTML에는 `<i data-lucide="이름"></i>`, 스크립트에서는 `ic('이름')` 후 `icons()`.

## 단축키 (선생님 화면)
`N` 새 문항 · `U` 문제 업로드 · `/` 검색 · `Ctrl+S` 편집창 저장
