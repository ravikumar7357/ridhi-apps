/* ================= RECEIVER'S PAGE · REQUESTS: EXTRA QUANTITY AND CLOTH ISSUES =================
 * Extra a printer sent beyond the order is approved or refused by admins only (Ravi, 31 Dec), through the save the Printer's view
 * used (flowExtraAnswer). Cloth issues are what a printer reported about our cloth (pt_vendorIssues); we send one reply.
 * ERRORS: a failed answer or reply is said in red and nothing is changed; a photo that cannot be read says so in the console. */
const RCV_REPLIES = ['We will send new cloth', 'Please return this cloth', 'Please use the cloth as it is', 'We will call you'];

/* ---- extra quantity ---- */
/** Every extra waiting: { key (what flowExtraAnswer takes), o, b, id (of the line, '' if not listed) }. */
function rcvExtraAsks() {
  return flowExtraAsks().filter(a => rcvFromPrinter(a.o.vendorCode)).map(a => ({ key: [a.o.vendorCode, a.o.id, a.b.key].join('|'), o: a.o, b: a.b,
    id: a.o.id + '|' + voLines(a.o).findIndex(l => l === a.l) })).filter(a => rcvLine(a.id));
}
const rcvAskText = a => [a.b.challan || '', rcvLineText(rcvLine(a.id))].join(' ');
const rcvAsksShown = () => rcvExtraAsks().filter(a => rcvWasSearched(rcvAskText(a)));
const rcvAskQty = list => rcvRowsQty(list.map(a => ({ id: a.id, q: +a.b.qty })));
function rcvAskExtra(keys, approve) {
  const chosen = rcvExtraAsks().filter(a => keys.includes(a.key));
  if (!chosen.length || !ME.admin || RCV.saving) return;
  const what = `${rcvPlural(chosen.length, 'request')}, ${rcvAskQty(chosen)}`;
  rcvConfirm(approve ? `Approve ${what}. The order gets bigger and the goods can be received. There is no Undo.` : `Do not approve ${what}. It will not count. There is no Undo.`,
    approve ? 'Yes, approve' : 'Yes, do not approve', () => rcvAnswerExtras(chosen.map(a => a.key), approve));
}
/** Answer them one by one, stopping at the first failure. */
async function rcvAnswerExtras(keys, approve) {
  if (RCV.saving) return;
  RCV.saving = true;
  let done = 0, problem = '';
  try {
    problem = (await rcvRead(rcvReadAgain)) ? 'The figures could not be read again, so nothing was saved.' : '';
    for (const key of keys) {
      if (problem) break;
      problem = await flowExtraAnswer(key, approve);
      if (!problem) { done++; RCV.chosen.delete(key); }
    }
  } catch (e) { problem = 'Could not save: ' + ((e && e.message) || e); }
  finally { RCV.saving = false; }
  const said = `${approve ? 'Approved' : 'Not approved'}: ${done} of ${rcvPlural(keys.length, 'request')}.`;
  rcvSay(problem ? `${problem} ${said}` : said, !!problem);
  rcvDraw();
}
function rcvExtraCard(a) {
  const l = rcvLine(a.id), u = rcvUnit(l), name = rcvPrinterName(l.vendor);
  const buttons = ME.admin ? `<span class="acts push">${rcvBtn('refuseExtra', 'Do not approve', 'btn warn', a.key)}${rcvBtn('approveExtra', `Approve ${rcvNum(a.b.qty)} ${u}`, 'btn go', a.key)}</span>` : '<span class="mu push">An admin approves this</span>';
  return `<section class="group${rcvPicked(a.key)}"><div class="ch dhead">${ME.admin ? rcvTickBox(a.key, `request from ${name}`) : ''}<b>${esc(name)}</b><span class="mu">${esc(a.b.challan || 'Older delivery')}, sent ${rcvDate(vlnIndiaStamp(a.b.at))}</span>${buttons}</div>
    <div class="rl">${rcvProductLine(l, rcvSizeOf(l))}<div class="rorder"><b>${esc(l.order)}</b><span class="mu">Due ${rcvDate(l.due)}</span></div><div class="rsent"><span class="mu">Ordered</span> <b>${rcvNum(l.qty)} ${u}</b></div><div class="rgot"><span class="mu">Extra</span> <b class="blue">${rcvNum(a.b.qty)} ${u}</b></div></div></section>`;
}
function rcvExtraBar(asks) {
  const chosen = asks.filter(a => RCV.chosen.has(a.key)), n = chosen.length, off = n ? '' : ' disabled', count = n ? ` (${n})` : '';
  return rcvChooseBar({ all: rcvPlural(asks.length, 'request'), hint: 'Tick the requests to answer together', said: rcvAskQty(chosen),
    buttons: rcvBtn('refuseChosen', `Do not approve${count}`, 'btn warn', '', off) + rcvBtn('approveChosen', `Approve${count}`, 'btn go', '', off) });
}

/* ---- cloth issues ---- */
const rcvIssueKey = i => i.code + '/' + i.id;
const rcvIssues = () => RCV.issues.filter(i => rcvFromPrinter(i.code)).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
const rcvIssuesToAnswer = () => rcvIssues().filter(i => i.status !== 'Answered');
/** The challan or order the issue is about, in our numbers. */
function rcvIssueAbout(i) {
  const o = (VO.rows || []).find(r => r && r.id === i.about);
  return o ? o.orderNo || o.id : String(i.about || '');
}
const rcvIssueItems = i => Object.values(i.items || {}).filter(Boolean);
const rcvIssueText = i => [rcvPrinterName(i.code), rcvIssueAbout(i), ...rcvIssueItems(i).map(x => [x.fabric, x.type, x.note].join(' '))].join(' ');
/** "2 pcs with the problem of 120 pcs": the printer's own figures; nothing when it gave none. */
function rcvIssueQty({ q, of, unit }) {
  if (!(+q > 0)) return '';
  const u = esc(unit || ''), whole = +of > 0 ? ` <span class="mu">of ${rcvNum(of)} ${u}</span>` : '';
  return `<span><b class="red">${rcvNum(q)} ${u}</b> <span class="mu">with the problem</span>${whole}</span>`;
}
function rcvIssueCard(issue) {
  const key = rcvIssueKey(issue), about = rcvIssueAbout(issue), answered = issue.status === 'Answered';
  const items = rcvIssueItems(issue).map(x => `<div class="rl issue"><b>${esc(x.type || 'Problem')}</b><span>${esc(x.fabric || '')}</span><span class="mu">${esc(x.note || '')}</span>${rcvIssueQty(x)}</div>`).join('');
  return `<section class="group"><div class="ch dhead"><b>${esc(rcvPrinterName(issue.code))}</b><span class="mu">${rcvDate(vlnIndiaStamp(issue.at))}${about ? `, about ${esc(about)}` : ''}${issue.recvDate ? `, cloth came ${rcvDate(issue.recvDate)}` : ''}</span>
      <span class="tag ${answered ? 't-green' : 't-amber'}">${answered ? `Answered ${rcvDate(vlnIndiaStamp(issue.replyAt))}` : 'Waiting for your reply'}</span></div>
    ${items}${rcvPhotos(issue)}${answered ? `<div class="reply"><b>Your reply: ${esc(issue.reply || '')}</b></div>` : rcvMay() ? rcvAnswerRow(key) : ''}</section>`;
}
function rcvAnswerRow(key) {
  const a = RCV.answers[key] || {}, ready = a.what || String(a.text || '').trim();
  const set = field => `data-rcv-set="answer" data-k="${esc(key)}" data-field="${field}" data-f="${esc(field + key)}"`;
  return `<div class="answer"><select class="inp" ${set('what')} aria-label="Your reply">${rcvOptions([['', 'Choose your reply'], ...RCV_REPLIES.map(k => [k, k])], a.what || '')}</select><input class="inp grow" maxlength="300" placeholder="Add a message (optional)" aria-label="Message to the printer" ${set('text')} value="${esc(a.text || '')}">${rcvBtn('sendReply', 'Send reply', 'btn go', key, ready && !RCV.saving ? '' : ' disabled')}</div>`;
}
/** The printer's small pictures; only a picture the browser made itself is shown, never an address from the data. */
function rcvPhotos(issue) {
  const shots = Object.values(issue.photos || {}).map((id, n) => {
    const data = RCV.photos[issue.code + '/' + id];
    if (data === undefined) rcvReadPhoto(issue.code, id);
    return data ? `<a class="photo" href="${esc(data)}" download="cloth-issue-${n + 1}.jpg"><img src="${esc(data)}" alt="Photo ${n + 1} of the cloth"></a>` : '';
  }).join('');
  return shots ? `<div class="rnote photos">${shots}</div>` : '';
}
async function rcvReadPhoto(code, id) {
  RCV.photos[code + '/' + id] = '';
  try {
    const got = await ptGet(`pt_vendorIssuePhotos/${code}/${id}`), data = String((got && got.data) || '');
    if (/^data:image\/(jpeg|png|webp);base64,/.test(data)) { RCV.photos[code + '/' + id] = data; rcvDraw(); }
  } catch (e) { console.warn('[receiver\'s page] photo not read:', code, id, (e && e.message) || e); }
}
async function rcvSendReply(key) {
  const a = RCV.answers[key] || {}, reply = [a.what, String(a.text || '').trim()].filter(Boolean).join(': ');
  if (!reply || !rcvMay() || RCV.saving) return;
  RCV.saving = true;
  try {
    const problem = await rcvWriteReply(key, reply);
    rcvSay(problem || 'Reply sent to the printer', !!problem);
    if (!problem) delete RCV.answers[key];
  } catch (e) { rcvSay('Could not save: ' + ((e && e.message) || e), true); }
  finally { RCV.saving = false; }
  rcvDraw();
}
/** Write the reply only on an issue nobody has answered; '' when written. */
async function rcvWriteReply(key, reply) {
  const path = 'pt_vendorIssues/' + key, fresh = await ptGetFresh(path);
  if (!fresh || fresh.status === 'Answered') return 'This issue was already answered. Press Refresh.';
  const answer = { status: 'Answered', reply, replyAt: new Date().toISOString(), replyBy: ME.email || '' };
  if (await ptCas(path, fresh, Object.assign({}, fresh, answer))) return 'Somebody else changed it just now. Press Refresh.';
  RCV.issues = RCV.issues.map(i => (rcvIssueKey(i) === key ? Object.assign({}, i, answer) : i));
  return '';
}

/* ---- the screen ---- */
function rcvRequestsPage() {
  const asks = rcvAsksShown(), issues = rcvIssues().filter(i => rcvWasSearched(rcvIssueText(i)));
  const body = RCV.reqTab === 'extra' ? (ME.admin && asks.length > 1 ? rcvExtraBar(asks) : '') + asks.map(rcvExtraCard).join('') || rcvEmpty('No extra quantity to approve')
    : issues.map(rcvIssueCard).join('') || rcvEmpty('No cloth issue reported');
  const tab = ([k, t]) => rcvBtn('reqTab', t, `btn ${RCV.reqTab === k ? 'sel' : ''}`, k);
  return rcvPage(rcvPrinterPick() + rcvSearchBox(), `<div class="row head seg">${[['extra', `Extra quantity (${rcvExtraAsks().length})`], ['issues', `Cloth issues (${rcvIssuesToAnswer().length})`]].map(tab).join('')}${rcvOnlyNote()}${rcvUpdatedAt()}</div>${body}`);
}
