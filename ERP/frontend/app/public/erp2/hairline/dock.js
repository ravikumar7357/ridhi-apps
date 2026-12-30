/**
 * Dock: a loading dock with nothing to ship. A warehouse wall stands on a
 * raised platform, three bays in its face, each closed by a roll-up shutter
 * under its drum. The pointer picks a bay: its shutter rolls up on the 700ms
 * tween and shows the bay inside, bare floor and back wall; the other shutters
 * ease shut, staggered outwards from it. At rest one shutter is a quarter up
 * and bright. The slider is how far the picked shutter opens.
 *
 * The pattern: discrete items. Tweens, a stagger by distance, and a hit test
 * on the wall's own plane, which never moves, so a shutter rolling up cannot
 * change the choice.
 */
const {
  Cam, fit, facing, lerp, poly, prism, proj, put, rings, rrect, seg, solid,
  tween, tset, tval, tdone, disposer, mk, pointer, register,
} = HL;

const L = 154, D = 34, LEDGE = 26, PH = 16, BH = 58, DH = 44, DW = 34, GAP = 14, M = 12, BD = 16;
const Z0 = PH, Z1 = PH + DH, DRUM = 7, SLAT = 7, STEP = 60;
const BAYS = [0, 1, 2].map((i) => M + i * (DW + GAP));
/** Rest: the first shutter just off the sill, the middle one shut, the last a quarter up and bright. */
const REST = [0.08, 0, 0.3], MARK = 2;

/** The part of segment a-b inside the convex quad q (screen points), or null. */
function clip(a, b, q) {
  const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2;
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 4; i++) {
    const e = q[i], f = q[(i + 1) % 4];
    let nx = e[1] - f[1], ny = f[0] - e[0];
    if (nx * (cx - e[0]) + ny * (cy - e[1]) < 0) { nx = -nx; ny = -ny; }
    const num = nx * (a[0] - e[0]) + ny * (a[1] - e[1]), den = nx * (b[0] - a[0]) + ny * (b[1] - a[1]);
    if (den === 0) { if (num < 0) return null; continue; }
    if (den > 0) t0 = Math.max(t0, -num / den); else t1 = Math.min(t1, -num / den);
  }
  if (t0 >= t1) return null;
  const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  return [at(t0), at(t1)];
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let reach = value;

  const C = Cam(45, 0.5, 1.6);
  fit(C, [[-8, -8, 0], [L + 8, D + LEDGE, 0], [L + 8, -8, 0], [-8, D + LEDGE, 0], [0, 0, PH + BH], [L, 0, PH + BH]], 200, 166);
  const P = proj(C), front = facing(C);
  const F = (x, z) => P(x, D, z);

  const g = mk("g", {}, svg);
  // The platform, then the wall standing on it: back to front.
  const [pr, pi] = rings(-8, -8, L + 8, D + LEDGE, 6, 2);
  put(solid(g), prism(P, front, pr, pi, 0, PH));
  const [wr, wi] = rings(0, 0, L, D, 4, 1.6);
  put(solid(g), prism(P, front, wr, wi, PH, PH + BH));

  const bays = BAYS.map((a, i) => {
    const quad = [F(a, Z0), F(a + DW, Z0), F(a + DW, Z1), F(a, Z1)];
    const hole = mk("path", { d: poly(rrect(a, Z0, a + DW, Z1, 1.5, 3).map((q) => F(q.u, q.v))), class: "nf" }, g);
    // Inside the bay: the floor along the left wall, the back corner, the back of the floor. Only what the opening shows.
    const inside = [
      [P(a, D, Z0), P(a, D - BD, Z0)],
      [P(a, D - BD, Z0), P(a, D - BD, Z1)],
      [P(a, D - BD, Z0), P(a + DW, D - BD, Z0)],
    ].map(([p, q]) => clip(p, q, quad)).filter(Boolean).map(([p, q]) => seg(p, q)).join("");
    mk("path", { d: inside, class: "nf" }, g);
    const shut = mk("path", {}, g), slats = mk("path", { class: "nf lo" }, g), bar = mk("path", { class: "nf" }, g);
    const [dr, di] = rings(a - 3, D, a + DW + 3, D + 5, 2, 0.9);
    put(solid(g), prism(P, front, dr, di, Z1, Z1 + DRUM));
    return { a, hole, shut, slats, bar, tw: tween(REST[i]), drawn: NaN };
  });

  // On the platform, in front of each bay: the dock plate a truck backs up to.
  for (const a of BAYS) {
    mk("path", { d: poly(rrect(a + 3, D + 3, a + DW - 3, D + LEDGE - 8, 1.5, 3).map((q) => P(q.u, q.v, PH))), class: "nf lo" }, g);
  }

  /** Bay b with its shutter up by o (0 shut, 1 into the drum): the shutter, its slats and rail, and the handle. */
  function drawBay(b, o) {
    if (o === b.drawn) return;
    b.drawn = o;
    const a = b.a, zb = lerp(Z0, Z1, o);
    b.shut.setAttribute("d", poly([F(a, zb), F(a + DW, zb), F(a + DW, Z1), F(a, Z1)]));
    let s = zb + 2 < Z1 ? seg(F(a + 1, zb + 2), F(a + DW - 1, zb + 2)) : "";
    for (let z = zb + 2 + SLAT; z < Z1 - 1; z += SLAT) s += seg(F(a + 1, z), F(a + DW - 1, z));
    b.slats.setAttribute("d", s);
    b.bar.setAttribute("d", zb + 5 < Z1 ? seg(F(a + DW / 2 - 6, zb + 4.5), F(a + DW / 2 + 6, zb + 4.5)) : "");
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    for (const b of bays) { drawBay(b, tval(b.tw, now)); if (!tdone(b.tw, now)) moving = true; }
    return moving;
  });
  bag.add(B.unregister);

  // The hit test: the pointer read on the wall's plane, which never moves, then the nearest bay along it.
  const o = F(0, 0), ex = [F(1, 0)[0] - o[0], F(1, 0)[1] - o[1]], ez = [F(0, 1)[0] - o[0], F(0, 1)[1] - o[1]];
  const det = ex[0] * ez[1] - ex[1] * ez[0];
  function hit([sx, sy]) {
    const qx = sx - o[0], qy = sy - o[1];
    const x = (qx * ez[1] - qy * ez[0]) / det, z = (ex[0] * qy - ex[1] * qx) / det;
    if (x < 0 || x > L || z < PH - 4 || z > Z1 + DRUM + 4) return -1;
    let best = 0;
    BAYS.forEach((a, i) => { if (Math.abs(x - a - DW / 2) < Math.abs(x - BAYS[best] - DW / 2)) best = i; });
    return best;
  }

  let act = -1;
  function light(a) {
    bays.forEach((b, i) => {
      const lit = a < 0 ? i === MARK : i === a;
      b.shut.classList.toggle("hi", lit); b.hole.classList.toggle("hi", lit);
    });
    read.textContent = a < 0 ? "rest" : `bay ${a + 1} · 0`;
  }
  /** Opens bay a (-1 puts every shutter back to rest). The stagger spreads out from the bay picked, or the one let go. */
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    bays.forEach((b, i) => tset(b.tw, a < 0 ? REST[i] : i === a ? reach : 0, now, Math.abs(i - from) * STEP));
    light(a);
    B.wake();
  }
  light(-1);

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { reach = v; if (act >= 0) { tset(bays[act].tw, reach, performance.now(), 0); B.wake(); } },
    destroy: bag.dispose,
  };
}

hairline({
  name: "dock",
  means: "A loading dock with nothing to ship: the bay under the pointer rolls its shutter up on an empty floor.",
  rules: [1, 2, 5, 8],
  range: [0.55, 0.8, 1],
  tour: [[137, 140], [191, 165], null],
  mount,
});
