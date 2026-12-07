import type {
  ProfileThemeCustomState,
  ProfileThemeDefinition,
} from './profileThemeTypes';

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value / 100));
}

function buildBaseCssVars(custom: ProfileThemeCustomState): Record<string, string> {
  return {
    '--pt-card-depth': clampRatio(custom.cardDepth).toFixed(3),
    '--pt-atmosphere': clampRatio(custom.atmosphere).toFixed(3),
    '--pt-glow': clampRatio(custom.glow).toFixed(3),
    '--pt-tone': clampRatio(custom.toneShift).toFixed(3),
  };
}

export const PROFILE_THEME_PACK_A: ProfileThemeDefinition[] = [
  {
    id: 'synthwave-grid',
    name: 'Synthwave Grid',
    subtitle: 'Outrun Cyber-Neon · Horizonte Retrowave',
    inspoLabel: 'Inspo: Outrun Cyber-Neon / xXCrypticNightXx',
    description:
      'Cielo cósmico púrpura-magenta con cordillera wireframe cian, grilla perspectiva y cristal translúcido bicolor esmeralda-ciruela.',
    whyBeyondFlatColor: [
      'Escenario atmosférico con cielo estelar, sol segmentado y cordillera wireframe cian en perspectiva.',
      'Superficie interna bicolor: cristal esmeralda-teal que funde hacia ciruela-magenta con blur de 16px.',
      'Marco de avatar neón magenta/cian reactivo y acentos lima-eléctrico en estados activos.',
    ],
    rarity: 'epic',
    price: 550,
    requiredLevel: 8,
    previewSwatches: ['#090314', '#10b981', '#ec4899', '#22d3ee', '#84cc16'],
    className: 'ptheme-synthwave-grid',
    defaultCustom: {
      cardDepth: 78,
      atmosphere: 85,
      glow: 72,
      toneShift: 55,
      ornaments: true,
    },
    customLabels: {
      cardDepth: 'Cristal bicolor interno',
      atmosphere: 'Horizonte y grilla neón',
      glow: 'Resplandor cian / magenta',
      toneShift: 'Balance esmeralda / ciruela',
    },
    buildCssVars: buildBaseCssVars,
    renderBackdrop: (custom, mode: 'light' | 'dark' = 'dark') => {
      const atmo = clampRatio(custom.atmosphere);
      const glow = clampRatio(custom.glow);
      const tone = clampRatio(custom.toneShift);
      const isLight = mode === 'light';

      return (
        <div
          className="ptheme-backdrop-layer pointer-events-none absolute inset-0 overflow-hidden select-none"
          aria-hidden="true"
        >
          {/* Cielo cósmico profundo / Daylight Vaporwave */}
          <div
            className="absolute inset-0"
            style={{
              background: isLight
                ? `linear-gradient(180deg,
                    #f8f4ff 0%,
                    #f3e8ff ${(38 + 8 * tone).toFixed(0)}%,
                    #fce7f3 ${(70 + 6 * atmo).toFixed(0)}%,
                    #fff1f2 100%)`
                : `linear-gradient(180deg,
                    #070210 0%,
                    rgba(28, 8, 54, ${(0.85 + 0.15 * atmo).toFixed(2)}) 44%,
                    rgba(${Math.round(92 + 50 * tone)}, 16, ${Math.round(88 + 30 * (1 - tone))}, ${(0.55 + 0.35 * atmo).toFixed(2)}) 74%,
                    rgba(190, 24, 93, ${(0.22 + 0.28 * atmo).toFixed(2)}) 100%)`,
            }}
          />

          {/* Halo de horizonte */}
          <div
            className="absolute inset-x-0 bottom-[18%] h-48 blur-3xl"
            style={{
              opacity: isLight ? 0.22 + 0.35 * glow : 0.25 + 0.45 * glow,
              background: isLight
                ? 'radial-gradient(ellipse 65% 55% at 50% 60%, rgba(219, 39, 119, 0.32), rgba(8, 145, 178, 0.16) 55%, transparent 78%)'
                : 'radial-gradient(ellipse 65% 55% at 50% 60%, rgba(236, 72, 153, 0.55), rgba(34, 211, 238, 0.22) 55%, transparent 78%)',
            }}
          />

          {/* Estrellas geométricas */}
          <svg
            className="ptheme-synth-stars absolute inset-x-0 top-0 h-[58%] w-full"
            viewBox="0 0 1200 420"
            preserveAspectRatio="xMidYMin slice"
            style={{ opacity: (isLight ? 0.35 : 0.25) + 0.65 * atmo }}
          >
            <circle cx="95" cy="48" r="1.5" fill={isLight ? '#a21caf' : '#f0abfc'} />
            <circle cx="210" cy="92" r="1.2" fill={isLight ? '#0891b2' : '#67e8f9'} />
            <circle cx="340" cy="36" r="1.6" fill={isLight ? '#db2777' : '#ffffff'} />
            <circle cx="485" cy="118" r="1.3" fill={isLight ? '#be185d' : '#f472b6'} />
            <circle cx="620" cy="54" r="1.4" fill={isLight ? '#0e7490' : '#67e8f9'} />
            <circle cx="770" cy="82" r="1.5" fill={isLight ? '#9333ea' : '#ffffff'} />
            <circle cx="910" cy="40" r="1.3" fill={isLight ? '#a21caf' : '#f0abfc'} />
            <circle cx="1040" cy="105" r="1.7" fill={isLight ? '#0891b2' : '#22d3ee'} />
            <circle cx="1145" cy="62" r="1.2" fill={isLight ? '#db2777' : '#ffffff'} />
            <circle cx="155" cy="180" r="1.3" fill={isLight ? '#0891b2' : '#22d3ee'} />
            <circle cx="1015" cy="172" r="1.4" fill={isLight ? '#db2777' : '#f472b6'} />
            {/* Destellos 4-puntas */}
            <path
              d="M275 130 L277 137 L284 139 L277 141 L275 148 L273 141 L266 139 L273 137 Z"
              fill={isLight ? '#0891b2' : '#67e8f9'}
              opacity={isLight ? '0.78' : '0.85'}
            />
            <path
              d="M845 126 L847 134 L855 136 L847 138 L845 146 L843 138 L835 136 L843 134 Z"
              fill={isLight ? '#db2777' : '#f472b6'}
              opacity={isLight ? '0.78' : '0.85'}
            />
          </svg>

          {/* Sol retrowave + Montañas Wireframe + Grilla Perspectiva */}
          <svg
            className="absolute inset-x-0 bottom-0 h-[56%] w-full"
            viewBox="0 0 1200 440"
            preserveAspectRatio="none"
            style={{ opacity: 0.25 + 0.75 * atmo }}
          >
            <defs>
              <linearGradient
                id={isLight ? 'pt-synth-sun-light' : 'pt-synth-sun'}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={isLight ? '#fbbf24' : '#fde047'} />
                <stop offset="48%" stopColor={isLight ? '#fb7185' : '#fb7185'} />
                <stop offset="100%" stopColor={isLight ? '#db2777' : '#db2777'} />
              </linearGradient>
              <mask id="pt-synth-sun-slices">
                <rect x="0" y="0" width="1200" height="440" fill="white" />
                <rect x="440" y="162" width="320" height="5" fill="black" />
                <rect x="440" y="178" width="320" height="7" fill="black" />
                <rect x="440" y="196" width="320" height="10" fill="black" />
                <rect x="440" y="217" width="320" height="14" fill="black" />
              </mask>
            </defs>

            {/* Sol segmentado */}
            <circle
              cx="600"
              cy="170"
              r="118"
              fill={isLight ? 'url(#pt-synth-sun-light)' : 'url(#pt-synth-sun)'}
              mask="url(#pt-synth-sun-slices)"
              opacity={(isLight ? 0.5 : 0.35) + 0.45 * glow}
            />

            {/* Montañas wireframe izquierda y derecha */}
            <polygon
              points="0,255 95,165 185,220 285,138 395,235 470,192 540,255"
              fill={isLight ? 'rgba(233, 213, 255, 0.72)' : 'rgba(11, 5, 24, 0.86)'}
              stroke={isLight ? '#0891b2' : '#22d3ee'}
              strokeWidth="1.6"
            />
            <polyline
              points="95,165 128,255 185,220 245,255 285,138 320,255"
              fill="none"
              stroke={isLight ? '#db2777' : '#22d3ee'}
              strokeWidth="0.9"
              opacity={isLight ? '0.52' : '0.55'}
            />
            <polygon
              points="660,255 745,186 835,228 935,134 1035,212 1120,162 1200,255"
              fill={isLight ? 'rgba(233, 213, 255, 0.72)' : 'rgba(11, 5, 24, 0.86)'}
              stroke={isLight ? '#0891b2' : '#22d3ee'}
              strokeWidth="1.6"
            />
            <polyline
              points="745,186 785,255 835,228 890,255 935,134 985,255"
              fill="none"
              stroke={isLight ? '#db2777' : '#22d3ee'}
              strokeWidth="0.9"
              opacity={isLight ? '0.52' : '0.55'}
            />

            {/* Suelo de la grilla */}
            <rect
              x="0"
              y="255"
              width="1200"
              height="185"
              fill={isLight ? 'rgba(239, 230, 252, 0.92)' : 'rgba(8, 3, 18, 0.9)'}
            />

            {/* Línea de horizonte */}
            <line
              x1="0"
              y1="255"
              x2="1200"
              y2="255"
              stroke={isLight ? '#db2777' : '#ec4899'}
              strokeWidth="2.2"
            />

            {/* Líneas horizontales de perspectiva */}
            <line x1="0" y1="266" x2="1200" y2="266" stroke={isLight ? '#0891b2' : '#22d3ee'} strokeWidth="0.9" opacity={isLight ? '0.38' : '0.5'} />
            <line x1="0" y1="281" x2="1200" y2="281" stroke={isLight ? '#0891b2' : '#22d3ee'} strokeWidth="1" opacity={isLight ? '0.45' : '0.6'} />
            <line x1="0" y1="302" x2="1200" y2="302" stroke={isLight ? '#0891b2' : '#22d3ee'} strokeWidth="1.1" opacity={isLight ? '0.52' : '0.7'} />
            <line x1="0" y1="330" x2="1200" y2="330" stroke={isLight ? '#0891b2' : '#22d3ee'} strokeWidth="1.2" opacity={isLight ? '0.6' : '0.8'} />
            <line x1="0" y1="368" x2="1200" y2="368" stroke={isLight ? '#0891b2' : '#22d3ee'} strokeWidth="1.4" opacity={isLight ? '0.68' : '0.9'} />
            <line x1="0" y1="416" x2="1200" y2="416" stroke={isLight ? '#0891b2' : '#22d3ee'} strokeWidth="1.6" opacity={isLight ? '0.78' : '1'} />

            {/* Rayos convergentes al punto de fuga (600, 255) */}
            <g stroke={isLight ? '#0891b2' : '#22d3ee'} strokeWidth="1.15" opacity={isLight ? '0.55' : '0.75'}>
              <line x1="600" y1="255" x2="600" y2="440" />
              <line x1="560" y1="255" x2="460" y2="440" />
              <line x1="640" y1="255" x2="740" y2="440" />
              <line x1="520" y1="255" x2="310" y2="440" />
              <line x1="680" y1="255" x2="890" y2="440" />
              <line x1="480" y1="255" x2="140" y2="440" />
              <line x1="720" y1="255" x2="1060" y2="440" />
              <line x1="430" y1="255" x2="-40" y2="440" />
              <line x1="770" y1="255" x2="1240" y2="440" />
            </g>
          </svg>
        </div>
      );
    },
    renderAvatarOverlay: (custom, mode: 'light' | 'dark' = 'dark') => {
      if (!custom.ornaments) return null;
      const glow = clampRatio(custom.glow);
      const isLight = mode === 'light';
      return (
        <svg
          className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)]"
          viewBox="0 0 120 120"
          aria-hidden="true"
          style={{
            filter: isLight
              ? `drop-shadow(0 0 ${Math.round(3 + 6 * glow)}px rgba(190, 24, 93, ${(0.25 + 0.3 * glow).toFixed(2)}))`
              : `drop-shadow(0 0 ${Math.round(4 + 8 * glow)}px rgba(236, 72, 153, ${(0.45 + 0.45 * glow).toFixed(2)}))`,
          }}
        >
          <polygon
            points="60,4 106,24 116,60 106,96 60,116 14,96 4,60 14,24"
            fill="none"
            stroke={isLight ? '#be185d' : '#ec4899'}
            strokeWidth="2.2"
          />
          <polygon
            points="60,9 101,27 110,60 101,93 60,111 19,93 10,60 19,27"
            fill="none"
            stroke={isLight ? '#0e7490' : '#22d3ee'}
            strokeWidth="1.15"
            strokeDasharray="10 6"
            opacity="0.88"
          />
          <circle cx="60" cy="4" r="2.6" fill={isLight ? '#0e7490' : '#22d3ee'} />
          <circle cx="60" cy="116" r="2.6" fill={isLight ? '#0e7490' : '#22d3ee'} />
        </svg>
      );
    },
  },

  {
    id: 'obsidian-tribal',
    name: 'Obsidian Tribal',
    subtitle: 'Tinta Gótica · Filo de Obsidiana',
    inspoLabel: 'Inspo: Gothic Tribal Ink / ridddleFX',
    description:
      'Fondo negro obsidiana con alas tribales simétricas en blanco hueso, lustre metálico diagonal y acentos quirúrgicos en carmesí.',
    whyBeyondFlatColor: [
      'Ornamentos laterales simétricos en tinta blanca de alto contraste que enmarcan el perfil.',
      'Tarjetas en obsidiana ahumada con reflejo diagonal plata/carbón, bordes 1px hueso y muescas grabadas.',
      'Marco de avatar blanco hueso con acento carmesí quirúrgico en rachas y progreso.',
    ],
    rarity: 'epic',
    price: 580,
    requiredLevel: 10,
    previewSwatches: ['#050507', '#141418', '#f4f4f5', '#e11d48', '#a1a1aa'],
    className: 'ptheme-obsidian-tribal',
    defaultCustom: {
      cardDepth: 80,
      atmosphere: 88,
      glow: 60,
      toneShift: 50,
      ornaments: true,
    },
    customLabels: {
      cardDepth: 'Bruñido obsidiana',
      atmosphere: 'Alas tribales laterales',
      glow: 'Filo carmesí / plata',
      toneShift: 'Contraste hueso / carbón',
    },
    buildCssVars: buildBaseCssVars,
    renderBackdrop: (custom, mode: 'light' | 'dark' = 'dark') => {
      const atmo = clampRatio(custom.atmosphere);
      const glow = clampRatio(custom.glow);
      const isLight = mode === 'light';
      const wingStroke = isLight ? '#18181b' : '#f4f4f5';
      const filigreeStroke = isLight ? '#be123c' : '#e11d48';

      return (
        <div
          className="ptheme-backdrop-layer pointer-events-none absolute inset-0 overflow-hidden select-none"
          aria-hidden="true"
        >
          {/* Base negro obsidiana / Alabastro tinta tribal */}
          <div
            className="absolute inset-0"
            style={{
              background: isLight
                ? 'radial-gradient(circle at 50% 24%, #f7f6f4 0%, #eceae6 72%)'
                : 'radial-gradient(circle at 50% 24%, rgba(36, 36, 42, 0.42), #050507 68%)',
            }}
          />

          {/* Resplandor carmesí sutil */}
          <div
            className="absolute inset-x-0 top-0 h-56 blur-3xl"
            style={{
              opacity: isLight ? 0.22 + 0.32 * glow : 0.14 + 0.28 * glow,
              background: isLight
                ? 'radial-gradient(ellipse 46% 65% at 50% 10%, rgba(190, 18, 60, 0.22), transparent 72%)'
                : 'radial-gradient(ellipse 46% 65% at 50% 10%, rgba(225, 29, 72, 0.45), transparent 72%)',
            }}
          />

          {/* Alas tribales/barrocas izquierda y derecha */}
          {custom.ornaments ? (
            <>
              <svg
                className="absolute left-0 top-1/2 h-[88%] w-[260px] -translate-y-1/2 sm:w-[320px]"
                viewBox="0 0 260 640"
                fill="none"
                style={{ opacity: (isLight ? 0.2 : 0.18) + 0.62 * atmo }}
              >
                <path
                  d="M0 90 C65 110 120 155 155 215 C110 190 70 185 32 198 C92 218 145 258 188 320 C128 292 75 292 26 312 C90 330 142 365 170 422 C112 396 64 402 18 428 C68 446 105 478 122 528 C72 504 34 508 0 532 Z"
                  fill={wingStroke}
                  opacity={isLight ? '0.1' : '0.14'}
                />
                <path
                  d="M0 78 C78 102 142 156 184 228 C126 196 76 192 24 210 C102 232 162 276 210 348 C138 312 76 314 16 338 C98 356 156 396 188 462 C118 430 64 436 10 468 C74 486 116 520 136 576"
                  stroke={wingStroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M8 145 C58 164 98 196 124 242 M8 272 C68 286 118 322 150 374 M8 395 C60 408 98 438 120 482"
                  stroke={filigreeStroke}
                  strokeWidth="1.4"
                  opacity={isLight ? '0.82' : '0.72'}
                />
              </svg>

              <svg
                className="absolute right-0 top-1/2 h-[88%] w-[260px] -translate-y-1/2 -scale-x-100 sm:w-[320px]"
                viewBox="0 0 260 640"
                fill="none"
                style={{ opacity: (isLight ? 0.2 : 0.18) + 0.62 * atmo }}
              >
                <path
                  d="M0 90 C65 110 120 155 155 215 C110 190 70 185 32 198 C92 218 145 258 188 320 C128 292 75 292 26 312 C90 330 142 365 170 422 C112 396 64 402 18 428 C68 446 105 478 122 528 C72 504 34 508 0 532 Z"
                  fill={wingStroke}
                  opacity={isLight ? '0.1' : '0.14'}
                />
                <path
                  d="M0 78 C78 102 142 156 184 228 C126 196 76 192 24 210 C102 232 162 276 210 348 C138 312 76 314 16 338 C98 356 156 396 188 462 C118 430 64 436 10 468 C74 486 116 520 136 576"
                  stroke={wingStroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <path
                  d="M8 145 C58 164 98 196 124 242 M8 272 C68 286 118 322 150 374 M8 395 C60 408 98 438 120 482"
                  stroke={filigreeStroke}
                  strokeWidth="1.4"
                  opacity={isLight ? '0.82' : '0.72'}
                />
              </svg>
            </>
          ) : null}
        </div>
      );
    },
    renderAvatarOverlay: (custom, mode: 'light' | 'dark' = 'dark') => {
      if (!custom.ornaments) return null;
      const glow = clampRatio(custom.glow);
      const isLight = mode === 'light';
      const ringColor = isLight ? '#18181b' : '#f4f4f5';
      const crimsonColor = isLight ? '#be123c' : '#e11d48';
      return (
        <svg
          className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)]"
          viewBox="0 0 120 120"
          aria-hidden="true"
          style={{
            filter: isLight
              ? `drop-shadow(0 0 ${Math.round(3 + 5 * glow)}px rgba(190, 18, 60, ${(0.18 + 0.25 * glow).toFixed(2)}))`
              : `drop-shadow(0 0 ${Math.round(3 + 6 * glow)}px rgba(225, 29, 72, ${(0.25 + 0.4 * glow).toFixed(2)}))`,
          }}
        >
          <circle
            cx="60"
            cy="60"
            r="53"
            fill="none"
            stroke={ringColor}
            strokeWidth="1.75"
          />
          <circle
            cx="60"
            cy="60"
            r="48.5"
            fill="none"
            stroke={isLight ? 'rgba(24,24,27,0.34)' : 'rgba(255,255,255,0.35)'}
            strokeWidth="0.9"
            strokeDasharray="6 4"
          />
          {/* Puntas góticas cardinales */}
          <polygon points="60,1 64,9 60,13 56,9" fill={crimsonColor} />
          <polygon points="60,119 64,111 60,107 56,111" fill={ringColor} />
          <polygon points="1,60 9,56 13,60 9,64" fill={ringColor} />
          <polygon points="119,60 111,56 107,60 111,64" fill={ringColor} />
        </svg>
      );
    },
  },

  {
    id: 'neotokyo-kitsune',
    name: 'Neo-Tokyo Kitsune',
    subtitle: 'Calle Nocturna · HUD Cibernético',
    inspoLabel: 'Inspo: Neo-Tokyo Street / Tanjiro Kamado',
    description:
      'Atmósfera nocturna con pilares bokeh neón en cian y bermellón, cristal ahumado con resplandor rosa-pizarra y esquinas HUD.',
    whyBeyondFlatColor: [
      'Pilares verticales de bokeh neón cian, bermellón y magenta en profundidad nocturna.',
      'Cristal ahumado translúcido con resplandor interno rosa-carmesí a pizarra y corchetes HUD en las esquinas.',
      'Retícula de avatar en bermellón fino con marcadores cian eléctricos.',
    ],
    rarity: 'epic',
    price: 620,
    requiredLevel: 11,
    previewSwatches: ['#09070c', '#f43f5e', '#22d3ee', '#e879f9', '#1e293b'],
    className: 'ptheme-neotokyo-kitsune',
    defaultCustom: {
      cardDepth: 76,
      atmosphere: 84,
      glow: 75,
      toneShift: 52,
      ornaments: true,
    },
    customLabels: {
      cardDepth: 'Cristal ahumado HUD',
      atmosphere: 'Pilares bokeh nocturnos',
      glow: 'Neón bermellón / cian',
      toneShift: 'Balance carmesí / pizarra',
    },
    buildCssVars: buildBaseCssVars,
    renderBackdrop: (custom, mode: 'light' | 'dark' = 'dark') => {
      const atmo = clampRatio(custom.atmosphere);
      const glow = clampRatio(custom.glow);
      const tone = clampRatio(custom.toneShift);
      const isLight = mode === 'light';

      return (
        <div
          className="ptheme-backdrop-layer pointer-events-none absolute inset-0 overflow-hidden select-none"
          aria-hidden="true"
        >
          {/* Base nocturna Neo-Tokyo / Cyber Paper HUD */}
          <div
            className="absolute inset-0"
            style={{
              background: isLight
                ? 'linear-gradient(180deg, #f4f7fb 0%, #eef2f8 58%, #e9eff8 100%)'
                : 'linear-gradient(180deg, #08060c 0%, #110b15 55%, #090b12 100%)',
            }}
          />

          {/* Pilares verticales bokeh CSS/SVG */}
          <div
            className="absolute inset-0"
            style={{ opacity: 0.25 + 0.75 * atmo }}
          >
            {/* Pilar cian izquierdo */}
            <div
              className="absolute -top-12 left-[8%] h-[115%] w-24 blur-2xl"
              style={{
                opacity: isLight ? 0.24 + 0.32 * glow : 0.28 + 0.42 * glow,
                background: isLight
                  ? 'linear-gradient(180deg, rgba(2,132,199,0.28) 0%, rgba(2,132,199,0.06) 60%, transparent 100%)'
                  : 'linear-gradient(180deg, rgba(34,211,238,0.55) 0%, rgba(34,211,238,0.12) 60%, transparent 100%)',
              }}
            />
            {/* Pilar bermellón centro-izquierda */}
            <div
              className="absolute top-[6%] left-[22%] h-[92%] w-16 blur-2xl"
              style={{
                opacity: (isLight ? 0.22 + 0.3 * glow : 0.24 + 0.36 * glow) * (0.6 + 0.4 * tone),
                background: isLight
                  ? 'linear-gradient(180deg, transparent 0%, rgba(225,29,72,0.24) 42%, rgba(225,29,72,0.06) 85%, transparent 100%)'
                  : 'linear-gradient(180deg, transparent 0%, rgba(244,63,94,0.52) 42%, rgba(244,63,94,0.14) 85%, transparent 100%)',
              }}
            />
            {/* Pilar magenta derecho */}
            <div
              className="absolute -top-8 right-[14%] h-[108%] w-24 blur-2xl"
              style={{
                opacity: isLight ? 0.2 + 0.3 * glow : 0.22 + 0.38 * glow,
                background: isLight
                  ? 'linear-gradient(180deg, rgba(162,28,175,0.22) 0%, rgba(225,29,72,0.1) 55%, transparent 100%)'
                  : 'linear-gradient(180deg, rgba(232,121,249,0.48) 0%, rgba(244,63,94,0.22) 55%, transparent 100%)',
              }}
            />
            {/* Pilar cian derecho lejano */}
            <div
              className="absolute top-[10%] right-[5%] h-[88%] w-14 blur-xl"
              style={{
                opacity: isLight ? 0.22 + 0.3 * glow : 0.24 + 0.4 * glow,
                background: isLight
                  ? 'linear-gradient(180deg, rgba(2,132,199,0.24) 0%, rgba(2,132,199,0.06) 75%, transparent 100%)'
                  : 'linear-gradient(180deg, rgba(34,211,238,0.5) 0%, rgba(14,165,233,0.14) 75%, transparent 100%)',
              }}
            />
          </div>

          {/* Discos bokeh suaves + trazos HUD geométricos */}
          <svg
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 1200 720"
            preserveAspectRatio="xMidYMid slice"
            style={{ opacity: (isLight ? 0.32 : 0.2) + 0.65 * atmo }}
          >
            <circle cx="135" cy="145" r="24" fill={isLight ? '#0284c7' : '#22d3ee'} opacity={isLight ? '0.12' : '0.16'} />
            <circle cx="192" cy="240" r="14" fill={isLight ? '#e11d48' : '#f43f5e'} opacity={isLight ? '0.14' : '0.2'} />
            <circle cx="1045" cy="180" r="28" fill={isLight ? '#a21caf' : '#e879f9'} opacity={isLight ? '0.11' : '0.15'} />
            <circle cx="985" cy="310" r="16" fill={isLight ? '#0284c7' : '#22d3ee'} opacity={isLight ? '0.15' : '0.22'} />
            <circle cx="1090" cy="430" r="20" fill={isLight ? '#e11d48' : '#f43f5e'} opacity={isLight ? '0.12' : '0.16'} />
            <circle cx="118" cy="495" r="18" fill={isLight ? '#0284c7' : '#22d3ee'} opacity={isLight ? '0.13' : '0.18'} />
            {/* Líneas HUD laterales sutiles */}
            <path
              d="M42 64 L42 180 M42 64 L84 64"
              stroke={isLight ? '#0284c7' : '#22d3ee'}
              strokeWidth={isLight ? '1.5' : '1.2'}
              opacity={isLight ? '0.62' : '0.45'}
              fill="none"
            />
            <path
              d="M1158 656 L1158 540 M1158 656 L1116 656"
              stroke={isLight ? '#e11d48' : '#f43f5e'}
              strokeWidth={isLight ? '1.5' : '1.2'}
              opacity={isLight ? '0.62' : '0.45'}
              fill="none"
            />
          </svg>
        </div>
      );
    },
    renderAvatarOverlay: (custom, mode: 'light' | 'dark' = 'dark') => {
      if (!custom.ornaments) return null;
      const glow = clampRatio(custom.glow);
      const isLight = mode === 'light';
      const reticleColor = isLight ? '#e11d48' : '#f43f5e';
      const bracketColor = isLight ? '#0284c7' : '#22d3ee';
      return (
        <svg
          className="pointer-events-none absolute -inset-2.5 h-[calc(100%+20px)] w-[calc(100%+20px)]"
          viewBox="0 0 120 120"
          aria-hidden="true"
          style={{
            filter: isLight
              ? `drop-shadow(0 0 ${Math.round(3 + 5 * glow)}px rgba(2, 132, 199, ${(0.2 + 0.25 * glow).toFixed(2)}))`
              : `drop-shadow(0 0 ${Math.round(4 + 7 * glow)}px rgba(34, 211, 238, ${(0.3 + 0.45 * glow).toFixed(2)}))`,
          }}
        >
          {/* Anillo fino bermellón */}
          <circle
            cx="60"
            cy="60"
            r="51"
            fill="none"
            stroke={reticleColor}
            strokeWidth="1.75"
          />
          {/* Corchetes HUD cian/teal */}
          <path
            d="M22 14 L10 14 L10 26 M98 14 L110 14 L110 26 M22 106 L10 106 L10 94 M98 106 L110 106 L110 94"
            fill="none"
            stroke={bracketColor}
            strokeWidth="2"
            strokeLinecap="square"
          />
          <line x1="60" y1="3" x2="60" y2="11" stroke={bracketColor} strokeWidth="1.8" />
          <line x1="60" y1="109" x2="60" y2="117" stroke={bracketColor} strokeWidth="1.8" />
        </svg>
      );
    },
  },
];
