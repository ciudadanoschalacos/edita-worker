import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  Img,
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
    | 'ai_illustration'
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
  imageUrl?: string;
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
  urgent: { accent: '#e11d48', secondary: '#fb7185', glow: 'rgba(225, 29, 72, 0.42)' },
  growth: { accent: '#10b981', secondary: '#facc15', glow: 'rgba(16, 185, 129, 0.42)' },
  tech: { accent: '#3b82f6', secondary: '#38bdf8', glow: 'rgba(59, 130, 246, 0.42)' },
  creative: { accent: '#9333ea', secondary: '#f59e0b', glow: 'rgba(147, 51, 234, 0.42)' },
};

const PARTICLES = [
  { x: 12, speed: 1.4, size: 6, delay: 0 },
  { x: 24, speed: 1.1, size: 4, delay: 25 },
  { x: 38, speed: 1.7, size: 7, delay: 50 },
  { x: 52, speed: 1.2, size: 5, delay: 15 },
  { x: 68, speed: 1.6, size: 6, delay: 40 },
  { x: 81, speed: 1.3, size: 4, delay: 70 },
  { x: 90, speed: 1.5, size: 7, delay: 10 },
];

const EditorialBackdrop: React.FC<{
  frame: number;
  variant: 'dark' | 'light';
  accentColor: string;
  accentGlow: string;
  isVertical: boolean;
}> = ({ frame, variant, accentColor, accentGlow, isVertical }) => {
  const offset = (frame * 0.45) % 32;
  const isLight = variant === 'light';
  const ringRot1 = frame * 0.35;
  const ringRot2 = -frame * 0.25;

  return (
    <AbsoluteFill
      style={{
        background: isLight
          ? 'radial-gradient(circle at 50% 45%, #ffffff 0%, #f1f5f9 60%, #e2e8f0 100%)'
          : 'radial-gradient(circle at 30% 20%, #172554 0%, #09090b 55%, #050507 100%)',
        overflow: 'hidden',
      }}
    >
      {/* Cuadrícula de puntos en movimiento */}
      <div
        style={{
          position: 'absolute',
          inset: -32,
          backgroundImage: isLight
            ? 'radial-gradient(rgba(15, 23, 42, 0.14) 1.5px, transparent 1.5px)'
            : 'radial-gradient(rgba(255, 255, 255, 0.15) 1.5px, transparent 1.5px)',
          backgroundSize: '32px 32px',
          transform: `translate(${offset}px, ${offset}px)`,
        }}
      />

      {/* Resplandor ambiental central */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: isVertical ? 820 : 720,
          height: isVertical ? 820 : 720,
          borderRadius: 999,
          background: accentGlow,
          filter: 'blur(135px)',
          opacity: isLight ? 0.24 : 0.52,
        }}
      />

      {/* Anillos orbitales geométricos que llenan el espacio vertical */}
      <div
        style={{
          position: 'absolute',
          top: '51%',
          left: '50%',
          width: isVertical ? 760 : 620,
          height: isVertical ? 760 : 620,
          borderRadius: 999,
          border: isLight
            ? '1.5px dashed rgba(15, 23, 42, 0.12)'
            : '1.5px dashed rgba(255, 255, 255, 0.12)',
          transform: `translate(-50%, -50%) rotate(${ringRot1}deg)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: '51%',
          left: '50%',
          width: isVertical ? 940 : 780,
          height: isVertical ? 940 : 780,
          borderRadius: 999,
          border: isLight
            ? '1px solid rgba(15, 23, 42, 0.07)'
            : '1px solid rgba(255, 255, 255, 0.07)',
          transform: `translate(-50%, -50%) rotate(${ringRot2}deg)`,
        }}
      />

      {/* Partículas ascendentes */}
      {PARTICLES.map((p, idx) => {
        const yPos = 105 - (((frame * p.speed * 0.22 + p.delay) % 110));
        return (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: `${p.x}%`,
              top: `${yPos}%`,
              width: p.size,
              height: p.size,
              borderRadius: 99,
              backgroundColor: accentColor,
              opacity: isLight ? 0.28 : 0.45,
            }}
          />
        );
      })}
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

  const activeCardIndex = cards.findIndex((c) => {
    const dur = c.duration || 3.4;
    return currentTime >= c.start && currentTime < c.start + dur;
  });

  const resolvedIndex =
    activeCardIndex >= 0
      ? activeCardIndex
      : isFaceless && cards.length > 0
      ? cards.length - 1
      : -1;

  const activeCard = resolvedIndex >= 0 ? cards[resolvedIndex] : undefined;

  const activeBroll =
    !isFaceless && !activeCard
      ? brolls.find((b) => {
          const dur = b.duration || 2.8;
          return currentTime >= b.start && currentTime <= b.start + dur;
        })
      : undefined;

  const palette =
    THEME_PALETTES[activeCard?.theme as keyof typeof THEME_PALETTES] || THEME_PALETTES.tech;

  // Evitar fondo claro en moneda o reloj para mantener máximo contraste
  const forceDarkTypes = ['coin_badge', 'clock_timer', 'waveform_timeline', 'typewriter_box'];
  const isLightScene =
    Boolean(activeCard) &&
    activeCard?.surface === 'light' &&
    !forceDarkTypes.includes(activeCard?.type || '');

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
    activeCard && sceneLocalFrame < 5
      ? interpolate(sceneLocalFrame, [0, 4], [0.16, 0], {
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

    const tiltY = Math.sin(localFrame / 18) * 3.5;
    const tiltX = Math.cos(localFrame / 22) * 2.5;
    const floatY = Math.sin(localFrame / 14) * 6;
    const tiltTransform = `perspective(1000px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) translateY(${floatY}px)`;

    const cType = card.type || 'hero_title';
    const items = card.items || [];
    const light = isLightScene;
    const inkColor = light ? '#0f172a' : '#ffffff';
    const subInkColor = light ? '#334155' : '#e2e8f0';

    const stepInterval =
      items.length > 0
        ? Math.max(8, Math.round((dur * fps * 0.65) / items.length))
        : 12;

    // 0. ILUSTRACIÓN VECTORIAL GENERADA POR IA (AI_ILLUSTRATION)
 if (cType === 'ai_illustration' && card.imageUrl) {
   const imgScale = interpolate(localFrame, [0, Math.max(1, Math.round(dur * fps))], [1.02, 1.12], {
     extrapolateRight: 'clamp',
   });
   return (
     <div
       style={{
         width: fullScreen ? (isVertical ? '90%' : '68%') : '88%',
         height: fullScreen ? (isVertical ? '76%' : '78%') : '86%',
         borderRadius: 28,
         overflow: 'hidden',
         opacity: enter * exit,
         transform: `${tiltTransform} scale(${0.93 + 0.07 * enter})`,
         border: `2px solid ${palette.accent}`,
         boxShadow: '0 26px 70px rgba(0,0,0,0.65)',
         position: 'relative',
       }}
     >
       <Img
         src={card.imageUrl}
         style={{
           width: '100%',
           height: '100%',
           objectFit: 'cover',
           transform: `scale(${imgScale})`,
         }}
       />
       {card.title && (
         <div
           style={{
             position: 'absolute',
             bottom: 20,
             left: 20,
             right: 20,
             backgroundColor: 'rgba(9, 9, 11, 0.82)',
             backdropFilter: 'blur(8px)',
             border: `1.5px solid ${palette.accent}`,
             borderRadius: 16,
             padding: '10px 18px',
             textAlign: 'center',
             fontFamily: antonFont,
             fontSize: fullScreen ? 34 : 24,
             color: '#ffffff',
             textTransform: 'uppercase',
             letterSpacing: 1,
           }}
         >
           {card.title}
         </div>
       )}
     </div>
   );
 }
    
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
            width: isVertical ? '88%' : '60%',
            opacity: enter * exit,
            transform: `${tiltTransform} scale(${0.92 + 0.08 * enter})`,
            backgroundColor: light ? '#ffffff' : 'rgba(15, 23, 42, 0.92)',
            border: `2px solid ${palette.accent}`,
            borderRadius: 30,
            padding: '34px 32px',
            boxShadow: '0 26px 65px rgba(0,0,0,0.55)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <span style={{ fontFamily: antonFont, fontSize: fullScreen ? 46 : 32, color: inkColor, textTransform: 'uppercase' }}>
              {card.title}
            </span>
            <span
              style={{
                backgroundColor: palette.accent,
                color: '#ffffff',
                fontFamily: antonFont,
                fontSize: 34,
                padding: '6px 18px',
                borderRadius: 14,
              }}
            >
              {card.statValue || '+300%'}
            </span>
          </div>
          <svg width="100%" height="260" viewBox="0 0 460 220">
            <defs>
              <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={palette.secondary} />
                <stop offset="100%" stopColor={palette.accent} />
              </linearGradient>
            </defs>
            <line x1="20" y1="185" x2="440" y2="185" stroke={light ? '#cbd5e1' : '#334155'} strokeWidth="2" />
            <line x1="20" y1="115" x2="440" y2="115" stroke={light ? '#e2e8f0' : '#1e293b'} strokeWidth="1.5" strokeDasharray="6 6" />
            <line x1="20" y1="45" x2="440" y2="45" stroke={light ? '#e2e8f0' : '#1e293b'} strokeWidth="1.5" strokeDasharray="6 6" />
            <path
              d="M 25 175 Q 150 160, 235 105 T 430 25"
              fill="none"
              stroke="url(#lineGrad)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={pathLen}
              strokeDashoffset={dashOffset}
            />
            {drawProgress > 0.92 && (
              <circle cx="430" cy="25" r="14" fill={palette.secondary} stroke="#ffffff" strokeWidth="4" />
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
            gap: 18,
          }}
        >
          <svg width="420" height="240" viewBox="0 0 340 200">
            <path
              d="M 30 175 A 140 140 0 0 1 310 175"
              fill="none"
              stroke={light ? '#cbd5e1' : '#1e293b'}
              strokeWidth="28"
              strokeLinecap="round"
            />
            <path
              d="M 30 175 A 140 140 0 0 1 310 175"
              fill="none"
              stroke={palette.accent}
              strokeWidth="28"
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
          <div style={{ fontFamily: antonFont, fontSize: fullScreen ? 92 : 60, color: palette.accent, lineHeight: 1 }}>
            {card.statValue || `${targetPct}%`}
          </div>
          <div style={{ fontFamily: antonFont, fontSize: fullScreen ? 44 : 30, color: inkColor, textTransform: 'uppercase' }}>
            {card.title}
          </div>
        </div>
      );
    }

    // 3. EMBUDO DE CONVERSIÓN DE 3 NIVELES (FUNNEL_STAGE)
    if (cType === 'funnel_stage') {
      const stages =
        items.length >= 3 ? items.slice(0, 3) : ['1,000 Visitas', '150 Prospectos', '42 Clientes'];
      const widths = ['100%', '78%', '56%'];
      return (
        <div
          style={{
            width: isVertical ? '88%' : '58%',
            opacity: enter * exit,
            transform: tiltTransform,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <div style={{ fontFamily: antonFont, fontSize: fullScreen ? 62 : 42, color: inkColor, textTransform: 'uppercase', marginBottom: 8 }}>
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
                  padding: '22px 24px',
                  borderRadius: 20,
                  textAlign: 'center',
                  fontFamily: antonFont,
                  fontSize: fullScreen ? 36 : 24,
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
      const shineX = interpolate(localFrame % 45, [0, 45], [-160, 290]);
      return (
        <div
          style={{
            transform: `${tiltTransform} scale(${0.86 + 0.14 * enter})`,
            opacity: enter * exit,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 28,
          }}
        >
          <div
            style={{
              width: fullScreen ? (isVertical ? 320 : 210) : 175,
              height: fullScreen ? (isVertical ? 320 : 210) : 175,
              borderRadius: 999,
              background: 'linear-gradient(145deg, #fde047 0%, #eab308 55%, #a16207 100%)',
              border: '12px solid #fef08a',
              boxShadow: '0 26px 75px rgba(234, 179, 8, 0.5), inset 0 4px 18px rgba(255,255,255,0.65)',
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
                width: 75,
                height: 400,
                background: 'rgba(255, 255, 255, 0.45)',
                transform: 'rotate(25deg)',
              }}
            />
            <span
              style={{
                fontFamily: antonFont,
                fontSize: fullScreen ? (isVertical ? 108 : 68) : 56,
                color: '#422006',
                letterSpacing: -1,
              }}
            >
              {card.statValue || 'S/ 24'}
            </span>
          </div>
          <div
            style={{
              backgroundColor: 'rgba(250, 204, 21, 0.18)',
              border: '2px solid #facc15',
              color: '#fef08a',
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 48 : 34) : 28,
              padding: '10px 32px',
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
            gap: 24,
          }}
        >
          <div style={{ position: 'relative', width: 290, height: 290 }}>
            <svg width="290" height="290" viewBox="0 0 250 250">
              <circle
                cx="125"
                cy="125"
                r="105"
                fill="rgba(15, 23, 42, 0.9)"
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
              fontSize: fullScreen ? (isVertical ? 96 : 60) : 48,
              color: '#facc15',
              lineHeight: 1,
            }}
          >
            {card.statValue || '3 MIN'}
          </div>
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 44 : 30) : 26,
              color: '#ffffff',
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
      const barsCount = 28;
      const tags = items.length > 0 ? items : ['VOZ IA', 'TIEMPOS', 'RENDER'];
      return (
        <div
          style={{
            width: isVertical ? '88%' : '62%',
            opacity: enter * exit,
            transform: tiltTransform,
            backgroundColor: 'rgba(15, 23, 42, 0.94)',
            border: `2px solid ${palette.secondary}`,
            borderRadius: 30,
            padding: '34px 32px',
            boxShadow: '0 26px 65px rgba(0,0,0,0.65)',
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? 52 : 34,
              color: '#ffffff',
              textAlign: 'center',
              marginBottom: 24,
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
              gap: 7,
              height: 140,
              marginBottom: 24,
            }}
          >
            {Array.from({ length: barsCount }).map((_, idx) => {
              const wave =
                26 +
                Math.abs(Math.sin(localFrame * 0.28 + idx * 0.65)) *
                  95 *
                  Math.sin((idx / barsCount) * Math.PI);
              return (
                <div
                  key={idx}
                  style={{
                    width: 11,
                    height: Math.max(16, wave),
                    borderRadius: 99,
                    background: `linear-gradient(180deg, ${palette.secondary} 0%, ${palette.accent} 100%)`,
                  }}
                />
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            {tags.slice(0, 3).map((tag, idx) => {
              const activeBlock = localFrame >= idx * stepInterval;
              return (
                <div
                  key={idx}
                  style={{
                    flex: 1,
                    backgroundColor: activeBlock ? palette.accent : '#1e293b',
                    color: '#ffffff',
                    padding: '14px 12px',
                    borderRadius: 14,
                    textAlign: 'center',
                    fontFamily: antonFont,
                    fontSize: 24,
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
            width: isVertical ? '88%' : '62%',
            opacity: enter * exit,
            transform: `${tiltTransform} scale(${0.92 + 0.08 * enter})`,
            backgroundColor: '#0f172a',
            border: '2px solid rgba(56, 189, 248, 0.75)',
            borderRadius: 28,
            padding: '32px 32px',
            boxShadow: '0 26px 70px rgba(0,0,0,0.72)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 20,
              color: '#38bdf8',
              fontSize: 20,
              fontWeight: 800,
              letterSpacing: 1.2,
            }}
          >
            <span>●</span>
            <span>{card.title.toUpperCase()}</span>
          </div>
          <div
            style={{
              backgroundColor: '#020617',
              borderRadius: 18,
              padding: '28px 26px',
              fontFamily: 'monospace',
              fontSize: fullScreen ? (isVertical ? 38 : 26) : 22,
              fontWeight: 700,
              color: '#f8fafc',
              minHeight: 140,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <span>
              <span style={{ color: '#38bdf8', marginRight: 12 }}>&gt;</span>
              {typed}
              <span
                style={{
                  display: 'inline-block',
                  width: 14,
                  height: 34,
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
            width: isVertical ? '88%' : '56%',
            opacity: enter * exit,
            transform: tiltTransform,
            display: 'flex',
            flexDirection: 'column',
            gap: 18,
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 64 : 44) : 38,
              color: inkColor,
              textAlign: 'center',
              textTransform: 'uppercase',
              marginBottom: 8,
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
                  borderRadius: 20,
                  padding: '20px 26px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  boxShadow: '0 14px 35px rgba(0,0,0,0.28)',
                  border: light ? '1px solid #e2e8f0' : '1px solid rgba(255,255,255,0.12)',
                  opacity: rowSpring,
                  transform: `translateX(${(1 - rowSpring) * -36}px)`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <span
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 6,
                      backgroundColor: badgeColors[idx % badgeColors.length],
                    }}
                  />
                  <span style={{ fontWeight: 800, fontSize: fullScreen ? 32 : 22, color: inkColor }}>
                    {it}
                  </span>
                </div>
                <span style={{ color: '#22c55e', fontWeight: 900, fontSize: 30 }}>✓</span>
              </div>
            );
          })}
        </div>
      );
    }

    // 9. ANILLO RADIAL ANIMADO CON HALO ORBITAL Y TARJETA DE CONTEXTO (DONUT)
    if (cType === 'donut') {
      const pct = Math.min(100, Math.max(5, card.numericPercent || 85));
      const animPct = Math.round(pct * Math.min(1, enter));
      const radius = fullScreen ? (isVertical ? 175 : 110) : 95;
      const circumference = 2 * Math.PI * radius;
      const strokeDashoffset = circumference - (circumference * animPct) / 100;
      const pulseScale = 1 + 0.025 * Math.sin(localFrame / 9);
      const outerSpin = localFrame * 1.4;

      return (
        <div
          style={{
            transform: `${tiltTransform} scale(${(0.88 + 0.12 * enter) * pulseScale})`,
            opacity: enter * exit,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 24,
            width: '88%',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: radius * 2 + 76,
              height: radius * 2 + 76,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* Aro exterior segmentado rotando continuamente */}
            <svg
              width={radius * 2 + 76}
              height={radius * 2 + 76}
              style={{
                position: 'absolute',
                inset: 0,
                transform: `rotate(${outerSpin}deg)`,
              }}
            >
              <circle
                cx={(radius * 2 + 76) / 2}
                cy={(radius * 2 + 76) / 2}
                r={radius + 26}
                fill="none"
                stroke={palette.secondary}
                strokeWidth="4"
                strokeDasharray="24 18"
                opacity="0.65"
              />
            </svg>

            <svg width={radius * 2 + 44} height={radius * 2 + 44}>
              <circle
                cx={radius + 22}
                cy={radius + 22}
                r={radius}
                fill="rgba(15, 23, 42, 0.55)"
                stroke={light ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.14)'}
                strokeWidth={fullScreen ? 28 : 20}
              />
              <circle
                cx={radius + 22}
                cy={radius + 22}
                r={radius}
                fill="none"
                stroke={palette.accent}
                strokeWidth={fullScreen ? 28 : 20}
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
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  fontFamily: antonFont,
                  fontSize: fullScreen ? (isVertical ? 114 : 72) : 62,
                  color: inkColor,
                  lineHeight: 0.95,
                }}
              >
                {card.statValue || `${animPct}%`}
              </span>
              <span
                style={{
                  marginTop: 6,
                  fontSize: 18,
                  fontWeight: 800,
                  color: palette.secondary,
                  letterSpacing: 1.5,
                  textTransform: 'uppercase',
                }}
              >
                IMPACTO REAL
              </span>
            </div>
          </div>

          <div
            style={{
              backgroundColor: palette.accent,
              color: '#ffffff',
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 50 : 34) : 30,
              padding: '12px 34px',
              borderRadius: 16,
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
      const bar1Height = interpolate(enter, [0, 1], [10, 110]);
      const bar2Height = interpolate(enter, [0, 1], [10, 240]);

      return (
        <div
          style={{
            opacity: enter * exit,
            transform: tiltTransform,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 24,
            width: isVertical ? '88%' : '56%',
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 70 : 50) : 42,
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
              gap: 54,
              height: 360,
              padding: '24px 36px',
              backgroundColor: light ? '#ffffff' : 'rgba(24,24,27,0.9)',
              borderRadius: 30,
              width: '100%',
              boxShadow: '0 22px 60px rgba(0,0,0,0.45)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 110,
                  height: bar1Height,
                  borderRadius: '18px 18px 6px 6px',
                  backgroundColor: '#94a3b8',
                }}
              />
              <span style={{ fontWeight: 800, fontSize: 24, color: subInkColor }}>{leftLabel}</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <div style={{ fontFamily: antonFont, fontSize: 40, color: palette.accent }}>
                {card.statValue || '10X'}
              </div>
              <div
                style={{
                  width: 110,
                  height: bar2Height,
                  borderRadius: '18px 18px 6px 6px',
                  background: `linear-gradient(180deg, ${palette.secondary} 0%, ${palette.accent} 100%)`,
                }}
              />
              <span style={{ fontWeight: 900, fontSize: 24, color: inkColor }}>{rightLabel}</span>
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
            borderRadius: 30,
            padding: fullScreen ? (isVertical ? '42px 44px' : '28px 36px') : '24px 30px',
            width: isVertical ? '88%' : '54%',
            boxShadow: '0 28px 70px rgba(0, 0, 0, 0.55)',
            border: '1px solid rgba(15, 23, 42, 0.08)',
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 68 : 50) : isVertical ? 48 : 38,
              lineHeight: 1,
              color: '#0f172a',
              textAlign: 'center',
              letterSpacing: 1,
              marginBottom: fullScreen ? 28 : 16,
              textTransform: 'uppercase',
            }}
          >
            {card.title}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: fullScreen ? 18 : 10 }}>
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
                    gap: 18,
                    paddingBottom: idx < items.length - 1 ? (fullScreen ? 16 : 8) : 0,
                    borderBottom: idx < items.length - 1 ? '1px solid #e2e8f0' : 'none',
                    opacity: isChecked ? 1 : 0.45,
                  }}
                >
                  <div
                    style={{
                      width: fullScreen ? 42 : 30,
                      height: fullScreen ? 42 : 30,
                      borderRadius: 10,
                      backgroundColor: isChecked ? palette.accent : '#ffffff',
                      border: isChecked ? 'none' : '2.5px solid #1e293b',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      fontWeight: 900,
                      fontSize: fullScreen ? 24 : 17,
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
                      fontSize: fullScreen ? (isVertical ? 34 : 24) : isVertical ? 25 : 20,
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
            gap: fullScreen ? 30 : 18,
            opacity: enter * exit,
            transform: tiltTransform,
            width: '90%',
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 78 : 58) : isVertical ? 54 : 42,
              color: inkColor,
              letterSpacing: 1.5,
              textTransform: 'uppercase',
            }}
          >
            {card.title}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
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
                    padding: fullScreen ? '18px 32px' : '12px 22px',
                    borderRadius: 999,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    boxShadow: '0 14px 35px rgba(0,0,0,0.35)',
                    opacity: pSpring,
                    transform: `translateY(${(1 - pSpring) * 22}px) scale(${0.9 + 0.1 * pSpring})`,
                  }}
                >
                  <span
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: 999,
                      backgroundColor: palette.accent,
                      display: 'inline-block',
                    }}
                  />
                  <span
                    style={{
                      fontFamily: antonFont,
                      fontSize: fullScreen ? (isVertical ? 36 : 24) : isVertical ? 24 : 20,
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
            borderRadius: 28,
            width: isVertical ? '88%' : '58%',
            boxShadow: '0 30px 80px rgba(0, 0, 0, 0.55)',
            overflow: 'hidden',
            border: '1px solid rgba(15, 23, 42, 0.12)',
            position: 'relative',
          }}
        >
          <div
            style={{
              backgroundColor: '#f4f4f5',
              padding: '16px 22px',
              borderBottom: '1px solid #e4e4e7',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span style={{ width: 13, height: 13, borderRadius: 99, backgroundColor: '#ef4444' }} />
            <span style={{ width: 13, height: 13, borderRadius: 99, backgroundColor: '#f59e0b' }} />
            <span style={{ width: 13, height: 13, borderRadius: 99, backgroundColor: '#22c55e' }} />
            <span style={{ marginLeft: 12, fontWeight: 800, fontSize: 20, color: '#18181b' }}>
              {card.title}
            </span>
          </div>
          <div style={{ padding: fullScreen ? '32px 34px' : '20px 24px' }}>
            {card.subtitle && (
              <div style={{ fontSize: fullScreen ? 30 : 22, fontWeight: 800, color: '#09090b', marginBottom: 18 }}>
                {card.subtitle}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {(items.length > 0 ? items : ['Automatización IA', 'Render Remotion']).slice(0, 3).map((row, idx) => {
                const activeToggle = localFrame >= idx * stepInterval;
                return (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: activeToggle ? '#fef2f2' : '#ffffff',
                      border: activeToggle ? `2px solid ${palette.accent}` : '1px solid #e4e4e7',
                      borderRadius: 16,
                      padding: '16px 20px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontWeight: 800, fontSize: fullScreen ? 26 : 19, color: '#18181b' }}>
                      {row}
                    </span>
                    <span
                      style={{
                        width: 42,
                        height: 24,
                        borderRadius: 99,
                        backgroundColor: activeToggle ? palette.accent : '#d4d4d8',
                        position: 'relative',
                        display: 'inline-block',
                      }}
                    >
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 99,
                          backgroundColor: '#ffffff',
                          position: 'absolute',
                          top: 3,
                          left: activeToggle ? 21 : 3,
                        }}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <svg
            width="36"
            height="36"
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
            width: isVertical ? '88%' : '62%',
            opacity: enter * exit,
            transform: `${tiltTransform} scale(${0.92 + 0.08 * enter})`,
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          <div
            style={{
              fontFamily: antonFont,
              fontSize: fullScreen ? (isVertical ? 64 : 46) : 40,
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
              borderRadius: 24,
              padding: '24px 28px',
              transform: 'rotate(-1.5deg)',
            }}
          >
            <div style={{ color: '#fb7185', fontWeight: 900, fontSize: 18, marginBottom: 6 }}>
              ✕ ANTES
            </div>
            <div style={{ color: '#f4f4f5', fontWeight: 800, fontSize: fullScreen ? 38 : 26 }}>
              {items[0].replace(/^antes:\s*/i, '')}
            </div>
          </div>
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: 24,
              padding: '26px 28px',
              transform: `rotate(1.2deg) translateY(${(1 - secondAppear) * 24}px)`,
              opacity: secondAppear,
              boxShadow: '0 22px 55px rgba(0,0,0,0.45)',
              border: `2px solid ${palette.accent}`,
            }}
          >
            <div style={{ color: '#16a34a', fontWeight: 900, fontSize: 18, marginBottom: 6 }}>
              ✓ CON IA + REMOTION
            </div>
            <div style={{ color: '#09090b', fontWeight: 900, fontSize: fullScreen ? 40 : 28 }}>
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
          maxWidth: '88%',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            backgroundColor: palette.accent,
            color: '#ffffff',
            fontSize: 18,
            fontWeight: 900,
            padding: '6px 18px',
            borderRadius: 999,
            letterSpacing: 1.5,
            marginBottom: 16,
          }}
        >
          ● CLAVE
        </div>
        <div
          style={{
            fontFamily: antonFont,
            fontSize: fullScreen ? (isVertical ? 90 : 62) : isVertical ? 58 : 44,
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
              marginTop: 16,
              fontFamily: playfairFont,
              fontStyle: 'italic',
              fontWeight: 700,
              fontSize: fullScreen ? (isVertical ? 44 : 30) : isVertical ? 30 : 24,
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
          accentColor={palette.accent}
          accentGlow={palette.glow}
          isVertical={isVertical}
        />
      )}

      {/* Efectos de Sonido (SFX) Ultrasuaves Calibrados */}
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
            <Sequence from={startFrame} durationInFrames={10}>
              <Audio src={staticFile('sfx/whoosh.wav')} volume={0.18} />
            </Sequence>

            {isMetricScene && (
              <Sequence from={startFrame + 3} durationInFrames={14}>
                <Audio src={staticFile('sfx/ding.wav')} volume={0.32} />
              </Sequence>
            )}

            {hasStepItems &&
              items.slice(0, 4).map((_, iIdx) => (
                <Sequence
                  key={`pop-${cIdx}-${iIdx}`}
                  from={startFrame + iIdx * stepInterval}
                  durationInFrames={7}
                >
                  <Audio src={staticFile('sfx/pop.wav')} volume={0.35} />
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

      {/* Indicador Superior de Capítulo (Llena el espacio superior en 9:16 Faceless) */}
      {isFaceless && isVertical && activeCard && (
        <div
          style={{
            position: 'absolute',
            top: 72,
            left: 0,
            right: 0,
            display: 'flex',
            justifyContent: 'center',
            zIndex: 42,
          }}
        >
          <div
            style={{
              backgroundColor: isLightScene ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)',
              border: isLightScene
                ? '1px solid rgba(15, 23, 42, 0.14)'
                : '1px solid rgba(255, 255, 255, 0.16)',
              color: isLightScene ? '#334155' : '#cbd5e1',
              padding: '6px 20px',
              borderRadius: 999,
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: 1.5,
              textTransform: 'uppercase',
            }}
          >
            0{resolvedIndex + 1} / 0{cards.length} · {activeCard.title}
          </div>
        </div>
      )}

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
            top: isFaceless && isVertical ? 240 : 0,
            left: 0,
            right: 0,
            bottom: isSplitMode
              ? isVertical
                ? '52%'
                : '55%'
              : isFaceless && isVertical
              ? 180
              : 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 30,
          }}
        >
          {renderEditorialStage(activeCard, !isSplitMode)}
        </div>
      )}

      {/* Cintillo Inferior de Contexto (Equilibra el espacio inferior en 9:16 Faceless) */}
      {isFaceless && isVertical && activeCard && (
        <div
          style={{
            position: 'absolute',
            bottom: 115,
            left: 56,
            right: 56,
            display: 'flex',
            justifyContent: 'center',
            zIndex: 42,
          }}
        >
          <div
            style={{
              backgroundColor: isLightScene ? '#0f172a' : 'rgba(15, 23, 42, 0.85)',
              border: `1.5px solid ${palette.accent}`,
              color: '#f8fafc',
              padding: '12px 26px',
              borderRadius: 999,
              fontSize: 20,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              boxShadow: '0 14px 35px rgba(0, 0, 0, 0.35)',
            }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 99,
                backgroundColor: palette.secondary,
              }}
            />
            <span>edita.red · Producción Automatizada con IA</span>
          </div>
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
            top: isFaceless && isVertical ? 145 : undefined,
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
                  fontSize: isVertical ? 54 : 42,
                  lineHeight: 1.15,
                  padding: '4px 12px',
                  borderRadius: 10,
                  textShadow: !isFaceless
                    ? '0 3px 14px rgba(0, 0, 0, 0.92), 0 1px 3px rgba(0, 0, 0, 0.95)'
                    : 'none',
                  border: isActive
                    ? '2.5px solid #3b82f6'
                    : '2.5px solid transparent',
                  backgroundColor: isActive
                    ? 'rgba(59, 130, 246, 0.28)'
                    : !isFaceless
                    ? 'rgba(9, 9, 11, 0.45)'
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
