const K = {
  done: "lp3_done",
  notes: "lp3_notes",
  dates: "lp3_dates",
  checks: "lp3_checks",
  events: "lp3_events",
  seen: "lp3_seen",
  consent: "lp3_consent",
  profile: "lp3_profile",
};

let ladder = null;
let allowlist = null;
let catalog = null;
let pendingHref = null;

const $ = (s, el = document) => el.querySelector(s);
const main = () => $("#main");
const load = (p) =>
  fetch(p).then((r) => {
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

function profile() {
  return read(K.profile, null);
}
function setProfile(p) {
  write(K.profile, p);
  track("profile_set", { age: p.age, gender: p.gender, band: p.band });
}

function bandForAge(age) {
  return catalog.bands.find((b) => age >= b.min && age <= b.max) || catalog.bands[catalog.bands.length - 1];
}

function oneLiner(cardId, bandId, gender) {
  const block = catalog.copy[cardId] || {};
  const byBand = block[bandId] || {};
  if (gender && gender !== "unset" && byBand[gender]) return byBand[gender];
  if (byBand.default) return byBand.default;
  return block.default || catalog.cards[cardId]?.title || "";
}

function homeCards() {
  const p = profile();
  if (!p) return [];
  const ids = catalog.mix[p.band] || ["F", "B", "D"];
  return ids.map((id) => ({
    ...catalog.cards[id],
    oneLiner: oneLiner(id, p.band, p.gender),
  }));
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
  if (step.kind === "note") {
    const text = (notesMap()[step.id] || "").trim();
    if (!text) return false;
    if (step.needsDate && !datesMap()[step.id]) return false;
    return !!done[step.id];
  }
  return !!done[step.id];
}

function unlockBooking(step) {
  if (step.kind !== "booking") return true;
  const need = step.unlockAfter || [];
  const byId = Object.fromEntries(ladder.steps.map((s) => [s.id, s]));
  return need.every((id) => isStepDone(byId[id]));
}

function ladderProgress() {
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
  if (parts[0] === "profile") return { name: "profile", params };
  if (parts[0] === "ladder") return { name: "ladder", params };
  if (parts[0] === "card" && parts[1]) return { name: "card", id: parts[1], params };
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

function renderProfile() {
  const cur = profile() || { age: "", gender: "unset" };
  $("#eyebrow").textContent = "나 · 맞춤 입력";
  main().innerHTML = `
    <p class="headline">나이와 성별</p>
    <p class="banner">${catalog.profileNotice}</p>
    <label class="date-lab">만 나이
      <input type="number" id="ageIn" min="${catalog.rules.ageMin}" max="${catalog.rules.ageMax}" value="${cur.age || ""}" placeholder="예: 57" />
    </label>
    <p class="legal-line">중년/장년 라벨 대신, 숫자로 맞춰 제안합니다. 기대여명은 계산하지 않습니다.</p>
    <p class="kicker" style="margin-top:14px">성별 (선택 · 기본: 밝히지 않음)</p>
    <div class="stage-toggle" id="genderToggle">
      ${[
        ["unset", "밝히지 않음"],
        ["female", "여성"],
        ["male", "남성"],
        ["other", "기타"],
      ]
        .map(
          ([id, label]) =>
            `<button type="button" data-g="${id}" class="${(cur.gender || "unset") === id ? "is-on" : ""}">${label}</button>`
        )
        .join("")}
    </div>
    <button type="button" class="btn primary block" id="saveProfile">이 나이로 제안 보기</button>
    <button type="button" class="btn ghost block" data-go="#/">취소</button>
  `;
  let gender = cur.gender || "unset";
  main().querySelectorAll("[data-g]").forEach((b) =>
    b.addEventListener("click", () => {
      gender = b.dataset.g;
      main().querySelectorAll("[data-g]").forEach((x) => x.classList.toggle("is-on", x.dataset.g === gender));
    })
  );
  $("#saveProfile").onclick = () => {
    const age = Number($("#ageIn").value);
    if (!Number.isFinite(age) || age < catalog.rules.ageMin || age > catalog.rules.ageMax) {
      $("#saveProfile").textContent = `${catalog.rules.ageMin}–${catalog.rules.ageMax} 사이를 입력`;
      return;
    }
    const band = bandForAge(age);
    setProfile({ age, gender, band: band.id, bandLabel: band.label });
    go("#/");
  };
  bindGoes();
}

function renderConsent() {
  $("#eyebrow").textContent = "열기 전 확인";
  main().innerHTML = `
    <p class="headline">이 칸을 열까요?</p>
    <p class="banner">${ladder.consentBlock}</p>
    <button type="button" class="btn primary block" id="consentYes">내가 진행합니다</button>
    <button type="button" class="btn ghost block" id="consentNo">지금은 열지 않음</button>
  `;
  $("#consentYes").onclick = () => {
    localStorage.setItem(K.consent, "1");
    track("consent_yes");
    route();
  };
  $("#consentNo").onclick = () => {
    track("consent_no");
    main().innerHTML = `<p class="headline">닫았습니다.</p><p class="lead">보낸 사람에게 알림이 가지 않습니다.</p>`;
  };
}

function renderHome() {
  const fromChild = parseRoute().params.get("from") === "child";
  if (fromChild && localStorage.getItem(K.consent) !== "1") return renderConsent();

  const p = profile();
  if (!p) return renderProfile();

  const cards = homeCards();
  const pr = ladderProgress();
  const headline = catalog.headlines[p.band] || ladder.parentHeadline;

  $("#eyebrow").textContent = fromChild
    ? "가족이 보낸 화면 · 이 기기에만 저장"
    : `맞춤 · ${p.bandLabel} · 만 ${p.age}세`;

  main().innerHTML = `
    <p class="legal-line">${ladder.parentSub}</p>
    ${fromChild ? `<p class="banner">${ladder.fromChildBanner}</p>` : ""}
    <p class="headline">${headline}</p>
    <p class="legal-line">성별: ${
      { unset: "밝히지 않음", female: "여성", male: "남성", other: "기타" }[p.gender] || "밝히지 않음"
    } · <button type="button" class="linkish" data-go="#/profile">나이·성별 바꾸기</button></p>
    <div class="cards">
      ${cards
        .map((c) => {
          const extra = c.opensLadder ? `${pr.n}/${pr.total} 칸` : "열기";
          return `<button type="button" class="card" data-go="${
            c.opensLadder ? "#/ladder" : `#/card/${c.id}`
          }">
            <p class="kicker">제안 ${c.id}</p>
            <h2>${c.title}</h2>
            <p>${c.oneLiner}</p>
            <div class="cta-row"><span>${c.cta}</span><span>${extra}</span></div>
          </button>`;
        })
        .join("")}
    </div>
    <div class="nav-row">
      <button type="button" class="btn ghost" data-go="#/send">자녀용 보내기</button>
      <button type="button" class="btn ghost" data-go="#/profile">나이·성별</button>
    </div>
  `;
  bindGoes();
}

function simpleCardSteps(cardId) {
  const map = {
    B: [
      { id: "b1", kind: "checks", title: "이번 주 움직임", body: "처방 아님.", checks: [
        { id: "b1a", label: "걷기 또는 가벼운 움직임 20분" },
        { id: "b1b", label: "스트레칭 5분" },
      ], link: { urlKey: "yt_stretch", disclaimer: "운동", label: "참고 영상 (외부)" } },
    ],
    C: [
      { id: "c1", kind: "checks", title: "습관 하나", body: "진단·식단 처방 아님.", checks: [
        { id: "c1a", label: "물 한 잔을 식사 전에" },
        { id: "c1b", label: "야식 대신 차 한 잔 실험 1회" },
      ] },
    ],
    D: [
      { id: "d1", kind: "note", title: "사람", body: "이름만.", needsDate: false },
      { id: "d2", kind: "checks", title: "닿기", body: "전화·메시지·만남 중 하나.", checks: [
        { id: "d2a", label: "연락하거나 만남" },
      ] },
    ],
    E: [
      { id: "e1", kind: "note", title: "하고 싶은 것", body: "이번 계절 한 줄.", needsDate: false },
      { id: "e2", kind: "linkonly", title: "참고", body: "체험·여가 정보는 외부.", link: { urlKey: "korea_travel", disclaimer: "예약", label: "여가·여행 정보 (외부)" } },
    ],
  };
  return map[cardId] || [];
}

function renderCard(cardId) {
  const p = profile();
  if (!p) return go("#/profile");
  const meta = catalog.cards[cardId];
  if (!meta) return go("#/");
  const line = oneLiner(cardId, p.band, p.gender);
  const steps = simpleCardSteps(cardId);
  $("#eyebrow").textContent = meta.title;
  main().innerHTML = `
    <button type="button" class="btn ghost" data-go="#/">← 홈</button>
    <p class="headline" style="margin-top:12px">${meta.title}</p>
    <p class="lead">${line}</p>
    <div class="steps" id="steps"></div>
  `;
  const root = $("#steps");
  steps.forEach((step, i) => {
    const el = document.createElement("article");
    el.className = `step ${isSimpleDone(step) ? "is-done" : ""}`;
    el.innerHTML = simpleStepHtml(step, i);
    root.appendChild(el);
  });
  wireSimpleSteps(steps);
  bindGoes();
}

function isSimpleDone(step) {
  if (step.kind === "checks") {
    const ch = checksMap();
    return (step.checks || []).every((c) => ch[c.id]);
  }
  if (step.kind === "note") return !!(notesMap()[step.id] || "").trim() && !!doneMap()[step.id];
  if (step.kind === "linkonly") return !!doneMap()[step.id];
  return !!doneMap()[step.id];
}

function simpleStepHtml(step, i) {
  const notes = notesMap();
  const checks = checksMap();
  let body = `<p class="kicker">칸 ${i + 1}</p><h2>${step.title}</h2><p class="lead">${step.body}</p>`;
  if (step.kind === "note") {
    body += `<textarea data-note="${step.id}" placeholder="한 줄">${notes[step.id] || ""}</textarea>
      <button type="button" class="btn primary block" data-complete="${step.id}">저장</button>`;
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
    body += `<button type="button" class="btn primary block" data-complete="${step.id}">살펴봄으로 표시</button>`;
  }
  return body;
}

function wireSimpleSteps(steps) {
  main().querySelectorAll("[data-link]").forEach((b) =>
    b.addEventListener("click", () => openExt(b.dataset.link, b.dataset.disc))
  );
  main().querySelectorAll("[data-complete]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.complete;
      const step = steps.find((s) => s.id === id);
      if (step?.kind === "note") {
        const ta = main().querySelector(`[data-note="${id}"]`);
        const text = (ta?.value || "").trim();
        if (!text) {
          b.textContent = "한 줄을 적어 주세요";
          return;
        }
        const n = notesMap();
        n[id] = text;
        write(K.notes, n);
      }
      const done = doneMap();
      done[id] = true;
      write(K.done, done);
      track("ladder_step_done", { step: id, card: "simple" });
      const cardId = parseRoute().id;
      renderCard(cardId);
    })
  );
  main().querySelectorAll("[data-check]").forEach((el) =>
    el.addEventListener("change", () => {
      const ch = checksMap();
      if (el.checked) ch[el.dataset.check] = true;
      else delete ch[el.dataset.check];
      write(K.checks, ch);
      const parentId = el.dataset.parent;
      const step = steps.find((s) => s.id === parentId);
      const done = doneMap();
      if (step && isSimpleDone(step)) {
        done[parentId] = true;
        track("ladder_step_done", { step: parentId, card: "simple" });
      } else delete done[parentId];
      write(K.done, done);
      renderCard(parseRoute().id);
    })
  );
}

function renderLadder() {
  if (!profile()) return go("#/profile");
  const pr = ladderProgress();
  $("#eyebrow").textContent = "여행 · 나들이 사다리";
  main().innerHTML = `
    <button type="button" class="btn ghost" data-go="#/">← 홈</button>
    <p class="headline" style="margin-top:12px">${ladder.parentHeadline}</p>
    <div class="preview"><h3>진행 ${pr.n}/${pr.total}</h3><div class="bar"><span style="width:${pr.pct}%"></span></div></div>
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
  let body = `<p class="kicker">칸 ${i + 1}</p><h2>${step.title}</h2><p class="lead">${step.body}</p>`;
  if (locked) {
    body += `<p class="lock">앞 칸을 먼저 채워 주세요.</p>`;
    return body;
  }
  if (step.kind === "note") {
    body += `<textarea data-note="${step.id}" placeholder="한 줄">${notes[step.id] || ""}</textarea>`;
    if (step.needsDate) {
      body += `<label class="date-lab">${step.dateLabel || "기한"}
        <input type="month" data-date="${step.id}" value="${dates[step.id] || ""}" /></label>`;
    }
    body += `<button type="button" class="btn primary block" data-complete="${step.id}">이 칸 저장</button>`;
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
    body += `<button type="button" class="btn primary block" data-complete="${step.id}">검색해 봄으로 표시</button>`;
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
          b.textContent = "한 줄을 적어 주세요";
          return;
        }
        if (step.needsDate && !(dateEl && dateEl.value)) {
          b.textContent = "기한(월)을 선택해 주세요";
          return;
        }
        const n = notesMap();
        n[id] = text;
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
      renderLadder();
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
      const done = doneMap();
      if (step && isStepDone(step)) {
        done[parentId] = true;
        track("ladder_step_done", { step: parentId });
      } else delete done[parentId];
      write(K.done, done);
      renderLadder();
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
    <p class="lead">부모가 열면 <b>부모 본인</b>이 나이·성별을 넣습니다. 자녀가 대신 넣지 마세요.</p>
    <div class="share-sheet"><pre class="kakao" id="msgBox">${msg}</pre></div>
    <button type="button" class="btn primary block" id="copyMsg">카톡 문장 복사</button>
    <button type="button" class="btn ghost block" id="copyUrl">링크만 복사</button>
    <button type="button" class="btn ghost block" data-go="#/?from=child">내 폰에서 부모 화면 미리보기</button>
  `;
  $("#copyMsg").onclick = async () => {
    await navigator.clipboard.writeText(msg);
    track("send_copy", { kind: "message" });
    $("#copyMsg").textContent = "복사됨";
  };
  $("#copyUrl").onclick = async () => {
    await navigator.clipboard.writeText(url);
    track("send_copy", { kind: "url" });
    $("#copyUrl").textContent = "링크 복사됨";
  };
  bindGoes();
}

function renderDisclaimer() {
  const ev = read(K.events, []).slice(-12).reverse();
  main().innerHTML = `
    <p class="headline">고지</p>
    <p class="banner">${catalog.profileNotice}</p>
    <ul class="bullets">
      <li>의료·영양·운동 처방 / 투자 / 법률 확정 아님</li>
      <li>사망일·잔여 수명·살날·기대여명 계산 없음</li>
      <li>성별은 역할·돌봄·수명 단정에 쓰지 않음</li>
      <li>예약·결제는 외부 · 감시 회신 경로 없음</li>
    </ul>
    <div class="events">${ev.length ? ev.map((e) => e.id).join(" · ") : "사건 없음"}</div>
    <button type="button" class="btn ghost block" data-go="#/">← 홈</button>
  `;
  bindGoes();
}

function bindGoes() {
  main().querySelectorAll("[data-go]").forEach((b) =>
    b.addEventListener("click", () => go(b.dataset.go))
  );
}

function route() {
  if (!ladder || !catalog || !allowlist) return;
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
  $("#btnSend").onclick = () => go("#/send");
  $("#btnDisclaimer").onclick = () => go("#/disclaimer");
  [ladder, allowlist, catalog] = await Promise.all([
    load("data/ladder.json"),
    load("data/allowlist.json"),
    load("data/catalog.json"),
  ]);
  if (!localStorage.getItem(K.seen)) {
    localStorage.setItem(K.seen, "1");
    track("open");
  } else track("reopen");
  window.addEventListener("hashchange", route);
  route();
}

boot().catch((e) => {
  main().innerHTML = `<p>데이터 로드 실패.<br/><small>${e}</small></p>`;
});
