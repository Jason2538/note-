import React, { useState } from 'react';
import {
  Calculator,
  ChevronDown,
  ChevronUp,
  Columns,
  Eraser,
  Feather,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Lasso,
  Mic,
  Moon,
  PenTool,
  Pencil,
  Redo2,
  Sparkles,
  Sun,
  Timer,
  Type,
  Undo2,
  Contrast,
} from 'lucide-react';
import type { DockPosition, PenPreset, PenToolType } from '../../types';

interface FloatingToolbarProps {
  activeTool: PenToolType;
  penColor: string;
  penWidth: number;
  presets: PenPreset[];
  dock: DockPosition;
  isDark: boolean;
  darkInvertPaper: boolean;
  splitView: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTool: (tool: PenToolType) => void;
  onSelectColor: (color: string) => void;
  onSelectWidth: (width: number) => void;
  onApplyPreset: (preset: PenPreset) => void;
  onSavePresetSlot: (index: number) => void;
  onChangeDock: (dock: DockPosition) => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleTheme: () => void;
  onToggleInvertPaper: () => void;
  onToggleSplitView: () => void;
  onToggleWidget: (widget: 'calc' | 'timer' | 'audio' | 'ai') => void;
  onInsertImage: () => void;
}

const QUICK_COLORS = ['#1E293B', '#2563EB', '#DC2626', '#16A34A', '#9333EA', '#FACC15'];

export const FloatingToolbar: React.FC<FloatingToolbarProps> = ({
  activeTool,
  penColor,
  penWidth,
  presets,
  dock,
  isDark,
  darkInvertPaper,
  splitView,
  canUndo,
  canRedo,
  onSelectTool,
  onSelectColor,
  onSelectWidth,
  onApplyPreset,
  onSavePresetSlot,
  onChangeDock,
  onUndo,
  onRedo,
  onToggleTheme,
  onToggleInvertPaper,
  onToggleSplitView,
  onToggleWidget,
  onInsertImage,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [showEraserMenu, setShowEraserMenu] = useState(false);

  const isVertical = dock === 'left' || dock === 'right';
  const dockClasses: Record<DockPosition, string> = {
    top: 'top-3 left-1/2 -translate-x-1/2 flex-row',
    bottom: 'bottom-3 left-1/2 -translate-x-1/2 flex-row',
    left: 'left-3 top-1/2 -translate-y-1/2 flex-col',
    right: 'right-3 top-1/2 -translate-y-1/2 flex-col',
  };

  const handleDragEnd = (e: React.DragEvent<HTMLDivElement>) => {
    const { clientX, clientY } = e;
    if (clientX === 0 && clientY === 0) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dTop = clientY;
    const dBottom = h - clientY;
    const dLeft = clientX;
    const dRight = w - clientX;
    const min = Math.min(dTop, dBottom, dLeft, dRight);
    if (min === dTop) onChangeDock('top');
    else if (min === dBottom) onChangeDock('bottom');
    else if (min === dLeft) onChangeDock('left');
    else onChangeDock('right');
  };

  const toolBtn = (tool: PenToolType, icon: React.ReactNode, label: string) => {
    const active = activeTool === tool;
    return (
      <button
        onClick={() => onSelectTool(tool)}
        title={label}
        className={`p-2 rounded-xl transition-all ${
          active
            ? 'bg-blue-600 text-white shadow-md scale-105'
            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
        }`}
      >
        {icon}
      </button>
    );
  };

  if (collapsed) {
    return (
      <div
        draggable
        onDragEnd={handleDragEnd}
        className={`fixed z-40 ${dockClasses[dock]} flex items-center gap-1 p-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-xl border border-slate-200/70 dark:border-slate-700/70`}
      >
        <button
          onClick={() => setCollapsed(false)}
          className="p-2 rounded-xl bg-blue-600 text-white shadow"
          title="툴바 펼치기"
        >
          <PenTool className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      draggable
      onDragEnd={handleDragEnd}
      className={`fixed z-40 ${dockClasses[dock]} flex items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-2xl border border-slate-200/70 dark:border-slate-700/70 max-w-[96vw] overflow-x-auto`}
    >
      {/* Undo / Redo */}
      <div className={`flex ${isVertical ? 'flex-col' : 'flex-row'} items-center gap-0.5`}>
        <button
          disabled={!canUndo}
          onClick={onUndo}
          className="p-1.5 rounded-xl disabled:opacity-30 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
          title="실행 취소"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          disabled={!canRedo}
          onClick={onRedo}
          className="p-1.5 rounded-xl disabled:opacity-30 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
          title="다시 실행"
        >
          <Redo2 className="w-4 h-4" />
        </button>
      </div>

      <div className={`${isVertical ? 'w-6 h-px' : 'w-px h-6'} bg-slate-300/70 dark:bg-slate-700`} />

      {/* Pens */}
      {toolBtn('fountain', <Feather className="w-4 h-4" />, '만년필 (필압)')}
      {toolBtn('ballpoint', <PenTool className="w-4 h-4" />, '볼펜')}
      {toolBtn('pencil', <Pencil className="w-4 h-4" />, '연필 (기울기)')}
      {toolBtn('highlighter', <Highlighter className="w-4 h-4" />, '형광펜 (0.4초 직선)')}

      {/* Eraser with 3 modes */}
      <div className="relative">
        <button
          onClick={() => {
            if (activeTool.startsWith('eraser')) {
              setShowEraserMenu((v) => !v);
            } else {
              onSelectTool('eraser-stroke');
              setShowEraserMenu(true);
            }
          }}
          title="지우개 모드 선택"
          className={`p-2 rounded-xl transition-all ${
            activeTool.startsWith('eraser')
              ? 'bg-rose-500 text-white shadow-md'
              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
          }`}
        >
          <Eraser className="w-4 h-4" />
        </button>
        {showEraserMenu && (
          <div className="absolute top-11 left-0 z-50 w-44 p-1.5 rounded-xl bg-white dark:bg-slate-800 shadow-2xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
            <button
              onClick={() => {
                onSelectTool('eraser-stroke');
                setShowEraserMenu(false);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg ${
                activeTool === 'eraser-stroke' ? 'bg-rose-50 text-rose-600 font-semibold' : 'hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              획 단위 지우개
            </button>
            <button
              onClick={() => {
                onSelectTool('eraser-partial');
                setShowEraserMenu(false);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg ${
                activeTool === 'eraser-partial' ? 'bg-rose-50 text-rose-600 font-semibold' : 'hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              부분(픽셀) 지우개
            </button>
            <button
              onClick={() => {
                onSelectTool('eraser-highlighter');
                setShowEraserMenu(false);
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg ${
                activeTool === 'eraser-highlighter' ? 'bg-rose-50 text-rose-600 font-semibold' : 'hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              형광펜만 지우기
            </button>
          </div>
        )}
      </div>

      {toolBtn('lasso', <Lasso className="w-4 h-4" />, '올가미 선택')}
      {toolBtn('textbox', <Type className="w-4 h-4" />, '텍스트 상자')}
      <button
        onClick={onInsertImage}
        title="이미지 삽입 및 자르기"
        className="p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
      >
        <ImageIcon className="w-4 h-4" />
      </button>
      {toolBtn('pan', <Hand className="w-4 h-4" />, '손바닥 이동 / 음성 탐색')}

      <div className={`${isVertical ? 'w-6 h-px' : 'w-px h-6'} bg-slate-300/70 dark:bg-slate-700`} />

      {/* 5 Pen Presets */}
      <div className={`flex ${isVertical ? 'flex-col' : 'flex-row'} items-center gap-1`}>
        {presets.slice(0, 5).map((p, idx) => (
          <button
            key={p.id}
            onClick={() => onApplyPreset(p)}
            onContextMenu={(e) => {
              e.preventDefault();
              onSavePresetSlot(idx);
            }}
            title={`${p.label} (우클릭: 현재 펜 저장)`}
            className="w-6 h-6 rounded-full border-2 border-white dark:border-slate-700 shadow-sm flex items-center justify-center transition-transform hover:scale-110"
            style={{ backgroundColor: p.color }}
          >
            <span className="text-[9px] font-bold text-white drop-shadow">{idx + 1}</span>
          </button>
        ))}
      </div>

      {/* Quick Colors & Width */}
      <div className={`flex ${isVertical ? 'flex-col' : 'flex-row'} items-center gap-1`}>
        {QUICK_COLORS.map((c) => (
          <button
            key={c}
            onClick={() => onSelectColor(c)}
            className={`w-4 h-4 rounded-full transition-transform ${
              penColor === c ? 'ring-2 ring-blue-500 scale-125' : ''
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
        <input
          type="range"
          min={1}
          max={12}
          step={0.5}
          value={penWidth}
          onChange={(e) => onSelectWidth(Number(e.target.value))}
          className="w-14 accent-blue-600"
          title={`굵기: ${penWidth}px`}
        />
      </div>

      <div className={`${isVertical ? 'w-6 h-px' : 'w-px h-6'} bg-slate-300/70 dark:bg-slate-700`} />

      {/* Study Utilities, Split View, AI & Theme */}
      <button
        onClick={() => onToggleWidget('calc')}
        title="미니 계산기"
        className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
      >
        <Calculator className="w-4 h-4" />
      </button>
      <button
        onClick={() => onToggleWidget('timer')}
        title="뽀모도로 타이머"
        className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
      >
        <Timer className="w-4 h-4" />
      </button>
      <button
        onClick={() => onToggleWidget('audio')}
        title="음성 녹음 & 필기 동기화"
        className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
      >
        <Mic className="w-4 h-4" />
      </button>
      <button
        onClick={onToggleSplitView}
        title="스플릿 뷰 (PDF + 요약 노트)"
        className={`p-2 rounded-xl ${
          splitView ? 'bg-indigo-600 text-white' : 'hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
        }`}
      >
        <Columns className="w-4 h-4" />
      </button>
      <button
        onClick={() => onToggleWidget('ai')}
        title="Gemini AI 학습 어시스턴트"
        className="p-2 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-500 text-white shadow hover:opacity-90"
      >
        <Sparkles className="w-4 h-4" />
      </button>

      <button
        onClick={onToggleTheme}
        title="라이트/다크 모드"
        className="p-2 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
      >
        {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
      </button>
      {isDark && (
        <button
          onClick={onToggleInvertPaper}
          title="다크 모드 용지 색상 반전"
          className={`p-2 rounded-xl ${
            darkInvertPaper ? 'bg-amber-500/20 text-amber-400' : 'hover:bg-slate-700/70'
          }`}
        >
          <Contrast className="w-4 h-4" />
        </button>
      )}

      <button
        onClick={() => setCollapsed(true)}
        title="툴바 접기"
        className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
      >
        {dock === 'bottom' ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
      </button>
    </div>
  );
};
