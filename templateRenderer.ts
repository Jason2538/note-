import type { TemplateType } from '../types';

export function renderPaperTemplate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: TemplateType
) {
  ctx.save();
  // Base background color
  const isDarkTemplate = template === 'blank-dark';
  const isCream = template === 'blank-cream';
  ctx.fillStyle = isDarkTemplate ? '#1E293B' : isCream ? '#FDF8EE' : '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const lineColor = isDarkTemplate ? 'rgba(148, 163, 184, 0.18)' : 'rgba(148, 163, 184, 0.35)';
  const accentColor = isDarkTemplate ? 'rgba(248, 113, 113, 0.35)' : 'rgba(239, 68, 68, 0.35)';
  const textColor = isDarkTemplate ? 'rgba(226, 232, 240, 0.65)' : 'rgba(71, 85, 105, 0.65)';

  ctx.lineWidth = 1;

  if (template === 'lined-narrow' || template === 'lined-wide') {
    const step = template === 'lined-narrow' ? 36 : 52;
    ctx.strokeStyle = lineColor;
    for (let y = 120; y < height - 60; y += step) {
      ctx.beginPath();
      ctx.moveTo(60, y);
      ctx.lineTo(width - 60, y);
      ctx.stroke();
    }
    // Left margin
    ctx.strokeStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(140, 60);
    ctx.lineTo(140, height - 60);
    ctx.stroke();
  } else if (template === 'grid') {
    const step = 36;
    ctx.strokeStyle = lineColor;
    for (let x = 40; x < width - 40; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 40);
      ctx.lineTo(x, height - 40);
      ctx.stroke();
    }
    for (let y = 40; y < height - 40; y += step) {
      ctx.beginPath();
      ctx.moveTo(40, y);
      ctx.lineTo(width - 40, y);
      ctx.stroke();
    }
  } else if (template === 'dotted') {
    const step = 36;
    ctx.fillStyle = 'rgba(100, 116, 139, 0.4)';
    for (let x = 48; x < width - 40; x += step) {
      for (let y = 48; y < height - 40; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (template === 'cornell') {
    ctx.strokeStyle = lineColor;
    // Header line
    ctx.beginPath();
    ctx.moveTo(60, 140);
    ctx.lineTo(width - 60, 140);
    ctx.stroke();
    // Cue column divider
    const cueX = Math.round(width * 0.28);
    ctx.strokeStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(cueX, 140);
    ctx.lineTo(cueX, height - 260);
    ctx.stroke();
    // Summary divider
    ctx.beginPath();
    ctx.moveTo(60, height - 260);
    ctx.lineTo(width - 60, height - 260);
    ctx.stroke();
    // Ruled lines inside note area
    ctx.strokeStyle = lineColor;
    for (let y = 185; y < height - 260; y += 42) {
      ctx.beginPath();
      ctx.moveTo(cueX + 16, y);
      ctx.lineTo(width - 60, y);
      ctx.stroke();
    }
    // Labels
    ctx.fillStyle = textColor;
    ctx.font = '600 18px sans-serif';
    ctx.fillText('TITLE / TOPIC', 64, 115);
    ctx.fillText('CUES & KEYWORDS', 64, 170);
    ctx.fillText('NOTES', cueX + 20, 170);
    ctx.fillText('SUMMARY', 64, height - 225);
  } else if (template === 'planner-weekly') {
    const days = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
    const cols = 2;
    const rows = 4;
    const pad = 54;
    const cellW = (width - pad * 2) / cols;
    const cellH = (height - 160 - pad) / rows;
    ctx.fillStyle = textColor;
    ctx.font = '700 24px sans-serif';
    ctx.fillText('WEEKLY PLANNER', pad, 95);
    ctx.strokeStyle = lineColor;
    for (let i = 0; i < 8; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const x = pad + c * cellW;
      const y = 130 + r * cellH;
      ctx.strokeRect(x, y, cellW - 12, cellH - 12);
      ctx.fillStyle = textColor;
      ctx.font = '700 16px sans-serif';
      ctx.fillText(days[i] || 'WEEKLY NOTES', x + 16, y + 32);
    }
  } else if (template === 'planner-daily') {
    const pad = 60;
    ctx.fillStyle = textColor;
    ctx.font = '700 24px sans-serif';
    ctx.fillText('DAILY PLANNER', pad, 95);
    ctx.font = '600 16px sans-serif';
    ctx.fillText('DATE: ____ / ____ / ________', width - 320, 95);

    const midX = width * 0.52;
    ctx.strokeStyle = lineColor;
    ctx.strokeRect(pad, 130, midX - pad - 20, height - 200);
    ctx.strokeRect(midX, 130, width - pad - midX, (height - 220) * 0.45);
    ctx.strokeRect(midX, 130 + (height - 220) * 0.45 + 20, width - pad - midX, (height - 220) * 0.55);

    ctx.fillText('TIMEBOXING (06:00 - 23:00)', pad + 16, 162);
    for (let h = 6; h <= 22; h++) {
      const y = 200 + (h - 6) * 82;
      if (y < height - 90) {
        ctx.fillStyle = textColor;
        ctx.font = '500 13px sans-serif';
        ctx.fillText(`${String(h).padStart(2, '0')}:00`, pad + 16, y);
        ctx.beginPath();
        ctx.moveTo(pad + 70, y - 4);
        ctx.lineTo(midX - 30, y - 4);
        ctx.stroke();
      }
    }
    ctx.fillStyle = textColor;
    ctx.font = '700 16px sans-serif';
    ctx.fillText('TOP PRIORITIES', midX + 16, 162);
    ctx.fillText('NOTES & REFLECTION', midX + 16, 130 + (height - 220) * 0.45 + 52);
  } else if (template === 'music-staff') {
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
    const staffGap = 14;
    const blockGap = 155;
    for (let startY = 140; startY < height - 120; startY += blockGap) {
      for (let line = 0; line < 5; line++) {
        const y = startY + line * staffGap;
        ctx.beginPath();
        ctx.moveTo(60, y);
        ctx.lineTo(width - 60, y);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}
