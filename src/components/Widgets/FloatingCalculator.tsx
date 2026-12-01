import React, { useState } from 'react';
import { ClipboardPaste, X } from 'lucide-react';

interface FloatingCalculatorProps {
  onClose: () => void;
  onPasteToNote: (text: string) => void;
}

export const FloatingCalculator: React.FC<FloatingCalculatorProps> = ({
  onClose,
  onPasteToNote,
}) => {
  const [pos, setPos] = useState({ x: 80, y: 110 });
  const [dragging, setDragging] = useState<{ ox: number; oy: number } | null>(null);
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('0');
  const [scientific, setScientific] = useState(false);

  const evaluate = (input: string) => {
    try {
      const sanitized = input
        .replace(/π/g, 'Math.PI')
        .replace(/e/g, 'Math.E')
        .replace(/sin\(/g, 'Math.sin(')
        .replace(/cos\(/g, 'Math.cos(')
        .replace(/tan\(/g, 'Math.tan(')
        .replace(/sqrt\(/g, 'Math.sqrt(')
        .replace(/log\(/g, 'Math.log10(')
        .replace(/\^/g, '**');
      // eslint-disable-next-line no-new-func
      const val = Function(`"use strict"; return (${sanitized})`)();
      if (typeof val === 'number' && Number.isFinite(val)) {
        setResult(String(Number(val.toFixed(8))));
      } else {
        setResult('오류');
      }
    } catch {
      setResult('오류');
    }
  };

  const press = (val: string) => {
    if (val === 'C') {
      setExpr('');
      setResult('0');
      return;
    }
    if (val === '=') {
      evaluate(expr);
      return;
    }
    if (val === '⌫') {
      setExpr((p) => p.slice(0, -1));
      return;
    }
    setExpr((p) => p + val);
  };

  const basicKeys = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '=', '+'];
  const sciKeys = ['sin(', 'cos(', 'tan(', 'sqrt(', 'log(', '(', ')', '^', 'π', 'e', 'C', '⌫'];

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-50 w-72 rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden select-none"
    >
      <div
        onPointerDown={(e) => setDragging({ ox: e.clientX - pos.x, oy: e.clientY - pos.y })}
        onPointerMove={(e) => {
          if (dragging) setPos({ x: e.clientX - dragging.ox, y: e.clientY - dragging.oy });
        }}
        onPointerUp={() => setDragging(null)}
        className="px-3 py-2 bg-slate-100/80 dark:bg-slate-800/80 flex items-center justify-between cursor-move"
      >
        <span className="text-xs font-bold">미니 계산기</span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setScientific((s) => !s)}
            className="text-[10px] px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 font-semibold"
          >
            {scientific ? '기본' : '공학용'}
          </button>
          <button onClick={onClose} className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-3 space-y-2.5">
        <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-right">
          <div className="text-xs text-slate-400 truncate min-h-[16px]">{expr || '0'}</div>
          <div className="text-xl font-bold truncate">{result}</div>
        </div>

        {scientific && (
          <div className="grid grid-cols-4 gap-1">
            {sciKeys.map((k) => (
              <button
                key={k}
                onClick={() => press(k)}
                className="py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium"
              >
                {k}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-4 gap-1.5">
          {basicKeys.map((k) => (
            <button
              key={k}
              onClick={() => press(k)}
              className={`py-2 rounded-xl text-sm font-semibold ${
                k === '='
                  ? 'bg-blue-600 text-white'
                  : ['/', '*', '-', '+'].includes(k)
                  ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <button
          onClick={() => onPasteToNote(`${expr ? `${expr} = ` : ''}${result}`)}
          className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <ClipboardPaste className="w-3.5 h-3.5" />
          계산 결과 노트에 붙여넣기
        </button>
      </div>
    </div>
  );
};
