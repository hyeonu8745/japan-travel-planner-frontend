# TabiMate 프론트엔드

React와 Vite 기반 일본 여행 플래너입니다.

## 실행과 검사

`npm ci`로 설치한 뒤 `npm run dev`로 실행합니다. `npm run lint`로 코드 검사를, `node --test tests/*.test.mjs`로 테스트를 실행합니다. `npm run build`는 배포 파일을 `dist`에 생성합니다.

## Spring Boot 시험 배포

개발에서는 로컬 API를 사용하고, 운영 빌드에서는 같은 도메인의 `/api`를 사용합니다. 지도를 사용할 때는 빌드 환경에 `VITE_GOOGLE_MAPS_API_KEY`를 설정하세요. `npm run build` 후 `dist/` 안의 파일을 Spring 프로젝트의 `src/main/resources/static/`에 복사합니다. 직접 접속한 화면 주소는 서버에서 `index.html`로 연결하고 API와 정적 파일 요청은 각 경로에서 처리합니다.

원본 일러스트와 디자인 시안은 `design-assets/`에 보관하고, 서비스와 이미지 도감은 WebP를 사용합니다. 이전 빌드를 덮어쓰기만 하면 옛 PNG가 서버에 남을 수 있으므로 새 배포 묶음에는 이번 빌드의 프론트 파일만 포함하세요.

서버에서는 HTML을 재검증하도록 설정하고, 파일명에 해시가 붙은 JS와 CSS에만 장기 캐시를 적용하세요. 이전 화면을 열어 둔 사용자도 이동할 수 있도록 배포 전환 중에는 이전 버전의 JS와 CSS를 잠시 함께 제공하세요.

## Cloudflare Pages 배포

1. Pages 프로젝트에 프론트 저장소와 실제 배포 브랜치를 연결합니다. 저장소 루트를 기준으로 빌드 명령은 `npm run build`, 출력 디렉터리는 `dist`입니다. Node 버전은 `.node-version`에 맞춥니다.
2. Pages 빌드 환경 변수에 `VITE_API_BASE_URL`과 `VITE_GOOGLE_MAPS_API_KEY`를 설정합니다. 로컬에서 운영 빌드를 시험할 때는 `.env.production.example`을 `.env.production.local`로 복사해 실제 값으로 교체합니다. 환경 변수가 바뀌면 다시 빌드합니다.
   - API 값은 백엔드의 HTTPS 주소입니다. 요청 경로에 이미 `/api`가 들어가므로 예시는 `https://api.example.com`입니다. 같은 출처에서 `/api`를 백엔드로 전달하도록 구성한 경우에만 빈 값으로 둡니다.
   - 지도 값은 Maps JavaScript API용 브라우저 키입니다. Google Cloud의 웹사이트 제한에 실제 프론트 주소를 등록합니다. Vite 환경 변수는 브라우저에서 볼 수 있습니다.
3. 도메인이 정해지면 Pages 프로젝트의 **Custom domains**에서 먼저 등록하고 안내에 따라 DNS를 연결합니다. 프론트가 `https://www.example.com`이면 API는 `https://api.example.com`처럼 같은 사이트의 HTTPS 주소로 구성합니다. 백엔드 CORS에는 프론트의 정확한 출처와 쿠키 허용 설정이 필요합니다. `pages.dev` 미리보기와 다른 사이트의 API를 조합하면 현재 `SameSite=Lax` 갱신 쿠키가 전송되지 않습니다.
4. 연결 후 `/guide`와 로그인한 플래너 URL을 직접 새로고침하고 로그인 유지·로그아웃·지도 표시를 확인합니다. 최상위 `404.html`이 없는 이 프로젝트에서는 Pages가 클라이언트 경로 요청을 `index.html`로 연결합니다.

[사용자 도메인 연결](https://developers.cloudflare.com/pages/configuration/custom-domains/) · [Pages의 SPA 경로 처리](https://developers.cloudflare.com/pages/configuration/serving-pages/)
