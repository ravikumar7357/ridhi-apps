/* ================= RESEARCH · NEW PRODUCT · COMPARE: Find my cost and Find my price side by side =================
 * Screens: Research → New Product, the Compare choice on its switch (Ravi, 12 Dec 2026).
 * Does: shows both screens side by side, each with every box and its whole result, so the two can be checked
 * across. Each half is a copy of the New Product form and result card, so a box added there shows here too.
 * Opening Compare copies both screens' figures and results in; changes made here stay here (Ravi chose a copy)
 * and the next opening starts again from the two screens. "Calculate both" works out both halves at once. The
 * reference product is the one both screens share, and is changed on either of them.
 * Errors: as New Product — a missing input or Amazon refusing shows in red in that half only; the other half
 * still shows its result.
 * Main functions: npOpenCompare, npCompareCalculate, npScreens, npRedrawCompare. */

const NP_COMPARE_SIDES = ['cost', 'price'];
const NP_COMPARE = {
  built: false,                       // the two halves are in the page
  opened: 0,                          // how many times Compare was opened: an answer for an older opening is dropped
  last: { cost: null, price: null },  // each half's result on show, redrawn when ₹ | $ changes
};

$('npModeCompare').onclick = () => npSetMode('compare');

// Open Compare: build the halves the first time, then copy both screens' figures and results into them.
function npOpenCompare() {
  if (!NP_COMPARE.built) npBuildCompare();
  NP_COMPARE.opened++;
  NP_COMPARE_SIDES.forEach(side => {
    const box = npCompareBox(side);
    npShowAsked(box, side);
    npPutSheet(NP_SHEETS[side], box);
    NP_COMPARE.last[side] = NP_SHEETS[side] ? NP_SHEETS[side].last : null;
  });
}

// Each half: a copy of the form in a card with a line for its messages, then a copy of the result card. Every id
// gets the half's mark in front (npccost_n_price …) so each box can be found.
function npBuildCompare() {
  NP_COMPARE_SIDES.forEach(side => {
    const prefix = npComparePrefix(side);
    const card = document.createElement('div');
    card.className = 'card';
    const msg = document.createElement('div');
    msg.id = prefix + 'nMsg';
    msg.className = 'muted mt-12';
    card.append(npWithoutSamples(npCopyWithPrefix($('npFormGrid'), prefix)), msg);
    $(prefix + 'half').append(card, npCopyWithPrefix($('nResult'), prefix));
    const box = npCompareBox(side);
    box('n_shipMode').addEventListener('change', () => freightHints(box));
    box('n_dutyMode').addEventListener('change', () => freightHints(box));
  });
  NP_COMPARE.built = true;
}
// A copy of a part of the page with `prefix` in front of every id in it.
function npCopyWithPrefix(part, prefix) {
  const copy = part.cloneNode(true);
  [copy, ...copy.querySelectorAll('[id]')].forEach(el => { el.id = prefix + el.id; });
  return copy;
}
// The form's boxes without their grey sample figures: side by side, an empty box must look empty, not like a
// figure (Ravi, 12 Dec).
function npWithoutSamples(form) {
  form.querySelectorAll('input[placeholder]').forEach(input => input.removeAttribute('placeholder'));
  return form;
}
function npComparePrefix(side) {
  return 'npc' + side + '_';
}
// The finder for one half's boxes, as $ is for the main screen.
function npCompareBox(side) {
  const prefix = npComparePrefix(side);
  return id => $(prefix + id);
}
// Every screen whose boxes follow the ₹ | $ choice: the main one, and both halves once Compare is built.
function npScreens() {
  return NP_COMPARE.built ? [$, ...NP_COMPARE_SIDES.map(npCompareBox)] : [$];
}

/* ---------- Calculate both ---------- */
$('npcGo').onclick = async () => {
  $('npcGo').disabled = true;
  try {
    await Promise.all(NP_COMPARE_SIDES.map(npCompareCalculate));
  } finally {
    $('npcGo').disabled = false;
  }
};
// Work out one half and show its result there. An answer that comes after Compare was left (or opened afresh)
// is for figures no longer on show, so it is dropped.
async function npCompareCalculate(side) {
  const box = npCompareBox(side);
  const opened = NP_COMPARE.opened;
  const result = side === 'price'
    ? await npFindPrice({ box, onAsk: () => npTellAsking(box) })
    : await npFindCost({ box, onAsk: () => npTellAsking(box) });
  if (NP_MODE !== 'compare' || opened !== NP_COMPARE.opened) return;
  if (result.err) return npShowError(result.err, box);
  NP_COMPARE.last[side] = result;
  npShowResult(result, box);
}
// Show both halves' results again, in the money now chosen.
function npRedrawCompare() {
  if (!NP_COMPARE.built) return;
  NP_COMPARE_SIDES.forEach(side => {
    if (NP_COMPARE.last[side]) npShowResult(NP_COMPARE.last[side], npCompareBox(side));
  });
}
