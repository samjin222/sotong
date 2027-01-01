# 소통 — 문맥 통역기 (PWA) · v24 (관리자·지인 등급 분리)

말이 멈추는 틈에 끊어 듣고(VAD), 직전 문맥을 기억해 자연스럽게 번역해 큰 자막 + 음성으로 읽어 주는 실시간 문맥 통역 앱입니다.
v22에서 **Vercel 서버 함수(`/api/translate`) 프록시**를 더해, 지인들은 **짧은 초대 코드만 넣으면** 자기 Gemini API 키 없이 바로 진짜 통역을 써 볼 수 있어요. 내 Gemini API 키는 서버(Vercel 환경변수)에만 있고 브라우저로 절대 나가지 않습니다.
v24에서는 **관리자 코드(ADMIN_CODE)**와 **지인 초대 코드(BETA_CODE)**를 나눠, 내 테스트는 한도 없이·지인 배포는 사람별 한도와 기능 제한으로 돌아갑니다. 지인에게는 **`?invite=코드`가 붙은 링크** 하나만 보내면 코드가 저절로 들어가요.

## 파일 구성 (9개 + `api` 폴더)

| 파일 | 역할 |
|---|---|
| `index.html` | 앱 본체 (HTML+CSS+JS 한 파일) |
| `api/translate.js` | **Vercel 서버 함수** — 초대 코드 확인 후 Gemini로 번역 요청을 대신 보냄 (키는 서버에만) |
| `api/check-code.js` | **Vercel 서버 함수** — 초대·관리자 코드 확인 (`POST { inviteCode }` → `{ ok, tier: 'admin'\|'guest', remaining, limit }`) |
| `manifest.webmanifest` | PWA 설치 정보 (이름 소통, standalone, 세로 고정) |
| `sw.js` | 서비스워커 (cache `sotong-v24`, HTML 네트워크 우선 / 아이콘 캐시 우선 / `/api/`·`/_vercel/`·외부 Gemini 호출은 가로채지 않음) |
| `vercel.json` | `sw.js` no-cache, `manifest.webmanifest` Content-Type, `/api/*` no-store, 함수 실행시간(maxDuration) |
| `icon-192.png`, `icon-512.png` | 앱 아이콘 (any maskable) |
| `apple-touch-icon.png` | iPhone 홈 화면 아이콘 (180) |
| `README.md` | 이 안내 |

## 배포

1. GitHub 웹 → 새 저장소 → **Add file → Upload files** 로 이 zip을 풀어 나온 **파일과 `api` 폴더를 함께** 올린다.
   - 저장소 맨 위에 `index.html`·`sw.js`·`vercel.json` 등이 오고, 그 아래 `api/translate.js`·`api/check-code.js`가 와야 한다. (`api` 폴더를 통째로 끌어다 놓으면 경로가 유지된다)
2. Vercel → **Add New → Project → Import** 로 그 저장소를 연결하고 Deploy. (설정은 기본값 그대로 — `api/` 폴더는 자동으로 서버 함수가 된다)
3. Vercel 프로젝트 → **Settings → Environment Variables** 에 아래를 넣는다.

| 이름 | 값 | 설명 |
|---|---|---|
| `GEMINI_API_KEY` | 내 Gemini API 키 (`AIza…`) | **서버에서만** 쓰이고 브라우저로 절대 나가지 않음 (필수) |
| `BETA_CODE` | 지인들에게 알려 줄 초대 코드 | 쉼표로 여러 개 가능 (예: `MINSU-2027, FRIEND-77`). 앞뒤 공백·대소문자 무시 (필수) |
| `ADMIN_CODE` | 내(관리자) 코드 | 이 코드로 들어오면 **한도 없음·모델 자유**. 내 폰은 이 코드를 한 번만 넣으면 저장됨 (선택) |
| `DAILY_LIMIT` | `1500` | 지인 전체 하루 통역 호출 한도. 비워도 기본 1500 (선택) |
| `PERSON_LIMIT` | `500` | 지인 한 명(코드)당 하루 통역 호출 한도. 비워도 기본 500 (선택) |

4. 환경변수를 넣은 뒤 **Deployments → 맨 위 배포 → ⋯ → Redeploy** 를 한 번 해야 값이 반영된다.
5. 폰에서 https 주소를 연다.
   - Android Chrome: 주소창 오른쪽 ⋮ → **앱 설치**
   - iPhone Safari: **공유** → **홈 화면에 추가**

### 💰 지출 안전장치 (꼭 함께 해 두기)

- 서버의 하루 한도(`DAILY_LIMIT`)는 **Vercel 함수 인스턴스의 메모리**에만 세는 숫자라, 콜드 스타트(잠들었다 깨어남)나 인스턴스가 여러 개로 늘면 0으로 돌아가거나 따로 셀 수 있어요. 그래서 하루 한도는 "보통 이 정도면 충분하다"는 안전선이고, **하드 상한은 Google 쪽에 걸어 두는 것이 확실**합니다.
- [Google AI Studio](https://aistudio.google.com/apikey) 또는 Google Cloud Console → **결제 → 예산 및 알림(Budgets & alerts)** 에서 월 예산(예: 2만 원)을 만들고 50%·90%·100% 알림을 켜 두세요. (알림은 돈을 자동으로 막지는 않으니, 필요하면 할당량(Quota) 한도도 함께 낮춰 둔다)
- 대략적인 감각: `gemini-helium` 문장 한 번 번역은 아주 작은 토큰이라 하루 1500회를 꽉 채워도 월 1~2만 원 안쪽이지만, 모델·환율·요금 변동이 있으니 실제 사용량은 AI Studio 사용량 화면에서 확인하는 것이 정확합니다.

## 지인 테스트 — 초대 코드로 바로 쓰기

0. **링크로 보내기**: `https://<주소>/?invite=지인코드` — 지인이 링크를 누르면 코드가 자동으로 들어가 확인까지 끝나요. (그다음부터는 그 폰에 저장돼서 주소만 열어도 돼요.) 코드는 기기에 저장되지 않고 링크를 연 브라우저의 localStorage(`sotong_invite_code`·`sotong_invite_tier`)에만 남아요.
1. 앱 첫 화면에 뜨는 **`🎟️ 초대 코드만 입력하면 바로 진짜 통역!`** 칸에 초대 코드를 넣고 **확인** → `POST /api/check-code`로 바로 확인되고, 맞으면 그 폰 브라우저(localStorage `sotong_invite_code`)에 저장돼요.
2. ⚙️ 설정 맨 위의 **`🎟️ 초대 코드 (지인 테스트)`** 에서도 넣기·바꾸기·지우기를 할 수 있어요.
3. 초대 코드만 있는 사람은 이렇게 동작해요.
   - 번역 요청은 **`/api/translate`** 로 가고(초대 코드 + 모델 이름만 전송, 내 API 키는 없음), 서버가 Gemini에 대신 요청해요.
   - 모델은 **`gemini-helium`** 고정, **표준 문맥 통역**만 써요. 실시간 동시통역(Live)을 고르면 `"지인 테스트 모드는 표준 문맥 통역(gemini-helium)으로 동작해요!"` 안내와 함께 표준으로 돌아가요.
   - AI 음성(Gemini TTS) 대신 **기기 내장 음성**으로 읽어요.
   - 틀린 코드: `"초대 코드가 맞지 않아요. 다시 확인해 주세요."` / 하루 한도 초과: `"오늘 지인 테스트 통역 한도(500회)를 다 썼어요. 내일 다시 시도해 주세요."`
   - **관리자 코드(`ADMIN_CODE`)** 로 확인되면 등급이 `admin`: 한도 없이, 모델 선택도 그대로 써요. 설정에 `🔑 관리자 코드 저장됨 — 한도 없이 모든 모델 사용 가능` 이라고 보여요.
4. **내 Gemini API 키를 넣은 사람**은 초대 코드가 있어도 **내 키로 Google에 직접** 연결해요(기존 그대로, 프록시·한도와 무관). 키를 지우면 저장된 초대 코드로 돌아가요.

## 쓰는 법

- **🎟️ 초대 코드**: 위 "지인 테스트 — 초대 코드로 바로 쓰기" 참고.
- **⚙️ 설정 → 🔑 Gemini API 키**: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) 에서 받은 키(`AIza…`)를 붙여넣고 저장. 키는 **그 폰 브라우저의 localStorage(`sotong_gemini_key`)에만** 저장되고, 브라우저가 Google Gemini로 직접 보냅니다. 코드·서버에는 키가 없습니다.
- **🌐 통역 엔진** (설정):
  - `표준 문맥 통역 (추천)` — 말이 멈추면 끊어 녹음(MediaRecorder)을 모델(`gemini-helium` 기본 / `gemini-3.5-flash-lite` / `gemini-3.6-flash`)에 보내 문맥까지 살려 번역. 🎙️/📞 모두 이 방식.
  - `실시간 동시통역 (Live)` — 말하는 동안 WebSocket으로 음성을 흘려보내 `gemini-4-live-translate`가 **바로 통역 음성**을 돌려줘요. (내 API 키를 넣은 경우에만 · 초대 코드 전용 모드에서는 표준으로 동작)
- **🎙️ 마이크**: 표준 모드에서는 한 번 누르고 말하면 → 침묵/종료 시 자동으로 끊어 번역. 실시간 모드에서는 실시간 세션 시작/종료.
- **📞 전화**: 표준 모드에서는 계속 들으며 문장이 끝나는 지점(`중간 끊기`: 침묵 1.0초 기본, 최대 10초마다 강제 컷)마다 잘라 번역하고 순서대로 읽어 줘요.
- **▶ 데모 체험**: API 키·초대 코드 없이 모건 프리먼 · 제이미 폭스 대화 4덩어리로 끊어 듣기·문맥 바구니·큰 자막·TTS를 그대로 체험. 🇯🇵 `JA ↔ KO` 모드에서는 일본 여행 회화 4문장으로 바뀝니다.
- **🇯🇵 언어 버튼**(맨 위 `🇺🇸 EN` / `🇯🇵 JA` / `🌐 자동`)과 **방향 버튼**(`EN → KO` / `KO → EN` / `JA → KO` / `KO → JA` / `자동 ↻`):
  - 언어 버튼을 누르면 `🇺🇸 EN ↔ KO` → `🇯🇵 JA ↔ KO` → `🌐 자동` 순으로 바뀝니다. (⚙️ 설정 → `🌐 언어 모드`에서도 바로 고를 수 있어요)
  - 방향 버튼을 누르면 지금 언어 안에서 방향만 딱 바뀝니다: `EN → KO ↔ KO → EN`, `JA → KO ↔ KO → JA`.
  - `자동`은 한국어·영어·일본어를 알아서 감지해, 외국어는 한국어로 / 한국어는 직전에 들린 외국어(일본어 또는 영어)로 옮깁니다.
- **⏭️ 넘기기**: 밀린 대기열과 음성 재생을 비우고 지금 말한 부분부터 다시 듣습니다.
- **루이 버튼**(각 줄 오른쪽 `루이`): 그 문장과 앞선 문맥 2줄을 묶어 공유/복사합니다.
- **직접 입력칸**: 문장을 쳐서 Enter → 문맥까지 반영해 번역(테스트용).
- **문맥 바구니(🧠 문맥 점)**: 직전 3문장(설정 1/2/3/5)을 늘 Gemini 프롬프트에 함께 넘겨 대명사·농담·고유명사를 살립니다.

### 설정 항목

| 항목 | 기본값 | 범위 |
|---|---|---|
| 통역 엔진 | 표준 문맥 통역 | 표준 / 실시간 동시통역 (초대 코드 전용 모드는 표준 고정) |
| 모델(표준) | `gemini-helium` | `gemini-helium` / `gemini-3.5-flash-lite` / `gemini-3.6-flash` (초대 코드 전용 모드는 `gemini-helium` 고정) |
| 중간 끊기 침묵 시간 | 1.0초 | 0.6 ~ 2.0초 |
| 최대 한 덩어리 길이 | 10초 | 6 ~ 15초 |
| 문맥 기억 줄 수 | 3문장 | 1 / 2 / 3 / 5 |
| 자동 음성 출력(TTS) | OFF | ON / OFF |
| 음성 엔진 | 기기 내장 음성 | 기기 내장 / AI 음성 (Gemini TTS · 내 API 키 필요) |
| AI 목소리 | `Kore` | Kore·Aoede·Leda·Fenrir·Puck·Umbriel |
| 말하기 속도 | 1.05x | 0.8 ~ 1.35x |
| 음높이 (톤) | 1.00 | 0.75 ~ 1.35 (기기 음성에만) |

## v24에서 새로 들어온 것 (관리자·지인 등급 분리)

- 코드에 **등급**이 생겼어요: `ADMIN_CODE`(관리자) / `BETA_CODE`(지인). `POST /api/check-code`가 `tier: 'admin' | 'guest'`를 돌려줘요(응답 헤더 `X-Sotong-Tier`).
- **관리자 등급**: 하루 한도 없음, `ALLOWED_MODELS` 안에서 모델 자유(`gemini-3.5-flash-lite`·`gemini-3.6-flash`·`gemini-helium`). 앱 설정에서 모델을 골라 쓸 수 있어요.
- **지인 등급**: `gemini-helium` 서버에서 고정, 하루 한도는 **사람(코드)별 `PERSON_LIMIT`(기본 500)** + **전체 `DAILY_LIMIT`(기본 1500)** 둘 다 검사.
- **링크로 초대 코드 전달**: `?invite=코드`(또는 `?c=코드`)로 열면 코드가 자동으로 들어가 확인까지 끝나고, 주소에서 파라미터를 지워요. 복사·붙여넣기 실수를 없애요.
- 기기·브라우저를 따로 판별하지는 않아요. 등급은 **그 폰 브라우저에 저장된 코드·키**로 정해집니다(localStorage `sotong_invite_code`·`sotong_invite_tier`·`sotong_gemini_key`).
- 서비스워커 캐시 이름 `sotong-v24`.

## v23에서 새로 들어온 것 (대만 번체 중국어 🇹🇼)

- 언어 모드에 **🇹🇼 繁中 ↔ KO** 추가 (`zh-ko` / `ko-zh`). 맨 위 언어 버튼 순환: EN → JA → 繁中 → 자동 → EN.
- 한국어 → 중국어는 **대만에서 쓰는 번체 중국어(繁體中文, 타이완 국어)**로 옮기고 간체자·병음은 쓰지 않아요. 중국어 → 한국어는 대만 현장 표현을 살려 자연스러운 구어체로 옮겨요.
- **자동 모드**가 중국어까지 감지: 외국어(영어·일본어·중국어)는 한국어로, 한국어는 직전에 들린 외국어로. 한자만 있는 문장은 중국어(`zh`)로 판별.
- **🗣️ 중국어 목소리** 선택(`zhVoiceSel`, `zh-TW` 우선)과 `ttsLangFor('zh') = 'zh-TW'`, 설정 `zhVoice` 저장.
- **🇹🇼 대만 여행 회화 데모** 4문장(繁中 ↔ KO) 추가. 음성 미리 듣기(`KO → 繁中`)도 중국어 문장으로.
- 서비스워커 캐시 이름 `sotong-v23`.

## v22에서 새로 들어온 것 (초대 코드 서버프록시)

- **`api/translate.js`**: `POST { inviteCode, mode: 'audio'|'text', model, payload }` → 초대 코드 확인(401), 허용 모델 화이트리스트(`gemini-3.5-flash-lite`·`gemini-3.6-flash`·`gemini-helium`, 그 밖은 `gemini-helium`), 요청 본문 정리(허용 필드만 · 출력 토큰 상한 1024 · 오디오는 `audio/*` MIME만), KST 날짜 기준 하루 전체 한도(`DAILY_LIMIT`, 기본 1500, 넘으면 429), Gemini 호출 후 응답 그대로 반환. 모든 응답에 `X-Daily-Remaining`/`X-Daily-Limit` 헤더.
- **`api/check-code.js`**: `POST { inviteCode }` → 맞으면 `{ ok: true, remaining, limit }`, 틀리면 401 + `"초대 코드가 맞지 않아요. 다시 확인해 주세요."`. (`remaining`은 서버 인스턴스 메모리 기준 참고값)
- 두 함수 모두 Node 18+/20+ 기본 `fetch`만 쓰는 **CommonJS, 의존성 0** — 별도 빌드·`npm install` 필요 없음.
- **앱 화면**: 첫 화면 초대 코드 배너 + ⚙️ 설정 맨 위 초대 코드 칸. 내 키가 있으면 직접 연결, 없고 초대 코드만 있으면 `/api/translate`로 자동 라우팅.
- **서비스워커**: `/api/` 요청은 가로채지도 캐시하지도 않음. 캐시 이름 `sotong-v22`.

## 이전 버전에서 이어지는 기능 (요약)

- **일본어 ↔ 한국어** 통합(`en-ko` / `ko-en` / `ja-ko` / `ko-ja` / `auto`), 일본 여행 회화 데모·미리 듣기.
- **AI 음성 (Gemini TTS)**: 결과가 날 PCM이면 44바이트 WAV 헤더를 씌워 재생, 실패하면 토스트 후 기기 내장 음성으로 자동 대체. 설정의 `🔊 선택한 목소리 미리 듣기`로 미리 확인.
- **실시간 동시통역 (Live Translate)**: WebSocket으로 16kHz PCM을 흘려보내 입력/출력 자막과 24kHz 통역 음성을 실시간 재생.
- **v21**: 통화 종료(`stopCall`) 후 히어로 자막 고침, 기본 모델 `gemini-helium`, Live 출력 음성 선택, 파형(`paintBars`) 등.

## 알아 둘 점

- **Vercel Web Analytics**: `index.html`의 `<head>`에 `window.va` 스텁과 `<script defer src="/_vercel/insights/script.js">`가 들어 있어요. Vercel 프로젝트 → **Analytics** 탭에서 켜면 방문 통계를 볼 수 있습니다. `sw.js`는 `/_vercel/`·`/api/` 요청을 가로채거나 캐시하지 않아요(항상 네트워크로만).
- 표준 모드는 마이크 소리를 `MediaRecorder`로 녹음해 Gemini에 보내고 자막·번역을 받습니다(브라우저 내장 `SpeechRecognition` 불필요).
- 실시간 모드는 WebSocket을 쓰므로 Android Chrome / iPhone Safari의 https(Vercel)에서 동작합니다.
- 파형(VU 미터)은 표준 모드에서 `getUserMedia` + Web Audio `AnalyserNode`로 실제 마이크 소리를 그립니다.
- Bluetooth 이어폰(`viaim` 등)을 끼고 쓰면 내 목소리·통역 음성이 섞이지 않아 훨씬 깨끗해요.
- 앱은 `https`(Vercel)에서만 마이크·PWA 설치가 동작합니다. 초대 코드 확인(`/api/check-code`)도 같은 주소의 서버 함수가 필요해요.
- 대화 기록은 이 폰 브라우저(localStorage)에만 남고, 🧹 지우기로 지울 수 있어요.
- **아직 실제 배포로 확인하지 않은 것**: 이 저장소의 파일을 실제 Vercel에 올려 환경변수 3개를 넣고 초대 코드로 통역이 되는지, 실제 지출이 얼마인지는 배포 후 직접 확인해야 합니다. (로컬에서는 함수 로직만 테스트했어요)
