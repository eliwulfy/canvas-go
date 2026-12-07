// Draws PDF viewer notes (text boxes + highlights) onto a PDF with pdf-lib. Shared by the viewer
// ("Download with notes") and the background script (bulk download). Pure: pdf-lib is passed in.
//   text:      {page, x, y, w, text, size, color, bold, bg}   (fractions of the page size)
//   highlight: {type: 'mark', page, x, y, w, h, color}
export const isMark = (n) => n && n.type === 'mark';

function hexToPdfRgb(PDFLib, hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  const v = m ? parseInt(m[1], 16) : 0x151515;
  return PDFLib.rgb((v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

// Characters the standard font doesn't know (emoji, …) would make pdf-lib crash.
function pdfSafeText(font, text) {
  const ok = new Set(font.getCharacterSet());
  return [...text].map((ch) => (ch === '\n' || ok.has(ch.codePointAt(0)) ? ch : '?')).join('');
}

export function wrapPdfText(text, font, fs, maxW) {
  const width = (s) => font.widthOfTextAtSize(s, fs);
  const lines = [];
  text.split('\n').forEach((par) => {
    let line = '';
    par.split(/(?<=[\s-])/).forEach((word) => {   // break after spaces and hyphens
      if (width(line + word) <= maxW) { line += word; return; }
      if (line) { lines.push(line.trimEnd()); line = ''; }
      let w = word;
      while (w.length > 1 && width(w) > maxW) {     // word too long: hard break
        let k = w.length - 1;
        while (k > 1 && width(w.slice(0, k)) > maxW) k--;
        lines.push(w.slice(0, k));
        w = w.slice(k);
      }
      line = w;
    });
    lines.push(line.trimEnd());
  });
  return lines;
}

// bytes: the original PDF; items: kept notes. Returns the new PDF bytes (Uint8Array).
export async function drawNotes(PDFLib, bytes, items) {
  const doc = await PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const regular = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
  const bold = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  // Highlights first, so text boxes lie on top
  items.slice().sort((a, b) => (isMark(b) ? 1 : 0) - (isMark(a) ? 1 : 0)).forEach((n) => {
    const page = pages[n.page];
    if (!page) return;
    const cb = page.getCropBox();
    const W = cb.width, H = cb.height;
    if (isMark(n)) {
      page.drawRectangle({
        x: cb.x + n.x * W, y: cb.y + (1 - n.y - n.h) * H, width: n.w * W, height: n.h * H,
        color: hexToPdfRgb(PDFLib, n.color), opacity: 0.4, blendMode: PDFLib.BlendMode.Multiply,
      });
      return;
    }
    const font = n.bold ? bold : regular;
    const fs = n.size * W, lh = 1.25 * fs, padX = 0.35 * fs, padY = 0.15 * fs;
    // Helvetica is ~6% wider than Lato on screen: draw slightly smaller so the
    // lines wrap at the same place as in the viewer.
    const fsDraw = fs * 0.94;
    const boxX = cb.x + n.x * W, boxTop = cb.y + (1 - n.y) * H, boxW = n.w * W;
    const lines = wrapPdfText(pdfSafeText(font, n.text || ''), font, fsDraw, Math.max(fs, boxW - 2 * padX));
    const boxH = lines.length * lh + 2 * padY;
    if (n.bg === 'paper' || n.bg === 'yellow') {
      page.drawRectangle({
        x: boxX, y: boxTop - boxH, width: boxW, height: boxH,
        color: n.bg === 'yellow' ? PDFLib.rgb(1, 0.953, 0.627) : PDFLib.rgb(1, 1, 1),
        opacity: n.bg === 'yellow' ? 1 : 0.9,
      });
    }
    const color = hexToPdfRgb(PDFLib, !n.color || n.color === 'auto' ? '#151515' : n.color);
    lines.forEach((ln, i) => {
      if (!ln) return;
      page.drawText(ln, { x: boxX + padX, y: boxTop - padY - (lh - fs) / 2 - 0.8 * fs - i * lh, size: fsDraw, font, color });
    });
  });
  return doc.save();
}

// Runtime messages carry JSON in Chrome: PDF bytes travel as base64.
export function toBase64(bytes) {
  let s = '';
  // Array slice, not subarray: in a Firefox content script the bytes can be a wrapped page object,
  // and subarray then throws "Permission denied to access property constructor".
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.prototype.slice.call(bytes, i, i + 0x8000));
  return btoa(s);
}
export function fromBase64(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
