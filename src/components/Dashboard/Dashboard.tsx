import React, { useEffect, useState } from 'react';
import {
  Download,
  FileText,
  FileUp,
  Folder as FolderIcon,
  FolderPlus,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Star,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { db, getOrCreateSettings, saveSettings } from '../../db/database';
import type { AppSettings, Folder, Notebook, PageData, SPenButtonAction, TemplateType } from '../../types';
import { exportFullBackup, restoreFullBackup } from '../../utils/backupService';
import { extractPdfOutline, loadPdfDocument } from '../../utils/pdfService';

interface DashboardProps {
  onOpenNotebook: (notebookId: string) => void;
}

const TEMPLATES: { id: TemplateType; label: string; desc: string }[] = [
  { id: 'blank-white', label: '무지 (화이트)', desc: '깔끔한 백지' },
  { id: 'blank-cream', label: '무지 (크림)', desc: '눈이 편안한 미색' },
  { id: 'blank-dark', label: '무지 (다크)', desc: '야간 필기용' },
  { id: 'lined-narrow', label: '줄노트 (좁은 간격)', desc: '촘촘한 필기용' },
  { id: 'lined-wide', label: '줄노트 (넓은 간격)', desc: '여유로운 필기용' },
  { id: 'grid', label: '모눈 (Grid)', desc: '도표·수식 정리' },
  { id: 'dotted', label: '점선 (Dotted)', desc: '불릿 저널링' },
  { id: 'cornell', label: '코넬 노트', desc: '단서/필기/요약 3분할' },
  { id: 'planner-weekly', label: '주간 플래너', desc: '주간 일정 관리' },
  { id: 'planner-daily', label: '일간 플래너', desc: '타임박싱 플래너' },
  { id: 'music-staff', label: '악보 오선지', desc: '작곡·화성학 연습' },
];

export const Dashboard: React.FC<DashboardProps> = ({ onOpenNotebook }) => {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'favorites' | 'trash'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTemplate, setNewTemplate] = useState<TemplateType>('cornell');
  const [newTags, setNewTags] = useState('');

  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const reloadData = async () => {
    const [f, n, s] = await Promise.all([
      db.folders.toArray(),
      db.notebooks.toArray(),
      getOrCreateSettings(),
    ]);
    setFolders(f);
    setNotebooks(n.sort((a, b) => b.updatedAt - a.updatedAt));
    setSettings(s);
    if (s.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  useEffect(() => {
    reloadData();
  }, []);

  const createFolder = async () => {
    const name = window.prompt('새 폴더 이름을 입력하세요:');
    if (!name?.trim()) return;
    const now = Date.now();
    await db.folders.add({
      id: `fld_${now}`,
      name: name.trim(),
      parentId: currentFolderId,
      color: '#3B82F6',
      isFavorite: false,
      isTrashed: false,
      createdAt: now,
      updatedAt: now,
    });
    reloadData();
  };

  const createNotebook = async () => {
    const now = Date.now();
    const nbId = `nb_${now}`;
    const pageId = `pg_${now}_0`;
    const tags = newTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const page: PageData = {
      id: pageId,
      notebookId: nbId,
      pageIndex: 0,
      width: 1240,
      height: 1754,
      templateType: newTemplate,
      isBookmarked: false,
      strokes: [],
      textBoxes: [],
      images: [],
      createdAt: now,
      updatedAt: now,
    };

    await db.notebooks.add({
      id: nbId,
      title: newTitle.trim() || '제목 없는 노트',
      folderId: currentFolderId,
      templateType: newTemplate,
      tags,
      isFavorite: false,
      isTrashed: false,
      activePageIndex: 0,
      darkInvertPaper: false,
      createdAt: now,
      updatedAt: now,
    });
    await db.pages.add(page);
    setShowNewModal(false);
    setNewTitle('');
    setNewTags('');
    onOpenNotebook(nbId);
  };

  const handleImportPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setStatusMsg('PDF 불러오는 중...');
      const buffer = await file.arrayBuffer();
      const doc = await loadPdfDocument(buffer);
      const outline = await extractPdfOutline(buffer);
      const now = Date.now();
      const pdfId = `pdf_${now}`;
      const nbId = `nb_${now}`;

      await db.pdfs.add({
        id: pdfId,
        name: file.name,
        data: buffer,
        pageCount: doc.numPages,
        outline,
        createdAt: now,
      });

      const pages: PageData[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const pdfPage = await doc.getPage(p);
        const vp = pdfPage.getViewport({ scale: 1 });
        const targetW = 1240;
        const targetH = Math.round(targetW * (vp.height / vp.width));
        pages.push({
          id: `pg_${now}_${p}`,
          notebookId: nbId,
          pageIndex: p - 1,
          width: targetW,
          height: targetH,
          templateType: 'pdf',
          pdfPageNumber: p,
          isBookmarked: false,
          strokes: [],
          textBoxes: [],
          images: [],
          createdAt: now,
          updatedAt: now,
        });
      }

      await db.pages.bulkAdd(pages);
      await db.notebooks.add({
        id: nbId,
        title: file.name.replace(/\.pdf$/i, ''),
        folderId: currentFolderId,
        templateType: 'pdf',
        tags: ['PDF'],
        isFavorite: false,
        isTrashed: false,
        pdfFileId: pdfId,
        activePageIndex: 0,
        darkInvertPaper: false,
        createdAt: now,
        updatedAt: now,
      });

      setStatusMsg(null);
      onOpenNotebook(nbId);
    } catch (err: any) {
      setStatusMsg(`PDF 오류: ${err?.message || '불러오기 실패'}`);
    }
  };

  const toggleFavorite = async (nb: Notebook) => {
    await db.notebooks.update(nb.id, { isFavorite: !nb.isFavorite });
    reloadData();
  };

  const toggleTrash = async (nb: Notebook) => {
    await db.notebooks.update(nb.id, { isTrashed: !nb.isTrashed });
    reloadData();
  };

  const deleteForever = async (nbId: string) => {
    if (!window.confirm('노트를 영구 삭제할까요?')) return;
    await db.pages.where('notebookId').equals(nbId).delete();
    await db.notebooks.delete(nbId);
    reloadData();
  };

  const allTags = Array.from(new Set(notebooks.flatMap((n) => n.tags)));
  const visibleFolders = folders.filter(
    (f) => !f.isTrashed && f.parentId === currentFolderId && filterMode === 'all'
  );
  const visibleNotebooks = notebooks.filter((nb) => {
    if (filterMode === 'trash') return nb.isTrashed;
    if (nb.isTrashed) return false;
    if (filterMode === 'favorites' && !nb.isFavorite) return false;
    if (filterMode === 'all' && !searchQuery && nb.folderId !== currentFolderId) return false;
    if (selectedTag && !nb.tags.includes(selectedTag)) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        nb.title.toLowerCase().includes(q) ||
        nb.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const currentFolder = folders.find((f) => f.id === currentFolderId);

  return (
    <div className="w-full h-full flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Navigation */}
      <aside className="w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-blue-600 to-indigo-500 bg-clip-text text-transparent">
                Notes+ S9
              </h1>
              <p className="text-[11px] text-slate-400">Galaxy Tab S9+ Edition</p>
            </div>
            <button
              onClick={() => setShowSettings(true)}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              title="설정 & 백업"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          <nav className="space-y-1">
            <button
              onClick={() => {
                setFilterMode('all');
                setCurrentFolderId(null);
                setSelectedTag(null);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium ${
                filterMode === 'all'
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              모든 노트
            </button>
            <button
              onClick={() => {
                setFilterMode('favorites');
                setSelectedTag(null);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium ${
                filterMode === 'favorites'
                  ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Star className="w-4 h-4" />
              즐겨찾기
            </button>
            <button
              onClick={() => {
                setFilterMode('trash');
                setSelectedTag(null);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium ${
                filterMode === 'trash'
                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              휴지통
            </button>
          </nav>

          {/* Tags */}
          {allTags.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-400 uppercase px-2 mb-2">태그</h3>
              <div className="flex flex-wrap gap-1.5 px-1">
                {allTags.map((tag) => (
                  <button
                    key={tag}
                    onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs ${
                      selectedTag === tag
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Tag className="w-3 h-3" />
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="space-y-2">
          <button
            onClick={() => setShowNewModal(true)}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-md"
          >
            <Plus className="w-4 h-4" />새 노트 만들기
          </button>
          <label className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer">
            <FileUp className="w-4 h-4" />
            PDF 불러오기
            <input type="file" accept="application/pdf" className="hidden" onChange={handleImportPdf} />
          </label>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm">
            {currentFolderId && (
              <button
                onClick={() => setCurrentFolderId(currentFolder?.parentId || null)}
                className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300 text-xs"
              >
                ← 상위 폴더
              </button>
            )}
            <h2 className="text-lg font-bold">
              {filterMode === 'favorites'
                ? '즐겨찾기'
                : filterMode === 'trash'
                ? '휴지통'
                : currentFolder
                ? currentFolder.name
                : '내 서재'}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="노트 제목, 태그 검색..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              onClick={createFolder}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-medium flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <FolderPlus className="w-4 h-4 text-blue-500" />
              새 폴더
            </button>
          </div>
        </header>

        {statusMsg && (
          <div className="px-6 py-2 bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-300 text-xs">
            {statusMsg}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {/* Folders */}
            {visibleFolders.map((folder) => (
              <div
                key={folder.id}
                onClick={() => setCurrentFolderId(folder.id)}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 cursor-pointer flex items-center gap-3 shadow-sm transition-all"
              >
                <FolderIcon className="w-8 h-8 text-blue-500 shrink-0" fill="currentColor" fillOpacity={0.2} />
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{folder.name}</p>
                  <p className="text-[11px] text-slate-400">폴더</p>
                </div>
              </div>
            ))}

            {/* Notebooks */}
            {visibleNotebooks.map((nb) => (
              <div
                key={nb.id}
                onClick={() => !nb.isTrashed && onOpenNotebook(nb.id)}
                className="group p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 cursor-pointer flex flex-col justify-between shadow-sm transition-all"
              >
                <div className="aspect-[1/1.25] mb-3 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-850 flex flex-col items-center justify-center p-3 text-center">
                  <FileText className="w-10 h-10 text-blue-500/80 mb-2" />
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {nb.pdfFileId ? 'PDF 문서' : nb.templateType}
                  </span>
                </div>

                <div>
                  <h3 className="font-semibold text-sm truncate">{nb.title}</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {new Date(nb.updatedAt).toLocaleDateString('ko-KR')}
                  </p>
                </div>

                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(nb);
                    }}
                    className={`p-1 rounded ${nb.isFavorite ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'}`}
                  >
                    <Star className="w-4 h-4" fill={nb.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                  {nb.isTrashed ? (
                    <div className="flex gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleTrash(nb);
                        }}
                        className="p-1 text-blue-500 hover:bg-blue-50 rounded"
                        title="복원"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteForever(nb.id);
                        }}
                        className="p-1 text-red-500 hover:bg-red-50 rounded"
                        title="영구 삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTrash(nb);
                      }}
                      className="p-1 text-slate-400 hover:text-red-500 rounded"
                      title="휴지통으로 이동"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {visibleFolders.length === 0 && visibleNotebooks.length === 0 && (
            <div className="text-center py-20 text-slate-400">
              <p className="text-sm">표시할 노트나 폴더가 없습니다. 새 노트를 만들거나 PDF를 불러와보세요.</p>
            </div>
          )}
        </div>
      </main>

      {/* New Note Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-lg font-bold">새 노트 만들기</h3>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="노트 제목 (예: 자료구조 3주차)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none"
            />
            <input
              type="text"
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="태그 (쉼표로 구분, 예: 전공, 시험대비)"
              className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs outline-none"
            />
            <div>
              <p className="text-xs font-semibold text-slate-500 mb-2">속지 템플릿 선택</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto">
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => setNewTemplate(tpl.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      newTemplate === tpl.id
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-xs font-semibold">{tpl.label}</p>
                    <p className="text-[10px] text-slate-400">{tpl.desc}</p>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowNewModal(false)}
                className="px-4 py-2 rounded-xl text-sm bg-slate-100 dark:bg-slate-800"
              >
                취소
              </button>
              <button
                onClick={createNotebook}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700"
              >
                생성하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings & Backup Modal */}
      {showSettings && settings && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5">
            <h3 className="text-lg font-bold">설정 및 데이터 백업</h3>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-500">
                Google Gemini API Key (AI 학습 어시스턴트용)
              </label>
              <input
                type="password"
                value={settings.geminiApiKey}
                onChange={async (e) => {
                  const updated = await saveSettings({ geminiApiKey: e.target.value });
                  localStorage.setItem('notes_plus_gemini_key', e.target.value);
                  setSettings(updated);
                }}
                placeholder="AIza..."
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-500">
                S펜 사이드 버튼 누른 채 드래그 동작
              </label>
              <select
                value={settings.sPenButtonAction}
                onChange={async (e) => {
                  const updated = await saveSettings({
                    sPenButtonAction: e.target.value as SPenButtonAction,
                  });
                  setSettings(updated);
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none"
              >
                <option value="eraser-stroke">일시적 지우개 (획 단위)</option>
                <option value="lasso">일시적 올가미 선택</option>
                <option value="highlighter">일시적 형광펜</option>
              </select>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-500">전체 데이터베이스 백업 및 복원</p>
              <div className="flex gap-2">
                <button
                  onClick={() => exportFullBackup('zip')}
                  className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  ZIP 백업
                </button>
                <button
                  onClick={() => exportFullBackup('json')}
                  className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON 백업
                </button>
                <label className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  복원
                  <input
                    type="file"
                    accept=".json,.zip"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const res = await restoreFullBackup(f);
                      alert(`복원 완료: 노트 ${res.notebooksCount}개, 페이지 ${res.pagesCount}개`);
                      reloadData();
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setShowSettings(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-sm font-medium"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
