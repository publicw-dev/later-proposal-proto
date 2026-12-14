const K = {
  events: "lp5_events",
  seen: "lp5_seen",
  consent: "lp5_consent",
  profile: "lp5_profile",
  taste: "lp5_taste",
  doneGems: "lp5_done_gems",
};

let allowlist = null;
let catalog = null;
let gems = null;
let pendingHref = null;
let pendingDisc = null;

const $ = (s, el = document) => el.querySelector(s);
const main = () => $("#main");
const ASSET_V = "r15";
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

function track(id, extra = {}) {
  const ev = read(K.events, []);
  ev.push({ t: new Date().toISOString(), id, ...extra });
  write(K.events, ev.slice(-200));
}

function profile() {
  if (isLookOnly()) {
    return { age: 55, band: "a50", bandLabel: "50대", look: true };
  }
  return read(K.profile, null);
}

function setProfile(p) {
  write(K.profile, p);
  track("profile_set", { age: p.age, band: p.band });
}

function bandForAge(age) {
  return catalog.bands.find((b) => age >= b.min && age <= b.max) || catalog.bands.at(-1);
}

function tasteList() {
  return read(K.taste, []);
}

function setTaste(list) {
  write(K.taste, list);
}

function daySeed() {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function tasteBlob() {
  return tasteList()
    .map((t) => `${t.kind} ${t.name}`)
    .join(" ")
    .toLowerCase();
}

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\s+/g, "");
}

function scoreGem(gem, band) {
  if (!gem.ages.includes(band)) return -1;
  const tastes = tasteList();
  const done = read(K.doneGems, {});
  const today = new Date().toISOString().slice(0, 10);
  let s = gem.effort === "low" ? 1.2 : 1;
  if (done[gem.id] === today) s -= 3;

  if (!tastes.length) {
    return s + (gem.effort === "low" ? 1 : 0.3);
  }

  for (const t of tastes) {
    const name = norm(t.name);
    if (!name) continue;
    if (norm(gem.title).includes(name) || (gem.tags || []).some((tag) => norm(tag).includes(name) || name.includes(norm(tag)))) {
      s += 8;
    }
    const kindMap = {
      musician: ["재즈", "클래식", "민요", "음악", "뮤지션"],
      painter: ["화가", "그림", "미술", "인상파", "현대미술", "빛"],
      director: ["감독", "영화", "상영", "한국영화"],
      writer: ["작가", "문학", "소설", "시"],
      other: [],
    };
    for (const tip of kindMap[t.kind] || []) {
      if ((gem.tags || []).some((tag) => tag.includes(tip)) || gem.kind === "듣기" && tip === "음악") {
        s += 1.5;
      }
    }
  }
  return s;
}

function matchedNames(gem) {
  const hits = [];
  for (const t of tasteList()) {
    const name = norm(t.name);
    if (!name) continue;
    if (norm(gem.title).includes(name) || (gem.tags || []).some((tag) => norm(tag).includes(name) || name.includes(norm(tag)))) {
      hits.push(t.name);
    }
  }
  return [...new Set(hits)];
}

function todayGems() {
  const p = profile();
  if (!p || !gems) return [];
  const scored = gems.items
    .map((g) => ({ g, s: scoreGem(g, p.band) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.g.id.localeCompare(b.g.id));
  const strong = scored.filter((x) => x.s >= 6);
  const pool = (strong.length >= 2 ? strong : scored).slice(0, 10);
  if (!pool.length) return [];
  const rot = Math.abs(daySeed() + Number(p.age || 0) + tasteList().length * 3) % pool.length;
  const rotated = pool.slice(rot).concat(pool.slice(0, rot));
  const out = [];
  const kinds = new Set();
  for (const x of rotated) {
    if (out.length >= 3) break;
    if (kinds.has(x.g.kind) && out.length < 2) continue;
    out.push(x.g);
    kinds.add(x.g.kind);
  }
  while (out.length < Math.min(3, rotated.length)) {
    const next = rotated.find((x) => !out.includes(x.g));
    if (!next) break;
    out.push(next.g);
  }
  return out;
}

function todayLabel() {
  const d = new Date();
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

function parseRoute() {
  const raw = (location.hash || "#/").replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  const parts = path.split("/").filter(Boolean);
  const params = new URLSearchParams(qs || "");
  if (parts[0] === "send") return { name: "send", params };
  if (parts[0] === "disclaimer") return { name: "disclaimer", params };
  if (parts[0] === "profile") return { name: "profile", params };
  if (parts[0] === "taste") return { name: "taste", params };
  if (parts[0] === "gem" && parts[1]) return { name: "gem", id: parts[1], params };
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
    pendingDisc = null;
  });
}

function openLink(urlKey) {
  const u = allowlist.urls[urlKey];
  if (!u) return;
  pendingHref = u.href;
  const disc =
    allowlist.disclaimers["문화"] ||
    allowlist.disclaimers["예약"] ||
    allowlist.note;
  $("#dlgTitle").textContent = allowlist.dialog.title;
  $("#dlgText").textContent = disc;
  $("#dlgOk").textContent = allowlist.dialog.ok;
  $("#dlgCancel").textContent = allowlist.dialog.cancel;
  $("#dlg").showModal();
}

function syncChrome() {
  $(".brand").textContent = catalog.shell.brand;
  $("#btnSend").textContent = catalog.shell.send;
  $("#btnDisclaimer").textContent = catalog.shell.notice;
  $("#btnTaste").textContent = catalog.shell.taste;
  document.title = catalog.shell.brand;
  const fromChild = parseRoute().params.get("from") === "child";
  $("#btnSend").hidden = fromChild || isLookOnly();
}

function baseUrl() {
  return `${location.origin}${location.pathname.replace(/index\.html$/, "")}`;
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
    <button type="button" class="btn primary block" id="saveProfile">${pf.save}</button>
    ${cur && !cur.look ? `<button type="button" class="btn ghost block" data-go="#/">${pf.cancel}</button>` : ""}
  `;
  const ageIn = $("#ageIn");
  const clamp = (n) => Math.min(catalog.rules.ageMax, Math.max(catalog.rules.ageMin, n));
  $("#ageDown").onclick = () => {
    const base = Number(ageIn.value);
    ageIn.value = clamp((Number.isFinite(base) ? base : 55) - 1);
  };
  $("#ageUp").onclick = () => {
    const base = Number(ageIn.value);
    ageIn.value = clamp((Number.isFinite(base) ? base : 55) + 1);
  };
  $("#saveProfile").onclick = () => {
    const n = Number(ageIn.value);
    if (!Number.isFinite(n) || n < catalog.rules.ageMin || n > catalog.rules.ageMax) {
      $("#saveProfile").textContent = pf.ageError;
      return;
    }
    const band = bandForAge(n);
    setProfile({ age: n, band: band.id, bandLabel: band.label });
    go("#/");
  };
  bindGoes();
}

function renderConsent() {
  $("#eyebrow").textContent = "열기 전에";
  main().innerHTML = `
    <p class="headline">이 화면을 열어 볼까요?</p>
    <p class="banner">${ladderConsent()}</p>
    <button type="button" class="btn primary block" id="consentYes">열어 볼게요</button>
    <button type="button" class="btn ghost block" id="consentNo">지금은 안 볼게요</button>
  `;
  $("#consentYes").onclick = () => {
    if (!isLookOnly()) localStorage.setItem(K.consent, "1");
    track("consent_yes");
    route();
  };
  $("#consentNo").onclick = () => {
    track("consent_no");
    main().innerHTML = `<p class="headline">닫아 두었습니다.</p>`;
  };
}

function ladderConsent() {
  return "이 화면은 여신 분의 기기에만 적힙니다. 열어 보시면 오늘 엄선부터 볼 수 있어요.";
}

function renderHome() {
  const fromChild = parseRoute().params.get("from") === "child";
  if (fromChild && !isLookOnly() && localStorage.getItem(K.consent) !== "1") return renderConsent();
  if (!profile()) return renderProfile();

  const p = profile();
  const tastes = tasteList();
  const picks = todayGems();
  $("#eyebrow").textContent = isLookOnly()
    ? "미리 보기 · 저장되지 않아요"
    : fromChild
      ? "가족이 보내신 화면"
      : `${todayLabel()} · ${p.bandLabel}`;

  const tasteLine = tastes.length
    ? `<div class="taste-chips">${tastes
        .slice(0, 6)
        .map((t) => `<span class="taste-chip">${t.name}</span>`)
        .join("")}${tastes.length > 6 ? `<span class="taste-chip">+${tastes.length - 6}</span>` : ""}</div>
       <p class="legal-line">${catalog.home.withTaste}</p>`
    : `<p class="banner soft">${catalog.home.emptyTaste}<br/><button type="button" class="linkish" data-go="#/taste">좋아하는 이름 하나 남기기</button></p>`;

  main().innerHTML = `
    <p class="date-line">${todayLabel()}의 표</p>
    <p class="headline">${catalog.home.kicker}</p>
    ${isLookOnly() ? `<p class="banner">미리 보기입니다. 적어 보셔도 저장되지 않아요.</p>` : ""}
    ${tasteLine}
    <div class="cards">
      ${picks
        .map((g, i) => {
          const hits = matchedNames(g);
          const meta = [g.place, g.minutes ? `약 ${g.minutes}분` : ""].filter(Boolean).join(" · ");
          return `
        <button type="button" class="card ${i === 0 ? "card-hero" : ""}" data-go="#/gem/${g.id}">
          <p class="kicker">${g.kind}${i === 0 ? " · 오늘의 표" : ""}</p>
          <h2>${g.title}</h2>
          <p>${g.oneLiner}</p>
          ${meta ? `<p class="meta">${meta}</p>` : ""}
          ${hits.length ? `<p class="match">취향: ${hits.join(", ")}</p>` : ""}
          <div class="cta-row"><span>${catalog.home.open}</span><span>${catalog.home.why}</span></div>
        </button>`;
        })
        .join("")}
    </div>
    <div class="nav-row">
      <button type="button" class="btn primary" data-go="#/taste">${catalog.home.toTaste}</button>
      <button type="button" class="btn ghost" data-go="#/profile">${catalog.home.toProfile}</button>
    </div>
  `;
  bindGoes();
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
    { kind: "painter", name: "모네" },
    { kind: "musician", name: "콜트레인" },
    { kind: "director", name: "봉준호" },
    { kind: "musician", name: "바흐" },
    { kind: "director", name: "이창동" },
    { kind: "writer", name: "시" },
  ];
  $("#eyebrow").textContent = catalog.shell.taste;
  main().innerHTML = `
    <p class="headline">${tf.headline}</p>
    <p class="lead">${tf.lead}</p>
    <p class="kicker" style="font-weight:700;color:var(--muted)">빠른 메모</p>
    <div class="taste-chips suggest">
      ${suggestions.map((s) => `<button type="button" class="taste-chip btnish" data-quick="${s.kind}|${s.name}">${s.name}</button>`).join("")}
    </div>
    <p class="kicker" style="margin-top:18px;font-weight:700;color:var(--muted)">${tf.kindLabel}</p>
    <div class="stage-toggle" id="kindToggle">
      ${Object.entries(tf.kinds)
        .map(([id, label], i) => `<button type="button" data-k="${id}" class="${i === 0 ? "is-on" : ""}">${label}</button>`)
        .join("")}
    </div>
    <label class="date-lab">${tf.nameLabel}
      <input type="text" id="tasteName" placeholder="${tf.namePlaceholder}" maxlength="40" />
    </label>
    <button type="button" class="btn primary block" id="saveTaste">${tf.save}</button>
    <p class="headline" style="margin-top:28px;font-size:1.2rem">${tf.listTitle}</p>
    ${
      list.length
        ? `<div class="cards">${list
            .map(
              (t) => `<div class="step">
              <p class="kicker">${tf.kinds[t.kind] || t.kind}</p>
              <h2>${t.name}</h2>
              <button type="button" class="btn ghost block" data-del="${t.id}">${tf.remove}</button>
            </div>`
            )
            .join("")}</div>`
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

function renderGem(id) {
  const g = gems.items.find((x) => x.id === id);
  if (!g) return go("#/");
  const hits = matchedNames(g);
  const meta = [g.place, g.minutes ? `약 ${g.minutes}분` : ""].filter(Boolean).join(" · ");
  $("#eyebrow").textContent = g.kind;
  main().innerHTML = `
    <button type="button" class="btn ghost" data-go="#/">${catalog.gem.back}</button>
    <p class="headline" style="margin-top:12px">${g.title}</p>
    <p class="lead">${g.oneLiner}</p>
    ${meta ? `<p class="meta big">${meta}</p>` : ""}
    <section class="today-strip">
      <strong>${hits.length ? catalog.gem.matched : catalog.gem.general}</strong>
      <p>${g.whyBest}</p>
      ${hits.length ? `<p class="match" style="margin-top:10px">${hits.join(" · ")}</p>` : ""}
    </section>
    ${
      g.urlKey && allowlist.urls[g.urlKey]
        ? `<button type="button" class="btn primary block" id="openGem">${allowlist.urls[g.urlKey].label}</button>`
        : ""
    }
    <button type="button" class="btn ghost block" id="doneGem">${catalog.gem.done}</button>
  `;
  const open = $("#openGem");
  if (open) open.onclick = () => openLink(g.urlKey);
  $("#doneGem").onclick = () => {
    const done = read(K.doneGems, {});
    done[g.id] = new Date().toISOString().slice(0, 10);
    write(K.doneGems, done);
    track("gem_done", { id: g.id });
    go("#/");
  };
  bindGoes();
}

function renderSend() {
  const sc = {
    title: "짧게 나누기",
    lead: "원하시면 이 문장만 보내세요. 대신 보내거나, 열었는지 확인하지 마세요.",
    message:
      "어머니, 안녕하세요.\n당일권이에요. 좋아하는 뮤지션·화가·감독만 가끔 적어 두시면,\n오늘은 그에 맞는 좋은 것만 골라 드려요.\n\n{{URL}}",
    watchout: "열람 확인·재촉·대신 예약은 하지 마세요. 만 19세 미만에게는 보내지 마세요.",
    copyMessage: "문장 복사",
    copyLink: "링크만 복사",
    preview: "미리 보기",
    copiedMessage: "복사했어요",
    copiedLink: "링크를 복사했어요",
  };
  const url = `${baseUrl()}#/?from=child`;
  const msg = sc.message.replace("{{URL}}", url);
  $("#eyebrow").textContent = sc.title;
  main().innerHTML = `
    <p class="legal-line">${sc.watchout}</p>
    <p class="headline">${sc.title}</p>
    <p class="lead">${sc.lead}</p>
    <div class="share-sheet"><pre class="kakao">${msg}</pre></div>
    <div class="check-list" style="margin:14px 0 4px">
      <label><input type="checkbox" id="adultOk" /> 받는 분은 만 19세 이상입니다.</label>
    </div>
    <p class="legal-line" id="adultHint" hidden>위에 체크하신 뒤에 복사할 수 있어요.</p>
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
    <button type="button" class="btn ghost block" data-go="#/">오늘 표로</button>
  `;
  bindGoes();
}

function route() {
  if (!catalog || !allowlist || !gems) return;
  syncChrome();
  const r = parseRoute();
  if (r.name === "send") return renderSend();
  if (r.name === "disclaimer") return renderDisclaimer();
  if (r.name === "profile") return renderProfile();
  if (r.name === "taste") return renderTaste();
  if (r.name === "gem") return renderGem(r.id);
  return renderHome();
}

async function boot() {
  bindDlg();
  [allowlist, catalog, gems] = await Promise.all([
    load("data/allowlist.json"),
    load("data/catalog.json"),
    load("data/gems.json"),
  ]);
  $("#btnSend").onclick = () => go("#/send");
  $("#btnDisclaimer").onclick = () => go("#/disclaimer");
  $("#btnTaste").onclick = () => go("#/taste");
  if (!localStorage.getItem(K.seen)) {
    localStorage.setItem(K.seen, "1");
    track("open");
  } else track("reopen");
  window.addEventListener("hashchange", route);
  route();
}

boot().catch((e) => {
  main().innerHTML = `<p>화면을 불러오지 못했어요.<br/><small>${e}</small></p>`;
});
