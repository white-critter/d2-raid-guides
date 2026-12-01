# Destiny 2 Raid Guides (`d2-raid-guides`) 작업 지침

이 문서는 컨텍스트가 압축되거나 새 대화가 시작되더라도 모든 레이드 공략 페이지가 동일한 품질·정확성·이미지 검증 기준을 유지하도록 정의한 저장소 규칙입니다.

**작업 전에 [AGENT_NOTES.md](AGENT_NOTES.md)를 함께 읽습니다.** 사용자가 준 피드백 전부, 레이드별로 이미 검증해 고친 내용, 출처가 갈려 병기해 둔 것, 사용자에게 물어 둔 한국어 명칭, 자료 출처와 수집 요령이 적혀 있습니다. 레이드 페이지를 고칠 때는 그 문서의 해당 레이드 항목을 먼저 확인해 검증된 내용을 되돌리지 않습니다. 새로 알아낸 것과 사용자의 새 피드백은 그 문서에 이어 적습니다.

---

## 1. 저장소 구조 및 UI/코드 컨벤션

- **허브 페이지:** 루트 [index.html](index.html)에 레이드 카드를 추가/활성화합니다. (정적 GitHub Pages 호스팅, `.nojekyll` 유지)
- **공통 정적 에셋 ([assets/](assets/)):** 모든 레이드 페이지는 중복 파일 없이 공통 스타일·스크립트를 참조합니다.
  - `assets/guide.css`: 다크 테마 (`#0f1219` 배경, `#171c28` 카드, `#f5c542` 골드, `#4fc3f7` 시안, Pretendard 폰트), 듀얼 모니터 절반 화면(`900px~1000px`) 최적화, 좌측 고정 사이드바 + 좁은 화면 상단 드롭다운/가로 탭
  - `assets/guide.js`: Vanilla JS 인터랙션 — 각 네임드의 `.key-card`에서 상단 "한눈에 보는 전체 공략"(`#sec-overview`)과 목차 항목을 자동 생성, "핵심만 보기" 토글(`body.focus-mode`, `localStorage` 키 `d2_guide_focus_mode`), YouTube 타임스탬프 영상 퍼사드(`.video-facade[data-yt-id]`), `data-img-switcher` 기반 최대 2버전 공략 이미지 스위처 및 라이트박스 연동, 이미지 라이트박스(`<dialog closedby="any">` + Safari 폴백), 역할별 탭(`hidden="until-found"` + WAI-ARIA 키보드 내비게이션), `body[data-storage-key]` 기반 `localStorage` 진행도 체크리스트(키는 반드시 레이드 슬러그 포함: `d2_<raid-slug>_checklist_v1`), 스크롤 스파이
- **레이드 폴더:** `<raid-slug>/` (예: `vog/`, `garden-of-salvation/`, `last-wish/`) 아래에는 다음 2가지만 둡니다.
  - `index.html`: 전체 공략 본문 (생략·축약 금지, `../assets/guide.css`, `../assets/guide.js` 연결 및 `<body data-storage-key="d2_<raid-slug>_checklist_v1">` 지정)
  - `images/`: 로컬 저장된 모든 공략 맵·스크린샷·드랍 테이블 이미지
- **기준 템플릿:** HTML 구조, CSS 클래스(`.key-card`, `.video-figure`, `.diagram-figure`, `.diagram-grid`, `.chest-card-media`, `.tabs-container`, `.danger-box` 등)는 [vog/](vog/) 및 [garden-of-salvation/](garden-of-salvation/)을 표준 레퍼런스로 삼아 일관성을 유지합니다.
- **도구 ([tools/](tools/)):**
  - `python tools/build_glossary.py` → 번지 공식 매니페스트(영문·한국어, API 키 불필요)를 받아 `tools/manifest/glossary.json` 생성 (`.gitignore` 대상, 게임 업데이트 후 폴더를 지우고 재실행)
  - `python tools/ko_lookup.py "Queenbreaker"` → 영문↔한국어 정식 명칭 조회 (`-x` 완전 일치, `-d` 설명문 검색, `-n60` 결과 수)
  - `python tools/check_pages.py` → 전 페이지 무결성 검사, `--fix-dims`로 `<img>` `width`/`height` 채우기 (이미지를 추가했으면 반드시 실행)

### 1-1. 핵심 기믹 카드 (`.key-card`) — 네임드 섹션 필수

모든 `section.encounter-section`은 섹션 헤더 바로 아래에 `.key-card` 1개를 둡니다. 전투 중 2~3초 흘끗 보고 이해할 수 있어야 합니다. (구 `.summary-box` "3줄 핵심 요약"은 사용하지 않습니다.)

```html
<div class="key-card">
  <span class="key-card-tag">핵심 기믹</span>
  <p class="key-goal">이 구간에서 할 일 한 문장 — <mark>가장 중요한 한 곳</mark></p>
  <p class="key-roles">조 분배 한 줄 (예: 보스조 2 · 문양조 2 · 잡몹조 2)</p>
  <ol class="key-steps">
    <li><span class="key-step-title">10자 안팎 행동 지시</span><span class="key-step-desc">30자 안팎 보충 한 줄</span></li>
    <!-- 3~5개, 실제 진행 순서 -->
  </ol>
  <dl class="key-facts">
    <div class="key-fact key-fact-wipe"><dt>전멸</dt><dd>전멸 조건 (필수)</dd></div>
    <div class="key-fact key-fact-dps"><dt>딜</dt><dd>딜 페이즈가 있을 때만</dd></div>
    <div class="key-fact"><dt>용사</dt><dd>등장할 때만</dd></div>
    <div class="key-fact"><dt>콜</dt><dd>"공팟 콜아웃" 2~4개</dd></div>
  </dl>
</div>
```

- 읽는 순서는 사용자가 쓰는 흐름 그대로: 목표 → 조 분배(`.key-roles`) → 할 일(시간순 번호 타일) → 전멸/딜/콜. "목표"·"조 분배" 라벨은 CSS가 붙입니다.
- 글보다 자료가 우선입니다. 문장을 늘리기보다 지도·움짤·영상을 카드 바로 아래에 붙입니다.
- 카드 안에는 `<strong>`/`<em>` 금지, 강조는 `<mark>`만 카드당 최대 2곳. 굵은 글씨를 남발하면 아무것도 강조되지 않습니다.
- `.key-goal`과 `.key-fact-wipe dd`는 상단 요약 표에 그대로 복사되므로 그 자체로 뜻이 통해야 합니다.
- 카드 내용은 아래 상세 본문·`#sec-terms` 용어와 반드시 일치해야 합니다.

### 1-2. 영상 (`.video-figure`)

말로 설명하기 어려운 기믹은 지도 다음·역할 탭 앞에 YouTube 타임스탬프 영상을 붙입니다 (한국어 영상 우선).

```html
<figure class="video-figure">
  <button type="button" class="video-facade" data-yt-id="VIDEO_ID" data-yt-start="123" data-caption="1넴 공략 영상">
    <img src="./images/yt_VIDEO_ID.jpg" alt="1넴 공략 영상 썸네일" loading="lazy" />
    <span class="video-play">영상으로 보기</span>
    <span class="video-time">2:03부터</span>
  </button>
  <figcaption>설명 · <a href="https://www.youtube.com/watch?v=VIDEO_ID&amp;t=123s" target="_blank" rel="noopener">YouTube에서 열기</a> (채널명)</figcaption>
</figure>
```

- 영상 ID는 `https://www.youtube.com/oembed?url=…&format=json`이 200을 돌려주는지(삭제·임베드 금지 영상은 실패) 확인하고, 타임스탬프는 영상 설명란 챕터에서만 가져옵니다. 추측한 시간 금지.
- 썸네일은 `https://i.ytimg.com/vi/<ID>/hqdefault.jpg`를 `images/yt_<ID>.jpg`로 저장합니다.

---

## 2. 절대 준수 규칙 (환각·임시방편·생략 금지)

1. **사용자에게 링크를 요구하지 말 것:** 대상 레이드의 Steam 커뮤니티 가이드, 해외/한국 공략 페이지는 스스로 검색·파싱해 확보합니다.
2. **URL 숫자 ID 환각 절대 금지:** 출처(`#sec-sources`)에 들어가는 모든 URL은 실제로 접속해 `<title>`과 본문을 확인한 링크만 기재합니다. 확인되지 않은 Steam `sharedfiles/?id=...`나 기사 ID를 지어내지 않습니다.
3. **임시 `<svg>` 도식 도피 금지:** Steam 가이드나 웹 공략에 실제 맵 구조도·심볼표·자리 배치도가 존재할 때는 절대 인라인 `<svg>`로 대체하지 않습니다. (`<svg>`는 웹상에서 도저히 이미지를 찾을 수 없는 예외적인 소형 보조 도식에만 최후 수단으로 사용)
4. **D2 최신 패치 기준 엄수:** 복각 레이드라도 데스티니 1(D1) 시절 기믹·상자 위치·챌린지를 절대 섞지 말고, 데스티니 가디언즈(D2) 최신 패치(무기 리프레시, 심안 제작, 호손 주간 퀘스트, 2026년 6월 업적의 기념비(Monument of Triumph) 업데이트의 레이드 경이 촉매제·만신전 등) 기준으로만 작성합니다. "촉매제 없음"처럼 없다고 단정하는 내용은 반드시 최신 자료로 재확인합니다.
5. **끝까지 완성 (생략 금지):** 후반부 네임드, 부가 기믹, HTML/CSS/JS 코드를 `...`, `// 나머지 동일` 등으로 축약하지 않습니다.
6. **용어는 한국판 '데스티니 가디언즈' 정식 표기:** 무기·방어구·경이·촉매제·특성·기원 속성·네임드·활동·챌린지·업적·퀘스트 등 모든 고유 명칭은 `python tools/ko_lookup.py`로 번지 공식 한국어 표기를 확인해 씁니다 (예: The Queenbreaker → `여왕의 배반자`, Deepsight → `심안`, Conditional Finality → `조건부 최종성`, Pantheon → `만신전`). 첫 등장에는 `정식 한국어 (English)`로 병기합니다. 매니페스트에 없는 적 이름·버프/디버프·지형은 나무위키 등 한국어 자료로 확인하고, 그래도 못 찾으면 `번역(원문 영문)` 형태로 쓴 뒤 **미확인 목록을 모아 사용자에게 질문**합니다 (사용자가 직접 돕겠다고 했습니다). 임의 번역을 정식 명칭처럼 쓰지 않습니다. 공팟 은어(토사물, 야구장, 빨테 등)는 "공팟 콜아웃"으로 구분해 유지합니다.

---

## 3. 이미지 크롤링 · 육안 검증 표준 절차

1. **실제 가이드 페이지 탐색 (우선순위):**
   - **1순위 (한국어 맵/콜아웃/기믹 도식·GIF):**
     - **시루s [Siru_s] 유튜브 + team-hexagon 배포 글 (가장 먼저 확인):** 사용자가 "보기 좋은 자료"로 직접 짚은 출처입니다. 네임드별 가이드 영상 설명란에 챕터와 `team-hexagon.tistory.com/<글번호>` 배포 링크가 있고, 배포 글에 구간별 한국어 지도·문양 모음·진행 움짤·역할별 루트가 있습니다. 확인된 글번호와 받는 요령은 [AGENT_NOTES.md](AGENT_NOTES.md) 4절.
     - **Steam 커뮤니티 가이드:** `site:steamcommunity.com/sharedfiles/filedetails "<레이드 한국어명>"` 검색 → HTML 파싱해 섹션 제목별 `images.steamusercontent.com` 이미지 URL 추출.
     - **나무위키:** `https://namu.wiki/w/<레이드 한국어명>` 직접 HTTP 요청 → `data-src="//i.namu.wiki/i/..."` 속성에서 한국어 맵 구조도·기믹 비교 이미지·GIF 추출 (`Referer: https://namu.wiki/` 헤더로 다운로드).
   - **2순위 (드랍 테이블 & 리프레시 무기/상자):** `Blueberries.gg` (`blueberries.gg`)의 최신 인포그래픽 및 무기 이미지.
   - **3순위 (숨겨진 상자 · 촉매제 · 구멍/절벽 등 길찾기 스크린샷):** `Eurogamer`, `Shacknews`, `IGN`, `GameSpot` 등의 가이드를 검색·파싱해 실제 인게임 스크린샷을 확보합니다.
   - 일반 HTTP 요청이 차단되거나 검색 결과만으로 페이지 탐색이 어려우면 `browser` 서브에이전트나 브라우저 MCP로 직접 열어 이미지 URL을 추출합니다.
2. **필수 첨부 대상:**
   - **모든 네임드/구간 맵 구조도 & 문양(심볼) 표**
   - **숨겨진 상자 전 위치 스크린샷** (찾을 수 있는 최대치 확보 — 절벽 틈, 비밀 통로 입구, 퍼즐 큐브 등 말로만 설명하기 어려운 장소 필수)
   - **시각 확인이 필요한 핵심 기믹** (바닥 웅덩이, 정화 우물, 텔레포트 링 전/후, 구금/억류, 오라클/문양 보는 시점 등)
   - **드랍 테이블 인포그래픽 & 경이 무기 이미지**
   - **GIF·영상:** 움직임을 봐야 이해되는 기믹은 GIF(5MB 이하) 또는 1-2절의 YouTube 타임스탬프 영상을 붙입니다.
   - **한국어 자료 우선, 버리지 않기:** 한국어 지도·도식이 있으면 1번으로 쓰고, 더 나은 영문 자료가 있으면 버리지 말고 `data-img-switcher`(최대 2버전)로 함께 보여 줍니다.
3. **다운로드 및 파일 검증:**
   - `User-Agent`와 해당 출처의 `Referer` 헤더를 포함해 `<raid-slug>/images/`에 저장합니다.
   - 응답의 실제 바이너리 매직 바이트(`PNG`, `JPEG`, `WebP`, `GIF`)를 검사해 올바른 확장자를 부여하고, **5KB 미만이거나 HTML 에러 페이지인 파일은 즉시 폐기**합니다.
4. **전수 육안 확인 필수:**
   - 다운로드한 모든 이미지는 본문에 넣기 전 이미지 보기 도구(`read_file`/`Read`)로 직접 열어 내용을 확인합니다.
   - 장식용 배너, 해상도가 깨진 썸네일, 다른 구간 이미지는 삭제하고 맞는 이미지로 교체합니다.

---

## 4. 작성 완료 후 팩트 & 무결성 자체 감사 체크리스트

본문 작성을 마친 뒤 반드시 아래 항목을 한 번 더 교차 검증한 후 완료 보고를 합니다.

- [ ] **핵심 기믹 카드:** 모든 네임드 섹션에 `.key-card`가 있고(전멸 조건 포함), 한 줄 목표·단계가 짧으며 아래 본문과 내용이 일치하는가?
- [ ] **한국어 정식 용어:** 모든 고유 명칭을 `tools/ko_lookup.py`로 확인했는가? 미확인 명칭은 `번역(원문 영문)`으로 쓰고 사용자에게 질문했는가?
- [ ] **용사(Champion) 검증:** 각 네임드별 등장 용사 종류(보호막/저지 불가/과부하)가 실제와 일치하는가? (등장하지 않는 네임드를 잘못 포함하지 않았는가?)
- [ ] **방향/콜아웃 정합성:** 본문의 좌/우·앞/뒤·시계 방향 설명이 첨부한 맵 이미지의 기준 방향과 100% 일치하는가? (내부/외부 전송조 시선 180° 반전 여부 특히 확인)
- [ ] **숨겨진 상자 & 촉매제:** D1과 D2 차이를 혼동하지 않았으며, 상자 개수·위치·퍼즐 조건이 최신 D2 기준과 일치하는가?
- [ ] **드랍 테이블 & 심안(빨간 테두리):** 본문 표의 네임드별 무기/방어구 드랍과 첨부한 인포그래픽이 100% 일치하는가? 호손 주간 퀘스트명·확정 빨간 테두리 규칙이 최신 기준인가?
- [ ] **경이 무기 & 촉매제:** 레이드 경이의 획득처·촉매제 유무·획득처·효과가 최신 기준인가?
- [ ] **파일 & 링크 검증:** `python tools/check_pages.py`가 문제 없이 통과하는가? (참조된 모든 `./images/...` 파일 존재·5KB 초과, 중복 id 없음, 체크리스트 개수 일치) `#sec-sources`의 모든 URL과 영상 ID가 실제로 유효한가?
- [ ] **브라우저 확인:** 900~1000px 폭과 모바일 폭에서 실제로 열어 핵심 카드·이미지·영상·탭이 깨지지 않는지 보았는가?

---

## 5. 사용자가 원하는 작업 방식 (요약 — 전문은 AGENT_NOTES.md 1절)

- **자료가 글보다 중요합니다.** 글이 부족해도 지도·움짤·영상을 잘 가져오면 됩니다. 문장을 늘리지 말고 자료를 핵심 카드 바로 아래에 붙입니다.
- **핵심 기믹이 한눈에 들어와야 합니다.** 사용자가 가장 여러 번 말한 요구입니다. 사용자가 정리하는 순서는 목표 → 핵심 기믹 → 조 분배 → 할 일을 시간 흐름대로.
- **억지로 뜯어고치지 않습니다.** 본문 대규모 재작성은 사용자가 요청할 때만 하고, 평소에는 한 번 빠르게 훑어 가볍게 다듬습니다.
- **글자를 다시 작게 하지 않습니다.** 사용자가 작다고 해서 전체를 +1px 키운 상태입니다.
- **링크·자료는 스스로 찾습니다.** 한국어 자료가 1번이고, 영문 자료는 버리지 말고 스위처 2번 탭에 둡니다.
- **작업 뒤 내용·이미지를 한 번 더 재검토합니다.** 확인 못 한 것은 단정하지 말고 본문에 그렇게 적습니다.
- **미리보기를 보여 주겠다고 했으면 주소가 실제로 열리는지 확인합니다.**
- **커밋·푸시는 사용자가 말할 때만 합니다.**
