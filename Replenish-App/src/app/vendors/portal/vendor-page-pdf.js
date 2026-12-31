/* ================= PRINTER'S NEW PAGE · THE CHALLAN AS A PDF =================
 * An A4 PDF without any outside library, as the approved design makes it. challan: { no, from, to, sent, rows: [{ product,
 * fabric, order, qty }], total }. Uses the PDF's built-in Helvetica, so only English letters print; any other letter shows as ?. */
const VPG_PDF_COLUMNS = { sr: 40, product: 70, fabric: 225, order: 380, qtyRight: 555 };
const VPG_PDF_ROWS = 26;
/* Letter widths (per 1000) for quantities only, the one column that lines up on the right. */
const VPG_PDF_WIDTHS = {
  F1: { ' ': 278, '.': 278, ',': 278, m: 833, p: 556, c: 500, s: 500, a: 556, n: 556, d: 556 },
  F2: { ' ': 278, '.': 278, ',': 278, m: 889, p: 611, c: 556, s: 556, a: 556, n: 611, d: 611 },
};
const vpgPdfWidth = (text, font, size) => [...text].reduce((w, c) => w + (VPG_PDF_WIDTHS[font][c] || 556), 0) * size / 1000;
const vpgPdfSafe = text => String(text).replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[\\()]/g, '\\$&');
const vpgPdfText = (x, y, text, font = 'F1', size = 10) => `BT /${font} ${size} Tf ${x.toFixed(2)} ${y} Td (${vpgPdfSafe(text)}) Tj ET`;
const vpgPdfRight = (y, text, font = 'F1', size = 10) => vpgPdfText(VPG_PDF_COLUMNS.qtyRight - vpgPdfWidth(text, font, size), y, text, font, size);
const vpgPdfLine = (y, width) => `${width} w 40 ${y} m 555 ${y} l S`;

function vpgPdfPage(challan, rows, page, pages) {
  const c = VPG_PDF_COLUMNS, out = [
    vpgPdfText(40, 785, `Challan ${challan.no}`, 'F2', 18), vpgPdfText(40, 762, `From: ${challan.from}`), vpgPdfText(40, 746, `To: ${challan.to}`), vpgPdfText(40, 730, `Sent: ${challan.sent}`),
    vpgPdfText(c.sr, 700, 'No.', 'F2'), vpgPdfText(c.product, 700, 'Product', 'F2'), vpgPdfText(c.fabric, 700, 'Fabric', 'F2'), vpgPdfText(c.order, 700, 'Order', 'F2'), vpgPdfText(c.qtyRight - 43.4, 700, 'Quantity', 'F2'), vpgPdfLine(692, 1),
  ];
  rows.forEach((r, i) => {
    const y = 676 - i * 20;
    out.push(vpgPdfText(c.sr, y, page * VPG_PDF_ROWS + i + 1), vpgPdfText(c.product, y, r.product), vpgPdfText(c.fabric, y, r.fabric), vpgPdfText(c.order, y, r.order), vpgPdfRight(y, r.qty), vpgPdfLine(y - 7, 0.3));
  });
  if (page === pages - 1) {
    const y = 676 - rows.length * 20 - 4;
    out.push(vpgPdfText(40, y, 'Total', 'F2', 12), vpgPdfRight(y, challan.total, 'F2', 12), vpgPdfText(40, 70, "Printer's signature"), vpgPdfText(400, 70, "Receiver's signature"), '0.5 w 40 84 m 190 84 l S 400 84 m 555 84 l S');
  }
  if (pages > 1) out.push(vpgPdfText(500, 40, `Page ${page + 1} of ${pages}`, 'F1', 9));
  return out.join('\n');
}
/* Returns the file as text in which every character is one byte. */
function vpgChallanPdf(challan) {
  const pages = [];
  for (let i = 0; i < challan.rows.length; i += VPG_PDF_ROWS) pages.push(challan.rows.slice(i, i + VPG_PDF_ROWS));
  const font = name => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const parts = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`, font('Helvetica'), font('Helvetica-Bold')];
  pages.forEach((rows, i) => {
    const body = vpgPdfPage(challan, rows, i, pages.length);
    parts.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  let file = '%PDF-1.4\n';
  const starts = parts.map((p, i) => { const at = file.length; file += `${i + 1} 0 obj\n${p}\nendobj\n`; return at; });
  const table = file.length;
  return `${file}xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${starts.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${parts.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`;
}
