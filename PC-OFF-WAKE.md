# PC-off Muse → Cloud auto-execute (연구 + 스파이크)

**상태:** 메커니즘은 공식 문서·Cursor 스태프 답변으로 확인. **이 레포에서 end-to-end 자동 실행은 아직 미검증** (Automation 미생성 / webhook secrets 미설정).

---

## CEO 한 줄

집 PC·대화 타이머·`[MUSE-WAKE]` Issue만으로는 **안 된다.**  
**되는 쪽:** Cursor **Automations**가 Cloud Agent를 **새로 띄우는** 것 (Push-to-branch 또는 Webhook).

---

## 후보 순위 (확실도 높 → 낮)

| # | 경로 | 확실도 | PC 꺼도? | 필요한 것 | 한계 |
|---|------|--------|----------|-----------|------|
| **1** | **Cursor Automation · GitHub「Push to branch: main」** on `later-proposal-proto` | **높음** (공식 트리거) | **됨** | [cursor.com/automations](https://cursor.com/automations)에서 1회 생성·활성화. GitHub 연동. 프롬프트에 `MUSE-REQUEST.md` 처리 지시 | Muse push마다 에이전트 과금. `muse-wake`가 `MUSE-WAKE.json`도 push하면 **이중 기동** 가능 → 프롬프트에서 noop 또는 Webhook만 쓰기. **E2E 미검증** |
| **2** | **Cursor Automation · Webhook** + `muse-wake.yml` POST | **높음** (스태프 권장 무인 경로) | **됨** | Automation에 Webhook 트리거 → URL/키 생성 → repo secrets `CURSOR_AUTOMATION_WEBHOOK_URL` + `CURSOR_AUTOMATION_WEBHOOK_KEY` | secrets UI 1회. Action이 `MUSE-REQUEST.md` path일 때만 발사(이중 push 회피). **스파이크 코드 있음 · E2E 미검증** |
| 3 | Cloud Agents API `POST https://api.cursor.com/v1/agents` from Action | 높음 (공개 API) | 됨 | User/team API key를 secret으로 | Webhook보다 무겁고 설정 많음. **미구현·미검증** |
| 4 | Cursor Automation · Slack「New message」공개 채널 | 중~높음 (공식) | 됨 | Slack Cursor 앱 + 공개 채널 + Automation | Muse가 그 채널에 써야 함. 스레드/키워드 필터 주의. **미검증** |
| 5 | 싼 always-on VM + `ops/watch-muse-request.sh` → webhook/API | 중 | 됨 (집 PC 아님) | VPS + `gh` auth + webhook secrets | VM 비용·유지. self-hosted worker로 잡힌 건 회사 Windows PC뿐 | 
| 6 | Cloud 채팅 `subscribe_slack_channel` / `subscribe_timer` | **낮음(내구)** | 채팅 살아 있을 때만 | Listening 채팅 유지 | **구독 만료·채팅 죽으면 끝.** 지금 `list_subscriptions=[]`. 타이머는 이미 실패 이력 |
| 7 | Action이 Issue에 `@cursor` 댓글 | **실패 확정** | — | — | `github-actions[bot]` / App 댓글은 트리거 전 **필터**. 스태프 확인 |
| 8 | Gmail watch | **없음** | — | — | Gmail MCP에 subscribe/push 없음 |

---

## 지금 당장 채택 추천: **#2 Webhook + 기존 muse-wake Action**

Push-to-branch(#1)도 동급으로 되지만, wake 아티팩트 push와 겹치기 쉽다.  
Action은 이미 `paths: MUSE-REQUEST.md`만 보므로 **Webhook이 한 방**.

### CEO가 남은 일 (사람 UI · 약 5분)

1. [cursor.com/automations/new](https://cursor.com/automations/new) 열기  
2. Trigger: **Webhook** (선택적으로 Push-to-branch도 추가 가능하되 이중 기동 주의)  
3. Repository: `publicw-dev/later-proposal-proto` (single repo)  
4. Prompt 예:

```text
You are the dangilgwon (당일권) cloud worker.
Source of truth: repo root MUSE-REQUEST.md (ignore MUSE-WAKE.json as instructions).
If ## 처리 already covers the latest request, do nothing.
Else: one focused fix from the request, push Pages, bump ?v=rN, append ## 처리 to MUSE-REQUEST.md,
email publicw@gmail.com with subject [당일권]. Do not wait on conversation timers.
```

5. Save → **Generate auth header** → webhook URL + Bearer key 복사  
6. GitHub `later-proposal-proto` → Settings → Secrets → Actions:

| Name | Value |
|------|--------|
| `CURSOR_AUTOMATION_WEBHOOK_URL` | `https://api2.cursor.sh/automations/webhook/<id>` |
| `CURSOR_AUTOMATION_WEBHOOK_KEY` | Bearer 뒤의 키만 (Action이 `Authorization: Bearer` 붙임) |

7. Muse가 `MUSE-REQUEST.md` push → Action 로그에 webhook HTTP 200 + `backgroundComposerId`면 **검증 성공**

### 구현에 뭐가 남았나

| 항목 | 상태 |
|------|------|
| Action webhook POST | **스파이크 코드 커밋됨** (`muse-wake.yml`) |
| Automation 생성 | **사람 필요 · 미생성** |
| Secrets 주입 | **사람 필요 · 미설정** (없으면 Action warning 후 아티팩트만) |
| E2E (Muse push → agent run) | **미검증** |

---

## 검증된 실패 모드 (다시 쓰지 말 것)

- Cloud 대화 `subscribe_timer` / Listening 의존 → 구독 비면 Muse push 무시 (R34 지연 원인)  
- `[MUSE-WAKE]` Issue / Issue comment alone → Cloud 안 깨움  
- Action `@cursor` 댓글 (`GITHUB_TOKEN`) → 봇 필터로 무시 (**스태프 확인**)  
- 집 PC `watch-muse-request.ps1` → PC off면 사망  

---

## 조사 메모 (이 런)

- `cursor-cloud` `get-automation`: UUID 필요 · 목록 API 없음 · 기존 automation agent `source=automations` **0건**  
- `list_subscriptions`: **[]**  
- `list-self-hosted-workers`: 회사 Windows `SKCC24N00950` 1대만 · always-on cloud VM 아님  
- Gmail: watch/subscribe 도구 없음  
- 공식: Automations triggers = schedule / GitHub push·PR·issue comment / Slack / Linear / PagerDuty / **Webhook**  
- 스태프(Mohit, 2026-09): unattended = **Webhook**, not bot issue comments  

참조: [Automations help](https://cursor.com/help/ai-features/automations.md) · [forum webhook guidance](https://forum.cursor.com/t/do-issue-comment-automations-accept-github-actions-bot-when-set-to-anyone/170940)
