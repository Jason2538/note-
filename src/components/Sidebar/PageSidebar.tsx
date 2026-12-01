import React, { useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Copy,
  FilePlus,
  Layers,
  Trash2,
} from 'lucide-react';
import type { PageData, PdfOutlineItem } from '../../types';

interface PageSidebarProps {
  pages: PageData[];
  activePageIndex: number;
  outline: PdfOutlineItem[];
  onSelectPage: (index: number) => void;
  onAddPage: () => void;
  onDuplicatePage: (index: number) => void;
  onDeletePage: (index: number) => void;
  onToggleBookmark: (index: number) => void;
  onReorderPages: (fromIdx: number, toIdx: number) => void;
}

export const PageSidebar: React.FC<PageSidebarProps> = ({
  pages,
  activePageIndex,
  outline,
  onSelectPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onToggleBookmark,
  onReorderPages,
}) => {
  const [tab, setTab] = useState<'pages' | 'outline'>('pages');
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const renderOutlineItems = (items: PdfOutlineItem[], depth = 0) =>
    items.map((item, idx) => (
      <div key={`${item.title}_${idx}`}>
        <button
          onClick={() => {
            const targetIdx = pages.findIndex((p) => p.pdfPageNumber === item.pageNumber);
            onSelectPage(targetIdx >= 0 ? targetIdx : Math.max(0, item.pageNumber - 1));
          }}
          style={{ paddingLeft: `${10 + depth * 12}px` }}
          className="w-full text-left py-1.5 pr-2 text-xs rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
        >
          <span className="truncate">{item.title}</span>
          <span className="text-[10px] text-slate-400 shrink-0">p.{item.pageNumber}</span>
        </button>
        {item.items && item.items.length > 0 && renderOutlineItems(item.items, depth + 1)}
      </div>
    ));

  return (
    <aside className="w-56 h-full bg-white/85 dark:bg-slate-900/90 backdrop-blur-xl border-r border-slate-200 dark:border-slate-800 flex flex-col select-none">
      <div className="flex items-center gap-1 p-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setTab('pages')}
          className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium ${
            tab === 'pages'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          페이지 ({pages.length})
        </button>
        <button
          onClick={() => setTab('outline')}
          className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium ${
            tab === 'outline'
              ? 'bg-blue-600 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          목차
        </button>
      </div>

      {tab === 'pages' ? (
        <>
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
            {pages.map((p, idx) => {
              const isActive = idx === activePageIndex;
              return (
                <div
                  key={p.id}
                  draggable
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null && dragIdx !== idx) {
                      onReorderPages(dragIdx, idx);
                    }
                    setDragIdx(null);
                  }}
                  onClick={() => onSelectPage(idx)}
                  className={`group relative rounded-xl p-2 cursor-pointer border transition-all ${
                    isActive
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 shadow'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {/* Mini Page Preview Card */}
                  <div className="aspect-[1/1.414] w-full rounded-lg bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex flex-col items-center justify-center text-xs text-slate-400">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      {idx + 1}
                    </span>
                    <span className="text-[10px]">
                      {p.strokes.length} 획
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      Page {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleBookmark(idx);
                        }}
                        className={`p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 ${
                          p.isBookmarked ? 'text-amber-500' : 'text-slate-400'
                        }`}
                        title="북마크"
                      >
                        <Bookmark className="w-3.5 h-3.5" fill={p.isBookmarked ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicatePage(idx);
                        }}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        title="복제"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {pages.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeletePage(idx);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-red-500"
                          title="삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="p-2.5 border-t border-slate-200 dark:border-slate-800">
            <button
              onClick={onAddPage}
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center justify-center gap-1.5 shadow"
            >
              <FilePlus className="w-4 h-4" />
              새 페이지 추가
            </button>
          </div>
        </>
      ) : (
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {outline.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              PDF 목차 정보가 없습니다.
            </p>
          ) : (
            renderOutlineItems(outline)
          )}
        </div>
      )}
    </aside>
  );
};
