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
import { loadFont as loadAnton } from '@remotion/google-fonts/Anton';
import { loadFont as loadPlayfair } from '@remotion/google-fonts/PlayfairDisplay';
import { loadFont as loadJakarta } from '@remotion/google-fonts/PlusJakartaSans';

const { fontFamily: antonFont } = loadAnton();
const { fontFamily: playfairFont } = loadPlayfair('italic', { weights: ['700'] });
const { fontFamily: jakartaFont } = loadJakarta('normal', { weights: ['600', '700', '800'] });

export interface WordItem {
  word: string;
  start: number;
  end: number;
}

export interface CardItem {
  start: number;
  duration?: number;
  theme?: 'tech' | 'growth' | 'urgent' | 'creative';
  surface?: 'dark' | 'light';
  type?:
    | 'donut'
    | 'bars'
    | 'checklist'
    | 'pills'
    | 'stat'
    | 'hero_title'
    | 'comparison'
    | 'window_ui'
    | 'card';
  layout?: 'split' | 'floating' | 'fullscreen';
  title: string;
  subtitle?: string;
  statValue?: string;
  numericPercent?: number;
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

const THEME_PALETTES = {
  urgent: { accent: '#e11d48', secondary: '#fb7185', glow: 'rgba(225, 29, 72, 0.35)' },
  growth: { accent: '#10b981', secondary: '#facc15', glow: 'rgba(16, 185, 129, 0.35)' },
  tech: { accent: '#2563eb', secondary: '#38bdf8', glow: 'rgba(56, 189, 248, 0.35)' },
  creative: { accent: '#9333ea', secondary: '#f59e0b', glow: 'rgba(147, 51, 234, 0.35)' },
};

const EditorialBackdrop: React.FC<{
  frame: number;
  variant: 'dark' | 'light';
  accentGlow: string;
}> = ({ frame, variant, accentGlow }) => {
  const offset = (frame * 0.45) % 32;
  const isLight = variant === 'light';

  return (
    <AbsoluteFill
      style={{
        background: isLight
          ? 'radial-gradient(circle at 50% 25%, #ffffff 0%, #f1f5f9 65%, #e2e8f0 100%)'
          : `radial-gradient(circle at 25% 20%, #172554 0%, #09090b 55%, #18181b 100%)`,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: -32,
          backgroundImage: isLight
            ? 'radial-gradient(rgba(15, 23, 42, 0.14) 1.5px, transparent 1.5px)'
            : 'radial-gradient(rgba(255, 255, 255, 0.13) 1.5px, transparent 1.5px)',
          backgroundSize: '32px 32px',
          transform: `translate(${offset}px, ${offset}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '18%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 680,
          height: 680,
          borderRadius: 999,
          background: accentGlow,
          filter: 'blur(120px)',
          opacity: isLight ? 0.25 : 0.45,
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
  const syncShift = isFaceless ? 0.02 : 0.16;
  const currentTime = Math.max(0, frame / fps - syncShift);
  const isVertical = formato === '9:16';

  const globalProgress = interpolate(frame, [0, durationInFrames], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const activeCard =
    cards.find((c) => {
      const dur = c.duration || 3.4;
      return currentTime >= c.start && currentTime < c.start + dur;
    }) || (isFaceless && cards.length > 0 ? cards[cards.length - 1] : undefined);

  const activeBroll =
    !isFaceless && !activeCard
      ? brolls.find((b) => {
          const dur = b.duration || 2.8;
          return currentTime >= b.start && currentTime <= b.start + dur;
        })
      : undefined;

  const palette = THEME_PALETTES[activeCard?.theme || 'urgent'];
  const isLightScene = Boolean(activeCard) && activeCard?.surface === 'light';

  const isSplitMode =
    !isFaceless && Boolean(activeCard) && (activeCard?.layout || 'split') === 'split';

  const sceneLocalFrame = activeCard
    ? Math.max(0, Math.round((currentTime - activeCard.start) * fps))
    : 0;

  const splitProgress = spring({
    frame: sceneLocalFrame,
    fps,
    config: { damping: 16, stiffness: 150 },
  });

  // Destello sutil (Wipe flash) en los primeros 6 frames de cada escena
  const transitionFlash =
    activeCard && sceneLocalFrame < 7
      ? interpolate(sceneLocalFrame, [0, 6], [0.22, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 0;

  const baseZoom = 1 + 0.025 * Math.sin((currentTime * Math.PI) / 6);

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

  const renderEditorialStage = (card: CardItem, fullScreen: boolean) => {
    const dur = card.duration || 3.4;
    const localFrame = Math.max(0, Math.round((currentTime - card.start) * fps));
    const enter = spring({ frame: localFrame, fps, config: { damping: 14, stiffness: 155 } });
    const exit = interpolate(currentTime - card.start, [dur - 0.22, dur], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

    const cType = card.type || 'hero_title';
    const items = card.items || [];
    const light = card.surface === 'light';
    const inkColor = light ? '#0f172a' : '#ffffff';
    const subInkColor = light ? '#334155' : '#e2e8f0';

    const stepInterval =
      items.length > 0
        ? Math.max(8, Math.round((dur * fps * 0.65) / items.length))
        : 12;

    // 1. ANILLO RADIAL ANIMADO (DONUT CHART SVG)
    if (cType === 'donut') {
      const pct = Math.min(100, Math.max(5, card.numericPercent || 85));
      const animPct = Math.round(pct * Math.min(1, enter));
      const radius = fullScreen ? (isVertical ? 145 : 110) : 95;
      const circumference = 2 * Math.PI * radius;
      const strokeDashoffset = circumference - (circumference * animPct) / 100;

      return (
        <div
          style={{
            transform: `scale(${0.88 + 0.12 * enter})`,
            opacity: enter * exit,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 20,
            maxWidth: '86%',
          }}
        >
          <div style={{ position: 'relative', width: radius * 2 + 44, height: radius * 2 + 44 }}>
            <svg width={radius * 2 + 44} height={radius * 2 + 44}>
              <circle
                cx={radius + 22}
                cy={radius + 22}
                r={radius}
                fill="none"
                stroke={light ? 'rgba(15,23,42,0.1)' : 'rgba(255,255,255,0.14)'}
                strokeWidth={fullScreen ? 26 : 20}
              />
              <circle
                cx={radius + 22}
                cy={radius + 22}
                r={radius}
                fill="none"
                stroke={palette.accent}
                strokeWidth={fullScreen ? 26 : 20}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                transform={`rotate(-90 ${radius + 22} ${radius + 22})`}
              />
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: antonFont,
                fontSize: fullScreen ? (isVertical ? 96 : 72) : 62,
                color: inkColor,
              }}
            >
              {card.statValue || `${animPct}%`}
            </div>
          </div>
          <div
            style={{
              backgroundColor: palette.accent,
              color: '#ffffff',
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 44 : 34) : 30,
              padding: '10px 28px',
              borderRadius: 14,
              textTransform: 'uppercase',
              letterSpacing: 1.2,
              textAlign: 'center',
              boxShadow: '0 14px 35px rgba(0,0,0,0.35)',
            }}
          >
            {card.title}
          </div>
        </div>
      );
    }

    // 2. BARRAS COMPARATIVAS ANIMADAS (BARS)
    if (cType === 'bars') {
      const leftLabel = items[0] || 'Antes';
      const rightLabel = items[1] || 'Con IA';
      const bar1Height = interpolate(enter, [0, 1], [10, 110]);
      const bar2Height = interpolate(enter, [0, 1], [10, 260]);

      return (
        <div
          style={{
            opacity: enter * exit,
            transform: `translateY(${(1 - enter) * 28}px)`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 24,
            width: isVertical ? '84%' : '56%',
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 66 : 50) : 42,
              color: inkColor,
              textTransform: 'uppercase',
              textAlign: 'center',
              lineHeight: 1.05,
            }}
          >
            {card.title}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              gap: 44,
              height: 290,
              padding: '20px 32px',
              backgroundColor: light ? '#ffffff' : 'rgba(24,24,27,0.88)',
              borderRadius: 28,
              width: '100%',
              boxShadow: '0 22px 60px rgba(0,0,0,0.45)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 96,
                  height: bar1Height,
                  borderRadius: '16px 16px 6px 6px',
                  backgroundColor: '#94a3b8',
                }}
              />
              <span style={{ fontWeight: 800, fontSize: 22, color: subInkColor }}>{leftLabel}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  fontFamily: antonFont,
                  fontSize: 34,
                  color: palette.accent,
                }}
              >
                {card.statValue || '10X'}
              </div>
              <div
                style={{
                  width: 96,
                  height: bar2Height,
                  borderRadius: '16px 16px 6px 6px',
                  background: `linear-gradient(180deg, ${palette.secondary} 0%, ${palette.accent} 100%)`,
                }}
              />
              <span style={{ fontWeight: 900, fontSize: 22, color: inkColor }}>{rightLabel}</span>
            </div>
          </div>
        </div>
      );
    }

    // 3. CHECKLIST EN TARJETA BLANCA
    if (cType === 'checklist' && items.length > 0) {
      return (
        <div
          style={{
            transform: `translateY(${(1 - enter) * 32}px) scale(${0.93 + 0.07 * enter})`,
            opacity: enter * exit,
            backgroundColor: '#ffffff',
            borderRadius: 28,
            padding: fullScreen ? (isVertical ? '36px 42px' : '28px 36px') : '24px 30px',
            width: isVertical ? '84%' : '54%',
            boxShadow: '0 28px 70px rgba(0, 0, 0, 0.55)',
            border: '1px solid rgba(15, 23, 42, 0.08)',
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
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
              const checkStartFrame = idx * stepInterval;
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
                    borderBottom: idx < items.length - 1 ? '1px solid #e2e8f0' : 'none',
                    opacity: isChecked ? 1 : 0.45,
                  }}
                >
                  <div
                    style={{
                      width: fullScreen ? 38 : 30,
                      height: fullScreen ? 38 : 30,
                      borderRadius: 9,
                      backgroundColor: isChecked ? palette.accent : '#ffffff',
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

    // 4. PÍLDORAS CON PUNTO DE ACENTO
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
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 76 : 58) : isVertical ? 54 : 42,
              color: inkColor,
              letterSpacing: 1.5,
              textTransform: 'uppercase',
              transform: `translateY(${(1 - enter) * -24}px)`,
            }}
          >
            {card.title}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 14 }}>
            {items.slice(0, 3).map((pill, idx) => {
              const pSpring = spring({
                frame: Math.max(0, localFrame - idx * stepInterval),
                fps,
                config: { damping: 13, stiffness: 170 },
              });
              return (
                <div
                  key={idx}
                  style={{
                    backgroundColor: light ? '#0f172a' : '#ffffff',
                    color: light ? '#ffffff' : '#0f172a',
                    padding: fullScreen ? '16px 28px' : '12px 22px',
                    borderRadius: 999,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    boxShadow: '0 14px 35px rgba(0,0,0,0.35)',
                    opacity: pSpring,
                    transform: `translateY(${(1 - pSpring) * 22}px) scale(${0.9 + 0.1 * pSpring})`,
                  }}
                >
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 999,
                      backgroundColor: palette.accent,
                      display: 'inline-block',
                    }}
                  />
                  <span
                    style={{
                      fontFamily: antonFont,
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

    // 5. VENTANA MACOS INTERACTIVA CON CURSOR (WINDOW_UI)
    if (cType === 'window_ui') {
      const cursorMove = interpolate(localFrame, [0, Math.round(dur * fps * 0.7)], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      return (
        <div
          style={{
            transform: `translateY(${(1 - enter) * 32}px) scale(${0.92 + 0.08 * enter})`,
            opacity: enter * exit,
            backgroundColor: '#fafaf9',
            borderRadius: 24,
            width: isVertical ? '85%' : '58%',
            boxShadow: '0 30px 80px rgba(0, 0, 0, 0.55)',
            overflow: 'hidden',
            border: '1px solid rgba(15, 23, 42, 0.12)',
            position: 'relative',
          }}
        >
          <div
            style={{
              backgroundColor: '#f4f4f5',
              padding: '14px 20px',
              borderBottom: '1px solid #e4e4e7',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#ef4444' }} />
            <span style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#f59e0b' }} />
            <span style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#22c55e' }} />
            <span style={{ marginLeft: 12, fontWeight: 800, fontSize: 18, color: '#18181b' }}>
              {card.title}
            </span>
          </div>
          <div style={{ padding: fullScreen ? '28px 32px' : '20px 24px' }}>
            {card.subtitle && (
              <div style={{ fontSize: fullScreen ? 28 : 22, fontWeight: 800, color: '#09090b', marginBottom: 16 }}>
                {card.subtitle}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(items.length > 0 ? items : ['Automatización IA', 'Render Remotion']).slice(0, 3).map((row, idx) => {
                const activeToggle = localFrame >= idx * stepInterval;
                return (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: activeToggle ? '#fef2f2' : '#ffffff',
                      border: activeToggle ? `2px solid ${palette.accent}` : '1px solid #e4e4e7',
                      borderRadius: 14,
                      padding: '14px 18px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontWeight: 800, fontSize: fullScreen ? 24 : 19, color: '#18181b' }}>
                      {row}
                    </span>
                    <span
                      style={{
                        width: 38,
                        height: 22,
                        borderRadius: 99,
                        backgroundColor: activeToggle ? palette.accent : '#d4d4d8',
                        position: 'relative',
                        display: 'inline-block',
                      }}
                    >
                      <span
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 99,
                          backgroundColor: '#ffffff',
                          position: 'absolute',
                          top: 3,
                          left: activeToggle ? 19 : 3,
                        }}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <svg
            width="34"
            height="34"
            viewBox="0 0 24 24"
            style={{
              position: 'absolute',
              right: `${26 - cursorMove * 8}%`,
              bottom: `${48 - cursorMove * 30}%`,
              filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.35))',
            }}
          >
            <path
              d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87a.5.5 0 0 0 .35-.85L6.35 2.85a.5.5 0 0 0-.85.35Z"
              fill="#09090b"
              stroke="#ffffff"
              strokeWidth="1.8"
            />
          </svg>
        </div>
      );
    }

    // 6. COMPARATIVA ANTES VS DESPUÉS
    if (cType === 'comparison' && items.length >= 2) {
      const secondAppear = spring({
        frame: Math.max(0, localFrame - Math.round(dur * fps * 0.42)),
        fps,
        config: { damping: 14, stiffness: 150 },
      });
      return (
        <div
          style={{
            width: isVertical ? '86%' : '62%',
            opacity: enter * exit,
            transform: `scale(${0.92 + 0.08 * enter})`,
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 60 : 46) : 40,
              color: inkColor,
              textAlign: 'center',
              textTransform: 'uppercase',
            }}
          >
            {card.title}
          </div>
          <div
            style={{
              backgroundColor: '#18181b',
              border: '2px solid rgba(244, 63, 94, 0.55)',
              borderRadius: 22,
              padding: '22px 26px',
              transform: 'rotate(-1.5deg)',
            }}
          >
            <div style={{ color: '#fb7185', fontWeight: 900, fontSize: 18, marginBottom: 6 }}>
              ✕ ANTES
            </div>
            <div style={{ color: '#f4f4f5', fontWeight: 700, fontSize: fullScreen ? 28 : 22 }}>
              {items[0].replace(/^antes:\s*/i, '')}
            </div>
          </div>
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: 22,
              padding: '24px 26px',
              transform: `rotate(1.2deg) translateY(${(1 - secondAppear) * 24}px)`,
              opacity: secondAppear,
              boxShadow: '0 22px 55px rgba(0,0,0,0.45)',
              border: `2px solid ${palette.accent}`,
            }}
          >
            <div style={{ color: '#16a34a', fontWeight: 900, fontSize: 18, marginBottom: 6 }}>
              ✓ CON IA + REMOTION
            </div>
            <div style={{ color: '#09090b', fontWeight: 900, fontSize: fullScreen ? 30 : 23 }}>
              {items[1].replace(/^ahora:\s*/i, '')}
            </div>
          </div>
        </div>
      );
    }

    // 7. TÍTULO EDITORIAL CONDENSADO + SUBTÍTULO PLAYFAIR CURSIVA (HERO TITLE)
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
            backgroundColor: palette.accent,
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
            fontFamily: antonFont,
            fontSize: fullScreen ? (isVertical ? 82 : 62) : isVertical ? 58 : 44,
            lineHeight: 1.02,
            color: inkColor,
            textTransform: 'uppercase',
            letterSpacing: 1,
          }}
        >
          {card.title}
        </div>
        {card.subtitle && (
          <div
            style={{
              marginTop: 14,
              fontFamily: playfairFont,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: fullScreen ? (isVertical ? 40 : 30) : isVertical ? 30 : 24,
              color: palette.secondary,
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
        fontFamily: jakartaFont,
      }}
    >
      {isFaceless && audioUrl && <Audio src={audioUrl} />}

      {(isFaceless || activeCard) && (
        <EditorialBackdrop
          frame={frame}
          variant={isLightScene ? 'light' : 'dark'}
          accentGlow={palette.glow}
        />
      )}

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
            boxShadow: isSplitMode ? '0 -12px 50px rgba(0,0,0,0.65)' : 'none',
            border: isSplitMode ? '2px solid rgba(255,255,255,0.16)' : 'none',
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
          backgroundColor: isLightScene ? 'rgba(15,23,42,0.12)' : 'rgba(255, 255, 255, 0.14)',
          zIndex: 60,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${globalProgress}%`,
            background: `linear-gradient(90deg, ${palette.accent} 0%, ${palette.secondary} 100%)`,
          }}
        />
      </div>

      {/* B-Roll en ventana flotante (solo Talking Head) */}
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

      {/* Escenario Editorial */}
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
            paddingBottom: isFaceless && isVertical ? 140 : 0,
            zIndex: 30,
          }}
        >
          {renderEditorialStage(activeCard, !isSplitMode)}
        </div>
      )}

      {/* Destello de transición entre escenas */}
      {transitionFlash > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: '#ffffff',
            opacity: transitionFlash,
            pointerEvents: 'none',
            zIndex: 55,
          }}
        />
      )}

      {/* Subtítulos Dinámicos Adaptados al Fondo (Claro u Oscuro) */}
      {currentChunk.length > 0 && (
        <div
          style={{
            position: 'absolute',
            bottom: isFaceless
              ? isVertical
                ? 210
                : 75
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
            const onLight = isFaceless && isLightScene;

            const textColor = onLight
              ? isActive
                ? palette.accent
                : '#0f172a'
              : isActive
              ? power
                ? '#facc15'
                : '#ffffff'
              : 'rgba(255,255,255,0.92)';

            return (
              <span
                key={i}
                style={{
                  color: textColor,
                  fontWeight: 800,
                  fontSize: isVertical ? 54 : 42,
                  lineHeight: 1.15,
                  textShadow: onLight
                    ? '0 2px 10px rgba(255,255,255,0.9)'
                    : '0 4px 18px rgba(0, 0, 0, 0.95), 0 2px 4px rgba(0,0,0,1)',
                  borderBottom: isActive
                    ? `5px solid ${palette.accent}`
                    : '5px solid transparent',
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
