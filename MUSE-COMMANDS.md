# Muse로 밖에서 당일권 고치는 법

회사 PC에 Cursor가 없어도, **GitHub + Slack에 연결된 Muse**로 수정·배포를 시킬 수 있다.  
채널은 두 가지: **Slack에 @멘션** 하거나 **Muse/GitHub 채팅에 복붙**.

### Cursor(꼼꼼이)가 Muse 지시를 보는 법

Muse/Slack 채팅은 이 Cursor 창에 **자동으로 안 붙는다.**  
대신 레포 루트 **`MUSE-REQUEST.md`가 바뀌면** 이 세션의 감시 루프가 깨워서 **바로 실행**한다.

| 파일 | 역할 |
|------|------|
| `MUSE-REQUEST.md` (레포 루트) | Muse → Cursor로 넘기는 **최신 요청 한 장** (이게 트리거) |
| `MUSE-COMMANDS.md` | 사람이 Muse에게 줄 복붙 명령 |
| `ops/watch-muse-request.ps1` | 90초마다 sha 감시 → 변경 시 에이전트 깨움 |

Muse / Slack에 항상 이렇게:

```text
@Muse 코드 고치지 말고 later-proposal-proto 루트 MUSE-REQUEST.md 만 덮어써서 push해.
첫 줄 # 요청, 본문 3줄 이내. 맨 아래에 시각 UTC 한 줄 넣어(감지가 잘 되게).
```

이 Cursor 채팅이 켜져 있고 `watch-muse-request` 루프가 돌 때만 자동 실행된다.  
채팅을 끄면 감시가 멈춘다 → 그때는 다시 열어 달라고 하거나 Automations로 옮긴다.

---

## 0. 연결 대상 (먼저 확인)

| 구분 | 값 |
|------|-----|
| 공개 프로토 저장소 | `https://github.com/publicw-dev/later-proposal-proto` |
| 라이브 (Pages) | `https://publicw-dev.github.io/later-proposal-proto/` |
| 기획 정본 (모노레포에 있음) | `ai-agent-team-biz` → `plan/meetings/20261215-DANGILGWON-MASTER.md` |
| 피드백 메일 | `publicw@gmail.com` · 제목 `[당일권]` |
| Slack | Muse 앱이 워크스페이스에 연결됨 → **채널에서 `@Muse` (또는 설치된 봇 이름)** |

Muse에 **어느 레포를 붙였는지**에 따라 명령이 달라진다.

- **A. Pages 레포만 연결** (`later-proposal-proto`) → 화면 코드는 여기 루트 (`index.html`, `app.js`, `styles.css`, `data/`)
- **B. 모노레포 연결** (`ai-agent-team-biz`) → 소스는 `prototypes/later-proposal/`, 배포는 `.tmp-proto-deploy`에 복사 후 `later-proposal-proto`로 push

회사에서는 보통 **A + Slack**이면 충분하다.

### 지시 채널 우선순위 (회사)

1. **Slack** — 가장 빠름. 스레드에 요청 → Muse가 GitHub에 커밋/푸시 → 같은 스레드에 URL 보고  
2. GitHub / Muse 채팅 — 긴 머리말·대량 수정  
3. 메일 `publicw@gmail.com` — Cursor/Slack 둘 다 막힐 때

---

## 1. 매번 붙이는 머리말 (필수)

```text
너는 당일권 제품 에이전트다.
정본: 좋아하는 것 여러 개 고르기 → 맞춰서 오늘 할 일 하나(짜잔) → 앱 안에서 실행.
마지막 채팅 한 줄만 따라 패치하지 말고, 지금까지 요구를 합성해서 고쳐라.

금지: 수명/죽는 날 라벨, 후반조종석, 살맛 브랜드 일방 확정, 노인 UI, AI 조어,
체크리스트 중심, 카톡/전화 대행 클리셰, 「했어요」만 하고 취향 미저장,
작품 출처 없는 “봉준호 보라”.

게이트:
1) 입출력 — 했어요 뒤에 localStorage 취향/완료가 실제로 남는지
2) 실행가능성 — needAccess면 “이미 볼 수 있을 때만”
3) 한국어 — 소리 내어 읽히는 말만
4) UX — 크림+테라코타 클리셰 말고, 첫 화면은 수집이 먼저, 브랜드가 보이게

저장소: publicw-dev/later-proposal-proto (GitHub Pages, main)
캐시 무력화: ASSET_V와 index의 ?v=rN 을 올릴 것
끝나면: 라이브 URL(?v=rN) + 바꾼 파일 목록 + 브라우저에서 확인한 증적을 한국어로 보고
메일 가능하면 publicw@gmail.com 에 [당일권] 제목으로 요약 발송
```

---

## 2. 상황별 복붙 명령

### 2-1. UX만 더 다듬기

```text
(위 머리말 포함)

라이브 https://publicw-dev.github.io/later-proposal-proto/?v=r25 를 연 뒤,
온보딩·짜잔·홈이 “매일 열고 싶은” 수준인지 보고 부족한 UX만 고쳐라.
크림/테라코타/퍼플 그라데이션 클리셰 금지.
온보딩은 선택 진행감·하단 CTA, 짜잔은 결과 공개감이 있어야 한다.
고치면 rN 올려 Pages에 배포하고 URL+스크린샷/설명 증적 남겨라.
```

### 2-2. 취향 골랐는데 추천이 빈약할 때

```text
(위 머리말 포함)

picks.json에 있는 이름을 골라도 gems.json 매칭이 약하면 FAIL이다.
고른 취향 커버리지를 늘리거나, 매칭 점수를 고쳐
“짜잔”에 진짜 맞는 오늘 할 일이 나오게 하라.
needAccess 문구 유지. 배포 후 ?v=rN URL과 예시(고른 3개 → 나온 히어로)를 보고.
```

### 2-3. 카피/말투만

```text
(위 머리말 포함)

data/catalog.json 중심으로 한국어만 고쳐라.
표/한 장/트랙/Day Pass/엄선(UI)/맞춤 제안 같은 죽은 말 금지.
소리 내어 읽었을 때 자연스러운지 문장마다 검사하고 배포하라.
```

### 2-4. 버그/깨진 플로우

```text
(위 머리말 포함)

재현: [여기 적기 — 예: 시크릿창에서 열면 온보딩 없이 봉준호가 바로 뜸]
기대: 첫 방문은 취향 3개 이상 → 짜잔 → 홈
고치고 rN 배포. 고치기 전/후 URL과 재현 결과만 짧게 보고.
```

### 2-5. Slack으로 지시할 때 (권장 · 회사)

**방법**

1. Muse가 들어 있는 채널(또는 DM)을 연다.  
2. `@Muse`(실제 앱 표시 이름)를 멘션한다.  
3. **한 메시지 = 요청 하나.** 이어서는 같은 **스레드**에만 달는다.  
4. 끝나면 스레드에 `?v=rN` URL + 뭐가 바뀌었는지 보고하라고 못 박는다.

**첫 메시지 (복붙 · 멘션만 고치기)**

```text
@Muse
[당일권] 작업 요청

레포: publicw-dev/later-proposal-proto (Pages main)
라이브: https://publicw-dev.github.io/later-proposal-proto/
정본: 취향 여러 개 고르기 → 짜잔(맞춤 하나) → 앱 안 실행. 마지막 말만 패치 금지.

요청: [여기 한 가지만 — 예: 짜잔에서 봉준호 골랐는데 intake가 나오면 매칭 고쳐라]

규칙: cream/테라코타 UI 금지 · needAccess 유지 · 했어요→취향 저장 · ASSET_V rN 올리고 push
보고: 이 스레드에 라이브 URL(?v=rN) + 변경 파일 + 확인 방법. 가능하면 publicw@gmail.com 에도 [당일권] 요약.
```

**이어서 (같은 스레드)**

```text
@Muse 위 요청만. 새 기능 제안하지 말고 고쳐서 URL 남겨.
```

**상태 확인**

```text
@Muse 지금 라이브 ?v= 몇이고, 온보딩→짜잔 플로우 살아 있는지 확인해. 코드 수정 없이 보고만.
```

**긴급 한 줄**

```text
@Muse [당일권] later-proposal-proto: [요청]. 취향→짜잔→오늘하나 지켜. rN 배포 후 이 스레드+메일 보고.
```

봇 이름이 `Muse`가 아니면 `@` 뒤만 워크스페이스에 맞게 바꾼다.

### 2-6. 메일로만 지시할 때

제목:

```text
[당일권] UX 수정 요청 — Muse
```

본문:

```text
레포: publicw-dev/later-proposal-proto
정본 루프: 취향 고르기 → 짜잔 → 오늘 할 일
요청: [한 가지만]
합격: 라이브 ?v=rN + 증적 + 이 메일 답장
```

---

## 3. 「쓰기 권한이 막혀 있다」일 때 (사람만 할 수 있음)

Muse가 말한 그대로인 경우가 많다. **코드 문제가 아니라 GitHub App 설치 범위**다.  
앱 이름: **Meta Muse AI** (`https://github.com/apps/meta-muse-ai`)

### 3-1. 레포를 Muse 설치에 넣기 (가장 흔함)

1. 브라우저에서 연다: https://github.com/settings/installations  
   (조직 계정이면 `publicw-dev` 조직 → Settings → GitHub Apps)
2. **Meta Muse AI** → **Configure**
3. **Repository access**
   - `All repositories` 이거나
   - `Only select repositories`면 **`later-proposal-proto`를 반드시 추가**
4. **Permissions**에서 최소:
   - Contents: **Read and write**
   - Pull requests: **Read and write** (PR로 올리는 경우)
   - Metadata: Read
5. **Save**

저장 직후 Slack에서:

```text
@Muse later-proposal-proto 쓰기 테스트: MUSE-WRITE-TEST.md 하나 추가하는 PR 만들어. main 직접 push는 실패해도 PR이면 OK. 링크만 이 스레드에.
```

### 3-2. 그래도 막히면

| 증상 | 할 일 |
|------|--------|
| 레포 검색 0건 / 404 | 위 3-1에서 레포 미선택. 다시 Configure |
| Contents가 Read only | Configure → Permissions → Contents를 Read and write로 올리고 승인 |
| `main`에 직접 push 거부 | Muse에게 **브랜치+PR**만 시키면 됨. Pages는 PR 머지 후 갱신 |
| branch protection | `later-proposal-proto` Settings → Branches. 규칙이 있으면 Muse는 PR, 사람이 머지 |
| Slack만 연결·GitHub 미연결 | Muse 설정에서 GitHub 커넥터 다시 Connect |

### 3-3. Muse가 쓸 수 있는 현실적인 배포 루프

1. Slack `@Muse` → 브랜치에 커밋 + **PR 생성**  
2. 사람(또는 폰 GitHub)이 **Merge**  
3. Pages 반영 확인: `https://publicw-dev.github.io/later-proposal-proto/?v=rN`

`git push` / `gh` CLI는 Muse 쪽에서 안 되거나 금지인 경우가 많다. **공식 GitHub 커넥터(파일 커밋·PR)** 기준으로 지시할 것.

Slack에 이렇게 말해 두면 됨:

```text
@Muse 앞으로는 main에 직접 push하지 말고 feat/dangil-* 브랜치 + PR로만 올려. 머지는 내가 한다. PR URL을 이 스레드에 남겨.
```

---

## 4. Muse에게 시키지 말 것

- `main` force-push
- 비밀키·토큰을 채팅/커밋에 넣기
- 기획 정본 무시하고 새 제품으로 갈아엎기 (물어보기 전)
- “검수 PASS”만 쓰고 I/O·실행가능성 미확인

---

## 5. 직접 확인할 URL

| 용도 | URL |
|------|-----|
| 최신 (캐시 무시) | `https://publicw-dev.github.io/later-proposal-proto/?v=r25` |
| 미리보기(저장 안 됨) | `https://publicw-dev.github.io/later-proposal-proto/?v=r25&look=1&from=child` |
| 온보딩 강제 | 시크릿 창으로 열기 (localStorage 비움) |
| Muse GitHub App 설정 | https://github.com/settings/installations |
| Meta Muse AI 앱 | https://github.com/apps/meta-muse-ai |

---

## 6. 한 줄 초미니 명령 (급할 때)

채팅/메일:

```text
당일권 later-proposal-proto: 정본(취향→짜잔→오늘 하나) 지켜서 [요청]. cream UI 금지. rN 배포 후 URL+증적. publicw@gmail.com 보고.
```

Slack:

```text
@Muse [당일권] later-proposal-proto: [요청]. 취향→짜잔→오늘하나. rN 배포 후 이 스레드에 URL.
```
