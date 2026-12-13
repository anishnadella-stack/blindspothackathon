/**
 * Reads the text layer of a PDF in the browser with pdf.js (bundled with the app; the PDF is
 * never uploaded). Scanned PDFs have no text layer: we say so instead of guessing (no OCR).
 */
export interface PdfTextResult {
  text: string;
  pages: number;
  /** True when the PDF has little or no selectable text (likely a scan or photo). */
  looksScanned: boolean;
}

export async function extractPdfText(file: Blob, maxPages = 30): Promise<PdfTextResult> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const n = Math.min(doc.numPages, maxPages);
  const pages: string[] = [];
  for (let i = 1; i <= n; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let line = '';
    const lines: string[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line);
        line = '';
      } else line += item.str && !item.str.endsWith(' ') ? ' ' : '';
    }
    if (line.trim()) lines.push(line);
    pages.push(lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n'));
  }
  await doc.cleanup?.();
  const text = pages.join('\n\n').trim();
  return { text, pages: doc.numPages, looksScanned: text.replace(/\s/g, '').length < 40 * n };
}
