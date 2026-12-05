# unvul-bank
수학 문제은행 + HWPX 내보내기. Cloudflare Workers가 앱(public/)과 API(/api/db)를 함께 서빙하고,
문항 데이터는 GitHub Release 자산에 저장합니다.

## 배포
1. 데이터 저장용 **private** 저장소 생성 (예: `unvul-bank-data`) 후 `wrangler.toml`의 `GH_REPO` 수정
2. 해당 저장소에만 Contents 읽기/쓰기 권한을 준 fine-grained 토큰 발급
3. `npx wrangler secret put GH_TOKEN` / `npx wrangler secret put APP_TOKEN` (APP_TOKEN은 앱 로그인용 비밀번호)
4. `npx wrangler deploy`

## 로컬 개발
`npx wrangler dev` (모듈 import 때문에 file://로는 열리지 않습니다)
