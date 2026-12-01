# 인수인계: 강아지 자동 리깅 파이프라인 (`dog-pipeline/`) — 웰시코기·포메·닥스훈트·밀크 확정본

작성: 2026-11-29 · 작업 폴더: `dog-pipeline/` (이 세션 전용)
이 문서만 읽어도 최종 결과물을 찾아 다시 쓰고, 다시 만들 수 있게 썼습니다. 근거 보고서는 `dog-pipeline/REPORT-*.md`에 있습니다.

관련 문서 (다른 세션이 작성, 덮어쓰지 말 것):
- `docs/handoff/dog-breed-rigging-jindo-bordercollie-handoff.md` — 진돗개·보더콜리와 `dog-breed-experiment/runtime/`
- `docs/handoff/performance-optimization-v1.1.md` — perfkit

---

## 0. 한눈에

- **이 폴더가 하는 일:** Meshy GLB 1개를 넣으면 리깅, 경량화, 텍스처 정리, 설정값 추출이 끝난 강아지가 나옵니다. 그 강아지는 공통 런타임(`runtime/`)으로 정원에서 Animation v1.0 동작을 모두 합니다.
- **최종 결과 (모두 `dog-pipeline/work/` 아래):**

| 강아지 | 최종 폴더 | 상태 |
|---|---|---|
| 밀크 (흰 푸들) | `work/milk-final/` + 전용 런타임 `runtime-milk-final/` | **사용자 확정, 고정본. 수정 금지** |
| 웰시코기 | `work/corgi/` | 사용자 확인 완료 (눈·입·앞발·입 안까지) |
| 포메라니안 | `work/pom/` | 사용자 확인 완료 (눈·꼬리·발바닥·입·입 안까지) |
| 닥스훈트 | `work/dachshund/` | 5차 결과. 남은 문제 있음 (7장) |

- **공통 런타임:** `dog-pipeline/runtime/` (밀크 확정본 런타임에, 강아지별로 켜는 기능을 더한 것)
- **방향 (메모리 `breed-base-model-direction`):** 견종마다 미리 만든 기본 모델을 쓰고, 자동 리깅은 견종을 추가할 때 쓰는 내부 도구로 둡니다.
- **⚠ 통합에서 가장 중요한 점:** 다른 세션의 `dog-breed-experiment/runtime/`에는 이 폴더 런타임의 웰시코기·포메 기능 일부가 **없습니다** (8-1장). 런타임을 그쪽으로 바꾸면 포메 발바닥, 앞발 다시 딛기, 입 안 검은 처리가 빠집니다.

---

## 1. 실행 방법과 테스트 URL

### 서버
```
cd "C:\Users\신혜원\Desktop\au revoir"
python -m http.server 8150 --bind 127.0.0.1
```
- 프로젝트 루트를 띄워야 합니다. 페이지들이 `../newmodel-pipeline/`, `../felt-material-experiment/`를 상대 경로로 불러옵니다.
- three.js는 CDN importmap(`three@0.187.0`)으로 불러오므로 인터넷이 필요합니다.
- 모델을 다시 만든 뒤 예전 모습이 보이면 **Ctrl+Shift+R**을 누릅니다. `lab.js`와 `garden/scene.js`는 `model.glb?v=<시각>`으로 캐시를 피하지만, 브라우저가 JS 자체를 캐시할 수 있습니다.

### 테스트 페이지
UI는 화면의 1/4 이하이고, '메뉴' 버튼으로 펼칩니다. 기본은 접혀 있습니다.

| 용도 | URL |
|---|---|
| 웰시코기 (크게, 현재 결과만) | http://127.0.0.1:8150/dog-pipeline/lab.html?dog=corgi&show=current |
| 포메 | http://127.0.0.1:8150/dog-pipeline/lab.html?dog=pom&show=current |
| 닥스훈트 | http://127.0.0.1:8150/dog-pipeline/lab.html?dog=dachshund&show=current |
| 밀크 확정본 데이터 (주의: 런타임은 `runtime/` 사용) | http://127.0.0.1:8150/dog-pipeline/lab.html?dog=milk-final&show=current |
| 정원에 배치 | http://127.0.0.1:8150/dog-pipeline/garden/?dog=corgi (`dog=pom`, `dachshund`, `milk-final`) |
| 단계별 비교 (원본 → 경량화 → 리깅 → 재질) | http://127.0.0.1:8150/dog-pipeline/stages.html |
| 입 결과 사진 (위: 벌림 → 아래: 다묾) | http://127.0.0.1:8150/dog-pipeline/shots/mouth/sheet4-corgi.png , http://127.0.0.1:8150/dog-pipeline/shots/mouth/sheet4-pom.png |
| 포메 눈 전후 | http://127.0.0.1:8150/dog-pipeline/shots/eye5/before-front.png → http://127.0.0.1:8150/dog-pipeline/shots/eye5/m3-front.png |

**lab 메뉴**
- 모든 v1.0 동작(걷기, 달리기, 신나게 달리기, 앉기, 엎드리기, 자기, 기지개, 바닥 냄새, 소변, 갸웃, 꼬리 3단계, `playBow`)
- 뼈대·가중치 보기, 속도, 시점(정면·측면·얼굴·발바닥)
- '접촉·패드 표시'
- **'입 다물기 / 입 벌리기 / 입 자동'** (턱이 있는 강아지만)

**lab 쿼리:**
- `dog`, `show=current`, `view=three|side|face|soles`, `act=sit,lie` (자동 실행)
- `preset=<체형 이름>`, `bp=<JSON>`, `contacts`, `detect` (눈 다시 검출), `noui`, `manual` (측정 스크립트용)

**콘솔 도구:**
- `window.__char.mouth.setClosed(0..1)`
- `window.__regions(action)` (부위별 접지 수치)
- `window.__legDiag`
- `window.__faceView()`

### 다시 만들기
`dog-pipeline/`에서 실행합니다. 경량화를 포함해 1마리에 약 1~3분 걸립니다.
```
node run.mjs ../웰시코기.glb corgi-new --overrides work/corgi/overrides.json
node run.mjs ../포메.glb pom-new --overrides work/pom/overrides.json
node run.mjs ../Meshy_AI_DachshundMultiShotModel_20261127_image-to-3d-texture.glb dachshund-new --overrides work/dachshund/overrides.json
python verify.py <name>      # 선택: 브라우저 점검 (정원 배치, 동작 캡처, 눈 검출) → work/<name>/verify/sheet.png
```
- **새 이름으로 만드세요.** 같은 이름으로 만들면 `work/<name>/`의 확정본을 덮어씁니다. `run.mjs`는 overrides를 `work/<name>/overrides.json`으로 다시 씁니다.
- **검증된 사실 (2026-11-28):** 저장된 overrides만으로 웰시코기와 포메를 처음부터 다시 만들었습니다. 리그, 다리, 꼬리, 입 정점 수가 같았고, 최종 텍스처는 픽셀 0개 차이였습니다.
- **밀크는 다시 만들지 마세요.** `work/milk-final/`이 고정본입니다. 원본은 `../Meshy_AI_WhitePoodleModel_20261127_image-to-3d-texture.glb`입니다.

---

## 2. 최종 파일 경로

### 2-1. 강아지 데이터 (`work/<name>/`)
| 파일 | 내용 |
|---|---|
| `model.glb` | **최종 모델**: 리깅 완료, 5만 삼각형, 2K WebP, 텍스처 후처리(6b~6e) 모두 반영 |
| `rig.json` | 뼈 위치, 랜드마크(`n2.headLandmarks`), 배 기준선(`bellyLine`), 꼬리, 입(`mouth`: params + hinge/lipY 등) |
| `<name>.character.json` | 캐릭터 설정값 (`{value, source, note}` 형식, 형식 설명은 `README.md`) |
| `overrides.json` | **사용자 확정 설정**: 다시 만들 때 이것만 있으면 됨 (3장) |
| `report.md`, `log.json` | 실행 기록 |
| `model-before-*.glb`, `rig-before-mouth.json` | 후처리 직전 백업 (통합에는 불필요) |

밀크: `work/milk-final/` (`model.glb`, `rig.json`, `milk-final.character.json`)와 `runtime-milk-final/` (런타임 7개 파일)이 짝입니다.

### 2-2. 공통 런타임 (`dog-pipeline/runtime/`, 브라우저 ES 모듈)
| 파일 | 역할 |
|---|---|
| `character.js` | **진입점** `createCharacter(...)`: 재질, 눈꺼풀, 배·발바닥, 애니메이터, 입, 정원 크기(`heightMeters`)를 묶음. `{ root, skinned, animator, eyes, details, mouth, worldScale, update }`를 돌려줌. `clearEyeFur()`와 구 눈 검출 fallback도 여기 있음 |
| `animator-generic.js` | 모든 동작. v1.0 애니메이터에 강아지별 보폭·거리, 부위 접지, 패드 방향, 앞다리 곧게(6차), `replantFore`를 더함. `WAG_LEVELS` export |
| `body-presets.js` | 체형 프리셋 `normal` (밀크·웰시코기·포메), `longLow` (닥스훈트)와 `selectBodyPreset`. 나머지 3개는 설계만 했고 `normal`로 동작 |
| `body-regions.js` | 부위(엉덩이, 가슴, 복부, 턱, 발바닥 패드) 식별과 매 프레임 접지 측정 |
| `eyes.js` | 눈꺼풀 v4: 양쪽 눈을 따로 검출하고, 실패하면 범위를 줄여 다시 시도. `eyesVerified` 수동 좌표 지원 |
| `details.js` | 배 피부, 발바닥 젤리, `soleFur` (검게 칠해진 발바닥을 털색으로 다시 칠함) |
| `felt-adaptive.js` | 펠트 재질 + `featureByLuminance` 스위치 (짙은 털용) |
| `mouth.js` | 턱·혀 닫기와 입 안 처리(`cavity`) |

### 2-3. 파이프라인 스크립트 (`dog-pipeline/`)
| 스크립트 | 단계 | 역할 |
|---|---|---|
| `run.mjs` | 전체 | 순서: 1 → 2-3 → 4-5 → 7-9 → 6b → 6c → 6d → 6e → 3 → 리그 점검·보고서 |
| `normalize.mjs` | 2-3 | 방향 검사(발 4개, 머리 방향. 밝은 털이면 코·눈·입 같은 짙은 특징으로 머리를 판정), 180° 회전 자동, 색 검사, 털 거칠기 |
| `rig/autorig-dp.mjs` | 7-9 | autorig-n4 (v1.0) + 다른 체형용 보완 T3~T8. `make_dp_rig.py`로 생성 |
| `uv_pad.py` + `swap_texture.mjs` | 6b | UV 조각 테두리를 조각 안쪽 색으로 다시 채움 (닥스훈트 주황 선 원인 중 하나) |
| `eye_fill.py` | 6c | 눈 안의 털색 삼각형을 눈동자 색으로 칠함, 또는 `mirrorFrom`으로 반대쪽 눈을 대칭 복사 |
| `add-mouth.mjs` | 6d | 턱(`jaw`)·혀(`tongue`) 뼈 추가. `dog-breed-experiment`에서 복사 + 옵션 추가 |
| `mouth_paint.py` | 6e | 입 안(닫힌 자세나 벌린 자세에서 가려지는 면, 혀 경계, 입술·잇몸의 밝은 조각)을 텍스처에서 검게 칠함 |
| `extract-profile.mjs` | 3 | `character.json` 생성 |
| `verify.py` | 13 | 브라우저 점검 (Playwright) |

---

## 3. 사용자 확정 디자인과 설정값

### 3-1. 사용자가 직접 확정한 것
- **밀크 6차 "바꾼 걸로 픽스" (2026-11-27):**
  - 앉기: 앞다리가 서 있을 때처럼 곧게 섭니다.
  - 휴식 엎드리기와 자기: 앞다리가 바닥을 따라 앞으로 곧게 뻗습니다.
  - 발바닥은 살짝만(최대 0.35rad) 바닥 쪽으로 기울이고, 다리 일직선은 유지합니다 (발목을 바깥으로 꺾지 않음).
  - `playBow`는 4차 그대로입니다.
- **웰시코기·포메 2~6차 (사용자 피드백을 반영하고 "잘됐다", "굿"으로 확인):**
  - 앞발 뜨기 수정: `replantFore` (기지개, 바닥 냄새)
  - 포메 꼬리 전체 인식 (휜 끝, 몸 가까운 부분 포함). 흔들 때 꼬리 전체가 움직이고 엉덩이는 찢어지지 않음.
  - 포메 발바닥: 검게 칠해진 발바닥 → 털색 + 젤리 모양 (`soleFur`)
  - 포메 눈:
    - 강아지의 왼쪽 눈: 털 조각을 눈동자 색으로 칠함.
    - 강아지의 오른쪽 눈 (정면 화면에서 왼쪽): 반대쪽 눈을 대칭 복사해 털 선을 없애고 하얀 반짝임을 넣음.
  - 입: 평소에는 모델 그대로 혀를 내민 헥헥 입입니다. 잘 때나 눈을 많이 감으면(`eyeClose` > 0.6) 자동으로 다뭅니다. 다물 때는 혀가 먼저 들어가고, 그다음 턱이 올라옵니다.
  - 입 안: 검은색. 웰시코기 이빨·잇몸의 흰 조각과 포메 아랫입술의 덜 칠해진 부분을 검게 메움.
- **공통 규칙:**
  - 테스트 UI는 화면 1/4 이하, 기본 접힘.
  - 유료 API와 이미지 생성 API는 쓰지 않음.
  - 밀크 리그는 매번 바이트 단위로 같아야 함 (새 기능은 강아지별 설정으로만 켬).

### 3-2. `work/corgi/overrides.json`
```json
{
 "heightMeters": 0.4,
 "replantFore": true,
 "mouth": ["--hinge","0.245,0.66","--lip-y","0.235","--lip-slope","-0.3","--x-max","0.15","--z-min","0.63",
           "--tongue-pivot","0.22,0.74","--tongue-y-max","0.25","--close-angle","0.45","--tongue-scale","0.2",
           "--tongue-strict","--jaw-y-min","0.03","--cavity","0,0.17,0.79,0.13"],
 "mouthPaint": {"grid":28,"xMax":0.15,"zMin":0.66,"yMax":0.27,"yMin":0.03,"lipY":0.235,"lipSlope":-0.3,"hingeZ":0.66}
}
```
### 3-3. `work/pom/overrides.json`
```json
{
 "heightMeters": 0.28, "soleFur": true, "replantFore": true,
 "eyesVerified": {"eyes":[{"side":-1,"centre":[-0.127,0.404,0.767],"r":0.033},{"side":1,"centre":[0.113,0.413,0.778],"r":0.033}]},
 "eyeFill": [
  {"centre":[0.12,0.408,0.772],"r":0.046},
  {"centre":[-0.1156,0.4118,0.7741],"mirrorFrom":[0.1154,0.413,0.7744],"r":0.055}
 ],
 "mouth": ["--hinge","0.29,0.67","--lip-y","0.28","--lip-slope","-0.22","--x-max","0.16","--z-min","0.64",
           "--tongue-pivot","0.27,0.75","--tongue-y-max","0.29","--close-angle","0.45","--tongue-scale","0.2",
           "--tongue-strict","--jaw-y-min","0.04","--tongue-z-out","0.90","--cavity","0,0.235,0.8,0.13"],
 "mouthPaint": {"grid":28,"xMax":0.16,"zMin":0.67,"yMax":0.31,"yMin":0.04,"lipY":0.28,"lipSlope":-0.22,"hingeZ":0.67,"extraTris":[33154,34222]}
}
```
- `eyesVerified`는 정면 화면에서 찾은 눈꺼풀 위치입니다.
- `eyeFill`의 눈 중심은 텍스처의 어두운 눈동자 픽셀 중심이고, 두 눈은 x = ±0.1155로 대칭입니다.
- `eyesVerified`의 −0.127은 약 1cm 어긋나 있지만, 눈꺼풀은 이 값으로 사용자 확인을 받았으므로 그대로 둡니다.
- `extraTris`는 눈으로 확인해 추가한 삼각형 번호입니다. 메시가 바뀌면(경량화 결과가 달라지면) 다시 정해야 합니다.

### 3-4. `work/dachshund/overrides.json`
- `heightMeters` 0.3 (가정값), `furLength` "short", `padColor` "#2a201d", `bellySkin` "#c99b84"
- `eyesVerified`: 양쪽 좌표 + `lidTop` 0.95, `browDrop` 0. 눈꺼풀이 눈썹 무늬를 끌어내리지 않게 하는 값입니다.

### 3-5. 밀크 `work/milk-final/overrides.json`
- `eyesVerified` (v1.0에서 승인된 눈 좌표)만 있습니다. 키는 기본값이라 정원에서 v1.0 크기(3.6 단위)로 나옵니다.

### 3-6. 런타임 상수 (`runtime/mouth.js`)
- **기본값:** `closeAngle` 0.42 (웰시코기·포메는 0.45), `tongueScale` 0.25 (웰시코기·포메는 0.2), `speed` 4
- **혀 들어가기:** 크기 (1 − 0.15t, 1 − 0.4t, 1 − (1 − tongueScale)t)
- **입 안 색:** 셰이더 `vec4(0.035, 0.016, 0.012)`, 텍스처 칠 `[0.07, 0.035, 0.03]`

---

## 4. 기존 버전(Animation v1.0, 밀크 전용)과 달라진 점

v1.0의 밀크 전용 하드코딩 11가지와 각 조치는 `dog-pipeline/ANALYSIS.md`에 정리돼 있습니다. 요약:

1. **재질:**
   - 흰 털만 크림색으로 보정하고, 다른 밝은 털은 자기 털색으로 보정합니다.
   - 짙은 털은 "어두운 픽셀 = 눈·코" 규칙을 끕니다.
   - 짙은 털은 섬유 요철을 0.12로 낮춥니다 (닥스훈트 주황 선의 주원인).
2. **크기와 보폭:**
   - 강아지별 보폭과 거리를 몸길이·다리 길이 비율로 정합니다 (v1.0은 모두 밀크 보폭).
   - 정원 크기는 `heightMeters`로 정합니다 (v1.0은 모두 3.6 단위).
3. **방향 정규화:** 솟은 꼬리를 머리로 잘못 보던 문제를 얼굴 특징으로 판정해 해결했습니다.
4. **리그 보완** (`make_dp_rig.py`. 문제가 있을 때만 작동하고, 밀크 리그는 그대로):
   - T3: 등 높이를 몸통 가운데에서 잼. 고관절·어깨를 몸통 깊이 40% 높이로 올림.
   - T3b: 허벅지 가중치
   - T4: 턱이 너무 아래로 잡히면 머리 관절을 다시 잡음
   - T5: 엉덩이→가슴 오르막 제한 (포메 갈기)
   - T6~T8: 꼬리색으로 꼬리 확장, 꼬리 아랫면, 뿌리
5. **텍스처 후처리 단계를 새로 추가:** 6b (UV 테두리), 6c (눈 칠하기·대칭), 6d (턱·혀 뼈), 6e (입 안 칠하기)
6. **자세 (5~6차):**
   - 부위별 접지: 엉덩이와 가슴이 실제로 닿음.
   - 발바닥 패드가 바닥을 향함.
   - 휴식 엎드리기(`lie`)와 놀이 유도(`playBow`)를 분리.
   - 앞다리 곧게 (6차).
7. **눈:** v4 검출(양쪽 따로, 점점 좁혀 다시 시도). 실패하면 구 검출기로 대신하고, `eyesVerified`로 수동 지정할 수 있습니다.
8. **입 (새 기능):** 턱·혀 뼈, 자동 다물기, 입 안 검은 처리.
9. **강아지별 설정 플래그** (`character.json`): `replantFore`, `soleFur`, `fillEye` (현재 미사용), `clearEyeFur`, `eyesVerified`

---

## 5. 공통 라이브러리로 가져갈 파일

1. **런타임:**
   - `dog-pipeline/runtime/` 8개 파일 전체
   - 통합할 때는 `dog-breed-experiment/runtime/`과 **병합**해야 합니다 (8-1장).
2. **강아지 데이터 (짝으로 옮길 것):**
   - `work/corgi/`, `work/pom/`, `work/dachshund/`: `model.glb`, `rig.json`, `<name>.character.json`, `overrides.json`
   - `work/milk-final/` + `runtime-milk-final/`: 밀크 확정본 원본
3. **견종 추가 도구** (런타임에는 불필요):
   - `run.mjs`, `normalize.mjs`, `extract-profile.mjs`, `rig/autorig-dp.mjs` (+ `rig/node_modules`)
   - `uv_pad.py`, `swap_texture.mjs`, `eye_fill.py`, `add-mouth.mjs`, `mouth_paint.py`, `probe-mouth.mjs`
   - `verify.py`, `reference-milk.json` (보폭 비율의 기준 강아지 = 밀크 값)
4. **문서:** `README.md` (캐릭터 데이터 형식), `ANALYSIS.md`, `REPORT-corgi-pom.md`, `REPORT-run5.md`
5. **공용 유틸:** `ui-fold.js` (테스트 UI 접기, 화면 1/4 규칙)

## 6. 가져갈 필요 없는 실험용 파일

- **이전 차수 보존본:**
  - `runtime-run2~5/`, `lab-run2~5.*`, `build-runtime-run3~5.py`, `make_dp_rig-run3.py`, `make_eyes4-run4.py`, `eye_fill-run3.py`, `normalize-run5.mjs`, `rig/autorig-dp-run2~3.mjs`
  - `work/*-run1~5/`, `work/milk/`
- **생성 스크립트** (이미 결과가 `runtime/`, `rig/`에 반영됨):
  - `build-runtime.py`, `make_dp_rig.py`, `make_eyes3.py`, `make_eyes4.py`, `patch_run5.py`, `patch_run6.py`, `make_lab_run2.sh`
  - ⚠ **다시 실행하지 마세요.** `runtime/`의 일부 파일(`character.js`, `mouth.js`, `eyes.js` 일부)은 직접 고쳤기 때문에, 다시 생성하면 덮어써질 수 있습니다. 지금 `runtime/*.js`가 원본입니다.
- **측정·캡처:**
  - `shots/`, `shots.py`, `cmp_shots.py`, `metrics_all.py`, `regions_check.py`, `eyes_check.py`, `belly_cmp.py`, `tune.py`
  - `work/_probe/`, `work/_review/`, `work/dachs-test.*`
- **테스트 페이지:** `lab.html`/`lab.js`, `compare.html`, `stages.html`. 개발 도구로만 쓰고 게임에는 넣지 않습니다.
- **정원 복사본:** `dog-pipeline/garden/`. 프로젝트 기본 정원은 루트의 `garden/`입니다.
- **각 강아지 폴더의 부산물:** `lod/`, `model-before-*.glb`, `rig-before-mouth.json`, `probe.json`, `inspect.txt`, `log.json`, `report.md`

---

## 7. 아직 해결되지 않은 문제

| 대상 | 문제 |
|---|---|
| 웰시코기·포메·닥스훈트 | **실제 키가 가정값**입니다 (0.40 / 0.28 / 0.30m). 보호자 입력을 받아야 합니다 |
| 포메 | 앉기·엎드리기에서 엉덩이 털 일부가 바닥 아래로 들어갑니다 |
| 포메 | 기지개에서 앞발이 뜨는 프레임이 35% 남았습니다 (높이는 키의 1% 미만) |
| 포메 | '소형 풍성한 털형' 체형 프리셋은 설계만 했고, `normal`로 동작합니다 |
| 포메 | 파이프라인 리그 점검에서 "네 다리 찾음" 항목이 경고로 나옵니다 (뒷다리 정점 120/98개). 원래부터 있던 경고이고 동작에는 문제가 없습니다 |
| 웰시코기 | 입을 벌린 채 아주 가까이 옆에서 보면 입천장의 연어색이 조금 보입니다. 원래 그려진 입천장 색이라 그대로 두었습니다 |
| 닥스훈트 | 자기에서 턱이 바닥에 닿지 않습니다 (고관절 높이의 23%). 목 관절 위치가 원인입니다 |
| 닥스훈트 | 기지개에서 가슴이 거의 내려가지 않습니다 (앞다리 접기가 필요) |
| 닥스훈트 | 등 가운데에 아주 희미한 선이 남습니다 (UV 이음선으로 추정, 미확인) |
| 닥스훈트 | 다른 세션에서 엎드리기·자기 조합을 아직 정하지 않았습니다 |
| 밀크·닥스훈트 | `playBow`에서 엉덩이가 높고 앞발 패드가 앞을 향합니다 (4차 그대로) |
| 공통 | 관절별 회전 각도 제한이 없습니다 (무릎 방향과 패드 회전 상한 1.2rad만 있음) |
| 공통 | 기준값(배 기준선 20%, 관절 높이 40%, 털 거칠기 0.28~0.45)은 강아지 2~4마리로만 정했습니다. 모바일 실기 측정은 하지 않았습니다 |
| 공통 | 검은 털 강아지(블랙 래브라도 등)는 테스트하지 않았습니다. 눈 검출이 실패할 가능성이 가장 큽니다 |

---

## 8. 다른 시스템과 통합할 때 주의할 점

### 8-1. ⚠ 런타임이 두 벌입니다 (가장 중요)
`dog-breed-experiment/runtime/` (다른 세션, 진돗개·보더콜리·어깨뼈·자세 확장)은 이 폴더 런타임의 복사본에서 시작했지만, **아래 기능이 없습니다** (2026-11-29, 파일 내용으로 확인):

| 기능 | 이 폴더 런타임 위치 | 빠지면 |
|---|---|---|
| `soleFur` | `details.js` (`uSoleFur`), `character.js` | 포메 발바닥이 다시 새까맣게 나옴 |
| `replantFore` | `animator-generic.js` 106행 부근 (`RPL`) | 웰시코기·포메가 기지개·바닥 냄새에서 앞발이 뜸 |
| 입 안 `cavity` 셰이더 | `mouth.js` (뒷면 + `gl_FrontFacing` + 카메라 선 검사) | 그쪽은 다른 방식(`region`, 뒷면 메시, 입꼬리 덮개)이라 웰시코기·포메 입 안이 어떻게 보일지 **미확인** |

- **병합 방법:**
  - `dog-breed-experiment/runtime/`을 기준으로 위 3개를 옮겨 넣습니다.
  - 그다음 웰시코기·포메를 `lab`에서 입 다물기/벌리기, 기지개, 바닥 냄새, 발바닥 시점으로 확인합니다.
  - 두 입 처리 방식 중 하나를 고르거나, 강아지별로 고를 수 있게 합니다. `rig.mouth.params`에 `cavity`가 있으면 이 폴더 방식을 쓰는 식입니다.
- `felt-adaptive.js`와 `body-regions.js`는 두 폴더에서 같습니다. `eyes.js`, `details.js`, `animator-generic.js`, `body-presets.js`, `character.js`는 다릅니다.
- 다른 세션의 `dog-breed-experiment/pose-test/{corgi,pom,dachshund}/`는 이 폴더의 최종본을 복사한 것입니다. 입 설정(`cavity` 포함)이 같고, 어깨뼈와 발바닥 정리가 추가돼 있습니다. 어느 쪽을 최종 데이터로 쓸지 정해야 합니다.

### 8-2. 데이터 짝과 필드
- `model.glb`, `rig.json`, `<name>.character.json`은 **반드시 같은 폴더의 것끼리** 씁니다. 텍스처 후처리와 삼각형 번호(`extraTris`)는 그 모델에만 맞습니다.
- **런타임이 읽는 rig 필드:** `n2.headLandmarks`, `bellyLine`, 뼈 목록, `mouth.params` (`closeAngle`, `tongueScale`, `cavity`)
- **런타임이 읽는 character 필드:**
  - `appearance.{fur, bellySkin, padColor, soleFur, eyesVerified, fillEye, clearEyeFur, eyeColor, bodyPreset}`
  - `animation.*`, `animation.replantFore`, `world.heightMeters`
- 턱 뼈가 없는 모델(밀크, 닥스훈트)에서는 입 기능이 아무것도 하지 않습니다 (`mouth.available = false`).

### 8-3. 상대 경로 import
- `runtime/character.js` → `../../newmodel-pipeline/anim/eyes-v2.js` (구 눈 검출 fallback)
- `lab.js`, `dog-pipeline/garden/scene.js` → `../felt-material-experiment/felt.js`
- `run.mjs` → `../newmodel-pipeline/inspect.mjs`, `../lod-experiment/lod-pipeline.mjs`

폴더 구조를 바꾸면 이 경로를 맞추거나 파일을 함께 옮겨야 합니다.

### 8-4. 재질과 그리기
- **입 안 셰이더:** 턱이 있고 `cavity`가 있는 모델은 재질이 `DoubleSide`가 됩니다. 셰이더도 `onBeforeCompile`로 덧붙고, `customProgramCacheKey`에 `+mouthInside`가 붙습니다.
  - 그 재질을 다른 메시와 공유하거나, perfkit 배칭·재질 교체를 하면 깨질 수 있습니다.
  - 강아지 재질은 강아지 전용으로 두세요.
- **카메라 위치:** 입 안 셰이더는 `sk.onBeforeRender`로 매 프레임 입 위치를 계산합니다. 같은 메시를 여러 카메라로 그려도 정상이지만, 그림자 패스 같은 특수 패스에서는 확인하지 않았습니다.
- **정원 밝기:** 프로필의 `gardenTone`(흰 털 0.9, 그 외 1.0)은 `character.js`가 재질에 직접 적용합니다. 정원 쪽에서 강아지 색을 다시 바꾸지 마세요.
- 루트 `garden/`로 옮길 때는 `dog-pipeline/garden/scene.js`의 강아지 로딩 부분(96~125행)을 참고하세요. 크기, 발밑 그림자, 환경광을 강아지 재질에만 거는 처리가 있습니다. 정원 전체 environment로 걸면 종이 조각이 하얗게 뜹니다.

### 8-5. 크기
- 정원 크기는 `heightMeters` 기준입니다. 밀크 0.40m(가정) = 3.6 단위이고, 다른 견종은 이 비율로 정합니다.
- 키가 없으면 v1.0 크기(3.6)로 나옵니다.
- 메모리 규칙: 강아지는 150% (3.6 단위), 화면 높이의 20~30%.

### 8-6. 기타
- 모델을 다시 만든 뒤 브라우저 캐시 때문에 예전 모델이 보일 수 있습니다 (`?v=` 캐시 우회를 유지하세요).
- **동작 인터페이스** (행동 시스템과 연결할 때): `sit`, `lie`, `playBow`, `sleep`, `stretch`, `sniffGround`, 걷기·달리기·신나게 달리기, 소변(좌·우), 갸웃, 꼬리 3단계(`WAG_LEVELS`). 입은 자동이고, `mouth.setClosed(k)`와 `mouth.auto()`로 직접 조절할 수 있습니다.
- 맵·생태계 파일과 `performance-experiment/`는 이 작업에서 수정하지 않았습니다.

---

## 9. 의존성

- **Node 24.** `dog-pipeline/node_modules`: `@gltf-transform/core|extensions|functions` 4.5, `sharp` 0.35, `meshoptimizer` 1.3, `jpeg-js`. `rig/node_modules`도 필요합니다.
- **Python 3:**
  - `numpy`, `Pillow`: `uv_pad.py`, `eye_fill.py`, `mouth_paint.py`
  - `playwright` + 설치된 Chrome: `verify.py`와 캡처 스크립트용. 런타임에는 필요 없습니다.
- **브라우저 런타임:** three.js 0.187.0 (CDN importmap), `GLTFLoader` + `MeshoptDecoder`, `RoomEnvironment`
- **다른 폴더:**
  - `newmodel-pipeline/` (`inspect.mjs`, `anim/eyes-v2.js`, Animation v1.0 원본. 고정본은 `newmodel-pipeline/animation-v1.0/`)
  - `lod-experiment/lod-pipeline.mjs`
  - `felt-material-experiment/felt.js`
- **원본 GLB (프로젝트 루트):** `웰시코기.glb`, `포메.glb`, `Meshy_AI_DachshundMultiShotModel_20261127_image-to-3d-texture.glb`, `Meshy_AI_WhitePoodleModel_20261127_image-to-3d-texture.glb` (밀크)

---

## 10. 참고: 이 세션의 초기 작업 (지금은 다른 곳으로 이어짐)

이 세션은 2026-11-26부터 아래 실험도 했습니다. 최종본은 각 위치에 있고, 통합 기준은 다른 세션의 문서를 따릅니다.
- `prototype-a/`, `prototype-a2/` (종이 정원 시안), `dog-prototype/`
- `felt-material-experiment/` (펠트 재질 → `felt.js`, 런타임이 사용), `felt-smoothing-experiment/`, `lod-experiment/` (스무딩·경량화 → `run.mjs`가 사용)
- `rigging-experiment/` → `newmodel-pipeline/` (자동 리깅 n4, **Animation v1.0 고정본** `newmodel-pipeline/animation-v1.0/`, 설명 `ANIMATION-v1.0.md`)
- `ecosystem-experiment/` (작은 생물: 새 떼, 나비, 벌, 개미 행렬, 무당벌레, 크기 2배)
  - 루트 `garden/eco/`에 복사본으로 통합돼 있습니다 (CLAUDE.md). 원본 실험 폴더는 고정본입니다.
- `docs/camera-design.md`, `mobile-framing-experiment/dog-camera.js` (강아지가 화면 높이의 20~30%가 되게 하는 카메라, 정원이 사용)
