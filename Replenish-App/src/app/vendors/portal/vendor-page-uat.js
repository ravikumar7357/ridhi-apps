/* ================= PRINTER'S NEW PAGE · "ACT AS THIS PRINTER", UAT ONLY =================
 * Ravi, 31 Dec 2026: so the buttons can be tried. In UAT mode (tests/uat-guard.js keeps every change in that browser and
 * nothing reaches live) an office admin may pick a printer and use this page as them. Never possible outside UAT: every check
 * asks again, so leaving UAT mode ends it at once. The bar sits on the Vendor tab and is not made at all outside UAT. */
const vpgUatMode = () => typeof window !== 'undefined' && !!(window.__UAT && window.__UAT.on === true);
const vpgActing = () => vpgUatMode() && !!ME.admin && !!VPG.actAs && VPG.actAs === VP.code && !!VP.viewAs;

/* The hand-over to the new pages (pswShowVend) is taken over only where the UAT page has set its flag before the app starts, so
 * the live and test sites run it exactly as written. */
if (typeof window !== 'undefined' && window.__UAT && typeof pswShowVend === 'function') {
  const vpgShowVend = pswShowVend;
  pswShowVend = () => vpgUatShow() || vpgShowVend();
}

/** Before the portal draws: the bar, and this page while an admin is acting. True when nothing else may draw. */
function vpgUatShow() {
  vpgUatBar();
  if (!(vpgOn() && vpgActing())) return false;
  $('paneVend').classList.add('vend-new');
  $('vpgPane').classList.remove('hide');
  $('rcvPane').classList.add('hide');
  vpgRender();
  return true;
}
function vpgUatBar() {
  if (!(vpgOn() && vpgUatMode() && ME.admin) || $('vpgUatBar') || !$('paneVend')) return;
  $('paneVend').insertAdjacentHTML('afterbegin', '<div id="vpgUatBar" class="vend-newpane"><label for="vpgActAs">UAT: act as this printer</label> <select id="vpgActAs"><option value="">Not acting</option></select></div>');
  $('vpgActAs').addEventListener('change', e => vpgActAs(e.target.value, e.target.selectedOptions[0].textContent));
  vpgUatPrinters();
}
async function vpgUatPrinters() {
  try {
    const map = (await ptGet('pt_vendorMap')) || {};
    $('vpgActAs').insertAdjacentHTML('beforeend', Object.entries(map).filter(([, v]) => v).map(([code, v]) => [code, v.name || code]).sort((a, b) => a[1].localeCompare(b[1]))
      .map(([code, name]) => `<option value="${esc(code)}">${esc(name)}</option>`).join(''));
  } catch (e) { console.warn('UAT act as printer: the printers could not be read:', e); vpgToast('The printers could not be read: ' + (e.message || e)); }
}
/** Look as the printer (the office's own way, flow-vendor.js), and mark that as acting. '' stops. */
async function vpgActAs(code, name) {
  if (!vpgUatMode() || !ME.admin) return;
  VPG.actAs = code;
  FLOW_VP_AS = code ? { code, name } : null;
  Object.assign(VPG, { draft: {}, pending: null, card: null, design: '', only: '', search: '' });
  VPG.chosen.clear();
  VP.code = null; VP.rows = null;
  await ensureVp();
}
