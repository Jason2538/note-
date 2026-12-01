import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  AudioRecording,
  Folder,
  Notebook,
  PageData,
  PdfBinary,
  PenPreset,
} from '../types';

export const DEFAULT_PEN_PRESETS: PenPreset[] = [
  { id: 'preset-1', tool: 'fountain', color: '#1E293B', width: 2.8, label: '블랙 만년필' },
  { id: 'preset-2', tool: 'ballpoint', color: '#2563EB', width: 2.2, label: '블루 볼펜' },
  { id: 'preset-3', tool: 'ballpoint', color: '#DC2626', width: 2.0, label: '레드 첨삭' },
  { id: 'preset-4', tool: 'pencil', color: '#475569', width: 3.0, label: '연필' },
  { id: 'preset-5', tool: 'highlighter', color: '#FACC15', width: 18, label: '옐로우 형광펜' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'user-settings',
  theme: 'light',
  geminiApiKey: '',
  sPenButtonAction: 'eraser-stroke',
  penPresets: DEFAULT_PEN_PRESETS,
  toolbarDock: 'top',
};

export class NotesPlusDB extends Dexie {
  folders!: Table<Folder, string>;
  notebooks!: Table<Notebook, string>;
  pages!: Table<PageData, string>;
  pdfs!: Table<PdfBinary, string>;
  recordings!: Table<AudioRecording, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('NotesPlusS9DB');
    this.version(1).stores({
      folders: 'id, parentId, isFavorite, isTrashed, updatedAt',
      notebooks: 'id, folderId, isFavorite, isTrashed, pdfFileId, updatedAt, *tags',
      pages: 'id, notebookId, pageIndex, isBookmarked, updatedAt',
      pdfs: 'id, name, createdAt',
      recordings: 'id, notebookId, pageId, createdAt',
      settings: 'id',
    });
  }
}

export const db = new NotesPlusDB();

export async function getOrCreateSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('user-settings');
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function saveSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getOrCreateSettings();
  const next = { ...current, ...partial, id: 'user-settings' };
  await db.settings.put(next);
  return next;
}
