/* Task by Task: one script for every page. Data comes only from site/data/*.json. */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = (v, d = 0) => (v == null ? "–" : (v * 100).toFixed(d) + "%");
  const cache = {};
  const get = (f) => (cache[f] ||= fetch("data/" + f, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); }));
  const page = document.body.dataset.page;

  const TYPE_TEXT = {
    "AI can take over much of it": "AI could do most of this job's tasks by 2030, and people already tend to hand this kind of work to AI to finish rather than work through it together.",
    "AI works alongside": "AI could do most of the tasks by 2030, but people mostly work with it rather than hand off, or much of the job rests on human contact. Expect the job to change more than it shrinks.",
    "Hands-on, later change": "Much of this job is hands-on. Software AI changes the paperwork; the core work waits on robotics, which this model does not forecast.",
    "AI changes part of it": "AI could do less than 70% of this job's tasks by 2030 in the central case, and less than 40% of the job is hands-on. Read the task list for which parts change.",
  };
  const KIND = { information: "Information work", "human-led": "Needs people or judgement: AI assists, capped at half", physical: "Hands-on: held at today's level" };
  const KSHORT = { information: "Information work", "human-led": "People and judgement", physical: "Hands-on" };
  const SKILL = { 1: 4, 2: 4, 3: 3, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2, 9: 1 };
  // AGI-limit verdict (build.py agi_bucket: <15% of work stays human, 15-40%, 40%+ while robots lag)
  const VERDICT = {
    "Title at risk": { k: "fade", word: "Fades", icon: "↘", def: "Under 15% of the work stays human" },
    "Smaller human core": { k: "shift", word: "Transforms", icon: "↻", def: "15% to 40% of the work stays human" },
    "Stays mostly human": { k: "hold", word: "Holds", icon: "■", def: "40% or more of the work stays human" },
  };
  const verdict = (o) => VERDICT[o.agi.bucket];
  const vtag = (o) => { const v = verdict(o); return `<span class="vtag v-${v.k}"><span aria-hidden="true">${v.icon}</span> ${v.word}</span>`; };
  const FAMOUS = ["4222", "4110", "4132", "4311", "2411", "2512", "2611", "2631", "3322", "2431", "2221", "2341", "2635", "1120", "5120", "8332", "7411", "9112", "5321", "6111"];
  function fth(occ) {
    const by = { fade: [], shift: [], hold: [] };
    occ.occupations.forEach((o) => by[verdict(o).k].push(o));
    const N = occ.occupations.length;
    return Object.values(VERDICT).map((v) => {
      const list = by[v.k], ex = FAMOUS.map((c) => list.find((o) => o.isco === c)).filter(Boolean).slice(0, 3);
      return `<div class="fth-col v-${v.k}"><p class="fth-word"><span aria-hidden="true">${v.icon}</span> ${v.word}</p>
        <p class="fth-n"><b>${list.length}</b> of ${N} jobs</p>
        <span class="fth-bar" aria-hidden="true"><i style="width:${(list.length / N * 100).toFixed(1)}%"></i></span>
        <p class="small">${v.def} at the AGI limit, while robots lag.</p>
        <p class="small fth-ex">${ex.map((o) => `<a href="index.html#${o.isco}">${esc(o.title)}</a>`).join(", ")}</p></div>`;
    }).join("");
  }

  /* ---------------- the journey: your job -> new jobs -> your route ---------------- */
  const state = (() => { const g = (k) => { try { return localStorage.getItem("tbt." + k); } catch (e) { return null; } }; return { job: g("job"), role: g("role"), typed: g("typed") }; })();
  let J = null;
  function setState(k, v) {
    state[k] = v || null;
    try { v ? localStorage.setItem("tbt." + k, v) : localStorage.removeItem("tbt." + k); } catch (e) { /* private mode */ }
    drawJourney();
  }
  const routeHref = (role, job) => "profile.html" + (role || job ? "#" + [role && "role=" + role, job && "job=" + job].filter(Boolean).join("&") : "");
  function drawJourney() {
    const el = $("#journey"); if (!el || !J) return;
    const o = state.job && J.byCode[state.job], r = state.role && J.roleBy[state.role];
    const here = { home: 1, roles: 2, profile: 3 }[page];
    const step = (n, href, label, val) => `<li${n === here ? ' aria-current="step"' : ""}><a href="${href}"><span class="jn">${n}</span><span class="jt"><span class="jl">${label}</span><span class="jv">${esc(val)}</span></span></a></li>`;
    el.innerHTML = `<ol>${step(1, o ? "index.html#" + o.isco : "index.html", "Your job", o ? (state.typed || o.title) : "Pick your job")}${step(2, "roles.html", "The new jobs", r ? r.name : `${J.n} roles growing around AI`)}${step(3, routeHref(r && r.slug, o && o.isco), "Your route", o && r ? "From here to there" : r ? "Add your job" : "Pick a role")}</ol>`;
  }
  async function initJourney(byCode) {
    if (!$("#journey")) return;
    const R = await get("roles.json");
    J = { byCode, roleBy: Object.fromEntries(R.roles.map((r) => [r.slug, r])), n: R.roles.length };
    if (state.job && !byCode[state.job]) state.job = null;
    if (state.role && !J.roleBy[state.role]) state.role = null;
    drawJourney();
  }

  function deep(o, path) { return path.split(".").reduce((a, k) => (a == null ? a : a[k]), o); }
  function fmtV(v, f) {
    if (v == null) return "–";
    if (f === "h") return v >= 60 ? (v / 60).toFixed(1) + " hours" : v.toFixed(0) + " minutes";
    if (f === "pct") return pct(v);
    if (f === "year") return String(v);
    if (typeof v === "number") return f ? v.toFixed(+f) : (Number.isInteger(v) ? v.toLocaleString("en") : v.toFixed(3));
    return v;
  }

  async function fillCommon() {
    const [occ, val] = await Promise.all([get("occupations.json"), get("validation.json")]);
    $$("[data-meta]").forEach((el) => { el.textContent = occ.meta[el.dataset.meta]; });
    $$("[data-v]").forEach((el) => { el.textContent = fmtV(deep(val, el.dataset.v), el.dataset.fmt); });
    return { occ, val };
  }

  /* ---------------- timeline chart (drawn at the width it is shown, so text stays legible on phones) ---------------- */
  function timeline(o, meta, width) {
    const W = Math.max(300, Math.round(width || 560)), H = W < 520 ? 230 : 270, L = 44, R = 18, T = 20, B = 32;
    const yrs = [2024, ...meta.years];
    const x = (y) => L + ((y - 2024) / (2035 - 2024)) * (W - L - R);
    const y = (v) => T + (1 - v) * (H - T - B);
    const series = (s) => yrs.map((yr) => [yr, yr === 2024 ? o.ilo_mean : o.exposure[s][String(yr)]]);
    const c = series("central"), lo = series("slower"), hi = series("faster");
    const line = (pts) => pts.map((p, i) => (i ? "L" : "M") + x(p[0]).toFixed(1) + "," + y(p[1]).toFixed(1)).join("");
    const band = line(hi) + lo.slice().reverse().map((p) => "L" + x(p[0]).toFixed(1) + "," + y(p[1]).toFixed(1)).join("") + "Z";
    let g = "";
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => { g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`; });
    let ax = [0, 0.5, 1].map((v) => `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join("");
    ax += [2024, 2026, 2028, 2030, 2035].map((yr) => `<text x="${x(yr)}" y="${H - 8}" text-anchor="middle">${yr}</text>`).join("");
    const ox = x(2025.75), oy = o.aei_observed != null ? y(o.aei_observed) : 0;
    const obs = o.aei_observed != null ? `<circle cx="${ox}" cy="${oy}" r="5.5" fill="#172033" stroke="#fff" stroke-width="2"/><text class="lab halo" x="${ox + 10}" y="${oy + (o.aei_observed > 0.9 ? 16 : 4)}">used today ${pct(o.aei_observed)}</text>` : "";
    const dots = c.map((p) => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="4" fill="#2a4fd6" stroke="#fff" stroke-width="2"/>`).join("");
    const hits = yrs.map((yr, i) => `<rect data-i="${i}" x="${x(yr) - 18}" y="${T}" width="36" height="${H - T - B}" fill="transparent"/>`).join("");
    const last = c[c.length - 1];
    return {
      svg: `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Share of ${esc(o.title)} tasks AI could do, 2024 to 2035, three speeds; values in the table">
        <g class="grid">${g}</g><g class="axis">${ax}</g>
        <path d="${band}" fill="#dfe6fb"/>
        <line class="base" x1="${L}" x2="${W - R}" y1="${y(0.5)}" y2="${y(0.5)}" stroke-dasharray="3 4"/>
        <text class="lab halo" x="${W - R}" y="${y(0.5) + (c[c.length - 1][1] < 0.5 ? -7 : 16)}" text-anchor="end">half the tasks</text>
        <path d="${line(c)}" fill="none" stroke="#2a4fd6" stroke-width="2.5"/>
        ${dots}${obs}
        <text class="lab halo strong" x="${x(last[0]) - 4}" y="${y(last[1]) - 12}" text-anchor="end">2035: ${pct(last[1])}</text>
        <g class="hits">${hits}</g></svg>`,
      tipFor: (i) => {
        const yr = yrs[i];
        if (yr === 2024) return `End of 2024 (ILO score): ${pct(o.ilo_mean)}`;
        const k = String(yr);
        return `${yr}: ${pct(o.exposure.central[k])} central · range ${pct(o.exposure.slower[k])}–${pct(o.exposure.faster[k])}`;
      },
      xs: yrs.map(x), W,
    };
  }

  function attachTip(container, chart) {
    const tip = document.createElement("div"); tip.className = "tip"; tip.hidden = true;
    container.style.position = "relative"; container.appendChild(tip);
    const svg = $("svg", container);
    $$(".hits rect", container).forEach((r) => {
      const show = () => {
        const i = +r.dataset.i, box = svg.getBoundingClientRect(), cb = container.getBoundingClientRect();
        tip.textContent = chart.tipFor(i); tip.hidden = false;
        tip.style.left = (box.left - cb.left + (chart.xs[i] / chart.W) * box.width) + "px";
        tip.style.top = (box.top - cb.top + 18) + "px";
      };
      r.addEventListener("mouseenter", show); r.addEventListener("mouseleave", () => (tip.hidden = true));
      r.setAttribute("tabindex", "0"); r.addEventListener("focus", show); r.addEventListener("blur", () => (tip.hidden = true));
    });
  }

  /* ---------------- job result: the answer first, then the numbers, then detail ---------------- */
  function renderJob(o, meta, byCode, R) {
    const v = verdict(o), e = o.exposure, H = o.agi.human_left, HR = o.agi.human_left_robots;
    const why = {
      fade: `At the AGI limit only ${pct(H)} of this job's work stays with people, so the job title itself is at risk. The work still gets done, mostly by AI.`,
      shift: `At the AGI limit ${pct(H)} of this job's work stays with people. The title survives with a smaller human core, built around the tasks AI reaches last, below.`,
      hold: `At the AGI limit ${pct(H)} of this job's work stays with people, mostly ${o.phys_share >= o.human_share ? "hands-on work that waits on robots" : "work that rests on people and judgement"}.`,
    }[v.k];
    const robots = H - HR >= 0.05 ? ` If robots catch up, that falls to ${pct(HR)}.` : "";
    // Close call: would classing one task differently change the verdict? (same AGI rule as build.py)
    const agiP = (t, kind) => kind === "physical" ? t.s : kind === "human-led" ? Math.max(t.s, 0.5) : 1;
    const bucketOf = (h) => h < 0.15 ? "Title at risk" : h < 0.4 ? "Smaller human core" : "Stays mostly human";
    const base = o.tasks.reduce((a, t) => a + agiP(t, t.kind), 0);
    const flips = o.tasks.filter((t) => t.kind !== "physical").map((t) => {
      const to = t.kind === "human-led" ? "information" : "human-led";
      const h = 1 - (base - agiP(t, t.kind) + agiP(t, to)) / o.tasks.length;
      return { t, to, h, b: bucketOf(h) };
    }).filter((f) => f.b !== o.agi.bucket).sort((a, b) => Math.abs(a.h - H) - Math.abs(b.h - H));
    const close = flips.length ? (() => { const f = flips[0], nv = VERDICT[f.b];
      return `<p class="v-close"><b>Close call.</b> This verdict rests on how one task is classed. If “${esc(f.t.t)}” counted as ${f.to === "information" ? "information work AI can take on" : "work led by people"} instead of ${f.t.kind === "human-led" ? "work led by people" : "information work"}, ${pct(f.h)} would stay human and the job would ${nv.word === "Fades" ? "fade" : nv.word === "Holds" ? "hold" : "transform"} instead.</p>`; })() : "";
    const rng = (y) => `${pct(e.slower[y])}–${pct(e.faster[y])}`;
    const kn = [
      ["AI could do now", pct(e.central["2026"]), `of this job's task work at the end of 2026. Range ${rng("2026")} across three speeds of AI progress.`],
      ["By 2030", pct(e.central["2030"]), `of the task work, central speed. Range ${rng("2030")}.`],
      ["Used today", pct(o.aei_observed), o.aei_observed == null ? "No matching US occupation, so no usage data." : "of the job's task time is already covered by work-related Claude use (US, Aug and Nov 2025)."],
      ["Stays human", pct(H), "of the work at the AGI limit, when AI can do every information task and robots still lag."],
    ].map(([l, n, m], i) => `<div class="kn-i${i === 3 ? " kn-agi" : ""}"><dt>${l}</dt><dd><span class="kn-v">${n}</span><span class="kn-m">${m}</span></dd></div>`).join("");
    const yrs = ["2026", "2028", "2030", "2035"];
    const yrows = yrs.map((y) => `<tr><th scope="row">${y}</th><td class="n"><b>${pct(e.central[y])}</b></td><td class="n">${rng(y)}</td></tr>`).join("")
      + `<tr class="yt-agi"><th scope="row">At the AGI limit</th><td class="n"><b>${pct(1 - H)}</b></td><td class="n">${pct(H)} stays human</td></tr>`;
    const goes = o.tasks.filter((t) => t.p["2030"] >= 0.5).sort((a, b) => b.p["2030"] - a.p["2030"]).slice(0, 4);
    const stays = o.tasks.filter((t) => !goes.includes(t)).sort((a, b) => a.p["2035"] - b.p["2035"]).slice(0, 4);
    const goesL = goes.length ? `<ul class="tl2">${goes.map((t) => `<li><span class="tt">${esc(t.t)}</span><span class="tp">AI ${pct(t.p["2030"])} by 2030</span></li>`).join("")}</ul>` : `<p class="small">No task of this job crosses half by 2030 in the central case.</p>`;
    const staysL = stays.length ? `<ul class="tl2">${stays.map((t) => `<li class="k-${t.kind}"><span class="tt">${esc(t.t)}</span><span class="tp"><span class="kdot" aria-hidden="true"></span>${KSHORT[t.kind]} · AI ${pct(t.p["2035"])} by 2035</span></li>`).join("")}</ul>` : `<p class="small">Every listed task crosses half by 2030. What stays is overseeing and signing off the work: the human core above.</p>`;
    const scope = (o.scope || []).map((x) => `<li><a href="${routeHref(x.slug, o.isco)}"><b>${esc(x.name)}</b><span class="gb">${x.published ? "People have moved from this job into it" : `Close: ranks ${x.rank} of 427 by tasks`}${x.signal === "early" ? " · early signal" : ""}</span></a></li>`).join("");
    const mv = o.moves.filter((m) => byCode[m.isco] && (m.similarity >= 0.24 || (m.similarity >= 0.15 && m.isco.slice(0, 2) === o.isco.slice(0, 2)))).slice(0, 4);
    const moves = mv.map((m) => `<li><a href="#${m.isco}" data-go="${m.isco}"><b>${esc(m.title)}</b><span class="gb">${vtag(byCode[m.isco])} AI ${pct(m.e2030)} by 2030${m.wef_growing ? " · employers expect growth" : ""}</span></a></li>`).join("");
    const det = detail(o, meta);
    const usB = usBlock(o, meta);
    $("#result").innerHTML = `
      <article class="jcard v-${v.k}" aria-labelledby="jv-title">
        <p class="jv-code">${esc(o.submajor)} <span class="muted">(ISCO-08 ${o.isco})</span></p>
        <h1 class="jv-title" id="jv-title">${esc(o.title)}</h1>
        <p class="jv-verdict"><span class="jv-word"><span aria-hidden="true">${v.icon}</span> ${v.word}</span><span class="jv-def">${v.def} at the AGI limit</span></p>
        <p class="jv-why">${why}${robots}</p>
        <dl class="kn">${kn}</dl>
        <div class="jv-foot">
          <p class="jv-2030"><b>Between now and 2030.</b> ${TYPE_TEXT[o.typology]}</p>
          ${close}
          <p class="jv-lim">The AGI limit is this model's end point, not a date: AI does every information task, work led by people stays at least half human, and hands-on work waits for robots. <a href="agi.html">The AGI economy</a></p>
        </div>
      </article>
      <section class="jsec yy" aria-labelledby="yy-h">
        <h2 id="yy-h">Year by year</h2>
        <p class="sub">${det.crossTxt}</p>
        <div class="yy-grid">
          <figure class="chart" id="tl"><figcaption class="legend"><span><i class="sw"></i>Central speed</span><span><i class="sw band"></i>Slower to faster</span>${o.aei_observed != null ? '<span><i class="sw dot"></i>Used today</span>' : ""}</figcaption></figure>
          <table class="yt"><caption>Share of the task work AI could do, by year-end</caption><thead><tr><th scope="col">Year</th><th scope="col" class="n">Central</th><th scope="col" class="n">Slower to faster</th></tr></thead><tbody>${yrows}</tbody></table>
        </div>
      </section>
      <section class="jsec tk" aria-labelledby="tk-h">
        <h2 id="tk-h">Task by task</h2>
        <p class="sub">The ${o.n_tasks} tasks the ILO lists for this job, each scored on its own.</p>
        <div class="gs">
          <div><h3>What AI takes first</h3><p class="gs-sub">Tasks AI could do at least half of by 2030.</p>${goesL}</div>
          <div><h3>What AI reaches last</h3><p class="gs-sub">The tasks with the lowest AI share by 2035: the core that stays longest with people.</p>${staysL}</div>
        </div>
        <details class="more"><summary>All ${o.n_tasks} tasks, now and by 2030</summary>${det.tasks}</details>
      </section>
      <section class="jsec go" aria-labelledby="go-h">
        <h2 id="go-h">Where you could go</h2>
        <div class="go2">
          <div><h3>New AI roles close to this job</h3>${scope ? `<ul class="golist">${scope}</ul>` : `<p class="small">No new AI role sits close to this job's tasks. <a href="roles.html">Browse all ${R.roles.length} new roles</a> for one worth a bigger step.</p>`}</div>
          <div><h3>Nearby jobs with less AI exposure</h3>${moves ? `<ul class="golist">${moves}</ul>` : `<p class="small">None with clearly similar tasks and lower exposure. The better bet is the part of this job that stays with you, above.</p>`}</div>
        </div>
        <p class="next"><a class="btn" href="roles.html">Step 2: see the new jobs and how close you are</a> <a class="small" href="${routeHref(state.role, o.isco)}">or go straight to your route</a></p>
      </section>
      ${usB}
      <details class="more method"><summary>How this is worked out, and what employers expect</summary>${det.html}</details>`;
    const tl = $("#tl"), ch = timeline(o, meta, tl.clientWidth);
    tl.insertAdjacentHTML("afterbegin", ch.svg);
    attachTip(tl, ch);
    $$("[data-go]", $("#result")).forEach((a) => a.addEventListener("click", (ev) => { ev.preventDefault(); $("#q").value = byCode[a.dataset.go].title; show(a.dataset.go, byCode, meta, true, R); }));
  }

  /* US labour-market facts from BLS (Employment Projections 2025-35); see src/ajo/us_bls.py */
  const num = (n) => n.toLocaleString("en-US");
  const money = (n) => n == null ? "not published" : "$" + num(n);
  const sgn = (g) => (g > 0 ? "+" : g < 0 ? "−" : "") + Math.abs(g).toFixed(1) + "%";
  function usBlock(o, meta) {
    const u = o.us, M = meta.us_bls;
    const src = `Source: <a href="${M.url}">BLS Employment Projections ${M.period.replace("-", "–")}</a> (jobs ${M.jobs_year}; pay is the May ${M.pay_year} median from BLS wage statistics), matched to this job through the BLS ISCO-08 to SOC crosswalk. US figures only.`;
    if (!u || !u.match) return `<section class="jsec us" aria-labelledby="us-h"><h2 id="us-h">In the US</h2><p class="sub">Jobs, pay and outlook from the US Bureau of Labor Statistics (BLS) for the matching US occupation.</p>
      <p class="small"><b>No close US match.</b> ${esc(u ? u.why : "")}</p><p class="small muted">${src}</p></section>`;
    const many = u.occs.length > 1;
    const occs = u.occs.map((x) => `<li>${x.url ? `<a href="${x.url}">${esc(x.title)}</a>` : `${esc(x.title)} <span class="muted">(no Handbook profile)</span>`}<span class="muted"> · ${num(x.jobs)} jobs · ${money(x.pay)} · ${sgn(x.growth)}</span></li>`).join("");
    return `<section class="jsec us" aria-labelledby="us-h"><h2 id="us-h">In the US</h2><p class="sub">Jobs, pay and outlook from the US Bureau of Labor Statistics (BLS) for the matching US occupation.</p>
      <dl class="us-f">
        <div><dt>US jobs, ${M.jobs_year}</dt><dd>${num(u.jobs)}</dd></div>
        <div><dt>Median pay, May ${M.pay_year}</dt><dd>${money(u.pay)}<span class="small"> a year</span></dd></div>
        <div><dt>Projected change, ${M.period.replace("-", "–")}</dt><dd>${sgn(u.growth)} <span class="small">${esc(u.outlook.toLowerCase())}</span></dd></div>
        <div><dt>Typical entry education</dt><dd class="us-edu">${esc(u.edu)}</dd></div>
      </dl>
      <p class="small">${many ? `Matched US occupations, largest first:` : `Matched US occupation:`}</p><ul class="us-o small">${occs}</ul>
      <p class="small muted">${u.match === "partial" ? "These US occupations also map to other jobs on this site, so the figures describe a wider group than this job. " : ""}${u.n_left_out ? `${u.n_left_out} more US occupation${u.n_left_out > 1 ? "s map" : " maps"} here but ${u.n_left_out > 1 ? "are" : "is"} shared with other jobs or ${u.n_left_out > 1 ? "are 'all other' groups" : "is an 'all other' group"}, so ${u.n_left_out > 1 ? "they are" : "it is"} left out. ` : ""}${many ? `Jobs and change are totals across the ${u.occs.length} occupations; pay is their job-weighted median of medians, an approximation; entry education is that of the largest. ` : ""}The change word uses the BLS scale for ${M.period.replace("-", "–")}. ${src}</p>
    </section>`;
  }

  function detail(o, meta) {
    const cross = o.cross50.central;
    const crossTxt = cross == null ? "AI does not reach half of this job's tasks by 2045 in any of the three speeds, mostly because so much of it is hands-on."
      : cross <= 2025 ? "AI could already do at least half of this job's tasks."
      : `AI could do half of this job's tasks by about ${cross} (central speed; ${o.cross50.faster ?? "after 2045"} if faster, ${o.cross50.slower ?? "after 2045"} if slower).`;
    const tasks = o.tasks.map((t) => `<li class="k-${t.kind}"><div><span class="tt">${esc(t.t)}</span><span class="kind"><span class="kdot" aria-hidden="true"></span>${KIND[t.kind]}</span></div>
      <div><div class="bar" aria-hidden="true"><i class="fut" style="width:${(t.p["2030"] * 100).toFixed(0)}%"></i><i class="now" style="left:${(t.p["2026"] * 100).toFixed(0)}%"></i></div>
      <div class="barv">${pct(t.p["2026"])} now · <b>${pct(t.p["2030"])}</b> by 2030</div></div></li>`).join("");
    const wef = o.wef.length ? `<div class="chips">${o.wef.map((w) => `<span class="chip ${w.direction}">${esc(w.role)}: employers expect it to ${w.direction === "growing" ? "grow" : "shrink"}</span>`).join("")}</div>`
      : `<p class="small">Not among the roles WEF employers singled out as growing or shrinking fastest.</p>`;
    return { crossTxt,
      tasks: `<p class="legend tk-key"><span><i class="sw k-information"></i>Coloured bar: share AI could do by 2030 (central)</span><span><i class="sw tick"></i>Dark mark: share now</span></p>
      <ul class="tasks">${tasks}</ul>
      <p class="small muted">Sorted by how soon AI can do the task. ${pct(o.human_share)} of the tasks are led by people (AI assists, capped at half) and ${pct(o.phys_share)} are hands-on (held at today's level).</p>`,
      html: `
      <div class="grid2">
        <div><h3>What employers expect</h3>${wef}</div>
        <div><h3>After AGI, in detail</h3><p class="small">People still do about <b>${pct(o.agi.human_left)}</b> of this job while robots lag, and <b>${pct(o.agi.human_left_robots)}</b> once robots catch up. <a href="agi.html">The AGI economy</a>.</p></div>
      </div>
      <p class="small">${o.n_tasks} ILO tasks · ${pct(o.human_share)} human-led · ${pct(o.phys_share)} hands-on${o.n_soc ? ` · usage from ${o.n_soc} matched US occupation${o.n_soc > 1 ? "s" : ""}` : ""}. Each task's ILO score (generative AI models at the end of 2024) is moved forward with measured AI progress; the job's share is the average over its tasks. <a href="method.html">How this is worked out</a>.</p>` };
  }

  function show(code, byCode, meta, scroll, R) {
    const o = byCode[code]; if (!o) return;
    document.documentElement.classList.add("has-job");
    renderJob(o, meta, byCode, R);
    $("#overview").hidden = true;
    const typed = $("#q").value.trim();
    setState("job", code); setState("typed", typed && typed.toLowerCase() !== o.title.toLowerCase() ? typed : null);
    if (location.hash !== "#" + code) history.replaceState(null, "", "#" + code);
    document.title = `${o.title} | Task by Task`;
    if (scroll) $("#result").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  async function home() {
    const { occ } = await fillCommon();
    const byCode = Object.fromEntries(occ.occupations.map((o) => [o.isco, o]));
    const meta = occ.meta;
    const R = await get("roles.json");
    await initJourney(byCode);
    $("#fth").innerHTML = fth(occ);
    $$("[data-nroles]").forEach((el) => { el.textContent = R.roles.length; });
    const go = (c, scroll) => show(c, byCode, meta, scroll, R);
    const picks = [["2411", "Accountant"], ["2512", "Software developer"], ["2221", "Nurse"], ["2611", "Lawyer"], ["4222", "Call-centre agent"], ["2341", "Primary teacher"], ["8332", "Truck driver"], ["7411", "Electrician"]];
    $("#picks").insertAdjacentHTML("beforeend", picks.map(([c, l]) => `<button type="button" data-c="${c}">${l}</button>`).join(""));
    $$("#picks button").forEach((b) => b.addEventListener("click", () => { $("#q").value = b.textContent; $("#suggest").innerHTML = ""; go(b.dataset.c, true); }));
    const titles = await get("search.json");
    jobSearch($("#q"), $("#suggest"), titles, byCode, (c) => go(c, true));
    const fromHash = () => { const h = location.hash.slice(1).replace(/^job=/, ""); return byCode[h] ? h : null; };
    const start = fromHash() || state.job;
    if (start) { $("#q").value = (!fromHash() && state.typed) || byCode[start].title; go(start, false); }
    else document.documentElement.classList.remove("has-job"); // a deep link to an unknown code falls back to the home view
    window.addEventListener("hashchange", () => { const c = fromHash(); if (c && c !== state.job) { $("#q").value = byCode[c].title; go(c, true); } });
  }

  /* ---------------- sortable table helper ---------------- */
  function table(el, cols, rows, initial) {
    let key = initial.key, dir = initial.dir;
    const head = `<tr>${cols.map((c) => `<th class="${c.n ? "n" : ""}" aria-sort="none"><button type="button" data-k="${c.k}">${c.label}</button></th>`).join("")}</tr>`;
    $("thead", el).innerHTML = head;
    const draw = (data) => {
      const sorted = data.slice().sort((a, b) => { const x = a[key], y = b[key]; if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * dir; });
      $("tbody", el).innerHTML = sorted.map((r) => `<tr>${cols.map((c) => `<td class="${c.n ? "n" : ""}" data-l="${esc(c.label)}">${c.f ? c.f(r) : esc(r[c.k])}</td>`).join("")}</tr>`).join("");
      $$("th", el).forEach((th, i) => th.setAttribute("aria-sort", cols[i].k === key ? (dir > 0 ? "ascending" : "descending") : "none"));
    };
    let current = rows;
    $$("th button", el).forEach((b) => b.addEventListener("click", () => { if (key === b.dataset.k) dir = -dir; else { key = b.dataset.k; dir = -1; } draw(current); }));
    draw(rows);
    return (data) => { current = data; draw(data); };
  }
  // phones show each table row as a small card: every cell carries its column heading
  function labelCells(root = document) {
    $$("table.data", root).forEach((t) => { const hs = $$("thead th", t).map((th) => th.textContent.trim());
      $$("tbody tr", t).forEach((tr) => [...tr.children].forEach((td, i) => { if (!td.dataset.l) td.dataset.l = hs[i] || ""; })); });
  }
  const bar = (v) => v == null ? "–" : `${pct(v)}<span class="mini" aria-hidden="true"><i style="width:${(v * 100).toFixed(0)}%"></i></span>`;

  async function jobs() {
    const { occ } = await fillCommon();
    const O = occ.occupations;
    const rows = O.map((o) => ({ isco: o.isco, title: o.title, major: o.major, o, v: verdict(o).word, left: o.agi.human_left, now: o.exposure.central["2026"], y30: o.exposure.central["2030"], used: o.aei_observed, cross: o.cross50.central ?? 2046, usJobs: o.us && o.us.match ? o.us.jobs : null, usPay: o.us && o.us.match ? o.us.pay : null }));
    const majors = [...new Set(rows.map((r) => r.major))].sort();
    $("#f-major").insertAdjacentHTML("beforeend", majors.map((m) => `<option>${esc(m)}</option>`).join(""));
    $("#f-v").insertAdjacentHTML("beforeend", Object.values(VERDICT).map((v) => `<option value="${v.word}">${v.word}</option>`).join(""));
    const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
    const N = O.length;
    $("#j-sum").innerHTML = Object.values(VERDICT).map((v) => { const n = rows.filter((r) => r.v === v.word).length;
      return `<button type="button" class="jsum-b v-${v.k}" data-v="${v.word}" aria-pressed="false"><span class="jsum-w"><span aria-hidden="true">${v.icon}</span> ${v.word}</span><span class="jsum-n"><b>${n}</b> jobs</span><span class="small">${v.def}</span></button>`; }).join("");
    const withUse = rows.filter((r) => r.used != null);
    $("#j-insight").innerHTML = `Capability runs well ahead of use. Across the ${withUse.length} jobs with a US match, the median job's AI share is ${pct(med(withUse.map((r) => r.now)))} now and ${pct(med(withUse.map((r) => r.y30)))} by 2030, but only ${pct(med(withUse.map((r) => r.used)))} of its task time shows up in work-related Claude use so far.`;
    const by = (f) => rows.filter(f).length, fades = rows.filter((r) => r.v === "Fades"), fadeFields = Object.entries(fades.reduce((a, r) => (a[r.major] = (a[r.major] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]).slice(0, 2);
    $("#jq").innerHTML = `
      <dt>Which jobs are most at risk, and how fast?</dt><dd>${fades.length} jobs fade at the AGI limit, most of them ${fadeFields.map(([m, n]) => `${esc(m.toLowerCase())} (${n})`).join(" and ")}. On timing, AI can already do half the task work in ${by((r) => r.cross <= 2025)} jobs, ${by((r) => r.cross > 2025 && r.cross <= 2030)} more cross half by 2030, and ${by((r) => r.cross > 2045)} never do before 2045 in this model.</dd>
      <dt>Which jobs are resilient?</dt><dd>${by((r) => r.v === "Holds")} jobs hold, keeping 40% or more of their work for people. In ${by((r) => r.v === "Holds" && r.o.phys_share >= 0.4)} of them at least 40% of the work is hands-on, so they hold because robots lag, which this model does not forecast, not because AI cannot think the job through. <a href="agi.html">See what changes if robots arrive</a>.</dd>
      <dt>Will new roles offset the losses?</dt><dd>This table cannot say: it measures tasks, not headcount. The <a href="roles.html">new jobs</a> page tracks ${(await get("roles.json")).roles.length} roles growing around AI with the evidence for each, and the <a href="agi.html">AGI economy</a> page shows where work is growing.</dd>`;
    const redraw = table($("#t-jobs"), [
      { k: "title", label: "Job", f: (r) => `<a href="index.html#job=${r.isco}">${esc(r.title)}</a><div class="small muted">${esc(r.major)}</div>` },
      { k: "left", label: "At the AGI limit", f: (r) => vtag(r.o) },
      { k: "left", label: "Stays human", n: 1, f: (r) => pct(r.left) },
      { k: "now", label: "AI share now", n: 1, f: (r) => bar(r.now) },
      { k: "y30", label: "By 2030", n: 1, f: (r) => bar(r.y30) },
      { k: "used", label: "Used today", n: 1, f: (r) => pct(r.used) },
      { k: "cross", label: "Half the work by", n: 1, f: (r) => r.cross > 2045 ? "not by 2045" : r.cross <= 2025 ? "already" : r.cross },
      { k: "usJobs", label: "US jobs (BLS)", n: 1, f: (r) => r.usJobs == null ? "–" : r.usJobs >= 1e6 ? (r.usJobs / 1e6).toFixed(1) + "M" : Math.round(r.usJobs / 1e3) + "K" },
      { k: "usPay", label: "US median pay", n: 1, f: (r) => r.usPay == null ? "–" : "$" + Math.round(r.usPay / 1e3) + "K" },
    ], rows, { key: "y30", dir: -1 });
    const apply = () => {
      const m = $("#f-major").value, t = $("#f-v").value, q = $("#f-q").value.trim().toLowerCase();
      const out = rows.filter((r) => (!m || r.major === m) && (!t || r.v === t) && (!q || r.title.toLowerCase().includes(q)));
      $$(".jsum-b").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === t)));
      $("#f-n").textContent = out.length === N ? `All ${N} jobs` : `${out.length} of ${N} jobs`;
      redraw(out);
    };
    $$(".jsum-b").forEach((b) => b.addEventListener("click", () => { $("#f-v").value = $("#f-v").value === b.dataset.v ? "" : b.dataset.v; apply(); }));
    ["#f-major", "#f-v", "#f-q"].forEach((s) => $(s).addEventListener("input", apply));
    apply();
  }

  /* ---------------- your route ---------------- */
  async function profile() {
    const { occ } = await fillCommon();
    const R = await get("roles.json"), titles = await get("search.json"), MOB = await get("mobility.json");
    const byCode = Object.fromEntries(occ.occupations.map((o) => [o.isco, o]));
    await initJourney(byCode);
    const N = occ.occupations.filter((o) => !o.isco.startsWith("0")).length;
    const sel = $("#pf-role");
    sel.innerHTML = `<option value="">choose a new role</option>` + (R.groups || []).map((g) => `<optgroup label="${esc(g.name)}">${R.roles.filter((r) => r.group === g.name).map((r) => `<option value="${esc(r.slug)}">${esc(r.name)}</option>`).join("")}</optgroup>`).join("");
    const q = new URLSearchParams(location.hash.slice(1));
    const role0 = q.get("role") || state.role;
    if (role0 && R.roles.some((r) => r.slug === role0)) sel.value = role0;
    let job = byCode[q.get("job")] ? q.get("job") : (byCode[state.job] ? state.job : null);
    let typed = job === state.job ? (state.typed || "") : "";
    if (job) $("#sq").value = typed || byCode[job].title;
    const lc1 = (t) => t.charAt(0).toLowerCase() + t.slice(1);
    const band = (r, isco) => TBTRoute.band(r, isco);
    const OCC = occ.occupations.filter((o) => !o.isco.startsWith("0"));
    const mo = (m) => m[1] < 12 ? `${m[0]} to ${m[1]} months` : m[0] < 12 ? `${m[0]} months to ${fmtY(m[1])}` : `${fmtY(m[0]).replace(/ years?$/, "")} to ${fmtY(m[1])}`;
    const fmtY = (m) => { const y = Math.round(m / 6) / 2; return `${y} year${y === 1 ? "" : "s"}`; };
    let myF = +(localStorage.getItem("tbt.fluency") || 1);
    const FL = TBTRoute.FLUENCY;
    const fluBox = (f, r) => { const need = f.need;
      return `<div class="pf-flu"><h4>AI fluency: where you are, and what this role needs</h4>
        <p class="small muted">Pick the level that describes you today. Most people start near the bottom: Section's June 2026 survey put 94% of US knowledge workers in its two lowest levels.</p>
        <ol class="flu-scale">${[1, 2, 3, 4].map((l) => `<li><button type="button" data-l="${l}" aria-pressed="${l === myF}" class="${l === need ? "need" : ""}"><span class="fl-n">Level ${l}</span><b>${FL[l].name}</b><span class="fl-w">${FL[l].what}</span>${l === myF ? '<span class="fl-tag you">You</span>' : ""}${l === need ? '<span class="fl-tag">This role</span>' : ""}</button></li>`).join("")}</ol>
        <p>${f.from >= need ? `You are at or above the level this role needs (level ${need}, ${FL[need].name}). Your gap is the work itself, not the tools.` : `This role needs level ${need}, ${FL[need].name}, because it ${esc(r.fluency.why)}. From level ${f.from} that is about ${mo(f.months)} of deliberate practice, alongside the steps above: start with at least 5 hours of structured training (BCG found regular use rises sharply after that), then use AI on your real work every day and build one thing other people use.`}</p>
        <p class="small muted">Levels are Zapier's AI fluency hiring rubric (its level 1 is called "Unacceptable"; Zapier hires at Capable or above). The level each role needs is our judgement from what the work involves, since no posting states one, and the months are planning ranges. Sources: <a href="https://zapier.com/blog/raising-ai-fluency-bar-in-hiring">Zapier</a> (Mar 2026), <a href="https://www.sectionai.com/ai/the-ai-proficiency-report">Section AI Proficiency Report</a> (Jun 2026), <a href="https://www.bcg.com/publications/2025/ai-at-work-momentum-builds-but-gaps-remain">BCG AI at Work</a> (Jun 2025).</p></div>`; };
    const draw = () => {
      const r = R.roles.find((x) => x.slug === sel.value), o = job && byCode[job];
      if (r) setState("role", r.slug);
      if (o) { setState("job", o.isco); setState("typed", typed && typed.toLowerCase() !== o.title.toLowerCase() ? typed : null); }
      history.replaceState(null, "", "#" + [r && "role=" + r.slug, o && "job=" + o.isco].filter(Boolean).join("&"));
      if (!r) { $("#pf-out").innerHTML = `<p class="small muted">Choose a role above, or <a href="roles.html">compare all ${R.roles.length} on the new jobs page</a>${o ? `, where each one shows how close ${esc(o.title.toLowerCase())} are` : ""}.</p>`; return; }
      const done = new Set(JSON.parse(localStorage.getItem("tbt.done." + r.slug) || "[]"));
      const fr = o && (r.field_routes || []).find((f) => f.isco_prefixes.some((pre) => o.isco.startsWith(pre)));
      let map = "", close = `<p class="small muted">Add your current job above to see how close it is to this role.</p>`, B = null;
      // a step you can take where you are: the first route that is not "From <another job>"
      const practice = r.routes.find((x) => !/^From /.test(x.title));
      if (o) {
        B = band(r, o.isco); const step = r.skill_level - SKILL[o.isco[0]];
        const why = B.pub ? `People have moved from this job into the role (${esc(r.from_source || "published hiring data")}).` : `By the wording of its tasks, your job ranks ${B.k} of ${N} occupations for this role.`;
        close = `<p class="pf-band pf-${B.b === "A long way" ? "long" : B.b === "A published route" ? "pub" : B.b.split(" ")[0].toLowerCase()}"><b>${B.b}</b> ${why}${step >= 2 ? ` It is also a big step up in skill level (${SKILL[o.isco[0]]} to ${r.skill_level} on the ILO scale).` : ""}${!B.pub && B.b === "A long way" && fr ? ` Task wording misses one common way in, though: ${esc(lc1(fr.title))}, below.` : ""}</p>`;
        const P = TBTRoute.planRoute(o, r, OCC, byCode, myF, MOB);
        const LBL = { climb: "Step up a skill level", bridge: "Bridge job", inside: "First step, inside your current job", lead: "Lead before you apply", target: "Move into the role" };
        const node = (st) => {
          const name = st.isco ? `<a href="index.html#job=${st.isco}">${esc(st.title)}</a>` : esc(st.title);
          const evTxt = (e, prev) => !e ? "" : e.basis === "moves" ? (e.fwd >= 1 ? ` Real moves: ${e.share >= 0.01 ? pct(e.share) + " of" : "some of"} the people seen leaving ${esc(lc1(prev))} in the US Current Population Survey went into this job.` : ` Real moves: people are seen moving between this job and ${esc(lc1(prev))} in the US Current Population Survey.`)
            : e.basis === "onet" ? ` O*NET lists it as a related job to ${esc(lc1(prev))}; the survey has too few moves between the two to count.`
            : e.basis === "group" ? ` Same occupation group as ${esc(lc1(prev))}; no survey or O*NET evidence for this exact move.`
            : " No evidence of people making this move; picked as the job one level up whose tasks read most like yours.";
          const note = st.kind === "climb" ? `Skill level ${st.from} to ${st.to}; ranks ${st.rank} of ${N} for this role by its tasks.${evTxt(st.ev, st.prev)}`
            : st.kind === "bridge" ? `Ranks ${st.rank} of ${N} for this role, against ${B.k} for your job today. No jump into management.${evTxt(st.ev, st.prev)}`
            : st.kind === "inside" || st.kind === "lead" ? esc(st.detail || "")
            : `From here the move is: ${st.band.toLowerCase()}.`;
          return `<li class="node ${st.kind === "target" ? "goal" : "bridge"}"><span class="nl">${LBL[st.kind]}</span><b>${name}</b><span class="nm">${note}</span><span class="nt">About ${mo(st.months)}</span></li>`;
        };
        map = `<ol class="route" aria-label="Route from your job to the role">
          <li class="node now v-${verdict(o).k}"><span class="nl">Today</span><b>${esc(typed || o.title)}</b><span class="nm">${vtag(o)} AI ${pct(o.exposure.central["2030"])} by 2030 · skill level ${TBTRoute.SKILL[o.isco[0]]}</span></li>
          ${P.steps.map(node).join("")}</ol>
          ${fluBox(P.fluency, r)}
          <p class="pf-total"><b>Realistic time: about ${mo(P.total)}.</b> ${P.total[1] > P.jobs[1] ? "Building AI fluency is the slowest part here, so it sets the pace. " : ""}${P.steps.length > 1 ? "The steps run one after another: each is a job or project you hold long enough to show results." : "One move, if you build the proof below."} ${P.steps.some((x) => x.kind === "climb") ? `The role sits at skill level ${r.skill_level} and nobody is hired more than one level up at once, so the route goes through ${P.steps.filter((x) => x.kind === "climb").length === 1 ? "a job" : "jobs"} one level higher first.` : ""}</p>
          <p class="small muted">Times are planning ranges, not measurements: a level up 1 to 3 years, a bridge job 1 to 2 years, a first step inside your job 3 to 6 months, and the final move 3 to 24 months depending on how close you are by then. Skill levels follow the ILO's ISCO-08, which counts experience as well as formal education. <a href="method.html#routes">How routes are planned</a></p>`;
      }
      // the route to name in the plan: published for this job > field route > model route if close > practice
      const modelRoute = r.routes.find((x) => x.basis === "model" && /^From /.test(x.title));
      const take = B && B.pub ? { t: `the route people have taken from your job (${r.from_source || "published hiring data"})` }
        : { t: `this route: “${(fr ? fr.title : B && B.b !== "A long way" && modelRoute ? modelRoute.title : practice ? practice.title : r.routes[0].title)}”` };
      const gap = r.tasks.find((t, i) => !done.has(i));
      const field = fr ? ` for ${fr.audience}` : "";
      const head = `${typed || "[Your current title]"} · ${r.name}${field} | [your measured result]`;
      const words = [...new Set([r.name, ...(r.also || "").split(",").map((x) => x.trim()).filter(Boolean)])];
      const where = [...(fr ? fr.where : []), ...r.where];
      $("#pf-out").innerHTML = `<div class="pf-card">
        <h2 class="pf-title">${esc(r.name)}${r.signal === "early" ? ' <span class="tag-early">Early signal</span>' : ""}</h2>
        ${close}${map}
        ${fr ? `<div class="pf-field"><h4>The way in from ${esc(fr.field)}</h4><p>${esc(fr.detail)}</p><ul class="plainlist">${fr.evidence.map((e) => `<li>${esc(e.text)} (<a href="${esc(e.url)}">${esc(e.source)}</a>)</li>`).join("")}</ul></div>` : ""}
        <h4>The work: which of these have you already done?</h4>
        <ul class="pf-check">${r.tasks.map((t, i) => `<li><label><input type="checkbox" data-i="${i}"${done.has(i) ? " checked" : ""}> ${esc(t)}</label></li>`).join("")}</ul>
        <p class="small muted">Tick what you have done in any job, paid or not. Your plan below starts from the first one you have not. Saved in this browser only.</p>
        <div class="grid2">
          <div>
            <h4>Headline to aim for</h4><p class="pf-head">${esc(head)}</p>
            <h4>Titles recruiters search for</h4><p class="small">${words.map(esc).join(", ")}</p>
            <h4>Skills the postings name</h4><ul class="plainlist">${r.skills.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </div>
          <div>
            <h4>Build this first</h4><p>${esc(r.proof[0])}</p>${r.proof[1] ? `<p class="small muted">Then: ${esc(r.proof[1])}</p>` : ""}
            <h4>Where to look</h4><ul class="plainlist">${where.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </div>
        </div>
        <h4>Your first 90 days</h4>
        <ol class="pf-plan">
          <li><b>Weeks 1 to 4: do the work you have not done yet.</b> ${gap ? `Start with: ${esc(lc1(gap))}. Do it once on a small, real piece of work${o ? " in your current job" : ""}, not on a course.` : "You have done all the listed work already. Pick the one you did least recently and do it again, this time with a measured result."}</li>
          <li><b>Weeks 5 to 8: build the proof.</b> ${esc(r.proof[0])}${fr ? `, aimed at ${esc(fr.audience)}` : ""}. Measure one result before and after.</li>
          <li><b>Weeks 9 to 12: publish and go in.</b> Put the proof where people can see it, rewrite your headline with the titles above, and go in by ${esc(take.t)}.</li>
        </ol>
        <p class="small"><a href="roles.html#${esc(r.slug)}">Evidence, pay and every route into this role</a></p>
      </div>`;
      $$(".flu-scale button").forEach((b) => b.addEventListener("click", () => { myF = +b.dataset.l; try { localStorage.setItem("tbt.fluency", String(myF)); } catch (e) { /* private mode */ } draw(); }));
      $$(".pf-check input").forEach((cb) => cb.addEventListener("change", () => {
        const d = $$(".pf-check input").filter((x) => x.checked).map((x) => +x.dataset.i);
        try { localStorage.setItem("tbt.done." + r.slug, JSON.stringify(d)); } catch (e) { /* private mode */ }
        draw();
      }));
    };
    sel.addEventListener("change", draw);
    jobSearch($("#sq"), $("#ssuggest"), titles, byCode, (c) => { job = c; typed = $("#sq").value.trim(); draw(); });
    draw();
  }

  /* ---------------- job-title search (home and route pages) ---------------- */
  function jobSearch(input, list, titles, byCode, onPick) {
    const norm = (t) => t.toLowerCase().normalize("NFKD").replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
    const idx = titles.map(([t, cs]) => [t, norm(t), cs.split("|")]);
    let active = -1, items = [];
    const pick = (it) => { input.value = it[0]; list.innerHTML = ""; items = []; onPick(it[2][0]); };
    const render = () => {
      list.innerHTML = items.map((it, i) => `<li><button type="button" role="option" aria-selected="${i === active}" data-i="${i}"><span>${esc(it[0])}</span><span class="occ">${esc(byCode[it[2][0]].title)}</span></button></li>`).join("");
      $$("button", list).forEach((b) => b.addEventListener("click", () => pick(items[+b.dataset.i])));
    };
    input.addEventListener("input", () => {
      const q = norm(input.value); active = -1;
      if (q.length < 2) { items = []; return render(); }
      const words = q.split(" "), scored = [];
      for (const it of idx) {
        if (!words.every((w) => it[1].includes(w)) || !byCode[it[2][0]]) continue;
        scored.push([(it[1] === q ? 0 : it[1].startsWith(q) ? 1 : it[1].includes(" " + q) ? 2 : 3) + it[1].length / 200, it]);
      }
      scored.sort((a, b) => a[0] - b[0]);
      const seen = new Set(); items = [];
      for (const [, it] of scored) { const k = it[2][0] + "|" + it[1]; if (seen.has(k)) continue; seen.add(k); items.push(it); if (items.length >= 8) break; }
      render();
    });
    input.addEventListener("keydown", (ev) => {
      if (!items.length) return;
      if (ev.key === "ArrowDown") { active = Math.min(active + 1, items.length - 1); render(); ev.preventDefault(); }
      else if (ev.key === "ArrowUp") { active = Math.max(active - 1, 0); render(); ev.preventDefault(); }
      else if (ev.key === "Enter") { pick(items[Math.max(active, 0)]); ev.preventDefault(); }
      else if (ev.key === "Escape") { list.innerHTML = ""; items = []; }
    });
  }

  function workMoving(R, em) {
    $("#t-family tbody").innerHTML = R.by_group.map((g) => `<tr><td><b>${esc(g.major)}</b></td><td><span class="fam-bar"><i style="width:${(g.with_role / g.n * 100).toFixed(0)}%"></i></span> ${g.with_role} of ${g.n}</td><td class="small">${g.roles.filter((r) => r.n >= 2).length ? g.roles.filter((r) => r.n >= 2).map((r) => `<a href="roles.html#${esc(r.slug)}">${esc(r.name)}</a> <span class="muted">(${r.n})</span>`).join(", ") : "–"}</td></tr>`).join("");
    $("#t-grow tbody").innerHTML = em.wef_growing.map((g) => `<tr><td><b>${esc(g.wef_role)}</b></td>
      <td class="small">${g.list.split(";").map((l) => l === "fastest_pct" ? "fastest growth (%)" : "largest growth (jobs)").join(", ")}</td>
      <td>${g.occupations.map((o) => `<a href="./#${o.isco}">${esc(o.title)}</a> <span class="muted small">(AI ${pct(o.e2030)} by 2030)</span>`).join("<br>")}</td></tr>`).join("");
    $("#newtasks").innerHTML = em.evidence.new_tasks.map((t) => `<li><div><span class="tt">${esc(t.text)}</span><span class="kind"><a href="${esc(t.url)}">${esc(t.source)}</a></span></div><div></div></li>`).join("");
    const fold = (id, n, what) => { const d = $(id).closest("details"); if (d) $("summary", d).textContent = `Show all ${n} ${what}`; };
    fold("#t-grow", em.wef_growing.length, "roles and their closest occupations"); fold("#t-onet", em.onet_new_tasks.length, "new tasks");
    $("#t-onet tbody").innerHTML = em.onet_new_tasks.map((t) => `<tr><td>${t.isco ? `<a href="./#${t.isco}">${esc(t.occupation)}</a>` : esc(t.occupation)}</td><td>${esc(t.task)}</td><td class="n">${esc(t.date)}</td></tr>`).join("");
    $("#facts").innerHTML = em.evidence.facts.map((f) => `<div class="fact"><div class="fig">${esc(f.figure)}</div><p>${esc(f.text)}</p><div class="src"><a href="${esc(f.url)}">${esc(f.source)}</a></div></div>`).join("");
    const h = em.evidence.hybrid_roles; $("#hybrid").innerHTML = `${esc(h.text)}. <a href="${esc(h.url)}">${esc(h.source)}</a>`;
  }

  async function countries() {
    await fillCommon();
    const rows = await get("countries.json");
    const redraw = table($("#t-cty"), [
      { k: "country", label: "Country" },
      { k: "year", label: "Data year", n: 1 },
      { k: "exposure_2026", label: "AI could do today", n: 1, f: (r) => bar(r.exposure_2026) },
      { k: "exposure_2030", label: "By 2030 (central)", n: 1, f: (r) => bar(r.exposure_2030) },
      { k: "exposure_2030_slower", label: "2030 range", n: 1, f: (r) => `${pct(r.exposure_2030_slower)}–${pct(r.exposure_2030_faster)}` },
      { k: "share_majority_2030", label: "Workers where AI could do half or more by 2030", n: 1, f: (r) => pct(r.share_majority_2030) },
    ], rows, { key: "exposure_2030", dir: -1 });
    const val = await get("validation.json");
    $("#c-dropped").innerHTML = (val.countries_dropped || []).map((d) => `<li><b>${esc(d.country)}</b>: ${esc(d.reason)}</li>`).join("");
    $("#c-q").addEventListener("input", (e) => { const q = e.target.value.toLowerCase(); redraw(rows.filter((r) => r.country.toLowerCase().includes(q))); });
  }

  async function agi() {
    const { occ, val } = await fillCommon();
    const em = await get("emerging.json"), a = em.evidence.agi, st = val.agi_stage, RJ = await get("roles.json");
    $("#fth").innerHTML = fth(occ);
    workMoving(RJ, em); labelCells();
    // what keeps each job human at the limit, from its own tasks
    const jobs = occ.occupations.map((o) => {
      let hands = 0, people = 0;
      o.tasks.forEach((t) => { if (t.kind === "physical") hands += 1 - t.s; else if (t.kind === "human-led") people += 1 - Math.max(t.s, 0.5); });
      return { isco: o.isco, title: o.title, hands: hands / o.n_tasks, people: people / o.n_tasks };
    });
    const CAT = { hands: { label: "Hands-on work keeps it human", c: "var(--hands)" }, people: { label: "People and judgement keep it human", c: "var(--human)" }, ai: { label: "Fades: AI can do almost all of it", c: "var(--fade)" } };
    const cat = (j, robots) => { const left = j.people + (robots ? 0 : j.hands); if (left < 0.15) return "ai"; return !robots && j.hands > j.people ? "hands" : "people"; };
    const order = jobs.slice().sort((x, y) => (y.people + y.hands) - (x.people + x.hands));
    const W = $("#waffle");
    W.innerHTML = order.map((j, i) => `<span class="cell" data-i="${i}" tabindex="-1"></span>`).join("");
    const cells = $$(".cell", W), tip = $("#wtip");
    let robots = false;
    const paint = () => {
      const n = { hands: 0, people: 0, ai: 0 };
      cells.forEach((el, i) => { const k = cat(order[i], robots); n[k]++; el.style.background = CAT[k].c; });
      $("#wlegend").innerHTML = ["hands", "people", "ai"].filter((k) => n[k]).map((k) => `<li><i style="background:${CAT[k].c}"></i><b>${n[k]}</b> ${CAT[k].label}</li>`).join("");
      $("#wcap").textContent = robots
        ? `Once robots can do hands-on tasks, the trades and labouring jobs lose their protection. What stays human is work that rests on people: ${n.people} jobs keep at least 15% of their work with people.`
        : `While robots lag, hands-on trades and labouring keep the most human work (about 90% for bricklayers and farm labourers). ${n.ai} jobs keep under 15%: the titles most at risk.`;
    };
    paint();
    $$(".seg button").forEach((b) => b.addEventListener("click", () => { robots = b.dataset.robots === "1"; $$(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); paint(); }));
    const showTip = (el) => { const j = order[+el.dataset.i]; const left = j.people + (robots ? 0 : j.hands);
      tip.innerHTML = `<b>${esc(j.title)}</b><br>${pct(left)} stays human`; tip.hidden = false;
      const r = el.getBoundingClientRect(), p = W.parentElement.getBoundingClientRect();
      tip.style.left = Math.min(r.left - p.left, p.width - 230) + "px"; tip.style.top = (r.top - p.top - tip.offsetHeight - 8) + "px"; };
    W.addEventListener("mouseover", (e) => e.target.classList.contains("cell") && showTip(e.target));
    W.addEventListener("click", (e) => { if (e.target.classList.contains("cell")) { showTip(e.target); } });
    W.addEventListener("mouseleave", () => { tip.hidden = true; });
    W.addEventListener("dblclick", (e) => { if (e.target.classList.contains("cell")) location.href = "index.html#" + order[+e.target.dataset.i].isco; });

    // timeline
    const iy = st.info95_year, y0 = 2026, y1 = 2036, TW = Math.max(300, Math.round($("#tline").clientWidth || 560)), L = 22, R = 22, step = TW < 440 ? 4 : 2;
    const x = (y) => L + ((y - y0) / (y1 - y0)) * (TW - L - R);
    const marks = [["faster", "Faster", "var(--ai)"], ["central", "Central", "var(--ink)"], ["slower", "Slower", "var(--ink-3)"]];
    let t = `<svg viewBox="0 0 ${TW} 96" class="tl" role="img" aria-label="Information tasks saturate in ${iy.faster} (faster), ${iy.central} (central), ${iy.slower} (slower)">`;
    t += `<line x1="${L}" x2="${TW - R}" y1="60" y2="60" class="axis-line"/>`;
    for (let y = y0; y <= y1; y += step) t += `<line x1="${x(y)}" x2="${x(y)}" y1="56" y2="64" class="axis-line"/><text x="${x(y)}" y="84" text-anchor="middle" class="tick">${y}</text>`;
    t += `<rect x="${x(iy.faster)}" y="56" width="${x(iy.slower) - x(iy.faster)}" height="8" rx="4" class="band"/>`;
    marks.forEach(([k, l, c], i) => { t += `<circle cx="${x(iy[k])}" cy="60" r="7" fill="${c}" stroke="#fff" stroke-width="2"/><text x="${x(iy[k])}" y="${i === 1 ? 44 : 22}" text-anchor="middle" class="mlab"><tspan font-weight="700">${iy[k]}</tspan> ${l}</text>`; });
    $("#tline").innerHTML = t + "</svg>";

    // scenarios
    $("#agi-scen").innerHTML = a.scenarios.map((f, i) => `<div class="sc"><div class="lvl" aria-label="Disruption ${i + 1} of 3">${[0, 1, 2].map((k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("")}</div><h3>${esc(f.name)}</h3><p>${esc(f.text)}</p></div>`).join("");
    $("#scen-src").innerHTML = `Scenarios from <a href="${esc(a.scenarios[0].url)}">Alex Imas (Google DeepMind and University of Chicago), Google DeepMind: The Podcast, 2026</a>, after the essay <i>Economic Policy for AGI</i>.`;

    // ranked lists
    const rank = (rows, key, c) => { const mx = Math.max(...rows.map((r) => r[key])); return rows.map((r) => `<li><a href="index.html#${esc(r.isco)}">${esc(r.title)}</a><span class="rb"><i style="width:${(r[key] / Math.max(mx, 0.3) * 100).toFixed(0)}%;background:${c}"></i></span><span class="rv">${pct(r[key])}</span></li>`).join(""); };
    $("#r-core").innerHTML = rank(st.robots_proof.slice(0, 10), "human_left_robots", "var(--human)");
    $("#r-risk").innerHTML = rank(st.at_risk.slice(0, 10), "human_left_agi", "var(--fade)");

    // roles + nonlinear
    $("#agi-emerging").innerHTML = a.emerging.map((e) => `<article class="rc"><h3>${esc(e.role)}</h3><p>${esc(e.why)}</p><p class="rsrc"><a href="${esc(e.url)}">${esc(e.source)}</a></p></article>`).join("") +
      `<a class="rc rc-link" href="roles.html"><h3>${RJ.roles.length} new roles, in detail</h3><p>From AI agent orchestrator to AI value creation lead: demand, pay, where people come from and how to get in.</p><span class="rsrc">Open the profiles</span></a>`;
    const n = a.nonlinear; $("#agi-nonlinear").innerHTML = `${esc(n.text)}<span class="rsrc"><a href="${esc(n.url)}">${esc(n.source)}</a></span>`;
  }

  async function roles() {
    const { occ } = await fillCommon();
    const R = await get("roles.json");
    const byCode = Object.fromEntries(occ.occupations.map((o) => [o.isco, o]));
    await initJourney(byCode);
    const me = state.job && byCode[state.job];
    const near = (r) => { if (!me) return null; const k = r.rank_by_isco[me.isco], pub = r.from_titles.some((f) => f.isco === me.isco); return { k: pub ? 0 : k, b: pub ? "A published route" : k <= 25 ? "Close" : k <= 80 ? "Within reach" : "A long way" }; };
    const badge = (r) => { const x = near(r); return x ? `<span class="near n-${x.b === "A published route" ? "pub" : x.b === "A long way" ? "long" : x.b.split(" ")[0].toLowerCase()}">${x.b}</span>` : ""; };
    if (me) {
      const top = R.roles.slice().sort((a, b) => near(a).k - near(b).k).slice(0, 3);
      $("#role-you").innerHTML = `Closest to <b>${esc(state.typed || me.title)}</b> by the work involved: ${top.map((r) => `<a href="#${esc(r.slug)}">${esc(r.name)}</a>`).join(", ")}. <a href="index.html">Change job</a>`;
    } else $("#role-you").innerHTML = `<a href="index.html">Pick your job</a> to see how close you are to each role.`;
    const lead = (r) => r.evidence.find((e) => e.figure) || null;
    const groups = R.groups || [{ name: "", text: "" }];
    const first = (t) => { const i = t.search(/\.\s/); return i > 0 ? t.slice(0, i + 1) : t; };
    $("#role-index").innerHTML = groups.map((g) => `<section class="rfam"><div class="rfam-h"><h2>${esc(g.name)}</h2><p>${esc(g.text)}</p></div><ul class="rcards">${R.roles.filter((r) => (r.group || "") === g.name).map((r) => {
      const e = lead(r);
      return `<li><a class="rcard" href="#${esc(r.slug)}" data-slug="${esc(r.slug)}">
        <span class="rc-top"><span class="rc-name">${esc(r.name)}</span>${badge(r)}</span>
        <span class="rc-what">${esc(first(r.what))}</span>
        <span class="rc-fig">${e ? `<b>${esc(e.figure)}</b><span>${esc(e.source.split(",")[0])}</span>` : `<span class="tag-early">Early signal</span><span>postings, no counts yet</span>`}</span></a></li>`;
    }).join("")}</ul></section>`).join("");
    const occLink = (c, t) => `<a href="index.html#${esc(c)}">${esc(t)}</a>`;
    const basis = (x) => x.basis === "published" || x.basis === "source" ? `<a href="${esc(x.url)}">${esc(x.source)}</a>` : x.basis === "model" ? "Based on this model's closest jobs" : "Common practice, not measured";
    const order = groups.flatMap((g) => R.roles.filter((r) => (r.group || "") === g.name));
    const render = (r) => {
      const e = lead(r);
      const ev = r.evidence.map((f) => `<div class="fact">${f.figure ? `<div class="fig">${esc(f.figure)}</div>` : ""}<p>${esc(f.text)}</p><div class="src"><a href="${esc(f.url)}">${esc(f.source)}</a></div></div>`).join("");
      const from = r.from_titles.length ? `${r.from_titles.map((f) => esc(f.title)).join(", ")} <a class="src" href="${esc(r.from_url)}">${esc(r.from_source)}</a>` : `<span class="muted">No published data yet</span>`;
      const hi = r.feeders.slice(0, 6).filter((f) => f.e2030 >= 0.5).length >= 4;
      const feed = `<details class="feeders"><summary>Closest of today's jobs by tasks (model estimate)</summary>
        <p class="small muted">Occupations whose ILO task lists read most like this role's tasks. The match score runs from 0 (no shared wording) to 1 (identical).${hi ? " Most of them are jobs where AI could do most of the work by 2030, so this role is a way up rather than out." : ""}</p>
        <div class="tablewrap"><table class="data"><thead><tr><th>Job today</th><th class="n">Task match</th><th class="n">AI by 2030</th><th class="n">Human at AGI</th></tr></thead><tbody>${r.feeders.slice(0, 6).map((f) => `<tr><td>${occLink(f.isco, f.title)}</td><td class="n">${f.similarity.toFixed(2)}</td><td class="n">${pct(f.e2030)}</td><td class="n">${pct(f.human_left_agi)}</td></tr>`).join("")}</tbody></table></div>
        ${r.from_titles.some((f) => f.model_rank) ? `<p class="small muted">Published source jobs in this model's ranking of 427: ${r.from_titles.filter((f) => f.model_rank).map((f) => `${esc(f.title)} ${f.model_rank}`).join(", ")}.</p>` : ""}</details>`;
      const how = `<div class="howto"><h3>How to get there</h3>
          <ul class="routes n${r.routes.length}">${r.routes.map((x) => `<li><b>${esc(x.title)}</b><p>${esc(x.detail)}</p><span class="rsrc">${basis(x)}</span></li>`).join("")}</ul>
          <div class="grid2 howto-2"><div><h4>Show it with</h4><ul class="plainlist">${r.proof.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
          <div><h4>Where to look</h4><ul class="plainlist">${r.where.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div></div>
          <p class="next"><a class="btn" href="${routeHref(r.slug, me && me.isco)}">Plan your route into this role</a></p></div>`;
      const i = order.indexOf(r), prev = order[i - 1], next = order[i + 1];
      return `<section class="role" id="role-open" tabindex="-1" aria-label="${esc(r.name)}">
        <div class="rtop"><span class="rgrp">${esc(r.group || "")}, role ${i + 1} of ${order.length}</span><a class="small" href="#role-index">All roles</a></div>
        <h3 class="rname">${esc(r.name)}${badge(r)}${r.signal === "early" ? ` <span class="tag-early" title="Real postings, no counts yet">Early signal</span>` : ""}</h3>
        <p class="small muted">Also called: ${esc(r.also)}</p>
        <p class="rwhat">${esc(r.what)}</p>
        <dl class="rstrip">
          <div><dt>Demand</dt><dd>${e ? `<b>${esc(e.figure)}</b> ${esc(e.text)}` : "Postings exist; no counts yet"}</dd></div>
          <div><dt>Pay</dt><dd>${r.pay ? esc(r.pay) : "No published figure yet"}</dd></div>
          <div><dt>People come from</dt><dd>${from}</dd></div>
        </dl>
        <div class="grid2"><div><h4>What the work involves</h4><ul class="plainlist">${r.tasks.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
          <h4>Skills asked for</h4><ul class="plainlist">${r.skills.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>${r.fluency ? `<h4>AI fluency needed</h4><p class="small">Level ${r.fluency.level} of 4, ${esc(TBTRoute.FLUENCY[r.fluency.level].name)}: it ${esc(r.fluency.why)}. <a href="method.html#routes">Our judgement on Zapier's scale</a>.</p>` : ""}</div>
        <div><h4>Evidence of demand</h4><div class="facts one">${ev}</div></div></div>
        ${how}${feed}
        ${r.note ? `<p class="small rnote">${esc(r.note)}</p>` : ""}
        <nav class="rpager" aria-label="More roles">${prev ? `<a href="#${esc(prev.slug)}"><span class="small muted">Previous</span>${esc(prev.name)}</a>` : "<span></span>"}${next ? `<a class="nx" href="#${esc(next.slug)}"><span class="small muted">Next</span>${esc(next.name)}</a>` : ""}</nav>
      </section>`;
    };
    const open = (slug, scroll) => {
      const r = R.roles.find((x) => x.slug === slug);
      $$(".rcard").forEach((c) => c.setAttribute("aria-current", String(c.dataset.slug === slug)));
      if (!r) { $("#roles").innerHTML = `<p class="rhint">Choose a role above to see the work, the evidence for demand, and the routes in.</p>`; return; }
      $("#roles").innerHTML = render(r); labelCells($("#roles")); setState("role", r.slug); drawJourney();
      if (scroll) { const el = $("#role-open"); el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); el.focus({ preventScroll: true }); }
    };
    const fromHash = () => location.hash.slice(1).replace(/^role=/, "");
    window.addEventListener("hashchange", () => { const h = fromHash(); if (h === "role-index") return; open(h, true); });
    if (R.changing) $("#changing").innerHTML = `<h2>Jobs being reshaped</h2><p class="small muted">${esc(R.changing.text)}</p><ul class="plainlist">${R.changing.items.map((w) => `<li><b>${esc(w.name)}</b>: ${esc(w.change)} (<a href="${esc(w.url)}">${esc(w.source)}</a>)</li>`).join("")}</ul>`;
    if (R.watching) $("#watching").innerHTML = `<h2>Also growing</h2><p class="small muted">${esc(R.watching.text)}</p><ul class="plainlist">${R.watching.items.map((w) => `<li><b>${esc(w.name)}</b>: ${esc(w.figure)} in ${esc(w.scope)} (<a href="${esc(w.url)}">${esc(w.source)}</a>)</li>`).join("")}</ul>`;
    const c = R.context; $("#roles-context").innerHTML = `${esc(c.text)} <a href="${esc(c.url)}">${esc(c.source)}</a>`;
    open(fromHash(), R.roles.some((x) => x.slug === fromHash()));
  }

  async function method() {
    const { val } = await fillCommon();
    $("#scen").innerHTML = Object.values(val.scenarios).map((s) => `<li><b>${esc(s.label)}</b>: ${s.dpy.toFixed(2)} doublings a year. ${esc(s.why)}.</li>`).join("");
  }

  async function validation() {
    const { val } = await fillCommon();
    const w = val.wef_agreement, m = val.mgi_level_check;
    const items = [
      { s: val.ilo_vs_aei.spearman.toFixed(2), v: "Strong agreement", h: "Do jobs that score high actually see more AI use?", p: `Rank correlation between the ILO task scores we start from and Anthropic's observed exposure (time-weighted coverage of each job's tasks in work-related Claude use), across ${val.ilo_vs_aei.n} occupations (Anthropic Economic Index, Aug and Nov 2025). Separate data, collected after the scores were set.` },
      { s: `${w.declining_in_top_fifth} of ${w.declining_n}`, v: "Well above chance", h: "Do jobs employers expect to shrink score high here?", p: `Of the ${w.declining_n} occupations matched to WEF's fastest-shrinking roles, ${w.declining_in_top_fifth} are in our top fifth for 2030 (chance would be about ${Math.round(w.declining_n / 5)}). Of ${w.growing_n} growing ones, only ${w.growing_in_top_fifth} are (chance about ${Math.round(w.growing_n / 5)}). Average share AI could do by 2030: ${pct(w.declining_mean_exposure_2030)} for shrinking, ${pct(w.growing_mean_exposure_2030)} for growing roles.` },
      { s: m ? pct(m.model_us_weighted_2025.central) : "–", v: "Close; partly dependent", warn: true, h: "Does the overall level match an outside estimate?", p: m ? `Weighted by US employment, the central model says AI could do ${pct(m.model_us_weighted_2025.central)} of task work at the end of 2025 (range ${pct(m.model_us_weighted_2025.slower)}–${pct(m.model_us_weighted_2025.faster)}). McKinsey Global Institute estimates agents could do tasks taking ${pct(m.mgi_agents_share)} of US work hours. The model was not fitted to this number, but it does use McKinsey's one-third share for social work, so the two are not fully independent.` : "" },
      { s: val.physical_flag_vs_onet.spearman.toFixed(2), v: "Good agreement", h: "Are hands-on tasks flagged correctly?", p: `Rank correlation between our share of hands-on tasks per job (from ILO task wording) and O*NET's importance of physical work activities, across ${val.physical_flag_vs_onet.n} occupations.` },
      { s: val.human_flag_vs_onet.spearman.toFixed(2), v: "Moderate agreement", warn: true, h: "Are human-led tasks flagged correctly?", p: `Rank correlation between our human-led share per job and O*NET's importance of interpersonal, caring and leading activities, across ${val.human_flag_vs_onet.n} occupations. The share is scaled from O*NET, so this checks how tasks were picked, not an independent source.` },
      ...(val.ai_index_canaries ? [{ s: val.ai_index_canaries.occupations.map((o) => o.percentile).join(" · "), v: "Agrees", h: "Do jobs where young workers are already losing ground score high?", p: `The Stanford AI Index 2026 reports early-career employment falling in software development and customer support. Their percentile on our 2030 ranking: ${val.ai_index_canaries.occupations.map((o) => `${o.title} ${o.percentile}th`).join(", ")}. The model has no age dimension, so this checks direction only.` }] : []),
      ...(val.role_feeders_check ? [{ s: `${val.role_feeders_check.in_top10} of ${val.role_feeders_check.n}`, v: "Good agreement", h: "Do our routes into new AI roles match where people actually came from?", p: `For new roles such as forward-deployed engineer, AI engineer and AI trainer, LinkedIn and Revelio Labs publish the jobs people held before. Mapped to ISCO, ${val.role_feeders_check.in_top10} of ${val.role_feeders_check.n} rank in the model's 10 closest occupations out of 427 (median rank ${val.role_feeders_check.median_rank}; chance about 2%). Misses are client-facing routes such as pre-sales and founders.` }] : []),
      ...(val.karpathy_check ? [(() => { const k = val.karpathy_check; return { s: k.spearman_now.toFixed(2), v: "Strong agreement", h: "Does an independent AI rating of whole jobs agree?",
        p: `Andrej Karpathy's US Job Market Visualizer asked an LLM to rate each of ${k.pages_in_source} US occupations from 0 to 10 for digital AI exposure, from BLS Handbook text about the whole occupation, not task by task. Matched to ${k.n} of our jobs through the same BLS crosswalks, its rank correlation with our AI share now is ${k.spearman_now.toFixed(2)}, and ${k.spearman_agi.toFixed(2)} with the share AI could do at the AGI limit. On the ${k.n_observed} of those jobs with usage data, his rating and ours agree about equally well with observed Claude use (${k.spearman_llm_vs_observed.toFixed(2)} and ${k.spearman_ours_vs_observed_same_jobs.toFixed(2)}). The ranks differ by 30 percentile points or more for ${k.gaps_30} jobs, listed below. Several of our jobs can share one US occupation, so the ${k.n} points are not all independent. His ratings are rough LLM estimates, and we do not show them per job.` }; })()] : []),
      { s: `${val.coverage.with_aei} / ${val.coverage.isco_occupations}`, v: "Coverage", h: "How many jobs have real usage data?", p: `All ${val.coverage.isco_occupations} occupations have ILO task scores. ${val.coverage.with_aei} also match a US occupation with Anthropic usage data; the rest show capability only. The task scores we use differ from the ILO's own published occupation means by at most ${val.coverage.a1_mean_max_abs_diff}.` },
    ];
    if (val.karpathy_check && $("#kc")) { const k = val.karpathy_check, li = (a) => a.map((d) => `<li><a href="index.html#job=${d.isco}">${esc(d.title)}</a>: ${esc(d.reason)}.</li>`).join("");
      $("#kc").innerHTML = `<h2>Where the independent AI rating disagrees</h2>
        <p>The six largest gaps each way between our AI share now and <a href="${k.source}">Karpathy's LLM rating</a> (<a href="${k.repo}">repository</a>), by rank. The reason comes from our own task data.</p>
        <h3>We rate the job lower</h3><ul class="small">${li(k.we_rate_lower)}</ul>
        <h3>We rate the job higher</h3><ul class="small">${li(k.we_rate_higher)}</ul>
        <p class="small muted">The higher cases show a weakness of scoring tasks one by one: a job's task list can include paperwork and planning that AI can do even when most of the working day is physical or with people, because every task counts equally.</p>`; }
    $("#checks").innerHTML = items.map((i) => `<li><div><div class="score">${esc(i.s)}</div><div class="verdict${i.warn ? " warn" : ""}">${esc(i.v)}</div></div><div><h3>${esc(i.h)}</h3><p>${esc(i.p)}</p></div></li>`).join("");
    // METR frontier chart (log scale)
    const pts = val.metr.frontier.map((f) => ({ m: f.model, d: new Date(f.release), h: f.h50_min }));
    const W = 640, H = 300, L = 56, R = 20, T = 16, B = 34;
    const t0 = new Date("2023-01-01"), t1 = new Date("2026-06-01");
    const x = (d) => L + ((d - t0) / (t1 - t0)) * (W - L - R);
    const lo = Math.log2(2), hi = Math.log2(1440);
    const y = (h) => T + (1 - (Math.log2(h) - lo) / (hi - lo)) * (H - T - B);
    const ticks = [[2, "2 min"], [8, "8 min"], [30, "30 min"], [120, "2 h"], [480, "8 h"], [1440, "24 h"]];
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="METR 50% time horizon by model release date, log scale">`;
    s += `<g class="grid">${ticks.map(([v]) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`).join("")}</g>`;
    s += `<g class="axis">${ticks.map(([v, l]) => `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${l}</text>`).join("")}${[2023, 2024, 2025, 2026].map((yr) => `<text x="${x(new Date(yr + "-01-01"))}" y="${H - 10}" text-anchor="middle">${yr}</text>`).join("")}</g>`;
    const tr = val.metr.trend;
    const fy = (d) => d.getFullYear() + (d - new Date(d.getFullYear() + "-01-01")) / 3.15576e10;
    const lineY = (d) => Math.pow(2, tr.intercept + tr.doublings_per_year * fy(d));
    s += `<path d="M${x(t0)},${y(lineY(t0))}L${x(t1)},${y(lineY(t1))}" stroke="#2a4fd6" stroke-width="2" stroke-dasharray="5 4" fill="none"/>`;
    s += pts.map((p) => `<circle cx="${x(p.d)}" cy="${y(p.h)}" r="5" fill="#2a4fd6" stroke="#fff" stroke-width="2"><title>${esc(p.m)}: ${fmtV(p.h, "h")}</title></circle>`).join("");
    const lp = pts[pts.length - 1];
    s += `<text class="lab" x="${x(lp.d) - 8}" y="${y(lp.h) - 10}" text-anchor="end">${esc(lp.m)}: ${fmtV(lp.h, "h")}</text>`;
    s += `<text class="lab" x="${x(pts[0].d) + 8}" y="${y(pts[0].h) - 12}">${esc(pts[0].m)}: ${fmtV(pts[0].h, "h")}</text></svg>`;
    $("#metr-chart").innerHTML = s + `<p class="small muted">Dashed line: fitted trend, one doubling every ${tr.doubling_months.toFixed(1)} months (bootstrap 10th–90th percentile ${tr.doubling_months_p10.toFixed(1)}–${tr.doubling_months_p90.toFixed(1)}). Log scale.</p>`;
  }

  /* phones: the rail folds into a menu button */
  const tog = $(".rail-toggle");
  if (tog) tog.addEventListener("click", () => { const open = tog.getAttribute("aria-expanded") !== "true"; tog.setAttribute("aria-expanded", String(open)); document.documentElement.classList.toggle("nav-open", open); });

  const run = { index: home, jobs, roles, profile, agi, countries, method, validation }[page] || fillCommon;
  run().catch((err) => { console.error(err); const m = $("main"); m && m.insertAdjacentHTML("afterbegin", `<p class="note">The data did not load (${esc(err.message)}). Refresh the page; if it keeps failing, the data files may be missing.</p>`); });
})();
