/**
 * Card index: a wooden index drawer holding six blank record cards, stood at
 * the back with the front of the drawer still empty. The card under the
 * pointer stands upright and lifts out; the cards around it slide apart to
 * make room, staggered outwards from it on the 700ms tween. At rest one card
 * is half pulled and bright. The slider is the stagger, in ms.
 *
 * The pattern: discrete items. Tweens, a stagger by distance, and a hit test
 * on static bands along the cards' resting top edges, so a card lifting out
 * from under the pointer cannot change the choice.
 */
const {
  Cam, clamp, facing, fillet, fit, hull, open, poly, prism, proj, put, rad, rings, ringAt, rrect, run, seg, solid,
  tdone, tset, tval, tween, disposer, mk, pointer, register,
} = HL;

const N = 6, W = 60, H = 40, G = 10, XC = 12, TK = 1.4;
const REST = -14, LIFT = 24, SPREAD = 6, MARK = 3, MARK_A = -4, MARK_Z = 9;
const X0 = -4, X1 = 84, Y0 = -6, Y1 = W + 6, WH = 24, WR = 5, WT = 2.4;
const PX = X1 + 5, PY0 = Y0 - 3, PY1 = Y1 + 3, PZ0 = -2, PZ1 = WH + 5;

/** A run of points ordered left to right on screen. */
const LR = (pts) => (pts[0][0] <= pts[pts.length - 1][0] ? pts : pts.slice().reverse());

/** The drawer's body, which never moves: `far` is painted before the cards, `near` after them; each entry is [d, class]. */
function drawer(P, front, outer, inner) {
  const far = [
    [poly(hull(ringAt(P, outer, 0).concat(ringAt(P, outer, WH)))), "sil"],
    [poly(ringAt(P, inner, WH)), "nf"],
    [open(ringAt(P, run(inner, (q) => !front(q)), 2.5)), "nf lo"],
  ];
  const iF = LR(ringAt(P, run(inner, front), WH)), oT = LR(ringAt(P, run(outer, front), WH)), oB = LR(ringAt(P, run(outer, front), 0));
  const near = [
    [poly([...iF, oT[oT.length - 1], ...oB.slice().reverse(), oT[0]]), "fo"],
    [open(oT), "nf lo"],
    [open(iF), "nf"],
    [open([oT[0], ...oB, oT[oT.length - 1]]), "nf sil"],
  ];
  return { far, near };
}

/** The drawer front, a slab a little larger than the body: a label holder left empty, the pull, and the end of the card rod. */
function drawerFront(g, P, front) {
  const [fr, fi] = rings(X1, PY0, PX, PY1, 2.5, 1.1);
  put(solid(g), prism(P, front, fr, fi, PZ0, PZ1));
  const on = (r) => poly(r.map((q) => P(PX, q.u, q.v)));
  const cy = (PY0 + PY1) / 2;
  mk("path", { d: on(rrect(cy - 9, 17, cy + 9, 23, 1.2, 3)), class: "nf lo" }, g);
  mk("path", { d: on(rrect(cy - 13, 7.5, cy + 13, 14, 3, 5)), class: "nf" }, g);
  mk("path", { d: on(rrect(cy - 11, 9, cy + 11, 12, 1.5, 5)), class: "nf lo" }, g);
  mk("path", { d: on(rrect(cy - 2, 2, cy + 2, 5, 1.5, 3)), class: "nf lo" }, g);
}

/** Card i at shift dx, leaning th degrees (negative leans back) and lifted by `lift`: its back, its face and its one header line. */
function pose(P, shape, i, dx, th, lift) {
  const xb = XC + i * G + dx, s = Math.sin(rad(th)), c = Math.cos(rad(th));
  const w = (u, v) => P(xb + v * s, u, v * c + lift);
  const wb = (u, v) => P(xb + v * s - TK * c, u, v * c + TK * s + lift);
  return {
    back: poly(shape.map((p) => wb(p[0], p[1]))),
    face: poly(shape.map((p) => w(p[0], p[1]))),
    head: seg(w(5, H - 7), w(W - 5, H - 7)),
  };
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let stag = value;

  // Fitted with the front card lifted, so nothing leaves the frame in any pose.
  const C = Cam(45, 0.5, 2.1);
  fit(C, [[X0, Y0, 0], [PX, PY1, PZ0], [PX, PY0, PZ0], [X0, Y1, 0], [X0, Y0, H], [XC + (N - 1) * G + SPREAD, 0, H + LIFT], [XC, W, H + LIFT]], 200, 166);
  const P = proj(C), front = facing(C);
  const outer = rrect(X0, Y0, X1, Y1, WR, 6), inner = rrect(X0 + WT, Y0 + WT, X1 - WT, Y1 - WT, WR - WT, 6);
  const paths = drawer(P, front, outer, inner);
  const shape = fillet([[0, 0], [W, 0], [W, H], [0, H]], [1, 1, 3, 3]);

  const g = mk("g", {}, svg);
  for (const [d, cls] of paths.far) mk("path", { d, class: cls }, g);
  const rest = (i) => (i === MARK ? [MARK_A, MARK_Z] : [REST, 0]);
  const cards = [];
  for (let i = 0; i < N; i++) {
    const grp = mk("g", {}, g);
    const back = mk("path", { class: "lo" }, grp), face = mk("path", { class: "sil" }, grp), head = mk("path", { class: "nf lo" }, grp);
    const [a0, z0] = rest(i);
    cards.push({ back, face, head, a: tween(a0), z: tween(z0), x: tween(0) });
  }
  for (const [d, cls] of paths.near) mk("path", { d, class: cls }, g);
  drawerFront(g, P, front);

  // Hit bands: oblique strips along the RESTING top edges. They never move, and nothing draws them.
  const top = (i) => P(XC + i * G + H * Math.sin(rad(REST)), W / 2, H * Math.cos(rad(REST)));
  const c0 = top(0), c1 = top(1), d = [c1[0] - c0[0], c1[1] - c0[1]];
  const py0 = P(0, 0, 0), py1 = P(0, 1, 0), ey = [py1[0] - py0[0], py1[1] - py0[1]];
  const HALF = W / 2 + 4, det = d[0] * ey[1] - d[1] * ey[0];

  /** The card whose band holds the point, in the band's own (s, r) coordinates; -1 outside. */
  function hit([x, y]) {
    const qx = x - c0[0], qy = y - c0[1];
    const s = (qx * ey[1] - qy * ey[0]) / det, r = (d[0] * qy - d[1] * qx) / det;
    if (Math.abs(r) > HALF || s < -0.6 || s > N - 0.4) return -1;
    return clamp(Math.round(s), 0, N - 1);
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    cards.forEach((cd, i) => {
      const q = pose(P, shape, i, tval(cd.x, now), tval(cd.a, now), tval(cd.z, now));
      cd.back.setAttribute("d", q.back); cd.face.setAttribute("d", q.face); cd.head.setAttribute("d", q.head);
      if (!tdone(cd.a, now) || !tdone(cd.z, now) || !tdone(cd.x, now)) moving = true;
    });
    return moving;
  });
  bag.add(B.unregister);

  let act = -1;
  function light(a) {
    const lit = a < 0 ? MARK : a;
    cards.forEach((cd, i) => { cd.face.classList.toggle("hi", i === lit); cd.head.classList.toggle("lo", i !== lit); });
    read.textContent = a < 0 ? "rest" : `card ${String(a + 1).padStart(2, "0")} · blank`;
  }
  /** Pulls card a (-1 puts them all back). The others slide apart from it; the stagger spreads out from the card pulled, or the one let go. */
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    cards.forEach((cd, i) => {
      const delay = Math.abs(i - from) * stag, [a0, z0] = rest(i);
      const shift = a < 0 || i === a ? 0 : Math.sign(i - a) * SPREAD / Math.abs(i - a);
      tset(cd.a, a < 0 ? a0 : i === a ? 0 : REST, now, delay);
      tset(cd.z, a < 0 ? z0 : i === a ? LIFT : 0, now, delay);
      tset(cd.x, shift, now, delay);
    });
    light(a);
    B.wake();
  }
  light(-1);

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { stag = v; },
    destroy: bag.dispose,
  };
}

hairline({
  name: "cardindex",
  means: "An index drawer of blank record cards: the card under the pointer lifts out, and the others part around it.",
  rules: [1, 2, 5, 8],
  range: [0, 45, 90],
  tour: [[153, 106], [197, 128], null],
  mount,
});
