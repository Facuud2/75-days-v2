'use client';

import type { ReactNode, RefObject } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Camera,
  ImagePlus,
  Keyboard,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';

interface MealScannerCameraProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  cameraStatus: 'starting' | 'ready' | 'fallback';
  flashOn: boolean;
  flashSupported: boolean;
  onToggleFlash: () => void;
  onClose?: () => void;
  onShutter: () => void;
  onOpenGallery: () => void;
  onOpenKeyboard: () => void;
  onOpenCustomMeals?: () => void;
  thumbnailUrl: string | null;
  analysisError: string | null;
  onDismissError: () => void;
  isAppendMode?: boolean;
  onCancelAppend?: () => void;
  trayOverlay?: ReactNode;
}

export function MealScannerCamera({
  videoRef,
  cameraStatus,
  flashOn,
  flashSupported,
  onToggleFlash,
  onClose,
  onShutter,
  onOpenGallery,
  onOpenKeyboard,
  onOpenCustomMeals,
  thumbnailUrl,
  analysisError,
  onDismissError,
  isAppendMode = false,
  onCancelAppend,
  trayOverlay,
}: MealScannerCameraProps) {
  const isTrayOpen = Boolean(trayOverlay);

  return (
    <div className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-[#18181b] text-[#ffffff] select-none">
      {/* Live Camera Viewport (shared seamlessly between CAMERA and TRAY) */}
      <div
        className={`relative flex flex-1 flex-col justify-between overflow-hidden bg-black ${
          isTrayOpen ? '' : 'rounded-b-[26px]'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
            cameraStatus === 'ready' ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Top & bottom gradient scrims for crisp contrast */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 via-black/25 to-transparent"
          aria-hidden="true"
        />
        {!isTrayOpen ? (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/75 via-black/30 to-transparent"
            aria-hidden="true"
          />
        ) : null}

        {/* Top Bar: Close + Optional Append Back + Flash */}
        <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar cámara"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/45 text-[#ffffff] backdrop-blur-md transition-transform duration-100 active:scale-95"
            >
              <X className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
            </button>

            {isAppendMode && !isTrayOpen && onCancelAppend ? (
              <button
                type="button"
                onClick={onCancelAppend}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-black/50 px-3.5 text-[13px] font-semibold text-[#ffffff] backdrop-blur-md transition-transform duration-100 active:scale-95"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Volver a Mi comida
              </button>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onToggleFlash}
            aria-label={flashOn ? 'Desactivar flash' : 'Activar flash'}
            aria-pressed={flashOn}
            className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition-all duration-100 active:scale-95 ${
              flashOn
                ? 'bg-amber-400 text-black shadow-lg'
                : 'bg-black/45 text-[#ffffff]'
            } ${!flashSupported && cameraStatus === 'ready' ? 'opacity-65' : ''}`}
          >
            {flashOn ? (
              <Zap className="h-5 w-5 fill-current" aria-hidden="true" />
            ) : (
              <ZapOff className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Center Viewfinder (hidden when TRAY sheet is up) */}
        {!isTrayOpen ? (
          <>
            <div className="pointer-events-none relative z-10 flex flex-1 flex-col items-center justify-center px-6">
              <div className="mb-6 max-w-[310px] rounded-2xl bg-black/50 px-4 py-2.5 text-center backdrop-blur-md">
                <p className="text-[13.5px] font-medium leading-snug text-[#ffffff]">
                  {isAppendMode
                    ? 'Sumá otro alimento o bebida a tu comida'
                    : 'Escaneá una comida o una etiqueta nutricional'}
                </p>
              </div>

              <div className="relative h-64 w-64 sm:h-72 sm:w-72">
                <span className="absolute left-0 top-0 h-11 w-11 rounded-tl-[26px] border-l-[4.5px] border-t-[4.5px] border-[#ffffff] drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]" />
                <span className="absolute right-0 top-0 h-11 w-11 rounded-tr-[26px] border-r-[4.5px] border-t-[4.5px] border-[#ffffff] drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]" />
                <span className="absolute bottom-0 left-0 h-11 w-11 rounded-bl-[26px] border-b-[4.5px] border-l-[4.5px] border-[#ffffff] drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]" />
                <span className="absolute bottom-0 right-0 h-11 w-11 rounded-br-[26px] border-b-[4.5px] border-r-[4.5px] border-[#ffffff] drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]" />

                {cameraStatus !== 'ready' ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                    <div className="mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#ffffff]/15 text-[#ffffff] backdrop-blur-md">
                      <Camera className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
                    </div>
                    <p className="text-[15px] font-semibold text-[#ffffff]">
                      {cameraStatus === 'starting'
                        ? 'Iniciando cámara...'
                        : 'Sacá o subí una foto'}
                    </p>
                    <p className="mt-1 text-[12px] leading-snug text-[#ffffff]/80">
                      Tocá el botón central o usá Galería / Teclado.
                    </p>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="relative z-10 flex flex-col items-center gap-3 px-4 pb-5">
              {analysisError ? (
                <div
                  role="alert"
                  className="mx-auto flex w-full max-w-sm items-start justify-between gap-2.5 rounded-2xl border border-red-400/35 bg-black/80 px-3.5 py-2.5 text-[13px] text-red-200 backdrop-blur-md"
                >
                  <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                    {analysisError}
                  </span>
                  <button
                    type="button"
                    onClick={onDismissError}
                    aria-label="Cerrar aviso"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#ffffff]/75 active:scale-95"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : null}

              {onOpenCustomMeals && !isAppendMode ? (
                <button
                  type="button"
                  onClick={onOpenCustomMeals}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-[#ffffff]/15 bg-black/50 px-5 py-2.5 text-[14px] font-semibold text-[#ffffff] backdrop-blur-md transition-transform duration-100 active:scale-95"
                >
                  <Bookmark className="h-4 w-4 fill-current" aria-hidden="true" />
                  Mis comidas
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </div>

      {/* Bottom Camera Dock (CAMERA) or Tray Sheet Overlay (TRAY) */}
      {isTrayOpen ? (
        trayOverlay
      ) : (
        <div className="relative z-10 bg-[#18181b] px-8 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto grid max-w-sm grid-cols-3 items-center gap-4">
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onOpenGallery}
                aria-label="Seleccionar foto de la galería"
                className="flex h-12 w-12 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#ffffff]/20 bg-[#ffffff]/12 text-[#ffffff] transition-transform duration-100 active:scale-95"
              >
                {thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumbnailUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImagePlus className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={onShutter}
                aria-label="Sacar foto y calcular calorías"
                className="flex h-[76px] w-[76px] cursor-pointer items-center justify-center rounded-full border-[3.5px] border-[#ffffff] bg-transparent p-[4px] shadow-xl transition-transform duration-100 active:scale-90"
              >
                <span className="h-full w-full rounded-full bg-[#ffffff]" />
              </button>
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={onOpenKeyboard}
                aria-label="Describir comida con teclado"
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#ffffff]/15 text-[#ffffff] transition-transform duration-100 active:scale-95"
              >
                <Keyboard className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
