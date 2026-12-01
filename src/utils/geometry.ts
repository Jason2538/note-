import type { ShapeData, Stroke, StrokePoint } from '../types';

export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return dist(px, py, x1, y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return dist(px, py, x1 + t * dx, y1 + t * dy);
}

export function getBoundingBox(points: { x: number; y: number }[]) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

export function getStrokeBounds(stroke: Stroke) {
  if (stroke.shapeData) {
    const s = stroke.shapeData;
    const xs = [s.x1, s.x2, ...(s.x3 !== undefined ? [s.x3] : [])];
    const ys = [s.y1, s.y2, ...(s.y3 !== undefined ? [s.y3] : [])];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
    };
  }
  return getBoundingBox(stroke.points);
}

export function pointInPolygon(x: number, y: number, poly: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x,
      yi = poly[i].y;
    const xj = poly[j].x,
      yj = poly[j].y;
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function hitTestStroke(stroke: Stroke, x: number, y: number, radius = 14): boolean {
  const effRadius = radius + stroke.baseWidth * 0.5;
  if (stroke.shapeData) {
    const s = stroke.shapeData;
    if (s.kind === 'line') {
      return pointToSegmentDist(x, y, s.x1, s.y1, s.x2, s.y2) <= effRadius;
    }
    if (s.kind === 'rect') {
      const minX = Math.min(s.x1, s.x2),
        maxX = Math.max(s.x1, s.x2);
      const minY = Math.min(s.y1, s.y2),
        maxY = Math.max(s.y1, s.y2);
      return (
        pointToSegmentDist(x, y, minX, minY, maxX, minY) <= effRadius ||
        pointToSegmentDist(x, y, maxX, minY, maxX, maxY) <= effRadius ||
        pointToSegmentDist(x, y, maxX, maxY, minX, maxY) <= effRadius ||
        pointToSegmentDist(x, y, minX, maxY, minX, minY) <= effRadius
      );
    }
    if (s.kind === 'triangle' && s.x3 !== undefined && s.y3 !== undefined) {
      return (
        pointToSegmentDist(x, y, s.x1, s.y1, s.x2, s.y2) <= effRadius ||
        pointToSegmentDist(x, y, s.x2, s.y2, s.x3, s.y3) <= effRadius ||
        pointToSegmentDist(x, y, s.x3, s.y3, s.x1, s.y1) <= effRadius
      );
    }
    // circle / ellipse
    const cx = (s.x1 + s.x2) / 2;
    const cy = (s.y1 + s.y2) / 2;
    const rx = Math.max(4, Math.abs(s.x2 - s.x1) / 2);
    const ry = Math.max(4, Math.abs(s.y2 - s.y1) / 2);
    const norm = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    return Math.abs(Math.sqrt(norm) - 1) * Math.min(rx, ry) <= effRadius;
  }

  const pts = stroke.points;
  if (pts.length === 0) return false;
  if (pts.length === 1) return dist(x, y, pts[0].x, pts[0].y) <= effRadius;
  for (let i = 1; i < pts.length; i++) {
    if (pointToSegmentDist(x, y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= effRadius) {
      return true;
    }
  }
  return false;
}

/**
 * Splits a stroke into remaining sub-strokes after erasing points within radius of (x, y).
 */
export function erasePartialStroke(stroke: Stroke, x: number, y: number, radius = 14): Stroke[] {
  if (stroke.shapeData) {
    return hitTestStroke(stroke, x, y, radius) ? [] : [stroke];
  }
  const effRadius = radius + stroke.baseWidth * 0.4;
  const segments: StrokePoint[][] = [];
  let current: StrokePoint[] = [];

  for (const pt of stroke.points) {
    if (dist(pt.x, pt.y, x, y) > effRadius) {
      current.push(pt);
    } else {
      if (current.length >= 2) {
        segments.push(current);
      }
      current = [];
    }
  }
  if (current.length >= 2) {
    segments.push(current);
  }

  return segments.map((pts, idx) => ({
    ...stroke,
    id: idx === 0 ? stroke.id : `${stroke.id}_part_${Date.now()}_${idx}`,
    points: pts,
  }));
}

/**
 * Recognizes geometric shapes (Line, Circle, Ellipse, Rectangle, Triangle)
 * from a drawn stroke when the user holds the S Pen stationary for 0.5s.
 */
export function recognizeShape(points: StrokePoint[], forceLineOnly = false): ShapeData | null {
  if (points.length < 4) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const box = getBoundingBox(points);
  const diag = Math.hypot(box.width, box.height);
  if (diag < 20) return null;

  let totalLen = 0;
  for (let i = 1; i < points.length; i++) {
    totalLen += dist(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
  }
  const startEndDist = dist(first.x, first.y, last.x, last.y);

  // 1. Straight line check
  if (forceLineOnly || (startEndDist > diag * 0.72 && totalLen < startEndDist * 1.25)) {
    return {
      kind: 'line',
      x1: first.x,
      y1: first.y,
      x2: last.x,
      y2: last.y,
    };
  }

  // Must be roughly closed for 2D shapes
  const isClosed = startEndDist < Math.max(36, diag * 0.35);
  if (!isClosed) {
    // Fallback to line if elongated
    if (totalLen < startEndDist * 1.35) {
      return { kind: 'line', x1: first.x, y1: first.y, x2: last.x, y2: last.y };
    }
    return null;
  }

  // 2. Circle / Ellipse check: compare radial distance variance from center
  const rx = box.width / 2;
  const ry = box.height / 2;
  if (rx > 8 && ry > 8) {
    let radialErr = 0;
    for (const p of points) {
      const norm = Math.sqrt(((p.x - box.cx) / rx) ** 2 + ((p.y - box.cy) / ry) ** 2);
      radialErr += Math.abs(norm - 1);
    }
    const meanRadialErr = radialErr / points.length;
    if (meanRadialErr < 0.16) {
      const aspect = Math.min(rx, ry) / Math.max(rx, ry);
      if (aspect > 0.82) {
        const r = (rx + ry) / 2;
        return {
          kind: 'circle',
          x1: box.cx - r,
          y1: box.cy - r,
          x2: box.cx + r,
          y2: box.cy + r,
        };
      }
      return {
        kind: 'ellipse',
        x1: box.minX,
        y1: box.minY,
        x2: box.maxX,
        y2: box.maxY,
      };
    }
  }

  // 3. Triangle vs Rectangle check using area/perimeter or corner proximity
  // Compute how close points stay to bounding box edges (rectangle) vs triangle vertices
  let rectEdgeHits = 0;
  const tol = Math.max(12, diag * 0.1);
  for (const p of points) {
    const nearLeft = Math.abs(p.x - box.minX) < tol;
    const nearRight = Math.abs(p.x - box.maxX) < tol;
    const nearTop = Math.abs(p.y - box.minY) < tol;
    const nearBottom = Math.abs(p.y - box.maxY) < tol;
    if (nearLeft || nearRight || nearTop || nearBottom) {
      rectEdgeHits++;
    }
  }
  const rectScore = rectEdgeHits / points.length;
  if (rectScore > 0.72) {
    return {
      kind: 'rect',
      x1: box.minX,
      y1: box.minY,
      x2: box.maxX,
      y2: box.maxY,
    };
  }

  // Default closed polygon fallback -> triangle (top-center, bottom-left, bottom-right)
  return {
    kind: 'triangle',
    x1: box.cx,
    y1: box.minY,
    x2: box.minX,
    y2: box.maxY,
    x3: box.maxX,
    y3: box.maxY,
  };
}
