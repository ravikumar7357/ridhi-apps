/* ================= THE GATE PAGE · THE FORM =================
 * Ravi, 31 Dec 2026: the approved gate design's form, on real data: fabrics and suppliers from Master data, printers and their
 * challans from the vendor orders. What is checked and saved is in gate-page-entry.js.
 * WHEN SOMETHING GOES WRONG: lists that cannot be read, and a save that fails, say so on the form; what was typed stays. */

/** The lists a kind of goods needs before its form can be filled, added to the form's state. */
async function gatLoadFor(state) {
  if (state.kind === 'accessory') return;
  if (!PTG.masters) await ptReadReg('masters');
  if (state.kind !== 'printer') return;
  VO.rows = null;   // read again, so a challan the printer sent a minute ago is in the list
  await ensureVo();
  if (VO.err) throw new Error(VO.err);
  state.data = vlnForOffice(VO.rows);
  state.entries = gatEntryList(await ptGet(GAT_NODE));
  state.printers = gatPrinters(state.data);
}

async function gatShowForm(kindKey) {
  const isHere = gatGo('form');
  const state = { kind: kindKey, values: {}, lines: [gatNewLine()], choices: [], errors: {}, saving: false, at: '' };
  const title = GAT_KINDS[kindKey].title;
  gatShow(false, gatBar(title, 'New gate entry'), gatNote('Reading the lists…'));
  try { await gatLoadFor(state); }
  catch (e) {
    if (isHere()) gatShow(false, gatBar(title, 'New gate entry'), gatFailed(`The lists for ${title} could not be read.`, e, () => gatShowForm(kindKey)));
    return;
  }
  if (isHere()) gatDrawForm(state);
}

function gatDrawForm(state) {
  const sheet = gatEl('div', { class: 'gat-sheet' }), problem = gatEl('div', { class: 'gat-msg', role: 'alert' });
  const button = gatEl('button', { type: 'button', class: 'gat-btn', onclick: () => gatPressSave(state, { sheet, problem, button, redraw }) }, 'Save entry');
  function redraw() {
    const fields = state.kind === 'printer' ? gatPrinterFields(state, redraw) : GAT_KINDS[state.kind].fields().map(f => gatFieldView(f, state));
    sheet.replaceChildren(...[fields].flat());
  }
  redraw();
  gatShow(false, gatBar(GAT_KINDS[state.kind].title, 'New gate entry'), sheet, gatEl('div', { class: 'gat-actions' }, problem, button));
}

async function gatPressSave(state, form) {
  if (state.saving) return;   // a double tap must not make two entries
  state.errors = gatFormErrors(state);
  form.problem.textContent = '';
  if (Object.keys(state.errors).length) {
    form.redraw();
    const first = form.sheet.querySelector('.gat-err input, .gat-err select');
    if (first) first.focus();
    return;
  }
  state.saving = form.button.disabled = true;
  state.at = state.at || new Date().toISOString();   // stored in world time, shown in India time; the same on a second try
  const turn = GAT.turn;
  try {
    const entry = await gatSaveEntry(gatDraft(state));
    if (GAT.turn === turn) gatShowDone(entry);
  } catch (e) {
    console.warn('[gate] entry not saved', e);
    form.problem.textContent = `Not saved: ${e.message || e}`;
    state.saving = form.button.disabled = false;
  }
}

/* ---- boxes ---- */
const gatMessage = text => (text ? gatEl('div', { class: 'gat-msg', role: 'alert' }, text) : '');
const gatFieldBox = (id, label, error, control) => gatEl('div', { class: 'gat-field' + (error ? ' gat-err' : '') },
  gatEl('label', { for: id }, label), control, gatMessage(error));
/** options: [[value, words]]. */
function gatSelect(id, value, options, pick) {
  return gatEl('select', { id, onchange: e => pick(e.target.value) },
    options.map(([v, words]) => gatEl('option', { value: v, selected: value === v ? '' : false }, words)));
}
/* A figure taken from a challan shows grey until the guard types over it (Ravi, 31 Dec). */
function gatTextInput(id, type, value, keep, filled) {
  const numeric = type !== 'text', isFilled = typed => !!typed && typed === filled;
  return gatEl('input', {
    id, type: 'text', value, class: isFilled(value) ? 'gat-filled' : false,
    inputmode: type === 'meters' ? 'decimal' : numeric ? 'numeric' : 'text',
    enterkeyhint: 'next', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false',
    autocapitalize: numeric ? 'off' : 'characters',
    oninput: e => { keep(e.target.value); e.target.classList.toggle('gat-filled', isFilled(e.target.value)); },
  });
}
function gatFieldView(field, state) {
  const id = 'gat-f-' + field.key, value = state.values[field.key] || '', keep = typed => { state.values[field.key] = typed; };
  if (field.type !== 'select') return gatFieldBox(id, field.label, state.errors[field.key], gatTextInput(id, field.type, value, keep));
  const options = [['', field.options.length ? 'Choose…' : 'None on Master data yet'], ...field.options.map(o => [o, o])];
  return gatFieldBox(id, field.label, state.errors[field.key], gatSelect(id, value, options, keep));
}

/* ---- the From printer lines ---- */
function gatPickPrinter(state, code) {
  state.values.printer = code;
  state.choices = gatChoices(state.data, state.entries, code);
  state.lines = [gatNewLine()];
  state.errors = {};
}
function gatPrinterFields(state, redraw) {
  const options = [['', 'Choose…'], ...state.printers.map(v => [v.code, v.name])];
  const pick = code => { gatPickPrinter(state, code); redraw(); };
  const printer = gatFieldBox('gat-f-printer', 'Printer name', state.errors.printer, gatSelect('gat-f-printer', state.values.printer || '', options, pick));
  if (!state.values.printer) return [printer];
  const ready = gatIsStarted(state, state.lines[state.lines.length - 1]);
  const add = () => { state.lines.push(gatNewLine()); state.errors = {}; redraw(); };
  return [printer, ...state.lines.map((line, i) => gatLineView(state, i, redraw)),
    gatEl('button', { type: 'button', class: 'gat-addline', disabled: ready ? false : '', onclick: add }, '+ Add line')];
}
/** "DC-1 · 120 m and 40 pcs · Sage, Blue" */
function gatChoiceText(c) {
  const qty = GAT_PARTS.filter(p => c.parts[p.qty].q > 0).map(p => `${gatFigure(c.parts[p.qty].q)} ${p.unit}`).join(' and ');
  return [c.no, qty, c.names.join(', ')].join(' · ');
}
function gatPickView(state, i, redraw) {
  const line = state.lines[i], elsewhere = state.lines.filter(l => l !== line).map(l => l.pick);
  const choices = state.choices.filter(c => !elsewhere.includes(c.no)), id = `gat-f-pick-${i}`;
  const options = [['', 'Choose challan…'], ...choices.map(c => [c.no, gatChoiceText(c)]), [GAT_BY_HAND, 'Not in this list: fill in by hand']];
  const pick = value => { state.lines[i] = gatPickedLine(state.choices, value); state.errors = {}; redraw(); };
  return gatFieldBox(id, 'Challan the printer sent', state.errors[`${i}.pick`], gatSelect(id, line.pick, options, pick));
}
function gatLineBox(state, i, field) {
  const line = state.lines[i], id = `gat-f-${field.key}-${i}`, keep = typed => { line[field.key] = typed; };
  return gatFieldBox(id, field.label, state.errors[`${i}.${field.key}`], gatTextInput(id, field.type, line[field.key], keep, line.filled[field.key]));
}
function gatLineFigures(state, i) {
  const line = state.lines[i];
  if (!gatIsStarted(state, line)) return [];
  const parts = gatLineParts(state, line).map(p => gatEl('fieldset', { class: 'gat-part' },
    gatEl('legend', {}, `${p.type} prints`), gatPartBoxes(p).map(f => gatLineBox(state, i, f))));
  return [gatIsByHand(state, line) ? gatLineBox(state, i, GAT_CHALLAN_BOX) : '', ...parts];
}
function gatLineView(state, i, redraw) {
  const remove = () => { state.lines.splice(i, 1); state.errors = {}; redraw(); };
  const head = state.lines.length > 1 ? gatEl('div', { class: 'gat-linehead' }, gatEl('b', {}, `Line ${i + 1}`),
    gatEl('button', { type: 'button', class: 'gat-textlink', onclick: remove }, 'Remove')) : '';
  const pick = state.choices.length ? gatPickView(state, i, redraw)
    : gatEl('div', { class: 'gat-field gat-sentnone' }, 'This printer has not recorded anything as sent. Fill the entry from the challan.');
  return gatEl('div', { class: 'gat-line' }, head, pick, gatLineFigures(state, i));
}
