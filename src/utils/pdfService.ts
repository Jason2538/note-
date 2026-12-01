import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import type { PageData, PdfOutlineItem } from '../types';
import { renderPaperTemplate } from './templateRenderer';
import { renderImages, renderStroke, renderTextBoxes } from './strokeRenderer';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export async function loadPdfDocument(data: ArrayBuffer) {
  const copy = data.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: copy });
  return await loadingTask.promise;
}

export async function extractPdfOutline(data: ArrayBuffer): Promise<PdfOutlineItem[]> {
  const doc = await loadPdfDocument(data);
  const rawOutline = await doc.getOutline();
  if (!rawOutline) return [];

  async function mapItems(items: any[]): Promise<PdfOutlineItem[]> {
    const mapped: PdfOutlineItem[] = [];
    for (const item of items) {
      let pageNumber = 1;
      try {
        if (typeof item.dest === 'string') {
          const dest = await doc.getDestination(item.dest);
          if (dest && dest[0]) {
            pageNumber = (await doc.getPageIndex(dest[0])) + 1;
          }
        } else if (Array.isArray(item.dest) && item.dest[0]) {
          pageNumber = (await doc.getPageIndex(item.dest[0])) + 1;
        }
      } catch {
        pageNumber = 1;
      }
      mapped.push({
        title: item.title || '제목 없음',
        pageNumber,
        items: item.items?.length ? await mapItems(item.items) : undefined,
      });
    }
    return mapped;
  }

  return mapItems(rawOutline);
}

export async function renderPdfPageToCanvas(
  pdfData: ArrayBuffer,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  targetWidth: number
): Promise<{ width: number; height: number }> {
  const doc = await loadPdfDocument(pdfData);
  const page = await doc.getPage(pageNumber);
  const viewport1 = page.getViewport({ scale: 1 });
  const scale = (targetWidth / viewport1.width) * (window.devicePixelRatio || 1.5);
  const viewport = page.getViewport({ scale });

  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: targetWidth, height: Math.round(targetWidth * (viewport1.height / viewport1.width)) };

  await page.render({ canvasContext: ctx, viewport }).promise;
  return {
    width: targetWidth,
    height: Math.round(targetWidth * (viewport1.height / viewport1.width)),
  };
}

export async function extractPdfPageText(pdfData: ArrayBuffer, pageNumber: number): Promise<string> {
  const doc = await loadPdfDocument(pdfData);
  const page = await doc.getPage(pageNumber);
  const content = await page.getTextContent();
  return content.items
    .map((item: any) => item.str || '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function exportAnnotatedPdf(
  pages: PageData[],
  pdfBinary?: ArrayBuffer
): Promise<Uint8Array> {
  const outDoc = pdfBinary ? await PDFDocument.load(pdfBinary.slice(0)) : await PDFDocument.create();

  for (let i = 0; i < pages.length; i++) {
    const pageData = pages[i];
    let pdfPage;

    if (pdfBinary && pageData.pdfPageNumber && pageData.pdfPageNumber <= outDoc.getPageCount()) {
      pdfPage = outDoc.getPage(pageData.pdfPageNumber - 1);
    } else {
      pdfPage = outDoc.addPage([pageData.width, pageData.height]);
    }

    const { width: pdfW, height: pdfH } = pdfPage.getSize();

    // Render annotation layer (and paper template if non-PDF page) onto offscreen canvas
    const offscreen = document.createElement('canvas');
    const scale = 2;
    offscreen.width = pageData.width * scale;
    offscreen.height = pageData.height * scale;
    const ctx = offscreen.getContext('2d')!;
    ctx.scale(scale, scale);

    if (!pdfBinary || !pageData.pdfPageNumber) {
      renderPaperTemplate(ctx, pageData.width, pageData.height, pageData.templateType);
    }

    // Draw highlighter + shapes
    for (const s of pageData.strokes) {
      if (s.tool === 'highlighter' || s.tool === 'shape') {
        renderStroke(ctx, s, false);
      }
    }
    // Draw normal strokes
    for (const s of pageData.strokes) {
      if (s.tool !== 'highlighter' && s.tool !== 'shape') {
        renderStroke(ctx, s, false);
      }
    }
    renderImages(ctx, pageData.images);
    renderTextBoxes(ctx, pageData.textBoxes);

    const pngDataUrl = offscreen.toDataURL('image/png');
    const pngBytes = await fetch(pngDataUrl).then((r) => r.arrayBuffer());
    const pngImage = await outDoc.embedPng(pngBytes);

    pdfPage.drawImage(pngImage, {
      x: 0,
      y: 0,
      width: pdfW,
      height: pdfH,
    });
  }

  return await outDoc.save();
}

export async function exportPageAsPng(
  pageData: PageData,
  pdfBinary?: ArrayBuffer
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const scale = 2;
  canvas.width = pageData.width * scale;
  canvas.height = pageData.height * scale;
  const ctx = canvas.getContext('2d')!;

  if (pdfBinary && pageData.pdfPageNumber) {
    const pdfCanvas = document.createElement('canvas');
    await renderPdfPageToCanvas(pdfBinary, pageData.pdfPageNumber, pdfCanvas, pageData.width);
    ctx.drawImage(pdfCanvas, 0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
  } else {
    ctx.scale(scale, scale);
    renderPaperTemplate(ctx, pageData.width, pageData.height, pageData.templateType);
  }

  for (const s of pageData.strokes) {
    if (s.tool === 'highlighter' || s.tool === 'shape') renderStroke(ctx, s, false);
  }
  for (const s of pageData.strokes) {
    if (s.tool !== 'highlighter' && s.tool !== 'shape') renderStroke(ctx, s, false);
  }
  renderImages(ctx, pageData.images);
  renderTextBoxes(ctx, pageData.textBoxes);

  return await new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob || new Blob()), 'image/png');
  });
}
