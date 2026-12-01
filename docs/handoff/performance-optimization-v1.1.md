# 인수인계: 성능 최적화 (Performance v1.1 / perfkit)

- 작성: 2026-11-29, 성능 최적화 세션
- 분야: 종이(papercraft) 3D 맵의 렌더링 성능. 끊김 없이 60fps를 내면서 화질은 그대로 유지하는 것이 목표입니다.
- 이 문서만 읽어도 결과물을 이해하고 재사용할 수 있게 썼습니다.
- 경로는 모두 프로젝트 루트(`au revoir/`) 기준입니다.

---

## 0. 한눈에 보기

- **최종 채택 버전: Performance v1.1** → `performance-experiment/v1.1/`
  - 고정 보존본이므로 수정하지 않습니다.
- **다른 맵에 가져다 쓸 공통 모듈과 상세 가이드:** `performance-experiment/perfkit/`
  - 상세 가이드는 `perfkit/README.md`이며 반드시 읽어야 합니다.
- **결과:** 갤럭시 S22, 카카오톡 WebView, High 화질 기준
  - 강아지 걷기 + 생물 장면, 전체 + 카메라 추적 장면 모두 **59.8fps, 끊김 0회**
  - 원본은 각각 56.3fps / 44.6fps였고, 원본 F 장면은 끊김 89회였습니다.
- **적용 현황:** 이 세션의 테스트 맵(생태계 정원 복사본)에만 적용되어 있습니다.
  - 프로젝트 기본 정원(`garden/`)과 다른 세션의 맵에는 아직 적용하지 않았습니다. 통합 단계에서 적용할 차례입니다.
- **원칙 (사용자 확정):**
  - 화질을 떨어뜨리지 않고 성능을 올립니다.
  - 새 맵과 테스트 페이지는 처음부터 perfkit 구조로 만듭니다.
  - 테스트 UI는 화면의 1/4 이하만 가립니다.

---

## 1. 최종 채택 버전과 파일 경로

| 경로 | 무엇 | 상태 |
|---|---|---|
| `performance-experiment/v1.1/` | **최종 채택본.** 실행 가능한 생태계 정원 + 최적화 + 검은 점 수정 | 고정, 수정 금지 |
| `performance-experiment/v1.0/` | 검은 점 수정 이전의 최적화본 (비교용) | 고정, 수정 금지 |
| `performance-experiment/opt/` | 작업본. 현재 내용은 v1.1과 같습니다 (`VERSION.md`만 다름) | 실험용 |
| `performance-experiment/base/` | 원본 기준선: `ecosystem-experiment/garden` 복사본 + 측정 패널 | 비교용 |
| `performance-experiment/perfkit/` | **공통 모듈 + 적용 가이드** | 재사용 대상 |
| `performance-experiment/perf/hud.js` | 측정 패널 (base·opt·v1.0·v1.1 공통) | 재사용 대상 |
| `performance-experiment/serve.py` | 로컬 / LAN 테스트 서버 (포트 8170) | 테스트 도구 |
| `performance-experiment/README.md` | 측정 과정과 전체 수치 | 참고 |
| `performance-experiment/index.html` | 버전 선택 첫 화면 | 테스트 도구 |

### v1.1 폴더 구성

| 파일 | 하는 일 |
|---|---|
| `index.html` | importmap(`papercraft/` → `./papercraft/`)을 설정하고 `../perf/hud.js`와 `./scene.js`를 불러옵니다 |
| `scene.js` | 장면 조립: 조각 → `bakeStatic` → 그림자·품질 → 강아지 → 생태계 |
| `harness.js` | 렌더 하네스. DPR 훅과 그림자 오프셋 패치가 들어 있습니다 |
| `static-batch.js` | 정적 병합, 그림자 전용 메시, `fixZeroNormals` |
| `quality.js` | High / Medium / Low / Auto 품질 단계 |
| `papercraft/lib/paperkit-3d.js` | 후처리. 흐림(DOF)과 음영(AO)을 절반 해상도로 계산하고, 음수 색을 막습니다 |
| `config.js`, `layout.js`, `pieces-sculpt.js`, `dog-camera.js` | 원본 정원 그대로입니다 (`dog-camera.js`는 카메라 추적) |
| `VERSION.md` | v1.1 고정 기록 |

---

## 2. 사용자가 확정한 설정값

### 품질 단계 (`quality.js`)

| 단계 | DPR | 그림자 맵 | PCSS 샘플 (blocker/filter) | MSAA | DOF 탭 | 흐림·음영 절반 해상도 |
|---|---|---|---|---|---|---|
| **High (기본)** | 기기값, 최대 2 | 2048 | 16 / 24 | 4 | 40 | 켬 |
| Medium | 최대 1.5 | 2048 | 12 / 16 | 4 | 24 | 켬 |
| Low | 1.0 | 1024 | 8 / 12 | 0 | 16 | 켬 |

- **Auto:**
  - 2초 구간의 p90이 20ms를 넘는 일이 두 번 이어지면 한 단계 내립니다.
  - p90 ≤ 17.5ms가 20초 동안 이어지면 한 단계 올립니다.
  - 실패한 단계는 60초 동안 다시 시도하지 않고, 이후 120초, …로 늘립니다.
  - 단계를 바꾼 뒤 6초 동안은 다시 바꾸지 않습니다.
- **Auto는 PCSS 샘플 수를 바꾸지 않습니다.** 바꾸면 모든 재질이 다시 컴파일돼 화면이 멈칫합니다.
- **Medium의 MSAA는 4입니다.** 2로 두면 Intel 내장 GPU에서 GPU 시간이 30ms에서 230ms로 튀었습니다.

### 그림자 (`perfkit/shadow-box.js`)

- 범위와 맵 크기: ±28 / 2048 (원본은 ±48 / 4096). 텍셀 크기는 0.027로, 원본 0.023과 거의 같습니다.
- `H.shadowOffset = (0, 0, -11)`: 그림자 범위를 화면 쪽으로 옮기는 값입니다. **생태계 정원의 9:16 구도에서만 맞는 값**입니다.
- PCSS 반경은 월드 단위로 다시 계산해, 그림자의 부드러움을 원본과 같게 유지합니다.

### 정적 병합

- `shadowCell: 12`: 12월드단위 구역 × 재질 단위로 묶습니다. 화면 밖 구역은 컬링됩니다.
- 생태계 정원 기준: 조각 5,134개 → 메시 1,306개, 그림자 전용 메시 23개

### 테스트 UI (사용자 규칙)

- 측정 패널을 포함한 모든 테스트 UI는 **플레이 화면의 1/4 이하**만 가립니다.
- 처음에는 접힌 상태로 시작합니다. 펼친 상태와 접힌 상태는 `localStorage.perfFold`에 기억합니다.
- 패널 크기: 폭 `min(250px, 46vw)`, 높이 최대 50vh, 글자 10px

### 측정 기준

- 앱으로 출시할 계획이므로, 폰 측정은 **카카오톡 인앱 브라우저(Android System WebView) 또는 크롬**으로 합니다.
- 삼성 인터넷은 엔진이 달라 기준으로 쓰지 않습니다.

### URL 옵션

비교와 문제 확인용이며, 통합 후에도 남겨 두기를 권장합니다.

| 옵션 | 하는 일 |
|---|---|
| `?q=high\|medium\|low\|auto` | 품질 단계 (기본 high) |
| `?batch=0` | 정적 병합 끄기 |
| `?caps=0` | 그림자에 종이 옆면 포함 |
| `?half=0` | DOF를 원래 해상도로 |
| `?hao=0` | AO를 원래 해상도로 |

---

## 3. 실행에 필요한 코드, 리소스, 의존성

v1.1을 실행할 때 쓰는 외부 경로입니다. 모두 상대 경로라 폴더 구조를 그대로 둬야 합니다.

- **three.js 0.187.0:** CDN(jsdelivr)의 `three`와 `three/addons/`
  - addons 중 `GLTFLoader`, `RoomEnvironment`, `meshopt_decoder`를 씁니다.
  - 인터넷 연결이 필요합니다.
- **종이 재질:** `felt-material-experiment/felt.js`
- **강아지 (리깅 세션 소유, 읽기만 함):**
  - `newmodel-pipeline/models/poodle2_rigged_n4.glb`
  - `newmodel-pipeline/anim/quadruped-animator-v5.js`, `eyes-v2.js`, `details.js`
  - `newmodel-pipeline/rig-n4.json`
- **생태계:** `performance-experiment/eco/` (`core.js`, `species.js`, `anchors.js`, `maps/garden.js`). 생태계 실험의 복사본입니다.
- **측정 패널:** `performance-experiment/perf/hud.js`
- **서버:** Python 3 표준 라이브러리만 씁니다 (`serve.py`). 프로젝트 루트를 서빙합니다.
  - 원본 정원의 상위 폴더 경로를 읽어야 하므로, 반드시 이 서버로 열어야 합니다.
- **자동 측정 (선택):** `bench.py`에는 Playwright(Python)와 설치된 Chrome(`channel='chrome'`)이 필요합니다.

---

## 4. 원본과 달라진 점 (base → v1.1)

1. **정적 배경 병합** (`static-batch.js`의 `bakeStatic`)
   - draw call: 14,109 → 381
   - 프레임당 CPU 시간(PC): 79ms → 6.4ms
   - 행렬 자동 갱신 대상: 9,141개 → 51개
   - Interaction Anchor는 병합 **전에** 측정하며, 535개가 그대로 유지됩니다.
2. **그림자 전용 메시** (layer 1)
   - 위치 정보만 가진 메시이며, 종이 판은 앞뒷면만 그림자를 만듭니다.
   - 그림자 draw call: 9,791 → 23
   - 삼각형: 219만 → 127만
3. **그림자 범위를 화면에 맞춤** (`shadow-box.js`): ±48 / 4096 → ±28 / 2048 + 오프셋
4. **품질 단계** (`quality.js`): 2장의 표 참고
5. **DOF 절반 해상도** (`paperkit-3d.js`의 `o.halfDof`)
   - 초점이 맞는 영역은 원래 해상도 화면을 그대로 씁니다.
   - 폰 F 장면: 44.6 → 53.3fps
6. **AO 절반 해상도** (`o.halfAo`)
   - 별도 패스에서 절반 해상도로 계산하고, 깊이를 함께 저장합니다.
   - 확대할 때는 깊이를 보는 4탭 양방향 업샘플을 씁니다.
   - 폰 E 장면: 56.3 → 59.8fps, F 장면: 53.2 → 59.8fps, 끊김 0회
   - 화면 차이: 다른 픽셀 1.05%로, 눈으로는 같습니다.
7. **검은 점 깜빡임 수정** (v1.1, 3장 아래 '검은 점' 참고)
   - `fixZeroNormals`가 길이 0인 노멀 96개를 고칩니다.
   - 후처리 입력 색은 0 이상으로 제한합니다.
8. **기존 버그 수정:** resize 핸들러의 `pc.step()`이 실시간 루프를 멈추던 문제
   - 창 크기를 바꾸거나 폰을 회전하면 장면이 정지했습니다.
   - `pc.step(1/60); pc.resume();`로 고쳤습니다.
9. **측정 패널**
   - FPS, 프레임 시간, draw call, A~F 시나리오 측정, JSON 저장과 복사, 'PC로 보내기'를 제공합니다.
   - 'PC로 보내기'는 `serve.py`의 `/perf-upload`로 보내며, 파일은 `results/phone-*.json`에 저장됩니다.

- **v1.0 → v1.1 확인 결과 (같은 구도, 같은 PC):**
  - draw call 514, 그림자 23, 삼각형 139만으로 같습니다.
  - fps는 측정 편차 안입니다 (56.0 대 55.4, 42 대 47).
  - 다른 픽셀 1.8%는 그레인과 강아지 숨쉬기 때문입니다.
  - 로딩 시간이 약 0.2초 늘었습니다.

### 검은 점 (집 아래쪽 지붕의 깜빡이는 1픽셀 점)

- **원인:**
  - 종이 조각 외곽선에 같은 점이 두 번 연속으로 들어가면, `ExtrudeGeometry`가 길이 0인 노멀을 만듭니다.
  - 셰이더에서 `normalize()`를 하면 NaN이 되고, 그 픽셀이 검게 나옵니다.
  - 생태계 정원에는 96개가 있었고, 집 지붕 기와 한 줄에 72개가 몰려 있었습니다.
- **적용 방법:**
  - 조각을 만들거나 다시 만든 직후, 병합보다 먼저 `fixZeroNormals(scene)`을 **한 번** 부릅니다.
  - 반환값이 0이 아니면 생성 코드에 중복 점이 있다는 뜻입니다.
- **예방:** 생성 함수 입구에서 연속으로 겹치는 점과 닫는 점을 걸러 냅니다. `dedupe()` 코드는 `perfkit/README.md`에 있습니다.
  - 공통 생성 코드에는 **아직 넣지 않았습니다.**
- Windows(D3D)에서는 셰이더의 `isnan()`이 최적화로 사라집니다. NaN을 확인하려면 HDR 렌더 타깃을 직접 읽어야 합니다.

---

## 5. 공통 라이브러리로 가져갈 파일

| 파일 | 방법 |
|---|---|
| `performance-experiment/perfkit/static-batch.js` | 모듈 그대로. `bakeStatic`과 `fixZeroNormals`를 제공합니다. 동적 표시 인식이 들어 있어 `opt/`의 같은 파일보다 일반화된 버전입니다 |
| `performance-experiment/perfkit/shadow-box.js` | 모듈 그대로: `createShadowBox(H, LIGHT, {blocker0, filter0})` |
| `performance-experiment/perfkit/quality.js` | 모듈 그대로: `createQuality({ post, setShadowBox, initial })` |
| `performance-experiment/v1.1/papercraft/lib/paperkit-3d.js` | 새 맵은 이 파일을 기준 라이브러리로 씁니다. 기존 맵은 `perfkit/patches/paperkit-3d.js.diff`를 보며 **직접** 옮깁니다 |
| `perfkit/patches/harness.js.diff` | 하네스 두 곳: `window.__perfPR()`로 DPR 읽기, `H.shadowOffset`만큼 그림자 범위 이동 |
| `perfkit/patches/scene.js.diff` | 적용 예시 (참고용) |
| `performance-experiment/perf/hud.js` | 테스트 페이지 측정 패널. 출시본에는 넣지 않습니다 |
| `performance-experiment/perfkit/README.md` | 적용 순서, 정적·동적 기준, 기능별 위험 표 |

- **diff를 자동으로 적용하지 마세요.** 맵마다 라이브러리 복사본이 조금씩 다릅니다. 변경 부분에는 `PERF` 주석이 붙어 있습니다.

## 6. 가져갈 필요 없는 실험용 파일

- `performance-experiment/base/`: 원본 기준선 비교용
- `performance-experiment/opt/`: 작업본이며 v1.1과 같습니다
- `performance-experiment/v1.0/`: 비교용 보존본
- `performance-experiment/results/`: 측정 JSON과 비교 스크린샷
  - 근거 자료로 보관하되, 통합에는 필요 없습니다.
- `performance-experiment/bench.py`: PC 자동 측정 도구
  - PC 부하가 크면 시간 초과가 잦았습니다.
- `performance-experiment/eco/`: 생태계 복사본
  - 통합에서는 생태계 쪽 최신본(`garden/eco/`)을 씁니다.
- `serve.py`의 `/perf-upload`: 테스트 전용입니다. 출시본에는 넣지 않습니다.

---

## 7. 아직 해결되지 않은 문제

1. **프로젝트 기본 정원(`garden/`)에 미적용.**
   - 그 정원에는 테마, 계절, 날씨, 시간대, 바람, 발자국이 있습니다. 이 최적화 결과는 그런 기능이 없는 생태계 정원에서 검증한 것입니다.
   - 적용 뒤 다시 측정해야 합니다.
2. **배경 그림자 캐싱 미구현.** 정적 그림자는 한 번만 그리고 움직이는 것만 매 프레임 그리는 방식입니다. 맵이 커져 다시 끊기면 1순위로 할 일입니다.
3. **장시간 실행 측정 부족.**
   - 폰에서 70초 동안 힙 변화와 GC가 0인 것만 확인했습니다.
   - 오래 켜 두면 약간 발열이 있다고 사용자가 말했습니다 (심하지 않음).
4. **PC의 High (DPR 2)는 약 30fps 경계입니다** (Intel Iris Xe, GPU 약 32ms).
   - 폰은 60fps이고, PC에서는 Auto가 Medium이나 Low로 내립니다.
   - Low는 가장자리 계단과 털 디테일 감소가 보입니다.
5. **중복 꼭짓점 예방 코드(`dedupe`)가 생성 코드에 들어가지 않았습니다.** 지금은 `fixZeroNormals`로 사후에 고치고 있습니다.
6. **폰에서 'PC로 보내기'를 끝까지 확인하지 못했습니다.**
   - 서버 기능은 PC에서 확인했습니다.
   - 사용자 폰에서 실패한 것은 기능 추가 전에 켠 서버였기 때문으로 추정합니다.
7. **미구현 후보:** 카메라 데드존 매끄럽게 하기, 탭 복귀 처리

---

## 8. 다른 시스템과 통합할 때 주의할 점

자세한 표는 `perfkit/README.md`의 '정적과 동적 구분', '손상 위험과 대응'에 있습니다. 핵심만 적습니다.

- **순서 (중요):**
  1. 조각 생성
  2. `fixZeroNormals(scene)`
  3. Interaction Anchor 측정
  4. 동적 표시 붙이기
  5. `bakeStatic()`
  6. `createShadowBox` + `createQuality`
  7. resize 수정 (`pc.step(1/60); pc.resume();`)
- **병합 제외 표시는 반드시 `bakeStatic()` 전에 붙입니다** (자신이나 부모 중 하나의 `userData`).
  - `sway`: 바람에 흔들리는 꽃과 풀. `wind.add(part)`로 등록할 때 함께 붙입니다.
  - `seasonal`: 계절에 따라 숨기거나 보이고, 모양이 바뀌는 것 (나무 수관, 눈 둑, 낙엽 등)
  - `interactive`: 밀고 열고 줍는 것, raycast로 골라야 하는 것
  - `dynamic`: 그 밖에 매 프레임 위치, 회전, 크기가 바뀌는 것
- **자동 제외:**
  - 스킨 메시, `InstancedMesh`, 투명 재질
  - 숨겨진 것, `onBeforeRender`가 있는 것
  - `exclude`로 넘긴 루트: 강아지, 생물
- **재질 값만 바꾸는 건 괜찮습니다.** 예: `color.set`, `emissiveIntensity` 변경
  - 재질 **객체를 바꾸거나** 조각을 새로 만들면 `batch.restore()` 후 다시 `bakeStatic()`을 해야 합니다 (수백 ms, 로딩 중에).
  - 테마를 바꿀 때 조각을 다시 만들면 `fixZeroNormals`도 다시 부릅니다.
- **그림자를 만드는 조명을 추가하면** 그 조명의 그림자 카메라에도 `light.shadow.camera.layers.enable(1)`을 해야 합니다. 안 하면 배경 그림자가 사라집니다.
  - 시간대 조명의 방향 변화는 문제없습니다.
- **생물은 맵 조각 안에 붙이지 마세요.** 장면 루트나 생태계 루트에 붙여야 병합에 휩쓸리지 않습니다.
- **`H.shadowOffset`은 맵 구도마다 다시 맞춥니다.** 화면 가장자리 그림자가 잘리는지 보고 정합니다.
- **`paperkit-3d.js`가 맵마다 따로 복사돼 있습니다.**
  - 예: `garden/`은 `garden/base/papercraft/`를 씁니다.
  - 각 복사본에 패치를 옮기거나, v1.1 라이브러리로 바꾼 뒤 맵 쪽 변경을 다시 넣어야 합니다.
- **강아지 모델과 애니메이터 경로**는 리깅 세션의 최종본으로 바꿉니다. 지금은 `newmodel-pipeline`의 푸들 n4와 애니메이터 v5입니다.
- **확인 방법:**
  - 같은 구도로 화면을 찍어 비교하고, URL 옵션(`?batch=0` 등)으로 하나씩 꺼 보며 비교합니다.
  - 계절, 시간대, 날씨, 바람, 생물, 상호작용을 하나씩 바꿔 봅니다.
  - 폰(카카오톡 또는 크롬)에서 측정 패널로 E·F 장면 60fps를 확인합니다.
- **프로젝트 공통 지침:** `CLAUDE.md`의 'Performance' 섹션에 위 규칙이 요약돼 있습니다. 다른 섹션은 고치지 마세요.

---

## 9. 실행 방법과 테스트 URL

```
python "C:\Users\신혜원\Desktop\au revoir\performance-experiment\serve.py"          # PC만
python "C:\Users\신혜원\Desktop\au revoir\performance-experiment\serve.py" --lan    # 같은 Wi-Fi의 폰에서도
```

- Claude Code의 백그라운드에서 켜면 메모리가 부족할 때 자동으로 꺼집니다. 사용자의 PowerShell 창에서 켜는 것이 안정적입니다.

| 무엇 | PC | 폰 (같은 Wi-Fi) |
|---|---|---|
| 첫 화면 (버전 선택) | http://127.0.0.1:8170/performance-experiment/ | http://172.30.1.3:8170/performance-experiment/ |
| **v1.1 (최종)** | http://127.0.0.1:8170/performance-experiment/v1.1/?q=high | http://172.30.1.3:8170/performance-experiment/v1.1/?q=high |
| v1.1 자동 품질 | http://127.0.0.1:8170/performance-experiment/v1.1/?q=auto | http://172.30.1.3:8170/performance-experiment/v1.1/?q=auto |
| v1.0 (검은 점 비교) | http://127.0.0.1:8170/performance-experiment/v1.0/?q=high | |
| 원본 기준선 | http://127.0.0.1:8170/performance-experiment/base/ | |

- **폰 주소의 IP는 PC의 Wi-Fi 주소이며 바뀔 수 있습니다.**
  - 예전에는 `192.168.0.5`였고, 2026-11-29 기준 `172.30.1.3`입니다.
  - PowerShell에서 `ipconfig`로 확인합니다.
- **측정:**
  1. 패널을 펼칩니다 (오른쪽 위 '펼치기').
  2. '측정 A~F'를 누릅니다.
  3. 결과를 복사하거나 'PC로 보내기'를 누릅니다.
  - 시나리오:
    - A 배경만
    - B 정지 강아지
    - C 걷는 강아지
    - D 생물
    - E 걷는 강아지 + 생물
    - F 전체 + 카메라 추적·줌
