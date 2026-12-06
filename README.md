# unvul-bank
수학 문제은행 + HWPX 내보내기. Cloudflare Worker가 앱(public/), Google 로그인, 선생님 신청/승인, 문항 저장(GitHub Release)을 맡습니다.

## 화면
- `/` 로그인 · 학생 화면 · 선생님 신청 / `/teacher.html` 선생님 화면 / `/admin.html` 신청 관리(관리자만)

## 설정
1. Google Cloud Console → OAuth 클라이언트(웹 애플리케이션) 생성, 승인된 리디렉션 URI에 `https://<배포주소>/auth/callback` 추가
2. `wrangler.toml`의 `ADMIN_EMAIL`, `GOOGLE_CLIENT_ID` 입력
3. `npx wrangler secret put GH_TOKEN` / `GOOGLE_CLIENT_SECRET` / `SESSION_SECRET`(임의의 긴 문자열)
4. 기존 `APP_TOKEN`은 `npx wrangler secret delete APP_TOKEN`
5. `npx wrangler deploy`

## 개인정보 주의
선생님 이메일과 문항이 Release 파일에 저장됩니다. 저장소가 public이면 누구나 내려받을 수 있으니 **private 저장소**를 `GH_REPO`로 쓰세요.
선생님 이메일 선생님 이메일 선생님 이메일
