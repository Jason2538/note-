import React, { useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  ClipboardPlus,
  HelpCircle,
  Layers,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  extractJsonArray,
  runGeminiStudyTask,
  type AiTaskMode,
  type FlashcardItem,
  type QuizQuestion,
} from '../../utils/geminiService';

interface AiAssistantPanelProps {
  apiKey: string;
  pageText: string;
  lassoImageDataUrl: string | null;
  onClearLassoImage: () => void;
  onInsertNoteText: (text: string) => void;
  onClose: () => void;
}

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  apiKey,
  pageText,
  lassoImageDataUrl,
  onClearLassoImage,
  onInsertNoteText,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<AiTaskMode>('summary');
  const [textOutput, setTextOutput] = useState('');
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [quiz, setQuiz] = useState<QuizQuestion[]>([]);
  const [userAnswers, setUserAnswers] = useState<Record<number, string>>({});
  const [graded, setGraded] = useState(false);

  const runTask = async (mode: AiTaskMode) => {
    setActiveMode(mode);
    setLoading(true);
    setError(null);
    setGraded(false);
    setUserAnswers({});
    try {
      const raw = await runGeminiStudyTask({
        apiKey,
        mode,
        textContext: pageText,
        imageDataUrl: lassoImageDataUrl,
      });

      if (mode === 'summary' || mode === 'concept_note') {
        setTextOutput(raw);
      } else if (mode === 'flashcards') {
        const cards = extractJsonArray<FlashcardItem>(raw);
        setFlashcards(cards);
        setCardIndex(0);
        setFlipped(false);
      } else if (mode === 'quiz') {
        const qs = extractJsonArray<QuizQuestion>(raw);
        setQuiz(qs);
      }
    } catch (err: any) {
      setError(err?.message || 'AI 요청 처리 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside className="w-80 sm:w-96 h-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-l border-slate-200 dark:border-slate-800 flex flex-col z-40">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-violet-600" />
          <h3 className="text-sm font-bold">Notes+ AI 어시스턴트</h3>
        </div>
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <X className="w-4 h-4" />
        </button>
      </div>

      {lassoImageDataUrl && (
        <div className="px-4 py-2 bg-violet-50 dark:bg-violet-950/40 border-b border-violet-200 dark:border-violet-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img src={lassoImageDataUrl} alt="올가미 선택 영역" className="w-10 h-10 object-contain rounded border bg-white" />
            <span className="text-xs font-medium text-violet-700 dark:text-violet-300">올가미 선택 이미지 첨부됨</span>
          </div>
          <button onClick={onClearLassoImage} className="text-xs text-slate-400 hover:text-slate-600">
            해제
          </button>
        </div>
      )}

      {/* 4 Action Buttons */}
      <div className="grid grid-cols-2 gap-2 p-3 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => runTask('summary')}
          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-violet-100 dark:hover:bg-violet-900/40 text-xs font-semibold flex items-center gap-1.5"
        >
          <BookOpenCheck className="w-3.5 h-3.5 text-violet-600" />
          핵심 요약
        </button>
        <button
          onClick={() => runTask('concept_note')}
          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-violet-100 dark:hover:bg-violet-900/40 text-xs font-semibold flex items-center gap-1.5"
        >
          <ClipboardPlus className="w-3.5 h-3.5 text-blue-600" />
          개념 노트 생성
        </button>
        <button
          onClick={() => runTask('flashcards')}
          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-violet-100 dark:hover:bg-violet-900/40 text-xs font-semibold flex items-center gap-1.5"
        >
          <Layers className="w-3.5 h-3.5 text-emerald-600" />
          암기 플래시카드
        </button>
        <button
          onClick={() => runTask('quiz')}
          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-violet-100 dark:hover:bg-violet-900/40 text-xs font-semibold flex items-center gap-1.5"
        >
          <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
          실전 퀴즈 5문제
        </button>
      </div>

      {/* Results Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading && (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-violet-600" />
            <span className="text-xs">Gemini AI가 내용을 분석하고 있습니다...</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-xs">
            {error}
          </div>
        )}

        {!loading && !error && (activeMode === 'summary' || activeMode === 'concept_note') && textOutput && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs leading-relaxed whitespace-pre-wrap">
              {textOutput}
            </div>
            <button
              onClick={() => onInsertNoteText(textOutput)}
              className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <ClipboardPlus className="w-3.5 h-3.5" />
              노트에 텍스트 상자로 바로 삽입
            </button>
          </div>
        )}

        {!loading && !error && activeMode === 'flashcards' && flashcards.length > 0 && (
          <div className="space-y-3">
            <div
              onClick={() => setFlipped((f) => !f)}
              className="min-h-[180px] p-5 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex flex-col items-center justify-center text-center cursor-pointer shadow-lg"
            >
              <span className="text-[10px] uppercase tracking-wider opacity-75 mb-2">
                {flipped ? '뒷면 (정답/설명)' : '앞면 (질문/용어)'} — 터치해서 뒤집기
              </span>
              <p className="text-sm font-semibold leading-relaxed">
                {flipped ? flashcards[cardIndex].back : flashcards[cardIndex].front}
              </p>
            </div>
            <div className="flex items-center justify-between text-xs">
              <button
                disabled={cardIndex === 0}
                onClick={() => {
                  setCardIndex((i) => i - 1);
                  setFlipped(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
              >
                이전
              </button>
              <span className="font-medium">
                {cardIndex + 1} / {flashcards.length}
              </span>
              <button
                disabled={cardIndex === flashcards.length - 1}
                onClick={() => {
                  setCardIndex((i) => i + 1);
                  setFlipped(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40"
              >
                다음
              </button>
            </div>
          </div>
        )}

        {!loading && !error && activeMode === 'quiz' && quiz.length > 0 && (
          <div className="space-y-4">
            {quiz.map((q, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2 text-xs">
                <p className="font-semibold">
                  Q{idx + 1}. {q.question}
                </p>
                {q.type === 'mcq' && q.options ? (
                  <div className="space-y-1">
                    {q.options.map((opt) => (
                      <label key={opt} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name={`q_${idx}`}
                          checked={userAnswers[idx] === opt}
                          onChange={() => setUserAnswers((prev) => ({ ...prev, [idx]: opt }))}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={userAnswers[idx] || ''}
                    onChange={(e) => setUserAnswers((prev) => ({ ...prev, [idx]: e.target.value }))}
                    placeholder="단답형 정답 입력..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                )}
                {graded && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-[11px] space-y-1">
                    <p className="font-bold text-emerald-600 dark:text-emerald-400">정답: {q.answer}</p>
                    <p className="text-slate-500 dark:text-slate-300">{q.explanation}</p>
                  </div>
                )}
              </div>
            ))}
            <button
              onClick={() => setGraded(true)}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              즉시 채점 및 해설 보기
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
