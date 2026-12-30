/* Task by Task: route planner, shared by the route page and the stress test (scripts/check_all.mjs).
   Pure function of the published data: no network, no DOM.

   Rules (the site's own planning assumptions, stated on the page):
   - Skill levels follow ISCO-08 major groups (ILOSTAT): 1-2 managers and professionals = 4,
     3 technicians = 3, 4-8 = 2, 9 elementary = 1. The ILO measures skill level by the work, by formal
     education and by on-the-job training or experience, so a level can be reached either way.
   - Never climb more than one skill level per step. Each climb is a real job one level up, in the closer
     half of jobs to the target role, chosen by evidence that people make that move: first observed moves
     in the US Current Population Survey, then O*NET related occupations, then the same ISCO group. Never
     a move into management (unless you manage already), never a job whose title is at risk at the AGI limit.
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

  // Evidence that people really go from job a to job b (mob = site/data/mobility.json):
  //   moves: workers seen moving a -> b between two monthly US Current Population Survey interviews (b -> a counts half);
  //   onet:  O*NET lists the two as related occupations (its Primary tiers; Supplemental is too loose); group: same ISCO minor (3-digit) or sub-major (2-digit) group.
  // Returns {cls, n, basis}: cls 3 = 2+ sampled moves, 2 = O*NET, 1 = a single sampled move or the same group, 0 = none (word overlap then only breaks ties).
  const MIN_MOVES = 2;
  function evidence(a, b, mob) {
    const f = ((mob && mob.moves[a.isco]) || {})[b.isco] || 0, r = ((mob && mob.moves[b.isco]) || {})[a.isco] || 0, n = f + r / 2;
    if (n >= MIN_MOVES) return { cls: 3, n, basis: "moves", fwd: f, share: mob.out_total[a.isco] ? f / mob.out_total[a.isco] : 0 };
    const t = Math.max(((mob && mob.onet[a.isco]) || {})[b.isco] || 0, ((mob && mob.onet[b.isco]) || {})[a.isco] || 0);
    if (t >= 2) return { cls: 2, n: t, basis: "onet" };
    if (n >= 1) return { cls: 1, n, basis: "moves", fwd: f, share: mob.out_total[a.isco] ? f / mob.out_total[a.isco] : 0 };
    if (a.isco.slice(0, 3) === b.isco.slice(0, 3)) return { cls: 1, n: 2, basis: "group" };
    if (a.isco.slice(0, 2) === b.isco.slice(0, 2)) return { cls: 1, n: 1, basis: "group" };
    return { cls: 0, n: 0, basis: "words" };
  }
  const better = (x, y) => y.ev.cls - x.ev.cls || y.ev.n - x.ev.n;

  // a job one skill level up, heading toward role r: among jobs at that level in the closer half to the role,
  // the one with the strongest evidence that people from your job move there. Never armed forces, never
  // management for non-managers, never a job whose title is at risk at the AGI limit.
  function climbTo(r, lvl, from, occs, mob) {
    const all = occs.filter((c) => !c.isco.startsWith("0") && sk(c.isco) === lvl && c.isco !== from.isco
        && !(c.isco[0] === "1" && from.isco[0] !== "1") && c.agi.bucket !== "Title at risk")
      .sort((a, b) => r.rank_by_isco[a.isco] - r.rank_by_isco[b.isco]);
    // closeness to the role comes first (thirds of the closer half), evidence decides within a third;
    // if nothing in the closer half has evidence, look across the whole level before falling back to wording
    const half = Math.max(15, Math.ceil(all.length / 2)), third = Math.ceil(half / 3);
    const top15 = new Set(all.slice(0, 15).map((c) => c.isco));
    const scored = all.map((c, i) => ({ c, i, tier: i < half ? Math.floor(i / third) : 3, ev: evidence(from, c, mob), w: overlap(from, c) }));
    const withEv = scored.filter((x) => x.ev.cls >= 2 || (x.ev.cls === 1 && x.tier < 3))
      .sort((x, y) => x.tier - y.tier || better(x, y) || x.i - y.i);
    if (withEv.length) return Object.assign({}, withEv[0].c, { ev: withEv[0].ev });
    // no evidence at all: the old rule, among the 15 closest to the role, as a labelled last resort
    const w = scored.filter((x) => top15.has(x.c.isco)).sort((x, y) => y.w - x.w || r.rank_by_isco[x.c.isco] - r.rank_by_isco[y.c.isco])[0];
    return w ? Object.assign({}, w.c, { ev: w.ev }) : null;
  }

  // a bridge at about your level: at most one level up, within one level of the role, not management,
  // at least 40 places closer to the role than where you are, and backed by evidence that people move there
  function bridgeFor(o, r, byCode, mob) {
    const k = r.rank_by_isco[o.isco];
    const ok = (c) => c && c.isco !== o.isco && !c.isco.startsWith("0") && !(c.isco[0] === "1" && o.isco[0] !== "1") && sk(c.isco) <= sk(o.isco) + 1 && sk(c.isco) >= Math.min(sk(o.isco), r.skill_level) && r.skill_level - sk(c.isco) <= 1
      && r.rank_by_isco[c.isco] <= k - 40 && c.agi.bucket !== "Title at risk";
    const cands = Object.values(byCode).filter(ok).map((c) => ({ c, ev: evidence(o, c, mob) })).filter((x) => x.ev.cls >= 2)
      .sort((x, y) => better(x, y) || r.rank_by_isco[x.c.isco] - r.rank_by_isco[y.c.isco]);
    return cands.length ? Object.assign({}, cands[0].c, { ev: cands[0].ev }) : null;
  }

  // Evidence graph: an edge a -> b when people are seen moving between them (CPS), O*NET lists them as related,
  // or they share an ISCO minor or sub-major group. Built once per data set.
  const GRAPH = new WeakMap();
  function graph(occs, mob) {
    const key = mob || occs; if (GRAPH.has(key)) return GRAPH.get(key);
    const by = Object.fromEntries(occs.map((c) => [c.isco, c])), adj = {};
    const add = (a, b) => { if (a !== b && by[a] && by[b]) { (adj[a] ||= new Set()).add(b); (adj[b] ||= new Set()).add(a); } };
    if (mob) { for (const [a, d] of Object.entries(mob.moves)) for (const b of Object.keys(d)) add(a, b);
               for (const [a, d] of Object.entries(mob.onet)) for (const b of Object.keys(d)) add(a, b); }
    const g3 = {}; for (const c of occs) (g3[c.isco.slice(0, 3)] ||= []).push(c.isco);
    for (const m of Object.values(g3)) for (const a of m) for (const b of m) add(a, b);
    const g2 = {}; for (const c of occs) (g2[c.isco.slice(0, 2)] ||= []).push(c.isco);
    for (const m of Object.values(g2)) for (const a of m) for (const b of m) add(a, b);
    const G = { by, adj }; GRAPH.set(key, G); return G;
  }
  const COST = { 3: 0, 2: 0.3, 1: 0.6 };
  // Cheapest chain of evidenced moves from job o to a job from which the role is one move away:
  // close to the role (rank <= 25, else <= 80, or a published route), at most one skill level below it.
  // Each hop goes up at most one level and never down, never into management (unless you manage already),
  // never through armed forces or a job whose title is at risk. At most 3 hops (4 if 3 find nothing).
  function pathTo(o, r, occs, mob, maxHops) {
    const { by, adj } = graph(occs, mob), pub = new Set((r.from_titles || []).map((f) => f.isco).filter(Boolean));
    const okNode = (c) => !c.isco.startsWith("0") && !(c.isco[0] === "1" && o.isco[0] !== "1") && c.agi.bucket !== "Title at risk";
    // the role's core: its 5 closest jobs by tasks. A chain ends on a core job, a published route, or a job
    // people really move between with a core job, so that task wording alone cannot pick the last job.
    const core = Object.keys(r.rank_by_isco).filter((k) => by[k]).sort((a, b) => r.rank_by_isco[a] - r.rank_by_isco[b]).slice(0, 5);
    const anchored = (c) => pub.has(c.isco) || core.includes(c.isco) || core.some((k) => evidence(c, by[k], mob).cls >= 2);
    const entry = (c, lim) => (r.rank_by_isco[c.isco] <= lim || pub.has(c.isco)) && r.skill_level - sk(c.isco) <= 1 && sk(c.isco) <= r.skill_level && anchored(c);
    const dist = { [o.isco]: 0 }, prev = {}, hops = { [o.isco]: 0 }, done = new Set(), q = [o.isco];
    while (q.length) {
      q.sort((a, b) => dist[a] - dist[b]); const u = q.shift(); if (done.has(u)) continue; done.add(u);
      if (hops[u] >= (maxHops || 3)) continue;
      for (const v of adj[u] || []) {
        const c = by[v]; if (!okNode(c) || done.has(v)) continue;
        const up = sk(v) - sk(u); if (up > 1 || up < 0) continue;
        if (up === 0 && r.rank_by_isco[v] >= r.rank_by_isco[u]) continue;   // a sideways move must bring you closer to the role
        const ev = evidence(by[u], c, mob); if (!ev.cls || (up === 0 && ev.cls < 2 && u.slice(0, 3) !== v.slice(0, 3))) continue;   // sideways only on real moves, O*NET or within a minor group
        const d = dist[u] + 1 + COST[ev.cls] + (ev.cls === 3 ? 0.2 / (1 + ev.n) : 0);
        if (dist[v] === undefined || d < dist[v]) { dist[v] = d; prev[v] = u; hops[v] = hops[u] + 1; q.push(v); }
      }
    }
    // end where the chain is short and the role is close: published routes count as closest
    const score = (k) => dist[k] + (pub.has(k) ? 0 : r.rank_by_isco[k] / 10);
    for (const lim of [25, 80]) {
    const ends = Object.keys(dist).filter((k) => k !== o.isco && entry(by[k], lim)).sort((a, b) => score(a) - score(b));
    if (ends.length) { const path = []; for (let k = ends[0]; k !== o.isco; k = prev[k]) path.unshift(k);
      return path.map((k, i) => { const from = by[i ? path[i - 1] : o.isco]; return Object.assign({}, by[k], { ev: evidence(from, by[k], mob), prevTitle: from.title }); }); }
    }
    return null;
  }

  function fieldRoute(o, r) { return (r.field_routes || []).find((f) => f.isco_prefixes.some((p) => o.isco.startsWith(p))) || null; }
  function insideStep(r) { return r.routes.find((x) => !/^From /.test(x.title)) || null; }

  function planRoute(o, r, occs, byCode, myFluency, mob) {
    const steps = [];
    const start = band(r, o.isco), target = r.skill_level;
    let cur = o;
    // 1. a chain of evidenced moves to a job from which the role is one move away, when the role is a long way
    //    off or two or more skill levels up; otherwise go straight in
    let last = band(r, cur.isco);
    const fr = fieldRoute(o, r);
    const needPath = !start.pub && (target - sk(o.isco) >= 2 || start.key === "long");
    const path = needPath ? (pathTo(o, r, occs, mob, 3) || pathTo(o, r, occs, mob, 4)) : null;
    if (path) {
      for (const c of path) {
        const up = sk(c.isco) > sk(cur.isco);
        steps.push({ kind: up ? "climb" : "bridge", isco: c.isco, title: c.title, from: sk(cur.isco), to: sk(c.isco), rank: r.rank_by_isco[c.isco],
                     months: up ? MONTHS.climb : MONTHS.bridge, ev: c.ev, prev: c.prevTitle });
        cur = c;
      }
      last = band(r, cur.isco);
    } else if (needPath) {
      // no evidenced chain: the older rules, climbing by closeness to the role, then a bridge or a step inside your job
      while (target - sk(cur.isco) >= 2) {
        const nx = climbTo(r, sk(cur.isco) + 1, cur, occs, mob);
        if (!nx) break;
        steps.push({ kind: "climb", isco: nx.isco, title: nx.title, from: sk(cur.isco), to: sk(nx.isco), rank: r.rank_by_isco[nx.isco], months: MONTHS.climb, ev: nx.ev, prev: cur.title });
        cur = nx;
      }
      last = band(r, cur.isco);
      if (last.key === "long") {
        const b = bridgeFor(cur, r, byCode, mob);
        if (b) { steps.push({ kind: "bridge", isco: b.isco, title: b.title, rank: r.rank_by_isco[b.isco], months: MONTHS.bridge, ev: b.ev, prev: cur.title }); cur = b; last = band(r, cur.isco); }
        else if (cur === o) {
          const ins = fr ? { title: fr.title, detail: fr.detail } : insideStep(r);
          if (ins) steps.push({ kind: "inside", title: ins.title, detail: ins.detail, months: MONTHS.inside });
        }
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

  const api = { planRoute, pathTo, FLUENCY, fluencyPlan, band, bridgeFor, climbTo, overlap, evidence, SKILL, MONTHS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TBTRoute = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
