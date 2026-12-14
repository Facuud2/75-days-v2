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
import { resolveShareThemeSpec, type ShareThemeSpec } from './shareCardTheme';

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

function resolveSpec(
  theme: ShareCardTheme,
  themeSpec?: ShareThemeSpec,
  accentHex?: string,
  accentGradient?: [string, string]
): ShareThemeSpec {
  const base = themeSpec ?? resolveShareThemeSpec('pink-neon', theme);
  if (themeSpec) return base;

  const hasValidAccent = Boolean(accentHex && parseHexRgb(accentHex));
  if (!hasValidAccent && !accentGradient) return base;

  const nextPrimary = hasValidAccent && accentHex ? accentHex : base.primary;
  return {
    ...base,
    primary: nextPrimary,
    primarySoft: hexToRgba(nextPrimary, base.mode === 'dark' ? 0.17 : 0.12, base.primarySoft),
    glowTop: hexToRgba(nextPrimary, base.mode === 'dark' ? 0.24 : 0.12, base.glowTop),
    glowBottom: hexToRgba(nextPrimary, base.mode === 'dark' ? 0.18 : 0.1, base.glowBottom),
    gradient: accentGradient ?? [nextPrimary, base.secondary],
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
  fill: string | CanvasGradient,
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

function drawSportsGridPattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spec: ShareThemeSpec
) {
  ctx.save();
  const isDark = spec.mode === 'dark';
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.032)' : 'rgba(15, 23, 42, 0.035)';
  ctx.lineWidth = 1;

  const gridStep = 72;
  for (let x = gridStep; x < width; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = gridStep; y < height; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Subtle diagonal athletic speed accent lines in top-right corner
  ctx.strokeStyle = hexToRgba(spec.primary, isDark ? 0.1 : 0.08, spec.primarySoft);
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const offset = i * 28;
    ctx.beginPath();
    ctx.moveTo(width - 280 + offset, 0);
    ctx.lineTo(width + offset, 280);
    ctx.stroke();
  }
  ctx.restore();
}

function drawAtmosphericBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  spec: ShareThemeSpec
) {
  ctx.fillStyle = spec.bgBase;
  ctx.fillRect(0, 0, width, height);

  // Directional theme gradient
  const dirGrad = ctx.createLinearGradient(0, 0, width * 0.35, height);
  dirGrad.addColorStop(0, spec.bgGradientTop);
  dirGrad.addColorStop(0.5, spec.bgBase);
  dirGrad.addColorStop(1, spec.bgGradientBottom);
  ctx.fillStyle = dirGrad;
  ctx.fillRect(0, 0, width, height);

  // Dual radial theme glows
  const topGlow = ctx.createRadialGradient(
    width * 0.84,
    height * 0.1,
    30,
    width * 0.84,
    height * 0.1,
    width * 0.82
  );
  topGlow.addColorStop(0, spec.glowTop);
  topGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  const bottomGlow = ctx.createRadialGradient(
    width * 0.14,
    height * 0.88,
    30,
    width * 0.14,
    height * 0.88,
    width * 0.82
  );
  bottomGlow.addColorStop(0, spec.glowBottom);
  bottomGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);

  drawSportsGridPattern(ctx, width, height, spec);

  // Top athletic gradient accent bar
  const lineGrad = ctx.createLinearGradient(0, 0, width, 0);
  lineGrad.addColorStop(0, spec.gradient[0]);
  lineGrad.addColorStop(1, spec.gradient[1]);
  ctx.fillStyle = lineGrad;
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
  const padX = 26;
  const height = fontSize + 26;
  const width = metrics.width + padX * 2;
  fillRoundedRect(ctx, x, y, width, height, height / 2, bg, border, 2);
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + padX, y + height / 2 + 1);
  return width;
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
  ctx.font = `800 ${fontSize}px ${FONT_STACK}`;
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

function drawTopHeader(
  ctx: CanvasRenderingContext2D,
  width: number,
  padX: number,
  y: number,
  spec: ShareThemeSpec,
  pillText: string,
  handle: string | null,
  pillColor?: { bg: string; border: string; text: string }
) {
  ctx.save();
  // Athletic accent bar
  fillRoundedRect(ctx, padX, y + 6, 8, 26, 4, spec.primary);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `900 22px ${FONT_STACK}`;
  ctx.fillStyle = spec.textPrimary;
  const brandText = '75 DAYS CHALLENGE';
  ctx.fillText(brandText, padX + 20, y + 19);

  if (handle) {
    const brandW = ctx.measureText(brandText).width;
    ctx.font = `700 20px ${FONT_STACK}`;
    ctx.fillStyle = spec.textMuted;
    const pillFontW = (() => {
      ctx.font = `800 19px ${FONT_STACK}`;
      return ctx.measureText(pillText).width + 44;
    })();
    const maxHandleW = Math.max(80, width - padX * 2 - brandW - pillFontW - 60);
    if (maxHandleW >= 90) {
      ctx.font = `700 20px ${FONT_STACK}`;
      ctx.fillText(truncateText(ctx, `·  ${handle}`, maxHandleW), padX + 28 + brandW, y + 19);
    }
  }

  ctx.font = `800 19px ${FONT_STACK}`;
  const pillW = ctx.measureText(pillText).width + 38;
  drawCompactBadge(
    ctx,
    width - padX - pillW,
    y,
    pillText,
    pillColor?.bg ?? spec.primarySoft,
    pillColor?.border ?? spec.primary,
    pillColor?.text ?? spec.textPrimary,
    19,
    19,
    9
  );
  ctx.restore();
}

function drawCheckIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  completed: boolean,
  spec: ShareThemeSpec
) {
  if (completed) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = spec.success;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx - radius * 0.42, cy + radius * 0.02);
    ctx.lineTo(cx - radius * 0.1, cy + radius * 0.34);
    ctx.lineTo(cx + radius * 0.44, cy - radius * 0.3);
    ctx.strokeStyle = spec.onPrimary;
    ctx.lineWidth = Math.max(3, radius * 0.22);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = spec.textMuted;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  padX: number,
  handle: string | null,
  spec: ShareThemeSpec
) {
  const footerY = height - 68;
  ctx.save();
  ctx.strokeStyle = spec.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, footerY - 32);
  ctx.lineTo(width - padX, footerY - 32);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(padX + 7, footerY, 6, 0, Math.PI * 2);
  ctx.fillStyle = spec.primary;
  ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 22px ${FONT_STACK}`;
  ctx.fillStyle = spec.textPrimary;
  ctx.fillText(handle ? `${handle} · 75 DAYS CHALLENGE` : '75 DAYS CHALLENGE', padX + 24, footerY + 1);

  ctx.font = `600 21px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.textAlign = 'right';
  ctx.fillText('Lunita-Development', width - padX, footerY + 1);
  ctx.restore();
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

function drawCircularProgressRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  lineWidth: number,
  percent: number,
  spec: ShareThemeSpec,
  isComplete: boolean,
  sublabel: string
) {
  const clamped = Math.max(0, Math.min(100, percent));
  ctx.save();

  // Inner subtle surface
  ctx.beginPath();
  ctx.arc(cx, cy, radius - lineWidth / 2, 0, Math.PI * 2);
  ctx.fillStyle = spec.cardBg;
  ctx.fill();

  // Track ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = spec.track;
  ctx.lineWidth = lineWidth;
  ctx.stroke();

  if (clamped > 0) {
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + (clamped / 100) * Math.PI * 2;
    const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    if (isComplete) {
      grad.addColorStop(0, spec.success);
      grad.addColorStop(1, spec.accent);
    } else {
      grad.addColorStop(0, spec.gradient[0]);
      grad.addColorStop(1, spec.gradient[1]);
    }
    ctx.shadowColor = hexToRgba(isComplete ? spec.success : spec.primary, 0.45, spec.primarySoft);
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.strokeStyle = grad;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(radius * 0.56)}px ${FONT_STACK}`;
  ctx.fillStyle = spec.textPrimary;
  ctx.fillText(`${clamped}%`, cx, cy - radius * 0.08);

  ctx.font = `800 ${Math.round(radius * 0.17)}px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.fillText(sublabel, cx, cy + radius * 0.34);
  ctx.restore();
}

function drawAthleticBentoTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  accentColor: string,
  spec: ShareThemeSpec
) {
  fillRoundedRect(ctx, x, y, w, h, 20, spec.cardBg, spec.cardBorder, 1.5);
  // Left athletic accent bar
  fillRoundedRect(ctx, x + 14, y + 16, 5, h - 32, 3, accentColor);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 17px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.fillText(truncateText(ctx, label.toUpperCase(), w - 44), x + 32, y + 16);

  ctx.textBaseline = 'bottom';
  ctx.font = `800 ${h >= 100 ? 28 : 24}px ${FONT_STACK}`;
  ctx.fillStyle = spec.textPrimary;
  ctx.fillText(truncateText(ctx, value, w - 44), x + 32, y + h - 16);
}

function drawCardFinishFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cardFinish: ProfileCardFinish | undefined,
  spec: ShareThemeSpec
) {
  if (!cardFinish || cardFinish === 'matte') return;
  ctx.save();
  const rimGrad = ctx.createLinearGradient(0, 0, width, height);
  if (cardFinish === 'prismatic') {
    rimGrad.addColorStop(0, spec.info);
    rimGrad.addColorStop(0.5, spec.accent);
    rimGrad.addColorStop(1, spec.primary);
  } else if (cardFinish === 'brushed-gold') {
    rimGrad.addColorStop(0, 'rgba(251, 191, 36, 0.88)');
    rimGrad.addColorStop(0.5, 'rgba(217, 119, 6, 0.68)');
    rimGrad.addColorStop(1, 'rgba(253, 224, 71, 0.88)');
  } else {
    rimGrad.addColorStop(0, hexToRgba(spec.primary, 0.78, spec.primary));
    rimGrad.addColorStop(0.5, hexToRgba(spec.secondary, 0.68, spec.secondary));
    rimGrad.addColorStop(1, hexToRgba(spec.accent, 0.78, spec.accent));
  }
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  const sheen = ctx.createLinearGradient(width * 0.45, 0, width, height * 0.35);
  sheen.addColorStop(0, 'transparent');
  sheen.addColorStop(
    0.5,
    cardFinish === 'prismatic'
      ? hexToRgba(spec.accent, 0.09, spec.accentSoft)
      : cardFinish === 'brushed-gold'
        ? 'rgba(251, 191, 36, 0.08)'
        : hexToRgba(spec.primary, 0.08, spec.primarySoft)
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
  spec: ShareThemeSpec
) {
  if (!pins || pins.length === 0) return;
  let cx = startX;
  const chipH = 34;
  ctx.save();
  for (const pin of pins.slice(0, 3)) {
    const toneColor =
      pin.tone === 'emerald'
        ? spec.success
        : pin.tone === 'amber'
          ? spec.warning
          : spec.primary;
    const toneBg =
      pin.tone === 'emerald'
        ? spec.successSoft
        : pin.tone === 'amber'
          ? spec.warningSoft
          : spec.primarySoft;
    ctx.font = `700 17px ${FONT_STACK}`;
    const textW = ctx.measureText(pin.label).width;
    const chipW = Math.min(maxW - (cx - startX), textW + 28);
    if (chipW < 64) break;
    fillRoundedRect(ctx, cx, y, chipW, chipH, chipH / 2, toneBg, toneColor, 1.2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = spec.textPrimary;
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
  spec: ShareThemeSpec
): number {
  if (!gamification) return 0;
  const h = 54;
  fillRoundedRect(ctx, x, y, w, h, 18, spec.cardBg, spec.cardBorder, 1.2);

  let cx = x + 14;
  const lvlText = `★ NV.${gamification.level}`;
  ctx.font = `800 18px ${FONT_STACK}`;
  const lvlW = ctx.measureText(lvlText).width + 24;
  fillRoundedRect(ctx, cx, y + 10, lvlW, 34, 17, spec.primarySoft, spec.primary, 1.2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = spec.primary;
  ctx.fillText(lvlText, cx + lvlW / 2, y + 28);
  cx += lvlW + 12;

  const titleLabel = gamification.levelTitle || gamification.rankTitle;
  if (titleLabel) {
    ctx.textAlign = 'left';
    ctx.font = `700 18px ${FONT_STACK}`;
    ctx.fillStyle = spec.textPrimary;
    const maxTitleW = Math.max(120, w * 0.36);
    ctx.fillText(truncateText(ctx, titleLabel, maxTitleW), cx, y + 28);
  }

  if (gamification.totalXp > 0 || gamification.xpProgressPercent > 0) {
    const xpText = `${gamification.totalXp.toLocaleString('es-ES')} XP`;
    ctx.textAlign = 'right';
    ctx.font = `800 18px ${FONT_STACK}`;
    ctx.fillStyle = spec.warning;
    ctx.fillText(xpText, x + w - 18, y + 22);

    const barW = 128;
    const barX = x + w - 18 - barW;
    const barY = y + 36;
    fillRoundedRect(ctx, barX, barY, barW, 6, 3, spec.track);
    if (gamification.xpProgressPercent > 0) {
      fillRoundedRect(
        ctx,
        barX,
        barY,
        Math.max(8, (barW * gamification.xpProgressPercent) / 100),
        6,
        3,
        spec.warning
      );
    }
  } else if (gamification.featuredPins.length > 0) {
    const pin = gamification.featuredPins[0];
    ctx.textAlign = 'right';
    ctx.font = `700 17px ${FONT_STACK}`;
    ctx.fillStyle = spec.success;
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
    themeSpec?: ShareThemeSpec;
    accentHex?: string;
    accentGradient?: [string, string];
  }
): HTMLCanvasElement {
  const { width, height } = getCanvasDimensions(options.format);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const spec = resolveSpec(options.theme, options.themeSpec, options.accentHex, options.accentGradient);
  const accent = payload.isComplete ? spec.success : spec.primary;
  const accentSoft = payload.isComplete ? spec.successSoft : spec.primarySoft;
  const isStory = options.format === 'story';
  const padX = 64;
  const contentW = width - padX * 2;

  drawAtmosphericBackground(ctx, width, height, spec);
  drawCardFinishFrame(ctx, width, height, payload.gamification?.cardFinish, spec);

  // 1. Top Header
  let cursorY = isStory ? 72 : 50;
  drawTopHeader(
    ctx,
    width,
    padX,
    cursorY,
    spec,
    `PLAN ${payload.difficultyLabel.toUpperCase()}`,
    payload.handle
  );

  // 2. Bold Split Hero (DÍA XX / 75 + Status + Streak on Left; Progress Ring on Right)
  cursorY += isStory ? 66 : 48;
  const heroH = isStory ? 236 : 196;
  const ringR = isStory ? 104 : 86;
  const ringCx = width - padX - ringR - 10;
  const ringCy = cursorY + heroH / 2;

  // Date eyebrow
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.fillText(payload.formattedDate.toUpperCase(), padX, cursorY + 4);

  // Monumental DÍA XX / 75
  const dayFontSize = isStory ? 104 : 84;
  const dayY = cursorY + (isStory ? 34 : 30);
  ctx.font = `900 ${dayFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = spec.textPrimary;
  const dayMain = `DÍA ${payload.dayNumber}`;
  ctx.fillText(dayMain, padX - 4, dayY);
  const dayMainW = ctx.measureText(dayMain).width;

  ctx.font = `800 ${isStory ? 46 : 38}px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.fillText(` / ${payload.totalDays}`, padX + dayMainW, dayY + (isStory ? 44 : 34));

  // Status badge + Streak flame pill
  const badgesY = dayY + dayFontSize + (isStory ? 18 : 14);
  const statusRes = drawCompactBadge(
    ctx,
    padX,
    badgesY,
    payload.statusLabel,
    accentSoft,
    accent,
    accent,
    isStory ? 20 : 18,
    20,
    10
  );

  const streakText = `RACHA ${payload.streak}D`;
  ctx.font = `800 ${isStory ? 20 : 18}px ${FONT_STACK}`;
  const streakW = ctx.measureText(streakText).width + 58;
  const streakX = padX + statusRes.width + 14;
  fillRoundedRect(
    ctx,
    streakX,
    badgesY,
    streakW,
    statusRes.height,
    statusRes.height / 2,
    spec.warningSoft,
    spec.warning,
    1.5
  );
  drawFlameIcon(ctx, streakX + 24, badgesY + statusRes.height / 2, 20, spec.warning);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = spec.textPrimary;
  ctx.fillText(streakText, streakX + 42, badgesY + statusRes.height / 2 + 1);

  // Circular Progress Ring on right
  drawCircularProgressRing(
    ctx,
    ringCx,
    ringCy,
    ringR,
    isStory ? 18 : 15,
    payload.progressPercent,
    spec,
    payload.isComplete,
    payload.totalCount > 0 ? `${payload.completedCount}/${payload.totalCount} TAREAS` : 'SIN TAREAS'
  );

  cursorY += heroH + (isStory ? 22 : 16);
  cursorY += drawGamifiedShowcaseStrip(ctx, padX, cursorY, contentW, payload.gamification, spec);

  // 3. 7-Day Momentum Strip
  const momentumH = isStory ? 124 : 98;
  fillRoundedRect(ctx, padX, cursorY, contentW, momentumH, 24, spec.cardBg, spec.cardBorder, 1.5);
  const innerPadX = padX + 26;
  const innerW = contentW - 52;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 18px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.fillText(payload.recentDaysLabel, innerPadX, cursorY + 16);

  ctx.textAlign = 'right';
  ctx.fillStyle = spec.textSecondary;
  ctx.fillText(`${payload.recentCompletedCount}/7 COMPLETADOS`, innerPadX + innerW, cursorY + 16);

  const cellGap = 12;
  const cellW = (innerW - cellGap * 6) / 7;
  const cellY = cursorY + 46;
  const cellH = momentumH - 60;
  payload.recentDays.slice(0, 7).forEach((day, idx) => {
    const cx = innerPadX + idx * (cellW + cellGap);
    const isOk = day.status === 'success';
    const isCur = day.isTargetDay;
    const isFail = day.status === 'fail';
    const bg = isOk
      ? spec.successSoft
      : isCur
        ? spec.primarySoft
        : isFail
          ? spec.dangerSoft
          : spec.rowBg;
    const border = isOk
      ? spec.success
      : isCur
        ? spec.primary
        : isFail
          ? spec.danger
          : spec.cardBorder;
    fillRoundedRect(ctx, cx, cellY, cellW, cellH, 14, bg, border, isCur ? 2 : 1);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `800 17px ${FONT_STACK}`;
    ctx.fillStyle = isOk ? spec.success : isCur ? spec.primary : isFail ? spec.danger : spec.textMuted;
    ctx.fillText(day.weekdayLabel.toUpperCase(), cx + cellW / 2, cellY + cellH / 2);
  });

  cursorY += momentumH + (isStory ? 20 : 14);

  // 4. Athletic Telemetry Bento (Entreno, Pasos, Nutrición/Ayuno, Peso)
  const telemetryItems: Array<{ label: string; value: string; color: string }> = [];
  if (payload.workoutSummary) {
    const w = payload.workoutSummary;
    const label = w.primarySportLabel ? `Entreno · ${w.primarySportLabel}` : 'Entrenamiento';
    const parts: string[] = [];
    if (w.totalMinutes > 0) parts.push(`${w.totalMinutes} min`);
    if (w.caloriesBurned > 0) parts.push(`${w.caloriesBurned} kcal`);
    if (w.distanceKm && w.distanceKm > 0) parts.push(`${w.distanceKm} km`);
    telemetryItems.push({
      label,
      value: parts.join(' · ') || `${w.sessionsCount} ses.`,
      color: spec.primary,
    });
  }
  if (payload.stepsSummary) {
    telemetryItems.push({
      label: 'Pasos del día',
      value: `${payload.stepsSummary.steps.toLocaleString('es-ES')} / ${payload.stepsSummary.stepGoal.toLocaleString('es-ES')}`,
      color: payload.stepsSummary.completed ? spec.success : spec.info,
    });
  }
  if (payload.nutritionSummary || payload.fastingSummary) {
    const parts: string[] = [];
    if (payload.fastingSummary) parts.push(`Ayuno ${payload.fastingSummary.durationHours}h`);
    if (payload.nutritionSummary) {
      if (payload.nutritionSummary.proteinG > 0) parts.push(`${payload.nutritionSummary.proteinG}g prot`);
      if (payload.nutritionSummary.caloriesConsumed > 0) parts.push(`${payload.nutritionSummary.caloriesConsumed} kcal`);
    }
    telemetryItems.push({
      label:
        payload.fastingSummary && payload.nutritionSummary
          ? 'Ayuno & Nutrición'
          : payload.fastingSummary
            ? 'Ayuno'
            : 'Nutrición',
      value: parts.join(' · '),
      color: spec.warning,
    });
  }
  if (payload.weightKg !== null) {
    telemetryItems.push({
      label: 'Peso registrado',
      value: `${payload.weightKg} kg`,
      color: spec.accent,
    });
  }

  if (telemetryItems.length > 0) {
    const tileH = isStory ? 102 : 82;
    const tileGap = 14;
    if (telemetryItems.length === 1) {
      drawAthleticBentoTile(
        ctx,
        padX,
        cursorY,
        contentW,
        tileH,
        telemetryItems[0].label,
        telemetryItems[0].value,
        telemetryItems[0].color,
        spec
      );
      cursorY += tileH + (isStory ? 20 : 14);
    } else {
      const tileW = (contentW - tileGap) / 2;
      const rows = Math.ceil(telemetryItems.length / 2);
      telemetryItems.forEach((item, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const isLastOdd = telemetryItems.length % 2 === 1 && idx === telemetryItems.length - 1;
        const tx = padX + col * (tileW + tileGap);
        const ty = cursorY + row * (tileH + tileGap);
        drawAthleticBentoTile(
          ctx,
          tx,
          ty,
          isLastOdd ? contentW : tileW,
          tileH,
          item.label,
          item.value,
          item.color,
          spec
        );
      });
      cursorY += rows * tileH + Math.max(0, rows - 1) * tileGap + (isStory ? 20 : 14);
    }
  }

  // 5. Tasks Checklist / Privacy Bars Card
  const footerTop = height - 116;
  const tasksAvailH = footerTop - cursorY;
  const shouldRenderTasksCard = (payload.totalCount > 0 || telemetryItems.length === 0) && tasksAvailH >= 140;

  if (shouldRenderTasksCard) {
    fillRoundedRect(ctx, padX, cursorY, contentW, tasksAvailH, 26, spec.cardBg, spec.cardBorder, 1.5);

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `800 19px ${FONT_STACK}`;
    ctx.fillStyle = spec.textMuted;
    ctx.fillText(
      options.showGoalTitles ? 'TAREAS DEL DÍA' : 'RESUMEN PRIVADO DEL DÍA',
      innerPadX,
      cursorY + 22
    );

    if (payload.totalCount === 0) {
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = `600 24px ${FONT_STACK}`;
      ctx.fillStyle = spec.textSecondary;
      ctx.fillText('Sin tareas configuradas para este día', width / 2, cursorY + tasksAvailH / 2 + 12);
    } else if (!options.showGoalTitles) {
      const centerY = cursorY + tasksAvailH / 2 + 12;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = `800 32px ${FONT_STACK}`;
      ctx.fillStyle = spec.textPrimary;
      ctx.fillText(`${payload.completedCount} de ${payload.totalCount} completadas`, width / 2, centerY - 18);

      const barW = Math.min(520, innerW);
      const barX = width / 2 - barW / 2;
      fillRoundedRect(ctx, barX, centerY + 18, barW, 14, 7, spec.track);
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
      const listTop = cursorY + 60;
      const listBottom = cursorY + tasksAvailH - 20;
      const rowGap = isStory ? 12 : 9;
      const targetRowH = isStory ? 70 : 54;
      const maxFit = Math.max(1, Math.floor((listBottom - listTop + rowGap) / (targetRowH + rowGap)));
      const hasMore = payload.items.length > maxFit;
      const visibleCount = hasMore ? Math.max(1, maxFit - 1) : payload.items.length;
      const visibleItems = payload.items.slice(0, visibleCount);
      const rowH = Math.min(
        targetRowH,
        Math.floor(
          (listBottom - listTop - rowGap * Math.max(0, visibleCount - 1 + (hasMore ? 1 : 0))) /
            Math.max(1, visibleCount + (hasMore ? 1 : 0))
        )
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
          item.completed ? spec.rowCompletedBg : spec.rowBg,
          item.completed ? spec.rowCompletedBorder : spec.cardBorder,
          1.2
        );
        drawCheckIcon(ctx, innerPadX + 28, ry + rowH / 2, 15, item.completed, spec);

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.font = `700 ${isStory ? 22 : 19}px ${FONT_STACK}`;
        ctx.fillStyle = item.completed ? spec.textPrimary : spec.textSecondary;

        let rightReserve = 24;
        if (item.progressText) {
          ctx.font = `700 18px ${FONT_STACK}`;
          rightReserve = ctx.measureText(item.progressText).width + 40;
        }

        ctx.font = `700 ${isStory ? 22 : 19}px ${FONT_STACK}`;
        const maxTitleW = innerW - 60 - rightReserve;
        ctx.fillText(truncateText(ctx, item.title, maxTitleW), innerPadX + 58, ry + rowH / 2 + 1);

        if (item.progressText) {
          ctx.textAlign = 'right';
          ctx.font = `700 18px ${FONT_STACK}`;
          ctx.fillStyle = item.completed ? spec.success : spec.primary;
          ctx.fillText(item.progressText, innerPadX + innerW - 20, ry + rowH / 2 + 1);
        }
      });

      if (hasMore) {
        const extra = payload.items.length - visibleCount;
        const moreY = listTop + visibleCount * (rowH + rowGap) + rowH / 2;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = `700 19px ${FONT_STACK}`;
        ctx.fillStyle = spec.textMuted;
        ctx.fillText(`+ ${extra} tarea${extra === 1 ? '' : 's'} más`, width / 2, moreY);
      }
    }
  }

  drawFooter(ctx, width, height, padX, payload.handle, spec);
  return canvas;
}

function getGridCellColor(status: ChallengeGridStatus, spec: ShareThemeSpec): string {
  switch (status) {
    case 'success':
      return spec.success;
    case 'current':
      return spec.primary;
    case 'fail':
      return spec.gridFail;
    case 'rest':
      return spec.info;
    case 'pending':
      return spec.gridPending;
    case 'future':
    default:
      return spec.gridFuture;
  }
}

export function renderWeeklyShareCard(
  canvas: HTMLCanvasElement,
  payload: WeeklySharePayload,
  options: {
    format: ShareCardFormat;
    theme: ShareCardTheme;
    themeSpec?: ShareThemeSpec;
    accentHex?: string;
    accentGradient?: [string, string];
  }
): HTMLCanvasElement {
  const { width, height } = getCanvasDimensions(options.format);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const spec = resolveSpec(options.theme, options.themeSpec, options.accentHex, options.accentGradient);
  const accent = payload.consistencyPercent >= 85 ? spec.success : spec.primary;
  const accentSoft = payload.consistencyPercent >= 85 ? spec.successSoft : spec.primarySoft;
  const isStory = options.format === 'story';
  const padX = 64;
  const contentW = width - padX * 2;

  drawAtmosphericBackground(ctx, width, height, spec);
  drawCardFinishFrame(ctx, width, height, payload.gamification?.cardFinish, spec);

  // 1. Header
  let cursorY = isStory ? 72 : 50;
  drawTopHeader(
    ctx,
    width,
    padX,
    cursorY,
    spec,
    `SEMANA ${payload.weekNumber} · ${payload.difficultyLabel.toUpperCase()}`,
    payload.handle
  );

  // 2. Pro Athlete Weekly Recap Hero
  cursorY += isStory ? 66 : 48;
  const heroH = isStory ? 228 : 186;

  // Left: SEMANA XX + Date range + Status pill + Streak pill
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 20px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.fillText(payload.dateRangeLabel.toUpperCase(), padX, cursorY + 4);

  const weekFontSize = isStory ? 84 : 68;
  const weekY = cursorY + (isStory ? 34 : 30);
  ctx.font = `900 ${weekFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = spec.textPrimary;
  ctx.fillText(`SEMANA ${payload.weekNumber}`, padX - 4, weekY);

  const badgesY = weekY + weekFontSize + (isStory ? 18 : 14);
  const statusRes = drawCompactBadge(
    ctx,
    padX,
    badgesY,
    payload.statusLabel,
    accentSoft,
    accent,
    accent,
    isStory ? 20 : 18,
    20,
    10
  );

  const streakText = `RACHA ${payload.streak}D`;
  ctx.font = `800 ${isStory ? 20 : 18}px ${FONT_STACK}`;
  const streakW = ctx.measureText(streakText).width + 58;
  const streakX = padX + statusRes.width + 14;
  fillRoundedRect(
    ctx,
    streakX,
    badgesY,
    streakW,
    statusRes.height,
    statusRes.height / 2,
    spec.warningSoft,
    spec.warning,
    1.5
  );
  drawFlameIcon(ctx, streakX + 24, badgesY + statusRes.height / 2, 20, spec.warning);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = spec.textPrimary;
  ctx.fillText(streakText, streakX + 42, badgesY + statusRes.height / 2 + 1);

  // Right: Oversized Consistency % + X/7 DÍAS bar
  const pctFontSize = isStory ? 112 : 90;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `900 ${pctFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = accent;
  ctx.fillText(`${payload.consistencyPercent}%`, width - padX, cursorY + 4);

  const barW = 240;
  const barX = width - padX - barW;
  const barY = cursorY + pctFontSize + (isStory ? 16 : 12);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.font = `800 18px ${FONT_STACK}`;
  ctx.fillStyle = spec.textSecondary;
  ctx.fillText(`${payload.completedDaysCount}/${payload.elapsedDaysCount} DÍAS`, width - padX, barY - 6);

  fillRoundedRect(ctx, barX, barY, barW, 12, 6, spec.track);
  const daysRatio = payload.elapsedDaysCount > 0 ? payload.completedDaysCount / payload.elapsedDaysCount : 0;
  if (daysRatio > 0) {
    fillRoundedRect(ctx, barX, barY, Math.max(12, barW * Math.min(1, daysRatio)), 12, 6, accent);
  }

  cursorY += heroH + (isStory ? 20 : 14);
  cursorY += drawGamifiedShowcaseStrip(ctx, padX, cursorY, contentW, payload.gamification, spec);

  // 3. 7-Day Performance Bar Chart
  const chartCardH = isStory ? 440 : 316;
  fillRoundedRect(ctx, padX, cursorY, contentW, chartCardH, 28, spec.cardBg, spec.cardBorder, 1.5);
  const innerPadX = padX + 30;
  const innerW = contentW - 60;

  const hasWorkoutBars = Boolean(payload.workoutSummary && payload.workoutSummary.totalMinutes > 0);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 19px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.fillText(
    hasWorkoutBars ? 'RENDIMIENTO DIARIO · MINUTOS DE ENTRENO' : 'RENDIMIENTO SEMANAL (L - D)',
    innerPadX,
    cursorY + 24
  );

  if (hasWorkoutBars && payload.workoutSummary) {
    ctx.textAlign = 'right';
    ctx.fillStyle = spec.primary;
    ctx.fillText(`${payload.workoutSummary.totalMinutes} MIN TOTAL`, innerPadX + innerW, cursorY + 24);
  }

  const barGap = 16;
  const colW = (innerW - barGap * 6) / 7;
  const chartTop = cursorY + 78;
  const chartBottom = cursorY + chartCardH - 94;
  const maxBarH = chartBottom - chartTop;
  const maxMinutes = Math.max(45, ...payload.days.map((d) => d.workoutMinutes));

  payload.days.slice(0, 7).forEach((day, idx) => {
    const bx = innerPadX + idx * (colW + barGap);
    const isOk = day.status === 'success';
    const isCur = day.isTargetDay;
    const isFail = day.status === 'fail';
    const isFuture = day.status === 'future';

    if (hasWorkoutBars) {
      fillRoundedRect(ctx, bx, chartTop, colW, maxBarH, 16, spec.rowBg, spec.cardBorder, 1);
      if (day.workoutMinutes > 0) {
        const barH = Math.max(28, Math.round((day.workoutMinutes / maxMinutes) * maxBarH));
        const by = chartBottom - barH;
        const barColor = isOk ? spec.success : isCur ? spec.primary : spec.secondary;
        fillRoundedRect(ctx, bx, by, colW, barH, 16, barColor);

        ctx.textBaseline = 'bottom';
        ctx.textAlign = 'center';
        ctx.font = `800 18px ${FONT_STACK}`;
        ctx.fillStyle = spec.textPrimary;
        ctx.fillText(`${day.workoutMinutes}m`, bx + colW / 2, Math.max(chartTop + 24, by - 6));
      }
    } else {
      const bg = isOk
        ? spec.successSoft
        : isCur
          ? spec.primarySoft
          : isFail
            ? spec.dangerSoft
            : isFuture
              ? spec.rowBg
              : spec.pillBg;
      const border = isOk
        ? spec.success
        : isCur
          ? spec.primary
          : isFail
            ? spec.danger
            : spec.cardBorder;
      fillRoundedRect(ctx, bx, chartTop, colW, maxBarH, 18, bg, border, isCur ? 2 : 1.2);
      if (isOk) {
        drawSmallCheck(ctx, bx + colW / 2, chartTop + maxBarH / 2, 32, spec.success);
      } else if (isFail) {
        drawSmallCross(ctx, bx + colW / 2, chartTop + maxBarH / 2, 26, spec.danger);
      } else {
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.font = `800 21px ${FONT_STACK}`;
        ctx.fillStyle = isCur ? spec.primary : spec.textMuted;
        ctx.fillText(`D${day.dayNumber}`, bx + colW / 2, chartTop + maxBarH / 2);
      }
    }

    // Status mini-pill below column
    const iconY = chartBottom + 24;
    if (isOk) {
      drawSmallCheck(ctx, bx + colW / 2, iconY, 18, spec.success);
    } else if (isFail) {
      drawSmallCross(ctx, bx + colW / 2, iconY, 16, spec.danger);
    } else if (isCur) {
      ctx.beginPath();
      ctx.arc(bx + colW / 2, iconY, 6, 0, Math.PI * 2);
      ctx.fillStyle = spec.primary;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(bx + colW / 2, iconY, 4, 0, Math.PI * 2);
      ctx.fillStyle = spec.textMuted;
      ctx.fill();
    }

    // Weekday label below status icon
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.fillStyle = isCur ? spec.primary : isOk ? spec.textPrimary : spec.textMuted;
    ctx.fillText(day.weekdayLabel.toUpperCase(), bx + colW / 2, chartBottom + 44);
  });

  cursorY += chartCardH + (isStory ? 22 : 16);

  // 4. 2x2 Telemetry Grid
  const telemetry: Array<{ label: string; value: string; color: string }> = [];
  if (payload.workoutSummary) {
    const w = payload.workoutSummary;
    const parts = [`${w.totalMinutes} min`, `${w.sessionsCount} ses.`];
    if (w.caloriesBurned > 0) parts.push(`${w.caloriesBurned} kcal`);
    telemetry.push({ label: 'Entrenos', value: parts.join(' · '), color: spec.primary });
  }
  if (payload.stepsSummary) {
    telemetry.push({
      label: 'Pasos semanales',
      value: `${payload.stepsSummary.avgSteps.toLocaleString('es-ES')}/día`,
      color: spec.info,
    });
  }
  if (payload.nutritionSummary) {
    const parts: string[] = [];
    if (payload.nutritionSummary.avgProteinG > 0) parts.push(`${payload.nutritionSummary.avgProteinG}g prot`);
    if (payload.nutritionSummary.avgCalories > 0) parts.push(`${payload.nutritionSummary.avgCalories} kcal`);
    if (parts.length > 0) {
      telemetry.push({ label: 'Nutrición prom.', value: parts.join(' · '), color: spec.warning });
    }
  }
  if (payload.fastingSummary || payload.weeklyGoals) {
    if (payload.fastingSummary && payload.weeklyGoals) {
      telemetry.push({
        label: 'Ayuno & Metas',
        value: `${payload.fastingSummary.avgHours}h · ${payload.weeklyGoals.completed}/${payload.weeklyGoals.total}`,
        color: spec.success,
      });
    } else if (payload.fastingSummary) {
      telemetry.push({
        label: 'Ayuno semanal',
        value: `Prom. ${payload.fastingSummary.avgHours}h (${payload.fastingSummary.completedCount}x)`,
        color: spec.accent,
      });
    } else if (payload.weeklyGoals) {
      telemetry.push({
        label: 'Metas semanales',
        value: `${payload.weeklyGoals.completed}/${payload.weeklyGoals.total} cumplidas`,
        color: spec.success,
      });
    }
  }

  if (telemetry.length > 0) {
    const footerTop = height - 116;
    const availH = footerTop - cursorY;
    const tileGap = 14;
    const rows = Math.ceil(telemetry.length / 2);
    const maxTileH = isStory ? 136 : 96;
    const tileH = Math.min(maxTileH, Math.max(76, (availH - (rows - 1) * tileGap) / rows));
    const tileW = (contentW - tileGap) / 2;

    telemetry.slice(0, 4).forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const isLastOdd = telemetry.length % 2 === 1 && idx === telemetry.length - 1;
      const tx = padX + col * (tileW + tileGap);
      const ty = cursorY + row * (tileH + tileGap);
      if (ty + tileH <= footerTop) {
        drawAthleticBentoTile(
          ctx,
          tx,
          ty,
          isLastOdd ? contentW : tileW,
          tileH,
          item.label,
          item.value,
          item.color,
          spec
        );
      }
    });
  }

  drawFooter(ctx, width, height, padX, payload.handle, spec);
  return canvas;
}

export function renderChallengeShareCard(
  canvas: HTMLCanvasElement,
  payload: ChallengeSharePayload,
  options: {
    format: ShareCardFormat;
    theme: ShareCardTheme;
    themeSpec?: ShareThemeSpec;
    accentHex?: string;
    accentGradient?: [string, string];
  }
): HTMLCanvasElement {
  const { width, height } = getCanvasDimensions(options.format);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const spec = resolveSpec(options.theme, options.themeSpec, options.accentHex, options.accentGradient);
  const isCompleted = payload.outcome === 'completed' || payload.progressPercent === 100;
  const isFailed = payload.outcome === 'failed';
  const accent = isCompleted ? spec.success : isFailed ? spec.danger : spec.primary;
  const accentSoft = isCompleted ? spec.successSoft : isFailed ? spec.dangerSoft : spec.primarySoft;
  const isStory = options.format === 'story';
  const padX = 64;
  const contentW = width - padX * 2;

  drawAtmosphericBackground(ctx, width, height, spec);
  drawCardFinishFrame(ctx, width, height, payload.gamification?.cardFinish, spec);

  // 1. Header
  let cursorY = isStory ? 72 : 50;
  drawTopHeader(
    ctx,
    width,
    padX,
    cursorY,
    spec,
    `PLAN ${payload.difficultyLabel.toUpperCase()}`,
    payload.handle
  );

  // 2. Championship Hero
  cursorY += isStory ? 66 : 48;
  const heroTitle = isCompleted
    ? `${payload.totalDays} / ${payload.totalDays} COMPLETADO`
    : isFailed
      ? `DÍA ${payload.currentDay} / ${payload.totalDays} · NO COMPLETADO`
      : `DÍA ${payload.currentDay} / ${payload.totalDays}`;

  // Status badge pill (EN CURSO / RETO COMPLETADO / RETO NO COMPLETADO)
  const statusPillRes = drawCompactBadge(
    ctx,
    padX,
    cursorY,
    payload.statusBadgeLabel,
    accentSoft,
    accent,
    accent,
    isStory ? 20 : 18,
    20,
    9
  );

  if (payload.challengeLabel) {
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 19px ${FONT_STACK}`;
    ctx.fillStyle = spec.textMuted;
    ctx.fillText(
      truncateText(ctx, payload.challengeLabel, contentW - statusPillRes.width - 220),
      padX + statusPillRes.width + 16,
      cursorY + statusPillRes.height / 2 + 1
    );
  }

  // Right-side streak flame pill
  const streakText = `RACHA ${payload.streak}D`;
  ctx.font = `800 19px ${FONT_STACK}`;
  const streakW = ctx.measureText(streakText).width + 56;
  const streakPillX = width - padX - streakW;
  fillRoundedRect(
    ctx,
    streakPillX,
    cursorY,
    streakW,
    statusPillRes.height,
    statusPillRes.height / 2,
    spec.warningSoft,
    spec.warning,
    1.5
  );
  drawFlameIcon(ctx, streakPillX + 24, cursorY + statusPillRes.height / 2, 20, spec.warning);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = spec.textPrimary;
  ctx.fillText(streakText, streakPillX + 42, cursorY + statusPillRes.height / 2 + 1);

  // Hero Headline
  cursorY += statusPillRes.height + (isStory ? 22 : 14);
  const maxHeroFont = isStory ? (isFailed ? 56 : isCompleted ? 68 : 96) : isFailed ? 46 : isCompleted ? 56 : 76;
  ctx.font = `900 ${maxHeroFont}px ${FONT_STACK}`;
  ctx.fillStyle = spec.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(truncateText(ctx, heroTitle, contentW), padX - 4, cursorY);

  cursorY += maxHeroFont + (isStory ? 14 : 10);
  drawCompactBadge(
    ctx,
    padX,
    cursorY,
    `${payload.progressPercent}% COMPLETADO · ${payload.completedDaysCount} DÍAS CERRADOS`,
    accentSoft,
    accent,
    accent,
    isStory ? 20 : 18,
    20,
    9
  );

  cursorY += isStory ? 64 : 52;
  cursorY += drawGamifiedShowcaseStrip(ctx, padX, cursorY, contentW, payload.gamification, spec);

  // 3. Championship 25x3 Matrix (25 columns x 3 rows = 75 cells)
  const matrixH = isStory ? 356 : 254;
  fillRoundedRect(ctx, padX, cursorY, contentW, matrixH, 28, spec.cardBg, spec.cardBorder, 1.5);
  const innerPadX = padX + 28;
  const innerW = contentW - 56;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.font = `800 19px ${FONT_STACK}`;
  ctx.fillStyle = spec.textMuted;
  ctx.fillText('MATRIZ CAMPAÑA 75 DÍAS (25 × 3)', innerPadX, cursorY + 22);

  const cols = 25;
  const rows = 3;
  const gridTop = cursorY + 64;
  const gridBottom = cursorY + matrixH - 58;
  const availH = Math.max(96, gridBottom - gridTop);
  const cellGapX = 8;
  const cellGapY = isStory ? 12 : 9;
  const cellW = (innerW - cellGapX * (cols - 1)) / cols;
  const cellH = Math.min((availH - cellGapY * (rows - 1)) / rows, isStory ? 54 : 38);
  const totalGridH = rows * cellH + (rows - 1) * cellGapY;
  const gridY = gridTop + (availH - totalGridH) / 2;

  payload.dayGrid.slice(0, 75).forEach((status, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const cx = innerPadX + c * (cellW + cellGapX);
    const cy = gridY + r * (cellH + cellGapY);
    const cellColor = getGridCellColor(status, spec);

    ctx.save();
    if (status === 'current') {
      ctx.shadowColor = hexToRgba(spec.primary, 0.85, spec.primary);
      ctx.shadowBlur = 12;
    }
    fillRoundedRect(ctx, cx, cy, cellW, cellH, isStory ? 8 : 6, cellColor);
    ctx.restore();
  });

  // Matrix Legend
  const legendY = cursorY + matrixH - 32;
  const legend = [
    { label: 'Completado', color: spec.success },
    { label: 'Actual', color: spec.primary },
    { label: 'Pendiente', color: spec.gridPending },
    { label: 'Fallido', color: spec.gridFail },
    { label: 'Restante', color: spec.gridFuture },
  ];
  let lx = innerPadX;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `600 17px ${FONT_STACK}`;
  legend.forEach((item) => {
    fillRoundedRect(ctx, lx, legendY - 7, 14, 14, 4, item.color);
    ctx.fillStyle = spec.textMuted;
    ctx.fillText(item.label, lx + 20, legendY);
    lx += ctx.measureText(item.label).width + 42;
  });

  cursorY += matrixH + (isStory ? 22 : 16);

  // 4. Primary 3-col KPI Row
  const kpiH = isStory ? 126 : 98;
  const kpiGap = 14;
  const kpiW = (contentW - kpiGap * 2) / 3;
  const kpis = [
    { label: 'CONSISTENCIA', value: `${payload.consistencyPercent}%`, color: spec.success },
    { label: 'RACHA ACTUAL', value: `${payload.streak} d`, color: spec.warning },
    { label: 'PUNTOS', value: payload.points.toLocaleString('es-ES'), color: spec.primary },
  ];

  kpis.forEach((kpi, idx) => {
    const kx = padX + idx * (kpiW + kpiGap);
    fillRoundedRect(ctx, kx, cursorY, kpiW, kpiH, 22, spec.cardBg, spec.cardBorder, 1.5);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.font = `800 17px ${FONT_STACK}`;
    ctx.fillStyle = spec.textMuted;
    ctx.fillText(kpi.label, kx + 22, cursorY + (isStory ? 22 : 16));

    ctx.font = `900 ${isStory ? 44 : 34}px ${FONT_STACK}`;
    ctx.fillStyle = kpi.color;
    ctx.fillText(truncateText(ctx, kpi.value, kpiW - 44), kx + 22, cursorY + (isStory ? 54 : 42));
  });

  cursorY += kpiH + (isStory ? 18 : 14);

  // 5. Athletic Campaign Stat Tiles (Entrenos, Pasos, Delta peso, Logros/XP, Metas)
  const campaignTiles: Array<{ label: string; value: string; color: string }> = [];
  if (payload.totalWorkoutMinutes > 0 || payload.totalWorkoutsCount > 0) {
    campaignTiles.push({
      label: 'Entrenos acumulados',
      value: `${payload.totalWorkoutMinutes} min · ${payload.totalWorkoutsCount} ses.`,
      color: spec.primary,
    });
  }
  if (payload.totalSteps > 0) {
    campaignTiles.push({
      label: 'Pasos acumulados',
      value: `${payload.totalSteps.toLocaleString('es-ES')}`,
      color: spec.info,
    });
  }
  if (payload.weightDeltaKg !== null) {
    const sign = payload.weightDeltaKg > 0 ? '+' : '';
    campaignTiles.push({
      label: 'Delta peso',
      value: `${sign}${payload.weightDeltaKg} kg`,
      color: spec.accent,
    });
  }
  if (payload.unlockedAchievementsCount !== null) {
    campaignTiles.push({
      label: 'Logros / XP',
      value: `${payload.unlockedAchievementsCount} logros · ${payload.points.toLocaleString('es-ES')} pts`,
      color: spec.warning,
    });
  } else if (payload.weeklySummary || payload.monthlySummary) {
    const parts: string[] = [];
    if (payload.weeklySummary) parts.push(`Sem ${payload.weeklySummary.completed}/${payload.weeklySummary.total}`);
    if (payload.monthlySummary) parts.push(`Mes ${payload.monthlySummary.completed}/${payload.monthlySummary.total}`);
    campaignTiles.push({
      label: 'Metas de período',
      value: parts.join(' · '),
      color: spec.success,
    });
  }

  if (campaignTiles.length > 0) {
    const footerTop = height - 116;
    const availH = footerTop - cursorY;
    const tileGap = 14;
    const rows = Math.ceil(campaignTiles.length / 2);
    const maxTileH = isStory ? 120 : 88;
    const tileH = Math.min(maxTileH, Math.max(72, (availH - (rows - 1) * tileGap) / rows));
    const tileW = (contentW - tileGap) / 2;

    campaignTiles.slice(0, 4).forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const isLastOdd = campaignTiles.length % 2 === 1 && idx === campaignTiles.length - 1;
      const tx = padX + col * (tileW + tileGap);
      const ty = cursorY + row * (tileH + tileGap);
      if (ty + tileH <= footerTop) {
        drawAthleticBentoTile(
          ctx,
          tx,
          ty,
          isLastOdd ? contentW : tileW,
          tileH,
          item.label,
          item.value,
          item.color,
          spec
        );
      }
    });
  }

  drawFooter(ctx, width, height, padX, payload.handle, spec);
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
    ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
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
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 11);
    ctx.lineTo(cx + 8, cy - 11);
    ctx.lineTo(cx + 6, cy + 1);
    ctx.quadraticCurveTo(cx, cy + 6, cx - 6, cy + 1);
    ctx.closePath();
    ctx.stroke();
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

export async function renderProfileShareCard(
  canvas: HTMLCanvasElement,
  payload: ProfileSharePayload,
  options: {
    format: ShareCardFormat;
    theme: ShareCardTheme;
    themeSpec?: ShareThemeSpec;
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

  const spec = resolveSpec(options.theme, options.themeSpec, options.accentHex, options.accentGradient);
  const isDark = spec.mode === 'dark';
  const isStory = options.format === 'story';
  const padX = isStory ? 72 : 68;
  const contentW = width - padX * 2;

  const cosmetics = payload.cosmetics;
  const cardFinish = cosmetics?.cardFinish ?? 'matte';
  const avatarFrame = cosmetics?.avatarFrame ?? 'neon-ring';

  drawAtmosphericBackground(ctx, width, height, spec);
  drawCardFinishFrame(ctx, width, height, cardFinish, spec);

  // 1. Top Header
  let cursorY = isStory ? 76 : 52;
  ctx.save();
  fillRoundedRect(ctx, padX, cursorY + 4, 8, 26, 4, spec.primary);

  ctx.font = `900 22px ${FONT_STACK}`;
  ctx.fillStyle = spec.primary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('PERFIL DE ATLETA', padX + 20, cursorY + 4);

  const levelText = `★  NIVEL ${payload.level}`;
  ctx.font = `800 21px ${FONT_STACK}`;
  const levelW = ctx.measureText(levelText).width + 52;
  drawBadge(
    ctx,
    width - padX - levelW,
    cursorY - 6,
    levelText,
    spec.primarySoft,
    spec.primary,
    spec.primary,
    21
  );
  ctx.restore();

  // 2. Hero Profile Passport Card
  cursorY += isStory ? 60 : 46;
  const bannerH = isStory ? 300 : 210;
  const avatarR = isStory ? 84 : 68;
  const innerPadX = padX + 42;
  const innerW = contentW - 84;

  const quoteFontSize = isStory ? 26 : 23;
  const quoteLineH = isStory ? 36 : 32;
  let quoteLines: string[] = [];
  if (payload.quote) {
    ctx.font = `italic 500 ${quoteFontSize}px ${FONT_STACK}`;
    quoteLines = wrapText(ctx, payload.quote, innerW - 72, 3);
  }
  const hasQuote = quoteLines.length > 0;
  const featuredPins = cosmetics?.featuredPins ?? [];
  const hasPins = featuredPins.length > 0;
  const pinsRowH = hasPins ? (isStory ? 44 : 40) : 0;
  const quoteBoxH = hasQuote ? quoteLines.length * quoteLineH + (isStory ? 42 : 34) : 0;
  const identityBandH = avatarR + (isStory ? 28 : 20);
  const heroBottomPad = hasQuote ? (isStory ? 30 : 22) : (isStory ? 26 : 20);
  const quoteTopGap = hasQuote ? (isStory ? 22 : 16) : 0;
  const heroCardH = bannerH + identityBandH + pinsRowH + quoteTopGap + quoteBoxH + heroBottomPad;

  fillElevatedCard(
    ctx,
    padX,
    cursorY,
    contentW,
    heroCardH,
    36,
    spec.cardBg,
    spec.cardBorder,
    isDark,
    1.5
  );

  // Banner clipped cleanly to top of hero card with theme-surface fade
  ctx.save();
  roundedRectPath(ctx, padX, cursorY, contentW, heroCardH, 36);
  ctx.clip();

  if (bannerImg) {
    drawCoverImage(ctx, bannerImg, padX, cursorY, contentW, bannerH);
    const scrim = ctx.createLinearGradient(0, cursorY, 0, cursorY + bannerH);
    scrim.addColorStop(0, hexToRgba(spec.bgBase, 0.18, 'rgba(0,0,0,0.18)'));
    scrim.addColorStop(0.55, hexToRgba(spec.bgBase, 0.12, 'rgba(0,0,0,0.12)'));
    scrim.addColorStop(1, hexToRgba(spec.bgBase, isDark ? 0.72 : 0.45, spec.bgBase));
    ctx.fillStyle = scrim;
    ctx.fillRect(padX, cursorY, contentW, bannerH);
  } else {
    const grad = ctx.createLinearGradient(padX, cursorY, padX + contentW, cursorY + bannerH);
    grad.addColorStop(0, spec.primarySoft);
    grad.addColorStop(0.55, spec.cardBgElevated);
    grad.addColorStop(1, spec.secondarySoft);
    ctx.fillStyle = grad;
    ctx.fillRect(padX, cursorY, contentW, bannerH);
  }
  ctx.restore();

  // "Miembro desde" pill inside top-right of banner
  if (payload.memberSince) {
    const memberText = `Miembro desde ${payload.memberSince}`;
    ctx.font = `600 19px ${FONT_STACK}`;
    const mW = ctx.measureText(memberText).width + 42;
    const mH = 40;
    const badgeX = padX + contentW - 24 - mW;
    const badgeY = cursorY + 22;
    fillRoundedRect(
      ctx,
      badgeX,
      badgeY,
      mW,
      mH,
      mH / 2,
      spec.pillBg,
      spec.pillBorder,
      1.5
    );
    ctx.fillStyle = bannerImg ? spec.onPrimary : spec.textPrimary;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(memberText, badgeX + mW / 2, badgeY + mH / 2 + 1);
  }

  // Avatar overlapping bottom-left of banner
  const avatarCx = innerPadX + avatarR;
  const avatarCy = cursorY + bannerH;

  ctx.save();
  ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 8, 0, Math.PI * 2);
  ctx.fillStyle = spec.cardBgElevated;
  ctx.fill();
  ctx.restore();

  ctx.save();
  if (avatarFrame === 'elite-crown') {
    const grad = ctx.createLinearGradient(avatarCx - avatarR, avatarCy - avatarR, avatarCx + avatarR, avatarCy + avatarR);
    grad.addColorStop(0, '#FDE047');
    grad.addColorStop(0.5, spec.warning);
    grad.addColorStop(1, spec.accent);
    ctx.shadowColor = hexToRgba(spec.warning, 0.5, spec.warningSoft);
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (avatarFrame === 'pro-pulse') {
    const grad = ctx.createLinearGradient(avatarCx - avatarR, avatarCy - avatarR, avatarCx + avatarR, avatarCy + avatarR);
    grad.addColorStop(0, spec.info);
    grad.addColorStop(1, spec.secondary);
    ctx.shadowColor = hexToRgba(spec.info, 0.45, spec.secondarySoft);
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (avatarFrame === 'laurel-75') {
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 4, 0, Math.PI * 2);
    ctx.strokeStyle = spec.success;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 10, 0, Math.PI * 2);
    ctx.strokeStyle = spec.warning;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (avatarFrame === 'conic-aura') {
    const grad = ctx.createLinearGradient(avatarCx - avatarR, avatarCy - avatarR, avatarCx + avatarR, avatarCy + avatarR);
    grad.addColorStop(0, spec.primary);
    grad.addColorStop(0.5, spec.warning);
    grad.addColorStop(1, spec.success);
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else if (avatarFrame === 'ember-pulse') {
    const grad = ctx.createLinearGradient(avatarCx - avatarR, avatarCy - avatarR, avatarCx + avatarR, avatarCy + avatarR);
    grad.addColorStop(0, spec.warning);
    grad.addColorStop(1, spec.danger);
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 4, 0, Math.PI * 2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (avatarFrame === 'gold-crest') {
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 4, 0, Math.PI * 2);
    ctx.strokeStyle = spec.warning;
    ctx.lineWidth = 5;
    ctx.stroke();
  } else if (avatarFrame === 'neon-ring') {
    ctx.shadowColor = hexToRgba(spec.primary, 0.45, spec.primarySoft);
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = spec.primary;
    ctx.lineWidth = 4;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR + 3, 0, Math.PI * 2);
    ctx.strokeStyle = spec.cardBorder;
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
    ctx.fillStyle = spec.primarySoft;
    ctx.fillRect(avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
    ctx.font = `800 ${Math.round(avatarR * 0.82)}px ${FONT_STACK}`;
    ctx.fillStyle = spec.primary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(payload.initial, avatarCx, avatarCy + 3);
  }
  ctx.restore();

  // Identity: Name, Handle, Rank Badge
  const idX = avatarCx + avatarR + 28;
  const idMaxW = padX + contentW - 40 - idX;
  const nameFontSize = isStory ? 46 : 40;
  const nameY = cursorY + bannerH + (payload.handle ? (isStory ? 12 : 8) : (isStory ? 26 : 18));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `800 ${nameFontSize}px ${FONT_STACK}`;
  ctx.fillStyle = spec.textPrimary;
  ctx.fillText(truncateText(ctx, payload.name, idMaxW), idX, nameY);

  if (payload.handle) {
    ctx.font = `600 ${isStory ? 25 : 22}px ${FONT_STACK}`;
    ctx.fillStyle = spec.textMuted;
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
        spec.warningSoft,
        spec.warning,
        1.2
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = spec.warning;
      ctx.fillText(
        truncateText(ctx, equippedTitle.toUpperCase(), badgeW - 16),
        titleStartX + badgeW / 2,
        titleY + badgeH / 2 + 1
      );
    }
  }

  if (hasPins) {
    const pinsY = cursorY + bannerH + identityBandH + 2;
    drawPinChips(ctx, innerPadX, pinsY, innerW, featuredPins, spec);
  }

  // Editorial Dynamic-Height Quote Block
  if (hasQuote) {
    const qY = cursorY + bannerH + identityBandH + pinsRowH + quoteTopGap;
    const quoteBg = spec.primarySoft;
    const quoteBorder = hexToRgba(spec.primary, isDark ? 0.28 : 0.2, spec.cardBorder);
    fillRoundedRect(ctx, innerPadX, qY, innerW, quoteBoxH, 22, quoteBg, quoteBorder, 1.5);
    fillRoundedRect(ctx, innerPadX + 14, qY + 14, 6, quoteBoxH - 28, 3, spec.primary);

    ctx.save();
    ctx.font = `800 ${isStory ? 64 : 54}px Georgia, serif`;
    ctx.fillStyle = hexToRgba(spec.primary, isDark ? 0.25 : 0.16, spec.primarySoft);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('”', innerPadX + innerW - 22, qY + 6);
    ctx.restore();

    ctx.font = `italic 500 ${quoteFontSize}px ${FONT_STACK}`;
    ctx.fillStyle = spec.textSecondary;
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

  cursorY += heroCardH + (isStory ? 28 : 20);

  // 3. FIXED 75-Day Challenge Anchor Block (adapts to BOTH light & dark mode + active ShareThemeSpec)
  const challengeCardH = payload.isChallengeActive
    ? isStory
      ? 290
      : 214
    : isStory
      ? 148
      : 118;

  const anchorGrad = ctx.createLinearGradient(padX, cursorY, padX + contentW, cursorY + challengeCardH);
  anchorGrad.addColorStop(0, spec.cardBgElevated);
  anchorGrad.addColorStop(1, spec.cardBg);

  const anchorBorder = hexToRgba(spec.primary, isDark ? 0.42 : 0.3, spec.cardBorder);

  fillElevatedCard(
    ctx,
    padX,
    cursorY,
    contentW,
    challengeCardH,
    32,
    anchorGrad,
    anchorBorder,
    isDark,
    1.5
  );

  // Ambient theme glow inside anchor card
  ctx.save();
  roundedRectPath(ctx, padX, cursorY, contentW, challengeCardH, 32);
  ctx.clip();
  const cardGlow = ctx.createRadialGradient(
    padX + contentW * 0.88,
    cursorY + challengeCardH * 0.2,
    10,
    padX + contentW * 0.88,
    cursorY + challengeCardH * 0.2,
    contentW * 0.52
  );
  cardGlow.addColorStop(0, hexToRgba(spec.primary, isDark ? 0.26 : 0.12, spec.primarySoft));
  cardGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = cardGlow;
  ctx.fillRect(padX, cursorY, contentW, challengeCardH);
  ctx.restore();

  const chInnerX = padX + 38;
  const chInnerW = contentW - 76;

  if (payload.isChallengeActive) {
    const pct = Math.round((payload.currentDay / payload.totalDays) * 100);

    const topRowY = cursorY + (isStory ? 34 : 26);
    ctx.beginPath();
    ctx.arc(chInnerX + 6, topRowY + 11, 6, 0, Math.PI * 2);
    ctx.fillStyle = spec.primary;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.fillStyle = spec.primary;
    ctx.fillText(
      `DESAFÍO 75 ACTIVO  ·  PLAN ${payload.difficultyLabel.toUpperCase()}`,
      chInnerX + 22,
      topRowY
    );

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
      spec.primarySoft,
      spec.primary,
      1.5
    );
    ctx.fillStyle = spec.textPrimary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pctText, chInnerX + chInnerW - pctW / 2, topRowY - 6 + pctH / 2 + 1);

    const midY = topRowY + (isStory ? 44 : 36);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 ${isStory ? 62 : 48}px ${FONT_STACK}`;
    ctx.fillStyle = spec.textPrimary;
    const dayMain = `Día ${payload.currentDay}`;
    ctx.fillText(dayMain, chInnerX, midY);
    const dayMainW = ctx.measureText(dayMain).width;

    ctx.font = `700 ${isStory ? 30 : 25}px ${FONT_STACK}`;
    ctx.fillStyle = spec.textMuted;
    ctx.fillText(` / ${payload.totalDays}`, chInnerX + dayMainW + 4, midY + (isStory ? 26 : 19));

    const remainingDays = Math.max(0, payload.totalDays - payload.currentDay);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 ${isStory ? 22 : 19}px ${FONT_STACK}`;
    ctx.fillStyle = spec.textSecondary;
    ctx.fillText(
      remainingDays === 0 ? '¡Meta alcanzada!' : `${remainingDays} días restantes`,
      chInnerX + chInnerW,
      midY + (isStory ? 56 : 44)
    );

    // 75-Day Micro Matrix (25 columns x 3 rows)
    const gridCols = 25;
    const gridRows = 3;
    const cellGapX = 7;
    const cellGapY = isStory ? 10 : 7;
    const cellW = (chInnerW - cellGapX * (gridCols - 1)) / gridCols;
    const cellH = isStory ? 22 : 15;
    const gridStartY =
      cursorY + challengeCardH - (isStory ? 30 : 24) - (gridRows * cellH + (gridRows - 1) * cellGapY);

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
      const cellColor = getGridCellColor(status, spec);

      ctx.save();
      if (status === 'current') {
        ctx.shadowColor = hexToRgba(spec.primary, 0.8, spec.primary);
        ctx.shadowBlur = 10;
      }
      fillRoundedRect(ctx, gx, gy, cellW, cellH, isStory ? 6 : 4, cellColor);
      ctx.restore();
    });
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 20px ${FONT_STACK}`;
    ctx.fillStyle = spec.primary;
    ctx.fillText('75 DAYS CHALLENGE', chInnerX, cursorY + (isStory ? 34 : 26));

    ctx.font = `800 ${isStory ? 38 : 30}px ${FONT_STACK}`;
    ctx.fillStyle = spec.textPrimary;
    ctx.fillText('Listo para el próximo desafío', chInnerX, cursorY + (isStory ? 72 : 58));
  }

  cursorY += challengeCardH + (isStory ? 28 : 20);

  // 4. 2x2 High-Contrast Stat Tiles
  const footerReserve = isStory ? 112 : 102;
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
      accent: spec.warning,
      tintBg: spec.warningSoft,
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
      accent: spec.success,
      tintBg: spec.successSoft,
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
      accent: spec.info,
      tintBg: spec.secondarySoft,
      icon: 'bolt',
    },
    {
      label: 'LOGROS',
      value: achievementsValue,
      sub:
        payload.totalAchievements > 0
          ? `${Math.round((payload.unlockedAchievements / payload.totalAchievements) * 100)}% desbloqueados`
          : 'Insignias ganadas',
      accent: spec.primary,
      tintBg: spec.primarySoft,
      icon: 'medal',
      isAchievements: true,
    },
  ];

  stats.forEach((stat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = padX + col * (statW + statGap);
    const sy = statsStartY + row * (statH + statGap);

    fillElevatedCard(ctx, sx, sy, statW, statH, 28, spec.cardBg, spec.cardBorder, isDark, 1.5);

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

    const iconBoxSize = isStory ? 54 : 48;
    const iconBoxX = sx + statW - 26 - iconBoxSize;
    const iconBoxY = sy + 24;
    fillRoundedRect(ctx, iconBoxX, iconBoxY, iconBoxSize, iconBoxSize, 16, stat.tintBg);
    drawStatIcon(ctx, stat.icon, iconBoxX + iconBoxSize / 2, iconBoxY + iconBoxSize / 2, stat.accent);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 ${isStory ? 20 : 18}px ${FONT_STACK}`;
    ctx.fillStyle = spec.textMuted;
    ctx.fillText(truncateText(ctx, stat.label, statW - iconBoxSize - 72), sx + 28, sy + 28);

    const valY = sy + (isStory ? 76 : 62);
    ctx.font = `800 ${isStory ? 54 : 44}px ${FONT_STACK}`;
    ctx.fillStyle = spec.textPrimary;
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(ctx, stat.value, statW - 56), sx + 28, valY);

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
            isUnlocked ? stat.accent : spec.track
          );
        }
      } else {
        fillRoundedRect(ctx, barX, barY, barW, barH, barH / 2, spec.track);
        const pctFill = Math.min(1, payload.unlockedAchievements / payload.totalAchievements);
        if (pctFill > 0) {
          fillRoundedRect(ctx, barX, barY, Math.max(barH, barW * pctFill), barH, barH / 2, stat.accent);
        }
      }
    } else {
      ctx.font = `500 ${isStory ? 22 : 19}px ${FONT_STACK}`;
      ctx.fillStyle = spec.textSecondary;
      ctx.textBaseline = 'bottom';
      ctx.fillText(truncateText(ctx, stat.sub, statW - 56), sx + 28, sy + statH - (isStory ? 26 : 20));
    }
  });

  drawFooter(ctx, width, height, padX, payload.handle, spec);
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
