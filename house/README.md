# house — 집 내부와 AI 추억 앨범

정원의 집 안입니다. 가구가 곧 기능의 입구입니다.

| 가구 | 기능 |
|---|---|
| 액자 | 올린 사진과 영상을 한 장씩 감상 |
| 책장 | 추억 앨범 열람, 사진·영상 추가 |
| 책상 | 편지 쓰기 |
| 편지함 | 써 둔 편지 열람 |

설계 배경, 검증 결과, 한계, 다음 단계는 [`docs/handoff/house-memory-album-handoff.md`](../docs/handoff/house-memory-album-handoff.md)에 있습니다.

## 실행

```sh
node house/server/server.mjs          # http://127.0.0.1:8300/app/  (집만: /house/)
```

- 정원에서 집을 누르면 강아지가 문 앞으로 걸어가고 집이 열립니다. 문 근처에서는 `집에 들어가기` 버튼도 보입니다.
- 이 서버는 정적 파일과 앨범 구성 API(`/api/compose`)를 함께 제공합니다. 어느 Claude가 답하는지는 다음 순서로 정해집니다.
  - `ANTHROPIC_API_KEY`가 환경 변수나 최상위 `.env`에 있으면 Anthropic SDK를 씁니다. 배포용 경로이며 `house/server`에서 `npm install`이 필요합니다.
  - 키가 없고 이 컴퓨터에 `claude` 명령이 로그인되어 있으면 그 구독으로 호출합니다. 개발용입니다.
  - 둘 다 없으면 AI 없이 날짜와 장소만으로 앨범을 구성합니다.
- `AUREVOIR_AI=api|cli|off`로 강제할 수 있고, `AUREVOIR_MODEL`로 모델을 바꿉니다(기본 `claude-opus-5-5`).
- `python -m http.server`로 열어도 집은 동작합니다. 이때는 `/api`가 없으므로 날짜와 장소 기반 구성만 됩니다.

## 구조

```
house.js            방(팝업 연출), 가구 4종, 패널(책장·액자·책상·편지함)
album-view.js       스크랩북 렌더러와 편집(제목, 글, 배치, 앨범 간 사진 이동)
house.css
memory/
  cluster.js        사진 → 추억 단위. segment(첫 분류), assign(증분), bursts(연사)   [순수 함수]
  compose.js        추억 → 앨범. 규칙 구성기, repair(검증·보정), applyComposition(병합) [순수 함수]
  ingest.js         파일 → asset. 해시, EXIF, 썸네일, 시각 서명                      [브라우저]
  store.js          IndexedDB
  pipeline.js       위 단계를 잇는 흐름
server/
  server.mjs        정적 서버 + /api/health, /api/compose
  prompt.mjs        시스템 프롬프트, 출력 스키마
test/
  memory.test.mjs   node --test house/test
  make-samples.py   EXIF(날짜·GPS)가 든 샘플 사진 생성
  e2e.py            실제 브라우저 검증(Playwright)
```

## 검증

```sh
node --test house/test
python house/test/make-samples.py /tmp/samples
python house/test/e2e.py http://127.0.0.1:8300 /tmp/samples /tmp/shots        # house | app | all
```

브라우저에 저장된 사진과 앨범을 비우려면 `/house/?reset=1`로 엽니다.
