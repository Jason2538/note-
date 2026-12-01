import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Trash2, X } from 'lucide-react';
import { db } from '../../db/database';
import type { AudioRecording } from '../../types';

interface FloatingAudioRecorderProps {
  notebookId: string;
  pageId: string;
  onClose: () => void;
  onRecordingStateChange: (recordingId: string | null, startTime: number | null) => void;
  onPlaybackUpdate: (state: { recordingId: string; currentTimeMs: number } | null) => void;
  seekRequest?: { recordingId: string; offsetMs: number } | null;
}

export const FloatingAudioRecorder: React.FC<FloatingAudioRecorderProps> = ({
  notebookId,
  pageId,
  onClose,
  onRecordingStateChange,
  onPlaybackUpdate,
  seekRequest,
}) => {
  const [pos, setPos] = useState({ x: 160, y: 160 });
  const [dragging, setDragging] = useState<{ ox: number; oy: number } | null>(null);
  const [recordings, setRecordings] = useState<AudioRecording[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const activeRecIdRef = useRef<string | null>(null);
  const startTimeRef = useRef<number>(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadRecordings = async () => {
    const list = await db.recordings.where('notebookId').equals(notebookId).toArray();
    setRecordings(list.sort((a, b) => b.createdAt - a.createdAt));
  };

  useEffect(() => {
    loadRecordings();
    return () => {
      audioRef.current?.pause();
      onPlaybackUpdate(null);
    };
  }, [notebookId]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const recId = `rec_${Date.now()}`;
      const startTs = Date.now();

      activeRecIdRef.current = recId;
      startTimeRef.current = startTs;
      chunksRef.current = [];

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const rec: AudioRecording = {
          id: recId,
          notebookId,
          pageId,
          name: `강의 녹음 ${new Date(startTs).toLocaleTimeString('ko-KR', {
            hour: '2-digit',
            minute: '2-digit',
          })}`,
          mimeType: mr.mimeType || 'audio/webm',
          blob,
          durationMs: Date.now() - startTs,
          createdAt: startTs,
        };
        await db.recordings.add(rec);
        onRecordingStateChange(null, null);
        loadRecordings();
      };

      mr.start(500);
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      onRecordingStateChange(recId, startTs);
    } catch {
      alert('마이크 권한을 확인할 수 없습니다.');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  const playRecording = (rec: AudioRecording, startOffsetMs = 0) => {
    audioRef.current?.pause();
    const url = URL.createObjectURL(rec.blob);
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingId(rec.id);

    audio.currentTime = startOffsetMs / 1000;
    audio.ontimeupdate = () => {
      onPlaybackUpdate({ recordingId: rec.id, currentTimeMs: audio.currentTime * 1000 });
    };
    audio.onended = () => {
      setPlayingId(null);
      onPlaybackUpdate(null);
      URL.revokeObjectURL(url);
    };
    audio.play();
  };

  useEffect(() => {
    if (!seekRequest) return;
    const target = recordings.find((r) => r.id === seekRequest.recordingId);
    if (target) {
      playRecording(target, seekRequest.offsetMs);
    }
  }, [seekRequest]);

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
        <span className="text-xs font-bold">음성 녹음 & 필기 동기화</span>
        <button onClick={onClose} className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3 space-y-3">
        <button
          onClick={isRecording ? stopRecording : startRecording}
          className={`w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 text-white ${
            isRecording ? 'bg-rose-600 animate-pulse' : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          {isRecording ? '녹음 중지 (필기 타임스탬프 저장 중)' : '새 강의 녹음 시작'}
        </button>

        <div className="max-h-44 overflow-y-auto space-y-1.5">
          {recordings.length === 0 ? (
            <p className="text-[11px] text-slate-400 text-center py-3">
              녹음 중 필기하면 재생 시 해당 필기가 하이라이트됩니다.
            </p>
          ) : (
            recordings.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">{rec.name}</p>
                  <p className="text-[10px] text-slate-400">
                    {Math.round(rec.durationMs / 1000)}초
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      if (playingId === rec.id) {
                        audioRef.current?.pause();
                        setPlayingId(null);
                        onPlaybackUpdate(null);
                      } else {
                        playRecording(rec);
                      }
                    }}
                    className="p-1.5 rounded-lg bg-blue-600 text-white"
                  >
                    {playingId === rec.id ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={async () => {
                      await db.recordings.delete(rec.id);
                      loadRecordings();
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
