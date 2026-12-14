# Muse로 밖에서 당일권 고치는 법

회사 PC에 Cursor가 없어도, **GitHub에 연결된 Muse**로 수정·배포를 시킬 수 있다.  
아래를 **그대로 복사해서 Muse에 붙여 넣으면** 된다.

---

## 0. 연결 대상 (먼저 확인)

| 구분 | 값 |
|------|-----|
| 공개 프로토 저장소 | `https://github.com/publicw-dev/later-proposal-proto` |
| 라이브 (Pages) | `https://publicw-dev.github.io/later-proposal-proto/` |
| 기획 정본 (모노레포에 있음) | `ai-agent-team-biz` → `plan/meetings/20261215-DANGILGWON-MASTER.md` |
| 피드백 메일 | `publicw@gmail.com` · 제목 `[당일권]` |

Muse에 **어느 레포를 붙였는지**에 따라 명령이 달라진다.

- **A. Pages 레포만 연결** (`later-proposal-proto`) → 화면 코드는 여기 루트 (`index.html`, `app.js`, `styles.css`, `data/`)
- **B. 모노레포 연결** (`ai-agent-team-biz`) → 소스는 `prototypes/later-proposal/`, 배포는 `.tmp-proto-deploy`에 복사 후 `later-proposal-proto`로 push

회사에서는 보통 **A**만 연결해도 된다.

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

### 2-5. 메일로만 지시할 때 (Muse가 메일/이슈를 읽을 수 있으면)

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

## 3. Muse에게 시키지 말 것

- `main` force-push
- 비밀키·토큰을 채팅/커밋에 넣기
- 기획 정본 무시하고 새 제품으로 갈아엎기 (물어보기 전)
- “검수 PASS”만 쓰고 I/O·실행가능성 미확인

---

## 4. 직접 확인할 URL

| 용도 | URL |
|------|-----|
| 최신 (캐시 무시) | `https://publicw-dev.github.io/later-proposal-proto/?v=r25` |
| 미리보기(저장 안 됨) | `https://publicw-dev.github.io/later-proposal-proto/?v=r25&look=1&from=child` |
| 온보딩 강제 | 시크릿 창으로 열기 (localStorage 비움) |

---

## 5. 한 줄 초미니 명령 (급할 때)

```text
당일권 later-proposal-proto: 정본(취향→짜잔→오늘 하나) 지켜서 [요청]. cream UI 금지. rN 배포 후 URL+증적. publicw@gmail.com 보고.
```
