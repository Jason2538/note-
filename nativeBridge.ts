import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';

export async function configureNativeStatusBar(isDark: boolean, immersive = false) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    await StatusBar.setOverlaysWebView({ overlay: true });
    if (immersive) {
      await StatusBar.hide();
    } else {
      await StatusBar.show();
    }
  } catch (err) {
    console.warn('StatusBar plugin unavailable:', err);
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function saveFileToDevice(
  filename: string,
  data: Uint8Array | Blob | string,
  mimeType: string,
  shareAfterSave = false
): Promise<{ savedPath?: string }> {
  let blob: Blob;
  if (typeof data === 'string') {
    blob = new Blob([data], { type: mimeType });
  } else if (data instanceof Uint8Array) {
    blob = new Blob([data as BlobPart], { type: mimeType });
  } else {
    blob = data;
  }

  if (Capacitor.isNativePlatform()) {
    const arrayBuffer = await blob.arrayBuffer();
    const base64Data = uint8ToBase64(new Uint8Array(arrayBuffer));
    const path = `NotesPlus/${filename}`;

    const result = await Filesystem.writeFile({
      path,
      data: base64Data,
      directory: Directory.Documents,
      recursive: true,
    });

    if (shareAfterSave) {
      await Share.share({
        title: filename,
        url: result.uri,
        dialogTitle: `${filename} 공유`,
      });
    }
    return { savedPath: result.uri };
  }

  // Web browser fallback
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { savedPath: filename };
}
