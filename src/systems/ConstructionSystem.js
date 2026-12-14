/** Keeps every buildable's plan (cost / unlock state) current and ticks cosmetic timers. */
export function updateConstruction(g, dt) {
  for (const s of g.buildables) {
    s.refreshPlan(g);
    if (s.workFlash > 0) s.workFlash -= dt;
    if (s.hitFlash > 0) s.hitFlash -= dt;
    if (s.update) s.update(dt);
  }
  g.blockers.length = 0;
  for (const w of g.walls) if (w.standing) g.blockers.push(w);
  for (const t of g.towers) if (t.standing) g.blockers.push(t);
}

/** What the fox could currently invest in (for hints / HUD). */
export function nearbyInvestable(g, x, reach) {
  let best = null, bd = 1e9;
  for (const s of g.investables) {
    const d = Math.abs(s.x - x);
    if (d < reach + (s.half || 0) && d < bd && (s.canInvest() || s.blocked || s.funded)) { best = s; bd = d; }
  }
  return best;
}
