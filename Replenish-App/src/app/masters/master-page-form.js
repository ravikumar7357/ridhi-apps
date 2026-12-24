/* ================= MASTER DATABASE PAGE: THE SKU FORM IN SECTIONS =================
 * Ravi, 23 Dec 2026 ("Build the new form"): New SKU, Edit and Edit custom SKU laid out as on the safe local copy, with the parts of
 * the form down the left. This file only lays out the boxes: which boxes there are, the checks, the save, the recipe and the guarded
 * delete are still the ones in masters/master-database-edit.js, shown in the shared pop-up (core/edit-dialog.js).
 * SWITCH: the page's own (mdpOn, masters/master-page.js). Off means the old form, exactly as it was.
 * WHEN SOMETHING GOES WRONG: a refusal or a failed save is said at the foot of the form, which stays open with what was typed. */
const MDPF_PARTS = [
  ['Pictures', ['imageUrl']],
  ['Basics', ['sku', 'articleType', 'subtype', 'color', 'size', 'brand', 'manufacturer', 'packOf']],
  ['Fabric and printing', ['fabric', 'consumption', 'printMode', 'embThreadNo']],
  ['Accessories', ['isZip', 'chainLength', 'zipQty', 'isRuffle', 'ruffleMeters', 'ruffleFabric', 'isPiping', 'pipingMeters', 'pipingFabric', 'fillerFabricRequired', 'standardFillingQty']],
  ['Packing and making', ['cuttingRequired', 'packType', 'packMaterial']],
  ['Selling', ['salesBucket', 'salesBucketSince', 'asin', 'parentAsin', 'listingStatus', 'inventoryValuationPrice']],
  [MDPP_PART, MDPP_KEYS],
];
const MDPF_REQUIRED = ['sku', 'articleType', 'subtype', 'color', 'size'];
/* The page's own names for two boxes; the checks still say the old ones, so a refusal is put into the page's words too. */
const MDPF_NAMES = { articleType: ['Article type', 'Category'], subtype: ['Article subtype', 'Sub category'] };
/* These boxes are saved only when the box they belong to says Yes (or names a bucket), so they are shown only then. */
const MDPF_BELONGS_TO = { chainLength: 'isZip', zipQty: 'isZip', ruffleMeters: 'isRuffle', ruffleFabric: 'isRuffle', pipingMeters: 'isPiping', standardFillingQty: 'fillerFabricRequired', salesBucketSince: 'salesBucket' };
const MDPF_PICTURE_PX = 96;

/** The old form's settings, laid out in sections when this page is on. about: { row, usage }, usage only where it has been read. */
function mdpForm(cfg, about) {
  if (!mdpOn()) return cfg;
  const { row, usage } = about, isNew = !row;
  let opened = '', isSaving = false;
  const typed = () => JSON.stringify(ptDlgValues());
  return Object.assign({}, cfg, {
    title: usage ? 'Edit SKU master' : cfg.title,
    note: isNew || usage ? '' : cfg.note,
    saveLabel: isNew ? 'Add SKU' : 'Save changes',
    boxClass: 'mdp-form',
    fields: cfg.fields.map(mdpfField),
    arrange: body => { mdpfArrange(body, cfg, about); opened = typed(); },
    mayClose: () => (isSaving ? confirm('This SKU is still being saved. Close the form anyway?') : typed() === opened || confirm('Close without saving? What you typed in this form will be lost.')),
    onSave: async values => {
      isSaving = true;
      try {
        const refusal = await cfg.onSave(values);
        if (refusal) mdpfGoToBlank(values);
        return mdpfWords(refusal);
      } finally { isSaving = false; }
    },
  });
}
/** A box under the page's own name, with a star when the SKU cannot be saved without it. */
function mdpfField(field) {
  const name = (MDPF_NAMES[field.key] || [])[1] || mdppBrandOf(field.key) || field.label;     // a platform box stands on its platform's line, so the brand is enough
  return Object.assign({}, field, { label: name + (MDPF_REQUIRED.includes(field.key) ? ' *' : '') });
}
const mdpfWords = text => Object.values(MDPF_NAMES).reduce((said, [old, name]) => said.replace(old, name), String(text || ''));
/** The parts of the form and their boxes, as [name, keys]. A box nobody has placed yet still shows, under Other. */
function mdpfPartsOf(keys) {
  const placed = MDPF_PARTS.flatMap(([, own]) => own), parts = MDPF_PARTS.map(([name, own]) => [name, own.filter(key => keys.includes(key))]);
  return parts.concat([['Other', keys.filter(key => !placed.includes(key))]]).filter(([, own]) => own.length);
}
const mdpfIsNeeded = (key, valueOf) => !MDPF_BELONGS_TO[key] || !['', 'no'].includes(valueOf(MDPF_BELONGS_TO[key]));

/* ---- drawing ---- */
/** Moves the boxes the pop-up has drawn into their parts. They are the same boxes, so the pop-up still reads and saves them. */
function mdpfArrange(body, cfg, { row, usage }) {
  const parts = mdpfPartsOf(cfg.fields.map(f => f.key)), names = (row ? ['Where it is'] : []).concat(parts.map(([name]) => name));
  const frame = document.createElement('div');
  frame.className = 'mdpf';
  frame.innerHTML = `<nav class="mdpf-jumps" aria-label="Parts of the form">${names.map(name => `<button type="button" class="ghost" data-mdpfjump="${esc(name)}">${esc(name)}</button>`).join('')}</nav>`
    + `<div class="mdpf-parts">${row ? mdpfPartHtml('Where it is', mdpwFormHtml(row) + (usage ? mdpfUsageHtml(usage) : '')) : ''}${parts.map(([name]) => mdpfPartHtml(name, mdpfExtraHtml(name, row) + (name === MDPP_PART ? mdppRowsHtml() : '<div class="ptgrid"></div>'))).join('')}</div>`;
  const labelOf = key => $('ptf_' + key).closest('label');
  for (const [name, keys] of parts) {
    if (name === MDPP_PART) mdppPlace(mdpfPartIn(frame, name), labelOf);
    else mdpfPartIn(frame, name).querySelector('.ptgrid').append(...keys.map(labelOf));
  }
  body.replaceChildren(frame);
  frame.addEventListener('click', e => { const jump = e.target.closest('[data-mdpfjump]'); if (jump) mdpfJump(frame, jump.dataset.mdpfjump); });
  frame.addEventListener('input', e => { if (e.target === $('ptf_salesBucket')) mdpfStartBucket(row || {}); mdpfShowNeeded(); });
  mdpfShowNeeded();
  if (row) mdpwAsk();
}
const mdpfPartHtml = (name, inside) => `<section class="mdpf-part" data-mdpfpart="${esc(name)}"><h3 tabindex="-1">${esc(name)}</h3>${inside}</section>`;
const mdpfPartIn = (frame, name) => frame.querySelector(`[data-mdpfpart="${name}"]`);
/** What a part says above its boxes. */
function mdpfExtraHtml(name, row) {
  if (name === 'Pictures' && row) return `<div class="mdpf-picture">${ptImgSpan(row.sku, MDPF_PICTURE_PX)}<span class="mdpf-say">Picture the ERP shows now</span></div>`;
  if (name === 'Basics') return '<p id="mdpfReady" class="mdpf-say hide">Bought finished, not made by Ridhi: cloth, cutting and accessories are not needed.</p>';
  return '';
}
/** The live rows the SKU is used in (mdbUsage), below its figures from masters/master-page-presence.js. */
function mdpfUsageHtml({ total, breakdown }) {
  if (!total) return '<p class="mdpf-say">Not used in any live row yet.</p>';
  const rows = Object.entries(breakdown).filter(([, count]) => count > 0).map(([place, count]) => `<div><dt>${esc(place)}</dt><dd>${nf(count)} ${count === 1 ? 'row' : 'rows'}</dd></div>`);
  return `<dl class="mdpf-uses">${rows.join('')}</dl><p class="mdpf-say">Changing the description here changes what those rows are taken to be. A SKU in use cannot be deleted.</p>`;
}

/* ---- while it is being filled in ---- */
const mdpfValueOf = key => { const box = $('ptf_' + key); return box ? box.value : ''; };
function mdpfShowNeeded() {
  Object.keys(MDPF_BELONGS_TO).forEach(key => $('ptf_' + key).closest('label').classList.toggle('hide', !mdpfIsNeeded(key, mdpfValueOf)));
  $('mdpfReady').classList.toggle('hide', !mdbIsReady({ manufacturer: mdpfValueOf('manufacturer') }));
}
/** A bucket just picked runs from today; the day can still be typed. Going back to the saved bucket brings its own day back. */
function mdpfStartBucket(row) {
  const picked = mdpfValueOf('salesBucket');
  $('ptf_salesBucketSince').value = !picked ? '' : picked === mdbBucket(row.salesBucket) ? row.salesBucketSince || '' : dToday();
}
function mdpfJump(frame, name) {
  const part = mdpfPartIn(frame, name);
  frame.querySelector('.mdpf-parts').scrollTop = part.offsetTop;
  part.querySelector('h3').focus({ preventScroll: true });
}
/** Takes the reader to the first box that must be filled and is not. */
function mdpfGoToBlank(values) {
  const blank = MDPF_REQUIRED.find(key => mdpText(values[key]) === '');
  if (blank) $('ptf_' + blank).focus();
}
