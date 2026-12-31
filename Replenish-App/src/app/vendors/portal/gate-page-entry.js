/* ================= THE GATE PAGE · THE ENTRY: WHAT IS ASKED, CHECKED AND SAVED =================
 * Ravi, 31 Dec 2026 (docs/printer-screens/PLAN.md), the approved gate design on real data. The guard writes down what has come
 * in and gets a GIE number; the receiver types that number. Nothing here draws the screen.
 * Saved as pt_gateEntries/<no> = { no, kind, status: 'Open'|'GRN done', flag, at, by, vendorCode, sent, values }.
 * WHEN SOMETHING GOES WRONG: a save that fails says why on the form and nothing is lost. The number is claimed only where no
 * entry holds it, so two PCs never share one; a second try after a lost answer finds the first entry and saves nothing again. */
const GAT_NODE = 'pt_gateEntries', GAT_STATUS_OPEN = 'Open', GAT_NUMBER_TRIES = 8;
const GAT_WIDTHS = ['36"', '44"', '48"', '58"', '60"'];
const GAT_ACCESSORIES = ['Zipper', 'Cartons', 'Polybags', 'Top tray', 'Label'];
/* Running prints are counted in metres and cutting prints in pieces, each with its own designs (Ravi, 31 Dec). */
const GAT_PARTS = [
  { type: 'Running', unit: 'm', qty: 'meters', designs: 'mDesigns', box: { label: 'Total meters', type: 'meters' } },
  { type: 'Cutting', unit: 'pcs', qty: 'pieces', designs: 'pDesigns', box: { label: 'Total pieces', type: 'whole' } },
];

const gatLabel = no => `GIE ${String(no).padStart(4, '0')}`;
const gatFigure = n => (+n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const gatPlural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** A total as the entry keeps it: two decimals at most, '' for none. */
const gatRounded = n => (n > 0 ? String(Math.round(n * 100) / 100) : '');
const gatCountText = count => GAT_PARTS.filter(p => +count[p.qty] > 0)
  .map(p => `${p.type} ${gatFigure(count[p.qty])} ${p.unit}, ${gatPlural(+count[p.designs], 'design')}`).join(' · ') || 'nothing';

/* ---- the three kinds of goods: the tiles, the form and the list all read this table ---- */
const gatMasterNames = names => [...new Set(names.map(n => String(n || '').trim()).filter(Boolean))];
const gatGreigeFabrics = () => gatMasterNames(fmList('greigeRfd').map(f => f.greige));
const gatSuppliers = () => gatMasterNames(fmList('vendorBook').filter(v => v.type === 'greige').map(v => v.name));
const GAT_KINDS = {
  greige: {
    title: 'Greige fabric', icon: 'fabric', tint: 'gat-t-fabric',
    fields: () => [
      { key: 'invoice', label: 'Invoice / challan no.', type: 'text' },
      { key: 'fabricType', label: 'Fabric type', type: 'select', options: gatGreigeFabrics() },
      { key: 'width', label: 'Width', type: 'select', options: GAT_WIDTHS },
      { key: 'supplier', label: 'Supplier name', type: 'select', options: gatSuppliers() },
      { key: 'rolls', label: 'No. of rolls', type: 'whole' },
      { key: 'meters', label: 'Total meters', type: 'meters' },
    ],
    summary: v => `${v.fabricType ? v.fabricType + ' · ' : ''}${v.width} · ${v.rolls} rolls · ${v.meters} m`,
  },
  /* The printer is picked, not typed, so the receiver can open exactly that printer's lines (Ravi, 24 Dec).
   * What came is taken line by line from the printer's challans. */
  printer: { title: 'From printer', icon: 'printer', tint: 'gat-t-printer', summary: v => gatCountText(v) },
  accessory: {
    title: 'Accessories', icon: 'box', tint: 'gat-t-acc',
    fields: () => [
      { key: 'item', label: 'Item', type: 'select', options: GAT_ACCESSORIES },
      { key: 'quantity', label: 'Quantity', type: 'whole' },
    ],
    summary: v => `${v.item} · ${v.quantity}`,
  },
};
const GAT_FIELD_LABELS = {
  printer: 'Printer', invoice: 'Invoice / challan', fabricType: 'Fabric type', width: 'Width', supplier: 'Supplier',
  rolls: 'Rolls', meters: 'Running metres', mDesigns: 'Running designs', pieces: 'Cutting pieces', pDesigns: 'Cutting designs',
  item: 'Item', quantity: 'Quantity',
};

/* ---- checking what was typed ---- */
const GAT_WHOLE = /^\d+$/, GAT_METERS = /^\d+(\.\d{1,2})?$/;
function gatFieldError(field, raw) {
  const value = String(raw || '').trim();
  if (!value) return 'Please fill this in.';
  if (field.type === 'whole' && !(GAT_WHOLE.test(value) && Number(value) > 0)) return 'Enter a whole number, more than 0.';
  if (field.type === 'meters' && !(GAT_METERS.test(value) && Number(value) > 0)) return 'Enter meters, more than 0 (up to 2 decimals).';
  return '';
}
function gatErrorsFor(fields, values) {
  return Object.fromEntries(fields.map(f => [f.key, gatFieldError(f, values[f.key])]).filter(([, message]) => message));
}

/* ---- printers and the challans still on the way ---- */
/** Every printer the guard may pick: the printers of Masters, and any other firm that has a vendor order. */
function gatPrinters(data) {
  const byCode = new Map(data.vendors.map(v => [String(v.code), v.name]));
  spPrinters().forEach(v => byCode.set(String(v.code), voName(v.code)));
  return [...byCode].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name));
}
/** The challan numbers an entry names. `sent` is blank when a line was filled by hand, so the written list is read too. */
function gatChallansOf(entry) {
  const named = [entry.sent, (entry.values || {}).invoice].flatMap(list => String(list || '').split(','));
  return [...new Set(named.map(no => no.trim()).filter(Boolean))];
}
/** This printer's challans already on an entry that the store has not finished: challan -> GIE number. */
function gatTakenChallans(entries, code) {
  const open = entries.filter(e => e.status === GAT_STATUS_OPEN && e.vendorCode === code);
  return new Map(open.flatMap(e => gatChallansOf(e).map(no => [no, e.no])));
}
/** One choice for each of the printer's challans still on the way, without those already on an open entry.
 * data: vlnForOffice (vendor-lines.js). */
function gatChoices(data, entries, code) {
  const taken = gatTakenChallans(entries, code), lines = new Map(data.lines.map(l => [l.id, l]));
  const productOf = sent => data.products[lines.get(sent.id).product];
  return data.sent.filter(s => s.vendor === code && !taken.has(s.no)).map(s => {
    const onWay = s.lines.filter(x => x.is === 'way');
    const parts = Object.fromEntries(GAT_PARTS.map(p => {
      const mine = onWay.filter(x => (productOf(x).unit || 'm') === p.unit);
      return [p.qty, { q: mine.reduce((total, x) => total + x.q, 0), names: [...new Set(mine.map(x => productOf(x).name))] }];
    }));
    return { no: s.no, parts, names: [...new Set(onWay.map(x => productOf(x).name))] };
  }).filter(c => c.names.length);
}

/* ---- the From printer form: one line for each challan (Ravi, 31 Dec). Choosing a challan fills its metres, pieces and
 * designs in grey; the guard checks them and types over what differs. Goods on no challan in the list are filled by hand. ---- */
const GAT_BY_HAND = 'hand';
const GAT_CHALLAN_BOX = { key: 'challan', label: 'Invoice / challan no.', type: 'text' };
const gatNoFigures = () => ({ challan: '', ...Object.fromEntries(GAT_PARTS.flatMap(p => [[p.qty, ''], [p.designs, '']])) });
const gatNewLine = () => ({ pick: '', ...gatNoFigures(), filled: {} });
const gatIsByHand = (state, line) => line.pick === GAT_BY_HAND || !state.choices.length;
const gatIsStarted = (state, line) => !!line.pick || gatIsByHand(state, line);
/** A challan says whether it has running prints, cutting prints or both; by hand the guard fills either or both. */
const gatLineParts = (state, line) => GAT_PARTS.filter(p => gatIsByHand(state, line) || line.filled[p.qty]);
const gatPartBoxes = p => [{ key: p.qty, ...p.box }, { key: p.designs, label: 'No. of designs', type: 'whole' }];

/** The line once a challan (or "by hand", or nothing) is picked for it. */
function gatPickedLine(choices, pick) {
  const choice = choices.find(c => c.no === pick), figures = gatNoFigures();
  if (choice) {
    figures.challan = choice.no;
    GAT_PARTS.forEach(p => {
      const sent = choice.parts[p.qty];
      if (sent.q > 0) Object.assign(figures, { [p.qty]: gatRounded(sent.q), [p.designs]: String(sent.names.length) });
    });
  }
  return { pick, ...figures, filled: choice ? figures : {} };
}
function gatLineErrors(state, line) {
  if (!gatIsStarted(state, line)) return { pick: 'Please choose the challan.' };
  const byHand = gatIsByHand(state, line), blank = p => !line[p.qty].trim() && !line[p.designs].trim();
  const parts = gatLineParts(state, line).filter(p => !(byHand && blank(p)));
  const errors = gatErrorsFor([...(byHand ? [GAT_CHALLAN_BOX] : []), ...parts.flatMap(gatPartBoxes)], line);
  if (byHand && !parts.length) errors.meters = 'Enter meters or pieces.';
  return errors;
}
/** What is wrong on the form, by box: { key: message }, '<line>.<key>' on the printer form. */
function gatFormErrors(state) {
  if (state.kind !== 'printer') return gatErrorsFor(GAT_KINDS[state.kind].fields(), state.values);
  if (!state.values.printer) return { printer: 'Please fill this in.' };
  return Object.fromEntries(state.lines.flatMap((line, i) => Object.entries(gatLineErrors(state, line)).map(([k, v]) => [`${i}.${k}`, v])));
}

/* ---- what the entry will say ---- */
/** The totals of the printer form. A design on two challans is one design, unless the guard typed another count. */
function gatLineTotals(state) {
  const { lines, choices } = state;
  const sum = (rows, key) => rows.reduce((total, l) => total + (+l[key] || 0), 0);
  const totals = GAT_PARTS.flatMap(p => {
    const asSent = lines.filter(l => l.filled[p.designs] && l[p.designs] === l.filled[p.designs]);
    const names = new Set(asSent.flatMap(l => choices.find(c => c.no === l.pick).parts[p.qty].names));
    const designs = names.size + sum(lines.filter(l => !asSent.includes(l)), p.designs);
    return [[p.qty, gatRounded(sum(lines, p.qty))], [p.designs, gatRounded(designs)]];
  });
  return { invoice: lines.map(l => l.challan.trim()).join(', '), ...Object.fromEntries(totals) };
}
/** The challans the receiver may open with this number; goods filled by hand may be on any of the printer's. */
const gatSentOf = lines => (lines.every(l => l.filled.challan) ? lines.map(l => l.pick).join(',') : '');

function gatPrinterPart(state) {
  const code = state.values.printer, printer = state.printers.find(v => v.code === code);
  return { vendorCode: code, sent: gatSentOf(state.lines), values: { printer: printer.name, ...gatLineTotals(state) } };
}
function gatPlainPart(state) {
  const values = Object.fromEntries(GAT_KINDS[state.kind].fields().map(f => [f.key, state.values[f.key].trim()]));
  return { vendorCode: '', sent: '', values };
}
/** The entry as it will be stored, without its number. state.at is the moment of the first press. */
function gatDraft(state) {
  const part = state.kind === 'printer' ? gatPrinterPart(state) : gatPlainPart(state);
  return { kind: state.kind, status: GAT_STATUS_OPEN, flag: '', at: state.at, by: ME.email || '', ...part };
}

/* ---- the saved entries ---- */
const gatEntryList = stored => Object.values(stored || {}).filter(e => e && e.no);
const gatNextNo = entries => entries.reduce((top, e) => Math.max(top, +e.no), 0) + 1;
/** The number to try: the server's next one at or above ours, else ours (flow-core.js flowServerNo). */
async function gatServerNo(next) {
  const no = await flowServerNo(`GIE-000000-${String(next).padStart(3, '0')}`);
  return Math.max(next, +String(no).split('-').pop());   // never below a number already tried
}
async function gatClaimNumber(entries, draft) {
  let next = gatNextNo(entries);
  for (let tries = 0; tries < GAT_NUMBER_TRIES; tries++) {
    const no = await gatServerNo(next), entry = { no, ...draft };
    if (!await flowClaim(`${GAT_NODE}/${no}`, entry)) return entry;
    next = no + 1;
  }
  throw new Error('Gate: no free GIE number was found. Please press Save again.');
}
/** Only a printer's challans can be on one open entry at a time; mills' invoice numbers may repeat. */
function gatRefuseTaken(entries, draft) {
  if (draft.kind !== 'printer') return;
  const taken = gatTakenChallans(entries, draft.vendorCode), clash = gatChallansOf(draft).find(no => taken.has(no));
  if (clash) throw new Error(`Challan ${clash} is already on ${gatLabel(taken.get(clash))}. Go back and start the entry again.`);
}
/** Saves the draft under its own GIE number and answers the stored entry. */
async function gatSaveEntry(draft) {
  const entries = gatEntryList(await ptGetFresh(GAT_NODE));
  const landed = entries.find(e => e.at === draft.at && e.by === draft.by);
  if (landed) return landed;
  gatRefuseTaken(entries, draft);
  return gatClaimNumber(entries, draft);
}
