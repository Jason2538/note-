import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Copy,
  Palette,
  RotateCw,
  Scissors,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ImageItem,
  PageData,
  PenToolType,
  SPenButtonAction,
  Stroke,
  StrokePoint,
  TextBoxItem,
} from '../../types';
import {
  dist,
  erasePartialStroke,
  getBoundingBox,
  getStrokeBounds,
  hitTestStroke,
  pointInPolygon,
  recognizeShape,
} from '../../utils/geometry';
import { renderPdfPageToCanvas } from '../../utils/pdfService';
import { renderImages, renderStroke, renderTextBoxes } from '../../utils/strokeRenderer';
import { renderPaperTemplate } from '../../utils/templateRenderer';

interface NoteCanvasProps {
  page: PageData;
  pdfData?: ArrayBuffer;
  activeTool: PenToolType;
  penColor: string;
  penWidth: number;
  sPenButtonAction: SPenButtonAction;
  darkInvertPaper: boolean;
  isDarkTheme: boolean;
  activeRecordingId?: string | null;
  recordingStartTime?: number | null;
  playbackState?: { recordingId: string; currentTimeMs: number } | null;
  onSeekAudio?: (recordingId: string, offsetMs: number) => void;
  onUpdatePage: (updated: PageData, pushHistory?: boolean) => void;
  onLassoSendToAi?: (croppedDataUrl: string) => void;
}

export const NoteCanvas: React.FC<NoteCanvasProps> = ({
  page,
  pdfData,
  activeTool,
  penColor,
  penWidth,
  sPenButtonAction,
  darkInvertPaper,
  isDarkTheme,
  activeRecordingId,
  recordingStartTime,
  playbackState,
  onSeekAudio,
  onUpdatePage,
  onLassoSendToAi,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const highlighterCanvasRef = useRef<HTMLCanvasElement>(null);
  const strokeCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeCanvasRef = useRef<HTMLCanvasElement>(null);

  // Viewport pan & zoom
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const panRef = useRef({ x: 0, y: 0 });
  useEffect(() => {
    zoomRef.current = zoom;
    panRef.current = pan;
  }, [zoom, pan]);

  // S-Pen & Palm Rejection state
  const penHoverRef = useRef(false);
  const penLeaveTimerRef = useRef<number | null>(null);
  const isDrawingRef = useRef(false);
  const currentPointsRef = useRef<StrokePoint[]>([]);
  const currentToolRef = useRef<PenToolType>(activeTool);
  const holdTimerRef = useRef<number | null>(null);
  const snappedShapeRef = useRef<ReturnType<typeof recognizeShape>>(null);

  // Two-finger pinch/pan state
  const touchPointsRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    dist: number;
    zoom: number;
    midX: number;
    midY: number;
    panX: number;
    panY: number;
  } | null>(null);

  // Lasso selection state
  const [lassoPoly, setLassoPoly] = useState<{ x: number; y: number }[]>([]);
  const [selectedStrokeIds, setSelectedStrokeIds] = useState<string[]>([]);
  const [copiedStrokes, setCopiedStrokes] = useState<Stroke[]>([]);
  const lassoDragStartRef = useRef<{ x: number; y: number } | null>(null);

  // TextBox editing state
  const [editingTextId, setEditingTextId] = useState<string | null>(null);

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

  // Convert client pointer coordinates to logical page coordinates
  const toPageCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = activeCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * page.width;
    const y = ((clientY - rect.top) / rect.height) * page.height;
    return { x, y };
  }, [page.width, page.height]);

  // 1. Render Background Layer (Paper Template or PDF)
  useEffect(() => {
    const bg = bgCanvasRef.current;
    if (!bg) return;
    let cancelled = false;

    const renderBg = async () => {
      if (pdfData && page.pdfPageNumber) {
        await renderPdfPageToCanvas(pdfData, page.pdfPageNumber, bg, page.width);
      } else {
        bg.width = page.width * dpr;
        bg.height = page.height * dpr;
        const ctx = bg.getContext('2d');
        if (!ctx || cancelled) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderPaperTemplate(ctx, page.width, page.height, page.templateType);
      }
    };
    renderBg();
    return () => {
      cancelled = true;
    };
  }, [page.id, page.width, page.height, page.templateType, page.pdfPageNumber, pdfData, dpr]);

  // 2. Render Highlighter + Normal Stroke Layers
  const redrawCommittedLayers = useCallback(() => {
    const hCanvas = highlighterCanvasRef.current;
    const sCanvas = strokeCanvasRef.current;
    if (!hCanvas || !sCanvas) return;

    hCanvas.width = page.width * dpr;
    hCanvas.height = page.height * dpr;
    sCanvas.width = page.width * dpr;
    sCanvas.height = page.height * dpr;

    const hCtx = hCanvas.getContext('2d')!;
    const sCtx = sCanvas.getContext('2d')!;
    hCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hCtx.clearRect(0, 0, page.width, page.height);
    sCtx.clearRect(0, 0, page.width, page.height);

    for (const stroke of page.strokes) {
      const isHighlighted =
        !!playbackState &&
        stroke.audioRecordingId === playbackState.recordingId &&
        stroke.audioOffsetMs !== undefined &&
        Math.abs(stroke.audioOffsetMs - playbackState.currentTimeMs) <= 1500;

      if (stroke.tool === 'highlighter' || stroke.tool === 'shape') {
        renderStroke(hCtx, stroke, isHighlighted);
      } else {
        renderStroke(sCtx, stroke, isHighlighted);
      }
    }

    renderImages(sCtx, page.images, redrawCommittedLayers);
    renderTextBoxes(sCtx, page.textBoxes);
  }, [page.width, page.height, page.strokes, page.images, page.textBoxes, playbackState, dpr]);

  useEffect(() => {
    redrawCommittedLayers();
  }, [redrawCommittedLayers]);

  // 3. Render Active Layer (current stroke or lasso)
  const redrawActiveLayer = useCallback(
    (polyOverride?: { x: number; y: number }[]) => {
      const aCanvas = activeCanvasRef.current;
      if (!aCanvas) return;
      aCanvas.width = page.width * dpr;
      aCanvas.height = page.height * dpr;
      const ctx = aCanvas.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, page.width, page.height);

      const pts = currentPointsRef.current;
      const tool = currentToolRef.current;

      if (isDrawingRef.current && pts.length > 0) {
        if (tool === 'lasso') {
          ctx.save();
          ctx.strokeStyle = '#3B82F6';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
          ctx.restore();
        } else if (
          tool === 'fountain' ||
          tool === 'ballpoint' ||
          tool === 'pencil' ||
          tool === 'highlighter'
        ) {
          const tempStroke: Stroke = {
            id: 'active',
            tool: snappedShapeRef.current ? 'shape' : tool,
            color: penColor,
            baseWidth: tool === 'highlighter' ? Math.max(14, penWidth * 4) : penWidth,
            opacity: tool === 'highlighter' ? 0.36 : 1,
            points: pts,
            shapeData: snappedShapeRef.current || undefined,
            timestampStart: Date.now(),
            timestampEnd: Date.now(),
          };
          renderStroke(ctx, tempStroke, false);
        }
      }

      const activePoly = polyOverride || lassoPoly;
      if (activePoly.length > 2 && selectedStrokeIds.length > 0) {
        const selected = page.strokes.filter((s) => selectedStrokeIds.includes(s.id));
        const allPts = selected.flatMap((s) =>
          s.shapeData
            ? [
                { x: s.shapeData.x1, y: s.shapeData.y1 },
                { x: s.shapeData.x2, y: s.shapeData.y2 },
              ]
            : s.points
        );
        if (allPts.length > 0) {
          const box = getBoundingBox(allPts);
          ctx.save();
          ctx.strokeStyle = '#3B82F6';
          ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.fillRect(box.minX - 10, box.minY - 10, box.width + 20, box.height + 20);
          ctx.strokeRect(box.minX - 10, box.minY - 10, box.width + 20, box.height + 20);
          ctx.restore();
        }
      }
    },
    [page.width, page.height, page.strokes, penColor, penWidth, lassoPoly, selectedStrokeIds, dpr]
  );

  useEffect(() => {
    redrawActiveLayer();
  }, [redrawActiveLayer]);

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const scheduleShapeHold = (tool: PenToolType) => {
    clearHoldTimer();
    if (tool !== 'fountain' && tool !== 'ballpoint' && tool !== 'pencil' && tool !== 'highlighter') {
      return;
    }
    const delay = tool === 'highlighter' ? 400 : 500;
    holdTimerRef.current = window.setTimeout(() => {
      if (!isDrawingRef.current) return;
      const shape = recognizeShape(currentPointsRef.current, tool === 'highlighter');
      if (shape) {
        snappedShapeRef.current = shape;
        redrawActiveLayer();
      }
    }, delay);
  };

  const handleEraseAt = (x: number, y: number, mode: PenToolType) => {
    let changed = false;
    let nextStrokes: Stroke[] = [];

    for (const s of page.strokes) {
      if (mode === 'eraser-highlighter' && s.tool !== 'highlighter') {
        nextStrokes.push(s);
        continue;
      }
      if (hitTestStroke(s, x, y, 16)) {
        changed = true;
        if (mode === 'eraser-partial') {
          const remaining = erasePartialStroke(s, x, y, 16);
          nextStrokes.push(...remaining);
        }
        // stroke / highlighter-only: omit entire stroke
      } else {
        nextStrokes.push(s);
      }
    }

    if (changed) {
      onUpdatePage({ ...page, strokes: nextStrokes, updatedAt: Date.now() }, false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();

    // Palm rejection: ignore touch if S Pen is hovering/active
    if (e.pointerType === 'touch') {
      if (penHoverRef.current || isDrawingRef.current) return;
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Two-finger pinch/pan
      if (touchPointsRef.current.size === 2) {
        const pts = Array.from(touchPointsRef.current.values());
        pinchStartRef.current = {
          dist: dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y),
          zoom: zoomRef.current,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          panX: panRef.current.x,
          panY: panRef.current.y,
        };
      } else if (touchPointsRef.current.size === 1 && activeTool === 'pan') {
        pinchStartRef.current = {
          dist: 1,
          zoom: zoomRef.current,
          midX: e.clientX,
          midY: e.clientY,
          panX: panRef.current.x,
          panY: panRef.current.y,
        };
      }
      return;
    }

    // Pen or Mouse input
    if (e.pointerType === 'pen') {
      penHoverRef.current = true;
      if (penLeaveTimerRef.current) window.clearTimeout(penLeaveTimerRef.current);
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toPageCoords(e.clientX, e.clientY);

    // Check S-Pen side button (buttons === 2 or 32)
    const sideButtonPressed = (e.buttons & 2) !== 0 || (e.buttons & 32) !== 0;
    const effectiveTool: PenToolType = sideButtonPressed ? sPenButtonAction : activeTool;
    currentToolRef.current = effectiveTool;

    // TextBox creation
    if (effectiveTool === 'textbox') {
      const newTb: TextBoxItem = {
        id: `tb_${Date.now()}`,
        x: pt.x,
        y: pt.y,
        width: 280,
        height: 90,
        text: '텍스트를 입력하세요',
        fontSize: 20,
        color: penColor,
        fontFamily: 'Pretendard, sans-serif',
      };
      onUpdatePage({ ...page, textBoxes: [...page.textBoxes, newTb], updatedAt: Date.now() }, true);
      setEditingTextId(newTb.id);
      return;
    }

    // If pan tool & clicked on audio-synced stroke -> seek audio
    if (effectiveTool === 'pan' && onSeekAudio) {
      const hit = page.strokes.find((s) => s.audioRecordingId && hitTestStroke(s, pt.x, pt.y, 18));
      if (hit && hit.audioRecordingId && hit.audioOffsetMs !== undefined) {
        onSeekAudio(hit.audioRecordingId, hit.audioOffsetMs);
        return;
      }
    }

    // Check if dragging existing lasso selection
    if (effectiveTool === 'lasso' && selectedStrokeIds.length > 0) {
      const selected = page.strokes.filter((s) => selectedStrokeIds.includes(s.id));
      const allPts = selected.flatMap((s) =>
        s.shapeData ? [{ x: s.shapeData.x1, y: s.shapeData.y1 }, { x: s.shapeData.x2, y: s.shapeData.y2 }] : s.points
      );
      if (allPts.length > 0) {
        const box = getBoundingBox(allPts);
        if (
          pt.x >= box.minX - 14 &&
          pt.x <= box.maxX + 14 &&
          pt.y >= box.minY - 14 &&
          pt.y <= box.maxY + 14
        ) {
          lassoDragStartRef.current = pt;
          return;
        }
      }
      setSelectedStrokeIds([]);
      setLassoPoly([]);
    }

    isDrawingRef.current = true;
    snappedShapeRef.current = null;
    const strokePt: StrokePoint = {
      x: pt.x,
      y: pt.y,
      pressure: e.pressure > 0 ? e.pressure : 0.5,
      tiltX: e.tiltX || 0,
      tiltY: e.tiltY || 0,
      t: Date.now(),
    };
    currentPointsRef.current = [strokePt];

    if (
      effectiveTool === 'eraser-stroke' ||
      effectiveTool === 'eraser-partial' ||
      effectiveTool === 'eraser-highlighter'
    ) {
      handleEraseAt(pt.x, pt.y, effectiveTool);
    } else {
      scheduleShapeHold(effectiveTool);
      redrawActiveLayer();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen') {
      penHoverRef.current = true;
      if (penLeaveTimerRef.current) window.clearTimeout(penLeaveTimerRef.current);
    }

    // Touch pinch-to-zoom / pan
    if (e.pointerType === 'touch') {
      if (penHoverRef.current || isDrawingRef.current) return;
      if (!touchPointsRef.current.has(e.pointerId)) return;
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (touchPointsRef.current.size === 2 && pinchStartRef.current) {
        const pts = Array.from(touchPointsRef.current.values());
        const newDist = dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
        const newMidX = (pts[0].x + pts[1].x) / 2;
        const newMidY = (pts[0].y + pts[1].y) / 2;
        const scaleRatio = newDist / Math.max(10, pinchStartRef.current.dist);
        const nextZoom = Math.max(0.4, Math.min(4, pinchStartRef.current.zoom * scaleRatio));
        setZoom(nextZoom);
        setPan({
          x: pinchStartRef.current.panX + (newMidX - pinchStartRef.current.midX),
          y: pinchStartRef.current.panY + (newMidY - pinchStartRef.current.midY),
        });
      } else if (touchPointsRef.current.size === 1 && activeTool === 'pan' && pinchStartRef.current) {
        setPan({
          x: pinchStartRef.current.panX + (e.clientX - pinchStartRef.current.midX),
          y: pinchStartRef.current.panY + (e.clientY - pinchStartRef.current.midY),
        });
      }
      return;
    }

    const pt = toPageCoords(e.clientX, e.clientY);

    // Dragging lasso selection
    if (lassoDragStartRef.current && selectedStrokeIds.length > 0) {
      const dx = pt.x - lassoDragStartRef.current.x;
      const dy = pt.y - lassoDragStartRef.current.y;
      lassoDragStartRef.current = pt;
      const movedStrokes = page.strokes.map((s) => {
        if (!selectedStrokeIds.includes(s.id)) return s;
        return {
          ...s,
          points: s.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
          shapeData: s.shapeData
            ? {
                ...s.shapeData,
                x1: s.shapeData.x1 + dx,
                y1: s.shapeData.y1 + dy,
                x2: s.shapeData.x2 + dx,
                y2: s.shapeData.y2 + dy,
                x3: s.shapeData.x3 !== undefined ? s.shapeData.x3 + dx : undefined,
                y3: s.shapeData.y3 !== undefined ? s.shapeData.y3 + dy : undefined,
              }
            : undefined,
        };
      });
      onUpdatePage({ ...page, strokes: movedStrokes, updatedAt: Date.now() }, false);
      return;
    }

    if (!isDrawingRef.current) return;

    const tool = currentToolRef.current;
    if (
      tool === 'eraser-stroke' ||
      tool === 'eraser-partial' ||
      tool === 'eraser-highlighter'
    ) {
      handleEraseAt(pt.x, pt.y, tool);
      return;
    }

    const prev = currentPointsRef.current[currentPointsRef.current.length - 1];
    if (prev && dist(prev.x, prev.y, pt.x, pt.y) < 1.5) return;

    // Reset hold-to-shape timer if pen moved significantly
    if (prev && dist(prev.x, prev.y, pt.x, pt.y) > 5) {
      snappedShapeRef.current = null;
      scheduleShapeHold(tool);
    }

    currentPointsRef.current.push({
      x: pt.x,
      y: pt.y,
      pressure: e.pressure > 0 ? e.pressure : 0.5,
      tiltX: e.tiltX || 0,
      tiltY: e.tiltY || 0,
      t: Date.now(),
    });

    redrawActiveLayer();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      touchPointsRef.current.delete(e.pointerId);
      if (touchPointsRef.current.size < 2) {
        pinchStartRef.current = null;
      }
      return;
    }

    if (e.pointerType === 'pen') {
      penLeaveTimerRef.current = window.setTimeout(() => {
        penHoverRef.current = false;
      }, 350);
    }

    if (lassoDragStartRef.current) {
      lassoDragStartRef.current = null;
      onUpdatePage({ ...page, updatedAt: Date.now() }, true);
      return;
    }

    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    clearHoldTimer();

    const tool = currentToolRef.current;
    const pts = currentPointsRef.current;
    currentPointsRef.current = [];

    if (tool === 'lasso') {
      if (pts.length > 3) {
        const poly = pts.map((p) => ({ x: p.x, y: p.y }));
        const matched = page.strokes
          .filter((s) => {
            if (s.shapeData) {
              return pointInPolygon((s.shapeData.x1 + s.shapeData.x2) / 2, (s.shapeData.y1 + s.shapeData.y2) / 2, poly);
            }
            return s.points.some((p) => pointInPolygon(p.x, p.y, poly));
          })
          .map((s) => s.id);
        setLassoPoly(poly);
        setSelectedStrokeIds(matched);
      }
      redrawActiveLayer();
      return;
    }

    if (
      tool === 'fountain' ||
      tool === 'ballpoint' ||
      tool === 'pencil' ||
      tool === 'highlighter'
    ) {
      if (pts.length > 0) {
        const now = Date.now();
        const newStroke: Stroke = {
          id: `st_${now}_${Math.random().toString(36).slice(2, 7)}`,
          tool: snappedShapeRef.current ? 'shape' : tool,
          color: penColor,
          baseWidth: tool === 'highlighter' ? Math.max(14, penWidth * 4) : penWidth,
          opacity: tool === 'highlighter' ? 0.36 : 1,
          points: pts,
          shapeData: snappedShapeRef.current || undefined,
          timestampStart: pts[0].t,
          timestampEnd: now,
          audioRecordingId: activeRecordingId || undefined,
          audioOffsetMs:
            activeRecordingId && recordingStartTime ? Math.max(0, now - recordingStartTime) : undefined,
        };
        snappedShapeRef.current = null;
        onUpdatePage(
          {
            ...page,
            strokes: [...page.strokes, newStroke],
            updatedAt: now,
          },
          true
        );
      }
    }

    redrawActiveLayer();
  };

  // Lasso transform actions
  const transformSelected = (fn: (s: Stroke, cx: number, cy: number) => Stroke) => {
    const selected = page.strokes.filter((s) => selectedStrokeIds.includes(s.id));
    if (selected.length === 0) return;
    const allPts = selected.flatMap((s) =>
      s.shapeData ? [{ x: s.shapeData.x1, y: s.shapeData.y1 }, { x: s.shapeData.x2, y: s.shapeData.y2 }] : s.points
    );
    const box = getBoundingBox(allPts);
    const nextStrokes = page.strokes.map((s) =>
      selectedStrokeIds.includes(s.id) ? fn(s, box.cx, box.cy) : s
    );
    onUpdatePage({ ...page, strokes: nextStrokes, updatedAt: Date.now() }, true);
  };

  const scaleSelection = (factor: number) => {
    transformSelected((s, cx, cy) => ({
      ...s,
      points: s.points.map((p) => ({ ...p, x: cx + (p.x - cx) * factor, y: cy + (p.y - cy) * factor })),
      shapeData: s.shapeData
        ? {
            ...s.shapeData,
            x1: cx + (s.shapeData.x1 - cx) * factor,
            y1: cy + (s.shapeData.y1 - cy) * factor,
            x2: cx + (s.shapeData.x2 - cx) * factor,
            y2: cy + (s.shapeData.y2 - cy) * factor,
          }
        : undefined,
    }));
  };

  const rotateSelection = (deg = 15) => {
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rot = (x: number, y: number, cx: number, cy: number) => ({
      x: cx + (x - cx) * cos - (y - cy) * sin,
      y: cy + (x - cx) * sin + (y - cy) * cos,
    });
    transformSelected((s, cx, cy) => ({
      ...s,
      points: s.points.map((p) => ({ ...p, ...rot(p.x, p.y, cx, cy) })),
      shapeData: s.shapeData
        ? {
            ...s.shapeData,
            ...(() => {
              const p1 = rot(s.shapeData!.x1, s.shapeData!.y1, cx, cy);
              const p2 = rot(s.shapeData!.x2, s.shapeData!.y2, cx, cy);
              return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
            })(),
          }
        : undefined,
    }));
  };

  const recolorSelection = (newColor: string) => {
    transformSelected((s) => ({ ...s, color: newColor }));
  };

  const deleteSelection = () => {
    const nextStrokes = page.strokes.filter((s) => !selectedStrokeIds.includes(s.id));
    setSelectedStrokeIds([]);
    setLassoPoly([]);
    onUpdatePage({ ...page, strokes: nextStrokes, updatedAt: Date.now() }, true);
  };

  const copySelection = () => {
    const selected = page.strokes.filter((s) => selectedStrokeIds.includes(s.id));
    setCopiedStrokes(selected);
  };

  const pasteSelection = () => {
    if (copiedStrokes.length === 0) return;
    const clones = copiedStrokes.map((s) => ({
      ...s,
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      points: s.points.map((p) => ({ ...p, x: p.x + 30, y: p.y + 30 })),
      shapeData: s.shapeData
        ? {
            ...s.shapeData,
            x1: s.shapeData.x1 + 30,
            y1: s.shapeData.y1 + 30,
            x2: s.shapeData.x2 + 30,
            y2: s.shapeData.y2 + 30,
          }
        : undefined,
    }));
    onUpdatePage({ ...page, strokes: [...page.strokes, ...clones], updatedAt: Date.now() }, true);
    setSelectedStrokeIds(clones.map((c) => c.id));
  };

  const captureSelectionAsPng = (): string | null => {
    const selected = page.strokes.filter((s) => selectedStrokeIds.includes(s.id));
    if (selected.length === 0) return null;
    const boundsList = selected.map(getStrokeBounds);
    const minX = Math.max(0, Math.min(...boundsList.map((b) => b.minX)) - 20);
    const minY = Math.max(0, Math.min(...boundsList.map((b) => b.minY)) - 20);
    const maxX = Math.min(page.width, Math.max(...boundsList.map((b) => b.maxX)) + 20);
    const maxY = Math.min(page.height, Math.max(...boundsList.map((b) => b.maxY)) + 20);
    const w = Math.max(80, Math.round(maxX - minX));
    const h = Math.max(80, Math.round(maxY - minY));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d')!;
    if (bgCanvasRef.current) {
      ctx.drawImage(
        bgCanvasRef.current,
        (minX / page.width) * bgCanvasRef.current.width,
        (minY / page.height) * bgCanvasRef.current.height,
        (w / page.width) * bgCanvasRef.current.width,
        (h / page.height) * bgCanvasRef.current.height,
        0,
        0,
        w,
        h
      );
    }
    ctx.translate(-minX, -minY);
    for (const s of selected) renderStroke(ctx, s, false);
    return off.toDataURL('image/png');
  };

  const paperInvertClass = isDarkTheme && darkInvertPaper ? 'paper-invert-dark' : '';

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-slate-200/70 dark:bg-slate-900 flex items-center justify-center spen-canvas-surface"
    >
      {/* Zoom & Pan Container */}
      <div
        className="relative shadow-2xl rounded-sm origin-center transition-transform duration-75"
        style={{
          width: page.width,
          height: page.height,
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        {/* Layer 1: Background / PDF */}
        <canvas
          ref={bgCanvasRef}
          className={`absolute inset-0 w-full h-full pointer-events-none rounded-sm ${paperInvertClass}`}
        />
        {/* Layer 2: Highlighter & Shapes */}
        <canvas
          ref={highlighterCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        {/* Layer 3: Normal Strokes, Images & Text */}
        <canvas
          ref={strokeCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        {/* Layer 4: Active Stroke & Lasso */}
        <canvas
          ref={activeCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="absolute inset-0 w-full h-full spen-canvas-surface cursor-crosshair"
        />

        {/* Inline Editable TextBoxes */}
        {page.textBoxes.map((tb) =>
          editingTextId === tb.id ? (
            <textarea
              key={tb.id}
              autoFocus
              value={tb.text}
              onChange={(e) => {
                const updated = page.textBoxes.map((t) =>
                  t.id === tb.id ? { ...t, text: e.target.value } : t
                );
                onUpdatePage({ ...page, textBoxes: updated, updatedAt: Date.now() }, false);
              }}
              onBlur={() => setEditingTextId(null)}
              style={{
                left: tb.x,
                top: tb.y,
                width: tb.width,
                minHeight: tb.height,
                fontSize: tb.fontSize,
                color: tb.color,
              }}
              className="absolute z-20 p-1.5 bg-white/90 dark:bg-slate-800/90 border-2 border-blue-500 rounded shadow-lg outline-none resize"
            />
          ) : (
            <div
              key={tb.id}
              onDoubleClick={() => setEditingTextId(tb.id)}
              style={{ left: tb.x, top: tb.y, width: tb.width, height: tb.height }}
              className="absolute z-10 pointer-events-auto cursor-text hover:ring-1 hover:ring-blue-400/50 rounded"
              title="더블클릭하여 텍스트 편집"
            />
          )
        )}
      </div>

      {/* Lasso Floating Action Bar */}
      {selectedStrokeIds.length > 0 && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/90 dark:bg-slate-800/90 backdrop-blur-xl shadow-xl border border-slate-200/70 dark:border-slate-700/70">
          <span className="text-xs font-medium px-2 text-slate-600 dark:text-slate-300">
            {selectedStrokeIds.length}개 선택
          </span>
          <button
            onClick={() => scaleSelection(1.15)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
            title="확대"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => scaleSelection(0.85)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
            title="축소"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={() => rotateSelection(15)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
            title="15° 회전"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => recolorSelection(penColor)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
            title="현재 펜 색상으로 변경"
          >
            <Palette className="w-4 h-4" />
          </button>
          <button
            onClick={copySelection}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
            title="복사"
          >
            <Copy className="w-4 h-4" />
          </button>
          {copiedStrokes.length > 0 && (
            <button
              onClick={pasteSelection}
              className="px-2 py-1 text-xs rounded-lg bg-blue-500 text-white hover:bg-blue-600"
            >
              붙여넣기
            </button>
          )}
          <button
            onClick={() => {
              const url = captureSelectionAsPng();
              if (url) {
                const a = document.createElement('a');
                a.href = url;
                a.download = `lasso_extract_${Date.now()}.png`;
                a.click();
              }
            }}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
            title="이미지로 추출"
          >
            <Scissors className="w-4 h-4" />
          </button>
          {onLassoSendToAi && (
            <button
              onClick={() => {
                const url = captureSelectionAsPng();
                if (url) onLassoSendToAi(url);
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600 text-white text-xs font-medium hover:bg-violet-700"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI 질문
            </button>
          )}
          <button
            onClick={deleteSelection}
            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30"
            title="삭제"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Zoom Reset Indicator */}
      <div className="absolute bottom-4 right-4 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-800/80 backdrop-blur-md text-xs font-medium shadow border border-slate-200/60 dark:border-slate-700/60">
        <button onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))} className="px-1">
          -
        </button>
        <button
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="px-1"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button onClick={() => setZoom((z) => Math.min(4, z + 0.15))} className="px-1">
          +
        </button>
      </div>
    </div>
  );
};
