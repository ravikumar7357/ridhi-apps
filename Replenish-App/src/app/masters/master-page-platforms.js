/* ================= MASTER DATABASE PAGE: PLATFORM SKUS =================
 * Ravi, 23 Dec 2026 ("Build Platform SKUs"): the code a SKU carries on each platform, one box per brand. Kept for reference: it is shown,
 * searched and filled in Excel, and no order, stock or listing screen matches on it. The boxes are part of the SKU's own record.
 * SWITCH: the page's own (mdpOn, masters/master-page.js) for the form and the files; Import reads the columns wherever a file has them.
 * WHEN SOMETHING GOES WRONG: nothing here reads or saves; the form, Import and Bulk edit say their own failures. */
const MDPP_PART = 'Platform SKUs';
const MDPP_BRANDS = ['Ridhi', 'CPC', 'Whimsicalflow'];
const MDPP_PLATFORMS = ['Amazon', 'Shopify', 'Etsy shop 1', 'Etsy shop 2', 'Etsy shop 3', 'Etsy shop 4', 'Etsy shop 5', 'Custom'];
/* key is the stored name (platformSkuRidhiEtsyShop1): never change one that has been saved. label is also the heading in Excel. */
const MDPP_BOXES = MDPP_PLATFORMS.flatMap(platform => MDPP_BRANDS.map(brand => ({ platform, brand, key: 'platformSku' + brand + platform.replace(/\bs/, 'S').replace(/ /g, ''), label: `${platform} SKU (${brand})` })));
const MDPP_KEYS = MDPP_BOXES.map(box => box.key), MDPP_LABELS = MDPP_BOXES.map(box => box.label);

/* ---- the record ---- */
const mdppText = value => String(value == null ? '' : value).trim();
/** The codes a record or a form holds, as { key: code }; an empty box is left out, so a SKU sold nowhere stores nothing. */
const mdppCodes = r => Object.fromEntries(MDPP_KEYS.map(key => [key, mdppText(r[key])]).filter(([, code]) => code));
/** Whether any code holds what was searched for (small letters). Runs for every SKU while somebody types, so it stops at the first. */
const mdppHas = (r, words) => MDPP_KEYS.some(key => r[key] && String(r[key]).toLowerCase().includes(words));
/** The codes a SKU had and somebody has now emptied, as blanks. A box the form or file does not carry says nothing. */
const mdppEmptied = (old, v) => Object.fromEntries(MDPP_KEYS.filter(key => mdppText((old || {})[key]) && v[key] !== undefined && !mdppText(v[key])).map(key => [key, '']));
/** A copy of the record without its platform codes: a SKU made from a sister SKU is not listed under the sister's codes. */
const mdppWithout = r => Object.fromEntries(Object.entries(r).filter(([key]) => !MDPP_KEYS.includes(key)));

/* ---- the form: a line per platform, a box per brand ---- */
const mdppFields = row => MDPP_BOXES.map(({ key, label }) => ({ key, label, value: mdppText((row || {})[key]) }));
const mdppBrandOf = key => (MDPP_BOXES.find(box => box.key === key) || {}).brand;
const mdppRowsHtml = () => '<p class="mdpf-say">The code this SKU has on each platform. Leave a box blank where it is not sold.</p>'
  + MDPP_PLATFORMS.map(platform => `<div class="mdpp-row" role="group" aria-label="${esc(platform)}"><b>${esc(platform)}</b><div class="ptgrid" data-mdpp="${esc(platform)}"></div></div>`).join('');
/** Moves the boxes the pop-up has drawn into their platform's line. */
function mdppPlace(part, labelOf) {
  MDPP_BOXES.forEach(({ key, platform }) => part.querySelector(`[data-mdpp="${platform}"]`).append(labelOf(key)));
}

/* ---- the files ---- */
/** Where each platform column stands in a file, from its headings in small letters. */
const mdppHeadings = head => Object.fromEntries(MDPP_BOXES.map(({ key, label }) => [key, colIdx(head, [label.toLowerCase()])]));
const mdppFromFile = read => Object.fromEntries(MDPP_KEYS.map(key => [key, read(key)]));
