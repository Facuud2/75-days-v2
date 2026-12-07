import type {
  ProfileThemeCustomState,
  ProfileThemeDefinition,
} from './profileThemeTypes';

function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, value / 100));
}

function buildThemeCssVars(
  custom: ProfileThemeCustomState,
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    '--pt-card-depth': clampUnit(custom.cardDepth).toFixed(3),
    '--pt-atmosphere': clampUnit(custom.atmosphere).toFixed(3),
    '--pt-glow': clampUnit(custom.glow).toFixed(3),
    '--pt-tone': clampUnit(custom.toneShift).toFixed(3),
    '--pt-ornaments': custom.ornaments ? '1' : '0',
    ...extra,
  };
}

function renderCandlelitBackdrop(
  custom: ProfileThemeCustomState,
  mode: 'light' | 'dark' = 'dark',
) {
  const atmosphere = clampUnit(custom.atmosphere);
  const glow = clampUnit(custom.glow);
  const tone = clampUnit(custom.toneShift);
  const isLight = mode === 'light';

  const crestStroke = isLight ? '#574c42' : '#d6cfc2';
  const crestSubStroke = isLight ? '#78685a' : '#e7dfd3';
  const crestFill = isLight ? '#991b1b' : '#e7dfd3';
  const crestDot = isLight ? '#991b1b' : '#fca5a5';

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Abyssal pitch-black void (dark) / Illuminated vellum parchment (light) + crimson ember glow */}
      <div
        className="absolute inset-0"
        style={{
          background: isLight
            ? [
                `radial-gradient(ellipse 80% 52% at 50% 108%, rgba(${Math.round(153 + tone * 35)}, 27, 27, ${(0.09 + glow * 0.16).toFixed(3)}) 0%, rgba(127, 29, 29, ${(0.04 + glow * 0.08).toFixed(3)}) 45%, transparent 76%)`,
                `radial-gradient(ellipse 64% 40% at 50% -6%, rgba(255, 252, 246, ${(0.36 + atmosphere * 0.24).toFixed(3)}) 0%, transparent 70%)`,
                'linear-gradient(180deg, #faf6f0 0%, #f5efe6 55%, #f2eae0 100%)',
              ].join(', ')
            : [
                `radial-gradient(ellipse 80% 52% at 50% 108%, rgba(${Math.round(136 + tone * 55)}, 20, 28, ${(0.22 + glow * 0.44).toFixed(3)}) 0%, rgba(74, 10, 18, ${(0.12 + glow * 0.22).toFixed(3)}) 45%, transparent 76%)`,
                `radial-gradient(ellipse 64% 40% at 50% -6%, rgba(214, 207, 194, ${(0.04 + atmosphere * 0.08).toFixed(3)}) 0%, transparent 70%)`,
                'linear-gradient(180deg, #040305 0%, #080508 55%, #0c0407 100%)',
              ].join(', '),
        }}
      />

      {/* Symmetrical gothic/botanical crest silhouettes */}
      {custom.ornaments ? (
        <>
          <svg
            viewBox="0 0 220 560"
            className="absolute inset-y-0 left-0 h-full w-[130px] sm:w-[190px]"
            style={{
              opacity: isLight
                ? (0.18 + atmosphere * 0.32).toFixed(3)
                : (0.12 + atmosphere * 0.34).toFixed(3),
            }}
            fill="none"
          >
            <path
              d="M0 40 C58 64, 98 118, 86 190 C78 238, 42 268, 12 288 C52 308, 92 346, 98 410 C104 472, 60 520, 0 544"
              stroke={crestStroke}
              strokeWidth="1.4"
            />
            <path
              d="M0 96 C40 116, 66 154, 54 202 C44 238, 22 256, 0 268"
              stroke={crestSubStroke}
              strokeOpacity="0.65"
              strokeWidth="1"
            />
            <path
              d="M18 140 L52 122 L38 158 Z M24 218 L62 204 L42 238 Z M26 356 L68 344 L44 378 Z M18 440 L54 432 L34 466 Z"
              fill={crestFill}
              fillOpacity={isLight ? '0.14' : '0.22'}
              stroke={crestStroke}
              strokeWidth="0.9"
            />
            <circle cx="86" cy="190" r="3" fill={crestDot} fillOpacity={isLight ? '0.68' : '0.6'} />
            <circle cx="98" cy="410" r="3" fill={crestDot} fillOpacity={isLight ? '0.68' : '0.6'} />
          </svg>

          <svg
            viewBox="0 0 220 560"
            className="absolute inset-y-0 right-0 h-full w-[130px] sm:w-[190px] -scale-x-100"
            style={{
              opacity: isLight
                ? (0.18 + atmosphere * 0.32).toFixed(3)
                : (0.12 + atmosphere * 0.34).toFixed(3),
            }}
            fill="none"
          >
            <path
              d="M0 40 C58 64, 98 118, 86 190 C78 238, 42 268, 12 288 C52 308, 92 346, 98 410 C104 472, 60 520, 0 544"
              stroke={crestStroke}
              strokeWidth="1.4"
            />
            <path
              d="M0 96 C40 116, 66 154, 54 202 C44 238, 22 256, 0 268"
              stroke={crestSubStroke}
              strokeOpacity="0.65"
              strokeWidth="1"
            />
            <path
              d="M18 140 L52 122 L38 158 Z M24 218 L62 204 L42 238 Z M26 356 L68 344 L44 378 Z M18 440 L54 432 L34 466 Z"
              fill={crestFill}
              fillOpacity={isLight ? '0.14' : '0.22'}
              stroke={crestStroke}
              strokeWidth="0.9"
            />
            <circle cx="86" cy="190" r="3" fill={crestDot} fillOpacity={isLight ? '0.68' : '0.6'} />
            <circle cx="98" cy="410" r="3" fill={crestDot} fillOpacity={isLight ? '0.68' : '0.6'} />
          </svg>
        </>
      ) : null}
    </div>
  );
}

function renderCandlelitAvatarOverlay(
  custom: ProfileThemeCustomState,
  mode: 'light' | 'dark' = 'dark',
) {
  if (!custom.ornaments) return null;
  const glow = clampUnit(custom.glow);
  const isLight = mode === 'light';

  return (
    <svg
      viewBox="0 0 120 120"
      className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)]"
      style={{
        filter: isLight
          ? `drop-shadow(0 2px ${Math.round(4 + glow * 6)}px rgba(153, 27, 27, ${(0.18 + glow * 0.24).toFixed(2)}))`
          : `drop-shadow(0 0 ${Math.round(4 + glow * 8)}px rgba(185, 28, 28, ${(0.25 + glow * 0.4).toFixed(2)}))`,
      }}
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="60"
        cy="60"
        r="52"
        stroke={isLight ? '#574c42' : '#d6cfc2'}
        strokeOpacity={isLight ? '0.82' : '0.72'}
        strokeWidth="1.35"
      />
      <circle
        cx="60"
        cy="60"
        r="47"
        stroke={isLight ? '#991b1b' : '#e7dfd3'}
        strokeOpacity={isLight ? '0.45' : '0.32'}
        strokeWidth="0.9"
        strokeDasharray="4 4"
      />
      <path d="M60 2 L64 10 L60 14 L56 10 Z" fill={isLight ? '#574c42' : '#e7dfd3'} />
      <path d="M60 118 L64 110 L60 106 L56 110 Z" fill={isLight ? '#991b1b' : '#dc2626'} />
      <path d="M2 60 L10 56 L14 60 L10 64 Z" fill={isLight ? '#78685a' : '#d6cfc2'} />
      <path d="M118 60 L110 56 L106 60 L110 64 Z" fill={isLight ? '#78685a' : '#d6cfc2'} />
    </svg>
  );
}

function renderViceSunsetBackdrop(
  custom: ProfileThemeCustomState,
  mode: 'light' | 'dark' = 'dark',
) {
  const atmosphere = clampUnit(custom.atmosphere);
  const glow = clampUnit(custom.glow);
  const tone = clampUnit(custom.toneShift);
  const isLight = mode === 'light';

  const palmFill = isLight ? '#4c1d95' : '#120724';
  const palmOpacity = isLight
    ? (0.16 + atmosphere * 0.26).toFixed(3)
    : (0.45 + atmosphere * 0.45).toFixed(3);

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Tropical twilight (dark) / Miami golden hour (light) gradient */}
      <div
        className="absolute inset-0"
        style={{
          background: isLight
            ? [
                `radial-gradient(ellipse 78% 42% at 50% 88%, rgba(251, 146, 60, ${(0.18 + glow * 0.22).toFixed(3)}) 0%, rgba(244, 114, 182, ${(0.12 + tone * 0.14).toFixed(3)}) 44%, transparent 76%)`,
                `linear-gradient(180deg, #eff6ff 0%, #fae8ff ${Math.round(36 - tone * 6)}%, #ffe4e6 ${Math.round(70 - tone * 6)}%, #ffedd5 100%)`,
              ].join(', ')
            : [
                `radial-gradient(ellipse 78% 42% at 50% 88%, rgba(251, 146, 60, ${(0.22 + glow * 0.28).toFixed(3)}) 0%, rgba(244, 114, 182, ${(0.2 + tone * 0.2).toFixed(3)}) 42%, transparent 74%)`,
                `linear-gradient(180deg, #160c35 0%, #3b1764 ${Math.round(42 - tone * 8)}%, #7e226b ${Math.round(74 - tone * 6)}%, #db6b8e 100%)`,
              ].join(', '),
          opacity: isLight
            ? (0.88 + atmosphere * 0.12).toFixed(3)
            : (0.78 + atmosphere * 0.22).toFixed(3),
        }}
      />

      {/* Horizon glow band */}
      <div
        className="absolute inset-x-0 bottom-0 h-24"
        style={{
          background: isLight
            ? 'linear-gradient(to top, rgba(251, 146, 60, 0.22), transparent)'
            : 'linear-gradient(to top, rgba(253, 186, 116, 0.24), transparent)',
          opacity: (0.35 + glow * 0.55).toFixed(3),
        }}
      />

      {/* Silhouetted palm fronds flanking left & right edges */}
      {custom.ornaments ? (
        <>
          <svg
            viewBox="0 0 240 420"
            className="absolute bottom-0 left-0 h-[85%] w-[150px] sm:w-[210px]"
            style={{ opacity: palmOpacity }}
            fill={palmFill}
          >
            <path d="M-8 420 Q22 275 56 156 L66 158 Q36 276 12 420 Z" />
            <path d="M60 160 C24 126, -10 132, -24 152 C2 150, 30 154, 58 166 Z" />
            <path d="M62 158 C46 106, 8 88, -18 96 C12 110, 38 130, 58 160 Z" />
            <path d="M62 156 C78 104, 122 88, 152 102 C116 112, 86 130, 64 160 Z" />
            <path d="M64 162 C108 136, 154 146, 178 174 C138 164, 98 164, 64 168 Z" />
            <path d="M60 166 C94 178, 124 206, 134 236 C108 206, 84 186, 58 170 Z" />
          </svg>

          <svg
            viewBox="0 0 240 420"
            className="absolute bottom-0 right-0 h-[85%] w-[150px] sm:w-[210px] -scale-x-100"
            style={{ opacity: palmOpacity }}
            fill={palmFill}
          >
            <path d="M-8 420 Q22 275 56 156 L66 158 Q36 276 12 420 Z" />
            <path d="M60 160 C24 126, -10 132, -24 152 C2 150, 30 154, 58 166 Z" />
            <path d="M62 158 C46 106, 8 88, -18 96 C12 110, 38 130, 58 160 Z" />
            <path d="M62 156 C78 104, 122 88, 152 102 C116 112, 86 130, 64 160 Z" />
            <path d="M64 162 C108 136, 154 146, 178 174 C138 164, 98 164, 64 168 Z" />
            <path d="M60 166 C94 178, 124 206, 134 236 C108 206, 84 186, 58 170 Z" />
          </svg>
        </>
      ) : null}
    </div>
  );
}

function renderViceSunsetAvatarOverlay(
  custom: ProfileThemeCustomState,
  mode: 'light' | 'dark' = 'dark',
) {
  if (!custom.ornaments) return null;
  const glow = clampUnit(custom.glow);
  const isLight = mode === 'light';
  const gradId = isLight ? 'vice-avatar-grad-light' : 'vice-avatar-grad-dark';

  return (
    <svg
      viewBox="0 0 120 120"
      className="pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)]"
      style={{
        filter: isLight
          ? `drop-shadow(0 2px ${Math.round(4 + glow * 6)}px rgba(219, 39, 119, ${(0.2 + glow * 0.26).toFixed(2)}))`
          : `drop-shadow(0 0 ${Math.round(4 + glow * 8)}px rgba(103, 232, 249, ${(0.25 + glow * 0.35).toFixed(2)}))`,
      }}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="120" y2="120">
          <stop offset="0%" stopColor={isLight ? '#0891b2' : '#67e8f9'} />
          <stop offset="52%" stopColor={isLight ? '#db2777' : '#f472b6'} />
          <stop offset="100%" stopColor={isLight ? '#ea580c' : '#fb923c'} />
        </linearGradient>
      </defs>
      <circle
        cx="60"
        cy="60"
        r="52"
        stroke={`url(#${gradId})`}
        strokeWidth="2"
      />
      <circle
        cx="60"
        cy="60"
        r="48"
        stroke={isLight ? 'rgba(76, 29, 149, 0.25)' : 'rgba(255, 255, 255, 0.35)'}
        strokeWidth="0.75"
      />
    </svg>
  );
}

function renderChromaticGlitchBackdrop(
  custom: ProfileThemeCustomState,
  mode: 'light' | 'dark' = 'dark',
) {
  const atmosphere = clampUnit(custom.atmosphere);
  const glow = clampUnit(custom.glow);
  const tone = clampUnit(custom.toneShift);
  const isLight = mode === 'light';

  const emerald = isLight ? '#16a34a' : '#22c55e';
  const magenta = isLight ? '#db2777' : '#ec4899';
  const neutralSlice = isLight ? '#71717a' : '#e4e4e7';

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Smoky monochrome fog (dark) / Cool paper-gray risograph mist (light) */}
      <div
        className="absolute inset-0"
        style={{
          background: isLight
            ? [
                `radial-gradient(ellipse 68% 52% at 22% 18%, rgba(255, 255, 255, ${(0.35 + atmosphere * 0.25).toFixed(3)}) 0%, transparent 64%)`,
                `radial-gradient(ellipse 64% 48% at 82% 76%, rgba(22, 163, 74, ${(0.05 + glow * 0.07 * (1 - tone * 0.4)).toFixed(3)}) 0%, transparent 62%)`,
                `radial-gradient(ellipse 58% 44% at 18% 82%, rgba(219, 39, 119, ${(0.05 + glow * 0.07 * (0.6 + tone * 0.4)).toFixed(3)}) 0%, transparent 62%)`,
                'linear-gradient(180deg, #f4f4f6 0%, #eeeef2 54%, #e8e8ec 100%)',
              ].join(', ')
            : [
                `radial-gradient(ellipse 68% 52% at 22% 18%, rgba(228, 228, 231, ${(0.07 + atmosphere * 0.08).toFixed(3)}) 0%, transparent 64%)`,
                `radial-gradient(ellipse 64% 48% at 82% 76%, rgba(34, 197, 94, ${(0.06 + glow * 0.08 * (1 - tone * 0.4)).toFixed(3)}) 0%, transparent 62%)`,
                `radial-gradient(ellipse 58% 44% at 18% 82%, rgba(236, 72, 153, ${(0.06 + glow * 0.08 * (0.6 + tone * 0.4)).toFixed(3)}) 0%, transparent 62%)`,
                'linear-gradient(180deg, #09090b 0%, #121216 54%, #0b0b0e 100%)',
              ].join(', '),
        }}
      />

      {/* Horizontal VHS / Risograph RGB chromatic aberration glitch bands */}
      <svg
        viewBox="0 0 1200 600"
        preserveAspectRatio="none"
        className="ptheme-glitch-pulse absolute inset-0 h-full w-full"
        style={{
          opacity: isLight
            ? (0.22 + atmosphere * 0.48).toFixed(3)
            : (0.24 + atmosphere * 0.56).toFixed(3),
        }}
      >
        {/* Top displaced scanline slices */}
        <rect x="42" y="54" width="380" height="3" fill={emerald} fillOpacity="0.75" />
        <rect x="52" y="56" width="380" height="2.5" fill={magenta} fillOpacity="0.72" />
        <rect x="740" y="96" width="410" height="2" fill={neutralSlice} fillOpacity="0.42" />
        <rect x="748" y="98" width="390" height="2" fill={magenta} fillOpacity="0.65" />

        {/* Mid-frame VHS tear */}
        <rect x="0" y="214" width="260" height="4" fill={magenta} fillOpacity="0.58" />
        <rect x="8" y="216" width="260" height="3" fill={emerald} fillOpacity="0.62" />
        <rect x="920" y="268" width="280" height="3" fill={emerald} fillOpacity="0.65" />
        <rect x="912" y="271" width="280" height="2.5" fill={magenta} fillOpacity="0.6" />

        {/* Lower noise slices */}
        <rect x="86" y="428" width="320" height="2.5" fill={neutralSlice} fillOpacity="0.35" />
        <rect x="94" y="430" width="305" height="2.5" fill={emerald} fillOpacity="0.68" />
        <rect x="780" y="492" width="360" height="3" fill={magenta} fillOpacity="0.66" />
        <rect x="772" y="494" width="360" height="2" fill={emerald} fillOpacity="0.55" />
      </svg>
    </div>
  );
}

function renderChromaticGlitchAvatarOverlay(
  custom: ProfileThemeCustomState,
  mode: 'light' | 'dark' = 'dark',
) {
  if (!custom.ornaments) return null;
  const glow = clampUnit(custom.glow);
  const isLight = mode === 'light';

  return (
    <svg
      viewBox="0 0 120 120"
      className="ptheme-glitch-pulse pointer-events-none absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)]"
      style={{
        filter: isLight
          ? `drop-shadow(0 2px ${Math.round(3 + glow * 5)}px rgba(39, 39, 42, ${(0.18 + glow * 0.25).toFixed(2)}))`
          : `drop-shadow(0 0 ${Math.round(3 + glow * 6)}px rgba(244, 244, 245, ${(0.22 + glow * 0.35).toFixed(2)}))`,
      }}
      fill="none"
      aria-hidden="true"
    >
      {/* Magenta chromatic offset arc */}
      <circle
        cx="58.5"
        cy="60"
        r="51.5"
        stroke={isLight ? '#db2777' : '#ec4899'}
        strokeOpacity={isLight ? '0.78' : '0.72'}
        strokeWidth="1.4"
        strokeDasharray="46 14 22 10"
      />
      {/* Emerald chromatic offset arc */}
      <circle
        cx="61.5"
        cy="60"
        r="51.5"
        stroke={isLight ? '#16a34a' : '#22c55e'}
        strokeOpacity={isLight ? '0.78' : '0.72'}
        strokeWidth="1.4"
        strokeDasharray="34 12 40 16"
      />
      {/* Distressed core ring */}
      <circle
        cx="60"
        cy="60"
        r="51.5"
        stroke={isLight ? '#27272a' : '#f4f4f5'}
        strokeOpacity={isLight ? '0.9' : '0.88'}
        strokeWidth="1.5"
        strokeDasharray="68 8 18 6 24 8"
      />
    </svg>
  );
}

export const PROFILE_THEME_PACK_B: ProfileThemeDefinition[] = [
  {
    id: 'candlelit-occult',
    name: 'Candlelit Occult',
    subtitle: 'Terciopelo abisal, filigrana plateada y brasa carmesí',
    inspoLabel: 'Dark Occult · Draguntea',
    description:
      'Vacío abisal negro con resplandor carmesí inferior, crestas góticas simétricas en hueso pálido y tarjetas de terciopelo con doble filete de plata.',
    whyBeyondFlatColor: [
      'Neblina cálida superior de vela + viñeta interna carmesí dentro de cada tarjeta',
      'Siluetas góticas/botánicas simétricas enmarcan el perfil en escritorio',
      'Marco de filigrana plateada para el avatar con acentos de brasa en rachas',
    ],
    rarity: 'legendary',
    price: 740,
    requiredLevel: 14,
    previewSwatches: ['#080709', '#7f1d1d', '#d6cfc2', '#dc2626'],
    className: 'ptheme-candlelit-occult',
    defaultCustom: {
      cardDepth: 78,
      atmosphere: 82,
      glow: 68,
      toneShift: 50,
      ornaments: true,
    },
    customLabels: {
      cardDepth: 'Profundidad de brasa',
      atmosphere: 'Crestas góticas',
      glow: 'Resplandor carmesí',
      toneShift: 'Ceniza / Sangre',
    },
    buildCssVars: (custom) => buildThemeCssVars(custom),
    renderBackdrop: renderCandlelitBackdrop,
    renderAvatarOverlay: renderCandlelitAvatarOverlay,
  },
  {
    id: 'vice-sunset',
    name: 'Vice Sunset',
    subtitle: 'Crepúsculo tropical, vidrio violeta y trama halftone',
    inspoLabel: 'Miami Palm Vaporwave · Iss08',
    description:
      'Gradiente nocturno de índigo a rosa durazno enmarcado por palmeras en silueta, con vidrio esmerilado violeta y patrón de puntos halftone retro.',
    whyBeyondFlatColor: [
      'Patrón de puntos halftone impreso dentro de las tarjetas con brillo lila superior',
      'Siluetas de palmeras tropicales flanqueando ambos lados del escenario',
      'Estado activo en cian pastel (#67e8f9) con highlights de progreso en coral cálido',
    ],
    rarity: 'rare',
    price: 460,
    requiredLevel: 6,
    previewSwatches: ['#1e1142', '#7e22ce', '#f472b6', '#67e8f9'],
    className: 'ptheme-vice-sunset',
    defaultCustom: {
      cardDepth: 75,
      atmosphere: 85,
      glow: 72,
      toneShift: 55,
      ornaments: true,
    },
    customLabels: {
      cardDepth: 'Trama halftone',
      atmosphere: 'Palmeras twilight',
      glow: 'Brillo neón coral',
      toneShift: 'Violeta / Durazno',
    },
    buildCssVars: (custom) => buildThemeCssVars(custom),
    renderBackdrop: renderViceSunsetBackdrop,
    renderAvatarOverlay: renderViceSunsetAvatarOverlay,
  },
  {
    id: 'chromatic-glitch',
    name: 'Chromatic Glitch',
    subtitle: 'Noir ahumado, bandas VHS RGB y bordes con aberración',
    inspoLabel: 'Fallen Angel Noir · (P)obssessed',
    description:
      'Niebla monocromática con cortes horizontales VHS en verde y magenta, tarjetas de grafito translúcido y split cromático RGB de 1px en los bordes.',
    whyBeyondFlatColor: [
      'Split cromático real de 1.5px magenta/esmeralda en los bordes de cada tarjeta',
      'Bandas horizontales de aberración VHS sobre niebla noir monocromática',
      'Marco de avatar plateado fracturado con pulso sutil (respeta reduced-motion)',
    ],
    rarity: 'legendary',
    price: 780,
    requiredLevel: 15,
    includedInTier: 'elite',
    previewSwatches: ['#141418', '#22c55e', '#ec4899', '#e4e4e7'],
    className: 'ptheme-chromatic-glitch',
    defaultCustom: {
      cardDepth: 76,
      atmosphere: 84,
      glow: 78,
      toneShift: 50,
      ornaments: true,
    },
    customLabels: {
      cardDepth: 'Vidrio ahumado',
      atmosphere: 'Bandas VHS RGB',
      glow: 'Split cromático',
      toneShift: 'Esmeralda / Magenta',
    },
    buildCssVars: (custom) => buildThemeCssVars(custom),
    renderBackdrop: renderChromaticGlitchBackdrop,
    renderAvatarOverlay: renderChromaticGlitchAvatarOverlay,
  },
];
