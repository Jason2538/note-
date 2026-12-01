export type TemplateType =
  | 'blank-white'
  | 'blank-cream'
  | 'blank-dark'
  | 'lined-narrow'
  | 'lined-wide'
  | 'grid'
  | 'dotted'
  | 'cornell'
  | 'planner-weekly'
  | 'planner-daily'
  | 'music-staff'
  | 'pdf';

export type PenToolType =
  | 'fountain'
  | 'ballpoint'
  | 'pencil'
  | 'highlighter'
  | 'eraser-stroke'
  | 'eraser-partial'
  | 'eraser-highlighter'
  | 'lasso'
  | 'textbox'
  | 'image'
  | 'pan';

export interface StrokePoint {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  t: number; // timestamp ms
}

export type ShapeKind = 'line' | 'rect' | 'circle' | 'ellipse' | 'triangle';

export interface ShapeData {
  kind: ShapeKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  x3?: number;
  y3?: number;
}

export interface Stroke {
  id: string;
  tool: 'fountain' | 'ballpoint' | 'pencil' | 'highlighter' | 'shape';
  color: string;
  baseWidth: number;
  opacity: number;
  points: StrokePoint[];
  shapeData?: ShapeData;
  timestampStart: number;
  timestampEnd: number;
  audioRecordingId?: string;
  audioOffsetMs?: number;
}

export interface TextBoxItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  color: string;
  fontFamily: string;
}

export interface ImageItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  rotation: number;
}

export interface PageData {
  id: string;
  notebookId: string;
  pageIndex: number;
  width: number; // logical page width (e.g. 1240)
  height: number; // logical page height (e.g. 1754 for A4 ratio)
  templateType: TemplateType;
  pdfPageNumber?: number;
  isBookmarked: boolean;
  strokes: Stroke[];
  textBoxes: TextBoxItem[];
  images: ImageItem[];
  createdAt: number;
  updatedAt: number;
}

export interface PdfOutlineItem {
  title: string;
  pageNumber: number;
  items?: PdfOutlineItem[];
}

export interface PdfBinary {
  id: string;
  name: string;
  data: ArrayBuffer;
  pageCount: number;
  outline: PdfOutlineItem[];
  createdAt: number;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  isFavorite: boolean;
  isTrashed: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Notebook {
  id: string;
  title: string;
  folderId: string | null;
  templateType: TemplateType;
  tags: string[];
  isFavorite: boolean;
  isTrashed: boolean;
  pdfFileId?: string;
  activePageIndex: number;
  darkInvertPaper: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AudioRecording {
  id: string;
  notebookId: string;
  pageId: string;
  name: string;
  mimeType: string;
  blob: Blob;
  durationMs: number;
  createdAt: number;
}

export interface PenPreset {
  id: string;
  tool: 'fountain' | 'ballpoint' | 'pencil' | 'highlighter';
  color: string;
  width: number;
  label: string;
}

export type DockPosition = 'top' | 'bottom' | 'left' | 'right';
export type SPenButtonAction = 'eraser-stroke' | 'lasso' | 'highlighter';

export interface AppSettings {
  id: string;
  theme: 'light' | 'dark';
  geminiApiKey: string;
  sPenButtonAction: SPenButtonAction;
  penPresets: PenPreset[];
  toolbarDock: DockPosition;
}
