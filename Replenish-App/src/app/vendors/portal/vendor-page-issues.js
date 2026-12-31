/* ================= PRINTER'S NEW PAGE · CLOTH ISSUES =================
 * A printer tells us something is wrong with cloth we sent: which challan line, how much, what, and photos (Ravi, 31 Dec 2026).
 * Saved as pt_vendorIssues/<code>/<id> = { id, at, by, about (challan no), recvDate, items: [{ fabric, type, note, q, of, unit,
 * lineId }], photos: [photoId], status: 'Open'|'Answered', reply, replyAt, replyBy }, photos apart in
 * pt_vendorIssuePhotos/<code>/<id> = { data } (made small first). One save writes the report and its photos together.
 * A printer may only create these, never write over them, so a retry first looks for what the last try left behind.
 * WHEN IT FAILS: a refused save says so and the card keeps everything typed; a list that cannot be read says so in its place. */
const VPG_ISSUE_KINDS = ['Less cloth came', 'Wrong fabric came', 'Wrong width', 'Torn or has holes', 'Stains or dirty cloth', 'Others'];
const VPG_PHOTO_SIDE = 700, VPG_PHOTO_QUALITY = 0.7, VPG_NOTE_MAX = 500;
const VPG_ISSUES = { code: '', rows: [], error: '' };

const vpgIssues = () => (VPG_ISSUES.code === VP.code ? VPG_ISSUES.rows : []);
/** The first look at this printer's issues. */
async function vpgIssuesEnsure() {
  if (VPG_ISSUES.code !== VP.code) await vpgIssuesRead();
}
/** Reads this printer's issues, then draws again. Also run each time the list or the notifications are opened, so an office
 * reply shows without a reload. What was read before stays up if this read fails. Never throws. */
async function vpgIssuesRead() {
  const code = VP.code;
  if (VPG_ISSUES.code !== code) Object.assign(VPG_ISSUES, { code, rows: [], error: '' });
  try {
    const rows = ptList((await ptGet('pt_vendorIssues/' + code)) || {}).filter(Boolean).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    if (VPG_ISSUES.code === code) Object.assign(VPG_ISSUES, { rows, error: '' });
  } catch (e) { VPG_ISSUES.error = 'The issues you sent could not be read: ' + (e.message || e); console.warn(`Cloth issues of ${code}:`, e); }
  vpgDrawIfShown();
}

function vpgIssueRow(issue) {
  const item = (issue.items || [])[0] || {};
  return `<section class="group"><div class="ch"><b>${esc(item.type || '')}</b><span class="mu">Sent ${vpgDate(vlnIndiaStamp(issue.at).slice(0, 10))}</span>${issue.reply ? vpgTag('green', `Answered ${vpgDate(vlnIndiaStamp(issue.replyAt).slice(0, 10))}`) : vpgTag('amber', 'Waiting for reply')}<b class="push">${item.q ? `${vpgNum(item.q)} ${esc(item.unit || '')} with the problem` : ''}</b></div>${item.note ? `<div class="ch" style="padding-top:0">${esc(item.note)}</div>` : ''}${issue.reply ? `<div class="reply"><b>Ridhi's reply: ${esc(issue.reply)}</b></div>` : ''}<div class="cl">${'<span class="pic"></span>'}<b>${esc(item.fabric || '')}</b><span>${esc(issue.about || '')}</span><span class="mu">Received ${vpgDate(issue.recvDate)}</span><b>${item.of ? `${vpgNum(item.of)} ${esc(item.unit || '')}` : ''}</b><span class="mu">${vpgPlural((issue.photos || []).length, 'photo')}</span></div></section>`;
}
const vpgIssueList = () => (VPG_ISSUES.error ? `<div class="info">${esc(VPG_ISSUES.error)}</div>` : '') + (vpgIssues().map(vpgIssueRow).join('') || (VPG_ISSUES.error ? '' : vpgEmpty('You have not sent any issue')));

/** Every line of every challan the printer has confirmed: what an issue can be about. */
const vpgClothHistory = () => VPG.data.challans.filter(c => c.got).flatMap(c => c.lines.map(x => ({ key: `${c.no}|${x.id}`, no: c.no, day: c.got, q: x.q, unit: x.unit, l: vpgLine(x.id) })));
/** What the card holds, judged: the chosen cloth, what is wrong with the figure, and whether it can be sent. */
function vpgIssueState() {
  const f = VPG.card, history = vpgClothHistory();
  const pick = f.day || f.order ? history.filter(h => (!f.day || h.day === f.day) && (!f.order || h.l.order === f.order)) : [];
  const on = pick.find(h => h.key === f.pick), qty = on ? vpgReadQty(f.q, on.unit) : {};
  const error = qty.error || (on && qty.q > on.q ? `You received ${vpgNum(on.q)} ${on.unit}` : '');
  const ready = !!(on && f.type && qty.q > 0 && !error && (f.type !== 'Others' || f.text.trim()));
  return { history, pick, on, q: qty.q, error, ready };
}
function vpgIssuePick(h, chosen) {
  const p = vpgProduct(h.l);
  return `<label><input type="radio" name="vpgPick" data-vpgset="card:pick" data-vpgf="pick:${esc(h.key)}" value="${esc(h.key)}"${h.key === chosen ? ' checked' : ''}>${vpgPic(p)}<span><b>${esc(p.name)}</b><br><span class="mu">${esc(vpgFabricOf(p))}</span></span><span class="mu phide">${esc(h.l.order)}</span><span class="mu phide">Received ${vpgDate(h.day)}</span><b>${vpgNum(h.q)} ${esc(h.unit)}</b></label>`;
}
function vpgIssuePhotos() {
  const shots = VPG.card.photos.map((src, i) => `<div class="photo"><img src="${esc(src)}" alt="Photo ${i + 1}"><button data-vpg="dropPhoto" data-v="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`).join('');
  return `<div class="photos">${shots}<label class="addp">Add photo<input type="file" accept="image/*" multiple data-vpgphotos></label></div>`;
}
VPG_CARDS.issue = () => {
  const f = VPG.card, s = vpgIssueState(), unique = of => [...new Set(s.history.map(of))].sort();
  return `<div class="row"><div><h2 id="vpgDlgTitle">Report a cloth issue</h2><span class="mu">This goes to Ridhi Home &amp; Living</span></div>${VPG_CLOSE}</div>
    <h3>1. Find the cloth you received</h3><div class="two"><label>Date you received it${vpgSelect('card:day', 'Date you received it', [['', 'Any date'], ...unique(h => h.day).reverse().map(d => [d, vpgDate(d)])], f.day, 'full')}</label><label>Order ID${vpgSelect('card:order', 'Order ID', [['', 'Any order'], ...unique(h => h.l.order).map(o => [o, o])], f.order, 'full')}</label></div>
    <h3>2. Choose the fabric from your order history</h3><div class="pick">${s.pick.map(h => vpgIssuePick(h, f.pick)).join('') || vpgEmpty(f.day || f.order ? 'Nothing received with this date and order' : 'Please choose a date or an order')}</div>
    <h3>3. What is the issue?</h3>${vpgSelect('card:type', 'What is the issue?', [['', 'Choose the issue'], ...VPG_ISSUE_KINDS.map(k => [k, k])], f.type, 'full')}${f.type === 'Others' ? `<h3>Please describe the issue</h3><textarea class="inp" data-vpgset="card:text" data-vpgf="card:text" maxlength="${VPG_NOTE_MAX}" aria-label="Please describe the issue">${esc(f.text)}</textarea>` : ''}
    <div class="two"><div><h3>4. ${s.on && s.on.unit === 'pcs' ? 'Pieces' : 'Metres'} with the problem</h3><input class="inp ${s.error ? 'err' : ''}" inputmode="decimal" placeholder="0" data-vpgset="card:q" data-vpgf="card:q" aria-label="Quantity with the problem" value="${esc(f.q)}"${s.on ? '' : ' disabled'}><div class="${s.error ? 'red' : 'mu'}">${esc(s.error || (s.on ? `You received ${vpgNum(s.on.q)} ${s.on.unit}` : 'Please choose the fabric'))}</div></div>
    <div><h3>5. Photos</h3>${vpgIssuePhotos()}</div></div>
    <div class="row" style="justify-content:flex-end;margin-top:20px"><button class="btn" data-vpg="close">Cancel</button><button class="btn go" data-vpg="sendIssue"${s.ready && !VPG.busy ? '' : ' disabled'}>${VPG.busy ? 'Saving…' : 'Send issue'}</button></div>`;
};

/** Photos are made small before they are kept. */
async function vpgAddPhotos(files) {
  for (const file of files.filter(x => x.type.startsWith('image/'))) {
    try {
      const photo = await createImageBitmap(file), scale = Math.min(1, VPG_PHOTO_SIDE / Math.max(photo.width, photo.height)), canvas = document.createElement('canvas');
      canvas.width = photo.width * scale; canvas.height = photo.height * scale;
      canvas.getContext('2d').drawImage(photo, 0, 0, canvas.width, canvas.height);
      if (VPG.card && VPG.card.kind === 'issue') VPG.card.photos.push(canvas.toDataURL('image/jpeg', VPG_PHOTO_QUALITY));
    } catch (e) { console.warn('Cloth issue photo could not be read:', e); vpgToast(`${file.name} could not be read. Please try another photo.`); }
  }
  vpgDrawIfShown();
}
/** The report and its photos, as one save. */
function vpgIssueWrite(card, s) {
  const p = vpgProduct(s.on.l), photoIds = card.photos.map((_, i) => `${card.id}_${i + 1}`);
  const record = { id: card.id, at: new Date().toISOString(), by: ME.email || '', about: s.on.no, recvDate: s.on.day,
    items: [{ fabric: [p.name, vpgFabricOf(p), s.on.l.order].join(', '), type: card.type, note: card.type === 'Others' ? card.text.trim() : '', q: s.q, of: s.on.q, unit: s.on.unit, lineId: s.on.l.id }],
    photos: photoIds, status: 'Open' };
  const patch = { [`pt_vendorIssues/${VP.code}/${card.id}`]: record };
  photoIds.forEach((id, i) => { patch[`pt_vendorIssuePhotos/${VP.code}/${id}`] = { data: card.photos[i] }; });
  return { record, patch };
}
const vpgIssueId = () => 'vi_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
/* What a report says, to tell whether the saved one is the one on the card. */
const vpgIssueSays = r => { const x = (r.items || [])[0] || {}; return JSON.stringify([r.about, x.lineId, x.type, x.note || '', +x.q, (r.photos || []).length]); };
/** Save once. Returns { record } when it is in (now or by an earlier try), with `changed` when the card says something else. */
async function vpgSaveIssue(card, s) {
  let { record, patch } = vpgIssueWrite(card, s);
  const [saved, ...photos] = await Promise.all([ptGet(`pt_vendorIssues/${VP.code}/${card.id}`), ...record.photos.map(id => ptGet(`pt_vendorIssuePhotos/${VP.code}/${id}`))]);
  const otherPhotos = photos.some((p, i) => p && p.data !== card.photos[i]);
  if (saved) return { record: saved, changed: otherPhotos || vpgIssueSays(saved) !== vpgIssueSays(record) };
  if (photos.some(Boolean)) {   // photos of a try that left no report: they cannot be written again
    card.id = vpgIssueId();
    ({ record, patch } = vpgIssueWrite(card, s));
  }
  await ptPatch(patch);
  return { record };
}
async function vpgSendIssue() {
  const card = VPG.card, s = vpgIssueState();
  if (VPG.busy || !s.ready) return;
  if (!vpgMaySave()) return vpgToast('Only the printer sends an issue.');
  VPG.busy = true; vpgDraw();
  try {
    const { record, changed } = await vpgSaveIssue(card, s);
    VPG_ISSUES.rows = [record, ...vpgIssues().filter(i => i.id !== record.id)];
    if (changed) {
      card.id = vpgIssueId();
      vpgToast('Your first report had already been sent. What you changed is NOT sent: press Send issue to send it as another report.');
    } else {
      Object.assign(VPG, { card: null, clothTab: 'issues' });
      vpgToast('Thank you. Your issue has been sent to Ridhi.');
    }
  } catch (e) { vpgToast(`Your issue about ${s.on.no} was not sent: ${e.message || e}. Press Send issue to try again.`); }
  VPG.busy = false; vpgDrawIfShown();
}
Object.assign(VPG_ACTIONS, {
  issue: () => { VPG.card = { kind: 'issue', id: vpgIssueId(), day: '', order: '', pick: '', type: '', text: '', q: '', photos: [] }; },
  dropPhoto: i => { VPG.card.photos.splice(i, 1); },
  sendIssue: () => { vpgSendIssue(); },
});
