import type { ImageItem, ShapeData, Stroke, StrokePoint, TextBoxItem } from '../types';

export function renderShape(
  ctx: CanvasRenderingContext2D,
  shape: ShapeData,
  color: string,
  width: number,
  opacity: number
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.globalAlpha = opacity;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  if (shape.kind === 'line') {
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
  } else if (shape.kind === 'rect') {
    const x = Math.min(shape.x1, shape.x2);
    const y = Math.min(shape.y1, shape.y2);
    const w = Math.abs(shape.x2 - shape.x1);
    const h = Math.abs(shape.y2 - shape.y1);
    ctx.rect(x, y, w, h);
  } else if (shape.kind === 'circle' || shape.kind === 'ellipse') {
    const cx = (shape.x1 + shape.x2) / 2;
    const cy = (shape.y1 + shape.y2) / 2;
    const rx = Math.max(1, Math.abs(shape.x2 - shape.x1) / 2);
    const ry = Math.max(1, Math.abs(shape.y2 - shape.y1) / 2);
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  } else if (shape.kind === 'triangle' && shape.x3 !== undefined && shape.y3 !== undefined) {
    ctx.moveTo(shape.x1, shape.y1);
    ctx.lineTo(shape.x2, shape.y2);
    ctx.lineTo(shape.x3, shape.y3);
    ctx.closePath();
  }
  ctx.stroke();
  ctx.restore();
}

export function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  isHighlightedByAudio = false
) {
  if (stroke.shapeData) {
    renderShape(ctx, stroke.shapeData, stroke.color, stroke.baseWidth, stroke.opacity);
    return;
  }

  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineCap = stroke.tool === 'highlighter' ? 'butt' : 'round';
  ctx.lineJoin = 'round';

  if (stroke.tool === 'highlighter') {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.36;
  } else {
    ctx.globalAlpha = stroke.opacity;
  }

  if (isHighlightedByAudio) {
    ctx.shadowColor = '#F59E0B';
    ctx.shadowBlur = 10;
  }

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, Math.max(1, stroke.baseWidth * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Ballpoint & Highlighter: smooth quadratic Bezier with uniform width
  if (stroke.tool === 'ballpoint' || stroke.tool === 'highlighter') {
    ctx.lineWidth = stroke.baseWidth;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Fountain pen (pressure-sensitive) & Pencil (tilt-sensitive + textured)
  for (let i = 1; i < pts.length; i++) {
    const p0: StrokePoint = pts[i - 1];
    const p1: StrokePoint = pts[i];
    const midX = (p0.x + p1.x) / 2;
    const midY = (p0.y + p1.y) / 2;

    const avgPressure = (p0.pressure + p1.pressure) / 2 || 0.5;

    if (stroke.tool === 'fountain') {
      const pressureFactor = 0.35 + avgPressure * 1.35;
      ctx.lineWidth = Math.max(0.8, stroke.baseWidth * pressureFactor);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(p0.x, p0.y, midX, midY);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    } else if (stroke.tool === 'pencil') {
      const tiltMag = Math.min(1, Math.hypot(p1.tiltX || 0, p1.tiltY || 0) / 60);
      const tiltBoost = 1 + tiltMag * 2.2;
      ctx.lineWidth = Math.max(0.8, stroke.baseWidth * (0.6 + avgPressure * 0.6) * tiltBoost);
      ctx.globalAlpha = Math.max(0.18, stroke.opacity * (0.45 + avgPressure * 0.45 - tiltMag * 0.15));
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      // Subtle graphite grain when tilted
      if (tiltMag > 0.2) {
        const steps = 3;
        for (let g = 0; g < steps; g++) {
          const jx = ((Math.sin(p1.x * 13.7 + g) + 1) * 0.5 - 0.5) * ctx.lineWidth * 0.8;
          const jy = ((Math.cos(p1.y * 17.3 + g) + 1) * 0.5 - 0.5) * ctx.lineWidth * 0.8;
          ctx.fillRect(p1.x + jx, p1.y + jy, 1.3, 1.3);
        }
      }
    }
  }

  ctx.restore();
}

export function renderTextBoxes(ctx: CanvasRenderingContext2D, textBoxes: TextBoxItem[]) {
  for (const tb of textBoxes) {
    ctx.save();
    ctx.fillStyle = tb.color;
    ctx.font = `${tb.fontSize}px ${tb.fontFamily || 'sans-serif'}`;
    ctx.textBaseline = 'top';
    const lines = wrapText(ctx, tb.text, tb.width - 12);
    const lineHeight = tb.fontSize * 1.4;
    lines.forEach((line, idx) => {
      ctx.fillText(line, tb.x + 6, tb.y + 6 + idx * lineHeight);
    });
    ctx.restore();
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    let line = '';
    for (const ch of para) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    lines.push(line);
  }
  return lines;
}

const imageCache = new Map<string, HTMLImageElement>();

export function renderImages(
  ctx: CanvasRenderingContext2D,
  images: ImageItem[],
  onImageLoaded?: () => void
) {
  for (const item of images) {
    let img = imageCache.get(item.dataUrl);
    if (!img) {
      img = new Image();
      img.onload = () => onImageLoaded?.();
      img.src = item.dataUrl;
      imageCache.set(item.dataUrl, img);
    }
    if (img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.translate(item.x + item.width / 2, item.y + item.height / 2);
      ctx.rotate((item.rotation * Math.PI) / 180);
      ctx.drawImage(img, -item.width / 2, -item.height / 2, item.width, item.height);
      ctx.restore();
    }
  }
}
