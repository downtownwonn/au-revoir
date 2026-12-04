# Au revoir 공식 반려견 라이브러리 (`dog-library/`)

2026-11-29 통합 세션이 만들었습니다. 여러 세션이 따로 만든 강아지 6종을 **한 곳에서 같은 방법으로** 불러 쓰게 묶은 폴더입니다.
원본 폴더(`dog-pipeline/`, `dog-breed-experiment/`, `newmodel-pipeline/`)는 하나도 고치지 않았고, 여기에는 **복사본**만 있습니다.

정원의 견종 메뉴에서 **사진 속 웰시코기**를 고르면 사진에 맞춘 털 무늬와 체형을 볼 수 있습니다. 캐릭터 ID는 `corgi-photo`입니다. [정원에서 열기](../app/?dog=corgi-photo) · [모델과 동작 살펴보기](viewer.html?dog=corgi-photo)

## 1. 견종 6종

| id | 이름 | 상태 | 가져온 곳 | 체형 설정 | 입 |
|---|---|---|---|---|---|
| `milk` | 푸들(밀크) | 확정 | `dog-breed-experiment/pose-test/milk` | `milk` (일반 + 진돗개식 자기, 목 내림 절반) | 없음 |
| `dachshund` | 닥스훈트 | **현재 상태 그대로 포함** | `dog-pipeline/work/dachshund` (5차) | `longLow` | 없음 |
| `corgi` | 웰시코기 | 확정 | `dog-pipeline/work/corgi` | `normal` | 있음 (dog-pipeline 방식) |
| `pom` | 포메라니안 | 확정 | `dog-pipeline/work/pom` | `normal` | 있음 (dog-pipeline 방식) |
| `jindo` | 진돗개 | 확정 | `dog-breed-experiment/jindo` | `jindo` | 있음 (dog-breed 방식) |
| `border-collie` | 보더콜리 | 확정 | `dog-breed-experiment/border-collie` | `borderCollie` (+ 진돗개식 자기) | 있음 (dog-breed 방식) |

- 견종별 확정 내용, 알려진 문제, 키(가정값)는 **`breeds.json`** 에 있습니다.
- **닥스훈트:** 사용자 결정(2026-11-29)에 따라 미완성 동작이 있어도 지금 상태 그대로 넣었고, 이번 통합에서 고치지 않았습니다. 미완성 동작:
  - 자기: 턱이 바닥에 닿지 않음(고관절 높이의 23%)
  - 기지개: 가슴이 거의 내려가지 않음
  - 바닥 냄새: 코가 바닥에서 키의 약 24% 높이
  - 앉기: 엉덩이는 닿지만 몸통이 거의 수평
  - 놀이 유도: 엉덩이가 높고 앞발바닥이 앞을 향함
  - 등 가운데 아주 희미한 선(텍스처 이음선으로 추정)
  - 엎드리기·자기 방식(원래/진돗개식)을 아직 고르지 않음 → 지금은 원래 방식

### 견종 데이터를 고른 기준 (중요)
- **밀크:** 사용자가 2026-11-28에 "자기는 진돗개식(목 내림 절반)"으로 골랐습니다. 이 동작에는 어깨뼈 관절이 필요해서, 어깨뼈·발바닥 젤리(1.4배)·머리 이음새 정리가 들어간 `pose-test/milk` 사본을 썼습니다.
  밀크 6차 고정본(`dog-pipeline/work/milk-final` + `runtime-milk-final`)은 원래 자리에 그대로 있습니다.
- **웰시코기·포메·닥스훈트:** 사용자가 눈·입·발바닥·꼬리를 확인한 `dog-pipeline/work/` 원본을 썼습니다. `pose-test/`의 사본(어깨뼈·발바닥 다시 칠하기 추가)은 이 세 견종에서는 사용자 확정 기록이 없고, 고른 자세(원래/원래)에는 필요 없어서 쓰지 않았습니다.
- **진돗개·보더콜리:** `dog-breed-experiment/`의 본 모델(최종 채택)을 썼습니다.
- 각 견종의 `model.glb`, `rig.json`이 원본과 **바이트 단위로 같은지** 확인했습니다.

## 2. 쓰는 법

```js
import { loadBreeds, loadDog } from '../dog-library/index.js';
const breeds = await loadBreeds();                 // breeds.json의 6종
const dog = await loadDog('jindo', { env });       // env: 강아지 재질에만 거는 환경광
scene.add(dog.root);
// 매 프레임: dog.update(dt)
// 동작: dog.animator.setGait('walk'|'run'|'sprint'|'stand'), sit(), lie(), sleep(), wake(), standUp(),
//       stretch(), sniffGround({duration}), playBow(), pee('L'|'R'), tilt(), setWag(0..4)
// 입(턱이 있는 견종만): dog.animator.mouth.setClosed(0..1), mouth.auto()  — 평소엔 자동(잘 때 다묾)
```
- 정원 크기는 `character.json`의 `heightMeters`로 정해집니다(밀크 0.40m = 3.6칸 기준). 모든 견종의 키는 **가정값**입니다.
- 테스트 페이지처럼 모든 견종을 같은 높이로 보려면 `loadDog(id, { ignoreHeight: true, standHeight })`.
- 모델을 다시 만든 뒤에는 `loadDog(id, { bust: true })`로 브라우저 캐시를 피합니다.

## 3. 폴더

| 경로 | 내용 |
|---|---|
| `index.js` | 진입점: `loadBreeds`, `getBreed`, `loadBreedFiles`, `loadDog`, `createCharacter`, `WAG_LEVELS`, `BODY_PRESETS` |
| `breeds.json` | 견종 목록과 상태·확정 내용·알려진 문제 |
| `breeds/<id>/` | `model.glb`, `rig.json`, `<id>.character.json`, `overrides.json`(다시 만들기 설정). **세 파일은 반드시 같은 폴더 것끼리** |
| `runtime/` | 합친 런타임 (아래 4장) |
| `runtime/legacy/eyes-v2.js` | 예전 눈 찾기(대체용). `newmodel-pipeline/anim/eyes-v2.js` 복사본 |
| `viewer.html` | 6종 보기 테스트 페이지 (메뉴 기본 접힘, 화면 1/4 이하) |
| `check/` | 보존 확인 도구(원본과 화면 비교) |

## 4. 런타임을 합친 방법
- 기준: `dog-breed-experiment/runtime/` (진돗개·보더콜리·밀크 자세, 어깨뼈, 발가락, 새 발바닥 젤리, 성격 레이어 설계).
- `dog-pipeline/runtime/`에만 있던 것을 옮겨 넣었습니다(인수인계 8-1장):
  | 기능 | 파일 | 쓰는 견종 |
  |---|---|---|
  | `soleFur` 발바닥 털색 다시 칠하기 | `details.js`, `character.js` | 포메 |
  | `replantFore` 앞발 다시 딛기 | `animator-generic.js` | 웰시코기, 포메 |
  | 입 안 처리 `cavity` 방식 | `mouth.js` | 웰시코기, 포메 |
  | 눈 찾기 다시 시도(아래 띠) + `fillEye` | `eyes.js` (dog-pipeline 판 그대로) | 필요할 때만 |
  | `clearEyeFur` | `character.js` | 필요할 때만 |
- **입 처리는 두 방식을 모두 그대로 둡니다.** `rig.json`의 `mouth.params.cavity`가 있으면 dog-pipeline 방식(웰시코기·포메), 없으면 dog-breed 방식(진돗개·보더콜리). 턱 뼈가 없으면(밀크·닥스훈트) 아무것도 하지 않습니다.
- 바꾼 곳에는 `[dog-pipeline]` 주석이 붙어 있습니다.

## 5. 보존 확인 (`check/`)
- `check/compare.html?dog=<id>&rt=src|lib`: 같은 동작 순서(서기 → 걷기 → 앉기 → 엎드리기 → 자기 → 깨기 → 일어나기 → 기지개 → 바닥 냄새 → 놀이 유도)를 고정 시간 간격으로 돌려 3개 시점(옆·얼굴·아래)에서 찍습니다.
  - `rt=src`: 그 견종을 확정할 때 쓴 원래 런타임 + 원래 데이터
  - `rt=lib`: 이 라이브러리
- `python dog-library/check/run_check.py <포트>`: 두 결과를 픽셀 단위로 비교해 `check/result.txt`에 씁니다. 결과는 `docs/handoff/integration-dog-library-handoff.md`에 있습니다.

## 6. 견종 추가·다시 만들기 (내부 도구, 런타임에는 필요 없음)
- 도구는 원래 폴더에 그대로 둡니다(복사하지 않음).
  - 웰시코기·포메·닥스훈트: `dog-pipeline/run.mjs` + `breeds/<id>/overrides.json` (인수인계 `dog-pipeline-...-handoff.md` 1장)
  - 진돗개·보더콜리: `dog-breed-experiment/run.mjs` + `overrides.json` (`--from-rig` 가능)
  - 밀크: 다시 만들지 않습니다. 고정본 `dog-pipeline/work/milk-final`에 `dog-breed-experiment`의 `add-scapula.mjs`, `paw-paint.mjs`, `smooth-weights.mjs --seam head`를 적용한 것이 지금 데이터입니다(`overrides.milk-final.json`은 고정본의 설정).
- 다시 만든 결과는 **새 이름**으로 만든 뒤 확인하고 `breeds/<id>/`에 세 파일을 함께 옮기세요.

## 7. 다른 시스템과 합칠 때
- 강아지 재질은 강아지 전용으로 두세요(입 안 셰이더, 눈꺼풀, 발바닥이 재질에 붙어 있음). perfkit 정적 병합에서 강아지는 `exclude`로 뺍니다. 입 안 메시(`mouthInside`, `mouthCornerDark`)도 스킨 메시입니다.
- 어깨뼈가 있는 모델(밀크·진돗개·보더콜리)은 `chest → legXX_scap → legXX_upper` 순서입니다.
- 발 뼈 이름은 모두 `legFL_paw` 등 같은 규칙이라 정원 발자국이 그대로 맞습니다.
- 정원 `lighting.js`는 강아지 재질의 `color`·`envMapIntensity`를 바꿉니다. 런타임은 털 톤에 따라 `color`를 0.9(흰 털) 또는 1.0으로 둡니다. 정원 연결 때 이 기준값을 확인해야 합니다.
- three.js 0.187.0 (CDN importmap), 인터넷 필요.
