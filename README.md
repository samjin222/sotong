# 소통 — 문맥 통역기 (PWA)

말이 멈추는 틈에 끊어 듣고(VAD), 직전 문맥을 기억해 자연스럽게 번역해 큰 자막 + 음성으로 읽어 주는 실시간 문맥 통역 웹앱입니다.

## 파일 (8개, 전부 한 폴더에 평평하게)

| 파일 | 역할 |
|---|---|
| `index.html` | 앱 본체 (HTML+CSS+JS 한 파일) |
| `manifest.webmanifest` | PWA 설치 정보 (이름 소통, standalone, 세로 고정) |
| `sw.js` | 서비스워커 (cache `sotong-v1`, HTML 네트워크 우선 / 아이콘 캐시 우선 / 외부 Gemini 호출은 가로채지 않음) |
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

- **⚙️ 설정 → 🔑 Gemini API 키**: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) 에서 받은 키(`AIza…`)를 붙여넣고 저장. 키는 **그 폰 브라우저의 localStorage(`sotong_gemini_key`)에만** 저장되고, 브라우저가 Google Gemini(`generateContent`)로 직접 보냅니다. 코드·서버에는 키가 없습니다.
- **🎙️ 마이크**: 한 번 누르고 말하면 → 침묵/종료 시 자동으로 끊어 번역. 다시 누르면 바로 멈추고 번역.
- **📞 전화**: 한 번 누르면 계속 들으며 문장이 끝나는 지점(`중간 끊기`: 침묵 1.0초 기본, 또는 최대 10초마다 강제 컷)마다 잘라 번역하고 순서대로 읽어 줘요. 다시 누르면 `통화 종료`.
- **▶ 데모 체험**: API 키 없이 모건 프리먼 · 제이미 폭스 대화 4덩어리로 끊어 듣기·문맥 바구니·큰 자막·TTS를 그대로 체험.
- **방향 버튼**(EN → KO / KO → EN / 자동 ↻): `자동`은 방금 인식한 언어의 반대쪽으로 다음 인식 언어를 바꿔 가며 영↔한을 번갈아 받아요.
- **직접 입력칸**: 문장을 쳐서 Enter → 문맥까지 반영해 번역(테스트용).
- **문맥 바구니(🧠 문맥 점)**: 직전 3문장(설정 1/2/3/5)을 늘 Gemini 프롬프트에 함께 넘겨 대명사·농담·고유명사를 살립니다.

### 설정 항목

| 항목 | 기본값 | 범위 |
|---|---|---|
| 모델 | `gemini-2.5-flash` | `gemini-2.5-flash` / `gemini-2.0-flash` |
| 중간 끊기 침묵 시간 | 1.0초 | 0.6 ~ 2.0초 |
| 최대 한 덩어리 길이 | 10초 | 6 ~ 15초 |
| 문맥 기억 줄 수 | 3문장 | 1 / 2 / 3 / 5 |
| 자동 음성 출력(TTS) | ON | ON / OFF |
| 말하기 속도 | 1.1x | 0.9 ~ 1.3x |

## 알아 둘 점

- 음성 인식은 브라우저 내장 `SpeechRecognition`을 씁니다. **Android는 Chrome, iPhone은 Safari** 에서 동작하고 **인터넷이 필요**해요. (Chrome은 인식이 문장마다 자동으로 끝나면 `전화` 모드에서 스스로 다시 켜서 이어 듣습니다.)
- 파형(VU 미터)은 `getUserMedia` + Web Audio `AnalyserNode`로 실제 마이크 소리를 그립니다. 혹시 기기에서 마이크 충돌이 나면 앱이 파형만 끄고 자동으로 다시 잡아요.
- Bluetooth 이어폰을 끼고 쓰면 내 목소리·통역 음성이 섞이지 않아 훨씬 깨끗해요.
- 앱은 `https`(Vercel)에서만 마이크·PWA 설치가 동작합니다.
- 대화 기록은 이 폰 브라우저(localStorage)에만 남고, 🧹 지우기로 지울 수 있어요.
