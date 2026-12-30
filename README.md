# 소통 — 문맥 통역기 (PWA) · v14

말이 멈추는 틈에 끊어 듣고(VAD), 직전 문맥을 기억해 자연스럽게 번역해 큰 자막 + 음성으로 읽어 주는 실시간 문맥 통역 앱입니다.
v14에서는 **일본어 ↔ 한국어** 통역을 같은 앱에 통합했어요. (영어 ↔ 한국어·AI 음성·실시간 동시통역·데모 모두 그대로)

## 파일 (8개, 전부 한 폴더에 평평하게)

| 파일 | 역할 |
|---|---|
| `index.html` | 앱 본체 (HTML+CSS+JS 한 파일) |
| `manifest.webmanifest` | PWA 설치 정보 (이름 소통, standalone, 세로 고정) |
| `sw.js` | 서비스워커 (cache `sotong-v14`, HTML 네트워크 우선 / 아이콘 캐시 우선 / 외부 Gemini 호출은 가로채지 않음) |
| `vercel.json` | `sw.js` no-cache, `manifest.webmanifest` Content-Type |
| `icon-192.png`, `icon-512.png` | 앱 아이콘 (any maskable) |
| `apple-touch-icon.png` | iPhone 홈 화면 아이콘 (180) |
| `README.md` | 이 안내 |

## 배포

1. GitHub 웹 → 새 저장소 → **Add file → Upload files** 로 이 zip을 풀어 나온 **파일 8개를 함께** 올린다. (폴더 없이, `index.html`이 저장소 맨 위에 오게)
2. Vercel → **Add New → Project → Import** 로 그 저장소를 연결하고 Deploy. (설정은 기본값 그대로)
3. 폰에서 https 주소를 연다.
   - Android Chrome: 주소창 오른쪽 ⋮ → **앱 설치**
   - iPhone Safari: **공유** → **홈 화면에 추가**

## 쓰는 법

- **⚙️ 설정 → 🔑 Gemini API 키**: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) 에서 받은 키(`AIza…`)를 붙여넣고 저장. 키는 **그 폰 브라우저의 localStorage(`sotong_gemini_key`)에만** 저장되고, 브라우저가 Google Gemini로 직접 보냅니다. 코드·서버에는 키가 없습니다.
- **🌐 통역 엔진** (설정):
  - `표준 문맥 통역 (추천)` — 말이 멈추면 끊어 녹음(MediaRecorder)을 모델(`gemini-3.5-flash-lite` / `gemini-3.6-flash` / `gemini-helium`)에 보내 문맥까지 살려 번역. 🎙️/📞 모두 이 방식.
  - `실시간 동시통역 (Live)` — 말하는 동안 WebSocket으로 음성을 흘려보내 `gemini-3.5-live-translate-preview`가 **바로 통역 음성**을 돌려줘요. 🎙️ 또는 📞 를 누르면 실시간 세션이 시작되고 다시 누르면 끝나요. 히어로 오른쪽에 `⚡ LIVE` 배지가 켜져요.
- **🎙️ 마이크**: 표준 모드에서는 한 번 누르고 말하면 → 침묵/종료 시 자동으로 끊어 번역. 실시간 모드에서는 실시간 세션 시작/종료.
- **📞 전화**: 표준 모드에서는 계속 들으며 문장이 끝나는 지점(`중간 끊기`: 침묵 1.0초 기본, 최대 10초마다 강제 컷)마다 잘라 번역하고 순서대로 읽어 줘요. 실시간 모드에서는 실시간 세션 시작/종료(`통화 종료`).
- **▶ 데모 체험**: API 키 없이 모건 프리먼 · 제이미 폭스 대화 4덩어리로 끊어 듣기·문맥 바구니·큰 자막·TTS를 그대로 체험. 🇯🇵 `JA ↔ KO` 모드에서는 일본 여행 회화 4문장(「いらっしゃいませ。何名様ですか？」 등)으로 바뀝니다.
- **🇯🇵 언어 버튼**(맨 위 `🇺🇸 EN` / `🇯🇵 JA` / `🌐 자동`)과 **방향 버튼**(`EN → KO` / `KO → EN` / `JA → KO` / `KO → JA` / `자동 ↻`):
  - 언어 버튼을 누르면 `🇺🇸 EN ↔ KO` → `🇯🇵 JA ↔ KO` → `🌐 자동` 순으로 바뀝니다. (⚙️ 설정 → `🌐 언어 모드`에서도 바로 고를 수 있어요)
  - 방향 버튼을 누르면 지금 언어 안에서 방향만 딱 바뀝니다: `EN → KO ↔ KO → EN`, `JA → KO ↔ KO → JA`.
  - `자동`은 한국어·영어·일본어를 알아서 감지해, 외국어는 한국어로 / 한국어는 직전에 들린 외국어(일본어 또는 영어)로 옮깁니다.
  - 한국어 → 일본어는 여행 현장(식당·호텔·택시·쇼핑·역)에서 바로 쓰는 공손한 `です/ます`체로, 일본어 → 한국어는 경어·반말·생략된 주어까지 상황에 맞는 구어체로 옮깁니다.
  - 실시간 모드의 목표 언어는 `EN → KO`·`JA → KO`·`자동`이면 한국어(`ko`), `KO → EN`이면 영어(`en`), `KO → JA`면 일본어(`ja`).
- **⏭️ 넘기기**: 밀린 대기열과 음성 재생을 비우고 지금 말한 부분부터 다시 듣습니다.
- **루이 버튼**(각 줄 오른쪽 `루이`): 그 문장과 앞선 문맥 2줄을 묶어 공유/복사합니다(루이 채팅에 붙여넣어 더 자연스럽게 다듬을 때).
- **직접 입력칸**: 문장을 쳐서 Enter → 문맥까지 반영해 번역(테스트용).
- **문맥 바구니(🧠 문맥 점)**: 직전 3문장(설정 1/2/3/5)을 늘 Gemini 프롬프트에 함께 넘겨 대명사·농담·고유명사를 살립니다.

### 설정 항목

| 항목 | 기본값 | 범위 |
|---|---|---|
| 통역 엔진 | 표준 문맥 통역 | 표준 / 실시간 동시통역 (Live Translate) |
| 모델(표준) | `gemini-3.5-flash-lite` | `gemini-3.5-flash-lite` / `gemini-3.6-flash` / `gemini-helium` |
| 중간 끊기 침묵 시간 | 1.0초 | 0.6 ~ 2.0초 |
| 최대 한 덩어리 길이 | 10초 | 6 ~ 15초 |
| 문맥 기억 줄 수 | 3문장 | 1 / 2 / 3 / 5 |
| 자동 음성 출력(TTS) | ON | ON / OFF (실시간 모드에서는 통역 음성 재생 여부) |
| 음성 엔진 | 기기 내장 음성 | 기기 내장 / AI 음성 (Gemini TTS) |
| AI TTS 모델 | `gemini-3.8-flash-lite-tts` | `gemini-3.8-flash-lite-tts`(빠름 추천) / `gemini-3.1-flash-tts-preview`(2027-01-30 종료 예정) |
| AI 목소리 | `Kore` | Kore·Aoede·Leda·Fenrir·Puck·Umbriel |
| 말하기 속도 | 1.05x | 0.8 ~ 1.35x (AI 음성은 배속으로 반영) |
| 음높이 (톤) | 1.00 | 0.75 ~ 1.35 (기기 음성에만 적용) |
| 한국어 / 영어 / 일본어 목소리 | 자동 추천 | 폰에 깔린 해당 언어 목소리만(엄격 매칭: `ko`·`en`·`ja` 로 시작하는 것만) |

## v14에서 새로 들어온 것 (일본어 통합)

- **방향 5가지**: `en-ko` / `ko-en` / `ja-ko` / `ko-ja` / `auto`. 설정 값은 그대로 `sotong_settings_v1.dir`에 저장돼요.
- **일본어 인식·번역**: 음성(오디오 직결)·직접 입력 모두 일본어를 인식·번역합니다. 오디오 응답 JSON의 `lang`은 `ja`도 받습니다.
- **일본어 목소리**(⚙️ 설정 → `🗣️ 일본어 목소리`): 폰에 설치된 일본어 음성만 골라 읽어 줘요. 통역문이 일본어면 `ja-JP`로 읽습니다.
- **일본 여행 회화 데모**: `JA ↔ KO` 모드에서 `▶ 데모`를 누르면 일본어 ↔ 한국어 여행 회화 4문장으로 체험해요.
- **미리 듣기**: `KO → JA` 모드에서는 자연스러운 일본어 여행 문장(「すみません、お会計をお願いします。とても美味しかったです！」)으로 목소리를 미리 들어요.

## v9에서 새로 들어온 것

- **AI 음성 (Gemini TTS)**: `POST /v1beta/models/{model}:generateContent` 에 `responseModalities:["AUDIO"]` + `speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName` 을 보내 받은 오디오를 재생. 응답이 날 PCM(`audio/L16;…;rate=24000`)이면 44바이트 RIFF/WAVE 헤더를 씌워 Web Audio `decodeAudioData` 로 이어 재생합니다. 음성은 기존과 같은 큐로 차례로 재생되고, **실패하면 토스트 후 기기 내장 음성으로 자동 대체**돼요. 설정의 `🔊 선택한 목소리 미리 듣기`도 AI 음성 모드에서 바로 그 목소리를 미리 들려줍니다.
- **실시간 동시통역 (Live Translate)**: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent` 로 연결해 `setup`(모델 `models/gemini-3.5-live-translate-preview`, `generationConfig.translationConfig.targetLanguageCode`, `echoTargetLanguage:false`, 최상위 `inputAudioTranscription`/`outputAudioTranscription`)을 보내고, 마이크를 16kHz·16비트·모노 PCM(100ms = 1600샘플 = 3200바이트)으로 잘라 `realtimeInput.audio`로 계속 보냅니다. 돌아오는 `serverContent`의 `inputTranscription`은 원문, `outputTranscription`은 통역문, `modelTurn.parts[].inlineData`(24kHz PCM)는 예약 재생(`AudioContext` 커서)으로 끊김 없이 들려주고, `turnComplete` 뒤 한 턴을 기록에 `Live` 배지로 남깁니다. 연결이 끊기면 자동으로 마이크·오디오를 정리하고 한국어 안내를 띄워요.

## 알아 둘 점

- **Vercel Web Analytics**: `index.html`의 `<head>`에 `window.va` 스텁과 `<script defer src="/_vercel/insights/script.js">`가 들어 있어요. Vercel 프로젝트 → **Analytics** 탭에서 켜면 방문 통계를 볼 수 있습니다. `sw.js`는 `/_vercel/`로 시작하는 요청을 가로채거나 캐시하지 않아요(항상 네트워크로만).

- 표준 모드는 마이크 소리를 `MediaRecorder`로 녹음해 Gemini에 직접 보내고 자막·번역을 받습니다(브라우저 내장 `SpeechRecognition` 불필요).
- 실시간 모드는 WebSocket을 쓰므로 Android Chrome / iPhone Safari의 https(Vercel)에서 동작합니다.
- 파형(VU 미터)은 표준 모드에서 `getUserMedia` + Web Audio `AnalyserNode`로 실제 마이크 소리를 그립니다.
- Bluetooth 이어폰(`viaim` 등)을 끼고 쓰면 내 목소리·통역 음성이 섞이지 않아 훨씬 깨끗해요.
- 앱은 `https`(Vercel)에서만 마이크·PWA 설치가 동작합니다.
- 대화 기록은 이 폰 브라우저(localStorage)에만 남고, 🧹 지우기로 지울 수 있어요.
