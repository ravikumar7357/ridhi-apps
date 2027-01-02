/* ================= CORE · WHO GIVES ACCESS =================
 * Ravi, 1 Jan: only the two people below may give access, change it or take it away; every other admin sees the Access page and
 * changes nothing. They must also be admins, because the database takes access changes from admins only.
 * It covers the Access page (people, roles, parts of a page) and the vendors' portal logins.
 * RECEIVING WITHOUT THE PRINTER'S ENTRY belongs to the same two, to BYPASS_ALSO, and to whoever the two tick "Receive without
 * printer's entry" for (noEntryRecv). Being an admin does not give it.
 * ERRORS: whoever asks here says the refusal on its own screen. This hides and refuses in the page; the database rules are the real lock. */

/** Sign-ins in small letters, as ME.email is kept. */
const ACCESS_OWNERS = ['ravi@thefabricrush.com', 'deepak@ridhihome.com'];
/** These may also receive without the printer's entry, but give no access (Ravi, 1 Jan). */
const BYPASS_ALSO = ['vikas.mahawar@thefabricrush.com'];
const ACCESS_NOT_YOURS = 'Only Ravi or Deepak can give or change access.';
const BYPASS_NOT_YOURS = 'You cannot receive without the printer\'s entry. Ask the printer to enter it, or ask Ravi or Deepak.';

const signInIsOn = list => list.includes(String(ME.email || '').trim().toLowerCase());
const mayGiveAccess = () => ME.admin === true && signInIsOn(ACCESS_OWNERS);
/* No screen open means no access yet, or an address nobody has confirmed (core/auth.js empties the screens): the name alone is then not enough. */
const mayBypassPrinter = () => (ME.tabs || []).length > 0 && (signInIsOn(ACCESS_OWNERS) || signInIsOn(BYPASS_ALSO) || ME.noEntryRecv === true);
