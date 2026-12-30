/* Task by Task: route planner, shared by the route page and the stress test (scripts/check_all.mjs).
   Pure function of the published data: no network, no DOM.

   Rules (the site's own planning assumptions, stated on the page):
   - Skill levels follow ISCO-08 major groups (ILOSTAT): 1-2 managers and professionals = 4,
     3 technicians = 3, 4-8 = 2, 9 elementary = 1. The ILO measures skill level by the work, by formal
     education and by on-the-job training or experience, so a level can be reached either way.
   - Never climb more than one skill level per step. Each climb is a real job one level up that is
     the closest at that level to the target role, never a move into management (unless you manage
     already) and never a job whose title is at risk at the AGI limit.
   - Durations are planning ranges in months, not measurements: one level up 12-36; a bridge job at
     about your level 12-24; a first step inside your current job 3-6; the final move 3-6 if the job
     before it is close or a published route, 6-12 if within reach, 12-24 if still a long way. */
(function (root) {
  "use strict";
  const SKILL = { 1: 4, 2: 4, 3: 3, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2, 9: 1 };
  const MONTHS = { climb: [12, 36], bridge: [12, 24], inside: [3, 6], lead: [24, 48], close: [3, 6], within: [6, 12], long: [12, 24] };
  const sk = (isco) => SKILL[isco[0]];
  // AI fluency: Zapier's four-level hiring rubric (Mar 2026); level 1 is Zapier's "Unacceptable", shown as "Starting out".
  // Months per level are planning assumptions: BCG finds regular use jumps after 5+ hours of training with coaching,
  // and Anthropic finds people get better with months of use. No source gives time per level.
  const FLUENCY = [null,
    { name: "Starting out", zapier: "Unacceptable", what: "AI is a light assist; how you work is mostly unchanged." },
    { name: "Capable", zapier: "Capable", what: "AI is built into your core work, with repeatable ways of using it and a clear effect." },
    { name: "Adoptive", zapier: "Adoptive", what: "You build AI systems and workflows that change how you and others work." },
    { name: "Transformative", zapier: "Transformative", what: "You redesign how the work itself is done, around AI." }];
  const FLUENCY_MONTHS = { 2: [1, 3], 3: [3, 6], 4: [6, 12] };
  function fluencyPlan(from, to) {
    const m = [0, 0]; for (let l = from + 1; l <= to; l++) { m[0] += FLUENCY_MONTHS[l][0]; m[1] += FLUENCY_MONTHS[l][1]; }
    return { from, to, months: m };
  }

  function band(r, isco) {
    const k = r.rank_by_isco[isco], pub = (r.from_titles || []).some((f) => f.isco === isco);
    return { k, pub, b: pub ? "A published route" : k <= 25 ? "Close" : k <= 80 ? "Within reach" : "A long way",
             key: pub || k <= 25 ? "close" : k <= 80 ? "within" : "long" };
  }

  // word overlap of two jobs' task lists, to keep a climb step related to the work you do now
  const STOP = new Set("and the of to in for or on with a an by as at from their other such including is are be into e g".split(" "));
  const WCACHE = new Map();
  function words(o) {
    if (!WCACHE.has(o.isco)) WCACHE.set(o.isco, new Set((o.title + " " + o.tasks.map((t) => t.t).join(" ")).toLowerCase()
      .replace(/[^a-z ]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.slice(0, 6))));
    return WCACHE.get(o.isco);
  }
  function overlap(a, b) { const A = words(a), B = words(b); let n = 0; for (const w of A) if (B.has(w)) n++; return n / (A.size + B.size - n || 1); }

  // a job one skill level up: among the 15 closest to role r at that level, the one most like the job you have now.
  // Never armed forces, never management for non-managers, never a job whose title is at risk at the AGI limit.
  function climbTo(r, lvl, from, occs) {
    const pool = occs.filter((c) => !c.isco.startsWith("0") && sk(c.isco) === lvl && c.isco !== from.isco
        && !(c.isco[0] === "1" && from.isco[0] !== "1") && c.agi.bucket !== "Title at risk")
      .sort((a, b) => r.rank_by_isco[a.isco] - r.rank_by_isco[b.isco]).slice(0, 15);
    return pool.map((c) => [c, overlap(from, c)]).sort((x, y) => y[1] - x[1] || r.rank_by_isco[x[0].isco] - r.rank_by_isco[y[0].isco])[0]?.[0] || null;
  }

  // a bridge at about your level: your own sub-major group or a close move, at most one level up, not management,
  // and at least 40 places closer to the role than where you are
  function bridgeFor(o, r, byCode) {
    const k = r.rank_by_isco[o.isco];
    const ok = (c) => c && c.isco !== o.isco && !(c.isco[0] === "1" && o.isco[0] !== "1") && sk(c.isco) <= sk(o.isco) + 1 && sk(c.isco) >= Math.min(sk(o.isco), r.skill_level) - 0 && r.skill_level - sk(c.isco) <= 1
      && r.rank_by_isco[c.isco] <= k - 40 && c.agi.bucket !== "Title at risk";
    const cands = [...o.moves.filter((m) => m.similarity >= 0.2).map((m) => byCode[m.isco]),
                   ...r.feeders.filter((f) => f.isco.slice(0, 2) === o.isco.slice(0, 2)).map((f) => byCode[f.isco])].filter(ok);
    return cands.sort((x, y) => r.rank_by_isco[x.isco] - r.rank_by_isco[y.isco])[0] || null;
  }

  function fieldRoute(o, r) { return (r.field_routes || []).find((f) => f.isco_prefixes.some((p) => o.isco.startsWith(p))) || null; }
  function insideStep(r) { return r.routes.find((x) => !/^From /.test(x.title)) || null; }

  function planRoute(o, r, occs, byCode, myFluency) {
    const steps = [];
    const start = band(r, o.isco), target = r.skill_level;
    let cur = o;
    // 1. climb one skill level at a time until within one level of the role
    while (!start.pub && target - sk(cur.isco) >= 2) {
      const nx = climbTo(r, sk(cur.isco) + 1, cur, occs);
      if (!nx) break;
      steps.push({ kind: "climb", isco: nx.isco, title: nx.title, from: sk(cur.isco), to: sk(nx.isco), rank: r.rank_by_isco[nx.isco], months: MONTHS.climb });
      cur = nx;
    }
    // 2. if still a long way, a bridge job at about this level, else a first step inside the current job
    let last = band(r, cur.isco);
    const fr = fieldRoute(o, r);
    if (!last.pub && last.key === "long") {
      const b = bridgeFor(cur, r, byCode);
      if (b) { steps.push({ kind: "bridge", isco: b.isco, title: b.title, rank: r.rank_by_isco[b.isco], months: MONTHS.bridge }); cur = b; last = band(r, cur.isco); }
      else if (cur === o) {
        const ins = fr ? { title: fr.title, detail: fr.detail } : insideStep(r);
        if (ins) steps.push({ kind: "inside", title: ins.title, detail: ins.detail, months: MONTHS.inside });
      }
    }
    // 2b. senior roles (a company's head of AI, an investor's AI operating partner) are filled from people who have led:
    // someone who has not managed must first lead AI work with a team and budget
    if (r.senior && o.isco[0] !== "1" && !steps.some((s) => s.isco && s.isco[0] === "1"))
      steps.push({ kind: "lead", title: "Lead an AI programme with a team and a budget", detail: "Senior AI roles go to people who have run AI work and answered for its results.", months: MONTHS.lead });
    // 3. the move into the role itself
    steps.push({ kind: "target", title: r.name, band: last.b, months: MONTHS[last.key] });
    const jobs = steps.reduce((a, s) => [a[0] + s.months[0], a[1] + s.months[1]], [0, 0]);
    // fluency is learned alongside the job steps, so it only lengthens the route when it takes longer than they do
    const me = myFluency || 1, need = (r.fluency || {}).level || 2;
    const fl = fluencyPlan(me, Math.max(me, need)); fl.need = need;
    const total = [Math.max(jobs[0], fl.months[0]), Math.max(jobs[1], fl.months[1])];
    return { start, steps, total, jobs, fluency: fl, field: fr };
  }

  const api = { planRoute, FLUENCY, fluencyPlan, band, bridgeFor, climbTo, overlap, SKILL, MONTHS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TBTRoute = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
