/* ================= NEW PRINTER, RECEIVER AND GATE SCREENS: THE SWITCHES, AND WHICH PAGE THE VENDOR TAB SHOWS =================
 * Ravi, 31 Dec 2026 (docs/printer-screens/PLAN.md): the printer's new page replaces the Vendor Portal, the receiver's new page
 * replaces the office's Printer's view, and the Gate is a new page. Each has its own switch: vendorPageNew, receiverPageNew, gatePage.
 * SWITCH, the first that answers wins (the Master database page's way, masters/master-page.js):
 *   1 this PC       localStorage <name> = '1' on, '0' off.
 *   2 everybody     config/flags.<name>: true on, false off; read once at sign-in (core/auth.js), used from the NEXT page load.
 *   Neither: OFF, on the test website too. Off means today's screen, exactly as it was.
 * WHEN SOMETHING GOES WRONG: a browser that blocks saved settings keeps today's screen, with a console line. */
const PSW_NAMES = ['vendorPageNew', 'receiverPageNew', 'gatePage'];

function pswOn(name) {
  try {
    const own = localStorage.getItem(name);
    if (own === '1' || own === '0') return own === '1';
    return localStorage.getItem(name + 'Last') === '1';
  } catch (e) { console.warn(`Switch ${name}: this browser blocks saved settings, so the old screen stays.`, e); return false; }
}
/** Keep config/flags' word on the three switches for the next page load; anything but true leaves a switch off. */
function pswSaveFlags(flags) {
  PSW_NAMES.forEach(name => {
    try { if (flags && flags[name] === true) localStorage.setItem(name + 'Last', '1'); else localStorage.removeItem(name + 'Last'); }
    catch (e) { console.warn(`Switch ${name}: config/flags could not be kept for the next page load.`, e); }
  });
}

/* A printer gets the printer's page; whoever may look as a printer (admin, view-only box, Printed fabric in) gets the receiver's. */
/** Which new page the Vendor tab shows this account: 'vendor', 'receiver', or '' for today's screen. */
function pswVendPage() {
  if (NAV_IS_VENDOR || spIsVendor()) return vpgOn() ? 'vendor' : '';
  return flowVpMayLook() && rcvOn() ? 'receiver' : '';
}
/** Draw the new page in place of today's inside the Vendor tab. True when today's screen must not draw. */
function pswShowVend() {
  if (!vpgOn() && !rcvOn()) return false;
  const page = pswVendPage();
  $('paneVend').classList.toggle('vend-new', !!page);
  $('vpgPane').classList.toggle('hide', page !== 'vendor');
  $('rcvPane').classList.toggle('hide', page !== 'receiver');
  if (page === 'vendor') vpgRender();
  if (page === 'receiver') rcvRender();
  return !!page;
}
