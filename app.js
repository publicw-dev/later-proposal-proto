const K = {
  events: "lp5_events",
  seen: "lp5_seen",
  consent: "lp5_consent",
  profile: "lp5_profile",
  taste: "lp5_taste",
  doneGems: "lp5_done_gems",
  reflect: "lp5_reflect",
  step: "lp5_step",
  lastSave: "lp5_last_save",
  onboarded: "lp5_onboarded",
  lifeNote: "lp5_life_note",
  motive: "lp5_motive",
};

let allowlist = null;
let catalog = null;
let gems = null;
let picksData = null;
let pendingHref = null;
let timerHandle = null;

const $ = (s, el = document) => el.querySelector(s);
const main = () => $("#main");
const ASSET_V = "r30";
const load = (p) =>
  fetch(`${p}?v=${ASSET_V}`, { cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error(p);
    return r.json();
  });

function isLookOnly() {
  if (parseRoute().params.get("look") === "1") return true;
  return new URLSearchParams(location.search).get("look") === "1";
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

function track(id, extra = {}) {
  const ev = read(K.events, []);
  ev.push({ t: new Date().toISOString(), id, ...extra });
  write(K.events, ev.slice(-200));
}

function profile() {
  if (isLookOnly()) {
    return { age: 34, band: "a30", bandLabel: "30대", look: true };
  }
  const p = read(K.profile, null);
  if (!p) return null;
  if (p.band === "a80" || (p.age >= 70 && p.band === "a70" && p.bandLabel === "80대 이상")) {
    p.band = "a70";
    p.bandLabel = "70+";
  }
  if (!catalog?.bands?.some((b) => b.id === p.band) && Number.isFinite(p.age)) {
    const b = bandForAge(p.age);
    p.band = b.id;
    p.bandLabel = b.label;
  }
  return p;
}

function setProfile(p) {
  write(K.profile, p);
  track("profile_set", { age: p.age, band: p.band });
}

function bandForAge(age) {
  return catalog.bands.find((b) => age >= b.min && age <= b.max) || catalog.bands.at(-1);
}

function tasteList() {
  if (isLookOnly()) {
    return [
      { id: "look_1", kind: "director", name: "봉준호" },
      { id: "look_2", kind: "writer", name: "한강" },
      { id: "look_3", kind: "musician", name: "아이유" },
    ];
  }
  return read(K.taste, []);
}

function needsMotive() {
  if (isLookOnly()) return sessionStorage.getItem("lp5_motive_look") !== "1";
  return localStorage.getItem(K.motive) !== "1";
}

function markMotiveDone() {
  if (isLookOnly()) sessionStorage.setItem("lp5_motive_look", "1");
  else localStorage.setItem(K.motive, "1");
}

function needsOnboard() {
  if (isLookOnly()) return false;
  return localStorage.getItem(K.onboarded) !== "1";
}

function doneMap() {
  if (isLookOnly()) return {};
  return read(K.doneGems, {});
}

function setTaste(list) {
  write(K.taste, list);
}

function daySeed() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\s+/g, "");
}

function nameHitsGem(name, gem) {
  const n = norm(name);
  if (!n || n.length < 2) return false;
  if (norm(gem.title).includes(n)) return true;
  return (gem.tags || []).some((tag) => {
    const tg = norm(tag);
    return tg === n || (n.length >= 2 && tg.includes(n)) || (tg.length >= 2 && n.includes(tg));
  });
}

function scoreGem(gem, band) {
  if (!gem.ages.includes(band)) return -1;
  const tastes = tasteList();
  const done = doneMap();
  let s = gem.effort === "low" ? 1.1 : 0.8;
  if (gem.mode === "here") s += 0.3;
  if (done[gem.id] === todayKey()) s -= 5;

  if (!tastes.length) {
    return s + (gem.effort === "low" ? 0.8 : 0.2);
  }

  let nameHit = false;
  for (const t of tastes) {
    if (nameHitsGem(t.name, gem)) {
      s += 20;
      nameHit = true;
    }
    const kindMap = {
      musician: ["재즈", "클래식", "음악", "뮤지션", "앨범", "팝", "힙합", "인디"],
      painter: ["화가", "그림", "미술", "인상파", "현대미술", "빛"],
      director: ["감독", "영화", "한국영화"],
      writer: ["작가", "문학", "소설", "시", "글", "한강"],
      other: [],
    };
    for (const tip of kindMap[t.kind] || []) {
      if ((gem.tags || []).some((tag) => norm(tag) === norm(tip))) s += 1.2;
    }
  }
  if (nameHit) s += 2;
  return s;
}

function matchedNames(gem) {
  const hits = [];
  for (const t of tasteList()) {
    if (nameHitsGem(t.name, gem)) hits.push(t.name);
  }
  return [...new Set(hits)];
}

function todayGems() {
  const p = profile();
  if (!p || !gems) return [];
  const tastes = tasteList();
  const scored = gems.items
    .map((g) => ({ g, s: scoreGem(g, p.band), hits: matchedNames(g) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.g.id.localeCompare(b.g.id));
  if (!scored.length) return [];

  // 취향이 있으면 intake(이름 적기)는 히어로 금지 — 고른 이름에 맞는 일만
  const namedReal = scored.filter((x) => x.hits.length && !x.g.intake);
  const intake = scored.filter((x) => x.g.intake);
  const feeding = scored.filter((x) => x.g.feedsTaste !== false && !x.g.intake);

  let hero;
  if (namedReal.length) hero = namedReal[0].g;
  else if (!tastes.length && intake.length) hero = intake[0].g;
  else if (feeding.length) hero = feeding[0].g;
  else hero = scored.find((x) => !x.g.intake)?.g || scored[0].g;

  const pool = (feeding.length ? feeding : scored).filter((x) => !x.g.intake || !tastes.length);
  const alts = pool
    .filter((x) => x.g.id !== hero.id)
    .filter((x) => x.g.kind !== hero.kind)
    .slice(0, 2)
    .map((x) => x.g);

  if (alts.length < 2) {
    for (const x of pool) {
      if (alts.length >= 2) break;
      if (x.g.id === hero.id || alts.includes(x.g)) continue;
      alts.push(x.g);
    }
  }
  return [hero, ...alts.slice(0, 2)];
}

function todayLabel() {
  const d = new Date();
  const w = "일월화수목금토"[d.getDay()];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${w}요일`;
}

function goHome() {
  const target = isLookOnly() ? "#/?look=1&from=child" : "#/";
  if ((location.hash || "#/") === target || location.hash === "" || location.hash === "#") {
    route();
    return;
  }
  go(target);
}

function parseRoute() {
  const raw = (location.hash || "#/").replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const params = new URLSearchParams(qs || "");
  const search = new URLSearchParams(location.search);
  search.forEach((v, k) => {
    if (!params.has(k)) params.set(k, v);
  });
  if (parts[0] === "send") return { name: "send", params };
  if (parts[0] === "disclaimer") return { name: "disclaimer", params };
  if (parts[0] === "profile") return { name: "profile", params };
  if (parts[0] === "taste") return { name: "taste", params };
  if (parts[0] === "motive") return { name: "motive", params };
  if (parts[0] === "onboard") return { name: "onboard", params };
  if (parts[0] === "reveal") return { name: "reveal", params };
  if (parts[0] === "gem" && parts[1]) return { name: "gem", id: parts[1], params };
  return { name: "home", params };
}

function go(h) {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
  if (isLookOnly()) {
    const raw = (h || "#/").replace(/^#/, "") || "/";
    const [path, qs] = raw.split("?");
    const p = new URLSearchParams(qs || "");
    p.set("look", "1");
    if (!p.has("from")) p.set("from", "child");
    h = `#${path}?${p.toString()}`;
  }
  const next = h.startsWith("#") ? h : `#${h}`;
  const cur = location.hash || "#/";
  if (cur === next || (cur === "#" && next === "#/")) {
    if (location.hash !== next) location.hash = next;
    route();
    return;
  }
  location.hash = next;
}

function bindGoes() {
  main().querySelectorAll("[data-go]").forEach((b) =>
    b.addEventListener("click", () => go(b.dataset.go))
  );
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

function openLink(urlKey) {
  const u = allowlist.urls[urlKey];
  if (!u) return;
  pendingHref = u.href;
  $("#dlgTitle").textContent = allowlist.dialog.title;
  $("#dlgText").textContent = allowlist.disclaimers["문화"] || allowlist.note;
  $("#dlgOk").textContent = allowlist.dialog.ok;
  $("#dlgCancel").textContent = allowlist.dialog.cancel;
  $("#dlg").showModal();
}

function syncChrome() {
  const tag = $("#brandTag");
  if (tag) tag.textContent = catalog.shell.tagline || "My Life as a Day Pass";
  $(".brand").textContent = catalog.shell.brand;
  document.title = catalog.shell.tagline
    ? `${catalog.shell.tagline} · ${catalog.shell.brand}`
    : catalog.shell.brand;
  $("#btnSend").textContent = catalog.shell.send;
  $("#btnDisclaimer").textContent = catalog.shell.notice;
  $("#btnTaste").textContent = catalog.shell.taste;
  const fromChild = parseRoute().params.get("from") === "child";
  $("#btnSend").hidden = fromChild || isLookOnly();
  const onMotive = parseRoute().name === "motive" || (needsMotive() && parseRoute().name === "home");
  $("#app")?.classList.toggle("is-motive", !!onMotive);
}

function ensureDefaultProfile() {
  if (profile()) return profile();
  const band = catalog.bands.find((b) => b.id === "a40") || catalog.bands[2];
  const age = Math.round((band.min + band.max) / 2);
  setProfile({ age, band: band.id, bandLabel: band.label });
  return profile();
}

function baseUrl() {
  return `${location.origin}${location.pathname.replace(/index\.html$/, "")}`;
}

function modeBadge(g) {
  const label = g.mode === "out" ? catalog.home.out : catalog.home.here;
  return `<span class="badge ${g.mode === "out" ? "badge-out" : "badge-here"}">${label}</span>`;
}

function pickKey(kind, name) {
  return `${kind}|${name}`;
}

function renderMotive() {
  clearOnboardDock();
  const m = catalog.motive;
  $("#eyebrow").textContent = catalog.shell.eyebrow;
  main().innerHTML = `
    <section class="motive-hero">
      <p class="motive-frame">${m.frame}</p>
      <h2 class="motive-headline">${m.headline}</h2>
      <p class="motive-lead">${m.lead}</p>
      <p class="motive-pass"><strong>${catalog.shell.brand}</strong> — ${m.pass}</p>
      <button type="button" class="btn primary block" id="motiveGo">${m.cta}</button>
    </section>
  `;
  $("#motiveGo").onclick = () => {
    markMotiveDone();
    track("motive_done");
    $("#app")?.classList.remove("is-motive");
    go(needsOnboard() || (!isLookOnly() && !tasteList().length) ? "#/onboard" : "#/");
  };
}

function clearOnboardDock() {
  const dock = $("#onboardDock");
  if (dock) dock.remove();
  $("#app")?.classList.remove("has-dock");
}

function kindLabel(kind) {
  return catalog?.taste?.kinds?.[kind] || kind;
}

function renderOnboard() {
  const ob = catalog.onboard;
  const min = picksData?.min || 3;
  const max = picksData?.max || 5;
  const selected = new Map();
  tasteList().forEach((t) => selected.set(pickKey(t.kind, t.name), { kind: t.kind, name: t.name }));

  const paint = () => {
    const n = selected.size;
    const ready = n >= min;
    const pct = Math.min(100, Math.round((n / min) * 100));
    $("#eyebrow").textContent = catalog.shell.eyebrow;
    $("#app").classList.add("has-dock");
    main().innerHTML = `
      <div class="onboard-head">
        <h2 class="headline">${ob.headline}</h2>
        <p class="lead">${ob.lead}</p>
        <div class="progress-rail" aria-hidden="true"><span style="width:${pct}%"></span></div>
      </div>
      ${(picksData?.groups || [])
        .map(
          (g) => `
        <p class="section-label">${g.label}</p>
        <div class="pick-grid">
          ${g.items
            .map((it) => {
              const k = pickKey(it.kind, it.name);
              const on = selected.has(k);
              return `<button type="button" class="pick-chip ${on ? "is-on" : ""}" data-pick="${k}" aria-pressed="${on}">${it.name}</button>`;
            })
            .join("")}
        </div>`
        )
        .join("")}
      <details class="simple-more">
        <summary>${ob.customLabel}</summary>
        <div class="stage-toggle" id="customKind">
          ${Object.entries(catalog.taste.kinds)
            .map(([id, label], i) => `<button type="button" data-ck="${id}" class="${i === 0 ? "is-on" : ""}">${label}</button>`)
            .join("")}
        </div>
        <label class="date-lab">${ob.customLabel}
          <input type="text" id="customName" maxlength="40" placeholder="${ob.customPlaceholder}" autocomplete="off" />
        </label>
        <button type="button" class="btn ghost block" id="customAdd">${ob.customAdd}</button>
      </details>
      <p class="legal-line" id="onboardErr" ${ready ? "hidden" : ""}>${ob.need}</p>
    `;
    let dock = $("#onboardDock");
    if (!dock) {
      dock = document.createElement("div");
      dock.id = "onboardDock";
      dock.className = "onboard-dock";
      $("#app").appendChild(dock);
    }
    dock.innerHTML = `
      <div class="dock-meta"><span>${ob.count}</span><strong>${n} / ${min}</strong></div>
      <button type="button" class="btn primary block" id="onboardSave" ${ready ? "" : "disabled"}>${ob.save}</button>
    `;
    let customKind = "musician";
    main().querySelectorAll("[data-ck]").forEach((b) =>
      b.addEventListener("click", () => {
        customKind = b.dataset.ck;
        main().querySelectorAll("[data-ck]").forEach((x) => x.classList.toggle("is-on", x.dataset.ck === customKind));
      })
    );
    main().querySelectorAll("[data-pick]").forEach((b) =>
      b.addEventListener("click", () => {
        const k = b.dataset.pick;
        if (selected.has(k)) selected.delete(k);
        else if (selected.size < max) {
          const [kind, name] = k.split("|");
          selected.set(k, { kind, name });
        }
        paint();
      })
    );
    const addBtn = $("#customAdd");
    if (addBtn) {
      addBtn.onclick = () => {
        const name = ($("#customName").value || "").trim();
        if (!name) return;
        if (selected.size >= max) return;
        selected.set(pickKey(customKind, name), { kind: customKind, name });
        paint();
      };
    }
    $("#onboardSave").onclick = () => {
      if (selected.size < min) {
        $("#onboardErr").hidden = false;
        return;
      }
      ensureDefaultProfile();
      const list = [...selected.values()].map((t, i) => ({
        id: `t_${Date.now()}_${i}`,
        kind: t.kind,
        name: t.name,
        t: new Date().toISOString(),
      }));
      setTaste(list);
      localStorage.setItem(K.onboarded, "1");
      track("onboard_done", { n: list.length });
      clearOnboardDock();
      go("#/reveal");
    };
  };
  paint();
}

function renderReveal() {
  ensureDefaultProfile();
  clearOnboardDock();
  const rv = catalog.reveal;
  const tastes = tasteList();
  const hero = todayGems()[0];
  $("#eyebrow").textContent = catalog.shell.eyebrow;
  main().innerHTML = `
    <div class="reveal-screen">
      <p class="reveal-kicker">맞춤 결과</p>
      <h2 class="headline">${rv.headline}</h2>
      <p class="lead">${rv.lead}</p>
      <div class="taste-chips">
        ${tastes.map((t) => `<span class="taste-chip">${t.name}</span>`).join("")}
      </div>
      ${
        hero
          ? `<button type="button" class="card card-hero" data-go="#/gem/${hero.id}">
              <p class="kicker">${hero.kind}${hero.minutes ? ` · 약 ${hero.minutes}분` : ""}</p>
              <h3>${hero.title}</h3>
              <p>${hero.oneLiner}</p>
              ${hero.needAccess ? `<p class="legal-line">${rv.needAccess}</p>` : ""}
              <div class="cta-row"><span>${catalog.home.open}</span></div>
            </button>`
          : `<p class="banner">맞는 할 일을 찾지 못했습니다. 좋아하는 것을 더 고르세요.</p>`
      }
      <button type="button" class="btn primary block" data-go="#/">${rv.cta}</button>
      <button type="button" class="btn ghost block" data-go="#/onboard">${catalog.home.toTaste}</button>
    </div>
  `;
  bindGoes();
}

function renderProfile() {
  const cur = profile();
  const pf = catalog.profile;
  const selected = cur && !cur.look ? cur.band : "";
  $("#eyebrow").textContent = pf.ageLabel;
  main().innerHTML = `
    <h2 class="headline">${pf.headline}</h2>
    <p class="lead">${pf.notice}</p>
    <div class="band-grid" id="bandGrid" role="listbox" aria-label="${pf.ageLabel}">
      ${catalog.bands
        .map(
          (b) =>
            `<button type="button" role="option" class="band-chip ${selected === b.id ? "is-on" : ""}" data-band="${b.id}" aria-selected="${selected === b.id}">${b.label}</button>`
        )
        .join("")}
    </div>
    <p class="legal-line">${pf.ageHelp}</p>
    <button type="button" class="btn primary block" id="saveProfile">${pf.save}</button>
    ${cur && !cur.look ? `<button type="button" class="btn ghost block" data-go="#/">${pf.cancel}</button>` : ""}
  `;
  let bandId = selected;
  main().querySelectorAll("[data-band]").forEach((b) =>
    b.addEventListener("click", () => {
      bandId = b.dataset.band;
      main().querySelectorAll("[data-band]").forEach((x) => {
        const on = x.dataset.band === bandId;
        x.classList.toggle("is-on", on);
        x.setAttribute("aria-selected", on ? "true" : "false");
      });
    })
  );
  $("#saveProfile").onclick = () => {
    if (!bandId) {
      $("#saveProfile").textContent = pf.ageError;
      return;
    }
    const band = catalog.bands.find((b) => b.id === bandId);
    const age = Math.round((band.min + Math.min(band.max, band.min + 9)) / 2);
    setProfile({ age, band: band.id, bandLabel: band.label });
    goHome();
  };
  bindGoes();
}

function renderConsent() {
  $("#eyebrow").textContent = "열기 전에";
  main().innerHTML = `
    <h2 class="headline">이 화면을 열까요?</h2>
    <p class="lead">내용은 이 기기에만 남습니다. 열면 나에 맞는 창구가 열립니다.</p>
    <button type="button" class="btn primary block" id="consentYes">열기</button>
    <button type="button" class="btn ghost block" id="consentLook">저장 없이 미리 보기</button>
    <button type="button" class="btn ghost block" id="consentNo">지금은 안 볼게요</button>
  `;
  $("#consentYes").onclick = () => {
    if (!isLookOnly()) localStorage.setItem(K.consent, "1");
    ensureDefaultProfile();
    track("consent_yes");
    goHome();
  };
  $("#consentLook").onclick = () => {
    track("consent_look");
    location.hash = "#/?from=child&look=1";
  };
  $("#consentNo").onclick = () => {
    track("consent_no");
    main().innerHTML = `
      <h2 class="headline">닫아 두었습니다</h2>
      <p class="lead">다시 보려면 아래를 누르시면 됩니다.</p>
      <button type="button" class="btn primary block" id="consentRetry">다시 열기</button>
      <button type="button" class="btn ghost block" id="consentLook2">저장 없이 미리 보기</button>
    `;
    $("#consentRetry").onclick = () => renderConsent();
    $("#consentLook2").onclick = () => {
      location.hash = "#/?from=child&look=1";
    };
  };
}

function renderHome() {
  const fromChild = parseRoute().params.get("from") === "child";
  if (fromChild && !isLookOnly() && localStorage.getItem(K.consent) !== "1") return renderConsent();
  if (needsMotive()) return renderMotive();
  if (needsOnboard()) return renderOnboard();
  if (!profile()) ensureDefaultProfile();

  const tastes = tasteList();
  if (!tastes.length && !isLookOnly()) return renderOnboard();

  const picks = todayGems();
  const done = doneMap();
  const doneToday = picks.filter((g) => done[g.id] === todayKey());
  const lastSave = isLookOnly() ? null : read(K.lastSave, null);
  const lastSaveOk =
    lastSave && lastSave.day === todayKey() && Array.isArray(lastSave.names) && lastSave.names.length;

  $("#eyebrow").textContent = isLookOnly()
    ? "미리보기 · 저장되지 않음"
    : fromChild
      ? "링크로 열림"
      : catalog.shell.eyebrow;

  const hero = picks[0];
  const alts = picks.slice(1);
  const heroHits = hero ? matchedNames(hero) : [];
  const heroDone = hero && done[hero.id] === todayKey();
  const heroMeta = hero
    ? [hero.place, hero.minutes ? `약 ${hero.minutes}분` : ""].filter(Boolean).join(" · ")
    : "";
  const heroNote = [
    hero && hero.feedsTaste === false ? "이 실천은 취향을 바꾸지 않습니다." : "",
    hero && hero.needAccess ? catalog.gem.needAccess : "",
  ]
    .filter(Boolean)
    .map((t) => `<p class="legal-line">${t}</p>`)
    .join("");

  const p = profile();
  const note = isLookOnly() ? "" : String(read(K.lifeNote, { text: "" }).text || "");
  const h = catalog.home;

  main().innerHTML = `
    ${isLookOnly() ? `<p class="banner">미리보기입니다. 적어 보셔도 저장되지 않습니다.</p>` : ""}
    ${lastSaveOk ? `<p class="toast-ok">좋아하는 것에 넣었습니다: ${lastSave.names.join(", ")}</p>` : ""}
    ${doneToday.length && !lastSaveOk ? `<p class="toast-ok">${h.doneToday}</p>` : ""}

    <p class="motive-line">${h.motiveLine}</p>
    <h2 class="headline">${h.headline}</h2>
    <p class="lead dash-lead">${h.dashLead}</p>

    <p class="section-label">${h.secMe}</p>
    <div class="dash-panel">
      <p class="hint">${p?.bandLabel || ""} · ${h.withTaste}</p>
      <div class="taste-chips">${tastes
        .slice(0, 10)
        .map((t) => `<span class="taste-chip">${t.name}</span>`)
        .join("")}</div>
      <div class="nav-row" style="margin-top:10px">
        <button type="button" class="btn ghost" data-go="#/onboard">${h.toTaste}</button>
        <button type="button" class="btn ghost" data-go="#/profile">${h.toProfile}</button>
      </div>
    </div>

    <p class="section-label">${h.secNote}</p>
    <div class="dash-panel">
      <p class="hint">${h.noteHint}</p>
      <label class="date-lab">${h.noteLabel}
        <textarea id="lifeNote" maxlength="280" rows="3" placeholder="${h.notePlaceholder}" ${isLookOnly() ? "disabled" : ""}>${note.replace(/</g, "&lt;")}</textarea>
      </label>
      ${isLookOnly() ? "" : `<button type="button" class="btn primary block" id="saveNote">${h.noteSave}</button>`}
    </div>

    <p class="section-label">${h.secToday}</p>
    <p class="hint">${h.stepHint}</p>
    <div class="cards">
      ${
        hero
          ? `<button type="button" class="card card-hero ${heroDone ? "is-done" : ""}" data-go="#/gem/${hero.id}">
          <div class="card-top">
            <p class="kicker">${hero.kind}${heroMeta ? ` · ${heroMeta}` : ""}</p>
            ${modeBadge(hero)}
          </div>
          <h3>${hero.title}</h3>
          <p>${hero.oneLiner}</p>
          ${heroHits.length ? `<p class="match">${heroHits.join(" · ")}</p>` : ""}
          ${heroNote}
          <div class="cta-row"><span>${heroDone ? "다시 보기" : h.open}</span></div>
        </button>`
          : `<p class="banner">지금은 붙잡을 한 걸음이 비어 있습니다. 취향을 더 고르면 채워집니다.</p>`
      }
    </div>

    ${
      alts.length
        ? `<p class="section-label">${h.secNext}</p>
        <div class="cards">${alts
          .map((g) => {
            const isDone = done[g.id] === todayKey();
            return `<button type="button" class="card card-alt ${isDone ? "is-done" : ""}" data-go="#/gem/${g.id}">
            <span class="alt-kind">${g.kind}</span>
            <span class="alt-title">${g.title}</span>
          </button>`;
          })
          .join("")}</div>`
        : ""
    }

    <p class="section-label">${h.secTalk}</p>
    <div class="dash-panel">
      <p class="hint">${h.talkHint}</p>
      <a class="btn ghost block" href="${h.talkMailto}">${h.talkCta}</a>
    </div>
  `;
  bindGoes();
  const saveNote = $("#saveNote");
  if (saveNote) {
    saveNote.onclick = () => {
      const text = ($("#lifeNote").value || "").trim().slice(0, 280);
      write(K.lifeNote, { text, t: new Date().toISOString() });
      track("life_note_save", { n: text.length });
      saveNote.textContent = h.noteSaved;
    };
  }
}

function addTaste(kind, name) {
  const n = String(name || "").trim();
  if (!n) return false;
  if (tasteList().some((t) => norm(t.name) === norm(n) && t.kind === kind)) return true;
  setTaste([{ id: `t_${Date.now()}`, kind, name: n, t: new Date().toISOString() }, ...tasteList()].slice(0, 40));
  track("taste_add", { kind });
  return true;
}

function renderTaste() {
  const tf = catalog.taste;
  const list = tasteList();
  const suggestions = [
    { kind: "writer", name: "한강" },
    { kind: "painter", name: "모네" },
    { kind: "musician", name: "콜트레인" },
    { kind: "director", name: "봉준호" },
    { kind: "musician", name: "바흐" },
    { kind: "director", name: "이창동" },
    { kind: "musician", name: "마일스" },
  ];
  $("#eyebrow").textContent = catalog.shell.taste;
  main().innerHTML = `
    <h2 class="headline">${tf.headline}</h2>
    <p class="lead">${tf.lead}</p>
    <div class="taste-chips suggest">
      ${suggestions.map((s) => `<button type="button" class="taste-chip btnish" data-quick="${s.kind}|${s.name}">${s.name}</button>`).join("")}
    </div>
    <p class="section-label">${tf.kindLabel}</p>
    <div class="stage-toggle" id="kindToggle">
      ${Object.entries(tf.kinds)
        .map(([id, label], i) => `<button type="button" data-k="${id}" class="${i === 0 ? "is-on" : ""}">${label}</button>`)
        .join("")}
    </div>
    <label class="date-lab">${tf.nameLabel}
      <input type="text" id="tasteName" placeholder="${tf.namePlaceholder}" maxlength="40" autocomplete="off" />
    </label>
    <button type="button" class="btn primary block" id="saveTaste">${tf.save}</button>
    <p class="section-label" style="margin-top:28px">${tf.listTitle}</p>
    ${
      list.length
        ? `<ul class="taste-list">${list
            .map(
              (t) => `<li>
              <div><span class="kicker">${tf.kinds[t.kind] || t.kind}</span><strong>${t.name}</strong></div>
              <button type="button" class="text-btn" data-del="${t.id}">${tf.remove}</button>
            </li>`
            )
            .join("")}</ul>`
        : `<p class="legal-line">${tf.empty}</p>`
    }
    <button type="button" class="btn ghost block" data-go="#/">${tf.back}</button>
  `;
  let kind = "musician";
  main().querySelectorAll("[data-k]").forEach((b) =>
    b.addEventListener("click", () => {
      kind = b.dataset.k;
      main().querySelectorAll("[data-k]").forEach((x) => x.classList.toggle("is-on", x.dataset.k === kind));
    })
  );
  main().querySelectorAll("[data-quick]").forEach((b) =>
    b.addEventListener("click", () => {
      const [k, n] = b.dataset.quick.split("|");
      addTaste(k, n);
      renderTaste();
    })
  );
  $("#saveTaste").onclick = () => {
    const name = ($("#tasteName").value || "").trim();
    if (!addTaste(kind, name)) {
      $("#saveTaste").textContent = tf.needName;
      return;
    }
    renderTaste();
  };
  main().querySelectorAll("[data-del]").forEach((b) =>
    b.addEventListener("click", () => {
      setTaste(tasteList().filter((t) => t.id !== b.dataset.del));
      track("taste_del");
      renderTaste();
    })
  );
  bindGoes();
}

function stepKey(id) {
  return `${id}:${todayKey()}`;
}

function renderGem(id) {
  const g = gems.items.find((x) => x.id === id);
  if (!g) return go("#/");
  const hits = matchedNames(g);
  const meta = [g.place, g.minutes ? `${g.minutes}분` : ""].filter(Boolean).join(" · ");
  const done = doneMap();
  const isDone = done[g.id] === todayKey();
  const stepsDone = isLookOnly() ? {} : read(K.step, {});
  const doneSet = new Set(stepsDone[stepKey(id)] || []);
  const reflects = isLookOnly() ? {} : read(K.reflect, {});
  const savedReflect = reflects[stepKey(id)] || "";
  const hasExternal = g.urlKey && allowlist.urls[g.urlKey];
  const cap = g.capture || null;
  const doneBlock = isDone
    ? `<p class="toast-ok">${catalog.gem.killEmpty}</p>
       <button type="button" class="btn ghost block" id="undoGem">${catalog.gem.undo}</button>`
    : `<button type="button" class="btn primary block" id="doneGem">${catalog.gem.done}</button>`;

  $("#eyebrow").textContent = g.kind;
  main().innerHTML = `
    <button type="button" class="text-btn back" data-go="#/">← ${catalog.gem.back}</button>
    <div class="gem-head">
      <div class="card-top">
        <p class="kicker">${g.kind}</p>
        ${modeBadge(g)}
      </div>
      <h2 class="headline gem-title">${g.title}</h2>
      <p class="lead">${g.oneLiner}</p>
      ${meta ? `<p class="meta">${meta}</p>` : ""}
    </div>

    <section class="panel">
      <p class="panel-label">${hits.length ? catalog.gem.matched : catalog.gem.general}</p>
      <p>${g.whyBest}</p>
      ${hits.length ? `<p class="match">${hits.join(" · ")}</p>` : ""}
      ${g.needAccess ? `<p class="legal-line">${catalog.gem.needAccess}</p>` : ""}
    </section>

    ${
      cap
        ? `<section class="panel">
            <p class="panel-label">${catalog.gem.capture}</p>
            <p class="legal-line">${catalog.gem.captureHint}</p>
            <label class="date-lab">${cap.label}
              <input type="text" id="captureIn" maxlength="40" placeholder="${cap.placeholder || ""}" autocomplete="off" />
            </label>
            <p class="legal-line" id="captureErr" hidden>${catalog.gem.captureNeed}</p>
          </section>`
        : ""
    }

    ${doneBlock}

    ${
      g.timer
        ? `<section class="timer-box" id="timerBox">
            <p class="panel-label">타이머 ${g.timer}분</p>
            <p class="timer-display" id="timerDisp">${String(g.timer).padStart(2, "0")}:00</p>
            <button type="button" class="btn primary block" id="timerStart">시작</button>
          </section>`
        : ""
    }

    <section class="panel">
      <p class="panel-label">${catalog.gem.steps}</p>
      <ol class="step-list" id="stepList">
        ${(g.steps || [])
          .map(
            (s, i) => `<li class="${doneSet.has(i) ? "is-on" : ""}">
            <button type="button" class="step-check" data-step="${i}" aria-pressed="${doneSet.has(i)}">
              <span class="step-num">${i + 1}</span>
              <span class="step-body"><strong>${s.t}</strong><span>${s.d}</span></span>
            </button>
          </li>`
          )
          .join("")}
      </ol>
    </section>

    ${
      g.reflect
        ? `<section class="panel">
            <label class="date-lab">${catalog.gem.reflect}
              <textarea id="reflectIn" rows="2" maxlength="120" placeholder="${g.reflect}">${savedReflect}</textarea>
            </label>
          </section>`
        : ""
    }

    ${
      hasExternal
        ? `<div class="external-slot">
            <p class="legal-line">${g.externalWhy || catalog.gem.externalHint}</p>
            <button type="button" class="btn ghost block" id="openGem">${allowlist.urls[g.urlKey].label} · ${catalog.gem.external}</button>
          </div>`
        : ""
    }
  `;

  main().querySelectorAll("[data-step]").forEach((b) =>
    b.addEventListener("click", () => {
      const i = Number(b.dataset.step);
      const map = read(K.step, {});
      const key = stepKey(id);
      const set = new Set(map[key] || []);
      if (set.has(i)) set.delete(i);
      else set.add(i);
      map[key] = [...set];
      write(K.step, map);
      track("step_toggle", { id, i });
      renderGem(id);
    })
  );

  const reflectIn = $("#reflectIn");
  if (reflectIn) {
    reflectIn.addEventListener("change", () => {
      const map = read(K.reflect, {});
      map[stepKey(id)] = reflectIn.value.trim().slice(0, 120);
      write(K.reflect, map);
    });
  }

  const open = $("#openGem");
  if (open) open.onclick = () => openLink(g.urlKey);

  const doneBtn = $("#doneGem");
  if (doneBtn) {
    doneBtn.onclick = () => {
      const captureIn = $("#captureIn");
      const captured = captureIn ? (captureIn.value || "").trim() : "";
      const savedNames = [];
      if (cap) {
        if (cap.required && !captured) {
          const err = $("#captureErr");
          if (err) err.hidden = false;
          if (captureIn) captureIn.focus();
          return;
        }
        if (cap.alsoAdd) {
          addTaste(cap.kind || "other", cap.alsoAdd);
          savedNames.push(cap.alsoAdd);
        }
        if (captured) {
          addTaste(cap.kind || "other", captured);
          if (!savedNames.includes(captured)) savedNames.push(captured);
        }
        track("taste_capture", { id: g.id, named: !!captured });
      }
      if (reflectIn) {
        const map = read(K.reflect, {});
        map[stepKey(id)] = reflectIn.value.trim().slice(0, 120);
        write(K.reflect, map);
      }
      if (savedNames.length) {
        write(K.lastSave, { day: todayKey(), names: savedNames, gem: g.id });
      }
      const d = read(K.doneGems, {});
      d[g.id] = todayKey();
      write(K.doneGems, d);
      track("gem_done", { id: g.id, saved: savedNames });
      go("#/");
    };
  }

  const undo = $("#undoGem");
  if (undo) {
    undo.onclick = () => {
      const d = read(K.doneGems, {});
      delete d[g.id];
      write(K.doneGems, d);
      track("gem_undo", { id: g.id });
      renderGem(id);
    };
  }

  const start = $("#timerStart");
  if (start && g.timer) {
    start.onclick = () => {
      if (timerHandle) clearInterval(timerHandle);
      let left = g.timer * 60;
      const disp = $("#timerDisp");
      start.disabled = true;
      start.textContent = "진행 중";
      track("timer_start", { id: g.id });
      timerHandle = setInterval(() => {
        left -= 1;
        const m = Math.floor(left / 60);
        const s = left % 60;
        if (disp) disp.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
        if (left <= 0) {
          clearInterval(timerHandle);
          timerHandle = null;
          if (disp) disp.textContent = "00:00";
          start.disabled = false;
          start.textContent = "다시";
          track("timer_done", { id: g.id });
        }
      }, 1000);
    };
  }

  bindGoes();
}

function renderSend() {
  const sc = {
    title: "보내기",
    lead: "아래 문장을 복사해 직접 보내세요. 대신 보내 드리거나, 열어 보셨는지 확인하지 않습니다.",
    message:
      "당일권 — My Life as a Day Pass.\n유한한 하루를 보람 있고 즐겁게. 좋아하는 것을 고르면 창구가 열립니다.\n\n{{URL}}",
    watchout: "만 19세 미만에게는 보내지 마세요. 열어 보셨는지 묻지 마세요.",
    copyMessage: "문장 복사",
    copyLink: "링크만 복사",
    preview: "미리 보기",
    copiedMessage: "복사했습니다",
    copiedLink: "링크를 복사했습니다",
  };
  const url = `${baseUrl()}#/?from=child`;
  const msg = sc.message.replace("{{URL}}", url);
  $("#eyebrow").textContent = sc.title;
  main().innerHTML = `
    <p class="legal-line">${sc.watchout}</p>
    <h2 class="headline">${sc.title}</h2>
    <p class="lead">${sc.lead}</p>
    <div class="share-sheet"><pre class="kakao">${msg}</pre></div>
    <div class="check-list">
      <label><input type="checkbox" id="adultOk" /> 받는 분은 만 19세 이상입니다</label>
    </div>
    <p class="legal-line" id="adultHint" hidden>체크 후에 복사할 수 있습니다</p>
    <button type="button" class="btn primary block" id="copyMsg">${sc.copyMessage}</button>
    <button type="button" class="btn ghost block" id="copyUrl">${sc.copyLink}</button>
    <button type="button" class="btn ghost block" data-go="#/?from=child&look=1">${sc.preview}</button>
  `;
  const needAdult = () => {
    if ($("#adultOk").checked) return true;
    $("#adultHint").hidden = false;
    return false;
  };
  const copyText = async (text, btn, ok) => {
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = ok;
      return true;
    } catch {
      btn.textContent = "길게 눌러 복사";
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
  const n = catalog.notice;
  const mail =
    "mailto:publicw@gmail.com?subject=" +
    encodeURIComponent("[당일권] 수정 요청") +
    "&body=" +
    encodeURIComponent(
      "고치고 싶은 화면/문장:\n\n기대하는 결과:\n\n기기(휴대폰/PC)와 브라우저:\n"
    );
  $("#eyebrow").textContent = n.title;
  main().innerHTML = `
    <h2 class="headline">${n.title}</h2>
    <ul class="bullets">${n.items.map((x) => `<li>${x}</li>`).join("")}</ul>
    <p class="legal-line">${n.footer}</p>
    <section class="panel" style="margin-top:20px">
      <p class="panel-label">${n.feedbackTitle}</p>
      <p>${n.feedbackLead}</p>
      <p class="legal-line" style="margin-top:10px">${n.feedbackHint}</p>
      <a class="btn primary block" href="${mail}" style="text-align:center;text-decoration:none;margin-top:12px;line-height:var(--touch)">${n.feedbackMail}</a>
    </section>
    <button type="button" class="btn ghost block" data-go="#/">창구로</button>
  `;
  bindGoes();
}

function route() {
  if (!catalog || !allowlist || !gems || !picksData) return;
  syncChrome();
  const r = parseRoute();
  if (r.name !== "onboard") clearOnboardDock();
  if (r.name === "send") return renderSend();
  if (r.name === "disclaimer") return renderDisclaimer();
  if (r.name === "profile") return renderProfile();
  if (r.name === "taste") return renderTaste();
  if (r.name === "motive") return renderMotive();
  if (r.name === "onboard") return renderOnboard();
  if (r.name === "reveal") return renderReveal();
  if (r.name === "gem") return renderGem(r.id);
  return renderHome();
}

async function boot() {
  bindDlg();
  [allowlist, catalog, gems, picksData] = await Promise.all([
    load("data/allowlist.json"),
    load("data/catalog.json"),
    load("data/gems.json"),
    load("data/picks.json"),
  ]);
  $("#btnSend").onclick = () => go("#/send");
  $("#btnDisclaimer").onclick = () => go("#/disclaimer");
  $("#btnTaste").onclick = () => {
    if (needsMotive()) return go("#/motive");
    go(needsOnboard() ? "#/onboard" : "#/taste");
  };
  if (!localStorage.getItem(K.seen)) {
    localStorage.setItem(K.seen, "1");
    track("open");
  } else track("reopen");
  window.addEventListener("hashchange", route);
  if (!location.hash || location.hash === "#" || location.hash === "#/") {
    if (needsMotive()) {
      location.hash = isLookOnly() ? "#/motive?look=1&from=child" : "#/motive";
      return;
    }
  }
  route();
}

boot().catch((e) => {
  main().innerHTML = `<p>불러오지 못했습니다.<br/><small>${e}</small></p>`;
});
