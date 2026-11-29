import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  Audio,
  useCurrentFrame,
  useVideoConfig,
  spring,
  interpolate,
} from 'remotion';

export interface WordItem {
  word: string;
  start: number;
  end: number;
}

export interface CardItem {
  start: number;
  duration?: number;
  type?: 'checklist' | 'pills' | 'stat' | 'hero_title' | 'card';
  layout?: 'split' | 'fullscreen';
  title: string;
  subtitle?: string;
  statValue?: string;
  items?: string[];
}

export interface BrollItem {
  start: number;
  duration?: number;
  url: string;
}

export interface ProVideoProps {
  modalidad?: 'talking_head' | 'faceless';
  videoUrl: string;
  audioUrl?: string;
  formato: '9:16' | '16:9';
  durationInFrames: number;
  words: WordItem[];
  cards: CardItem[];
  brolls: BrollItem[];
}

// Fondo editorial con cuadrícula de puntos (estética agencia/Claude)
const EditorialBackdrop: React.FC<{ frame: number; variant?: 'dark' | 'light' }> = ({
  frame,
  variant = 'dark',
}) => {
  const offset = (frame * 0.4) % 32;
  const isLight = variant === 'light';

  return (
    <AbsoluteFill
      style={{
        background: isLight
          ? 'radial-gradient(circle at 50% 25%, #ffffff 0%, #e4e4e7 100%)'
          : 'radial-gradient(circle at 25% 20%, #172554 0%, #09090b 52%, #2a0a10 100%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: -32,
          backgroundImage: isLight
            ? 'radial-gradient(rgba(24, 24, 27, 0.14) 1.5px, transparent 1.5px)'
            : 'radial-gradient(rgba(255, 255, 255, 0.12) 1.5px, transparent 1.5px)',
          backgroundSize: '32px 32px',
          transform: `translate(${offset}px, ${offset}px)`,
        }}
      />
    </AbsoluteFill>
  );
};

export const ProVideo: React.FC<ProVideoProps> = ({
  modalidad = 'talking_head',
  videoUrl,
  audioUrl,
  formato,
  durationInFrames,
  words,
  cards,
  brolls,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const isFaceless = modalidad === 'faceless' || !videoUrl;
  const syncShift = isFaceless ? 0.04 : 0.16;
  const currentTime = Math.max(0, frame / fps - syncShift);
  const isVertical = formato === '9:16';

  const globalProgress = interpolate(frame, [0, durationInFrames], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Escena gráfica activa
  const activeCard = cards.find((c) => {
    const dur = c.duration || 3.2;
    return currentTime >= c.start && currentTime <= c.start + dur;
  });

  // B-Roll activo (solo si no hay tarjeta gráfica encima)
  const activeBroll = !activeCard
    ? brolls.find((b) => {
        const dur = b.duration || 3.0;
        return currentTime >= b.start && currentTime <= b.start + dur;
      })
    : undefined;

  // Determinar si estamos en modo Split-Screen (Talking Head con tarjeta arriba) o Fullscreen
  const isSplitMode =
    !isFaceless && Boolean(activeCard) && (activeCard?.layout || 'split') === 'split';

  const splitProgress = spring({
    frame: activeCard
      ? Math.max(0, Math.round((currentTime - activeCard.start) * fps))
      : 0,
    fps,
    config: { damping: 16, stiffness: 150 },
  });

  const baseZoom = 1 + 0.025 * Math.sin((currentTime * Math.PI) / 6);

  // Subtítulos en bloques de 3 palabras
  const activeIdx = words.findIndex(
    (w) => currentTime >= w.start && currentTime <= w.end + 0.22
  );
  const chunkIndex = activeIdx >= 0 ? Math.floor(activeIdx / 3) : -1;
  const currentChunk =
    chunkIndex >= 0 ? words.slice(chunkIndex * 3, chunkIndex * 3 + 3) : [];

  const isPowerWord = (raw: string) => {
    const clean = raw.replace(/[.,!?¡¿"']/g, '').trim();
    return /\d|%|\+|\$|S\//.test(clean) || clean.length >= 8;
  };

  // Renderizado de la escena gráfica editorial (Checklists, Píldoras, Títulos, Stats)
  const renderEditorialStage = (card: CardItem, fullScreen: boolean) => {
    const dur = card.duration || 3.2;
    const localFrame = Math.max(0, Math.round((currentTime - card.start) * fps));
    const enter = spring({ frame: localFrame, fps, config: { damping: 14, stiffness: 150 } });
    const exit = interpolate(currentTime - card.start, [dur - 0.35, dur], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

    const cType = card.type || 'hero_title';
    const items = card.items || [];

    // 1. CHECKLIST EN TARJETA BLANCA (Estilo "EN 4 PASOS")
    if (cType === 'checklist' && items.length > 0) {
      return (
        <div
          style={{
            transform: `translateY(${(1 - enter) * 36}px) scale(${0.92 + 0.08 * enter})`,
            opacity: enter * exit,
            backgroundColor: '#ffffff',
            borderRadius: 28,
            padding: fullScreen ? (isVertical ? '36px 42px' : '28px 36px') : '24px 30px',
            width: isVertical ? '84%' : '54%',
            boxShadow: '0 28px 70px rgba(0, 0, 0, 0.65)',
          }}
        >
          <div
            style={{
              fontFamily: 'Impact, "Arial Black", sans-serif',
              fontSize: fullScreen ? (isVertical ? 64 : 50) : isVertical ? 48 : 38,
              lineHeight: 1,
              color: '#0f172a',
              textAlign: 'center',
              letterSpacing: 1,
              marginBottom: fullScreen ? 26 : 16,
              textTransform: 'uppercase',
            }}
          >
            {card.title}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: fullScreen ? 16 : 10 }}>
            {items.slice(0, 4).map((item, idx) => {
              const checkStartFrame = idx * Math.round(fps * 0.45);
              const isChecked = localFrame >= checkStartFrame;
              const checkSpring = spring({
                frame: Math.max(0, localFrame - checkStartFrame),
                fps,
                config: { damping: 12, stiffness: 180 },
              });

              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 16,
                    paddingBottom: idx < items.length - 1 ? (fullScreen ? 14 : 8) : 0,
                    borderBottom:
                      idx < items.length - 1 ? '1px solid #e2e8f0' : 'none',
                  }}
                >
                  <div
                    style={{
                      width: fullScreen ? 38 : 30,
                      height: fullScreen ? 38 : 30,
                      borderRadius: 9,
                      backgroundColor: isChecked ? '#e11d48' : '#ffffff',
                      border: isChecked ? 'none' : '2.5px solid #1e293b',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      fontWeight: 900,
                      fontSize: fullScreen ? 22 : 17,
                      transform: `scale(${isChecked ? 0.85 + 0.15 * checkSpring : 1})`,
                      flexShrink: 0,
                    }}
                  >
                    {isChecked ? '✓' : ''}
                  </div>
                  <span
                    style={{
                      color: '#0f172a',
                      fontWeight: 800,
                      fontSize: fullScreen ? (isVertical ? 32 : 24) : isVertical ? 25 : 20,
                      letterSpacing: -0.3,
                    }}
                  >
                    {item}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // 2. PÍLDORAS DE CATEGORÍAS CON PUNTO ROJO (Estilo "• BRUTOS • REFERENCIAS • EXPORTADOS")
    if (cType === 'pills' && items.length > 0) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: fullScreen ? 28 : 18,
            opacity: enter * exit,
            width: '90%',
          }}
        >
          <div
            style={{
              fontFamily: 'Impact, "Arial Black", sans-serif',
              fontSize: fullScreen ? (isVertical ? 76 : 58) : isVertical ? 54 : 42,
              color: '#ffffff',
              letterSpacing: 1.5,
              textTransform: 'uppercase',
              textShadow: '0 8px 25px rgba(0,0,0,0.6)',
              transform: `translateY(${(1 - enter) * -24}px)`,
            }}
          >
            {card.title}
          </div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 14,
            }}
          >
            {items.slice(0, 3).map((pill, idx) => {
              const pSpring = spring({
                frame: Math.max(0, localFrame - idx * 5),
                fps,
                config: { damping: 13, stiffness: 170 },
              });
              return (
                <div
                  key={idx}
                  style={{
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    padding: fullScreen ? '16px 28px' : '12px 22px',
                    borderRadius: 999,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    boxShadow: '0 14px 35px rgba(0,0,0,0.45)',
                    opacity: pSpring,
                    transform: `translateY(${(1 - pSpring) * 22}px) scale(${
                      0.9 + 0.1 * pSpring
                    })`,
                  }}
                >
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 999,
                      backgroundColor: '#e11d48',
                      display: 'inline-block',
                    }}
                  />
                  <span
                    style={{
                      fontFamily: 'Impact, "Arial Black", sans-serif',
                      fontSize: fullScreen ? (isVertical ? 32 : 24) : isVertical ? 24 : 20,
                      letterSpacing: 0.8,
                      textTransform: 'uppercase',
                    }}
                  >
                    {pill}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // 3. DATO NUMÉRICO GIGANTE (STAT)
    if (cType === 'stat' && card.statValue) {
      return (
        <div
          style={{
            transform: `scale(${0.86 + 0.14 * enter})`,
            opacity: enter * exit,
            textAlign: 'center',
            padding: '20px 36px',
            maxWidth: '88%',
          }}
        >
          <div
            style={{
              fontFamily: 'Impact, "Arial Black", sans-serif',
              fontSize: fullScreen ? (isVertical ? 148 : 112) : isVertical ? 104 : 80,
              lineHeight: 0.95,
              color: '#facc15',
              textShadow: '0 12px 40px rgba(250, 204, 21, 0.35)',
            }}
          >
            {card.statValue}
          </div>
          <div
            style={{
              display: 'inline-block',
              marginTop: 14,
              backgroundColor: '#ffffff',
              color: '#09090b',
              fontFamily: 'Impact, "Arial Black", sans-serif',
              fontSize: fullScreen ? (isVertical ? 40 : 30) : isVertical ? 30 : 24,
              padding: '8px 24px',
              borderRadius: 12,
              textTransform: 'uppercase',
              letterSpacing: 1,
            }}
          >
            {card.title}
          </div>
        </div>
      );
    }

    // 4. TÍTULO EDITORIAL CONDENSADO + SUBTÍTULO CURSIVA (HERO TITLE)
    return (
      <div
        style={{
          transform: `translateY(${(1 - enter) * 28}px) scale(${0.92 + 0.08 * enter})`,
          opacity: enter * exit,
          textAlign: 'center',
          maxWidth: '86%',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            backgroundColor: '#e11d48',
            color: '#ffffff',
            fontSize: 16,
            fontWeight: 900,
            padding: '5px 14px',
            borderRadius: 999,
            letterSpacing: 1.5,
            marginBottom: 14,
          }}
        >
          ● CLAVE
        </div>
        <div
          style={{
            fontFamily: 'Impact, "Arial Black", sans-serif',
            fontSize: fullScreen ? (isVertical ? 78 : 58) : isVertical ? 54 : 42,
            lineHeight: 1.02,
            color: '#ffffff',
            textTransform: 'uppercase',
            letterSpacing: 1,
            textShadow: '0 10px 30px rgba(0,0,0,0.65)',
          }}
        >
          {card.title}
        </div>
        {card.subtitle && (
          <div
            style={{
              marginTop: 12,
              fontFamily: 'Georgia, serif',
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: fullScreen ? (isVertical ? 38 : 28) : isVertical ? 28 : 22,
              color: '#fb7185',
            }}
          >
            {card.subtitle}
          </div>
        )}
      </div>
    );
  };

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#09090b',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
      }}
    >
      {/* Audio pista independiente en modo Faceless */}
      {isFaceless && audioUrl && <Audio src={audioUrl} />}

      {/* Fondo editorial cuadriculado (visible en Faceless o cuando hay escena gráfica) */}
      {(isFaceless || activeCard) && <EditorialBackdrop frame={frame} variant="dark" />}

      {/* B-Roll a pantalla completa en modo Faceless */}
      {isFaceless && activeBroll && (
        <AbsoluteFill>
          <OffthreadVideo
            src={activeBroll.url}
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${baseZoom + 0.04})`,
            }}
          />
          <AbsoluteFill
            style={{
              background:
                'linear-gradient(180deg, rgba(9,9,11,0.5) 0%, rgba(9,9,11,0.2) 45%, rgba(9,9,11,0.82) 100%)',
            }}
          />
        </AbsoluteFill>
      )}

      {/* Video Principal (Talking Head): pantalla completa o marco redondeado inferior en Split-Screen */}
      {!isFaceless && videoUrl && (
        <div
          style={{
            position: 'absolute',
            left: isSplitMode ? (isVertical ? 36 : 48) : 0,
            right: isSplitMode ? (isVertical ? 36 : 48) : 0,
            bottom: isSplitMode ? (isVertical ? 36 : 32) : 0,
            top: isSplitMode ? (isVertical ? '48%' : '45%') : 0,
            borderRadius: isSplitMode ? 32 : 0,
            overflow: 'hidden',
            boxShadow: isSplitMode ? '0 -12px 50px rgba(0,0,0,0.85)' : 'none',
            border: isSplitMode ? '2px solid rgba(255,255,255,0.14)' : 'none',
            transform: isSplitMode ? `translateY(${(1 - splitProgress) * 24}px)` : 'none',
          }}
        >
          <OffthreadVideo
            src={videoUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${baseZoom})`,
            }}
          />
        </div>
      )}

      {/* Barra superior de progreso */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: isVertical ? 8 : 6,
          backgroundColor: 'rgba(255, 255, 255, 0.14)',
          zIndex: 60,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${globalProgress}%`,
            background: 'linear-gradient(90deg, #e11d48 0%, #facc15 100%)',
          }}
        />
      </div>

      {/* B-Roll en ventana flotante (solo en Talking Head cuando no hay escena gráfica) */}
      {!isFaceless && activeBroll && !activeCard && (() => {
        const localFrame = Math.max(0, Math.round((currentTime - activeBroll.start) * fps));
        const pop = spring({ frame: localFrame, fps, config: { damping: 14, stiffness: 155 } });
        return (
          <div
            style={{
              position: 'absolute',
              top: isVertical ? 95 : 44,
              left: '50%',
              transform: `translate(-50%, ${(1 - pop) * -28}px) scale(${0.9 + 0.1 * pop})`,
              opacity: pop,
              width: isVertical ? 640 : 480,
              height: isVertical ? 360 : 270,
              borderRadius: 26,
              overflow: 'hidden',
              border: '3px solid rgba(255, 255, 255, 0.85)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.78)',
            }}
          >
            <OffthreadVideo
              src={activeBroll.url}
              muted
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>
        );
      })()}

      {/* Escenario Editorial (Mitad superior en Split-Screen o Pantalla Completa) */}
      {activeCard && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: isSplitMode ? (isVertical ? '52%' : '55%') : 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 30,
          }}
        >
          {renderEditorialStage(activeCard, !isSplitMode)}
        </div>
      )}

      {/* Subtítulos Dinámicos Limpios con Subrayado / Énfasis */}
      {currentChunk.length > 0 && (
        <div
          style={{
            position: 'absolute',
            bottom: isFaceless
              ? isVertical
                ? 250
                : 85
              : isSplitMode
              ? isVertical
                ? '49%'
                : '50%'
              : isVertical
              ? 210
              : 68,
            left: 40,
            right: 40,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            zIndex: 45,
          }}
        >
          {currentChunk.map((w, i) => {
            const isActive = currentTime >= w.start && currentTime <= w.end + 0.16;
            const power = isPowerWord(w.word);

            return (
              <span
                key={i}
                style={{
                  color: isActive ? (power ? '#facc15' : '#ffffff') : 'rgba(255,255,255,0.92)',
                  fontWeight: 900,
                  fontSize: isVertical ? 54 : 42,
                  lineHeight: 1.15,
                  textShadow: '0 4px 18px rgba(0, 0, 0, 0.95), 0 2px 4px rgba(0,0,0,1)',
                  borderBottom: isActive ? '5px solid #e11d48' : '5px solid transparent',
                  paddingBottom: 2,
                  transform: `scale(${isActive ? 1.07 : 1})`,
                }}
              >
                {w.word.trim()}
              </span>
            );
          })}
        </div>
      )}
    </AbsoluteFill>
  );
};
