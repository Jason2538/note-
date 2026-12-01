import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Image as ImageIcon,
  PanelLeft,
  Share2,
} from 'lucide-react';
import { db, getOrCreateSettings, saveSettings } from '../../db/database';
import type {
  AppSettings,
  ImageItem,
  Notebook,
  PageData,
  PdfBinary,
  PenPreset,
  PenToolType,
  TextBoxItem,
} from '../../types';
import { saveFileToDevice } from '../../utils/nativeBridge';
import {
  exportAnnotatedPdf,
  exportPageAsPng,
  extractPdfPageText,
} from '../../utils/pdfService';
import { AiAssistantPanel } from '../AI/AiAssistantPanel';
import { NoteCanvas } from '../Canvas/NoteCanvas';
import { PageSidebar } from '../Sidebar/PageSidebar';
import { FloatingToolbar } from '../Toolbar/FloatingToolbar';
import { FloatingAudioRecorder } from '../Widgets/FloatingAudioRecorder';
import { FloatingCalculator } from '../Widgets/FloatingCalculator';
import { FloatingTimer } from '../Widgets/FloatingTimer';

interface SplitViewEditorProps {
  notebookId: string;
  onBack: () => void;
}

export const SplitViewEditor: React.FC<SplitViewEditorProps> = ({ notebookId, onBack }) => {
  const [notebook, setNotebook] = useState<Notebook | null>(null);
  const [pages, setPages] = useState<PageData[]>([]);
  const [pdfBinary, setPdfBinary] = useState<PdfBinary | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  // Split View secondary companion note (blank/lined summary pad)
  const [splitView, setSplitView] = useState(false);
  const [summaryPage, setSummaryPage] = useState<PageData | null>(null);

  // Tool & Pen state
  const [activeTool, setActiveTool] = useState<PenToolType>('fountain');
  const [penColor, setPenColor] = useState('#1E293B');
  const [penWidth, setPenWidth] = useState(2.8);

  // History stacks
  const [undoStack, setUndoStack] = useState<PageData[][]>([]);
  const [redoStack, setRedoStack] = useState<PageData[][]>([]);

  // UI panels & widgets
  const [showSidebar, setShowSidebar] = useState(true);
  const [showCalc, setShowCalc] = useState(false);
  const [showTimer, setShowTimer] = useState(false);
  const [showAudio, setShowAudio] = useState(false);
  const [showAi, setShowAi] = useState(false);

  // Audio sync state
  const [activeRecordingId, setActiveRecordingId] = useState<string | null>(null);
  const [recordingStartTime, setRecordingStartTime] = useState<number | null>(null);
  const [playbackState, setPlaybackState] = useState<{
    recordingId: string;
    currentTimeMs: number;
  } | null>(null);
  const [seekRequest, setSeekRequest] = useState<{
    recordingId: string;
    offsetMs: number;
  } | null>(null);

  // AI state
  const [pageText, setPageText] = useState('');
  const [lassoAiImage, setLassoAiImage] = useState<string | null>(null);

  // Image cropper modal state
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropRect, setCropRect] = useState({ x: 0, y: 0, w: 100, h: 100 });

  useEffect(() => {
    const load = async () => {
      const [nb, pgList, st] = await Promise.all([
        db.notebooks.get(notebookId),
        db.pages.where('notebookId').equals(notebookId).sortBy('pageIndex'),
        getOrCreateSettings(),
      ]);
      if (!nb) return;
      setNotebook(nb);
      setPages(pgList);
      setSettings(st);
      if (st.theme === 'dark') document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');

      if (nb.pdfFileId) {
        const pdf = await db.pdfs.get(nb.pdfFileId);
        if (pdf) setPdfBinary(pdf);
      }

      // Load or create companion summary page for Split View
      const companionId = `split_summary_${nb.id}`;
      const existingSummary = await db.pages.get(companionId);
      if (existingSummary) {
        setSummaryPage(existingSummary);
      } else {
        const fresh: PageData = {
          id: companionId,
          notebookId: `companion_${nb.id}`,
          pageIndex: 0,
          width: 1240,
          height: 1754,
          templateType: 'lined-narrow',
          isBookmarked: false,
          strokes: [],
          textBoxes: [],
          images: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await db.pages.put(fresh);
        setSummaryPage(fresh);
      }
    };
    load();
  }, [notebookId]);

  const activePage = notebook ? pages[notebook.activePageIndex] || pages[0] : null;

  // Extract PDF text when AI panel is open & active page changes
  useEffect(() => {
    if (!showAi || !activePage) return;
    const loadText = async () => {
      let text = activePage.textBoxes.map((t) => t.text).join('\n');
      if (pdfBinary && activePage.pdfPageNumber) {
        const pdfTxt = await extractPdfPageText(pdfBinary.data, activePage.pdfPageNumber);
        text = `${pdfTxt}\n${text}`.trim();
      }
      setPageText(text);
    };
    loadText();
  }, [showAi, activePage?.id, pdfBinary]);

  const handleUpdatePage = async (updated: PageData, pushHistory = true) => {
    if (!notebook) return;
    if (pushHistory) {
      setUndoStack((prev) => [...prev.slice(-24), pages]);
      setRedoStack([]);
    }
    const nextPages = pages.map((p) => (p.id === updated.id ? updated : p));
    setPages(nextPages);
    await db.pages.put(updated);
    await db.notebooks.update(notebook.id, { updatedAt: Date.now() });
  };

  const handleUndo = async () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, pages]);
    setUndoStack((u) => u.slice(0, -1));
    setPages(prev);
    await db.pages.bulkPut(prev);
  };

  const handleRedo = async () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, pages]);
    setRedoStack((r) => r.slice(0, -1));
    setPages(next);
    await db.pages.bulkPut(next);
  };

  const insertTextBoxToActive = async (text: string) => {
    const target = splitView && summaryPage ? summaryPage : activePage;
    if (!target) return;
    const tb: TextBoxItem = {
      id: `tb_${Date.now()}`,
      x: 100,
      y: 140,
      width: 680,
      height: 220,
      text,
      fontSize: 20,
      color: settings?.theme === 'dark' && !notebook?.darkInvertPaper ? '#1E293B' : '#0F172A',
      fontFamily: 'Pretendard, sans-serif',
    };
    const updated = { ...target, textBoxes: [...target.textBoxes, tb], updatedAt: Date.now() };
    if (splitView && summaryPage && target.id === summaryPage.id) {
      setSummaryPage(updated);
      await db.pages.put(updated);
    } else {
      await handleUpdatePage(updated, true);
    }
  };

  const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCropSrc(reader.result as string);
      setCropRect({ x: 0, y: 0, w: 100, h: 100 });
    };
    reader.readAsDataURL(file);
  };

  const confirmInsertCroppedImage = async () => {
    if (!cropSrc || !activePage) return;
    const img = new Image();
    img.onload = async () => {
      const sx = (cropRect.x / 100) * img.naturalWidth;
      const sy = (cropRect.y / 100) * img.naturalHeight;
      const sw = Math.max(20, (cropRect.w / 100) * img.naturalWidth);
      const sh = Math.max(20, (cropRect.h / 100) * img.naturalHeight);

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      canvas.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const croppedUrl = canvas.toDataURL('image/png');

      const maxW = 460;
      const ratio = sh / sw;
      const item: ImageItem = {
        id: `img_${Date.now()}`,
        x: 140,
        y: 200,
        width: maxW,
        height: Math.round(maxW * ratio),
        dataUrl: croppedUrl,
        rotation: 0,
      };
      await handleUpdatePage(
        { ...activePage, images: [...activePage.images, item], updatedAt: Date.now() },
        true
      );
      setCropSrc(null);
    };
    img.src = cropSrc;
  };

  const handleExportPdf = async (share: boolean) => {
    if (!notebook) return;
    const bytes = await exportAnnotatedPdf(pages, pdfBinary?.data);
    await saveFileToDevice(`${notebook.title}.pdf`, bytes, 'application/pdf', share);
  };

  const handleExportPng = async () => {
    if (!notebook || !activePage) return;
    const blob = await exportPageAsPng(activePage, pdfBinary?.data);
    await saveFileToDevice(
      `${notebook.title}_p${activePage.pageIndex + 1}.png`,
      blob,
      'image/png',
      true
    );
  };

  if (!notebook || !activePage || !settings) {
    return (
      <div className="w-full h-full flex items-center justify-center text-sm text-slate-400">
        노트를 불러오는 중...
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Minimal Top Bar */}
      <header className="h-12 px-3 bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200 dark:border-slate-800 flex items-center justify-between z-30">
        <div className="flex items-center gap-2">
          <button
            onClick={onBack}
            className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800"
            title="대시보드로 돌아가기"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowSidebar((s) => !s)}
            className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800"
            title="페이지 사이드바 토글"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <span className="font-semibold text-sm truncate max-w-[200px] sm:max-w-xs">
            {notebook.title}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleExportPng}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-medium flex items-center gap-1"
          >
            <ImageIcon className="w-3.5 h-3.5" />
            PNG
          </button>
          <button
            onClick={() => handleExportPdf(false)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-medium flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            PDF 저장
          </button>
          <button
            onClick={() => handleExportPdf(true)}
            className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1"
          >
            <Share2 className="w-3.5 h-3.5" />
            공유
          </button>
        </div>
      </header>

      {/* Workspace Body */}
      <div className="flex-1 flex overflow-hidden relative">
        {showSidebar && (
          <PageSidebar
            pages={pages}
            activePageIndex={notebook.activePageIndex}
            outline={pdfBinary?.outline || []}
            onSelectPage={async (idx) => {
              setNotebook({ ...notebook, activePageIndex: idx });
              await db.notebooks.update(notebook.id, { activePageIndex: idx });
            }}
            onAddPage={async () => {
              const now = Date.now();
              const newPg: PageData = {
                id: `pg_${now}`,
                notebookId: notebook.id,
                pageIndex: pages.length,
                width: activePage.width,
                height: activePage.height,
                templateType: notebook.templateType === 'pdf' ? 'lined-narrow' : notebook.templateType,
                isBookmarked: false,
                strokes: [],
                textBoxes: [],
                images: [],
                createdAt: now,
                updatedAt: now,
              };
              await db.pages.add(newPg);
              setPages([...pages, newPg]);
              setNotebook({ ...notebook, activePageIndex: pages.length });
            }}
            onDuplicatePage={async (idx) => {
              const src = pages[idx];
              const now = Date.now();
              const clone: PageData = {
                ...src,
                id: `pg_${now}`,
                pageIndex: pages.length,
                createdAt: now,
                updatedAt: now,
              };
              await db.pages.add(clone);
              setPages([...pages, clone]);
            }}
            onDeletePage={async (idx) => {
              const target = pages[idx];
              await db.pages.delete(target.id);
              const remaining = pages
                .filter((_, i) => i !== idx)
                .map((p, i) => ({ ...p, pageIndex: i }));
              await db.pages.bulkPut(remaining);
              setPages(remaining);
              setNotebook({
                ...notebook,
                activePageIndex: Math.min(notebook.activePageIndex, remaining.length - 1),
              });
            }}
            onToggleBookmark={async (idx) => {
              const target = pages[idx];
              const updated = { ...target, isBookmarked: !target.isBookmarked };
              await handleUpdatePage(updated, false);
            }}
            onReorderPages={async (fromIdx, toIdx) => {
              const copy = [...pages];
              const [moved] = copy.splice(fromIdx, 1);
              copy.splice(toIdx, 0, moved);
              const reindexed = copy.map((p, i) => ({ ...p, pageIndex: i }));
              setPages(reindexed);
              await db.pages.bulkPut(reindexed);
              setNotebook({ ...notebook, activePageIndex: toIdx });
            }}
          />
        )}

        {/* Primary Canvas & Optional 12.4" Split View Summary Pad */}
        <div className="flex-1 flex overflow-hidden">
          <div className={`${splitView ? 'w-1/2 border-r border-slate-300 dark:border-slate-700' : 'w-full'} h-full`}>
            <NoteCanvas
              page={activePage}
              pdfData={pdfBinary?.data}
              activeTool={activeTool}
              penColor={penColor}
              penWidth={penWidth}
              sPenButtonAction={settings.sPenButtonAction}
              darkInvertPaper={notebook.darkInvertPaper}
              isDarkTheme={settings.theme === 'dark'}
              activeRecordingId={activeRecordingId}
              recordingStartTime={recordingStartTime}
              playbackState={playbackState}
              onSeekAudio={(recordingId, offsetMs) => {
                setShowAudio(true);
                setSeekRequest({ recordingId, offsetMs });
              }}
              onUpdatePage={handleUpdatePage}
              onLassoSendToAi={(imgUrl) => {
                setLassoAiImage(imgUrl);
                setShowAi(true);
              }}
            />
          </div>

          {splitView && summaryPage && (
            <div className="w-1/2 h-full relative">
              <div className="absolute top-2 left-3 z-20 px-2.5 py-1 rounded-full bg-indigo-600/90 text-white text-[11px] font-semibold shadow">
                요약 노트 (스플릿 뷰)
              </div>
              <NoteCanvas
                page={summaryPage}
                activeTool={activeTool}
                penColor={penColor}
                penWidth={penWidth}
                sPenButtonAction={settings.sPenButtonAction}
                darkInvertPaper={notebook.darkInvertPaper}
                isDarkTheme={settings.theme === 'dark'}
                activeRecordingId={activeRecordingId}
                recordingStartTime={recordingStartTime}
                playbackState={playbackState}
                onUpdatePage={async (upd) => {
                  setSummaryPage(upd);
                  await db.pages.put(upd);
                }}
              />
            </div>
          )}
        </div>

        {/* AI Assistant Panel */}
        {showAi && (
          <AiAssistantPanel
            apiKey={settings.geminiApiKey || localStorage.getItem('notes_plus_gemini_key') || ''}
            pageText={pageText}
            lassoImageDataUrl={lassoAiImage}
            onClearLassoImage={() => setLassoAiImage(null)}
            onInsertNoteText={insertTextBoxToActive}
            onClose={() => setShowAi(false)}
          />
        )}
      </div>

      {/* Floating Toolbar */}
      <FloatingToolbar
        activeTool={activeTool}
        penColor={penColor}
        penWidth={penWidth}
        presets={settings.penPresets}
        dock={settings.toolbarDock}
        isDark={settings.theme === 'dark'}
        darkInvertPaper={notebook.darkInvertPaper}
        splitView={splitView}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onSelectTool={setActiveTool}
        onSelectColor={setPenColor}
        onSelectWidth={setPenWidth}
        onApplyPreset={(preset: PenPreset) => {
          setActiveTool(preset.tool);
          setPenColor(preset.color);
          setPenWidth(preset.width);
        }}
        onSavePresetSlot={async (idx) => {
          const toolToSave =
            activeTool === 'fountain' ||
            activeTool === 'ballpoint' ||
            activeTool === 'pencil' ||
            activeTool === 'highlighter'
              ? activeTool
              : 'fountain';
          const updatedPresets = [...settings.penPresets];
          updatedPresets[idx] = {
            ...updatedPresets[idx],
            tool: toolToSave,
            color: penColor,
            width: penWidth,
          };
          const next = await saveSettings({ penPresets: updatedPresets });
          setSettings(next);
        }}
        onChangeDock={async (dock) => {
          const next = await saveSettings({ toolbarDock: dock });
          setSettings(next);
        }}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleTheme={async () => {
          const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
          const next = await saveSettings({ theme: nextTheme });
          setSettings(next);
          document.documentElement.classList.toggle('dark', nextTheme === 'dark');
        }}
        onToggleInvertPaper={async () => {
          const updated = { ...notebook, darkInvertPaper: !notebook.darkInvertPaper };
          setNotebook(updated);
          await db.notebooks.update(notebook.id, { darkInvertPaper: updated.darkInvertPaper });
        }}
        onToggleSplitView={() => setSplitView((s) => !s)}
        onToggleWidget={(w) => {
          if (w === 'calc') setShowCalc((v) => !v);
          if (w === 'timer') setShowTimer((v) => !v);
          if (w === 'audio') setShowAudio((v) => !v);
          if (w === 'ai') setShowAi((v) => !v);
        }}
        onInsertImage={() => imageInputRef.current?.click()}
      />

      {/* Hidden Image Picker */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImageFileSelected}
      />

      {/* Image Crop Modal */}
      {cropSrc && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl">
            <h3 className="text-sm font-bold">이미지 자르기 (Crop) 및 삽입</h3>
            <img src={cropSrc} alt="미리보기" className="max-h-56 mx-auto rounded-lg border" />
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label>
                시작 X ({cropRect.x}%)
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={cropRect.x}
                  onChange={(e) => setCropRect({ ...cropRect, x: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
              <label>
                시작 Y ({cropRect.y}%)
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={cropRect.y}
                  onChange={(e) => setCropRect({ ...cropRect, y: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
              <label>
                너비 ({cropRect.w}%)
                <input
                  type="range"
                  min={20}
                  max={100 - cropRect.x}
                  value={cropRect.w}
                  onChange={(e) => setCropRect({ ...cropRect, w: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
              <label>
                높이 ({cropRect.h}%)
                <input
                  type="range"
                  min={20}
                  max={100 - cropRect.y}
                  value={cropRect.h}
                  onChange={(e) => setCropRect({ ...cropRect, h: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setCropSrc(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs"
              >
                취소
              </button>
              <button
                onClick={confirmInsertCroppedImage}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                노트에 삽입
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Study Utilities */}
      {showCalc && (
        <FloatingCalculator
          onClose={() => setShowCalc(false)}
          onPasteToNote={(txt) => insertTextBoxToActive(txt)}
        />
      )}
      {showTimer && <FloatingTimer onClose={() => setShowTimer(false)} />}
      {showAudio && (
        <FloatingAudioRecorder
          notebookId={notebook.id}
          pageId={activePage.id}
          onClose={() => setShowAudio(false)}
          onRecordingStateChange={(recId, startTs) => {
            setActiveRecordingId(recId);
            setRecordingStartTime(startTs);
          }}
          onPlaybackUpdate={setPlaybackState}
          seekRequest={seekRequest}
        />
      )}
    </div>
  );
};
