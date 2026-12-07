import type {
  ChallengeGridStatus,
  ChallengeSharePayload,
  DailySharePayload,
  ProfileAchievementPin,
  ProfileCardFinish,
  ProfileSharePayload,
  ShareCardFormat,
  ShareCardTheme,
  ShareGamificationMeta,
  WeeklySharePayload,
} from './shareCardData';

interface Palette {
  bgBase: string;
  bgGlowTop: string;
  bgGlowBottom: string;
  cardBg: string;
  cardBorder: string;
  rowBg: string;
  rowCompletedBg: string;
  rowCompletedBorder: string;
  pillBg: string;
  pillBorder: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  track: string;
  accentRose: string;
  accentRoseSoft: string;
  accentEmerald: string;
  accentEmeraldSoft: string;
  accentAmber: string;
  accentAmberSoft: string;
  accentSky: string;
  gridFuture: string;
  gridPending: string;
  gridFail: string;
}

const DARK_PALETTE: Palette = {
  bgBase: '#090608',
  bgGlowTop: 'rgba(244, 63, 94, 0.24)',
  bgGlowBottom: 'rgba(136, 19, 55, 0.28)',
  cardBg: 'rgba(255, 255, 255, 0.045)',
  cardBorder: 'rgba(255, 255, 255, 0.11)',
  rowBg: 'rgba(255, 255, 255, 0.035)',
  rowCompletedBg: 'rgba(16, 185, 129, 0.09)',
  rowCompletedBorder: 'rgba(16, 185, 129, 0.22)',
  pillBg: 'rgba(255, 255, 255, 0.06)',
  pillBorder: 'rgba(255, 255, 255, 0.14)',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(255, 255, 255, 0.72)',
  textMuted: 'rgba(255, 255, 255, 0.45)',
  track: 'rgba(255, 255, 255, 0.09)',
  accentRose: '#F43F5E',
  accentRoseSoft: 'rgba(244, 63, 94, 0.16)',
  accentEmerald: '#10B981',
  accentEmeraldSoft: 'rgba(16, 185, 129, 0.16)',
  accentAmber: '#F59E0B',
  accentAmberSoft: 'rgba(245, 158, 11, 0.16)',
  accentSky: '#38BDF8',
  gridFuture: 'rgba(255, 255, 255, 0.07)',
  gridPending: 'rgba(255, 255, 255, 0.22)',
  gridFail: 'rgba(239, 68, 68, 0.55)',
};

const LIGHT_PALETTE: Palette = {
  bgBase: '#FAF6F7',
  bgGlowTop: 'rgba(244, 63, 94, 0.12)',
  bgGlowBottom: 'rgba(251, 113, 133, 0.14)',
  cardBg: 'rgba(255, 255, 255, 0.92)',
  cardBorder: 'rgba(15, 23, 42, 0.09)',
  rowBg: 'rgba(15, 23, 42, 0.028)',
  rowCompletedBg: 'rgba(5, 150, 105, 0.065)',
  rowCompletedBorder: 'rgba(5, 150, 105, 0.20)',
  pillBg: 'rgba(15, 23, 42, 0.04)',
  pillBorder: 'rgba(15, 23, 42, 0.10)',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  track: 'rgba(15, 23, 42, 0.08)',
  accentRose: '#E11D48',
  accentRoseSoft: 'rgba(225, 29, 72, 0.11)',
  accentEmerald: '#059669',
  accentEmeraldSoft: 'rgba(5, 150, 105, 0.12)',
  accentAmber: '#D97706',
  accentAmberSoft: 'rgba(217, 119, 6, 0.13)',
  accentSky: '#0284C7',
  gridFuture: 'rgba(15, 23, 42, 0.07)',
  gridPending: 'rgba(15, 23, 42, 0.20)',
  gridFail: 'rgba(220, 38, 38, 0.45)',
};

const FONT_STACK =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.trim().replace(/^#/, '');
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function hexToRgba(hex: string, alpha: number, fallback: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return fallback;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function resolvePalette(theme: ShareCardTheme, accentHex?: string): Palette {
  const base = theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
  if (!accentHex || !parseHexRgb(accentHex)) return base;
  return {
    ...base,
    accentRose: accentHex,
    accentRoseSoft: hexToRgba(accentHex, theme === 'dark' ? 0.17 : 0.12, base.accentRoseSoft),
    bgGlowTop: hexToRgba(accentHex, theme === 'dark' ? 0.24 : 0.12, base.bgGlowTop),
    bgGlowBottom: hexToRgba(accentHex, theme === 'dark' ? 0.18 : 0.1, base.bgGlowBottom),
  };
}

export function getCanvasDimensions(format: ShareCardFormat): { width: number; height: number } {
  return format === 'story' ? { width: 1080, height: 1920 } : { width: 1080, height: 1350 };
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 2
) {
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: Palette,
  accentColor: string,
  accentGradient?: [string, string]
) {
  ctx.fillStyle = palette.bgBase;
  ctx.fillRect(0, 0, width, height);

  const topGlow = ctx.createRadialGradient(
    width * 0.82,
    height * 0.12,
    40,
    width * 0.82,
    height * 0.12,
    width * 0.85
  );
  topGlow.addColorStop(0, palette.bgGlowTop);
  topGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  const bottomGlow = ctx.createRadialGradient(
    width * 0.18,
    height * 0.86,
    40,
    width * 0.18,
    height * 0.86,
    width * 0.85
  );
  bottomGlow.addColorStop(0, palette.bgGlowBottom);
  bottomGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle top accent line (gradient when exclusive theme is active)
  if (accentGradient) {
    const lineGrad = ctx.createLinearGradient(0, 0, width, 0);
    lineGrad.addColorStop(0, accentGradient[0]);
    lineGrad.addColorStop(1, accentGradient[1]);
    ctx.fillStyle = lineGrad;
  } else {
    ctx.fillStyle = accentColor;
  }
  ctx.fillRect(0, 0, width, 8);
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  border: string,
  textColor: string,
  fontSize = 24
): number {
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  const metrics = ctx.measureText(text);
  const padX = 28;
  const height = fontSize + 28;
  const width = metrics.width + padX * 2;
  fillRoundedRect(ctx, x, y, width, height, height / 2, bg, border, 2);
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + padX, y + height / 2 + 1);
  return width;
}

function drawCheckIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  completed: boolean,
  palette: Palette
) {
  if (completed) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = palette.accentEmerald;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx - radius * 0.42, cy + radius * 0.02);
    ctx.lineTo(cx - radius * 0.1, cy + radius * 0.34);
    ctx.lineTo(cx + radius * 0.44, cy - radius * 0.3);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(3, radius * 0.22);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = palette.textMuted;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  padX: number,
  handle: string | null,
  palette: Palette
) {
  const footerY = height - 88;
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 36);
  ctx.lineTo(width - padX, footerY - 36);
  ctx.stroke();

  ctx.textBaseline = 'middle';

  if (handle) {
    ctx.font = `700 28px ${FONT_STACK}`;
    ctx.fillStyle = palette.textPrimary;
    ctx.textAlign = 'left';
    ctx.fillText(handle, padX, footerY);

    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillStyle = palette.textMuted;
    ctx.textAlign = 'right';
    ctx.fillText('75 DAYS CHALLENGE · Lunita-Development', width - padX, footerY);
  } else {
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.fillStyle = palette.textMuted;
    ctx.textAlign = 'center';
    ctx.fillText('75 DAYS CHALLENGE · Lunita-Development', width / 2, footerY);
  }
}

function drawCompactBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  border: string,
  textColor: string,
  fontSize = 18,
  padX = 18,
  padY = 10
): { width: number; height: number } {
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  const metrics = ctx.measureText(text);
  const height = fontSize + padY * 2;
  const width = metrics.width + padX * 2;
  fillRoundedRect(ctx, x, y, width, height, height / 2, bg, border, 1.5);
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + padX, y + height / 2 + 1);
  return { width, height };
}

function drawFlameIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 24;
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.bezierCurveTo(3.8, -6.5, 8.5, -3.5, 8.5, 2.5);
  ctx.bezierCurveTo(8.5, 7.6, 4.7, 11, 0, 11);
  ctx.bezierCurveTo(-4.7, 11, -8.5, 7.6, -8.5, 2.5);
  ctx.bezierCurveTo(-8.5, -1.2, -6.4, -4.5, -4.5, -6.5);
  ctx.bezierCurveTo(-4.4, -4.2, -3.2, -3.0, -2.2, -3.2);
  ctx.bezierCurveTo(-2.8, -6.2, -1.5, -9.2, 0, -11);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawSmallCheck(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.42, cy + size * 0.04);
  ctx.lineTo(cx - size * 0.1, cy + size * 0.36);
  ctx.lineTo(cx + size * 0.44, cy - size * 0.32);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, size * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawSmallCross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  const r = size * 0.32;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r);
  ctx.lineTo(cx + r, cy + r);
  ctx.moveTo(cx + r, cy - r);
  ctx.lineTo(cx - r, cy + r);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, size * 0.2);
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawDynamicTelemetryBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  accentColor: string,
  palette: Palette
) {
  fillRoundedRect(ctx, x, y, w, h, 20, palette.cardBg, palette.cardBorder, 1.5);

  ctx.beginPath();
  ctx.arc(x + 28, y + h / 2, 7, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillStyle = palette.textSecondary;
  const maxLabelW = w * 0.44;
  ctx.fillText(truncateText(ctx, label, maxLabelW), x + 50, y + h / 2 + 1);

  ctx.textAlign = 'right';
  ctx.font = `800 23px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  const maxValW = w * 0.48;
  ctx.fillText(truncateText(ctx, value, maxValW), x + w - 26, y + h / 2 + 1);
}

function drawCardFinishFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cardFinish: ProfileCardFinish | undefined
) {
  if (!cardFinish || cardFinish === 'matte') return;
  ctx.save();
  const rimGrad = ctx.createLinearGradient(0, 0, width, height);
  if (cardFinish === 'prismatic') {
    rimGrad.addColorStop(0, '#38BDF8');
    rimGrad.addColorStop(0.5, '#C084FC');
    rimGrad.addColorStop(1, '#F472B6');
  } else if (cardFinish === 'brushed-gold') {
    rimGrad.addColorStop(0, 'rgba(251, 191, 36, 0.88)');
    rimGrad.addColorStop(0.5, 'rgba(217, 119, 6, 0.68)');
    rimGrad.addColorStop(1, 'rgba(253, 224, 71, 0.88)');
  } else {
    rimGrad.addColorStop(0, 'rgba(251, 113, 133, 0.72)');
    rimGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.58)');
    rimGrad.addColorStop(1, 'rgba(244, 63, 94, 0.72)');
  }
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Subtle top-right diagonal sheen for metallic/prismatic finishes
  const sheen = ctx.createLinearGradient(width * 0.45, 0, width, height * 0.35);
  sheen.addColorStop(0, 'transparent');
  sheen.addColorStop(
    0.5,
    cardFinish === 'prismatic'
      ? 'rgba(192, 132, 252, 0.08)'
      : cardFinish === 'brushed-gold'
        ? 'rgba(251, 191, 36, 0.08)'
        : 'rgba(244, 63, 94, 0.07)'
  );
  sheen.addColorStop(1, 'transparent');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawPinChips(
  ctx: CanvasRenderingContext2D,
  startX: number,
  y: number,
  maxW: number,
  pins: ProfileAchievementPin[],
  palette: Palette
) {
  if (!pins || pins.length === 0) return;
  let cx = startX;
  const chipH = 34;
  ctx.save();
  for (const pin of pins.slice(0, 3)) {
    const toneColor =
      pin.tone === 'emerald'
        ? palette.accentEmerald
        : pin.tone === 'amber'
          ? palette.accentAmber
          : palette.accentRose;
    const toneBg =
      pin.tone === 'emerald'
        ? palette.accentEmeraldSoft
        : pin.tone === 'amber'
          ? palette.accentAmberSoft
          : palette.accentRoseSoft;
    ctx.font = `700 17px ${FONT_STACK}`;
    const textW = ctx.measureText(pin.label).width;
    const chipW = Math.min(maxW - (cx - startX), textW + 28);
    if (chipW < 64) break;
    fillRoundedRect(ctx, cx, y, chipW, chipH, chipH / 2, toneBg, toneColor, 1.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.textPrimary;
    ctx.fillText(truncateText(ctx, pin.label, chipW - 18), cx + chipW / 2, y + chipH / 2 + 1);
    cx += chipW + 10;
    if (cx - startX >= maxW - 40) break;
  }
  ctx.restore();
}

function drawGamifiedShowcaseStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  gamification: ShareGamificationMeta | null | undefined,
  palette: Palette
): number {
  if (!gamification) return 0;
  const h = 54;
  fillRoundedRect(ctx, x, y, w, h, 18, palette.cardBg, palette.cardBorder, 1.2);

  let cx = x + 14;
  const lvlText = `★ NV.${gamification.level}`;
  ctx.font = `800 18px ${FONT_STACK}`;
  const lvlW = ctx.measureText(lvlText).width + 24;
  fillRoundedRect(ctx, cx, y + 10, lvlW, 34, 17, palette.accentRoseSoft, palette.accentRose, 1.2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.accentRose;
  ctx.fillText(lvlText, cx + lvlW / 2, y + 28);
  cx += lvlW + 12;

  const titleLabel = gamification.levelTitle || gamification.rankTitle;
  if (titleLabel) {
    ctx.textAlign = 'left';
    ctx.font = `700 18px ${FONT_STACK}`;
    ctx.fillStyle = palette.textPrimary;
    const maxTitleW = Math.max(120, w * 0.36);
    const rendered = truncateText(ctx, titleLabel, maxTitleW);
    ctx.fillText(rendered, cx, y + 28);
  }

  // Right side: XP + progress bar (only if totalXp > 0 or xpProgressPercent > 0)
  if (gamification.totalXp > 0 || gamification.xpProgressPercent > 0) {
    const xpText = `${gamification.totalXp.toLocaleString('es-ES')} XP`;
    ctx.textAlign = 'right';
    ctx.font = `800 18px ${FONT_STACK}`;
    ctx.fillStyle = palette.accentAmber;
    ctx.fillText(xpText, x + w - 18, y + 22);

    const barW = 128;
    const barX = x + w - 18 - barW;
    const barY = y + 36;
    fillRoundedRect(ctx, barX, barY, barW, 6, 3, palette.track);
    if (gamification.xpProgressPercent > 0) {
      fillRoundedRect(
        ctx,
        barX,
        barY,
        Math.max(8, (barW * gamification.xpProgressPercent) / 100),
        6,
        3,
        palette.accentAmber
      );
    }
  } else if (gamification.featuredPins.length > 0) {
    const pin = gamification.featuredPins[0];
    ctx.textAlign = 'right';
    ctx.font = `700 17px ${FONT_STACK}`;
    ctx.fillStyle = palette.accentEmerald;
    ctx.fillText(truncateText(ctx, pin.label, w * 0.32), x + w - 18, y + 28);
  }

  return h + 14;
}

export function renderDailyShareCard(
  canvas: HTMLCanvasElement,
  payload: DailySharePayload,
  options: {
    format: ShareCardFormat;
    theme: ShareCardTheme;
    showGoalTitles: boolean;
    accentHex?: string;
    accentGradient?: [string, string];
  }
): HTMLCanvasElement {
  const { width, height } = getCanvasDimensions(options.format);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = resolvePalette(options.theme, options.accentHex);
  const accent = payload.isComplete ? palette.accentEmerald : palette.accentRose;
  const accentSoft = payload.isComplete ? palette.accentEmeraldSoft : palette.accentRoseSoft;
  const isStory = options.format === 'story';
  const padX = 68;
  const contentW = width - padX * 2;

  drawBackground(ctx, width, height, palette, accent, options.accentGradient);
  drawCardFinishFrame(ctx, width, height, payload.gamification?.cardFinish);

  // 1. Header
  let cursorY = isStory ? 84 : 58;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillStyle = palette.textSecondary;
  ctx.fillText('75 DAYS CHALLENGE', padX, cursorY + 18);

  const dayPillText = `DÍA ${payload.dayNumber}/${payload.totalDays} · ${payload.difficultyLabel.toUpperCase()}`;
  ctx.font = `800 20px ${FONT_STACK}`;
  const pillW = ctx.measureText(dayPillText).width + 40;
  drawCompactBadge(
    ctx,
    width - padX - pillW,
    cursorY,
    dayPillText,
    palette.accentRoseSoft,
    palette.accentRose,
    palette.textPrimary,
    20,
    20,
    9
  );

  // 2. Monumental Hero Metric
  cursorY += isStory ? 74 : 54;
  const heroFontSize = isStory ? 196 : 152;
  ctx.font = `900 ${heroFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${payload.progressPercent}%`, padX - 6, cursorY);

  // Right-side streak & date stack aligned to hero
  ctx.textAlign = 'right';
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(payload.formattedDate.toUpperCase(), width - padX, cursorY + 16);

  const streakText = `RACHA ${payload.streak}D`;
  ctx.font = `800 21px ${FONT_STACK}`;
  const streakW = ctx.measureText(streakText).width + 62;
  const streakPillX = width - padX - streakW;
  const streakPillY = cursorY + (isStory ? 56 : 46);
  fillRoundedRect(
    ctx,
    streakPillX,
    streakPillY,
    streakW,
    46,
    23,
    palette.accentAmberSoft,
    palette.accentAmber,
    1.5
  );
  drawFlameIcon(ctx, streakPillX + 26, streakPillY + 23, 22, palette.accentAmber);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 21px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText(streakText, streakPillX + 44, streakPillY + 24);

  cursorY += heroFontSize + (isStory ? 10 : 4);
  const statusLine =
    payload.totalCount > 0
      ? `${payload.completedCount}/${payload.totalCount} TAREAS · ${payload.statusLabel}`
      : payload.statusLabel;
  drawCompactBadge(
    ctx,
    padX,
    cursorY,
    statusLine,
    accentSoft,
    accent,
    accent,
    isStory ? 22 : 20,
    22,
    10
  );

  cursorY += isStory ? 72 : 58;
  cursorY += drawGamifiedShowcaseStrip(ctx, padX, cursorY, contentW, payload.gamification, palette);

  // 3. Conditional Telemetry Bands (only rendered when real data exists)
  const bands: Array<{ label: string; value: string; color: string }> = [];
  if (payload.workoutSummary) {
    const w = payload.workoutSummary;
    const label = w.primarySportLabel ? `Entreno · ${w.primarySportLabel}` : 'Entrenamiento';
    const parts: string[] = [];
    if (w.totalMinutes > 0) parts.push(`${w.totalMinutes} min`);
    if (w.caloriesBurned > 0) parts.push(`${w.caloriesBurned} kcal`);
    if (w.distanceKm && w.distanceKm > 0) parts.push(`${w.distanceKm} km`);
    bands.push({
      label,
      value: parts.join(' · ') || `${w.sessionsCount} ses.`,
      color: palette.accentRose,
    });
  }

  if (payload.stepsSummary) {
    bands.push({
      label: 'Pasos del día',
      value: `${payload.stepsSummary.steps.toLocaleString('es-ES')} / ${payload.stepsSummary.stepGoal.toLocaleString('es-ES')}`,
      color: payload.stepsSummary.completed ? palette.accentEmerald : palette.accentSky,
    });
  }

  if (payload.nutritionSummary || payload.fastingSummary) {
    const parts: string[] = [];
    if (payload.fastingSummary) {
      parts.push(`Ayuno ${payload.fastingSummary.durationHours}h`);
    }
    if (payload.nutritionSummary) {
      if (payload.nutritionSummary.proteinG > 0) {
        parts.push(`${payload.nutritionSummary.proteinG}g prot`);
      }
      if (payload.nutritionSummary.caloriesConsumed > 0) {
        parts.push(`${payload.nutritionSummary.caloriesConsumed} kcal`);
      }
    }
    bands.push({
      label: payload.fastingSummary && payload.nutritionSummary ? 'Ayuno & Nutrición' : payload.fastingSummary ? 'Ayuno' : 'Nutrición',
      value: parts.join(' · '),
      color: palette.accentAmber,
    });
  }

  if (payload.weightKg !== null) {
    bands.push({
      label: 'Peso registrado',
      value: `${payload.weightKg} kg`,
      color: palette.accentSky,
    });
  }

  const bandH = isStory ? 68 : 56;
  const bandGap = isStory ? 14 : 10;
  bands.forEach((band) => {
    drawDynamicTelemetryBand(ctx, padX, cursorY, contentW, bandH, band.label, band.value, band.color, palette);
    cursorY += bandH + bandGap;
  });

  if (bands.length > 0) {
    cursorY += isStory ? 12 : 6;
  }

  // 4. Tasks Card + 7-Day Rhythm Strip (occupies remaining budget cleanly; no empty filler box when bands exist)
  const footerTop = height - 132;
  const rhythmStripH = isStory ? 128 : 104;
  const rhythmGap = isStory ? 20 : 14;
  const rhythmY = footerTop - rhythmStripH - 12;
  const innerPadX = padX + 28;
  const innerW = contentW - 56;
  const shouldRenderTasksCard = payload.totalCount > 0 || bands.length === 0;

  if (shouldRenderTasksCard) {
    const tasksAvailH = Math.max(170, rhythmY - rhythmGap - cursorY);

    fillRoundedRect(ctx, padX, cursorY, contentW, tasksAvailH, 26, palette.cardBg, palette.cardBorder, 1.5);

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(
      options.showGoalTitles ? 'TAREAS DEL DÍA' : 'RESUMEN PRIVADO DEL DÍA',
      innerPadX,
      cursorY + 24
    );

    if (payload.totalCount === 0) {
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = `600 24px ${FONT_STACK}`;
      ctx.fillStyle = palette.textSecondary;
      ctx.fillText('Sin tareas configuradas para este día', width / 2, cursorY + tasksAvailH / 2 + 12);
    } else if (!options.showGoalTitles) {
    const centerY = cursorY + tasksAvailH / 2 + 14;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `800 32px ${FONT_STACK}`;
    ctx.fillStyle = palette.textPrimary;
    ctx.fillText(
      `${payload.completedCount} de ${payload.totalCount} completadas`,
      width / 2,
      centerY - 16
    );
    const barW = Math.min(480, innerW);
    const barX = width / 2 - barW / 2;
    fillRoundedRect(ctx, barX, centerY + 18, barW, 14, 7, palette.track);
    if (payload.progressPercent > 0) {
      fillRoundedRect(
        ctx,
        barX,
        centerY + 18,
        Math.max(14, (barW * payload.progressPercent) / 100),
        14,
        7,
        accent
      );
    }
  } else {
    const listTop = cursorY + 66;
    const listBottom = cursorY + tasksAvailH - 22;
    const rowGap = isStory ? 12 : 9;
    const targetRowH = isStory ? 74 : 58;
    const maxFit = Math.max(1, Math.floor((listBottom - listTop + rowGap) / (targetRowH + rowGap)));
    const hasMore = payload.items.length > maxFit;
    const visibleCount = hasMore ? Math.max(1, maxFit - 1) : payload.items.length;
    const visibleItems = payload.items.slice(0, visibleCount);
    const rowH = Math.min(
      targetRowH,
      Math.floor((listBottom - listTop - rowGap * Math.max(0, visibleCount - 1 + (hasMore ? 1 : 0))) /
        Math.max(1, visibleCount + (hasMore ? 1 : 0)))
    );

    visibleItems.forEach((item, idx) => {
      const ry = listTop + idx * (rowH + rowGap);
      fillRoundedRect(
        ctx,
        innerPadX,
        ry,
        innerW,
        rowH,
        16,
        item.completed ? palette.rowCompletedBg : palette.rowBg,
        item.completed ? palette.rowCompletedBorder : palette.cardBorder,
        1.2
      );
      drawCheckIcon(ctx, innerPadX + 30, ry + rowH / 2, 16, item.completed, palette);

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = `700 ${isStory ? 23 : 20}px ${FONT_STACK}`;
      ctx.fillStyle = item.completed ? palette.textPrimary : palette.textSecondary;

      let rightReserve = 24;
      if (item.progressText) {
        ctx.font = `700 19px ${FONT_STACK}`;
        rightReserve = ctx.measureText(item.progressText).width + 44;
      }

      ctx.font = `700 ${isStory ? 23 : 20}px ${FONT_STACK}`;
      const maxTitleW = innerW - 64 - rightReserve;
      ctx.fillText(truncateText(ctx, item.title, maxTitleW), innerPadX + 60, ry + rowH / 2 + 1);

      if (item.progressText) {
        ctx.textAlign = 'right';
        ctx.font = `700 19px ${FONT_STACK}`;
        ctx.fillStyle = item.completed ? palette.accentEmerald : palette.accentRose;
        ctx.fillText(item.progressText, innerPadX + innerW - 22, ry + rowH / 2 + 1);
      }
    });

    if (hasMore) {
      const extra = payload.items.length - visibleCount;
      const moreY = listTop + visibleCount * (rowH + rowGap) + rowH / 2;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = `700 20px ${FONT_STACK}`;
      ctx.fillStyle = palette.textMuted;
      ctx.fillText(`+ ${extra} tarea${extra === 1 ? '' : 's'} más`, width / 2, moreY);
    }
  }
  } // end shouldRenderTasksCard

  // 5. Compact 7-day Rhythm Strip
  fillRoundedRect(ctx, padX, rhythmY, contentW, rhythmStripH, 24, palette.cardBg, palette.cardBorder, 1.5);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 18px ${FONT_STACK}`;
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(payload.recentDaysLabel, innerPadX, rhythmY + 18);

  const cellGap = 12;
  const cellW = (innerW - cellGap * 6) / 7;
  const cellY = rhythmY + 48;
  const cellH = rhythmStripH - 64;
  payload.recentDays.slice(0, 7).forEach((day, idx) => {
    const cx = innerPadX + idx * (cellW + cellGap);
    const isOk = day.status === 'success';
    const isCur = day.isTargetDay;
    const bg = isOk
      ? palette.accentEmeraldSoft
      : isCur
        ? palette.accentRoseSoft
        : palette.rowBg;
    const border = isOk
      ? palette.accentEmerald
      : isCur
        ? palette.accentRose
        : palette.cardBorder;
    fillRoundedRect(ctx, cx, cellY, cellW, cellH, 14, bg, border, isCur ? 2 : 1);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `800 17px ${FONT_STACK}`;
    ctx.fillStyle = isOk ? palette.accentEmerald : isCur ? palette.accentRose : palette.textMuted;
    ctx.fillText(day.weekdayLabel.toUpperCase(), cx + cellW / 2, cellY + cellH / 2);
  });

  drawFooter(ctx, width, height, padX, payload.handle, palette);
  return canvas;
}

function getGridCellColor(status: ChallengeGridStatus, palette: Palette): string {
  switch (status) {
    case 'success':
      return palette.accentEmerald;
    case 'current':
      return palette.accentRose;
    case 'fail':
      return palette.gridFail;
    case 'rest':
      return palette.accentSky;
    case 'pending':
      return palette.gridPending;
    case 'future':
    default:
      return palette.gridFuture;
  }
}

export function renderWeeklyShareCard(
  canvas: HTMLCanvasElement,
  payload: WeeklySharePayload,
  options: {
    format: ShareCardFormat;
    theme: ShareCardTheme;
    accentHex?: string;
    accentGradient?: [string, string];
  }
): HTMLCanvasElement {
  const { width, height } = getCanvasDimensions(options.format);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = resolvePalette(options.theme, options.accentHex);
  const accent = payload.consistencyPercent >= 85 ? palette.accentEmerald : palette.accentRose;
  const accentSoft =
    payload.consistencyPercent >= 85 ? palette.accentEmeraldSoft : palette.accentRoseSoft;
  const isStory = options.format === 'story';
  const padX = 68;
  const contentW = width - padX * 2;

  drawBackground(ctx, width, height, palette, accent, options.accentGradient);
  drawCardFinishFrame(ctx, width, height, payload.gamification?.cardFinish);

  // 1. Header
  let cursorY = isStory ? 84 : 58;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillStyle = palette.textSecondary;
  ctx.fillText('75 DAYS CHALLENGE', padX, cursorY + 18);

  const weekPillText = `SEMANA ${payload.weekNumber} · ${payload.difficultyLabel.toUpperCase()}`;
  ctx.font = `800 20px ${FONT_STACK}`;
  const pillW = ctx.measureText(weekPillText).width + 40;
  drawCompactBadge(
    ctx,
    width - padX - pillW,
    cursorY,
    weekPillText,
    palette.accentRoseSoft,
    palette.accentRose,
    palette.textPrimary,
    20,
    20,
    9
  );

  // 2. Monumental Hero Metric (X/7)
  cursorY += isStory ? 74 : 54;
  const heroFontSize = isStory ? 196 : 152;
  ctx.font = `900 ${heroFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${payload.completedDaysCount}/${payload.elapsedDaysCount}`, padX - 6, cursorY);

  // Right-side date range + streak
  ctx.textAlign = 'right';
  ctx.font = `700 22px ${FONT_STACK}`;
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(payload.dateRangeLabel.toUpperCase(), width - padX, cursorY + 16);

  const streakText = `RACHA ${payload.streak}D`;
  ctx.font = `800 21px ${FONT_STACK}`;
  const streakW = ctx.measureText(streakText).width + 62;
  const streakPillX = width - padX - streakW;
  const streakPillY = cursorY + (isStory ? 56 : 46);
  fillRoundedRect(
    ctx,
    streakPillX,
    streakPillY,
    streakW,
    46,
    23,
    palette.accentAmberSoft,
    palette.accentAmber,
    1.5
  );
  drawFlameIcon(ctx, streakPillX + 26, streakPillY + 23, 22, palette.accentAmber);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 21px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText(streakText, streakPillX + 44, streakPillY + 24);

  cursorY += heroFontSize + (isStory ? 10 : 4);
  drawCompactBadge(
    ctx,
    padX,
    cursorY,
    `${payload.consistencyPercent}% CONSISTENCIA · ${payload.statusLabel}`,
    accentSoft,
    accent,
    accent,
    isStory ? 22 : 20,
    22,
    10
  );

  cursorY += isStory ? 78 : 62;
  cursorY += drawGamifiedShowcaseStrip(ctx, padX, cursorY, contentW, payload.gamification, palette);

  // 3. 7-Day Visual Chart / Status Columns
  const chartCardH = isStory ? 440 : 330;
  fillRoundedRect(ctx, padX, cursorY, contentW, chartCardH, 28, palette.cardBg, palette.cardBorder, 1.5);
  const innerPadX = padX + 32;
  const innerW = contentW - 64;

  const hasWorkoutBars = Boolean(payload.workoutSummary && payload.workoutSummary.totalMinutes > 0);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 20px ${FONT_STACK}`;
  ctx.fillStyle = palette.textMuted;
  ctx.fillText(
    hasWorkoutBars ? 'MINUTOS DE ENTRENO POR DÍA' : 'RITMO DE LA SEMANA (7 DÍAS)',
    innerPadX,
    cursorY + 26
  );

  const barGap = 18;
  const colW = (innerW - barGap * 6) / 7;
  const chartTop = cursorY + 84;
  const chartBottom = cursorY + chartCardH - 72;
  const maxBarH = chartBottom - chartTop;
  const maxMinutes = Math.max(
    45,
    ...payload.days.map((d) => d.workoutMinutes)
  );

  payload.days.slice(0, 7).forEach((day, idx) => {
    const bx = innerPadX + idx * (colW + barGap);
    const isOk = day.status === 'success';
    const isCur = day.isTargetDay;
    const isFuture = day.status === 'future';

    if (hasWorkoutBars) {
      // Track
      fillRoundedRect(ctx, bx, chartTop, colW, maxBarH, 16, palette.rowBg, palette.cardBorder, 1);
      if (day.workoutMinutes > 0) {
        const barH = Math.max(28, Math.round((day.workoutMinutes / maxMinutes) * maxBarH));
        const by = chartBottom - barH;
        const barColor = isOk ? palette.accentEmerald : isCur ? palette.accentRose : palette.accentRose;
        fillRoundedRect(ctx, bx, by, colW, barH, 16, barColor);

        ctx.textBaseline = 'bottom';
        ctx.textAlign = 'center';
        ctx.font = `800 19px ${FONT_STACK}`;
        ctx.fillStyle = palette.textPrimary;
        ctx.fillText(`${day.workoutMinutes}m`, bx + colW / 2, Math.max(chartTop + 26, by - 8));
      }
    } else {
      const bg = isOk
        ? palette.accentEmeraldSoft
        : isCur
          ? palette.accentRoseSoft
          : isFuture
            ? palette.rowBg
            : palette.pillBg;
      const border = isOk
        ? palette.accentEmerald
        : isCur
          ? palette.accentRose
          : palette.cardBorder;
      fillRoundedRect(ctx, bx, chartTop, colW, maxBarH, 18, bg, border, isCur ? 2 : 1.2);
      if (isOk) {
        drawSmallCheck(ctx, bx + colW / 2, chartTop + maxBarH / 2, 34, palette.accentEmerald);
      } else if (day.status === 'fail') {
        drawSmallCross(ctx, bx + colW / 2, chartTop + maxBarH / 2, 28, palette.gridFail);
      } else {
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = `800 22px ${FONT_STACK}`;
        ctx.fillStyle = isCur ? palette.accentRose : palette.textMuted;
        ctx.fillText(`D${day.dayNumber}`, bx + colW / 2, chartTop + maxBarH / 2);
      }
    }

    // Weekday label below
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.font = `800 21px ${FONT_STACK}`;
    ctx.fillStyle = isCur ? palette.accentRose : isOk ? palette.textPrimary : palette.textMuted;
    ctx.fillText(day.weekdayLabel.toUpperCase(), bx + colW / 2, chartBottom + 18);
  });

  cursorY += chartCardH + (isStory ? 24 : 16);

  // 4. Conditional Weekly Bands
  const bands: Array<{ label: string; value: string; color: string }> = [];
  if (payload.workoutSummary) {
    const w = payload.workoutSummary;
    const parts = [`${w.totalMinutes} min`, `${w.sessionsCount} ses.`];
    if (w.caloriesBurned > 0) parts.push(`${w.caloriesBurned} kcal`);
    bands.push({
      label: 'Entrenamiento semanal',
      value: parts.join(' · '),
      color: palette.accentRose,
    });
  }

  if (payload.weeklyGoals) {
    const wg = payload.weeklyGoals;
    bands.push({
      label: 'Metas semanales',
      value: `${wg.completed}/${wg.total} cumplidas`,
      color: palette.accentEmerald,
    });
  }

  if (payload.nutritionSummary || payload.fastingSummary) {
    const parts: string[] = [];
    if (payload.fastingSummary) {
      parts.push(`Prom. ${payload.fastingSummary.avgHours}h ayuno`);
    }
    if (payload.nutritionSummary) {
      if (payload.nutritionSummary.avgProteinG > 0) {
        parts.push(`${payload.nutritionSummary.avgProteinG}g prot/día`);
      }
      if (payload.nutritionSummary.avgCalories > 0) {
        parts.push(`${payload.nutritionSummary.avgCalories} kcal/día`);
      }
    }
    bands.push({
      label: 'Nutrición & Ayuno',
      value: parts.join(' · '),
      color: palette.accentAmber,
    });
  }

  if (payload.stepsSummary) {
    bands.push({
      label: 'Pasos semanales',
      value: `${payload.stepsSummary.avgSteps.toLocaleString('es-ES')} prom/día · ${payload.stepsSummary.totalSteps.toLocaleString('es-ES')} tot`,
      color: palette.accentSky,
    });
  }

  const bandH = isStory ? 76 : 60;
  const bandGap = isStory ? 16 : 10;
  bands.forEach((band) => {
    if (cursorY + bandH < height - 138) {
      drawDynamicTelemetryBand(ctx, padX, cursorY, contentW, bandH, band.label, band.value, band.color, palette);
      cursorY += bandH + bandGap;
    }
  });

  drawFooter(ctx, width, height, padX, payload.handle, palette);
  return canvas;
}

export function renderChallengeShareCard(
  canvas: HTMLCanvasElement,
  payload: ChallengeSharePayload,
  options: {
    format: ShareCardFormat;
    theme: ShareCardTheme;
    accentHex?: string;
    accentGradient?: [string, string];
  }
): HTMLCanvasElement {
  const { width, height } = getCanvasDimensions(options.format);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = resolvePalette(options.theme, options.accentHex);
  const accent = payload.progressPercent === 100 ? palette.accentEmerald : palette.accentRose;
  const accentSoft =
    payload.progressPercent === 100 ? palette.accentEmeraldSoft : palette.accentRoseSoft;
  const isStory = options.format === 'story';
  const padX = 68;
  const contentW = width - padX * 2;

  drawBackground(ctx, width, height, palette, accent, options.accentGradient);
  drawCardFinishFrame(ctx, width, height, payload.gamification?.cardFinish);

  // 1. Header
  let cursorY = isStory ? 84 : 58;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillStyle = palette.textSecondary;
  ctx.fillText('75 DAYS CHALLENGE', padX, cursorY + 18);

  const planText = `PLAN ${payload.difficultyLabel.toUpperCase()}`;
  ctx.font = `800 20px ${FONT_STACK}`;
  const planW = ctx.measureText(planText).width + 40;
  drawCompactBadge(
    ctx,
    width - padX - planW,
    cursorY,
    planText,
    palette.accentRoseSoft,
    palette.accentRose,
    palette.textPrimary,
    20,
    20,
    9
  );

  // 2. Monumental Hero Metric (X/75)
  cursorY += isStory ? 72 : 52;
  const heroFontSize = isStory ? 188 : 146;
  ctx.font = `900 ${heroFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`${payload.currentDay}/${payload.totalDays}`, padX - 6, cursorY);

  // Right-side Streak badge
  const streakText = `RACHA ${payload.streak}D`;
  ctx.font = `800 21px ${FONT_STACK}`;
  const streakW = ctx.measureText(streakText).width + 62;
  const streakPillX = width - padX - streakW;
  const streakPillY = cursorY + 20;
  fillRoundedRect(
    ctx,
    streakPillX,
    streakPillY,
    streakW,
    46,
    23,
    palette.accentAmberSoft,
    palette.accentAmber,
    1.5
  );
  drawFlameIcon(ctx, streakPillX + 26, streakPillY + 23, 22, palette.accentAmber);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `800 21px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText(streakText, streakPillX + 44, streakPillY + 24);

  cursorY += heroFontSize + (isStory ? 8 : 2);
  drawCompactBadge(
    ctx,
    padX,
    cursorY,
    `${payload.progressPercent}% COMPLETADO · ${payload.completedDaysCount} DÍAS CERRADOS`,
    accentSoft,
    accent,
    accent,
    isStory ? 22 : 20,
    22,
    10
  );

  cursorY += isStory ? 76 : 60;
  cursorY += drawGamifiedShowcaseStrip(ctx, padX, cursorY, contentW, payload.gamification, palette);

  // 3. Full-width 75-Day Matrix (15 x 5)
  const matrixH = isStory ? 540 : 410;
  fillRoundedRect(ctx, padX, cursorY, contentW, matrixH, 28, palette.cardBg, palette.cardBorder, 1.5);
  const innerPadX = padX + 30;
  const innerW = contentW - 60;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 20px ${FONT_STACK}`;
  ctx.fillStyle = palette.textMuted;
  ctx.fillText('MATRIZ DE LOS 75 DÍAS', innerPadX, cursorY + 26);

  const cols = 15;
  const rows = 5;
  const gridTop = cursorY + 76;
  const gridBottom = cursorY + matrixH - 68;
  const availH = Math.max(120, gridBottom - gridTop);
  const cellGap = 11;
  const cellSize = Math.min(
    (innerW - cellGap * (cols - 1)) / cols,
    (availH - cellGap * (rows - 1)) / rows,
    isStory ? 54 : 42
  );
  const totalGridW = cols * cellSize + (cols - 1) * cellGap;
  const totalGridH = rows * cellSize + (rows - 1) * cellGap;
  const gridX = innerPadX + (innerW - totalGridW) / 2;
  const gridY = gridTop + (availH - totalGridH) / 2;

  payload.dayGrid.slice(0, 75).forEach((status, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const cx = gridX + c * (cellSize + cellGap);
    const cy = gridY + r * (cellSize + cellGap);
    fillRoundedRect(ctx, cx, cy, cellSize, cellSize, 9, getGridCellColor(status, palette));
  });

  // Compact Legend
  const legendY = cursorY + matrixH - 36;
  const legend = [
    { label: 'Completado', color: palette.accentEmerald },
    { label: 'Actual', color: palette.accentRose },
    { label: 'Pendiente', color: palette.gridPending },
    { label: 'Restante', color: palette.gridFuture },
  ];
  let lx = innerPadX;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `600 18px ${FONT_STACK}`;
  legend.forEach((item) => {
    fillRoundedRect(ctx, lx, legendY - 7, 14, 14, 4, item.color);
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(item.label, lx + 22, legendY);
    lx += ctx.measureText(item.label).width + 48;
  });

  cursorY += matrixH + (isStory ? 22 : 16);

  // 4. Primary KPI Row (3 tiles)
  const kpiH = isStory ? 132 : 108;
  const kpiGap = 16;
  const kpiW = (contentW - kpiGap * 2) / 3;
  const kpis = [
    { label: 'CONSISTENCIA', value: `${payload.consistencyPercent}%`, color: palette.accentEmerald },
    { label: 'RACHA ACTUAL', value: `${payload.streak} d`, color: palette.accentAmber },
    { label: 'PUNTOS', value: payload.points.toLocaleString('es-ES'), color: palette.accentRose },
  ];

  kpis.forEach((kpi, idx) => {
    const kx = padX + idx * (kpiW + kpiGap);
    fillRoundedRect(ctx, kx, cursorY, kpiW, kpiH, 22, palette.cardBg, palette.cardBorder, 1.5);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `800 17px ${FONT_STACK}`;
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(kpi.label, kx + 22, cursorY + (isStory ? 24 : 18));

    ctx.font = `900 ${isStory ? 44 : 36}px ${FONT_STACK}`;
    ctx.fillStyle = kpi.color;
    ctx.fillText(kpi.value, kx + 22, cursorY + (isStory ? 56 : 44));
  });

  cursorY += kpiH + (isStory ? 18 : 12);

  // 5. Conditional Milestone Bands (only rendered when real data exists)
  const extraBands: Array<{ label: string; value: string; color: string }> = [];
  if (payload.totalWorkoutMinutes > 0 || payload.totalWorkoutsCount > 0) {
    extraBands.push({
      label: 'Entrenamientos acumulados',
      value: `${payload.totalWorkoutMinutes} min · ${payload.totalWorkoutsCount} ses.`,
      color: palette.accentRose,
    });
  }
  if (payload.totalSteps > 0) {
    extraBands.push({
      label: 'Pasos acumulados',
      value: `${payload.totalSteps.toLocaleString('es-ES')} pasos`,
      color: palette.accentSky,
    });
  }
  if (payload.weightDeltaKg !== null || payload.unlockedAchievementsCount !== null) {
    const parts: string[] = [];
    if (payload.weightDeltaKg !== null) {
      const sign = payload.weightDeltaKg > 0 ? '+' : '';
      parts.push(`Peso ${sign}${payload.weightDeltaKg} kg`);
    }
    if (payload.unlockedAchievementsCount !== null) {
      parts.push(`${payload.unlockedAchievementsCount} logros`);
    }
    extraBands.push({
      label: 'Hitos del reto',
      value: parts.join(' · '),
      color: palette.accentSky,
    });
  } else if (payload.weeklySummary || payload.monthlySummary) {
    const parts: string[] = [];
    if (payload.weeklySummary) {
      parts.push(`Semanal ${payload.weeklySummary.completed}/${payload.weeklySummary.total}`);
    }
    if (payload.monthlySummary) {
      parts.push(`Mensual ${payload.monthlySummary.completed}/${payload.monthlySummary.total}`);
    }
    extraBands.push({
      label: 'Metas de período',
      value: parts.join(' · '),
      color: palette.accentSky,
    });
  }

  const bandH = isStory ? 72 : 58;
  const bandGap = isStory ? 14 : 10;
  extraBands.forEach((band) => {
    if (cursorY + bandH < height - 136) {
      drawDynamicTelemetryBand(ctx, padX, cursorY, contentW, bandH, band.label, band.value, band.color, palette);
      cursorY += bandH + bandGap;
    }
  });

  drawFooter(ctx, width, height, padX, payload.handle, palette);
  return canvas;
}

function loadCanvasImage(url: string | null | undefined, timeoutMs = 4000): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(url)) {
      img.crossOrigin = 'anonymous';
    }
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0 ? img : null);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) return;
  const scale = Math.max(dw / sw, dh / sh);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const offsetX = dx + (dw - drawW) / 2;
  const offsetY = dy + (dh - drawH) / 2;
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(truncateText(ctx, word, maxWidth));
        current = '';
      }
      if (lines.length === maxLines) {
        if (current) {
          lines[maxLines - 1] = truncateText(ctx, `${lines[maxLines - 1]} ${current}`, maxWidth);
        }
        return lines;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(truncateText(ctx, current, maxWidth));
  }
  return lines;
}

function drawDotGridPattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isDark: boolean
) {
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.045)' : 'rgba(15, 23, 42, 0.045)';
  const spacing = 30;
  for (let y = 24; y < height; y += spacing) {
    for (let x = 24; x < width; x += spacing) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function fillElevatedCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke: string,
  isDark: boolean,
  lineWidth = 1.5
) {
  ctx.save();
  if (!isDark) {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.075)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 10;
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 8;
  }
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

function drawStatIcon(
  ctx: CanvasRenderingContext2D,
  type: 'flame' | 'trophy' | 'bolt' | 'medal',
  cx: number,
  cy: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'flame') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 13);
    ctx.bezierCurveTo(cx + 8, cy - 5, cx + 11, cy + 2, cx + 8, cy + 9);
    ctx.bezierCurveTo(cx + 5, cy + 14, cx - 5, cy + 14, cx - 8, cy + 9);
    ctx.bezierCurveTo(cx - 11, cy + 3, cx - 7, cy - 4, cx - 3, cy - 7);
    ctx.bezierCurveTo(cx - 3, cy - 3, cx - 1, cy - 1, cx, cy - 13);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, cy + 2);
    ctx.bezierCurveTo(cx + 3, cy + 5, cx + 3, cy + 10, cx, cy + 10);
    ctx.bezierCurveTo(cx - 3, cy + 10, cx - 3, cy + 5, cx, cy + 2);
    ctx.fill();
  } else if (type === 'trophy') {
    // Cup
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 11);
    ctx.lineTo(cx + 8, cy - 11);
    ctx.lineTo(cx + 6, cy + 1);
    ctx.quadraticCurveTo(cx, cy + 6, cx - 6, cy + 1);
    ctx.closePath();
    ctx.stroke();
    // Handles
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 8);
    ctx.quadraticCurveTo(cx - 14, cy - 8, cx - 12, cy - 2);
    ctx.quadraticCurveTo(cx - 10, cy + 1, cx - 6, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 8, cy - 8);
    ctx.quadraticCurveTo(cx + 14, cy - 8, cx + 12, cy - 2);
    ctx.quadraticCurveTo(cx + 10, cy + 1, cx + 6, cy);
    ctx.stroke();
    // Stem & base
    ctx.beginPath();
    ctx.moveTo(cx, cy + 4);
    ctx.lineTo(cx, cy + 10);
    ctx.moveTo(cx - 6, cy + 11);
    ctx.lineTo(cx + 6, cy + 11);
    ctx.stroke();
  } else if (type === 'bolt') {
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy - 13);
    ctx.lineTo(cx - 9, cy + 1);
    ctx.lineTo(cx - 1, cy + 1);
    ctx.lineTo(cx - 3, cy + 13);
    ctx.lineTo(cx + 9, cy - 2);
    ctx.lineTo(cx + 1, cy - 2);
    ctx.closePath();
    ctx.stroke();
  } else {
    // Medal / award
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy + 3);
    ctx.lineTo(cx - 6, cy + 13);
    ctx.lineTo(cx, cy + 10);
    ctx.lineTo(cx + 6, cy + 13);
    ctx.lineTo(cx + 4, cy + 3);
    ctx.stroke();
  }

  ctx.restore();
}

function drawProfileBrandFooter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  padX: number,
  palette: Palette
) {
  const footerY = height - 64;
  ctx.save();
  ctx.strokeStyle = palette.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 32);
  ctx.lineTo(width - padX, footerY - 32);
  ctx.stroke();

  // Brand dot + wordmark on left
  ctx.beginPath();
  ctx.arc(padX + 7, footerY, 6, 0, Math.PI * 2);
  ctx.fillStyle = palette.accentRose;
  ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText('75 DAYS CHALLENGE', padX + 24, footerY + 1);

  ctx.textAlign = 'right';
  ctx.font = `600 21px ${FONT_STACK}`;
  ctx.fillStyle = palette.textMuted;
  ctx.fillText('Lunita-Development', width - padX, footerY + 1);
  ctx.restore();
}

export async function renderProfileShareCard(
  canvas: HTMLCanvasElement,
  payload: ProfileSharePayload,
  options: {
    format: ShareCardFormat;
    theme: ShareCardTheme;
    accentHex?: string;
    accentGradient?: [string, string];
    isCancelled?: () => boolean;
  }
): Promise<HTMLCanvasElement> {
  const [bannerImg, avatarImg] = await Promise.all([
    loadCanvasImage(payload.bannerUrl),
    loadCanvasImage(payload.avatarUrl),
  ]);

  if (options.isCancelled?.()) return canvas;

  const { width, height } = getCanvasDimensions(options.format);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const isDark = options.theme === 'dark';
  const palette = resolvePalette(options.theme, options.accentHex);
  const isStory = options.format === 'story';
  const padX = isStory ? 72 : 68;
  const contentW = width - padX * 2;

  const cosmetics = payload.cosmetics;
  const cardFinish = cosmetics?.cardFinish ?? 'matte';
  const avatarFrame = cosmetics?.avatarFrame ?? 'neon-ring';

  drawBackground(ctx, width, height, palette, palette.accentRose, options.accentGradient);
  drawDotGridPattern(ctx, width, height, isDark);
  drawCardFinishFrame(ctx, width, height, cardFinish);

  // 1. Top Header
  let cursorY = isStory ? 84 : 56;
  ctx.save();
  ctx.beginPath();
  ctx.arc(padX + 7, cursorY + 13, 6, 0, Math.PI * 2);
  ctx.fillStyle = palette.accentRose;
  ctx.fill();

  ctx.font = `800 23px ${FONT_STACK}`;
  ctx.fillStyle = palette.accentRose;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('PERFIL DE ATLETA', padX + 24, cursorY);

  const levelText = `★  NIVEL ${payload.level}`;
  ctx.font = `800 22px ${FONT_STACK}`;
  const levelW = ctx.measureText(levelText).width + 54;
  drawBadge(
    ctx,
    width - padX - levelW,
    cursorY - 10,
    levelText,
    palette.accentRoseSoft,
    palette.accentRose,
    palette.accentRose,
    22
  );
  ctx.restore();

  // 2. Hero Profile Bento Card (Banner + Horizontal Identity + Dynamic Editorial Quote)
  cursorY += isStory ? 62 : 48;
  const bannerH = isStory ? 310 : 215;
  const avatarR = isStory ? 84 : 68;
  const innerPadX = padX + 42;
  const innerW = contentW - 84;

  // Pre-measure quote lines so the hero card has exact dynamic height (no wasted void)
  const quoteFontSize = isStory ? 27 : 24;
  const quoteLineH = isStory ? 38 : 33;
  let quoteLines: string[] = [];
  if (payload.quote) {
    ctx.font = `italic 500 ${quoteFontSize}px ${FONT_STACK}`;
    quoteLines = wrapText(ctx, payload.quote, innerW - 72, 3);
  }
  const hasQuote = quoteLines.length > 0;
  const featuredPins = cosmetics?.featuredPins ?? [];
  const hasPins = featuredPins.length > 0;
  const pinsRowH = hasPins ? (isStory ? 44 : 40) : 0;
  const quoteBoxH = hasQuote ? quoteLines.length * quoteLineH + (isStory ? 44 : 36) : 0;
  const identityBandH = avatarR + (isStory ? 28 : 20);
  const heroBottomPad = hasQuote ? (isStory ? 32 : 24) : (isStory ? 28 : 22);
  const quoteTopGap = hasQuote ? (isStory ? 24 : 18) : 0;
  const heroCardH = bannerH + identityBandH + pinsRowH + quoteTopGap + quoteBoxH + heroBottomPad;

  fillElevatedCard(
    ctx,
    padX,
    cursorY,
    contentW,
    heroCardH,
    36,
    palette.cardBg,
    palette.cardBorder,
    isDark,
    1.5
  );

  // Banner clipped cleanly to the top of the hero card
  ctx.save();
  roundedRectPath(ctx, padX, cursorY, contentW, heroCardH, 36);
  ctx.clip();

  if (bannerImg) {
    drawCoverImage(ctx, bannerImg, padX, cursorY, contentW, bannerH);
    const scrim = ctx.createLinearGradient(0, cursorY, 0, cursorY + bannerH);
    scrim.addColorStop(0, 'rgba(9, 6, 8, 0.22)');
    scrim.addColorStop(0.55, 'rgba(9, 6, 8, 0.14)');
    scrim.addColorStop(1, 'rgba(9, 6, 8, 0.62)');
    ctx.fillStyle = scrim;
    ctx.fillRect(padX, cursorY, contentW, bannerH);
  } else {
    const grad = ctx.createLinearGradient(padX, cursorY, padX + contentW, cursorY + bannerH);
    grad.addColorStop(0, isDark ? '#3B0F21' : '#FFE4E8');
    grad.addColorStop(0.55, isDark ? '#1A1118' : '#F8EEF1');
    grad.addColorStop(1, isDark ? '#0E2421' : '#DCFCE7');
    ctx.fillStyle = grad;
    ctx.fillRect(padX, cursorY, contentW, bannerH);
  }
  ctx.restore();

  // Frosted "Miembro desde" pill cleanly inside top-right of banner (never overlaps seam)
  if (payload.memberSince) {
    const memberText = `Miembro desde ${payload.memberSince}`;
    ctx.font = `600 20px ${FONT_STACK}`;
    const mW = ctx.measureText(memberText).width + 44;
    const mH = 42;
    const badgeX = padX + contentW - 24 - mW;
    const badgeY = cursorY + 22;
    fillRoundedRect(
      ctx,
      badgeX,
      badgeY,
      mW,
      mH,
      mH / 2,
      'rgba(9, 6, 8, 0.62)',
      'rgba(255, 255, 255, 0.24)',
      1.5
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(memberText, badgeX + mW / 2, badgeY + mH / 2 + 1);
  }

  // Avatar overlapping bottom-left of banner with soft shadow & accent ring
  const avatarCx = innerPadX + avatarR;
  const avatarCy = cursorY + bannerH;

  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.18)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 8, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? '#161114' : '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.save();
  if (avatarFrame === 'elite-crown') {
    const grad = ctx.createLinearGradient(avatarCx - avatarR, avatarCy - avatarR, avatarCx + avatarR, avatarCy + avatarR);
    grad.addColorStop(0, '#FDE047');
    grad.addColorStop(0.5, '#F59E0B');
    grad.addColorStop(1, '#E879F9');
    ctx.shadowColor = 'rgba(245, 158, 11, 0.5)';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (avatarFrame === 'pro-pulse') {
    const grad = ctx.createLinearGradient(avatarCx - avatarR, avatarCy - avatarR, avatarCx + avatarR, avatarCy + avatarR);
    grad.addColorStop(0, '#22D3EE');
    grad.addColorStop(1, '#818CF8');
    ctx.shadowColor = 'rgba(34, 211, 238, 0.45)';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (avatarFrame === 'laurel-75') {
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 10, 0, Math.PI * 2);
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (avatarFrame === 'conic-aura') {
    const grad = ctx.createLinearGradient(avatarCx - avatarR, avatarCy - avatarR, avatarCx + avatarR, avatarCy + avatarR);
    grad.addColorStop(0, palette.accentRose);
    grad.addColorStop(0.5, palette.accentAmber);
    grad.addColorStop(1, palette.accentEmerald);
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (avatarFrame === 'ember-pulse') {
    const grad = ctx.createLinearGradient(avatarCx - avatarR, avatarCy - avatarR, avatarCx + avatarR, avatarCy + avatarR);
    grad.addColorStop(0, '#F97316');
    grad.addColorStop(1, '#EF4444');
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 4, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (avatarFrame === 'gold-crest') {
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 4, 0, Math.PI * 2);
    ctx.strokeStyle = palette.accentAmber;
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (avatarFrame === 'neon-ring') {
    ctx.shadowColor = hexToRgba(palette.accentRose, 0.45, 'rgba(244,63,94,0.45)');
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = palette.accentRose;
    ctx.lineWidth = 4;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg) {
    drawCoverImage(
      ctx,
      avatarImg,
      avatarCx - avatarR,
      avatarCy - avatarR,
      avatarR * 2,
      avatarR * 2
    );
  } else {
    ctx.fillStyle = palette.accentRoseSoft;
    ctx.fillRect(avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
    ctx.font = `800 ${Math.round(avatarR * 0.82)}px ${FONT_STACK}`;
    ctx.fillStyle = palette.accentRose;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(payload.initial, avatarCx, avatarCy + 3);
  }
  ctx.restore();

  // Horizontal Identity: Name & Handle cleanly placed to the right of the avatar
  const idX = avatarCx + avatarR + 28;
  const idMaxW = padX + contentW - 40 - idX;
  const nameFontSize = isStory ? 46 : 40;
  const nameY = cursorY + bannerH + (payload.handle ? (isStory ? 12 : 8) : (isStory ? 26 : 18));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${nameFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = palette.textPrimary;
  ctx.fillText(truncateText(ctx, payload.name, idMaxW), idX, nameY);

  if (payload.handle) {
    ctx.font = `600 ${isStory ? 25 : 22}px ${FONT_STACK}`;
    ctx.fillStyle = palette.textMuted;
    const handleText = truncateText(ctx, payload.handle, idMaxW * 0.52);
    ctx.fillText(handleText, idX, nameY + nameFontSize + (isStory ? 6 : 4));
  }

  const equippedTitle = cosmetics?.levelTitle || payload.rankTitle;
  if (equippedTitle) {
    const titleY = nameY + nameFontSize + (isStory ? 4 : 2);
    const titleStartX = payload.handle
      ? idX + Math.min(idMaxW * 0.54, ctx.measureText(payload.handle).width + 18)
      : idX;
    const availTitleW = padX + contentW - 36 - titleStartX;
    if (availTitleW >= 110) {
      ctx.font = `800 ${isStory ? 18 : 16}px ${FONT_STACK}`;
      const badgeW = Math.min(availTitleW, ctx.measureText(equippedTitle.toUpperCase()).width + 28);
      const badgeH = isStory ? 32 : 28;
      fillRoundedRect(
        ctx,
        titleStartX,
        titleY,
        badgeW,
        badgeH,
        badgeH / 2,
        palette.accentAmberSoft,
        palette.accentAmber,
        1.2
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = palette.accentAmber;
      ctx.fillText(
        truncateText(ctx, equippedTitle.toUpperCase(), badgeW - 16),
        titleStartX + badgeW / 2,
        titleY + badgeH / 2 + 1
      );
    }
  }

  if (hasPins) {
    const pinsY = cursorY + bannerH + identityBandH + 2;
    drawPinChips(ctx, innerPadX, pinsY, innerW, featuredPins, palette);
  }

  // Editorial Dynamic-Height Quote Block
  if (hasQuote) {
    const qY = cursorY + bannerH + identityBandH + pinsRowH + quoteTopGap;
    const quoteBg = isDark ? 'rgba(244, 63, 94, 0.08)' : 'rgba(225, 29, 72, 0.045)';
    const quoteBorder = isDark ? 'rgba(244, 63, 94, 0.20)' : 'rgba(225, 29, 72, 0.14)';
    fillRoundedRect(ctx, innerPadX, qY, innerW, quoteBoxH, 22, quoteBg, quoteBorder, 1.5);
    fillRoundedRect(ctx, innerPadX + 14, qY + 14, 6, quoteBoxH - 28, 3, palette.accentRose);

    // Subtle oversized decorative opening quote mark
    ctx.save();
    ctx.font = `800 ${isStory ? 64 : 54}px Georgia, serif`;
    ctx.fillStyle = isDark ? 'rgba(244, 63, 94, 0.22)' : 'rgba(225, 29, 72, 0.14)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('”', innerPadX + innerW - 22, qY + 6);
    ctx.restore();

    ctx.font = `italic 500 ${quoteFontSize}px ${FONT_STACK}`;
    ctx.fillStyle = palette.textSecondary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const totalTextH = quoteLines.length * quoteLineH;
    let lineY = qY + (quoteBoxH - totalTextH) / 2 + 2;
    quoteLines.forEach((line, idx) => {
      const decorated =
        quoteLines.length === 1
          ? `“${line}”`
          : idx === 0
            ? `“${line}`
            : idx === quoteLines.length - 1
              ? `${line}”`
              : line;
      ctx.fillText(decorated, innerPadX + 36, lineY);
      lineY += quoteLineH;
    });
  }

  cursorY += heroCardH + (isStory ? 30 : 22);

  // 3. High-Contrast Bento Centerpiece: Active Challenge + 75-Day Micro Grid
  const challengeCardH = payload.isChallengeActive
    ? isStory
      ? 290
      : 214
    : isStory
      ? 148
      : 118;

  const heroGrad = ctx.createLinearGradient(padX, cursorY, padX + contentW, cursorY + challengeCardH);
  if (isDark) {
    heroGrad.addColorStop(0, 'rgba(244, 63, 94, 0.22)');
    heroGrad.addColorStop(0.55, 'rgba(30, 14, 24, 0.92)');
    heroGrad.addColorStop(1, 'rgba(136, 19, 55, 0.26)');
  } else {
    // High-contrast obsidian-rose anchor block in light mode so the card pops
    heroGrad.addColorStop(0, '#140C11');
    heroGrad.addColorStop(0.65, '#1F101A');
    heroGrad.addColorStop(1, '#2D1020');
  }

  fillElevatedCard(
    ctx,
    padX,
    cursorY,
    contentW,
    challengeCardH,
    32,
    heroGrad,
    isDark ? 'rgba(244, 63, 94, 0.42)' : 'rgba(244, 63, 94, 0.30)',
    true,
    1.5
  );

  // Ambient rose glow inside centerpiece card
  ctx.save();
  roundedRectPath(ctx, padX, cursorY, contentW, challengeCardH, 32);
  ctx.clip();
  const cardGlow = ctx.createRadialGradient(
    padX + contentW * 0.88,
    cursorY + challengeCardH * 0.2,
    10,
    padX + contentW * 0.88,
    cursorY + challengeCardH * 0.2,
    contentW * 0.48
  );
  cardGlow.addColorStop(0, 'rgba(244, 63, 94, 0.30)');
  cardGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = cardGlow;
  ctx.fillRect(padX, cursorY, contentW, challengeCardH);
  ctx.restore();

  const chInnerX = padX + 38;
  const chInnerW = contentW - 76;

  if (payload.isChallengeActive) {
    const pct = Math.round((payload.currentDay / payload.totalDays) * 100);

    // Top metadata row inside centerpiece
    const topRowY = cursorY + (isStory ? 34 : 26);
    ctx.beginPath();
    ctx.arc(chInnerX + 6, topRowY + 11, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#FB7185';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.fillStyle = '#FDA4AF';
    ctx.fillText(
      `DESAFÍO 75 ACTIVO  ·  PLAN ${payload.difficultyLabel.toUpperCase()}`,
      chInnerX + 22,
      topRowY
    );

    // Percentage pill on top-right
    const pctText = `${pct}% COMPLETADO`;
    ctx.font = `800 18px ${FONT_STACK}`;
    const pctW = ctx.measureText(pctText).width + 32;
    const pctH = 34;
    fillRoundedRect(
      ctx,
      chInnerX + chInnerW - pctW,
      topRowY - 6,
      pctW,
      pctH,
      pctH / 2,
      'rgba(244, 63, 94, 0.24)',
      'rgba(251, 113, 133, 0.55)',
      1.5
    );
    ctx.fillStyle = '#FFE4E6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pctText, chInnerX + chInnerW - pctW / 2, topRowY - 6 + pctH / 2 + 1);

    // Big Day Counter + Progress Bar row
    const midY = topRowY + (isStory ? 44 : 36);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${isStory ? 62 : 48}px ${FONT_STACK}`;
    ctx.fillStyle = '#FFFFFF';
    const dayMain = `Día ${payload.currentDay}`;
    ctx.fillText(dayMain, chInnerX, midY);
    const dayMainW = ctx.measureText(dayMain).width;

    ctx.font = `700 ${isStory ? 30 : 25}px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.50)';
    ctx.fillText(` / ${payload.totalDays}`, chInnerX + dayMainW + 4, midY + (isStory ? 26 : 19));

    // Remaining days label on the right
    const remainingDays = Math.max(0, payload.totalDays - payload.currentDay);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${isStory ? 22 : 19}px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillText(
      remainingDays === 0 ? '¡Meta alcanzada!' : `${remainingDays} días restantes`,
      chInnerX + chInnerW,
      midY + (isStory ? 56 : 44)
    );

    // 75-Day Micro Matrix (25 columns x 3 rows = 75 pills)
    const gridCols = 25;
    const gridRows = 3;
    const cellGapX = 7;
    const cellGapY = isStory ? 10 : 7;
    const cellW = (chInnerW - cellGapX * (gridCols - 1)) / gridCols;
    const cellH = isStory ? 22 : 15;
    const gridStartY = cursorY + challengeCardH - (isStory ? 30 : 24) - (gridRows * cellH + (gridRows - 1) * cellGapY);

    const gridSource: ChallengeGridStatus[] =
      payload.dayGrid.length > 0
        ? payload.dayGrid
        : Array.from({ length: payload.totalDays }, (_, i) => {
            const d = i + 1;
            if (d < payload.currentDay) return 'pending';
            if (d === payload.currentDay) return 'current';
            return 'future';
          });

    gridSource.slice(0, 75).forEach((status, idx) => {
      const row = Math.floor(idx / gridCols);
      const col = idx % gridCols;
      const gx = chInnerX + col * (cellW + cellGapX);
      const gy = gridStartY + row * (cellH + cellGapY);

      let cellColor = 'rgba(255, 255, 255, 0.11)';
      if (status === 'success') cellColor = '#10B981';
      else if (status === 'current') cellColor = '#F43F5E';
      else if (status === 'fail') cellColor = 'rgba(239, 68, 68, 0.55)';
      else if (status === 'rest') cellColor = '#38BDF8';
      else if (status === 'pending') cellColor = 'rgba(255, 255, 255, 0.30)';

      ctx.save();
      if (status === 'current') {
        ctx.shadowColor = 'rgba(244, 63, 94, 0.85)';
        ctx.shadowBlur = 10;
      }
      fillRoundedRect(ctx, gx, gy, cellW, cellH, isStory ? 6 : 4, cellColor);
      ctx.restore();
    });
  } else {
    // Inactive challenge high-contrast CTA/status anchor
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.fillStyle = '#FDA4AF';
    ctx.fillText('75 DAYS CHALLENGE', chInnerX, cursorY + (isStory ? 34 : 26));

    ctx.font = `800 ${isStory ? 38 : 30}px ${FONT_STACK}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('Listo para el próximo desafío', chInnerX, cursorY + (isStory ? 72 : 58));
  }

  cursorY += challengeCardH + (isStory ? 30 : 22);

  // 4. Enriched 2x2 Bento Stats Grid (with icons, ambient tints, sub-labels & visual logros bar)
  const footerReserve = isStory ? 116 : 106;
  const availStatsH = height - footerReserve - cursorY;
  const statGap = isStory ? 24 : 20;
  const statW = (contentW - statGap) / 2;
  const maxStatH = isStory ? 248 : 190;
  const statH = Math.min(maxStatH, Math.max(142, (availStatsH - statGap) / 2));
  const totalGridH = statH * 2 + statGap;
  const gridOffsetY = Math.max(0, (availStatsH - totalGridH) / 2);
  const statsStartY = cursorY + gridOffsetY;

  const achievementsValue =
    payload.totalAchievements > 0
      ? `${payload.unlockedAchievements}/${payload.totalAchievements}`
      : `${payload.unlockedAchievements}`;

  const stats: Array<{
    label: string;
    value: string;
    sub: string;
    accent: string;
    tintBg: string;
    icon: 'flame' | 'trophy' | 'bolt' | 'medal';
    isAchievements?: boolean;
  }> = [
    {
      label: 'RACHA ACTUAL',
      value: `${payload.streak} ${payload.streak === 1 ? 'día' : 'días'}`,
      sub: payload.streak > 0 ? 'Constancia activa' : 'Arrancando el ritmo',
      accent: palette.accentAmber,
      tintBg: isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(217, 119, 6, 0.10)',
      icon: 'flame',
    },
    {
      label: 'RETOS COMPLETADOS',
      value: `${payload.challengesCompleted}`,
      sub:
        payload.challengesCompleted > 0
          ? payload.challengesCompleted === 1
            ? 'Desafío superado'
            : 'Desafíos superados'
          : payload.isChallengeActive
            ? 'Primer reto en curso'
            : 'Sin retos cerrados aún',
      accent: palette.accentEmerald,
      tintBg: isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(5, 150, 105, 0.10)',
      icon: 'trophy',
    },
    {
      label: payload.totalXp > 0 ? 'EXPERIENCIA (XP)' : 'PUNTOS TOTALES',
      value:
        payload.totalXp > 0
          ? `${payload.totalXp.toLocaleString('es-AR')} XP`
          : `${payload.points.toLocaleString('es-AR')} pts`,
      sub:
        payload.totalXp > 0
          ? `Nivel ${payload.level} · ${payload.xpProgressPercent}% al sig.`
          : `Nivel ${payload.level} · ${payload.rankTitle || 'Atleta'}`,
      accent: palette.accentSky,
      tintBg: isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 132, 199, 0.10)',
      icon: 'bolt',
    },
    {
      label: 'LOGROS',
      value: achievementsValue,
      sub:
        payload.totalAchievements > 0
          ? `${Math.round((payload.unlockedAchievements / payload.totalAchievements) * 100)}% desbloqueados`
          : 'Insignias ganadas',
      accent: palette.accentRose,
      tintBg: isDark ? 'rgba(244, 63, 94, 0.15)' : 'rgba(225, 29, 72, 0.10)',
      icon: 'medal',
      isAchievements: true,
    },
  ];

  stats.forEach((stat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = padX + col * (statW + statGap);
    const sy = statsStartY + row * (statH + statGap);

    fillElevatedCard(ctx, sx, sy, statW, statH, 28, palette.cardBg, palette.cardBorder, isDark, 1.5);

    // Subtle corner accent glow clipped inside stat card
    ctx.save();
    roundedRectPath(ctx, sx, sy, statW, statH, 28);
    ctx.clip();
    const glow = ctx.createRadialGradient(
      sx + statW - 24,
      sy + 24,
      6,
      sx + statW - 24,
      sy + 24,
      statW * 0.55
    );
    glow.addColorStop(0, stat.tintBg);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(sx, sy, statW, statH);
    ctx.restore();

    // Top-right rounded icon badge (balances horizontal space cleanly)
    const iconBoxSize = isStory ? 54 : 48;
    const iconBoxX = sx + statW - 26 - iconBoxSize;
    const iconBoxY = sy + 24;
    fillRoundedRect(ctx, iconBoxX, iconBoxY, iconBoxSize, iconBoxSize, 16, stat.tintBg);
    drawStatIcon(
      ctx,
      stat.icon,
      iconBoxX + iconBoxSize / 2,
      iconBoxY + iconBoxSize / 2,
      stat.accent
    );

    // Label top-left
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${isStory ? 20 : 18}px ${FONT_STACK}`;
    ctx.fillStyle = palette.textMuted;
    ctx.fillText(truncateText(ctx, stat.label, statW - iconBoxSize - 72), sx + 28, sy + 28);

    // Big value
    const valY = sy + (isStory ? 76 : 62);
    ctx.font = `800 ${isStory ? 54 : 44}px ${FONT_STACK}`;
    ctx.fillStyle = palette.textPrimary;
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, stat.value, statW - 56), sx + 28, valY);

    // Bottom detail: Segmented achievements bar for Logros, contextual sub-label for others
    if (stat.isAchievements && payload.totalAchievements > 0) {
      const barX = sx + 28;
      const barW = statW - 56;
      const barH = isStory ? 12 : 10;
      const barY = sy + statH - (isStory ? 34 : 28);

      if (payload.totalAchievements <= 12) {
        const segGap = 8;
        const segCount = payload.totalAchievements;
        const segW = (barW - segGap * (segCount - 1)) / segCount;
        for (let i = 0; i < segCount; i++) {
          const isUnlocked = i < payload.unlockedAchievements;
          fillRoundedRect(
            ctx,
            barX + i * (segW + segGap),
            barY,
            segW,
            barH,
            barH / 2,
            isUnlocked ? stat.accent : palette.track
          );
        }
      } else {
        fillRoundedRect(ctx, barX, barY, barW, barH, barH / 2, palette.track);
        const pctFill = Math.min(1, payload.unlockedAchievements / payload.totalAchievements);
        if (pctFill > 0) {
          fillRoundedRect(ctx, barX, barY, Math.max(barH, barW * pctFill), barH, barH / 2, stat.accent);
        }
      }
    } else {
      ctx.font = `500 ${isStory ? 22 : 19}px ${FONT_STACK}`;
      ctx.fillStyle = palette.textSecondary;
      ctx.textBaseline = 'bottom';
      ctx.fillText(truncateText(ctx, stat.sub, statW - 56), sx + 28, sy + statH - (isStory ? 26 : 20));
    }
  });

  drawProfileBrandFooter(ctx, width, height, padX, palette);
  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('No se pudo generar la imagen PNG.'));
      },
      'image/png',
      1
    );
  });
}

export function downloadPngBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function canShareFilesNatively(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const testFile = new File([new Uint8Array(1)], 'test.png', { type: 'image/png' });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

export async function sharePngBlob(
  blob: Blob,
  filename: string,
  title: string,
  text: string
): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const canShareFiles =
      typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
    if (canShareFiles) {
      await navigator.share({
        files: [file],
        title,
        text,
      });
      return 'shared';
    }
  }
  downloadPngBlob(blob, filename);
  return 'downloaded';
}

export function canCopyImageToClipboard(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  );
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<void> {
  if (!canCopyImageToClipboard()) {
    throw new Error('Tu navegador no soporta copiar imágenes al portapapeles.');
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}
