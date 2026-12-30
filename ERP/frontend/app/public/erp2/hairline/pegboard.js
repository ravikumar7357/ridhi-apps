/**
 * Pegboard: a thread-spool stand with no spools on it. A rounded board holds a
 * 6 × 4 grid of bare spool pins, each a thin post on a washer. At rest the pin
 * tops ride a gentle wave and the tallest pin is bright. The pins near the
 * pointer rise on their own springs and fall off with distance; the pin under
 * the pointer takes the bright stroke. The slider is the radius, in cells.
 *
 * The pattern: a continuous field (Terrain). The hit test unprojects the pointer
 * onto each pin's own resting top, which never moves, and takes the nearest.
 */
const {
  Cam, clamp, facing, fit, prism, proj, rings, unproj, spring, stepS,
  mk, pointer, put, register, disposer, solid,
} = HL;

const NI = 5, NJ = 4, CELL = 18, PIN = 5.4, WASH = 9, WH = 1.6, HMAX = 68, PB = 6, M = 8;
// Every other row sits half a cell along, so no pin stands straight behind another in the 2:1 view.
const SHIFT = CELL / 2, EXI = NI * CELL + SHIFT, EXJ = NJ * CELL;

/** The share of full lift at u radii from the pointer: 1 → .31 at 42% → .09 at the edge and beyond. */
const falloff = (u) =>
  u <= 0 ? 1 : u <= 0.417 ? 1 - (u / 0.417) * 0.6875 : u <= 1 ? 0.3125 - ((u - 0.417) / 0.583) * 0.2185 : 0.094;

/** A pin's resting height: a slow wave across the board, highest at the back, so the empty stand is not a flat grid. */
const restHeight = (i, j) => 13 + 5 * (1 - j / (NJ - 1)) + 6 * Math.sin((i / (NI - 1)) * 3 + j * 0.5);

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.9);
  fit(C, [[-M, -M, -PB], [EXI + M, EXJ + M, -PB], [EXI + M, -M, -PB], [-M, EXJ + M, -PB], [0, 0, HMAX], [EXI, 0, HMAX]], 200, 172);
  const P = proj(C), front = facing(C);
  let R = value * CELL, over = null;

  const g = mk("g", {}, svg), pins = [];
  const [br, bi] = rings(-M, -M, EXI + M, EXJ + M, 10, 2.2);
  put(solid(g), prism(P, front, br, bi, -PB, 0));
  // Diagonal by diagonal from the back corner, so appending is painting back to front.
  for (let s = 0; s <= NI + NJ - 2; s++) for (let i = 0; i < NI; i++) {
    const j = s - i;
    if (j < 0 || j >= NJ) continue;
    const cx = (i + 0.5) * CELL + (j % 2) * SHIFT, cy = (j + 0.5) * CELL, h0 = restHeight(i, j);
    const [wr, wi] = rings(cx - WASH / 2, cy - WASH / 2, cx + WASH / 2, cy + WASH / 2, WASH / 2, 1);
    put(solid(g), prism(P, front, wr, wi, 0, WH));
    const [ring, inner] = rings(cx - PIN / 2, cy - PIN / 2, cx + PIN / 2, cy + PIN / 2, PIN / 2, 0.9);
    pins.push({ i, j, cx, cy, h0, ring, inner, sp: spring(h0, { eps: 0.04 }), el: solid(g), drawn: NaN });
  }
  const tallest = pins.reduce((a, b) => (b.h0 > a.h0 ? b : a));
  let lit = null;

  function light(pin) {
    if (pin === lit) return;
    if (lit) lit.el.sil.classList.remove("hi");
    lit = pin;
    lit.el.sil.classList.add("hi");
  }
  // A pin whose spring hasn't moved keeps its paths: most of the 24 are still on most frames.
  function drawPin(p) {
    const h = Math.max(WH + 0.6, p.sp.x);
    if (h === p.drawn) return;
    p.drawn = h;
    put(p.el, prism(P, front, p.ring, p.inner, WH, h));
  }

  const B = register(stage, (dt) => {
    let moving = false;
    for (const p of pins) { if (stepS(p.sp, dt)) moving = true; drawPin(p); }
    return moving;
  });
  bag.add(B.unregister);
  light(tallest);

  /** The pin nearest the pointer, each measured on its own resting top; null when the pointer is off the stand. */
  function pinUnder(sx, sy) {
    let best = null, bd = Infinity;
    for (const p of pins) {
      const q = unproj(C, sx, sy, p.h0), d = Math.hypot(q[0] - p.cx, q[1] - p.cy);
      if (d < bd) { bd = d; best = { pin: p, at: q }; }
    }
    return bd < CELL ? best : null;
  }

  function retarget() {
    for (const p of pins) {
      p.sp.t = over ? p.h0 + (HMAX - p.h0) * falloff(Math.hypot(p.cx - over.at[0], p.cy - over.at[1]) / R) : p.h0;
    }
    light(over ? over.pin : tallest);
    read.textContent = over ? `pin ${over.pin.i + 1}·${over.pin.j + 1} · 0` : "rest";
    B.wake();
  }

  bag.add(pointer(stage, {
    move: (p) => { over = pinUnder(p[0], p[1]); retarget(); },
    leave: () => { over = null; retarget(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { R = clamp(v, 0.5, 6) * CELL; if (over) retarget(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "pegboard",
  means: "A spool stand with every pin bare: the pins near the pointer rise, and each one holds no thread.",
  rules: [1, 3, 5, 9],
  range: [1.2, 2.2, 3.5],
  tour: [[150, 150], [250, 170], null],
  mount,
});
