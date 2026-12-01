# 인수인계: 견종별 기본 모델 리깅·애니메이션 (진돗개·보더콜리 + 밀크/포메/코기/닥스훈트 자세 테스트)

작성: 2026-11-29 · 작업 폴더: `dog-breed-experiment/` (이 세션 전용) · 이 문서만 읽고 결과물을 재사용할 수 있게 썼습니다.

---

## 0. 한눈에
- **방향:** 견종마다 미리 리깅·애니메이션을 마친 "기본 모델"을 쓰고, 개별 강아지는 사진·텍스트로 외형·성격만 바꾼다. 자동 리깅 파이프라인(`dog-pipeline/`)은 견종 추가용 내부 도구.
- **최종 채택(본 모델):** 진돗개 `dog-breed-experiment/jindo/`, 보더콜리 `dog-breed-experiment/border-collie/`
- **자세 테스트 결과(사본에 반영):** 밀크·포메·웰시코기·닥스훈트 `dog-breed-experiment/pose-test/<견종>/` (원본 `dog-pipeline/work/*`, `ref/milk-final`은 건드리지 않음)
- **런타임:** `dog-breed-experiment/runtime/` (= `dog-pipeline` 런타임의 복사본 + 견종 기능). 통합 시 이 폴더가 기준.
- **견종별 사용자 확정 조합(엎드리기/엎드려 자기):**

| 견종 | 엎드리기 | 엎드려 자기 | 적용 위치 |
|---|---|---|---|
| 진돗개 | 진돗개식 | 진돗개식 | `BODY_PRESETS.jindo` |
| 보더콜리 | 원래 | 진돗개식(자기만) | `BODY_PRESETS.borderCollie` (+ 본 폴더에 어깨뼈) |
| 밀크 | 원래 | 진돗개식(자기만, 목 내림 절반) | `BODY_PRESETS.milk` + `pose-test/milk` 프로필 |
| 포메 | 원래 | 원래 | 변경 없음 |
| 웰시코기 | 원래 | 원래 | 변경 없음 |
| 닥스훈트 | **미결정**(원래 유지) | **미결정** | 변경 없음 |

---

## 1. 실행 방법 · 테스트 URL

### 서버
```
cd "C:\Users\신혜원\Desktop\au revoir"
python -m http.server 8173 --bind 127.0.0.1
```
(세션이 바뀌면 꺼집니다. "failed to load page"면 서버부터 켜기.)
three.js는 CDN importmap(`three@0.187.0`, `lab.html` 7행)으로 불러옵니다 → 인터넷 필요.

### 테스트 페이지 (UI는 기본 접힘, 화면 1/4 이하, H 키 = UI 전체 숨기기)
| 용도 | URL |
|---|---|
| 진돗개 | http://127.0.0.1:8173/dog-breed-experiment/lab.html?dog=jindo&show=current |
| 보더콜리 | http://127.0.0.1:8173/dog-breed-experiment/lab.html?dog=border-collie&show=current |
| 견종별 적용 전후 비교 (왼쪽 원래 / 오른쪽 현재 설정) | http://127.0.0.1:8173/dog-breed-experiment/pose-compare.html?dog=milk (dog=milk/pom/corgi/dachshund/border-collie) |
| 자세 테스트 사본 단독 | `lab.html?dog=<견종>&show=current&pt` |
| 진돗개 자세 전체를 임의 견종에 (실험) | `lab.html?dog=<견종>&show=current&pt&pose=jindo` |
| 원래 동작 강제 | `...&pose=orig` |
| 입 확대 보기 | `...&view=mouth` (메뉴 끝 '입 다물기/벌리기/자동') |
| 뼈대 보기 | `...&bones` 또는 메뉴 '뼈대 보기' (몸 반투명 + 관절 색점) |

lab 쿼리 정리: `dog`, `show=current`(현재 결과만 크게), `pt`(pose-test 사본 폴더), `pose=jindo|orig`, `bones`, `view=face|mouth`, `preset=<이름>`, `bp=<JSON>`(프리셋 필드 덮어쓰기), `contacts`(접촉 표시), `noui`, `manual`(측정 스크립트용).
lab은 모델·rig·프로필을 `?v=<시각>`으로 불러 브라우저 캐시를 피합니다.

뼈대 점 색: 노랑 몸통·목·머리 / 빨강 어깨·고관절(upper) / 초록 팔꿈치·무릎(lower) / 파랑 손목·비절(paw) / 흰색 발가락(toe) / 주황 꼬리 / 분홍 턱·혀.

### 다시 만들기 (모델 + 리그 + 후처리)
`dog-breed-experiment/`에서:
```
node run.mjs ../진돗개.glb jindo --overrides jindo/overrides.json                 # 전체 (경량화 포함, 약 2~4분)
node run.mjs ../진돗개.glb jindo --from-rig --overrides jindo/overrides.json      # 리깅+후처리만 (약 1분)
node run.mjs ../보더콜리.glb border-collie --from-rig --overrides border-collie/overrides.json
```
둘 다 마지막 확인 시 정상 재생성됨. 후처리(`overrides.post`)는 각 스크립트의 `model-before-*.glb` 백업을 지우고 처음부터 다시 적용합니다.

### 측정·캡처 도구 (Playwright + 설치된 Chrome, 동시에 2개 이상 띄우지 말 것)
```
python measure.py jindo "" <tag>      # 모든 동작 측정 → _review/metrics-<tag>.json + 캡처
python shots.py <tag> "dog=jindo&show=current" act:lie n:400 view:side shot:side ...   # 임의 시퀀스 캡처
```

---

## 2. 최종 파일 경로

### 2-1. 본 모델 (채택)
| 파일 | 내용 |
|---|---|
| `dog-breed-experiment/jindo/model.glb` | 진돗개 리깅 완료 모델 (50k, 2K WebP, 후처리 모두 적용) |
| `dog-breed-experiment/jindo/rig.json` | 뼈 위치·영역·후처리 기록(`tailCut`, `mouth`, `toes`, `scapula`, `pawPaint`, `elbowWeights`, `hindWeights`) |
| `dog-breed-experiment/jindo/jindo.character.json` | 프로필 (bodyPreset=jindo, 눈 좌표 확인값, heightMeters 0.55 **가정치**) |
| `dog-breed-experiment/jindo/overrides.json` | 재생성 설정 (아래 3-1) |
| `dog-breed-experiment/border-collie/` | 보더콜리 동일 구성 (`border-collie.character.json`, heightMeters 0.53) |

### 2-2. 자세 테스트 사본
`dog-breed-experiment/pose-test/{milk,pom,corgi,dachshund,border-collie}/` = `model.glb`, `rig.json`, `<견종>.character.json`
- 출처: milk ← `ref/milk-final`(= `dog-pipeline/work/milk-final` 사본), pom/corgi/dachshund ← `dog-pipeline/work/{pom,corgi,dachshund}`, border-collie ← 본 폴더 사본
- 추가된 것: 모두 어깨뼈(`add-scapula.mjs`), 밀크·포메·닥스훈트·보더콜리 발바닥 정리(`paw-paint.mjs`), 밀크 머리 이음새 가중치 섞기(`smooth-weights.mjs --seam head`), 밀크 프로필 `appearance.bodyPreset = milk`, 밀크 `rig.json pawPaint.padScale = 1.4`
- **주의:** 이 사본의 결과는 `dog-pipeline/work`(원본)에 반영되지 않았습니다. 통합 시 사본을 쓰거나 같은 후처리를 원본 재생성에 넣어야 합니다.

### 2-3. 런타임 (`dog-breed-experiment/runtime/`)
| 파일 | 역할 / 이 세션 변경 |
|---|---|
| `character.js` | `createCharacter()` 진입점. 입(`createMouth`) 연결, `fibreBump` 읽기 |
| `animator-generic.js` | 동작 전체. 견종 분기 다수 추가(아래 4장) |
| `body-presets.js` | `BODY_PRESETS` (normal, longLow, large, **jindo, borderCollie, milk** 등), `selectBodyPreset` (프로필 bodyPreset override 읽음), `SLEEP_POSE_FIELDS` |
| `mouth.js` | 턱·혀 닫기, 입 안 검은 면, 입꼬리 검은 덮개, 가운데 검은 판 |
| `details.js` | 배 피부, 발바닥 젤리(새 모양 `padShape2`: rig에 `pawPaint` 있을 때, 크기 `pawPaint.padScale`) |
| `eyes.js`, `felt-adaptive.js`, `body-regions.js` | 공통(복사본) |
| `personality.js` | 성격 레이어 인터페이스(1차, 미사용 설계) |

의존: `character.js`가 `../../newmodel-pipeline/anim/eyes-v2.js`(구 눈 검출, fallback)를 상대경로로 import → 통합 시 경로 주의.

### 2-4. 후처리 스크립트 (`dog-breed-experiment/`, node, `@gltf-transform`·`sharp` 사용)
| 스크립트 | 역할 | 쓰는 곳 |
|---|---|---|
| `rig/autorig-dp.mjs` | 자동 리깅 복사본 + 견종 옵션(`--backline-y --tail-zmax --tail-above --tail-root --spine-robust --belly-measured --hind-joints --fore-joints --fore-skin`) | run.mjs |
| `tail-cut.mjs` | 등에 붙은 꼬리 끝 분리 + 구멍 막기(위치로 정점 묶어 찾음) + 꼬리끝 가중치 | 진돗개 |
| `add-mouth.mjs` | 턱·혀 뼈 추가(벌린 입 모델), 혀 테두리 흡수·혀색 칠, 턱 아래(`headLandmarks.yJaw`) 제외 | 진돗개, 보더콜리 |
| `add-toes.mjs` | 발가락 관절 `legXX_toe` | 진돗개 |
| `add-scapula.mjs` | 어깨뼈 `legXX_scap` (chest와 upper 사이). `--top` 없으면 앞다리 길이 비례 위치 | 진돗개(`--top -0.05,0.22,-0.13`), 보더콜리, pose-test 전부 |
| `paw-paint.mjs` | 발바닥 텍스처의 검은 덩어리를 발 털색으로 지움(젤리는 런타임이 그림) | 진돗개(`--height 0.1`), 보더콜리, pose-test 밀크·포메·닥스훈트 |
| `elbow-weights.mjs` | 팔꿈치 아래 피부는 아래팔만 따름(가슴·윗팔 가중치 제거) | 진돗개 |
| `hind-weights.mjs` | 뒷다리 정강이 뒤 피부의 골반 가중치 제거 + `wasTorso` 기록 | 진돗개 |
| `smooth-weights.mjs` | 관절 주변 또는 `--seam <뼈>` 이음새 가중치 섞기 | pose-test 밀크만 |
| `run.mjs` | 전체 파이프라인 (복사본, `--from-rig`, `overrides.rigArgs`, `overrides.post`) | |
| `extract-profile.mjs` | 프로필 생성 (`featureByLuminance`, `fibreBump` override) | |

### 2-5. 테스트·문서
- `lab.html` / `lab.js` (테스트 페이지), `pose-compare.html` (전후 비교), `compare.html`, `garden/` (정원 **복사본**, `scene.js`의 DOGDIR이 견종 폴더)
- 보고서: `REPORT.md`(1차), `REPORT-2.md`~`REPORT-5.md`(2~14차 상세 수치), `POSE-TEST.md`(다른 견종 테스트), `PIPELINE-IMPROVEMENTS.md`(공통 반영 제안 1~17), `PERSONALIZATION.md`(외형 개인화 설계), `README.md`

---

## 3. 사용자 확정 설정값

### 3-1. 진돗개 `jindo/overrides.json`
```
rigArgs: --backline-y 0.25 --tail-zmax 0.40 --tail-above 0.035 --tail-root 0,0.42,-0.90 --spine-robust --belly-measured
         --hind-joints 0.14,-0.02,-0.71;0.15,-0.30,-0.56;0.16,-0.52,-0.81   (고관절;무릎;비절)
         --fore-joints 0.15,0.05,0.36;0.16,-0.30,0.24                       (어깨;팔꿈치)
         --fore-skin 0.7
post: tail-cut.mjs --zone -0.5,-0.2 --cut-y 0.25 --half-x 0.16
      add-mouth.mjs --hinge 0.40,0.63 --lip-y 0.385 --x-max 0.13 --z-min 0.60 --tongue-pivot 0.37,0.70 --tongue-y-max 0.44 --close-angle 0.42 --tongue-scale 0.25
      add-toes.mjs --split 0.55
      add-scapula.mjs --top -0.05,0.22,-0.13
      paw-paint.mjs --height 0.1
      elbow-weights.mjs
      hind-weights.mjs
기타: bodyPreset jindo, headRange tilt 0.16, heightMeters 0.55(가정), eyesVerified(좌우 눈 좌표)
```
### 3-2. 보더콜리 `border-collie/overrides.json`
```
rigArgs: --spine-robust --belly-measured ; smoothing 0.5 ; featureByLuminance false ; fibreBump 0.15
post: add-mouth.mjs --hinge 0.33,0.70 --lip-y 0.30 --x-max 0.11 --z-min 0.66 --tongue-pivot 0.30,0.76 --tongue-y-max 0.37 --close-angle 0.52 --tongue-scale 0.12
      add-scapula.mjs
      paw-paint.mjs
기타: bodyPreset borderCollie, headRange tilt 0.21, heightMeters 0.53, eyesVerified
```
### 3-3. `runtime/body-presets.js` 진돗개 프리셋 (사용자 확인 거친 값)
```js
jindo: {
  walk: { duty: 1.04 }, flex: { run: 0.85, sprint: 0.9 }, bowPads: true, bowPadMax: 1.2,
  hindStill: { lieBack: 0.05, liePitch: -0.7, lieOut: 0.03, liePole: [0.15,-0.6,1], sitBack: 0.0, sitPitch: -0.7, sitOut: 0.02, sitPole: [0.4,0.45,1], hockLift: 0.012, bowStand: 1 },
  sitChestCounter: 0.3,               // 앉기: 가슴 뼈가 몸 들림의 30%를 되돌림 (앞쪽 목)
  sitNeckSlide: [0, -0.03, 0.04],     // 앉기: 목 관절을 가슴 앞으로 (x 몸길이, 모델 좌표)
  bowClear: 0.15,                     // 놀이 유도 가슴 높이 (x 고관절 높이)
  foreLie: { lift: 0.06, elbowBack: 1, reach: 0.97, out: 0, pitch: 0.2, elbowAng: -0.15, elbowFloor: true, elbowLift: 0.03,
             pawFollow: 1, sameInSleep: true, refFore: 0.743, step: [0.05, 0.2, 0.1, 0.07] },
  sleepTail: [[-0.6, 0.3, 1.5], [0, 0.1, 0.25], [0, 0, 0.1], [0, 0, 0]],   // 꼬리 관절별 [pitch, yaw, roll]: 옆으로 기울며 내려옴
  doze: { chest: 0.0, neck: 1.2, head: -0.8, pMax: 1.4, chin: true, neckSlide: [0, -0.15, 0.05], slideAt: 0.5, refNeck: 0.374 },
  scap: { swing: 0.3, lie: -0.25, lieDrop: -0.15, lieFwd: 0.03, refFore: 0.743 },
}
```
- 의미: 엎드리기 = 앞몸 숙임(0.2rad) + 어깨뼈 내림 → 윗팔이 어깨에서 앞아래로 비스듬히 바닥 팔꿈치까지, 아래팔·발은 바닥 따라 쭉 뻗음, 앉기→엎드리기 때 앞발 한 걸음씩(왼→오른) 내디딘 뒤 뻗음. 자기 = 앞다리 엎드리기와 동일, 목 관절을 앞아래로 내려 머리가 앞발 사이 바닥, 꼬리 옆으로.
- `refFore`/`refNeck`: 진돗개 기준 길이. 다른 견종에 쓰면 앞다리·목 길이 비율로 자동 축소.
- 공통 견종 조합: `JINDO_SLEEP(extra)` = `{ foreLie: {...jindo.foreLie, sleepOnly: true}, doze, sleepTail, scap }`
  - `borderCollie` = 기존값 + `JINDO_SLEEP()`
  - `milk` = `normal` + `JINDO_SLEEP({ lieDrop: -0.06 })`, `doze.neckSlide = [0, -0.07, 0.025]` (목 내림 절반: 귀 뒤 털 늘어남 방지)

### 3-4. 기타 확정
- 발바닥 젤리: 큰 패드 1 + 발가락 젤리 4(틈 보이게), 색 = 프로필 padColor(진돗개 짙은 갈색). 밀크 크기 1.4배.
- 입: 평소 벌린 입(헥헥), 잘 때·눈 많이 감으면 자동으로 다묾(혀 먼저 → 턱). 입꼬리·입안은 다물었을 때 검게.
- 꼬리(진돗개): 등에 붙은 꼬리 끝 분리.
- 테스트 UI: 화면 1/4 이하, 기본 접힘, 크기·줌 변경 없이 UI만 숨김.

---

## 4. 기존(dog-pipeline v1.0 런타임)과 달라진 점

### 리그 구조
- 진돗개: 해부학 관절 직접 지정(어깨가 팔꿈치 앞, 고관절은 허벅지 안), **비절**(뒷다리 paw 뼈 = 발허리+발), **발가락** `legXX_toe`, **어깨뼈** `legXX_scap`, **턱·혀** `jaw`/`tongue`. 뼈 이름은 기존 규칙 유지(추가만).
- 보더콜리: 어깨뼈, 턱·혀 추가.
- 가중치 정리: 팔꿈치 아래 아래팔, 뒷다리 정강이, 앞가슴 털(`--fore-skin`), 꼬리 끝.

### `animator-generic.js` 추가 분기 (모두 프리셋 필드가 있을 때만 동작 → 다른 견종 영향 없음)
| 필드 | 동작 |
|---|---|
| `hindStill` | 비절 리그 뒷다리 엎드리기·앉기·놀이 유도 자세 |
| `foreLie` (+`sleepOnly`, `step`, `sameInSleep`, `elbowFloor`, `pitch`, `refFore`) | 앞다리 뻗기, 한 걸음, 앞몸 숙임 |
| `scap` | 어깨뼈 회전·내림(걷기 시 윗다리 흔들림 30% 따라감, 앉기에선 끔) |
| `doze.neckSlide/refNeck` | 잘 때 목 관절 이동 |
| `sleepTail` | 잘 때 꼬리 |
| `sitNeck`, `sitChestCounter`, `sitNeckSlide` | 앉을 때 목·가슴 |
| `bowClear` | 놀이 유도 가슴 높이 |
| 발가락 뼈(`bt`) 있으면 | 바닥 근처에서 발가락 수평 유지, 뻗은 앞발은 반쯤 굽힘 |
| `rig.hindWeights.wasTorso` | 다시 칠한 정점을 자세 계산에서 예전처럼 몸통으로 취급 |
| `bowPads/bowPadMax` | 놀이 유도 앞발 패드 바닥 향함 |
- `selectBodyPreset`이 프로필 `appearance.bodyPreset` override를 읽음(전에는 lab 쿼리로만).
- lab: 키(`heightMeters`) 무시하고 모든 개 같은 높이로 표시.

---

## 5. 공통 라이브러리로 가져갈 것
1. **`dog-breed-experiment/runtime/` 전체** (`character.js`, `animator-generic.js`, `body-presets.js`, `mouth.js`, `details.js`, `eyes.js`, `felt-adaptive.js`, `body-regions.js`, `personality.js`) — 기존 dog-pipeline 런타임을 이것으로 교체/병합.
2. **본 모델 데이터:** `jindo/`·`border-collie/`의 `model.glb`, `rig.json`, `*.character.json` (+ 재생성용 `overrides.json`).
3. **후처리 스크립트**(견종 추가 도구로): `run.mjs`, `rig/autorig-dp.mjs`, `extract-profile.mjs`, `tail-cut.mjs`, `add-mouth.mjs`, `add-toes.mjs`, `add-scapula.mjs`, `paw-paint.mjs`, `elbow-weights.mjs`, `hind-weights.mjs`, `smooth-weights.mjs`, `uv_pad.py`, `swap_texture.mjs`, `normalize.mjs`.
4. 밀크·포메·코기·닥스훈트를 이 설정으로 쓸 경우: `pose-test/<견종>/` 사본(또는 같은 후처리를 원본 재생성에 추가).
5. 공통 반영 제안 목록: `PIPELINE-IMPROVEMENTS.md`.

## 6. 가져갈 필요 없는 실험용 파일
- `_review/` (캡처·측정 결과), `_keep/` (이전 단계 백업: `jindo-run*`, `jindo-before-chin`, `border-collie-*`)
- 각 견종 폴더의 `model-before-*.glb`, `rig-before-*.json`, `lod/`, `log.json`, `run*.log`, `probe.json`, `inspect.txt`, `report.md`
- `chest-fringe.mjs` (시도 후 미채택), `probe-*.mjs`, `_q.mjs`, `_cam.js`, `make_dp_rig.py`, `verify.py`, `measure.py`, `shots.py`, `ui-fold.js`, `compare.html`, `pose-compare.html`, `lab.html`/`lab.js`(테스트 페이지 — 개발 도구로만)
- `garden/` (정원 복사본, 원본 맵 아님)
- `reference-milk.json`, `ref/runtime-milk-final/`

---

## 7. 아직 해결되지 않은 문제
- **닥스훈트 조합 미결정** (엎드리기·자기 모두 원래 유지 중). 진돗개식 시 자는 동안 머리가 바닥까지 안 내려감(턱 0.41), 발가락 젤리가 발끝 가장자리에서 잘림.
- 포메·코기·밀크·닥스훈트 결과는 **사본에만** 있음(원본 미반영). 웰시코기·밀크 발바닥: 밀크만 정리, 코기는 안 함.
- 진돗개: 바닥 냄새 때 코가 바닥까지 안 내려감(턱 0.3~0.45), 신나게 달리기 배 흔들림 26(밀크 17), 입 다물면 입꼬리에 작은 흰 이빨 조각·정면 앞니 쪽 얇은 선, 키 0.55m는 가정치(미확인).
- 보더콜리: 입 다물 때 앞쪽 얇은 분홍 조각(혀끝) 약간.
- 밀크 젤리: 크기 1.4배에서 발가락 젤리가 큰 패드에 살짝 닿음, 위치가 발 가운데에서 약간 비낌, 광택 흰 줄.
- 진돗개식 자세를 포메·코기에 쓰면 목·어깨 털 줄무늬(현재 미적용이라 문제 없음).
- 걷기 배 흔들림 지표가 뒷다리 가중치 수정 후 1.33 → 2.17 (화면상 문제 보고 없음).

## 8. 통합 시 주의
- **런타임 두 벌 존재:** `dog-pipeline/`(원본, 이 세션은 읽기 전용) vs `dog-breed-experiment/runtime/`(최신). 합칠 때 dog-breed 쪽을 기준으로, dog-pipeline에만 있는 변경(예: 그쪽 세션의 입 처리)이 있는지 diff 필요.
- **rig.json 필드 의존:** 런타임이 `rig.mouth`(입), `rig.pawPaint`(새 젤리·padScale), `rig.hindWeights.wasTorso`(자세 계산), `rig.n2.headLandmarks`, 뼈 목록(`rig.bones`: scap/toe 포함)을 읽음. 모델과 rig.json은 반드시 짝으로 옮길 것.
- **뼈 계층 변경:** 어깨뼈가 있는 모델은 `chest → legXX_scap → legXX_upper`. `legXX_upper.parent === chest`를 가정하는 코드가 있으면 깨짐(animator는 대응 완료).
- 프리셋 선택: 프로필 `appearance.bodyPreset.value`가 있으면 그것을 씀(jindo, borderCollie, milk). `normal`·`longLow` 등 공통 프리셋은 바꾸지 않았음.
- **정원 크기:** 정원에서는 `heightMeters`로 크기를 정함(밀크 0.40m 가정 = 3.6u). 진돗개 0.55·보더콜리 0.53은 가정치. lab만 키를 무시.
- `character.js`의 상대경로 import(`../../newmodel-pipeline/anim/eyes-v2.js`) 위치 맞출 것.
- 입 기능은 "벌린 입으로 생성된 모델"용(턱·혀 뼈 추가 방식). 다문 입 모델은 dog-pipeline 쪽 방식(REPORT-face) 사용.
- 퍼포먼스: 입 안 검은 면·입꼬리 덮개는 스킨드 메시 2개 추가(작은 부분 메시). perfkit 적용 시 스킨드 메시 배칭 대상에서 제외.
- 측정 스크립트는 브라우저를 동시에 2개 이상 띄우면 시간 초과. 순차 실행.
- 프로젝트 공통 규칙(CLAUDE.md): 테스트 UI는 화면 1/4 이하·기본 접힘, 정원 기본은 `garden/`(이 세션의 `dog-breed-experiment/garden/`은 복사본).

## 9. 의존성
- Node 24, `dog-breed-experiment/node_modules` (`@gltf-transform/core|extensions|functions` 4.5, `sharp` 0.35, `meshoptimizer`), `rig/node_modules`
- `run.mjs` 외부 참조: `../newmodel-pipeline/` (`inspect.mjs`, `normalize.mjs`), `../lod-experiment/lod-pipeline.mjs`
- Python 3 + `playwright`(Chrome 채널) + `Pillow` (측정·캡처용, 런타임 불필요)
- 원본 GLB: 프로젝트 루트 `진돗개.glb`, `보더콜리.glb`, `포메.glb`, `웰시코기.glb`, `Meshy_AI_DachshundMultiShotModel_…glb`, `Meshy_AI_WhitePoodleModel_…glb`(= 밀크 원본)
