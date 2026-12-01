import JSZip from 'jszip';
import { db } from '../db/database';
import { saveFileToDevice } from './nativeBridge';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function exportFullBackup(format: 'json' | 'zip') {
  const folders = await db.folders.toArray();
  const notebooks = await db.notebooks.toArray();
  const pages = await db.pages.toArray();
  const pdfs = await db.pdfs.toArray();
  const recordings = await db.recordings.toArray();

  const serializedPdfs = pdfs.map((p) => ({
    ...p,
    dataBase64: arrayBufferToBase64(p.data),
    data: undefined,
  }));

  const serializedRecordings = await Promise.all(
    recordings.map(async (r) => ({
      ...r,
      dataBase64: arrayBufferToBase64(await r.blob.arrayBuffer()),
      blob: undefined,
    }))
  );

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    folders,
    notebooks,
    pages,
    pdfs: serializedPdfs,
    recordings: serializedRecordings,
  };

  const dateTag = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    const jsonStr = JSON.stringify(payload);
    await saveFileToDevice(`NotesPlus_Backup_${dateTag}.json`, jsonStr, 'application/json', true);
    return;
  }

  const zip = new JSZip();
  zip.file('backup.json', JSON.stringify(payload));
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  await saveFileToDevice(`NotesPlus_Backup_${dateTag}.zip`, zipBlob, 'application/zip', true);
}

export async function restoreFullBackup(file: File): Promise<{ notebooksCount: number; pagesCount: number }> {
  let jsonText = '';
  if (file.name.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const entry = zip.file('backup.json');
    if (!entry) throw new Error('유효한 백업 ZIP 파일이 아닙니다 (backup.json 누락).');
    jsonText = await entry.async('string');
  } else {
    jsonText = await file.text();
  }

  const parsed = JSON.parse(jsonText);
  if (!parsed.notebooks || !parsed.pages) {
    throw new Error('올바른 Notes+ 백업 형식이 아닙니다.');
  }

  await db.transaction('rw', [db.folders, db.notebooks, db.pages, db.pdfs, db.recordings], async () => {
    if (Array.isArray(parsed.folders)) await db.folders.bulkPut(parsed.folders);
    if (Array.isArray(parsed.notebooks)) await db.notebooks.bulkPut(parsed.notebooks);
    if (Array.isArray(parsed.pages)) await db.pages.bulkPut(parsed.pages);

    if (Array.isArray(parsed.pdfs)) {
      for (const p of parsed.pdfs) {
        await db.pdfs.put({
          id: p.id,
          name: p.name,
          pageCount: p.pageCount,
          outline: p.outline || [],
          createdAt: p.createdAt || Date.now(),
          data: base64ToArrayBuffer(p.dataBase64),
        });
      }
    }

    if (Array.isArray(parsed.recordings)) {
      for (const r of parsed.recordings) {
        const buf = base64ToArrayBuffer(r.dataBase64);
        await db.recordings.put({
          id: r.id,
          notebookId: r.notebookId,
          pageId: r.pageId,
          name: r.name,
          mimeType: r.mimeType || 'audio/webm',
          durationMs: r.durationMs || 0,
          createdAt: r.createdAt || Date.now(),
          blob: new Blob([buf], { type: r.mimeType || 'audio/webm' }),
        });
      }
    }
  });

  return {
    notebooksCount: parsed.notebooks.length,
    pagesCount: parsed.pages.length,
  };
}
