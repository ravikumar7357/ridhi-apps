/**
 * Columns: a bar chart with no data yet. A low plinth carries a row of seven
 * hollow column frames, each standing in its own socket, with a tick dot in
 * front of its foot. At rest the frames rise gently from left to right, with one
 * dip, and the tallest is bright. The pointer sets a place along the row; the
 * frames near it rise on their own springs and fall off with distance. The
 * slider is the radius, in columns.
 *
 * The pattern: a continuous field along one row (Terrain). The hit test reads
 * only the pointer's screen x against the resting column centres, which never
 * move, so a frame rising under the pointer cannot change the choice.
 */
const {
  Cam, clamp, facing, fit, poly, prism, proj, rings, ringAt, rrect, spring, stepS,
  flatDot, mk, place, pointer, put, register, disposer, solid,
} = HL;

const N = 7, W = 13, G = 19, HMAX = 74, PB = 7, M = 7, WALL = 1.7;
const REST = [16, 21, 19, 27, 33, 30, 40];
const X0 = -M, X1 = W + M + 4, Y0 = -M, Y1 = (N - 1) * G + W + M;

/** The share of full lift at u radii from the pointer: 1 → .31 at 42% → .09 at the edge and beyond. */
const falloff = (u) =>
  u <= 0 ? 1 : u <= 0.417 ? 1 - (u / 0.417) * 0.6875 : u <= 1 ? 0.3125 - ((u - 0.417) / 0.583) * 0.2185 : 0.094;

/** Column k's foot, counted left to right on screen: the row runs back along y, so column 1 is nearest. */
const footY = (k) => (N - 1 - k) * G;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.86);
  fit(C, [[X0, Y0, -PB], [X1, Y1, -PB], [X1, Y0, -PB], [X0, Y1, -PB], [0, footY(N - 1), HMAX], [0, footY(0), HMAX]], 200, 170);
  const P = proj(C), front = facing(C);
  let R = value, over = null;

  const g = mk("g", {}, svg), cols = [];
  const [pr, pi] = rings(X0, Y0, X1, Y1, 8, 2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));
  // Sockets and tick dots lie on the plinth, so they are painted before any frame.
  for (let k = 0; k < N; k++) {
    const y = footY(k);
    mk("path", { d: poly(ringAt(P, rrect(-1.6, y - 1.6, W + 1.6, y + W + 1.6, 4.2, 4), 0)), class: "nf lo" }, g);
  }
  const ticks = [];
  for (let k = 0; k < N; k++) {
    const dot = flatDot(g, C, 0.9, "dot off");
    place(dot, P(W + 5.5, footY(k) + W / 2, 0));
    ticks.push(dot);
  }
  // Back to front: the column furthest along the row stands at the back.
  for (let k = N - 1; k >= 0; k--) {
    const y = footY(k);
    const [ring, inner] = rings(0, y, W, y + W, 3.4, WALL);
    cols[k] = { k, ring, inner, sp: spring(REST[k], { eps: 0.04 }), el: solid(g), drawn: NaN };
  }
  const tallest = cols.reduce((a, b) => (REST[b.k] > REST[a.k] ? b : a));
  let lit = null;

  /** Bright frame and its tick dot: one place, one meaning. */
  function light(col) {
    if (col === lit) return;
    if (lit) { lit.el.sil.classList.remove("hi"); ticks[lit.k].setAttribute("class", "dot off"); }
    lit = col;
    lit.el.sil.classList.add("hi");
    ticks[lit.k].setAttribute("class", "dot");
  }
  // A hollow frame: its silhouette, and the whole opening at the top in place of a crease.
  function drawCol(c) {
    const h = c.sp.x;
    if (h === c.drawn) return;
    c.drawn = h;
    c.el.sil.setAttribute("d", prism(P, front, c.ring, c.inner, 0, h).sil);
    c.el.cr.setAttribute("d", poly(ringAt(P, c.inner, h)));
  }

  const B = register(stage, (dt) => {
    let moving = false;
    for (const c of cols) { if (stepS(c.sp, dt)) moving = true; drawCol(c); }
    return moving;
  });
  bag.add(B.unregister);
  light(tallest);

  // Screen x of each resting column centre; the row's step on screen is even, so position is linear in x.
  const cx = (k) => P(W / 2, footY(k) + W / 2, 0)[0];
  const x0 = cx(0), step = cx(1) - cx(0);
  const top = P(0, footY(N - 1), HMAX)[1] - 10, bottom = P(X1, Y1, -PB)[1];

  /** The place along the row under the pointer, in columns from the first; null off the chart. */
  function placeUnder(sx, sy) {
    const at = (sx - x0) / step;
    return at < -0.7 || at > N - 0.3 || sy < top || sy > bottom ? null : at;
  }

  function retarget() {
    for (const c of cols) c.sp.t = over === null ? REST[c.k] : REST[c.k] + (HMAX - REST[c.k]) * falloff(Math.abs(c.k - over) / R);
    const near = over === null ? tallest : cols[clamp(Math.round(over), 0, N - 1)];
    light(near);
    read.textContent = over === null ? "rest" : `col ${near.k + 1} · 0`;
    B.wake();
  }

  bag.add(pointer(stage, {
    move: (p) => { over = placeUnder(p[0], p[1]); retarget(); },
    leave: () => { over = null; retarget(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { R = clamp(v, 0.5, N); if (over !== null) retarget(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "columns",
  means: "An empty bar chart: hollow columns on a plinth rise near the pointer, and each one reads zero.",
  rules: [1, 3, 5, 9],
  range: [1, 1.8, 3],
  tour: [[150, 200], [240, 150], null],
  mount,
});
