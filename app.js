const STORAGE = {
  stage: "lp_stage",
  progress: "lp_progress",
  notes: "lp_notes",
  events: "lp_events",
  seen: "lp_seen",
};

const FORBIDDEN = [
  "살날",
  "사망일",
  "D-day",
  "D‑day",
  "남은 수명",
  "예상 사망",
  "진단",
  "처방",
  "매수",
  "수익률",
];

let proposals = null;
let allowlist = null;
let pendingLink = null;

const $ = (sel, el = document) => el.querySelector(sel);
const main = () => $("#main");

function loadJSON(path) {
  return fetch(path).then((r) => {
    if (!r.ok) throw new Error(path);
    return r.json();
  });
}

function readJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function track(id, extra = {}) {
  const events = readJSON(STORAGE.events, []);
  events.push({ t: new Date().toISOString(), id, ...extra });
  writeJSON(STORAGE.events, events.slice(-200));
}

function getStage() {
  return localStorage.getItem(STORAGE.stage) || "mid";
}

function setStage(stage) {
  localStorage.setItem(STORAGE.stage, stage);
  track("stage_set", { stage });
  route();
}

function progressMap() {
  return readJSON(STORAGE.progress, {});
}

function setStepDone(cardId, stepId, done) {
  const p = progressMap();
  const key = `${cardId}:${stepId}`;
  if (done) p[key] = true;
  else delete p[key];
  writeJSON(STORAGE.progress, p);
  if (done) track("ladder_step_done", { card: cardId, step: stepId });
  route();
}

function notesMap() {
  return readJSON(STORAGE.notes, {});
}

function setNote(cardId, stepId, text) {
  const n = notesMap();
  n[`${cardId}:${stepId}`] = text;
  writeJSON(STORAGE.notes, n);
}

function cardProgress(card) {
  const steps = card.steps || [];
  const p = progressMap();
  const done = steps.filter((s) => p[`${card.id}:${s.id}`]).length;
  return { done, total: steps.length };
}

function assertNoForbidden(rootText) {
  for (const w of FORBIDDEN) {
    if (rootText.includes(w)) console.warn("[lint]", w);
  }
}

function parseRoute() {
  const raw = (location.hash || "#/").replace(/^#/, "") || "/";
  const parts = raw.split("/").filter(Boolean);
  if (parts[0] === "card" && parts[1]) return { name: "card", id: parts[1] };
  if (parts[0] === "ladder" && parts[1]) return { name: "ladder", id: parts[1] };
  if (parts[0] === "share") return { name: "share" };
  if (parts[0] === "disclaimer") return { name: "disclaimer" };
  return { name: "home" };
}

function go(hash) {
  location.hash = hash;
}

function openExternal(urlKey, disclaimerKey) {
  const entry = allowlist.urls[urlKey];
  const text = allowlist.disclaimers[disclaimerKey] || allowlist.disclaimers["예약"];
  if (!entry) return;
  pendingLink = entry.href;
  $("#dlgTitle").textContent = "외부 사이트로 이동합니다";
  $("#dlgText").textContent = `${text}\n\n이동: ${entry.label} (${entry.host})`;
  $("#dlg").showModal();
}

function bindDialog() {
  const dlg = $("#dlg");
  dlg.addEventListener("close", () => {
    if (dlg.returnValue === "ok" && pendingLink) {
      track("deeplink_click", { href: pendingLink });
      window.open(pendingLink, "_blank", "noopener,noreferrer");
    }
    pendingLink = null;
  });
}

function renderHome() {
  const stageId = getStage();
  const stage = proposals.stages[stageId];
  const cards = stage.cardIds.map((id) => proposals.cards[id]);
  const travel = proposals.cards.F;
  const tp = cardProgress(travel);
  const pct = tp.total ? Math.round((tp.done / tp.total) * 100) : 0;

  main().innerHTML = `
    <div class="stage-toggle" role="tablist" aria-label="생애단계">
      ${Object.entries(proposals.stages)
        .map(
          ([id, s]) =>
            `<button type="button" data-stage="${id}" class="${id === stageId ? "is-on" : ""}">${s.label}</button>`
        )
        .join("")}
    </div>
    <p class="headline">${stage.headline}</p>
    <div class="cards">
      ${cards
        .map((c) => {
          const pr = cardProgress(c);
          return `
          <button type="button" class="card" data-open="${c.ladder ? `ladder/${c.id}` : `card/${c.id}`}">
            <p class="kicker">제안 ${c.id}</p>
            <h2>${c.title}</h2>
            <p>${c.oneLiner}</p>
            <div class="cta-row"><span>${c.cta}</span><span>${pr.done}/${pr.total}</span></div>
          </button>`;
        })
        .join("")}
    </div>
    <section class="preview">
      <h3>여행 사다리 미리보기</h3>
      <div class="bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
      <p style="margin:0;color:var(--muted);font-size:0.9rem">${tp.done}/${tp.total} 칸 · 예약·결제는 외부</p>
      <button type="button" class="btn primary block" data-open="ladder/F">이어서 실행</button>
    </section>
    <div class="nav-row">
      <button type="button" class="btn ghost" data-open="share">공유 한 장</button>
      <button type="button" class="btn ghost" data-open="disclaimer">고지 전문</button>
    </div>
  `;

  main().querySelectorAll("[data-stage]").forEach((btn) =>
    btn.addEventListener("click", () => setStage(btn.dataset.stage))
  );
  bindOpens();
}

function renderSteps(card, titleOverride) {
  const p = progressMap();
  const notes = notesMap();
  const stepsHtml = (card.steps || [])
    .map((step, i) => {
      const key = `${card.id}:${step.id}`;
      const done = !!p[key];
      const note = notes[key] || "";
      if (step.kind === "link") {
        return `
          <div class="step ${done ? "is-done" : ""}">
            <div class="meta">
              <strong>${i + 1}. ${step.label}</strong>
              <small>외부 링크 · 고지 후 이동</small>
              <button type="button" class="btn primary block" data-link="${step.urlKey}" data-disc="${step.disclaimer}" data-mark="${card.id}:${step.id}">외부에서 열기</button>
              <label style="margin-top:8px;display:flex;gap:8px;align-items:center">
                <input type="checkbox" data-check="${card.id}:${step.id}" ${done ? "checked" : ""} />
                <span>살펴봄 / 진행함으로 표시</span>
              </label>
            </div>
          </div>`;
      }
      if (step.kind === "note") {
        return `
          <div class="step ${done || note ? "is-done" : ""}">
            <strong>${i + 1}. ${step.label}</strong>
            ${step.hint ? `<small style="color:var(--muted);display:block;margin-top:4px">${step.hint}</small>` : ""}
            <textarea data-note="${card.id}:${step.id}" placeholder="한 줄">${note}</textarea>
            <button type="button" class="btn ghost block" data-save-note="${card.id}:${step.id}">저장하고 칸 완료</button>
          </div>`;
      }
      return `
        <div class="step ${done ? "is-done" : ""}">
          <label>
            <input type="checkbox" data-check="${card.id}:${step.id}" ${done ? "checked" : ""} />
            <span class="meta"><strong>${i + 1}. ${step.label}</strong></span>
          </label>
        </div>`;
    })
    .join("");

  main().innerHTML = `
    <section class="panel">
      <button type="button" class="btn ghost" data-open="/">← 홈</button>
      <h2 style="margin-top:12px">${titleOverride || card.title}</h2>
      <p class="lead">${card.oneLiner}</p>
      <div class="steps">${stepsHtml}</div>
    </section>
  `;
  bindOpens();
  main().querySelectorAll("[data-check]").forEach((el) => {
    el.addEventListener("change", () => {
      const [cardId, stepId] = el.dataset.check.split(":");
      setStepDone(cardId, stepId, el.checked);
    });
  });
  main().querySelectorAll("[data-save-note]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [cardId, stepId] = btn.dataset.saveNote.split(":");
      const ta = main().querySelector(`[data-note="${cardId}:${stepId}"]`);
      setNote(cardId, stepId, ta.value.trim());
      setStepDone(cardId, stepId, true);
    });
  });
  main().querySelectorAll("[data-link]").forEach((btn) => {
    btn.addEventListener("click", () => openExternal(btn.dataset.link, btn.dataset.disc));
  });
}

function renderShare() {
  const stage = proposals.stages[getStage()];
  const cards = stage.cardIds.map((id) => proposals.cards[id]);
  const url = location.href.split("#")[0];
  track("share_open");
  main().innerHTML = `
    <section class="panel">
      <button type="button" class="btn ghost" data-open="/">← 홈</button>
      <div class="share-sheet" style="margin-top:14px">
        <p class="brand-mini">후반전</p>
        <p style="margin:0 0 12px;color:var(--muted)">${stage.label} · ${proposals.season}</p>
        <ol style="margin:0;padding-left:1.2rem;line-height:1.7">
          ${cards.map((c) => `<li><strong>${c.title}</strong> — ${c.oneLiner}</li>`).join("")}
        </ol>
        <p style="margin:16px 0 0;font-size:0.85rem;color:var(--muted)">감시·대리 예약 아님 · 링크: ${url}</p>
      </div>
      <button type="button" class="btn primary block" id="copyShare">링크 복사</button>
    </section>
  `;
  bindOpens();
  $("#copyShare")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(url + "#/");
      $("#copyShare").textContent = "복사됨";
    } catch {
      $("#copyShare").textContent = "주소창 링크를 복사하세요";
    }
  });
}

function renderDisclaimer() {
  main().innerHTML = `
    <section class="panel">
      <button type="button" class="btn ghost" data-open="/">← 홈</button>
      <h2 style="margin-top:12px">고지</h2>
      <p class="lead">이 화면은 프로토타입 고지이며 약관·법률 자문이 아닙니다.</p>
      <ul style="line-height:1.65;color:var(--muted);padding-left:1.1rem">
        <li>의료·영양·운동 처방, 투자 권유, 법률 확정이 아닙니다.</li>
        <li>사망일·잔여 수명·살날 카운트다운을 표시하지 않습니다.</li>
        <li>예약·결제·자격 발급의 계약 당사자가 아닙니다. 실행의 끝은 외부 링크입니다.</li>
        <li>제휴 대가 없는 공개 정보 URL을 프로토에 사용합니다.</li>
        <li>저장은 이 브라우저(localStorage)에만 남습니다.</li>
      </ul>
      <div class="events" id="evt"></div>
    </section>
  `;
  bindOpens();
  const ev = readJSON(STORAGE.events, []).slice(-15).reverse();
  $("#evt").textContent = ev.length
    ? "최근 사건: " + ev.map((e) => `${e.id}@${e.t.slice(11, 19)}`).join(" · ")
    : "아직 기록된 유입 사건 없음";
}

function bindOpens() {
  main().querySelectorAll("[data-open]").forEach((el) => {
    el.addEventListener("click", () => {
      const t = el.dataset.open;
      go(t.startsWith("/") ? `#${t}` : `#/${t}`);
    });
  });
}

function route() {
  if (!proposals || !allowlist) return;
  const r = parseRoute();
  assertNoForbidden(JSON.stringify(proposals) + main().innerText);
  if (r.name === "home") return renderHome();
  if (r.name === "share") return renderShare();
  if (r.name === "disclaimer") return renderDisclaimer();
  if (r.name === "card") {
    const card = proposals.cards[r.id];
    if (!card) return go("#/");
    return renderSteps(card);
  }
  if (r.name === "ladder") {
    const card = proposals.cards[r.id];
    if (!card) return go("#/");
    return renderSteps(card, `${card.title} · 실행 사다리`);
  }
  renderHome();
}

async function boot() {
  bindDialog();
  $("#btnDisclaimer").addEventListener("click", () => go("#/disclaimer"));
  proposals = await loadJSON("data/proposals.json");
  allowlist = await loadJSON("data/allowlist.json");
  const seen = localStorage.getItem(STORAGE.seen);
  if (!seen) {
    localStorage.setItem(STORAGE.seen, "1");
    track("open");
  } else {
    track("reopen");
  }
  window.addEventListener("hashchange", route);
  route();
}

boot().catch((err) => {
  main().innerHTML = `<p>프로토 데이터를 불러오지 못했습니다. 로컬 서버 또는 Pages에서 열어 주세요.<br/><small>${err}</small></p>`;
});
