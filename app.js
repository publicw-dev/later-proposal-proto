const K = {
  done: "lp2_done",
  notes: "lp2_notes",
  dates: "lp2_dates",
  checks: "lp2_checks",
  events: "lp2_events",
  seen: "lp2_seen",
};

let ladder = null;
let allowlist = null;
let pendingHref = null;

const $ = (s, el = document) => el.querySelector(s);
const main = () => $("#main");

const load = (p) => fetch(p).then((r) => {
  if (!r.ok) throw new Error(p);
  return r.json();
});

const read = (k, fb) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "null") ?? fb;
  } catch {
    return fb;
  }
};
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

function track(id, extra = {}) {
  const ev = read(K.events, []);
  ev.push({ t: new Date().toISOString(), id, ...extra });
  write(K.events, ev.slice(-200));
}

function doneMap() {
  return read(K.done, {});
}
function notesMap() {
  return read(K.notes, {});
}
function datesMap() {
  return read(K.dates, {});
}
function checksMap() {
  return read(K.checks, {});
}

function isStepDone(step) {
  const done = doneMap();
  if (step.kind === "checks") {
    const ch = checksMap();
    return (step.checks || []).every((c) => ch[c.id]);
  }
  return !!done[step.id];
}

function unlockBooking(step) {
  if (step.kind !== "booking") return true;
  const need = step.unlockAfter || [];
  const byId = Object.fromEntries(ladder.steps.map((s) => [s.id, s]));
  return need.every((id) => isStepDone(byId[id]));
}

function progress() {
  const steps = ladder.steps;
  const n = steps.filter(isStepDone).length;
  return { n, total: steps.length, pct: Math.round((n / steps.length) * 100) };
}

function parseRoute() {
  const raw = (location.hash || "#/").replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const params = new URLSearchParams(qs || "");
  if (parts[0] === "send") return { name: "send", params };
  if (parts[0] === "disclaimer") return { name: "disclaimer", params };
  return { name: "home", params };
}

function go(h) {
  location.hash = h;
}

function openExt(urlKey, discKey) {
  const u = allowlist.urls[urlKey];
  const text = allowlist.disclaimers[discKey] || allowlist.disclaimers["예약"];
  if (!u) return;
  pendingHref = u.href;
  $("#dlgTitle").textContent = "외부 사이트로 이동합니다";
  $("#dlgText").textContent = `${text}\n\n이동: ${u.label} (${u.host})`;
  $("#dlg").showModal();
}

function bindDlg() {
  const dlg = $("#dlg");
  dlg.addEventListener("close", () => {
    if (dlg.returnValue === "ok" && pendingHref) {
      track("deeplink_click", { href: pendingHref });
      window.open(pendingHref, "_blank", "noopener,noreferrer");
    }
    pendingHref = null;
  });
}

function baseUrl() {
  return `${location.origin}${location.pathname}`;
}

function renderHome() {
  const pr = progress();
  const fromChild = parseRoute().params.get("from") === "child";
  $("#eyebrow").textContent = fromChild
    ? "자녀가 보낸 준비 칸 · 가입 없이 진행"
    : "프로토 · 여행 준비 4칸만";

  main().innerHTML = `
    <p class="legal-line">${ladder.parentSub}</p>
    ${fromChild ? `<p class="banner">${ladder.fromChildBanner}</p>` : ""}
    <p class="headline">${ladder.parentHeadline}</p>
    <div class="preview">
      <h3>진행 ${pr.n}/${pr.total}</h3>
      <div class="bar"><span style="width:${pr.pct}%"></span></div>
    </div>
    <div class="steps" id="steps"></div>
    <div class="nav-row">
      <button type="button" class="btn ghost" data-go="#/send">자녀용 보내기 화면</button>
    </div>
  `;

  const root = $("#steps");
  ladder.steps.forEach((step, i) => {
    const el = document.createElement("article");
    el.className = `step ${isStepDone(step) ? "is-done" : ""}`;
    const locked = step.kind === "booking" && !unlockBooking(step);
    el.innerHTML = stepHtml(step, i, locked);
    root.appendChild(el);
  });
  wireSteps();
}

function stepHtml(step, i, locked) {
  const notes = notesMap();
  const dates = datesMap();
  const checks = checksMap();
  let body = `<p class="kicker">칸 ${i + 1}</p><h2>${step.title}</h2><p class="lead">${step.body}</p>`;

  if (locked) {
    body += `<p class="lock">앞 칸을 먼저 채워 주세요. 예약 검색은 그다음입니다.</p>`;
    return body;
  }

  if (step.kind === "note" || step.kind === "booking") {
    if (step.kind === "note") {
      body += `<textarea data-note="${step.id}" placeholder="한 줄">${notes[step.id] || ""}</textarea>`;
    }
    if (step.needsDate) {
      body += `<label class="date-lab">${step.dateLabel || "기한"}
        <input type="month" data-date="${step.id}" value="${dates[step.id] || ""}" />
      </label>`;
    }
    if (step.kind === "note") {
      body += `<button type="button" class="btn primary block" data-complete="${step.id}">이 칸 저장</button>`;
    }
  }

  if (step.kind === "checks") {
    body += `<div class="check-list">${(step.checks || [])
      .map(
        (c) => `<label><input type="checkbox" data-check="${c.id}" data-parent="${step.id}" ${
          checks[c.id] ? "checked" : ""
        }/> ${c.label}</label>`
      )
      .join("")}</div>`;
  }

  if (step.link) {
    body += `<button type="button" class="btn ghost block" data-link="${step.link.urlKey}" data-disc="${step.link.disclaimer}">${step.link.label}</button>`;
  }

  if (step.kind === "booking") {
    body += `<button type="button" class="btn primary block" data-complete="${step.id}">검색해 봄으로 표시</button>`;
  }

  return body;
}

function wireSteps() {
  main().querySelectorAll("[data-go]").forEach((b) =>
    b.addEventListener("click", () => go(b.dataset.go))
  );
  main().querySelectorAll("[data-link]").forEach((b) =>
    b.addEventListener("click", () => openExt(b.dataset.link, b.dataset.disc))
  );
  main().querySelectorAll("[data-complete]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.complete;
      const noteEl = main().querySelector(`[data-note="${id}"]`);
      const dateEl = main().querySelector(`[data-date="${id}"]`);
      if (noteEl) {
        const n = notesMap();
        n[id] = noteEl.value.trim();
        write(K.notes, n);
      }
      if (dateEl && dateEl.value) {
        const d = datesMap();
        d[id] = dateEl.value;
        write(K.dates, d);
        track("date_set", { step: id, month: dateEl.value });
      }
      const done = doneMap();
      done[id] = true;
      write(K.done, done);
      track("ladder_step_done", { step: id });
      renderHome();
    })
  );
  main().querySelectorAll("[data-check]").forEach((el) =>
    el.addEventListener("change", () => {
      const ch = checksMap();
      if (el.checked) ch[el.dataset.check] = true;
      else delete ch[el.dataset.check];
      write(K.checks, ch);
      const parentId = el.dataset.parent;
      const step = ladder.steps.find((s) => s.id === parentId);
      if (step && isStepDone(step)) {
        const done = doneMap();
        done[parentId] = true;
        write(K.done, done);
        track("ladder_step_done", { step: parentId });
      } else {
        const done = doneMap();
        delete done[parentId];
        write(K.done, done);
      }
      renderHome();
    })
  );
  main().querySelectorAll("[data-date]").forEach((el) =>
    el.addEventListener("change", () => {
      const d = datesMap();
      d[el.dataset.date] = el.value;
      write(K.dates, d);
      if (el.value) track("date_set", { step: el.dataset.date, month: el.value });
    })
  );
}

function renderSend() {
  $("#eyebrow").textContent = "자녀용 · 전달면";
  const url = `${baseUrl()}#/?from=child`;
  const msg = ladder.sendCard.message.replace("{{URL}}", url);
  main().innerHTML = `
    <p class="legal-line">${ladder.sendCard.watchout}</p>
    <p class="headline">${ladder.sendCard.title}</p>
    <div class="share-sheet">
      <pre class="kakao" id="msgBox">${msg}</pre>
    </div>
    <button type="button" class="btn primary block" id="copyMsg">카톡 문장 복사</button>
    <button type="button" class="btn ghost block" id="copyUrl">링크만 복사</button>
    <button type="button" class="btn ghost block" data-go="#/">부모 화면으로</button>
  `;
  $("#copyMsg").onclick = async () => {
    await navigator.clipboard.writeText(msg);
    track("send_copy", { kind: "message" });
    $("#copyMsg").textContent = "복사됨 — 카톡에 붙여넣기";
  };
  $("#copyUrl").onclick = async () => {
    await navigator.clipboard.writeText(url);
    track("send_copy", { kind: "url" });
    $("#copyUrl").textContent = "링크 복사됨";
  };
  main().querySelectorAll("[data-go]").forEach((b) =>
    b.addEventListener("click", () => go(b.dataset.go))
  );
}

function renderDisclaimer() {
  const ev = read(K.events, []).slice(-12).reverse();
  main().innerHTML = `
    <p class="headline">고지</p>
    <p class="lead">프로토 고지이며 약관·법률 자문이 아닙니다.</p>
    <ul class="bullets">
      <li>의료·영양·운동 처방 / 투자 권유 / 법률 확정 아님</li>
      <li>사망일·잔여 수명·살날 카운트다운 없음</li>
      <li>예약·결제 계약 당사자 아님 · 실행 끝은 외부 링크</li>
      <li>자녀 화면은 전달용 · 감시·대리 예약 아님</li>
      <li>저장은 이 브라우저만</li>
    </ul>
    <div class="events">${
      ev.length ? ev.map((e) => `${e.id}`).join(" · ") : "사건 없음"
    }</div>
    <button type="button" class="btn ghost block" data-go="#/">← 홈</button>
  `;
  main().querySelectorAll("[data-go]").forEach((b) =>
    b.addEventListener("click", () => go(b.dataset.go))
  );
}

function route() {
  if (!ladder) return;
  const r = parseRoute();
  if (r.name === "send") return renderSend();
  if (r.name === "disclaimer") return renderDisclaimer();
  renderHome();
}

async function boot() {
  bindDlg();
  $("#btnSend").onclick = () => go("#/send");
  $("#btnDisclaimer").onclick = () => go("#/disclaimer");
  ladder = await load("data/ladder.json");
  allowlist = await load("data/allowlist.json");
  if (!localStorage.getItem(K.seen)) {
    localStorage.setItem(K.seen, "1");
    track("open");
  } else track("reopen");
  window.addEventListener("hashchange", route);
  route();
}

boot().catch((e) => {
  main().innerHTML = `<p>데이터 로드 실패. Pages 또는 로컬 서버로 열어 주세요.<br/><small>${e}</small></p>`;
});
