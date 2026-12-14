const K = {
  done: "lp4_done",
  notes: "lp4_notes",
  dates: "lp4_dates",
  checks: "lp4_checks",
  events: "lp4_events",
  seen: "lp4_seen",
  consent: "lp4_consent",
  profile: "lp4_profile",
};

let ladder = null;
let allowlist = null;
let catalog = null;
let pendingHref = null;

const $ = (s, el = document) => el.querySelector(s);
const main = () => $("#main");
const ASSET_V = "r13";
const load = (p) =>
  fetch(`${p}?v=${ASSET_V}`, { cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error(p);
    return r.json();
  });
function isLookOnly() {
  return parseRoute().params.get("look") === "1";
}
const read = (k, fb) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "null") ?? fb;
  } catch {
    return fb;
  }
};
const write = (k, v) => {
  if (isLookOnly()) return;
  localStorage.setItem(k, JSON.stringify(v));
};
const fmt = (s, map) =>
  Object.entries(map).reduce((acc, [key, val]) => acc.replaceAll(`{${key}}`, val), s);

function track(id, extra = {}) {
  const ev = read(K.events, []);
  ev.push({ t: new Date().toISOString(), id, ...extra });
  write(K.events, ev.slice(-200));
}

function profile() {
  if (isLookOnly()) {
    return { age: 55, gender: "unset", band: "a50", bandLabel: "50대", look: true };
  }
  return read(K.profile, null);
}
function setProfile(p) {
  write(K.profile, p);
  track("profile_set", { age: p.age, gender: p.gender, band: p.band });
}
function bandForAge(age) {
  return catalog.bands.find((b) => age >= b.min && age <= b.max) || catalog.bands.at(-1);
}
function oneLiner(cardId, bandId, gender) {
  const block = catalog.copy[cardId] || {};
  const byBand = block[bandId] || {};
  if (gender && gender !== "unset" && byBand[gender]) return byBand[gender];
  if (byBand.default) return byBand.default;
  return block.default || "";
}
function daySeed() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function homeCards() {
  const p = profile();
  if (!p) return [];
  const ids = [...(catalog.mix[p.band] || ["F", "B", "D"])];
  const rot = Math.abs(daySeed() + Number(p.age || 0)) % ids.length;
  const ordered = ids.slice(rot).concat(ids.slice(0, rot));
  return ordered.map((id) => ({
    ...catalog.cards[id],
    oneLiner: oneLiner(id, p.band, p.gender),
  }));
}

function cardStarted(cardId) {
  const done = doneMap();
  const notes = notesMap();
  const checks = checksMap();
  if (cardId === "B") return !!(checks.b1a || checks.b1b || done.b1);
  if (cardId === "C") return !!(checks.c1a || checks.c1b || done.c1);
  if (cardId === "D") return !!(notes.d1 || notes.d2 || done.d1 || done.d2);
  if (cardId === "E") return !!(notes.e1 || done.e1 || done.e2);
  return false;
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
  if (step.kind === "checks") {
    const ch = checksMap();
    return (step.checks || []).every((c) => ch[c.id]);
  }
  if (step.kind === "note") {
    if (!(notesMap()[step.id] || "").trim()) return false;
    if (step.needsDate && !datesMap()[step.id]) return false;
    return !!doneMap()[step.id];
  }
  return !!doneMap()[step.id];
}

function unlockBooking(step) {
  if (step.kind !== "booking") return true;
  const byId = Object.fromEntries(ladder.steps.map((s) => [s.id, s]));
  return (step.unlockAfter || []).every((id) => isStepDone(byId[id]));
}

function ladderProgress() {
  const n = ladder.steps.filter(isStepDone).length;
  return { n, total: ladder.steps.length };
}

function parseRoute() {
  const raw = (location.hash || "#/").replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const params = new URLSearchParams(qs || "");
  if (parts[0] === "send") return { name: "send", params };
  if (parts[0] === "disclaimer") return { name: "disclaimer", params };
  if (parts[0] === "profile") return { name: "profile", params };
  if (parts[0] === "ladder") return { name: "ladder", params };
  if (parts[0] === "card" && parts[1]) return { name: "card", id: parts[1], params };
  return { name: "home", params };
}

function go(h) {
  if (isLookOnly()) {
    const raw = (h || "#/").replace(/^#/, "") || "/";
    const [path, qs] = raw.split("?");
    const p = new URLSearchParams(qs || "");
    p.set("look", "1");
    if (!p.has("from")) p.set("from", "child");
    h = `#${path}?${p.toString()}`;
  }
  location.hash = h;
}

function openExt(urlKey, discKey) {
  const u = allowlist.urls[urlKey];
  const text = allowlist.disclaimers[discKey] || allowlist.disclaimers["예약"];
  if (!u) return;
  pendingHref = u.href;
  $("#dlgTitle").textContent = allowlist.dialog.title;
  $("#dlgText").textContent = `${text}\n\n${u.label} (${u.host})`;
  $("#dlgOk").textContent = allowlist.dialog.ok;
  $("#dlg").showModal();
}

function bindDlg() {
  $("#dlg").addEventListener("close", () => {
    if ($("#dlg").returnValue === "ok" && pendingHref) {
      track("deeplink_click", { href: pendingHref });
      window.open(pendingHref, "_blank", "noopener,noreferrer");
    }
    pendingHref = null;
  });
}

function baseUrl() {
  return `${location.origin}${location.pathname}`;
}

function syncChrome() {
  $(".brand").textContent = catalog.shell.brand;
  $("#btnSend").textContent = catalog.shell.send;
  $("#btnDisclaimer").textContent = catalog.shell.notice;
  document.title = catalog.shell.brand;
  const fromChild = parseRoute().params.get("from") === "child";
  $("#btnSend").hidden = fromChild || isLookOnly();
}

function bindGoes() {
  main().querySelectorAll("[data-go]").forEach((b) =>
    b.addEventListener("click", () => go(b.dataset.go))
  );
}

function todayHint() {
  const pr = ladderProgress();
  if (pr.n > 0 && pr.n < pr.total) {
    return {
      title: "여행 준비",
      body: `${pr.n}단계까지 적어 두셨어요. 다음 순서만 보시면 됩니다.`,
      go: "#/ladder",
      cta: "다음 순서 보기",
    };
  }
  if (pr.n >= pr.total && pr.total > 0) {
    const place = (notesMap().s1 || "").trim();
    return {
      title: "여행 준비가 끝났어요",
      body: place || "적어 두신 준비를 다시 보실 수 있어요.",
      go: "#/ladder",
      cta: "다시 보기",
    };
  }
  const notes = notesMap();
  const remembered = [
    { key: "s1", title: "가고 싶다고 적으신 곳", go: "#/ladder" },
    { key: "d1", title: "안부 전하실 분", go: "#/card/D" },
    { key: "e1", title: "해보고 싶은 일", go: "#/card/E" },
  ];
  for (const item of remembered) {
    const text = (notes[item.key] || "").trim();
    if (text) {
      return { title: item.title, body: text, go: item.go, cta: "이어서" };
    }
  }
  return null;
}

function renderProfile() {
  const cur = profile();
  const pf = catalog.profile;
  let age = cur && Number.isFinite(Number(cur.age)) ? Number(cur.age) : "";
  $("#eyebrow").textContent = catalog.shell.eyebrow;
  main().innerHTML = `
    <p class="headline">${pf.headline}</p>
    <p class="banner">${pf.notice}</p>
    <label class="date-lab">${pf.ageLabel}
      <div class="age-row">
        <button type="button" id="ageDown" aria-label="나이 줄이기">−</button>
        <input type="number" id="ageIn" min="${catalog.rules.ageMin}" max="${catalog.rules.ageMax}" value="${age}" placeholder="${pf.agePlaceholder}" />
        <button type="button" id="ageUp" aria-label="나이 늘리기">+</button>
      </div>
    </label>
    <p class="legal-line">${pf.ageHelp}</p>
    <p class="kicker" style="margin-top:14px;font-weight:700;color:var(--muted)">${pf.genderKicker}</p>
    <p class="legal-line">${pf.genderHelp}</p>
    <div class="stage-toggle" id="genderToggle">
      ${Object.entries(pf.gender)
        .map(
          ([id, label]) =>
            `<button type="button" data-g="${id}" class="${((cur && cur.gender) || "unset") === id ? "is-on" : ""}">${label}</button>`
        )
        .join("")}
    </div>
    <button type="button" class="btn primary block" id="saveProfile">${pf.save}</button>
    ${cur && !cur.look ? `<button type="button" class="btn ghost block" data-go="#/">${pf.cancel}</button>` : ""}
  `;
  let gender = (cur && cur.gender) || "unset";
  const ageIn = $("#ageIn");
  const clamp = (n) => Math.min(catalog.rules.ageMax, Math.max(catalog.rules.ageMin, n));
  $("#ageDown").onclick = () => {
    const base = Number(ageIn.value);
    age = clamp((Number.isFinite(base) ? base : 55) - 1);
    ageIn.value = age;
  };
  $("#ageUp").onclick = () => {
    const base = Number(ageIn.value);
    age = clamp((Number.isFinite(base) ? base : 55) + 1);
    ageIn.value = age;
  };
  main().querySelectorAll("[data-g]").forEach((b) =>
    b.addEventListener("click", () => {
      gender = b.dataset.g;
      main().querySelectorAll("[data-g]").forEach((x) => x.classList.toggle("is-on", x.dataset.g === gender));
    })
  );
  $("#saveProfile").onclick = () => {
    age = Number(ageIn.value);
    if (!Number.isFinite(age) || age < catalog.rules.ageMin || age > catalog.rules.ageMax) {
      $("#saveProfile").textContent = pf.ageError;
      return;
    }
    const band = bandForAge(age);
    setProfile({ age, gender, band: band.id, bandLabel: band.label });
    go("#/");
  };
  bindGoes();
}

function renderConsent() {
  $("#eyebrow").textContent = "열기 전에";
  main().innerHTML = `
    <p class="headline">이 화면을 열어 볼까요?</p>
    <p class="banner" style="white-space:pre-wrap">${ladder.consentBlock}</p>
    <button type="button" class="btn primary block" id="consentYes">${ladder.consentYes}</button>
    <button type="button" class="btn ghost block" id="consentNo">${ladder.consentNo}</button>
  `;
  $("#consentYes").onclick = () => {
    if (!isLookOnly()) localStorage.setItem(K.consent, "1");
    track("consent_yes");
    route();
  };
  $("#consentNo").onclick = () => {
    track("consent_no");
    main().innerHTML = `<p class="headline">${ladder.consentClosed}</p>`;
  };
}

function renderHome() {
  const fromChild = parseRoute().params.get("from") === "child";
  if (fromChild && !isLookOnly() && localStorage.getItem(K.consent) !== "1") return renderConsent();
  if (!profile()) return renderProfile();

  const p = profile();
  const cards = homeCards();
  const pr = ladderProgress();
  $("#eyebrow").textContent = isLookOnly()
    ? "미리 보기 · 저장되지 않아요"
    : fromChild
      ? "가족이 보내신 화면"
      : `${p.bandLabel} · 만 ${p.age}세`;

  const hint = todayHint();
  main().innerHTML = `
    <p class="legal-line">${ladder.parentSub}</p>
    ${fromChild ? `<p class="banner">${ladder.fromChildBanner}</p>` : ""}
    ${isLookOnly() ? `<p class="banner">같은 휴대폰 미리 보기입니다. 적어 보셔도 저장되지 않아요. 부모님 휴대폰에서 다시 열어 주세요.</p>` : ""}
    <p class="headline">${catalog.headlines[p.band]}</p>
    <p class="legal-line"><button type="button" class="linkish" data-go="#/profile">${catalog.home.changeProfile}</button></p>
    ${
      hint
        ? `<section class="today-strip"><strong>${hint.title}</strong><p>${hint.body}</p>
           <button type="button" class="btn primary block" data-go="${hint.go}" style="margin-top:10px">${hint.cta || "이어서"}</button></section>`
        : ""
    }
    <div class="cards">
      ${cards
        .map((c) => {
          const status = c.opensLadder
            ? pr.n
              ? fmt(catalog.home.travelExtra, { n: String(pr.n) })
              : catalog.home.travelExtraNone
            : cardStarted(c.id)
              ? catalog.home.cardStarted || "이어가기"
              : catalog.home.cardFresh || "아직 안 함";
          return `<button type="button" class="card" data-go="${c.opensLadder ? "#/ladder" : `#/card/${c.id}`}">
            <h2>${c.title}</h2>
            <p>${c.oneLiner}</p>
            <div class="cta-row"><span>${c.cta}</span><span>${status}</span></div>
          </button>`;
        })
        .join("")}
    </div>
    <div class="nav-row">
      <button type="button" class="btn ghost" data-go="#/send">${catalog.home.toSend}</button>
      <button type="button" class="btn ghost" data-go="#/profile">${catalog.home.toProfile}</button>
    </div>
  `;
  bindGoes();
}

function simpleCardSteps(cardId) {
  const d = catalog.detail;
  if (cardId === "B") {
    return [
      {
        id: "b1",
        kind: "checks",
        title: d.B.title,
        body: d.B.body,
        checks: [
          { id: "b1a", label: d.B.checks[0] },
          { id: "b1b", label: d.B.checks[1] },
        ],
        link: { urlKey: "yt_stretch", disclaimer: "운동", label: d.B.link },
      },
    ];
  }
  if (cardId === "C") {
    return [
      {
        id: "c1",
        kind: "checks",
        title: d.C.title,
        body: d.C.body,
        checks: [
          { id: "c1a", label: d.C.checks[0] },
          { id: "c1b", label: d.C.checks[1] },
        ],
      },
    ];
  }
  if (cardId === "D") {
    return [
      { id: "d1", kind: "note", title: d.D.title1, body: d.D.body1 },
      {
        id: "d2",
        kind: "checks",
        title: d.D.title2,
        body: d.D.body2,
        checks: [{ id: "d2a", label: d.D.check }],
      },
    ];
  }
  if (cardId === "E") {
    return [
      { id: "e1", kind: "note", title: d.E.title1, body: d.E.body1 },
      {
        id: "e2",
        kind: "linkonly",
        title: d.E.title2,
        body: d.E.body2,
        link: { urlKey: "korea_travel", disclaimer: "예약", label: d.E.link },
        button: d.E.button,
      },
    ];
  }
  return [];
}

function isSimpleDone(step) {
  if (step.kind === "checks") {
    const ch = checksMap();
    return (step.checks || []).every((c) => ch[c.id]);
  }
  if (step.kind === "note") return !!(notesMap()[step.id] || "").trim() && !!doneMap()[step.id];
  return !!doneMap()[step.id];
}

function renderCard(cardId) {
  if (!profile()) return go("#/profile");
  const meta = catalog.cards[cardId];
  if (!meta) return go("#/");
  const p = profile();
  const steps = simpleCardSteps(cardId);
  $("#eyebrow").textContent = meta.title;
  main().innerHTML = `
    <button type="button" class="btn ghost" data-go="#/">${catalog.detail.back}</button>
    <p class="headline" style="margin-top:12px">${meta.title}</p>
    <p class="lead">${oneLiner(cardId, p.band, p.gender)}</p>
    <div class="steps" id="steps"></div>
  `;
  const root = $("#steps");
  steps.forEach((step, i) => {
    const el = document.createElement("article");
    el.className = `step ${isSimpleDone(step) ? "is-done" : ""}`;
    el.innerHTML = simpleStepHtml(step, i);
    root.appendChild(el);
  });
  wireSimple(steps);
  bindGoes();
}

function simpleStepHtml(step, i) {
  const notes = notesMap();
  const checks = checksMap();
  let body = `<p class="kicker">${i + 1}단계</p><h2>${step.title}</h2><p class="lead">${step.body}</p>`;
  if (step.kind === "note") {
    body += `<textarea data-note="${step.id}" placeholder="${catalog.detail.placeholder}">${notes[step.id] || ""}</textarea>
      <button type="button" class="btn primary block" data-complete="${step.id}">${catalog.detail.save}</button>`;
  }
  if (step.kind === "checks") {
    body += `<div class="check-list">${(step.checks || [])
      .map(
        (c) =>
          `<label><input type="checkbox" data-check="${c.id}" data-parent="${step.id}" ${
            checks[c.id] ? "checked" : ""
          }/> ${c.label}</label>`
      )
      .join("")}</div>`;
  }
  if (step.link) {
    body += `<button type="button" class="btn ghost block" data-link="${step.link.urlKey}" data-disc="${step.link.disclaimer}">${step.link.label}</button>`;
  }
  if (step.kind === "linkonly") {
    body += `<button type="button" class="btn primary block" data-complete="${step.id}">${step.button || catalog.detail.save}</button>`;
  }
  return body;
}

function wireSimple(steps) {
  main().querySelectorAll("[data-link]").forEach((b) =>
    b.addEventListener("click", () => openExt(b.dataset.link, b.dataset.disc))
  );
  main().querySelectorAll("[data-complete]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.complete;
      const step = steps.find((s) => s.id === id);
      if (step?.kind === "note") {
        const text = (main().querySelector(`[data-note="${id}"]`)?.value || "").trim();
        if (!text) {
          b.textContent = catalog.detail.needLine;
          return;
        }
        const n = notesMap();
        n[id] = text;
        write(K.notes, n);
      }
      const done = doneMap();
      done[id] = true;
      write(K.done, done);
      track("ladder_step_done", { step: id });
      renderCard(parseRoute().id);
    })
  );
  main().querySelectorAll("[data-check]").forEach((el) =>
    el.addEventListener("change", () => {
      const ch = checksMap();
      if (el.checked) ch[el.dataset.check] = true;
      else delete ch[el.dataset.check];
      write(K.checks, ch);
      const step = steps.find((s) => s.id === el.dataset.parent);
      const done = doneMap();
      if (step && isSimpleDone(step)) {
        done[step.id] = true;
        track("ladder_step_done", { step: step.id });
      } else if (step) delete done[step.id];
      write(K.done, done);
      renderCard(parseRoute().id);
    })
  );
}

function renderLadder() {
  if (!profile()) return go("#/profile");
  const pr = ladderProgress();
  $("#eyebrow").textContent = ladder.product;
  main().innerHTML = `
    <button type="button" class="btn ghost" data-go="#/">${ladder.ui.back}</button>
    <p class="headline" style="margin-top:12px">${ladder.parentHeadline}</p>
    <div class="preview"><h3>${
      pr.n ? fmt(ladder.ui.progress, { n: String(pr.n) }) : ladder.ui.progressNone
    }</h3><div class="bar"><span style="width:${Math.round((pr.n / pr.total) * 100)}%"></span></div></div>
    <div class="steps" id="steps"></div>
  `;
  const root = $("#steps");
  ladder.steps.forEach((step, i) => {
    const el = document.createElement("article");
    const locked = step.kind === "booking" && !unlockBooking(step);
    el.className = `step ${isStepDone(step) ? "is-done" : ""}`;
    el.innerHTML = ladderStepHtml(step, i, locked);
    root.appendChild(el);
  });
  wireLadder();
  bindGoes();
}

function ladderStepHtml(step, i, locked) {
  const notes = notesMap();
  const dates = datesMap();
  const checks = checksMap();
  let body = `<p class="kicker">${i + 1}단계</p><h2>${step.title}</h2><p class="lead">${step.body}</p>`;
  if (locked) return body + `<p class="lock">${ladder.ui.locked}</p>`;
  if (step.kind === "note") {
    body += `<textarea data-note="${step.id}" placeholder="${ladder.ui.placeholder}">${notes[step.id] || ""}</textarea>`;
    if (step.needsDate) {
      body += `<label class="date-lab">${step.dateLabel}
        <input type="month" data-date="${step.id}" value="${dates[step.id] || ""}" /></label>`;
    }
    body += `<button type="button" class="btn primary block" data-complete="${step.id}">${step.button}</button>`;
  }
  if (step.kind === "checks") {
    body += `<div class="check-list">${(step.checks || [])
      .map(
        (c) =>
          `<label><input type="checkbox" data-check="${c.id}" data-parent="${step.id}" ${
            checks[c.id] ? "checked" : ""
          }/> ${c.label}</label>`
      )
      .join("")}</div>`;
  }
  if (step.link) {
    body += `<button type="button" class="btn ghost block" data-link="${step.link.urlKey}" data-disc="${step.link.disclaimer}">${step.link.label}</button>`;
  }
  if (step.kind === "booking") {
    body += `<button type="button" class="btn primary block" data-complete="${step.id}">${step.button}</button>`;
  }
  return body;
}

function wireLadder() {
  main().querySelectorAll("[data-link]").forEach((b) =>
    b.addEventListener("click", () => openExt(b.dataset.link, b.dataset.disc))
  );
  main().querySelectorAll("[data-complete]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.complete;
      const step = ladder.steps.find((s) => s.id === id);
      const noteEl = main().querySelector(`[data-note="${id}"]`);
      const dateEl = main().querySelector(`[data-date="${id}"]`);
      if (step?.kind === "note") {
        const text = (noteEl?.value || "").trim();
        if (!text) {
          b.textContent = ladder.ui.needLine;
          return;
        }
        if (step.needsDate && !(dateEl && dateEl.value)) {
          b.textContent = ladder.ui.needMonth;
          return;
        }
        const n = notesMap();
        n[id] = text;
        write(K.notes, n);
      }
      if (dateEl?.value) {
        const d = datesMap();
        d[id] = dateEl.value;
        write(K.dates, d);
        track("date_set", { step: id });
      }
      const done = doneMap();
      done[id] = true;
      write(K.done, done);
      track("ladder_step_done", { step: id });
      renderLadder();
    })
  );
  main().querySelectorAll("[data-check]").forEach((el) =>
    el.addEventListener("change", () => {
      const ch = checksMap();
      if (el.checked) ch[el.dataset.check] = true;
      else delete ch[el.dataset.check];
      write(K.checks, ch);
      const step = ladder.steps.find((s) => s.id === el.dataset.parent);
      const done = doneMap();
      if (step && isStepDone(step)) {
        done[step.id] = true;
        track("ladder_step_done", { step: step.id });
      } else if (step) delete done[step.id];
      write(K.done, done);
      renderLadder();
    })
  );
}

function renderSend() {
  const sc = ladder.sendCard;
  const url = `${baseUrl()}#/?from=child`;
  const msg = sc.message.replace("{{URL}}", url);
  $("#eyebrow").textContent = sc.title;
  main().innerHTML = `
    <p class="legal-line">${sc.watchout}</p>
    <p class="headline">${sc.title}</p>
    <p class="lead">${sc.lead}</p>
    <div class="share-sheet"><pre class="kakao">${msg}</pre></div>
    <div class="check-list" style="margin:14px 0 4px">
      <label><input type="checkbox" id="adultOk" /> 받는 분은 만 19세 이상입니다. 미성년자에게는 보내지 않습니다.</label>
    </div>
    <p class="legal-line" id="adultHint" hidden>위에 체크하신 뒤에 복사할 수 있어요.</p>
    <button type="button" class="btn primary block" id="copyMsg">${sc.copyMessage}</button>
    <button type="button" class="btn ghost block" id="copyUrl">${sc.copyLink}</button>
    <button type="button" class="btn ghost block" data-go="#/?from=child&look=1">${sc.preview}</button>
    <p class="legal-line">미리 보기는 저장되지 않습니다. 부모님 휴대폰에서 여는 것과는 다릅니다.</p>
  `;
  const needAdult = () => {
    if ($("#adultOk").checked) return true;
    $("#adultHint").hidden = false;
    return false;
  };
  const copyText = async (text, btn, okLabel) => {
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = okLabel;
      return true;
    } catch {
      try {
        if (navigator.share) {
          await navigator.share({ text });
          btn.textContent = okLabel;
          return true;
        }
      } catch {
        /* fall through */
      }
      const range = document.createRange();
      const pre = main().querySelector(".kakao");
      if (pre) {
        range.selectNodeContents(pre);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
      btn.textContent = "문장을 길게 눌러 복사해 주세요";
      return false;
    }
  };
  $("#copyMsg").onclick = async () => {
    if (!needAdult()) return;
    if (await copyText(msg, $("#copyMsg"), sc.copiedMessage)) track("send_copy", { kind: "message" });
  };
  $("#copyUrl").onclick = async () => {
    if (!needAdult()) return;
    if (await copyText(url, $("#copyUrl"), sc.copiedLink)) track("send_copy", { kind: "url" });
  };
  bindGoes();
}

function renderDisclaimer() {
  $("#eyebrow").textContent = catalog.notice.title;
  main().innerHTML = `
    <p class="headline">${catalog.notice.title}</p>
    <ul class="bullets">${catalog.notice.items.map((x) => `<li>${x}</li>`).join("")}</ul>
    <p class="legal-line">${catalog.notice.footer}</p>
    <button type="button" class="btn ghost block" data-go="#/">${catalog.detail.back}</button>
  `;
  bindGoes();
}

function route() {
  if (!ladder || !catalog || !allowlist) return;
  syncChrome();
  const r = parseRoute();
  if (r.name === "send") return renderSend();
  if (r.name === "disclaimer") return renderDisclaimer();
  if (r.name === "profile") return renderProfile();
  if (r.name === "ladder") return renderLadder();
  if (r.name === "card") return renderCard(r.id);
  return renderHome();
}

async function boot() {
  bindDlg();
  $("#dlgCancel").textContent = "닫기";
  [ladder, allowlist, catalog] = await Promise.all([
    load("data/ladder.json"),
    load("data/allowlist.json"),
    load("data/catalog.json"),
  ]);
  $("#btnSend").onclick = () => go("#/send");
  $("#btnDisclaimer").onclick = () => go("#/disclaimer");
  if (!localStorage.getItem(K.seen)) {
    localStorage.setItem(K.seen, "1");
    track("open");
  } else track("reopen");
  window.addEventListener("hashchange", route);
  route();
}

boot().catch((e) => {
  main().innerHTML = `<p>화면을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.<br/><small>${e}</small></p>`;
});
