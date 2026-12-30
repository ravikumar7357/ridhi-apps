/**
 * Rack: a warehouse shelving rack with nothing stored. Four bare shelves hang
 * between slotted uprights, braced on the sides and standing on foot plates.
 * At rest the third shelf is eased forward and carries the bright edge. The
 * shelf under the pointer slides forward on the 700ms curve; its neighbours
 * follow a little, less and later the farther they are. The slider is how far
 * the chosen shelf slides, in world units.
 *
 * The pattern: discrete items at different heights. Tweens, a stagger by
 * distance, a hit test that puts the pointer on each shelf's own resting
 * height, and posts painted around the shelves so the near ones cover them.
 */
const {
  Cam, clamp, facing, fit, open, prism, proj, put, rings, seg, unproj,
  tdone, tset, tval, tween, disposer, mk, place, pointer, register, solid,
} = HL;

const N = 4, W = 120, D = 40, H = 112, PS = 4, GAP = 32, DECK = 4, INSET = 5;
const REST_SHELF = 2, REST_OUT = 7, MAX_OUT = 34, STEP = 45, FOLLOW = [1, 0.32, 0.12, 0.05];
const HOLE_STEP = 7;

/** Shelf i, counted from the top: the height of its deck. */
const zDeck = (i) => H - 6 - i * GAP;

/** One upright at (x, y): its foot plate and the post itself. */
function upright(P, front, g, x, y) {
  const [fr, fi] = rings(x - 2, y - 2, x + PS + 2, y + PS + 2, 1.6, 0.7);
  put(solid(g), prism(P, front, fr, fi, 0, 1.4));
  const [pr, pi] = rings(x, y, x + PS, y + PS, 1.2, 0.6);
  put(solid(g), prism(P, front, pr, pi, 1.4, H));
}

/** The holes punched down an upright's front face, as dim dots. */
function holes(P, g, x) {
  for (let z = 10; z < H - 4; z += HOLE_STEP) place(mk("circle", { r: 0.75, class: "dot off" }, g), P(x + PS / 2, D, z));
}

/** The zig-zag brace between the two uprights of one side, in the plane x. */
function brace(P, g, x) {
  const pts = [];
  for (let k = 0, z = 6; z <= H - 4; k++, z += 26) pts.push(P(x, k % 2 ? D - PS : PS, z));
  mk("path", { d: open(pts), class: "nf lo" }, g);
}

/** Shelf i slid forward by o: a thin deck, its front beam line, and the seams between its boards. */
function shelf(P, front, i, o) {
  const z = zDeck(i), y0 = 1 + o, y1 = D - 1 + o;
  const [ring, inner] = rings(INSET, y0, W - INSET, y1, 2, 1.2);
  const boards = [1, 2, 3].map((k) => seg(P(INSET + ((W - 2 * INSET) * k) / 4, y0 + 2, z), P(INSET + ((W - 2 * INSET) * k) / 4, y1 - 2, z))).join("");
  return { ...prism(P, front, ring, inner, z - DECK, z), beam: seg(P(INSET + 2, y1, z - DECK / 2), P(W - INSET - 2, y1, z - DECK / 2)), boards };
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let reach = value;

  // Fitted to the rack with its lowest and highest shelves out at the slider's far end.
  const C = Cam(45, 0.5, 1.56);
  fit(C, [[0, 0, 0], [W, 0, 0], [0, D, 0], [W, D, 0], [0, 0, H], [W, 0, H], [INSET, D + MAX_OUT, zDeck(N - 1) - DECK], [W - INSET, D + MAX_OUT, 0], [INSET, D + MAX_OUT, zDeck(0)]], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);

  // Back to front: the left uprights and their brace sit behind the shelves.
  upright(P, front, g, 0, 0);
  brace(P, g, PS / 2);
  upright(P, front, g, 0, D - PS);
  holes(P, g, 0);

  // Bottom to top: a higher shelf covers the one below it.
  const shelves = [];
  for (let i = N - 1; i >= 0; i--) {
    const el = solid(g);
    const beam = mk("path", { class: "nf lo" }, el.g), boards = mk("path", { class: "nf lo" }, el.g);
    const rest = i === REST_SHELF ? REST_OUT : 0;
    shelves[i] = { el, beam, boards, rest, o: tween(rest), drawn: NaN };
  }

  // The right uprights and their brace are nearer than any shelf.
  upright(P, front, g, W - PS, 0);
  brace(P, g, W - PS / 2);
  upright(P, front, g, W - PS, D - PS);
  holes(P, g, W - PS);

  function draw(i, o) {
    const sh = shelves[i];
    if (o === sh.drawn) return;
    sh.drawn = o;
    const q = shelf(P, front, i, o);
    put(sh.el, q);
    sh.beam.setAttribute("d", q.beam);
    sh.boards.setAttribute("d", q.boards);
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    shelves.forEach((sh, i) => { draw(i, tval(sh.o, now)); if (!tdone(sh.o, now)) moving = true; });
    return moving;
  });
  bag.add(B.unregister);

  // The hit test puts the pointer on each shelf's own resting deck, and takes
  // the shelf it lands nearest the middle of: rest poses only, never the slide.
  function hit([sx, sy]) {
    let best = -1, bestGap = D / 2 + 6;
    shelves.forEach((sh, i) => {
      const [x, y] = unproj(C, sx, sy, zDeck(i));
      const gap = Math.abs(y - (D / 2 + sh.rest));
      if (x > -4 && x < W + 4 && gap < bestGap) { best = i; bestGap = gap; }
    });
    return best;
  }

  let act = -1;
  /** Slides shelf a forward (-1 sets them all back). Neighbours follow less, and later, the farther they are. */
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : act;
    act = a;
    shelves.forEach((sh, i) => {
      const far = Math.abs(i - from);
      tset(sh.o, a < 0 ? sh.rest : reach * FOLLOW[Math.abs(i - a)], now, far * STEP);
      sh.el.sil.classList.toggle("hi", a < 0 ? i === REST_SHELF : i === a);
    });
    read.textContent = a < 0 ? "rest" : `shelf ${a + 1} · 0`;
    B.wake();
  }
  shelves[REST_SHELF].el.sil.classList.add("hi");

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => {
      reach = clamp(v, 0, MAX_OUT);
      if (act < 0) return;
      const now = performance.now();
      shelves.forEach((sh, i) => tset(sh.o, reach * FOLLOW[Math.abs(i - act)], now, 0));
      B.wake();
    },
    destroy: bag.dispose,
  };
}

hairline({
  name: "rack",
  means: "A storage rack with nothing on it: the shelf under the pointer slides forward, and its neighbours follow a little.",
  rules: [1, 2, 5, 6],
  range: [14, 24, 34],
  tour: [[216, 90], [216, 220], null],
  mount,
});
