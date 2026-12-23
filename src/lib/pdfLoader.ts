// Tarayıcı tarafı PDF yükleyici. Worker yerel bundle'dan gelir; CDN kullanılmaz.
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseDocument, type ParseReport, type PdfDocLike } from './pdfText';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const assetBase = new URL('./pdfjs/', document.baseURI).href;

export async function parsePdfFile(file: File): Promise<ParseReport> {
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjsLib.getDocument({
    data,
    cMapUrl: assetBase + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: assetBase + 'standard_fonts/',
    isEvalSupported: false,
  });
  const doc = await task.promise;
  try {
    return await parseDocument(doc as unknown as PdfDocLike, file.name);
  } finally {
    await doc.destroy();
  }
}
