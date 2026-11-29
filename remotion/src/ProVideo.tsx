import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  Audio,
  Loop,
  Sequence,
  staticFile,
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
    | 'line_chart'
    | 'gauge_meter'
    | 'funnel_stage'
    | 'coin_badge'
    | 'clock_timer'
    | 'waveform_timeline'
    | 'typewriter_box'
    | 'deliverables_stack'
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
  urgent: { accent: '#e11d48', secondary: '#fb7185', glow: 'rgba(225, 29, 72, 0.38)' },
  growth: { accent: '#10b981', secondary: '#facc15', glow: 'rgba(16, 185, 129, 0.38)' },
  tech: { accent: '#3b82f6', secondary: '#38bdf8', glow: 'rgba(59, 130, 246, 0.38)' },
  creative: { accent: '#9333ea', secondary: '#f59e0b', glow: 'rgba(147, 51, 234, 0.38)' },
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
          ? 'radial-gradient(circle at 50% 35%, #ffffff 0%, #f1f5f9 65%, #e2e8f0 100%)'
          : 'radial-gradient(circle at 30% 20%, #172554 0%, #09090b 55%, #050507 100%)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: -32,
          backgroundImage: isLight
            ? 'radial-gradient(rgba(15, 23, 42, 0.13) 1.5px, transparent 1.5px)'
            : 'radial-gradient(rgba(255, 255, 255, 0.14) 1.5px, transparent 1.5px)',
          backgroundSize: '32px 32px',
          transform: `translate(${offset}px, ${offset}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '45%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 720,
          height: 720,
          borderRadius: 999,
          background: accentGlow,
          filter: 'blur(130px)',
          opacity: isLight ? 0.22 : 0.48,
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

  const palette =
    THEME_PALETTES[activeCard?.theme as keyof typeof THEME_PALETTES] || THEME_PALETTES.tech;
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

  const transitionFlash =
    activeCard && sceneLocalFrame < 6
      ? interpolate(sceneLocalFrame, [0, 5], [0.2, 0], {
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

  const renderEditorialStage = (card: CardItem, fullScreen: boolean) => {
    const dur = card.duration || 3.4;
    const localFrame = Math.max(0, Math.round((currentTime - card.start) * fps));
    const enter = spring({ frame: localFrame, fps, config: { damping: 14, stiffness: 155 } });
    const exit = interpolate(currentTime - card.start, [dur - 0.22, dur], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

    // Paralaje 3D continuo sutil
    const tiltY = Math.sin(localFrame / 18) * 3.5;
    const tiltX = Math.cos(localFrame / 22) * 2.5;
    const floatY = Math.sin(localFrame / 14) * 5;
    const tiltTransform = `perspective(1000px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) translateY(${floatY}px)`;

    const cType = card.type || 'hero_title';
    const items = card.items || [];
    const light = card.surface === 'light';
    const inkColor = light ? '#0f172a' : '#ffffff';
    const subInkColor = light ? '#334155' : '#e2e8f0';

    const stepInterval =
      items.length > 0
        ? Math.max(8, Math.round((dur * fps * 0.65) / items.length))
        : 12;

    // 1. GRÁFICO DE CURVA EXPONENCIAL (LINE_CHART)
    if (cType === 'line_chart') {
      const drawProgress = interpolate(localFrame, [0, Math.round(dur * fps * 0.55)], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      const pathLen = 520;
      const dashOffset = pathLen * (1 - drawProgress);
      return (
        <div
          style={{
            width: isVertical ? '86%' : '60%',
            opacity: enter * exit,
            transform: `${tiltTransform} scale(${0.92 + 0.08 * enter})`,
            backgroundColor: light ? '#ffffff' : 'rgba(15, 23, 42, 0.92)',
            border: `2px solid ${palette.accent}`,
            borderRadius: 28,
            padding: '28px 30px',
            boxShadow: '0 26px 65px rgba(0,0,0,0.55)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <span style={{ fontFamily: antonFont, fontSize: fullScreen ? 42 : 32, color: inkColor, textTransform: 'uppercase' }}>
              {card.title}
            </span>
            <span
              style={{
                backgroundColor: palette.accent,
                color: '#ffffff',
                fontFamily: antonFont,
                fontSize: 30,
                padding: '4px 16px',
                borderRadius: 12,
              }}
            >
              {card.statValue || '+300%'}
            </span>
          </div>
          <svg width="100%" height="210" viewBox="0 0 460 210">
            <defs>
              <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={palette.secondary} />
                <stop offset="100%" stopColor={palette.accent} />
              </linearGradient>
            </defs>
            <line x1="20" y1="180" x2="440" y2="180" stroke={light ? '#cbd5e1' : '#334155'} strokeWidth="2" />
            <line x1="20" y1="115" x2="440" y2="115" stroke={light ? '#e2e8f0' : '#1e293b'} strokeWidth="1.5" strokeDasharray="6 6" />
            <line x1="20" y1="50" x2="440" y2="50" stroke={light ? '#e2e8f0' : '#1e293b'} strokeWidth="1.5" strokeDasharray="6 6" />
            <path
              d="M 25 170 Q 150 155, 235 105 T 430 28"
              fill="none"
              stroke="url(#lineGrad)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={pathLen}
              strokeDashoffset={dashOffset}
            />
            {drawProgress > 0.92 && (
              <circle cx="430" cy="28" r="12" fill={palette.secondary} stroke="#ffffff" strokeWidth="4" />
            )}
          </svg>
        </div>
      );
    }

    // 2. VELOCÍMETRO / MEDIDOR DE RENDIMIENTO (GAUGE_METER)
    if (cType === 'gauge_meter') {
      const targetPct = Math.min(98, Math.max(65, card.numericPercent || 94));
      const needleAngle = interpolate(enter, [0, 1], [-85, -85 + (170 * targetPct) / 100]);
      return (
        <div
          style={{
            opacity: enter * exit,
            transform: `${tiltTransform} scale(${0.9 + 0.1 * enter})`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <svg width="340" height="200" viewBox="0 0 340 200">
            <path
              d="M 30 175 A 140 140 0 0 1 310 175"
              fill="none"
              stroke={light ? '#cbd5e1' : '#1e293b'}
              strokeWidth="26"
              strokeLinecap="round"
            />
            <path
              d="M 30 175 A 140 140 0 0 1 310 175"
              fill="none"
              stroke={palette.accent}
              strokeWidth="26"
              strokeLinecap="round"
              strokeDasharray="440"
              strokeDashoffset={440 * (1 - (targetPct / 100) * Math.min(1, enter))}
            />
            <line
              x1="170"
              y1="175"
              x2="170"
              y2="60"
              stroke={inkColor}
              strokeWidth="8"
              strokeLinecap="round"
              transform={`rotate(${needleAngle} 170 175)`}
            />
            <circle cx="170" cy="175" r="16" fill={palette.secondary} />
          </svg>
          <div style={{ fontFamily: antonFont, fontSize: fullScreen ? 76 : 56, color: palette.accent, lineHeight: 1 }}>
            {card.statValue || `${targetPct}%`}
          </div>
          <div style={{ fontFamily: antonFont, fontSize: fullScreen ? 40 : 30, color: inkColor, textTransform: 'uppercase' }}>
            {card.title}
          </div>
        </div>
      );
    }

    // 3. EMBUDO DE CONVERSIÓN DE 3 NIVELES (FUNNEL_STAGE)
    if (cType === 'funnel_stage') {
      const stages =
        items.length >= 3 ? items.slice(0, 3) : ['1,000 Visitas', '150 Prospectos', '42 Clientes'];
      const widths = ['100%', '76%', '54%'];
      return (
        <div
          style={{
            width: isVertical ? '86%' : '58%',
            opacity: enter * exit,
            transform: tiltTransform,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <div style={{ fontFamily: antonFont, fontSize: fullScreen ? 56 : 42, color: inkColor, textTransform: 'uppercase', marginBottom: 6 }}>
            {card.title}
          </div>
          {stages.map((st, idx) => {
            const stSpring = spring({
              frame: Math.max(0, localFrame - idx * stepInterval),
              fps,
              config: { damping: 13, stiffness: 165 },
            });
            return (
              <div
                key={idx}
                style={{
                  width: widths[idx],
                  background:
                    idx === 2
                      ? `linear-gradient(90deg, ${palette.accent}, ${palette.secondary})`
                      : light
                      ? '#0f172a'
                      : 'rgba(30, 41, 59, 0.95)',
                  color: '#ffffff',
                  padding: '16px 20px',
                  borderRadius: 18,
                  textAlign: 'center',
                  fontFamily: antonFont,
                  fontSize: fullScreen ? 32 : 24,
                  letterSpacing: 1,
                  boxShadow: '0 14px 32px rgba(0,0,0,0.35)',
                  opacity: stSpring,
                  transform: `scale(${0.88 + 0.12 * stSpring})`,
                }}
              >
                {st}
              </div>
            );
          })}
        </div>
      );
    }

    // 4. MONEDA / PRECIO 3D BRILLANTE (COIN_BADGE)
    if (cType === 'coin_badge') {
      const shineX = interpolate(localFrame % 45, [0, 45], [-160, 260]);
      return (
        <div
          style={{
            transform: `${tiltTransform} scale(${0.86 + 0.14 * enter})`,
            opacity: enter * exit,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 24,
          }}
        >
          <div
            style={{
              width: fullScreen ? (isVertical ? 280 : 210) : 175,
              height: fullScreen ? (isVertical ? 280 : 210) : 175,
              borderRadius: 999,
              background: 'linear-gradient(145deg, #fde047 0%, #eab308 55%, #a16207 100%)',
              border: '10px solid #fef08a',
              boxShadow: '0 26px 70px rgba(234, 179, 8, 0.45), inset 0 4px 18px rgba(255,255,255,0.65)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                position: 'absolute',
                top: -40,
                left: shineX,
                width: 65,
                height: 360,
                background: 'rgba(255, 255, 255, 0.42)',
                transform: 'rotate(25deg)',
              }}
            />
            <span
              style={{
                fontFamily: antonFont,
                fontSize: fullScreen ? (isVertical ? 94 : 68) : 56,
                color: '#422006',
                letterSpacing: -1,
              }}
            >
              {card.statValue || 'S/ 24'}
            </span>
          </div>
          <div
            style={{
              backgroundColor: 'rgba(250, 204, 21, 0.16)',
              border: '2px solid #facc15',
              color: '#fef08a',
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 44 : 34) : 28,
              padding: '8px 28px',
              borderRadius: 16,
              textTransform: 'uppercase',
              letterSpacing: 1.2,
            }}
          >
            {card.title}
          </div>
        </div>
      );
    }

    // 5. RELOJ ANIMADO DE VELOCIDAD (CLOCK_TIMER)
    if (cType === 'clock_timer') {
      const minuteAngle = localFrame * 14;
      const hourAngle = localFrame * 2.5;
      return (
        <div
          style={{
            transform: `${tiltTransform} scale(${0.88 + 0.12 * enter})`,
            opacity: enter * exit,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 22,
          }}
        >
          <div style={{ position: 'relative', width: 250, height: 250 }}>
            <svg width="250" height="250" viewBox="0 0 250 250">
              <circle
                cx="125"
                cy="125"
                r="105"
                fill="rgba(15, 23, 42, 0.85)"
                stroke={palette.secondary}
                strokeWidth="12"
              />
              {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                <line
                  key={deg}
                  x1="125"
                  y1="30"
                  x2="125"
                  y2="42"
                  stroke="#94a3b8"
                  strokeWidth="4"
                  strokeLinecap="round"
                  transform={`rotate(${deg} 125 125)`}
                />
              ))}
              <line
                x1="125"
                y1="125"
                x2="125"
                y2="68"
                stroke="#ffffff"
                strokeWidth="8"
                strokeLinecap="round"
                transform={`rotate(${hourAngle} 125 125)`}
              />
              <line
                x1="125"
                y1="125"
                x2="125"
                y2="46"
                stroke={palette.accent}
                strokeWidth="6"
                strokeLinecap="round"
                transform={`rotate(${minuteAngle} 125 125)`}
              />
              <circle cx="125" cy="125" r="10" fill="#facc15" />
            </svg>
          </div>
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 82 : 60) : 48,
              color: '#facc15',
              lineHeight: 1,
            }}
          >
            {card.statValue || '3 MIN'}
          </div>
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 40 : 30) : 26,
              color: inkColor,
              textTransform: 'uppercase',
              letterSpacing: 1,
            }}
          >
            {card.title}
          </div>
        </div>
      );
    }

    // 6. ONDAS DE AUDIO + TIMELINE SINCRONIZADO (WAVEFORM_TIMELINE)
    if (cType === 'waveform_timeline') {
      const barsCount = 26;
      const tags = items.length > 0 ? items : ['VOZ IA', 'TIEMPOS', 'RENDER'];
      return (
        <div
          style={{
            width: isVertical ? '86%' : '62%',
            opacity: enter * exit,
            transform: tiltTransform,
            backgroundColor: 'rgba(15, 23, 42, 0.92)',
            border: `2px solid ${palette.secondary}`,
            borderRadius: 28,
            padding: '28px 30px',
            boxShadow: '0 26px 65px rgba(0,0,0,0.65)',
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? 46 : 34,
              color: '#ffffff',
              textAlign: 'center',
              marginBottom: 20,
              textTransform: 'uppercase',
            }}
          >
            {card.title}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              height: 110,
              marginBottom: 20,
            }}
          >
            {Array.from({ length: barsCount }).map((_, idx) => {
              const wave =
                22 +
                Math.abs(Math.sin(localFrame * 0.28 + idx * 0.65)) * 75 *
                  Math.sin((idx / barsCount) * Math.PI);
              return (
                <div
                  key={idx}
                  style={{
                    width: 10,
                    height: Math.max(14, wave),
                    borderRadius: 99,
                    background: `linear-gradient(180deg, ${palette.secondary} 0%, ${palette.accent} 100%)`,
                  }}
                />
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {tags.slice(0, 3).map((tag, idx) => {
              const activeBlock = localFrame >= idx * stepInterval;
              return (
                <div
                  key={idx}
                  style={{
                    flex: 1,
                    backgroundColor: activeBlock ? palette.accent : '#1e293b',
                    color: '#ffffff',
                    padding: '12px 10px',
                    borderRadius: 12,
                    textAlign: 'center',
                    fontFamily: antonFont,
                    fontSize: 22,
                    letterSpacing: 0.8,
                    border: '1px solid rgba(255,255,255,0.2)',
                  }}
                >
                  {tag}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // 7. TERMINAL / PROMPT ESCRIBIÉNDOSE LETRA A LETRA (TYPEWRITER_BOX)
    if (cType === 'typewriter_box') {
      const fullPhrase = card.subtitle || card.title || 'Automatiza tus videos con IA';
      const charsToShow = Math.min(
        fullPhrase.length,
        Math.floor((localFrame / Math.max(1, dur * fps * 0.6)) * fullPhrase.length) + 1
      );
      const typed = fullPhrase.slice(0, charsToShow);
      const cursorOn = Math.floor(localFrame / 8) % 2 === 0;

      return (
        <div
          style={{
            width: isVertical ? '86%' : '62%',
            opacity: enter * exit,
            transform: `${tiltTransform} scale(${0.92 + 0.08 * enter})`,
            backgroundColor: '#0f172a',
            border: '2px solid rgba(56, 189, 248, 0.7)',
            borderRadius: 24,
            padding: '26px 30px',
            boxShadow: '0 26px 70px rgba(0,0,0,0.72)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 18,
              color: '#38bdf8',
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: 1,
            }}
          >
            <span>●</span>
            <span>{card.title.toUpperCase()}</span>
          </div>
          <div
            style={{
              backgroundColor: '#020617',
              borderRadius: 16,
              padding: '22px 24px',
              fontFamily: 'monospace',
              fontSize: fullScreen ? (isVertical ? 34 : 26) : 22,
              fontWeight: 700,
              color: '#f8fafc',
              minHeight: 110,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <span>
              <span style={{ color: '#38bdf8', marginRight: 10 }}>&gt;</span>
              {typed}
              <span
                style={{
                  display: 'inline-block',
                  width: 12,
                  height: 30,
                  backgroundColor: cursorOn ? '#facc15' : 'transparent',
                  marginLeft: 6,
                  verticalAlign: 'middle',
                }}
              />
            </span>
          </div>
        </div>
      );
    }

    // 8. PILA DE ENTREGABLES CON ICONOS Y CHECKS (DELIVERABLES_STACK)
    if (cType === 'deliverables_stack' && items.length > 0) {
      const badgeColors = ['#3b82f6', '#10b981', '#f59e0b', '#e11d48'];
      return (
        <div
          style={{
            width: isVertical ? '85%' : '56%',
            opacity: enter * exit,
            transform: tiltTransform,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 58 : 44) : 38,
              color: inkColor,
              textAlign: 'center',
              textTransform: 'uppercase',
              marginBottom: 6,
            }}
          >
            {card.title}
          </div>
          {items.slice(0, 4).map((it, idx) => {
            const rowSpring = spring({
              frame: Math.max(0, localFrame - idx * stepInterval),
              fps,
              config: { damping: 13, stiffness: 165 },
            });
            return (
              <div
                key={idx}
                style={{
                  backgroundColor: light ? '#ffffff' : 'rgba(24, 24, 27, 0.94)',
                  borderRadius: 18,
                  padding: '16px 22px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  boxShadow: '0 14px 35px rgba(0,0,0,0.28)',
                  border: light ? '1px solid #e2e8f0' : '1px solid rgba(255,255,255,0.12)',
                  opacity: rowSpring,
                  transform: `translateX(${(1 - rowSpring) * -36}px)`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 6,
                      backgroundColor: badgeColors[idx % badgeColors.length],
                    }}
                  />
                  <span style={{ fontWeight: 800, fontSize: fullScreen ? 28 : 22, color: inkColor }}>
                    {it}
                  </span>
                </div>
                <span style={{ color: '#22c55e', fontWeight: 900, fontSize: 26 }}>✓</span>
              </div>
            );
          })}
        </div>
      );
    }

    // 9. ANILLO RADIAL ANIMADO (DONUT CHART SVG)
    if (cType === 'donut') {
      const pct = Math.min(100, Math.max(5, card.numericPercent || 85));
      const animPct = Math.round(pct * Math.min(1, enter));
      const radius = fullScreen ? (isVertical ? 145 : 110) : 95;
      const circumference = 2 * Math.PI * radius;
      const strokeDashoffset = circumference - (circumference * animPct) / 100;

      return (
        <div
          style={{
            transform: `${tiltTransform} scale(${0.88 + 0.12 * enter})`,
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

    // 10. BARRAS COMPARATIVAS ANIMADAS (BARS)
    if (cType === 'bars') {
      const leftLabel = items[0] || 'Antes';
      const rightLabel = items[1] || 'Con IA';
      const bar1Height = interpolate(enter, [0, 1], [10, 95]);
      const bar2Height = interpolate(enter, [0, 1], [10, 205]);

      return (
        <div
          style={{
            opacity: enter * exit,
            transform: tiltTransform,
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
              height: 310,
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
              <div style={{ fontFamily: antonFont, fontSize: 34, color: palette.accent }}>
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

    // 11. CHECKLIST EN TARJETA BLANCA
    if (cType === 'checklist' && items.length > 0) {
      return (
        <div
          style={{
            transform: `${tiltTransform} scale(${0.93 + 0.07 * enter})`,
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

    // 12. PÍLDORAS CON PUNTO DE ACENTO
    if (cType === 'pills' && items.length > 0) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: fullScreen ? 28 : 18,
            opacity: enter * exit,
            transform: tiltTransform,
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

    // 13. VENTANA MACOS INTERACTIVA CON CURSOR (WINDOW_UI)
    if (cType === 'window_ui') {
      const cursorMove = interpolate(localFrame, [0, Math.round(dur * fps * 0.7)], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      return (
        <div
          style={{
            transform: `${tiltTransform} scale(${0.92 + 0.08 * enter})`,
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

    // 14. COMPARATIVA ANTES VS DESPUÉS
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
            transform: `${tiltTransform} scale(${0.92 + 0.08 * enter})`,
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
            <div style={{ color: '#f4f4f5', fontWeight: 800, fontSize: fullScreen ? 36 : 26 }}>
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
            <div style={{ color: '#09090b', fontWeight: 900, fontSize: fullScreen ? 38 : 28 }}>
              {items[1].replace(/^ahora:\s*/i, '')}
            </div>
          </div>
        </div>
      );
    }

    // 15. TÍTULO EDITORIAL CONDENSADO + SUBTÍTULO PLAYFAIR CURSIVA (HERO TITLE)
    return (
      <div
        style={{
          transform: `${tiltTransform} scale(${0.92 + 0.08 * enter})`,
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
      {/* Voz en off en modo Faceless */}
      {isFaceless && audioUrl && <Audio src={audioUrl} volume={1} />}

      {/* Música ambiental cálida sutil en modo Faceless */}
      {isFaceless && (
        <Loop durationInFrames={240}>
          <Audio src={staticFile('sfx/ambient.wav')} volume={0.14} />
        </Loop>
      )}

      {(isFaceless || activeCard) && (
        <EditorialBackdrop
          frame={frame}
          variant={isLightScene ? 'light' : 'dark'}
          accentGlow={palette.glow}
        />
      )}

      {/* Efectos de Sonido (SFX) Sincronizados con Volumen Calibrado */}
      {cards.map((card, cIdx) => {
        const startFrame = Math.max(0, Math.round(card.start * fps));
        const dur = card.duration || 3.4;
        const items = card.items || [];
        const isMetricScene = [
          'donut',
          'coin_badge',
          'clock_timer',
          'bars',
          'line_chart',
          'gauge_meter',
        ].includes(card.type || '');
        const hasStepItems =
          ['checklist', 'pills', 'deliverables_stack', 'funnel_stage'].includes(
            card.type || ''
          ) && items.length > 0;
        const stepInterval = hasStepItems
          ? Math.max(8, Math.round((dur * fps * 0.65) / items.length))
          : 12;

        return (
          <React.Fragment key={`sfx-${cIdx}`}>
            <Sequence from={startFrame} durationInFrames={12}>
              <Audio src={staticFile('sfx/whoosh.wav')} volume={0.58} />
            </Sequence>

            {isMetricScene && (
              <Sequence from={startFrame + 3} durationInFrames={15}>
                <Audio src={staticFile('sfx/ding.wav')} volume={0.55} />
              </Sequence>
            )}

            {hasStepItems &&
              items.slice(0, 4).map((_, iIdx) => (
                <Sequence
                  key={`pop-${cIdx}-${iIdx}`}
                  from={startFrame + iIdx * stepInterval}
                  durationInFrames={8}
                >
                  <Audio src={staticFile('sfx/pop.wav')} volume={0.62} />
                </Sequence>
              ))}
          </React.Fragment>
        );
      })}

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
            top: isFaceless && isVertical ? 140 : 0,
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

      {/* Subtítulos Dinámicos con Bounding Box Azul de Editor */}
      {currentChunk.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: isFaceless && isVertical ? 135 : undefined,
            bottom: isFaceless
              ? isVertical
                ? undefined
                : 75
              : isSplitMode
              ? isVertical
                ? '49%'
                : '50%'
              : isVertical
              ? 210
              : 68,
            left: 44,
            right: 44,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 18,
            zIndex: 45,
          }}
        >
          {currentChunk.map((w, i) => {
            const isActive = currentTime >= w.start && currentTime <= w.end + 0.16;
            const onLight = isFaceless && isLightScene;

            const textColor = onLight
              ? isActive
                ? '#0f172a'
                : '#475569'
              : isActive
              ? '#ffffff'
              : 'rgba(255,255,255,0.85)';

            return (
              <span
                key={i}
                style={{
                  position: 'relative',
                  color: textColor,
                  fontWeight: 800,
                  fontSize: isVertical ? 52 : 42,
                  lineHeight: 1.15,
                  padding: '4px 12px',
                  border: isActive
                    ? '2.5px solid #3b82f6'
                    : '2.5px solid transparent',
                  backgroundColor: isActive
                    ? 'rgba(59, 130, 246, 0.14)'
                    : 'transparent',
                }}
              >
                {isActive && (
                  <>
                    <span style={{ position: 'absolute', top: -5, left: -5, width: 8, height: 8, backgroundColor: '#3b82f6' }} />
                    <span style={{ position: 'absolute', top: -5, right: -5, width: 8, height: 8, backgroundColor: '#3b82f6' }} />
                    <span style={{ position: 'absolute', bottom: -5, left: -5, width: 8, height: 8, backgroundColor: '#3b82f6' }} />
                    <span style={{ position: 'absolute', bottom: -5, right: -5, width: 8, height: 8, backgroundColor: '#3b82f6' }} />
                  </>
                )}
                {w.word.trim()}
              </span>
            );
          })}
        </div>
      )}
    </AbsoluteFill>
  );
};
