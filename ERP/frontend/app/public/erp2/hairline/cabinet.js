/**
 * Cabinet: a four-drawer filing cabinet with nothing filed. At rest the second
 * drawer stands a little ajar and carries the bright edge. The drawer under the
 * pointer slides out on the 700ms curve and shows its bare floor; the ajar one
 * closes, later the farther it is. Each front has a cup pull and a label slot.
 * The slider is how far the chosen drawer slides, in world units.
 *
 * The pattern: discrete items, one at a time. Tweens, a hit test on the
 * cabinet's resting front plane (which never moves), drawers painted bottom to
 * top so a higher one covers a lower one, and an empty state that is whole.
 */
const {
  Cam, clamp, facing, fit, hull, open, poly, proj, prism, put, rings, ringAt, rrect, run,
  tdone, tset, tval, tween, disposer, mk, pointer, reflect, register, solid,
} = HL;

const N = 4, W = 58, D = 60, PL = 6, DH = 26, TOP = 4, H = PL + N * DH + TOP, T = 2.4;
const AJAR = 1, AJAR_OUT = 12, MAX_OUT = 46, STEP = 40, BX = 6, BW = 1.3;

/** Drawer i, counted from the top: the heights of its front. */
const zTop = (i) => H - TOP - i * DH - 1;
const zBot = (i) => zTop(i) - DH + 2;

/** A run of points ordered left to right on screen. */
const LR = (pts) => (pts[0][0] <= pts[pts.length - 1][0] ? pts : pts.slice().reverse());

/** The open box of drawer i where it stands out of the cabinet by o: walls, an open top and a bare floor. */
function box(P, front, i, o) {
  const z0 = zBot(i) + 3, z1 = zTop(i) - 8, y1 = D + o;
  const r = Math.min(2, o / 2 - 0.1);
  const outer = rrect(BX, D, W - BX, y1, r, 4), inner = rrect(BX + BW, D + BW, W - BX - BW, y1 - BW, Math.max(0.2, r - BW), 4);
  const iF = LR(ringAt(P, run(inner, front), z1)), oT = LR(ringAt(P, run(outer, front), z1)), oB = LR(ringAt(P, run(outer, front), z0));
  return [
    [poly(hull(ringAt(P, outer, z0).concat(ringAt(P, outer, z1)))), "sil"],
    [poly(ringAt(P, inner, z1)), "nf"],
    // the bare floor, seen where it meets the far walls
    [open(ringAt(P, run(inner, (q) => !front(q)), z0 + 1)), "nf lo"],
    // the near walls, opaque from the rim down, so they hide the floor behind them
    [poly([...iF, oT[oT.length - 1], ...oB.slice().reverse(), oT[0]]), "fo"],
    [open(oT), "nf lo"],
    [open(iF), "nf"],
    [open([oT[0], ...oB, oT[oT.length - 1]]), "nf sil"],
  ];
}

/** Drawer i's front plate, standing out by o: its back edge, its face, the cup pull and the label slot. */
function plate(P, i, o) {
  const zb = zBot(i), zt = zTop(i), y = D + T + o, cx = W / 2;
  const on = (ring, yy) => poly(ring.map((q) => P(q.u, yy, q.v)));
  const shape = rrect(2.5, zb, W - 2.5, zt, 2.5, 4);
  return {
    back: on(shape, y - T),
    face: on(shape, y),
    pull: on(rrect(cx - 11, zb + 5, cx + 11, zb + 10, 2.2, 4), y),
    lip: on(rrect(cx - 9.5, zb + 7.4, cx + 9.5, zb + 8.8, 0.7, 3), y),
    slot: on(rrect(cx - 7, zb + 14, cx + 7, zb + 20.5, 1, 3), y),
    card: on(rrect(cx - 5.6, zb + 15.2, cx + 5.6, zb + 19.3, 0.5, 3), y),
  };
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let reach = value;

  // Fitted to the cabinet with its top drawer out at the slider's far end, so no pose leaves the frame.
  const C = Cam(45, 0.5, 1.64);
  fit(C, [[0, 0, 0], [W, 0, 0], [0, D + T + MAX_OUT, zBot(N - 1)], [W, D + T + MAX_OUT, 0], [0, 0, H], [W, 0, H], [0, D + T + MAX_OUT, zTop(0)]], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const [pr, pi] = rings(2, 2, W - 2, D - 2, 3, 1);
  reflect(svg, g, P, front, pr, 0, 14);
  put(solid(g), prism(P, front, pr, pi, 0, PL));
  const [br, bi] = rings(0, 0, W, D, 4, 1.6);
  put(solid(g), prism(P, front, br, bi, PL, H));
  // the openings in the face, seen only when a drawer stands out of them
  for (let i = 0; i < N; i++) mk("path", { d: poly(rrect(2.5, zBot(i), W - 2.5, zTop(i), 2.5, 4).map((q) => P(q.u, D, q.v))), class: "nf lo" }, g);

  // Bottom to top: a higher drawer standing out covers the one below it.
  const drawers = [];
  for (let i = N - 1; i >= 0; i--) {
    const grp = mk("g", {}, g);
    const walls = [0, 1, 2, 3, 4, 5, 6].map(() => mk("path", {}, grp));
    const el = {};
    for (const [k, cls] of [["back", "lo"], ["face", "sil"], ["pull", "nf"], ["lip", "nf lo"], ["slot", "nf"], ["card", "nf lo"]]) el[k] = mk("path", { class: cls }, grp);
    const rest = i === AJAR ? AJAR_OUT : 0;
    drawers[i] = { walls, el, rest, o: tween(rest), drawn: NaN };
  }

  function draw(i, o) {
    const dr = drawers[i];
    if (o === dr.drawn) return;
    dr.drawn = o;
    const parts = o > 5 ? box(P, front, i, o) : [];
    dr.walls.forEach((el, k) => {
      el.setAttribute("d", parts[k] ? parts[k][0] : "");
      el.setAttribute("class", parts[k] ? parts[k][1] : "nf");
    });
    const q = plate(P, i, o);
    for (const k in dr.el) dr.el[k].setAttribute("d", q[k]);
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    drawers.forEach((dr, i) => { draw(i, tval(dr.o, now)); if (!tdone(dr.o, now)) moving = true; });
    return moving;
  });
  bag.add(B.unregister);

  // The hit test reads the cabinet's closed front plane, which never moves:
  // the pointer is solved onto it as (x, z), and z says which drawer.
  const O = P(0, D + T, 0), ax = P(1, D + T, 0), az = P(0, D + T, 1);
  const ex = [ax[0] - O[0], ax[1] - O[1]], ez = [az[0] - O[0], az[1] - O[1]], det = ex[0] * ez[1] - ex[1] * ez[0];
  function hit([sx, sy]) {
    const qx = sx - O[0], qy = sy - O[1];
    const x = (qx * ez[1] - qy * ez[0]) / det, z = (ex[0] * qy - ex[1] * qx) / det;
    if (x < -6 || x > W + 6 || z < PL - 2 || z > H + 2) return -1;
    return clamp(Math.floor((H - TOP - z) / DH), 0, N - 1);
  }

  let act = -1;
  /** Opens drawer a (-1 closes it and sets the ajar one back). The others close, later the farther they are. */
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    drawers.forEach((dr, i) => {
      const to = a < 0 ? dr.rest : i === a ? reach : 0;
      tset(dr.o, to, now, i === a ? 0 : Math.abs(i - from) * STEP);
      dr.el.face.classList.toggle("hi", a < 0 ? i === AJAR : i === a);
    });
    read.textContent = a < 0 ? "rest" : `drawer ${a + 1} · 0`;
    B.wake();
  }
  drawers[AJAR].el.face.classList.add("hi");

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { reach = v; if (act >= 0) { tset(drawers[act].o, reach, performance.now(), 0); B.wake(); } },
    destroy: bag.dispose,
  };
}

hairline({
  name: "cabinet",
  means: "A filing cabinet with nothing filed: the drawer under the pointer slides out and shows a bare floor.",
  rules: [1, 2, 5, 8],
  range: [22, 34, 46],
  tour: [[190, 114], [190, 188], null],
  mount,
});
