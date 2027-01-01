# Destiny 2 Raid Guides (`d2-raid-guides`) 작업 지침

이 문서는 컨텍스트가 압축되거나 새 대화가 시작되더라도 모든 레이드 공략 페이지가 동일한 품질·정확성·이미지 검증 기준을 유지하도록 정의한 저장소 규칙입니다.

**작업 전에 [AGENT_NOTES.md](AGENT_NOTES.md)를 함께 읽습니다.** 사용자가 준 피드백 전부, 레이드별로 이미 검증해 고친 내용, 출처가 갈려 병기해 둔 것, 사용자에게 물어 둔 한국어 명칭, 자료 출처와 수집 요령이 적혀 있습니다. 레이드 페이지를 고칠 때는 그 문서의 해당 레이드 항목을 먼저 확인해 검증된 내용을 되돌리지 않습니다. 새로 알아낸 것과 사용자의 새 피드백은 그 문서에 이어 적습니다.

---

## 1. 저장소 구조 및 UI/코드 컨벤션

- **허브 페이지:** 루트 [index.html](index.html)에 레이드 카드를 추가/활성화합니다. 첫 화면은 사이트 메뉴와 검색 → 바로가기 한 줄 → 분류(레이드/던전/만신전/최고급 작전/경이 임무/숨겨진 경이, Q·E로도 전환)와 이어보기 → 카드 순서이고, "공략 페이지 보는 법"은 목록 아래에 둡니다(1920×1080에서 레이드 카드 두 줄이 첫 화면에 보여야 함). 던전·만신전·최고급 작전·경이 임무·숨겨진 경이 카드는 `build_dungeons.py`가 분류별 시작/끝 주석 사이를 채웁니다. 전환 상태는 주소(`#dungeons`, `#pantheon`, `#pinnacle`, `#missions`, `#secrets`)에 남습니다. (정적 GitHub Pages 호스팅, `.nojekyll` 유지)
  - 카드 그림은 원본 대신 `assets/cards/`의 작은 사본을 씁니다. 레이드 카드의 그림을 바꾸면 `src`에 원본 주소를 적고 `python tools/card_images.py`를 돌립니다. 나머지 카드는 `build_dungeons.py`가 함께 만듭니다.
  - `assets/hub.js`와 `assets/hub.css`에서 공략 즐겨찾기, 이어보기, 정렬과 설명·보상 정보창을 관리합니다. 카드에 마우스를 올리면 포인터 옆에, 키보드로 이동하면 카드 옆에 표시하고 Esc로 닫습니다. 터치·고대비 화면에서는 설명과 보상을 카드 안에서 그대로 읽습니다. 기본 배율은 82%이며 본문 폭과 열 전환은 기존 90% 배치에 맞춥니다. 여섯 분류의 각 행에서 사진, 제목, 난이도와 펼쳐진 설명·보상의 시작선을 맞추는 하위 그리드를 유지합니다. 난이도는 범례와 같은 순서로 칸마다 색을 구분합니다. 자세한 내용은 [AGENT_NOTES.md](AGENT_NOTES.md) 41·48·60·66·70절.
  - `assets/site.js`와 `assets/site.css`는 전 페이지의 통합 검색 단추·링크 복사·장비 즐겨찾기·정신 능력치 표시를 공유합니다. `assets/search.js`가 허브와 통합 검색의 결과를 만듭니다. 허브 이외에는 검색창을 열 때 색인과 검색 코드를 받습니다. 도감 안의 `/`는 도감 검색, `Alt+/`는 통합 검색입니다. 목록을 넣기 전이라 검색창이 숨어 있는 직업 아이템 판정 첫 화면에서는 `/`도 통합 검색을 엽니다.
  - [404.html](404.html)은 없는 주소에서 뜨는 안내입니다. 깊은 주소에서도 열리도록 내부 주소가 모두 `/d2-raid-guides/`로 시작하므로, 저장소 이름이나 도메인이 바뀌면 함께 고칩니다.
- **공통 정적 에셋 ([assets/](assets/)):** 모든 레이드 페이지는 중복 파일 없이 공통 스타일·스크립트를 참조합니다.
  - `assets/guide.css`: 검정 게임 메뉴 디자인([AGENT_NOTES.md](AGENT_NOTES.md) 64절). 색·서체·배율은 `assets/theme.css`에서 관리 (배경 `#0C0D10`, 표면 `#17181D`, 이동·선택 `#F2F3F5`, 본문 링크 `#A8CBFF`, 목표·경이 금색, 전멸 줄 `#8C1D2A`, 모서리는 모두 직각, `Pretendard Variable` + `Barlow Condensed` + `IBM Plex Mono`), **FHD 가로(1920×1080) 최우선 · FHD 세로(1080×1920) 하한(모바일 대응 제외)**, 전 해상도 상단 1줄 고정 내비게이션 바(`.topbar-nav`)
  - `assets/guide.js`: Vanilla JS 인터랙션 — 각 네임드의 `.key-card`에서 상단 "한눈에 보는 전체 공략"(`#sec-overview`)과 `.topbar-tabs` 항목을 자동 생성, "핵심만 보기" 토글(`body.focus-mode`, `localStorage` 키 `d2_guide_focus_mode`), YouTube 타임스탬프 영상 퍼사드(`.video-facade[data-yt-id]`), `data-img-switcher` 기반 최대 3버전 공략 이미지 스위처 및 라이트박스 연동, 현재 탭에서 그림 전체 보기(그림이나 구간의 그림 보기 단추 → 창에 맞춤, 좌우 방향키로 앞뒤 그림, 숫자 키로 버전 전환, 그림·닫기·Esc로 복귀), 공략 단축키(Q·E 앞뒤 구간, F 핵심만 보기, 그림 창의 F·P·C. [AGENT_NOTES.md](AGENT_NOTES.md) 94절), 역할별 탭(`hidden="until-found"` + WAI-ARIA 키보드 내비게이션), `body[data-storage-key]` 기반 `localStorage` 진행도 체크리스트(키는 반드시 레이드 슬러그 포함: `d2_<raid-slug>_checklist_v1`), 지연 로딩 이미지 자리 미리 잡기(`width`·`height` 속성 → `--w`·`--ar`), 상단 1줄 바 스크롤 스파이(섹션 위치 기준 · 목차로 이동한 항목은 직접 스크롤하기 전까지 유지) · 가로 휠 스크롤 · 오버플로 페이드 감지
  - 공략 내 목차는 상단 바 링크로 만듭니다. 구간 완료는 기존 `enc-*` 체크 항목에 연결합니다. 상자와 수집품은 제목 등에 `data-complete="chest-1"`처럼 해당 체크 항목의 `data-check-id`를 지정합니다. 던전·임무는 생성기가 붙입니다. 기존 저장 키와 번호를 임의로 바꾸지 않습니다.
  - **위쪽 사이트 메뉴**(`.site-nav`)는 전 페이지가 같습니다. 항목은 `tools/site_nav.py`에서 고치고 이 파일을 실행한 뒤 `build_dungeons.py`를 네 분류(기본·`--missions`·`--pinnacle`·`--pantheon`) 모두 다시 돌립니다. 상단 메뉴의 목적지와 직업 아이템 판정의 첫 화면에 연결한 스타일·스크립트가 바뀌어도 `site_nav.py`를 실행합니다. `assets/site.js`의 `firstAssets`는 생성물입니다. 공략에서는 스크롤하면 메뉴가 밀려나고 구간 줄(`.topbar-inner`)만 붙어 있으므로, 붙어 있는 높이가 필요하면 `.topbar-nav`가 아니라 `.topbar-inner`를 잽니다.
- **레이드 폴더:** `<raid-slug>/` (예: `vog/`, `garden-of-salvation/`, `last-wish/`) 아래에는 다음 2가지만 둡니다.
  - `index.html`: 전체 공략 본문 (생략·축약 금지, `../assets/guide.css`, `../assets/guide.js` 연결 및 `<body data-storage-key="d2_<raid-slug>_checklist_v1">` 지정)
  - `images/`: 로컬 저장된 모든 공략 맵·스크린샷·드랍 테이블 이미지
- **무기·퍽 도감 ([weapons/](weapons/)):** `index.html`(뼈대·보는 법·출처), `data.js`·`judge-data.js`(생성물, **손으로 고치지 않음**), `assets/weapons.css`·`assets/weapons.js`(화면), `assets/roll-finder.js`(같은 출시판의 3·4번 퍽), `assets/weapons-judge.js`(내 무기 판정). 레이드 폴더 규칙(`images/`, 핵심 카드 등)은 적용하지 않습니다. 설계·출처·고칠 때 주의점은 [AGENT_NOTES.md](AGENT_NOTES.md) 18·19·49·51절, 대용사 규칙과 1·2번 칸은 78절. 공략이나 빌드에 용사 대응을 적을 때도 78절을 따릅니다.
- **방어구 세트 추천 ([armor/](armor/)):** 상황별 추천 조합과 세트 56종 표. `index.html`(뼈대·보는 법·출처), `data.js`(생성물, **손으로 고치지 않음**), `assets/armor.js`·`assets/armor.css`(화면, 거르기 단추·등급 모양은 `weapons.css`를 함께 씀). 설계·출처는 [AGENT_NOTES.md](AGENT_NOTES.md) 20절.
- **경이 방어구 도감 ([exotic-armor/](exotic-armor/)):** 경이 141종의 착용 모습·효과·획득처·관련 빌드와 직업 아이템의 정신 192조합을 보여 줍니다. `index.html`(뼈대·보는 법·출처), `data.js`(생성물, **손으로 고치지 않음**), `assets/exotic-armor.js`·`assets/exotic-armor.css`(화면). 추천·필요 능력·운용·주의는 `tools/exotic_armor/recommendations.txt`, 개별 정신의 효과·용례는 `spirits.txt`, 3차 능력치 순서는 `third_stats.txt`에서 고칩니다. 직업·좌우 칸 및 능력치 검증은 [AGENT_NOTES.md](AGENT_NOTES.md) 46·47·52절.
  - **내 직업 아이템 판정 ([exotic-armor/mine/](exotic-armor/mine/))**은 `assets/dim-csv.js`(무기와 공용), `assets/class-judge.js`(DIM 방어구 해석과 판정), `assets/class-items.js`·`assets/class-items.css`(화면)를 씁니다. 추천 외 156조합의 활용 예는 `tools/exotic_armor/pair_uses.txt`, 전체 192조합의 PvE·시련의 장 등급과 근거는 `pair_ratings.txt`에서 고칩니다. 한 개뿐인 장비의 분해 고려는 한 개씩만 확인합니다. 중복 여분 검색에는 같은 직업·양쪽 정신이 일치하고 남길 장비가 확인된 여분만 들어갑니다. 판정 기준과 저장·검사 방법은 [AGENT_NOTES.md](AGENT_NOTES.md) 54~55절.
  - 방어구 세트 직접 맞추기는 `assets/armor-plan.js`와 `assets/armor.css`가 담당합니다. 직업과 정신 번호를 보존해 경이 도감과 빌드에서 `armor/#plan`으로 연결합니다. 구성 주소와 저장 키는 48절에 있습니다.
- **빌드 목록 ([builds/](builds/)):** 직업별 빌드를 왼쪽 목록·오른쪽 상세로 보여 주고 DIM 로드아웃 주소를 만들어 줍니다. `index.html`(뼈대·보는 법·출처), `data.js`(생성물, **손으로 고치지 않음**), `assets/builds.js`·`assets/builds.css`(화면, 두 칸 배치와 거르기 단추는 `weapons.css`를 함께 씀). 설계·출처는 [AGENT_NOTES.md](AGENT_NOTES.md) 21절.
- **던전 공략 ([dungeons/](dungeons/)):** 던전 11개. `dungeons/<slug>/index.html`은 **생성물이라 손으로 고치지 않습니다.** 내용은 `tools/dungeons/<slug>.json`에서 고치고 `build_dungeons.py`를 다시 돌립니다. 그림은 `dungeons/<slug>/images/`. 구성·핵심 카드·이미지 규칙은 레이드와 같고 `assets/guide.css`·`guide.js`를 함께 씁니다. 설계·출처는 [AGENT_NOTES.md](AGENT_NOTES.md) 22절.
- **만신전 ([목록](index.html#pantheon))**의 휘황한 칼루스·빼어난 모르게스·폭동 프라임 혁명은 `tools/pantheon/*.json`과 `tools/pantheon_guide.py`에서 구성합니다. 전투별 지도·영상·역할은 `tools/missions/weapons-of-the-pantheon.json`과 공유합니다. 무기 퀘스트의 기존 진행 항목 17개를 보존하고 공통 내용을 바꾸면 두 분류를 모두 생성합니다. `pantheon/<slug>/index.html`은 생성물입니다. 위업 계산 화면은 `assets/pantheon.js`·`assets/pantheon.css`를 씁니다. 출처·순서·그림 위치는 [AGENT_NOTES.md](AGENT_NOTES.md) 66절.
- **최고급 작전 ([목록](index.html#pinnacle))**은 경이 임무 12편의 기존 공략과 서행 2편·맹공격 2편을 모아 보여 줍니다. 뒤 네 편의 원본은 `tools/pinnacle/<slug>.json`, 업적은 `tools/pinnacle/triumphs.json`, 그림은 `pinnacle/<slug>/images/`입니다. HTML은 생성물입니다. 공유하는 경이 임무의 원본은 `tools/missions/`에만 둡니다. 하위 분류와 근거는 [AGENT_NOTES.md](AGENT_NOTES.md) 58절.
- **경이 임무 공략 ([missions/](missions/)):** 최고급 작전 12종과 ‘두 개의 운명’ 등 목적지·캠페인·경이 퀘스트 임무 11종을 포함한 23편. 원본은 `tools/missions/<slug>.json`, 업적은 `tools/missions/triumphs.json`, 그림은 `missions/<slug>/images/`입니다. HTML은 던전과 같은 생성기를 `--missions`로 실행해 갱신합니다. 구성과 근거는 [AGENT_NOTES.md](AGENT_NOTES.md) 31~33절.
- **숨겨진 경이 ([목록](index.html#secrets)):** 별도 획득·촉매제 공략 20편과 기존 공략 바로가기 42개를 무기별로 나눠 경이 무기 65장과 방어구 2장을 보여 줍니다. `tools/secret_quests.json`에서 획득 경로 출시 순으로 관리합니다. 기존 공략은 해당 구간으로 연결합니다. 새 공략은 `tools/missions/<slug>.json`과 `missions/<slug>/images/`를 쓰며 `--missions`로 함께 만듭니다. 직업별 경이 월도처럼 한 퀘스트에서 여러 무기가 나오면 `loot.exotics`에 무기마다 고유 `id`를 줍니다. 직업과 퀘스트에 따라 달라지는 방어구는 `loot.armor_rewards`를 씁니다. 일반 획득처만 있는 무기는 탭에서 이름으로 검색할 수 있습니다. 분류·검사는 [AGENT_NOTES.md](AGENT_NOTES.md) 37~38절과 40·56절.
- **뉴비 가이드 ([beginner/](beginner/)):** 시작 순서·무료/유료·직업·전투력·장비 단계·활동·무기 정리·첫 던전/레이드·용어를 담은 한 페이지. `index.html`은 손으로 고치는 파일이고 그림은 `beginner/images/`, 이 페이지에만 쓰는 모양은 `assets/beginner.css`, 나머지는 `guide.css`·`guide.js`를 함께 씁니다. 네임드가 없으므로 `.encounter-section`과 `.key-roles`는 쓰지 않습니다(쓰면 "네임드별 요약"과 "조 분배" 라벨이 생김). 자세한 공략·수치는 다시 쓰지 않고 해당 페이지로 잇습니다. 설계·출처는 [AGENT_NOTES.md](AGENT_NOTES.md) 23절.
- **기준 템플릿:** HTML 구조, CSS 클래스(`.topbar-nav`, `.key-card`, `.video-figure`, `.diagram-figure`, `.diagram-grid`, `.chest-card-media`, `.tabs-container`, `.danger-box` 등)는 [vog/](vog/) 및 [vow-of-the-disciple/](vow-of-the-disciple/)을 표준 레퍼런스로 삼아 일관성을 유지합니다.
- **도구 ([tools/](tools/)):**
  - `python tools/build_glossary.py` → 번지 공식 매니페스트(영문·한국어, API 키 불필요)를 받아 `tools/manifest/glossary.json` 생성 (`.gitignore` 대상, 게임 업데이트 후 폴더를 지우고 재실행)
  - `python tools/ko_lookup.py "Queenbreaker"` → 영문↔한국어 정식 명칭 조회 (`-x` 완전 일치, `-d` 설명문 검색, `-n60` 결과 수)
  - `python -I tools/build_weapons.py` → 번지 매니페스트·이지스 시트·DIM 추천 목록·`tools/weapons/*.txt`(한국어 퍽 수치)로 `weapons/data.js`·`weapons/judge-data.js` 생성 (`--refresh`로 새로 받기, 게임 패치나 시트 갱신 뒤 실행). 퍽 설명은 `tools/weapons/perk_details_ko.txt`·`origin_details_ko.txt`·`exotic_details_ko_*.txt`를 고치고 다시 생성
  - `python -I tools/build_armor.py` → 번지 매니페스트·이지스 시트(Set Bonuses)·`tools/armor/`로 `armor/data.js` 생성 (`--refresh`로 새로 받기). 세트 수치·획득처는 `set_details_ko.txt`, 추천 조합은 `recommend_ko.json`을 고치고 다시 생성
  - `python -I tools/build_exotic_armor.py` → `build_weapons.py`가 저장한 매니페스트와 `tools/exotic_armor/*.txt`로 `exotic-armor/data.js` 생성. `--check`로 누락과 생성물 차이를 검사합니다. 매니페스트를 갱신한 뒤 다시 생성하고, 경이 방어구를 바꾸면 임무(`build_dungeons.py --missions`)와 통합 검색·장비 링크(`build_index.py`)도 갱신합니다.
  - `python -I tools/build_builds.py` → `tools/builds/{titan,hunter,warlock}.json`(사람이 정리한 빌드)과 `posts.json`(원문 글 정보)을 번지 매니페스트·`weapons/data.js`와 대조해 `builds/data.js` 생성. 이름이 틀리거나 그 무기에 안 나오는 퍽, 다른 직업의 상, 칸 수를 넘는 조각이 있으면 비슷한 이름을 알려 주고 멈춤. `--check 파일…`은 검사만. `build_weapons.py`를 다시 돌렸으면 이것도 다시 돌리기
  - `python -I tools/build_dungeons.py` → `tools/dungeons/<slug>.json`(사람이 정리한 공략)으로 `dungeons/<slug>/index.html`과 허브 던전 카드 생성. 무기·방어구 세트·업적은 `weapons/data.js`·`armor/data.js`·`tools/dungeons/triumphs.json`(매니페스트)에서 자동으로 채움. 없는 이름, 빠진 그림, 쓰지 않는 그림, 긴 핵심 카드 문장, 남은 영문을 알려 줌. `<slug>` 하나만, `--thumbs` 썸네일 받기, `--embed` 영상 확인, `--triumphs` 업적 다시 읽기. `build_weapons.py`·`build_armor.py`를 다시 돌렸으면 이것도 다시 돌리기
  - `python -I tools/build_dungeons.py --missions` → 경이 임무와 숨겨진 경이 공략 및 허브 카드를 생성합니다. 무기 도감을 다시 만들었다면 함께 갱신합니다. `--check`, `--embed`, `--triumphs`, 개별 슬러그를 던전과 같이 쓸 수 있습니다.
  - `python -I tools/build_dungeons.py --pinnacle` → 서행·맹공격 4편과 최고급 작전 카드 전체를 생성합니다. `--missions`도 공유하는 카드를 갱신합니다. 무기 도감을 다시 만들었다면 두 명령을 각각 실행합니다.
  - `python -I tools/build_dungeons.py --pantheon` → 만신전 연전 3편과 허브 카드를 생성합니다. `--check`로 본문과 허브 카드 차이, `--triumphs`로 매니페스트의 전투 순서, `--embed`로 영상 상태를 확인합니다. `await uiAuditPantheon(1920, 1080)`으로 전투·퍼즐과 위업 조합 96가지를 검사합니다.
  - 공략이나 장비를 수정·생성한 다음 `python -I tools/build_index.py`로 통합 검색과 도감 링크를 갱신합니다. `assets/guide-index.js`와 `assets/gear-links.js`는 생성물입니다. `python tools/check_pages.py`가 색인과 본문 완료 단추의 연결도 검사합니다.
  - `node tools/check_weapons.js`로 한국어·영문·강화 퍽, 복수 후보, 추천 자료와 DIM 태그 파일의 판정·보존을 대조합니다. 실제 계정 파일은 사용하지 않습니다. 화면 검수 도구의 `await uiAuditSearch()`는 통합 검색 링크·숨겨진 경이 전체 무기 분류와 검색·두 퍽 검색을, `await uiAuditClassItems(1920, 1080)`은 직업 아이템 추천과 비교창을 검사합니다.
  - `node tools/check_class_items.js`로 DIM 한국어·영어 방어구, 정신 192조합의 활동별 평가·보관 기준, 보유한 다른 조합과 비교, 중복 보호·검색·저장·재입력을 대조합니다. `await uiAuditClassJudge(1920, 1080)`은 저장한 목록이 없는 창에서 예시로 판정과 활용법을 검사하고, 같은 목록을 저장하지 않는 가상 파일로 넣어 행의 복사 단추와 DIM 검색 창의 경고·보호 안내를 검사합니다.
  - `tools/ui_audit.js` + `tools/ui_audit.html` → 화면 검수 도구. 미리보기 서버에서 `/tools/ui_audit.html`을 열고 콘솔에서 `await uiAudit('/vog/', 960, 1080)` — 지정한 크기로 띄워 가로 넘침·작은 글자·낮은 대비·잘린 글·화면 밖 요소를 셈 (쓰는 법은 [AGENT_NOTES.md](AGENT_NOTES.md) 25-4절). 메인 20개 상태의 정렬·난이도 색·정보창은 `await uiAuditHub(1920, 1080)`, 분류 전환은 `await uiAuditHubMotion(1920, 1080)`, 상단 메뉴는 `await uiAuditMenu(1920, 1080)`으로 검사합니다.
  - `python tools/site_nav.py` → 직접 쓰는 페이지의 위쪽 메뉴를 같은 내용으로 맞춤. `python tools/card_images.py` → 메인 카드 그림 사본을 만들고 쓰지 않는 사본을 지움. 둘 다 `check_pages.py`가 어긋남을 알려 줌
  - `python tools/check_pages.py` → 전 페이지(레이드·던전·만신전·최고급 작전·경이 임무 등) 무결성 검사(`<img>` `width`/`height` 누락·실제 크기 불일치 포함), `--fix-dims`로 `<img>` `width`/`height` 채우기 (이미지를 추가하거나 바꿨으면 반드시 실행 — `guide.js`가 이 속성으로 불러오기 전 자리를 잡으므로 틀리면 그림 크기가 어긋남)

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
- 전멸 조건이 없는 구간은 ‘전멸기 없음’, ‘전멸 조건 없음’, ‘제한 시간 전멸은 없음’, ‘팀 전멸 조건은 없음’으로 시작합니다. `guide.js`가 이 문구를 보고 붉은 바탕 대신 회색으로 그립니다.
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
- 영상은 왼쪽 작은 그림과 오른쪽 설명으로 보이고, 누르면 그 자리에서 넓게 펼쳐집니다(`guide.js`가 `is-playing`을 붙임).
- 썸네일은 `https://i.ytimg.com/vi/<ID>/hqdefault.jpg`를 `images/yt_<ID>.jpg`로 저장합니다.

### 1-3. 모든 가이드에 공통으로 두는 구성 (2026-12-09 통일 검수 기준)

한 가이드에만 있고 다른 가이드에는 없는 요소가 생기지 않게, 새 레이드 페이지나 큰 수정은 아래를 그대로 따릅니다. 검수 기록은 [AGENT_NOTES.md](AGENT_NOTES.md) 11절.

- **섹션 배지 (`.section-num`)**: `01`(사전 준비) · `02`(용어) · `N넴` · `이동` · `소원`(소원의 벽) · `에픽`(에픽 최종 보스) · `보물`(숨겨진 상자) · `도전` · `드랍` · `체크` · `출처`.
- **네임드 섹션**: `.key-card` → 지도(`.diagram-figure`) → 영상 → `.tabs-container`(역할별 탭) → `.danger-box`(`<h3>전멸기 및 자주 하는 실수</h3>`, 서브 카드 안 보조 주의 박스는 `<h4>`). 탭 바로 뒤에 전멸 박스를 두면 1440px 이상에서 좌우 상단 정렬(각자 내용 높이 유지)로 맞춰집니다. `.key-facts` 순서는 전멸 → 딜 → (유물) → 주의 → 용사 → 콜.
- **숨겨진 상자 섹션**: 제목 `숨겨진 상자 (N개) & 확정 심안 (빨간 테두리) …`, 상단 바 라벨 `상자/심안`(다루는 내용이 다르면 `상자/기록`처럼 바꿈). 요약 `.sub-card` 뒤의 관련 영상은 `.video-grid`로 묶습니다.
- **도전 섹션**: 제목 `도전 (챌린지) N종 & 전투 업적`(전투별 업적이 없는 레이드는 `& 업적`), 상단 바 라벨 `도전/업적`. 도전은 표가 아니라 카드(5종은 3+2로 자동 배치), 업적은 바로 아래 `.sub-card` 하나에 `<li><strong>N넴 · 업적 이름:</strong> 조건.</li>` 목록. 이름·조건은 매니페스트 공식 문구로 씁니다.

```html
<div class="challenge-grid">
  <article class="challenge-card">
    <div class="challenge-head"><span class="badge badge-gold">1넴 · 네임드</span><h3>도전 이름</h3></div>
    <p><strong>조건:</strong> 매니페스트 조건 문구</p>
    <p class="challenge-tip"><strong>공략 팁:</strong> 한두 문장</p>
  </article>
</div>
```

- **드랍 표**: 무기 이름은 `../weapons/#w=<번호>`로 잇고, 표 바로 아래 한 줄(`.section-lead`)에 레이드 경이 · 방어구 세트(`../armor/#s<세트 고유 번호>`) · 빌드 목록 링크를 둡니다. 번호가 자료 파일에 있는지는 `check_pages.py`가 검사합니다.
- **히어로 통계**: 심안 칸 라벨은 `확정 심안 (빨간 테두리)`.
- **간격**: 섹션 바로 밑 블록 사이 여백은 `guide.css`의 `.section-block > …` 규칙이 맞춥니다. 새 `style="margin…"`을 넣지 않습니다.
- **주 지도 높이**: 모든 해상도에서 그림 바로 밑(또는 스위처 패널 바로 밑) 이미지는 전투 구간 `64dvb`(1440px+ 및 높이 `<=1220px` FHD 가로 환경에서는 핵심 카드와 첫 화면 공존을 위해 `52dvb`), 참고 구간 `80dvb`까지로 제한되고 원본보다 커지지 않습니다. 작은 보조 그림은 `.diagram-grid > .diagram-sub-item`(높이 520px까지)에 넣습니다. 두 경우 모두 불러오기 전부터 최종 크기만큼 자리를 잡으므로, 새 이미지 규칙을 만들 때도 `inline-size: auto`만 두지 말고 `var(--w, auto)`·`--ar` 방식을 따릅니다 (안 그러면 지연 로딩 이미지가 뒤늦게 커지며 목차·링크 이동 위치가 밀림).

---

## 2. 절대 준수 규칙 (환각·임시방편·생략 금지)

1. **사용자에게 링크를 요구하지 말 것:** 대상 레이드의 Steam 커뮤니티 가이드, 해외/한국 공략 페이지는 스스로 검색·파싱해 확보합니다.
2. **URL 숫자 ID 환각 절대 금지:** 출처(`#sec-sources`)에 들어가는 모든 URL은 실제로 접속해 `<title>`과 본문을 확인한 링크만 기재합니다. 확인되지 않은 Steam `sharedfiles/?id=...`나 기사 ID를 지어내지 않습니다.
3. **임시 `<svg>` 도식 도피 금지:** Steam 가이드나 웹 공략에 실제 맵 구조도·심볼표·자리 배치도가 존재할 때는 절대 인라인 `<svg>`로 대체하지 않습니다. (`<svg>`는 웹상에서 도저히 이미지를 찾을 수 없는 예외적인 소형 보조 도식에만 최후 수단으로 사용)
4. **D2 최신 패치 기준 엄수:** 복각 레이드라도 데스티니 1(D1) 시절 기믹·상자 위치·챌린지를 절대 섞지 말고, 데스티니 가디언즈(D2) 최신 패치(무기 리프레시, 심안 제작, 호손 주간 퀘스트, 2026년 6월 업적의 기념비(Monument of Triumph) 업데이트의 레이드 경이 촉매제·만신전 등) 기준으로만 작성합니다. "촉매제 없음"처럼 없다고 단정하는 내용은 반드시 최신 자료로 재확인합니다.
5. **끝까지 완성 (생략 금지):** 후반부 네임드, 부가 기믹, HTML/CSS/JS 코드를 `...`, `// 나머지 동일` 등으로 축약하지 않습니다.
6. **용어는 한국판 '데스티니 가디언즈' 정식 표기(한글만 표기):** 무기·방어구·경이·촉매제·특성·기원 속성·네임드·활동·챌린지·업적·퀘스트 등 모든 고유 명칭은 `python tools/ko_lookup.py`로 번지 공식 한국어 표기를 확인해 씁니다 (예: The Queenbreaker → `여왕의 배반자`, Deepsight → `심안`, Conditional Finality → `조건부 최종성`, Pantheon → `만신전`). **본문·제목·표에는 영문 원문을 괄호 병기하지 않고 한국어 표기만 남깁니다** (`구원의 경계 (Salvation's Edge)` → `구원의 경계`). 예외는 출처·제작자 표기, 공팟 전술 약호(`L1/R1`), 첨부된 영문 지도 판독 보조, 그리고 매니페스트·한국어 자료에서 못 찾아 사용자에게 확인이 필요한 미확인 용어(`번역(원문 영문)`)뿐입니다. 임의 번역을 정식 명칭처럼 쓰지 않습니다. 공팟 은어(토사물, 야구장, 빨테 등)는 "공팟 콜아웃"으로 구분해 유지합니다.

---

## 3. 이미지 크롤링 · 육안 검증 표준 절차

1. **실제 가이드 페이지 탐색 (우선순위):**
   - **1순위 (한국어 맵/콜아웃/기믹 도식·GIF):**
     - **시루s [Siru_s] 유튜브 + team-hexagon 배포 글 (가장 먼저 확인):** 사용자가 "보기 좋은 자료"로 직접 짚은 출처입니다. 네임드별 가이드 영상 설명란에 챕터와 `team-hexagon.tistory.com/<글번호>` 배포 링크가 있고, 배포 글에 구간별 한국어 지도·문양 모음·진행 움짤·역할별 루트가 있습니다. 확인된 글번호와 받는 요령은 [AGENT_NOTES.md](AGENT_NOTES.md) 4절.
     - **SCA(scaro25) Steam 한국어 가이드:** 사용자가 "안 쓰기 아쉽다"고 직접 짚은 출처입니다. 한국어 지도, 한국어 HUD 스크린샷, 기믹 움짤이 있습니다 (유리 금고 `id=2920746510`, 악몽의 뿌리 `id=2943105037`, 크로타의 최후 `id=3031135948`).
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
   - **한국어 자료 우선, 버리지 않기:** 한국어 지도·도식이 있으면 1번으로 쓰고, 더 나은 영문 자료가 있으면 버리지 말고 `data-img-switcher`(최대 3버전)로 함께 보여 줍니다.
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
- [ ] **파일 & 링크 검증:** `python tools/check_pages.py`가 문제 없이 통과하는가? (참조된 모든 `./images/...` 파일 존재·5KB 초과, `width`/`height` 속성이 실제 크기와 같음, 중복 id 없음, 체크리스트 개수 일치) `#sec-sources`의 모든 URL과 영상 ID가 실제로 유효한가?
- [ ] **테두리·움직임:** 그림이 든 상자의 테두리는 `::after`로 그림 위에 겹쳐 그렸는가? 새로 바뀌는 화면이 툭 끊기지 않는가? (65절)
- [ ] **가이드 간 통일:** 1-3절 공통 구성(섹션 배지·전멸 박스·탭·도전 카드·업적 카드·상자 구간)이 이 가이드에도 같은 모양으로 있는가?
- [ ] **브라우저 확인:** FHD 가로 1920×1080과 세로 1080×1920에서 실제로 열어 핵심 카드·이미지·영상·탭이 깨지지 않고 가로 스크롤이 생기지 않는지 보았는가?

---

## 5. 사용자가 원하는 작업 방식 (요약 — 전문은 AGENT_NOTES.md 1절)

- **자료가 글보다 중요합니다.** 글이 부족해도 지도·움짤·영상을 잘 가져오면 됩니다. 문장을 늘리지 말고 자료를 핵심 카드 바로 아래에 붙입니다.
- **핵심 기믹이 한눈에 들어와야 합니다.** 사용자가 가장 여러 번 말한 요구입니다. 사용자가 정리하는 순서는 목표 → 핵심 기믹 → 조 분배 → 할 일을 시간 흐름대로.
- **억지로 뜯어고치지 않습니다.** 본문 대규모 재작성은 사용자가 요청할 때만 하고, 평소에는 한 번 빠르게 훑어 가볍게 다듬습니다.
- **글자를 다시 작게 하지 않습니다.** 사용자가 작다고 해서 전체를 +1px 키운 상태입니다.
- **링크·자료는 스스로 찾습니다.** 한국어 자료가 1번이고, 영문 자료는 버리지 말고 스위처 2번 탭에 둡니다.
- **작업 뒤 내용·이미지를 한 번 더 재검토합니다.** 확인 못 한 것은 단정하지 말고 본문에 그렇게 적습니다.
- **미리보기를 보여 주겠다고 했으면 주소가 실제로 열리는지 확인합니다.**
- **작업이 끝나면 자체 검증(`check_pages.py` + 브라우저 확인)을 마친 뒤 별도 지시 없이도 커밋·푸시합니다.**
