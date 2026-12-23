# 공식 물 표현 모듈 (2026-11-29 채택)

`water-library/index.js`는 확정된 물 표현 B·D·E입니다. 시각적 값은 `water-experiment/`(동결된 원본) 그대로입니다.
- 스타일: `shallow`(B 반투명 얕은 물), `surface`(D 셰이더 수면), `carved`(E 땅을 파서 만든 수심 + D)
- 확인 페이지: http://127.0.0.1:8200/water-library/check/ (`?place=stream|pond|sea&style=...`)
- 화면 비교: `python water-library/check/shots.py`

## 2026-11-29 변경 (사용자 요청)
- 흰 표시(반짝임·물결선·거품)를 다시 절반으로 줄였습니다.
- **여러 물을 하나로**: `waterBody({ kind: 'union', parts: [{ shape, preset }, ...] })`.
  - 개울이 호수로, 물줄기가 바다로 부드럽게 이어집니다.
  - 수면과 바닥이 하나라 경계가 각지지 않습니다.
  - 흐름, 깊이, 색은 지점마다 가까운 물의 값을 따릅니다.
  - 이어지는 물은 끝을 상대 물 안쪽까지 겹치게 그립니다. 그래야 땅 종이가 그 사이까지 오려집니다.

## 사용법
```js
import { waterBody, createWater, createWaterSystem } from '../water-library/index.js';
const WS = createWaterSystem({ quality: 'high' });                          // 월드에 하나
const body = waterBody({ kind: 'stream', line: [[x, z], ...], half: 1.8 }); // 또는 'shore'(바다), 'pond'(연못·호수, outline)
const water = createWater(H, body, { system: WS, palette: C, style: 'carved', preset: 'stream' });   // preset: stream | pond | lake | sea
water.cutGround(groundSheet);                                               // 땅 종이에 물 자리를 오려냄
H.onStep((t) => WS.update({ t, sun: key.intensity / LIGHT.keyIntensity, rain: raining ? 0.55 : 0, wind: wind.level }));
WS.splash(x, z);                                                           // 물결 (반려견이 물에 닿을 때)
```
- **장소마다 조절하는 값**(덮어쓰기): `maxDepth`, `slope`(물가 경사), `colors{shallow, deep, rim, foam, bedDeep}`, `waveHeight`, `waveSize`, `waveSpeed`, `flow[x,z]`, `stretch`, `surf`, `alpha`, `sparkle`
  - `waveSize`, `waveSpeed`, `sparkle`이 1이면 확정된 모습 그대로입니다.
- **프리셋:** `stream`과 `sea`는 확정값입니다. `pond`와 `lake`는 시작값일 뿐이라 장소를 만들 때 조정합니다.

## 통합할 때 주의
1. **땅 오리기:** `cutGround`는 인쇄된 땅에 구멍을 냅니다. 테마나 계절이 바뀌어 땅을 다시 인쇄하면 다시 불러야 합니다(`scene.js`의 `painter`).
   - 구멍 아래 보이는 "바깥 종이"(폭 800짜리 판)는 `y = -8`로 내립니다.
   - 지형 등고선 종이가 물 위를 덮지 않게 합니다.
2. **성능:** 물 그룹은 `userData.dynamic`이라 `bakeStatic`에서 빠집니다. 셰이더 재질이라 원래 따로 그려집니다.
   - 화질을 바꿀 때 `WS.setQuality(tier)`를 같이 부릅니다. low는 출렁임과 반짝임을 끄고, high는 바다의 두 번째 거품선을 켭니다.
3. **맵 규칙:** `RULES.setWater(water.rulesDist(margin))`로 연결합니다. 물이 여러 곳이면 거리 함수의 최솟값을 씁니다.
   - 날씨의 물웅덩이와 계절 모듈은 `L.streamDist`를 씁니다. 물 위치가 바뀌면 `-water.w`로 바꿔 넘겨야 합니다.
4. **높이:** 물은 주변 땅이 y=0이라고 가정합니다. 언덕 위 물은 `water.group.position.y`로 올리고, 그 높이의 땅 종이를 오립니다.
5. **경로:** 이 모듈은 `../world/base/papercraft/lib/`을 불러 씁니다. 다른 곳으로 옮기면 import 경로를 고칩니다.
6. **아직 없음:** 겨울에 물이 어는 모습은 디자인이 정해지지 않았습니다. 새 표현은 사용자와 합의한 뒤에만 추가합니다.
   - 종이 파도(구 C)는 금지입니다.
