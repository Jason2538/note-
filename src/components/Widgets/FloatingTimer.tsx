import React, { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, X } from 'lucide-react';

interface FloatingTimerProps {
  onClose: () => void;
}

export const FloatingTimer: React.FC<FloatingTimerProps> = ({ onClose }) => {
  const [pos, setPos] = useState({ x: 120, y: 140 });
  const [dragging, setDragging] = useState<{ ox: number; oy: number } | null>(null);
  const [mode, setMode] = useState<'pomodoro' | 'stopwatch'>('pomodoro');
  const [pomoPhase, setPomoPhase] = useState<'focus' | 'break'>('focus');
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSeconds((prev) => {
        if (mode === 'stopwatch') return prev + 1;
        if (prev <= 1) {
          const nextPhase = pomoPhase === 'focus' ? 'break' : 'focus';
          setPomoPhase(nextPhase);
          setRunning(false);
          return nextPhase === 'focus' ? 25 * 60 : 5 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, pomoPhase]);

  const switchMode = (next: 'pomodoro' | 'stopwatch') => {
    setRunning(false);
    setMode(next);
    setPomoPhase('focus');
    setSeconds(next === 'pomodoro' ? 25 * 60 : 0);
  };

  const reset = () => {
    setRunning(false);
    if (mode === 'stopwatch') setSeconds(0);
    else setSeconds(pomoPhase === 'focus' ? 25 * 60 : 5 * 60);
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-50 w-64 rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden select-none"
    >
      <div
        onPointerDown={(e) => setDragging({ ox: e.clientX - pos.x, oy: e.clientY - pos.y })}
        onPointerMove={(e) => {
          if (dragging) setPos({ x: e.clientX - dragging.ox, y: e.clientY - dragging.oy });
        }}
        onPointerUp={() => setDragging(null)}
        className="px-3 py-2 bg-slate-100/80 dark:bg-slate-800/80 flex items-center justify-between cursor-move"
      >
        <span className="text-xs font-bold">스터디 타이머</span>
        <button onClick={onClose} className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 space-y-3 text-center">
        <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
          <button
            onClick={() => switchMode('pomodoro')}
            className={`flex-1 py-1 rounded-lg font-medium ${
              mode === 'pomodoro' ? 'bg-white dark:bg-slate-700 shadow' : ''
            }`}
          >
            뽀모도로
          </button>
          <button
            onClick={() => switchMode('stopwatch')}
            className={`flex-1 py-1 rounded-lg font-medium ${
              mode === 'stopwatch' ? 'bg-white dark:bg-slate-700 shadow' : ''
            }`}
          >
            스톱워치
          </button>
        </div>

        {mode === 'pomodoro' && (
          <div className="flex justify-center gap-2 text-[11px]">
            <button
              onClick={() => {
                setRunning(false);
                setPomoPhase('focus');
                setSeconds(25 * 60);
              }}
              className={`px-2 py-0.5 rounded-full ${
                pomoPhase === 'focus' ? 'bg-rose-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              집중 25분
            </button>
            <button
              onClick={() => {
                setRunning(false);
                setPomoPhase('break');
                setSeconds(5 * 60);
              }}
              className={`px-2 py-0.5 rounded-full ${
                pomoPhase === 'break' ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              휴식 5분
            </button>
          </div>
        )}

        <div className="text-4xl font-mono font-bold tracking-wider py-1">
          {mm}:{ss}
        </div>

        <div className="flex justify-center gap-2">
          <button
            onClick={() => setRunning((r) => !r)}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {running ? '일시정지' : '시작'}
          </button>
          <button
            onClick={reset}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
