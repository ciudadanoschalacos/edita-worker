import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Loop,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  spring,
  interpolate,
} from 'remotion';
import { loadFont as loadAnton } from '@remotion/google-fonts/Anton';
import { loadFont as loadJakarta } from '@remotion/google-fonts/PlusJakartaSans';

const { fontFamily: antonFont } = loadAnton();
const { fontFamily: jakartaFont } = loadJakarta('normal', { weights: ['700', '800'] });

export interface WordItem {
  word: string;
  start: number;
  end: number;
}

export interface StorySceneItem {
  start: number;
  duration: number;
  svgCode?: string;
  imageUrl?: string;
  heroMotion?: 'tilt_pour' | 'float' | 'slide_in' | 'pulse';
  weather?: 'none' | 'rain' | 'sparks';
  overlayType?: 'none' | 'flood_waves' | 'level_gauge' | 'radar_pulse';
  gaugeLabel?: string;
  stampText?: string;
  cameraMotion?: 'zoom_in' | 'zoom_out' | 'pan_right';
}

export interface StoryVideoProps {
  modalidad?: string;
  audioUrl: string;
  formato: '9:16' | '16:9';
  durationInFrames: number;
  words: WordItem[];
  scenes: StorySceneItem[];
}

const RainAndLightningOverlay: React.FC<{ frame: number }> = ({ frame }) => {
  const drops = Array.from({ length: 42 }).map((_, i) => {
    const x = (i * 29) % 105;
    const speed = 24 + (i % 6) * 5;
    const y = ((frame * speed + i * 53) % 118) - 12;
    return (
      <div
        key={i}
        style={{
          position: 'absolute',
          left: `${x}%`,
          top: `${y}%`,
          width: i % 3 === 0 ? 3 : 2,
          height: i % 2 === 0 ? 48 : 32,
          backgroundColor: 'rgba(224, 242, 254, 0.72)',
          borderRadius: 99,
          transform: 'rotate(14deg)',
        }}
      />
    );
  });

  const cycle = frame % 75;
  const flashOpacity =
    cycle === 10 || cycle === 14 ? 0.24 : cycle === 11 ? 0.1 : 0;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {flashOpacity > 0 && (
        <AbsoluteFill style={{ backgroundColor: `rgba(224, 242, 254, ${flashOpacity})` }} />
      )}
      {drops}
    </AbsoluteFill>
  );
};

const AnimatedWaterWaves: React.FC<{ localFrame: number; durFrames: number }> = ({
  localFrame,
  durFrames,
}) => {
  const risePct = interpolate(localFrame, [0, durFrames], [12, 30], {
    extrapolateRight: 'clamp',
  });
  const shift1 = (localFrame * 6) % 360;
  const shift2 = (localFrame * 4) % 360;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: `${risePct}%`,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <svg
        viewBox="0 0 1200 220"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          top: -36,
          left: `-${shift1 / 4}%`,
          width: '160%',
          height: 60,
        }}
      >
        <path
          d="M0,30 Q150,0 300,30 T600,30 T900,30 T1200,30 L1200,220 L0,220 Z"
          fill="rgba(56, 189, 248, 0.45)"
        />
      </svg>
      <svg
        viewBox="0 0 1200 220"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          top: -22,
          left: `-${shift2 / 5}%`,
          width: '160%',
          height: 55,
        }}
      >
        <path
          d="M0,25 Q150,55 300,25 T600,25 T900,25 T1200,25 L1200,220 L0,220 Z"
          fill="rgba(14, 165, 233, 0.55)"
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          top: 24,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'linear-gradient(180deg, rgba(14,165,233,0.55) 0%, rgba(2,132,199,0.8) 100%)',
        }}
      />
    </div>
  );
};

const LevelGaugeOverlay: React.FC<{
  localFrame: number;
  durFrames: number;
  label?: string;
}> = ({ localFrame, durFrames, label }) => {
  const fill = interpolate(localFrame, [8, Math.max(20, durFrames - 10)], [15, 88], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        right: 36,
        top: '36%',
        width: 74,
        height: 360,
        backgroundColor: 'rgba(15, 23, 42, 0.86)',
        border: '3px solid rgba(56, 189, 248, 0.9)',
        borderRadius: 20,
        padding: 10,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        boxShadow: '0 18px 45px rgba(0,0,0,0.45)',
        zIndex: 35,
      }}
    >
      <div
        style={{
          width: '100%',
          height: `${fill}%`,
          background: 'linear-gradient(180deg, #ef4444 0%, #38bdf8 100%)',
          borderRadius: 12,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: -42,
          right: 0,
          backgroundColor: '#ef4444',
          border: '2px solid #ffffff',
          color: '#fff',
          fontWeight: 800,
          fontSize: 20,
          padding: '4px 12px',
          borderRadius: 10,
          whiteSpace: 'nowrap',
        }}
      >
        {label || 'NIVEL CRÍTICO'}
      </div>
    </div>
  );
};

export const StoryVideo: React.FC<StoryVideoProps> = ({
  audioUrl,
  formato,
  durationInFrames,
  words,
  scenes,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;
  const isVertical = formato === '9:16';

  const globalProgress = interpolate(frame, [0, durationInFrames], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const activeScene =
    scenes.find((s) => currentTime >= s.start && currentTime < s.start + s.duration) ||
    scenes[scenes.length - 1];

  const localFrame = activeScene
    ? Math.max(0, Math.round((currentTime - activeScene.start) * fps))
    : 0;
  const sceneDurFrames = activeScene ? Math.max(1, Math.round(activeScene.duration * fps)) : 90;

  // Físicas independientes por capa SVG
  const midEnter = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 120 },
  });
  const midTranslateY = (1 - midEnter) * 90;

  const heroEnter = spring({
    frame: Math.max(0, localFrame - 6),
    fps,
    config: { damping: 12, stiffness: 130 },
  });
  const heroSlideX = (1 - heroEnter) * 140;
  const heroFloatY = Math.sin(localFrame / 10) * 10;
  const heroTilt =
    activeScene?.heroMotion === 'tilt_pour'
      ? interpolate(heroEnter, [0, 1], [18, -16]) + Math.sin(localFrame / 9) * 3
      : activeScene?.heroMotion === 'pulse'
      ? 0
      : Math.sin(localFrame / 14) * 3;
  const heroScale =
    activeScene?.heroMotion === 'pulse'
      ? 1 + 0.05 * Math.sin(localFrame / 6)
      : 0.9 + 0.1 * heroEnter;

  const fxOpacity = interpolate(localFrame, [10, 22], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fxScale = 0.96 + 0.04 * Math.sin(localFrame / 7);

  // Sello rojo animado con impacto y micro-temblor al caer
  const stampEnter = spring({
    frame: Math.max(0, localFrame - 10),
    fps,
    config: { damping: 10, stiffness: 210 },
  });
  const impactShake =
    localFrame >= 10 && localFrame <= 18
      ? Math.sin(localFrame * 3.5) * (18 - localFrame) * 1.1
      : 0;

  const activeIdx = words.findIndex((w) => currentTime >= w.start && currentTime <= w.end + 0.2);
  const chunkIndex = activeIdx >= 0 ? Math.floor(activeIdx / 4) : -1;
  const currentChunk = chunkIndex >= 0 ? words.slice(chunkIndex * 4, chunkIndex * 4 + 4) : [];

  return (
    <AbsoluteFill style={{ backgroundColor: '#56a8f5', fontFamily: jakartaFont }}>
      {audioUrl && <Audio src={audioUrl} volume={1} />}

      {/* Efectos de sonido sincronizados por escena */}
      {scenes.map((sc, idx) => {
        const startFrame = Math.max(0, Math.round(sc.start * fps));
        const durFrames = Math.max(15, Math.round(sc.duration * fps));
        return (
          <React.Fragment key={idx}>
            {idx > 0 && (
              <Sequence from={startFrame} durationInFrames={12}>
                <Audio src={staticFile('sfx/whoosh.wav')} volume={0.42} />
              </Sequence>
            )}
            {sc.weather === 'rain' && (
              <Sequence from={startFrame} durationInFrames={durFrames}>
                <Loop durationInFrames={120}>
                  <Audio src={staticFile('sfx/rain_loop.wav')} volume={0.28} />
                </Loop>
              </Sequence>
            )}
            {sc.overlayType === 'level_gauge' && (
              <Sequence from={startFrame + 6} durationInFrames={10}>
                <Audio src={staticFile('sfx/pop_gauge.wav')} volume={0.38} />
              </Sequence>
            )}
            {sc.stampText && (
              <Sequence from={startFrame + 10} durationInFrames={15}>
                <Audio src={staticFile('sfx/stamp_hit.wav')} volume={0.58} />
              </Sequence>
            )}
          </React.Fragment>
        );
      })}

      {/* Escenario Vectorial SVG Multicapa Animado por Piezas */}
      {activeScene?.svgCode ? (
        <AbsoluteFill
          style={{
            transform: `translateY(${impactShake}px)`,
          }}
        >
          <style>{`
            .story-svg-stage svg {
              width: 100%;
              height: 100%;
              display: block;
            }
            .story-svg-stage #layer-midground {
              transform-box: fill-box;
              transform-origin: center bottom;
              transform: translateY(${midTranslateY}px);
            }
            .story-svg-stage #layer-hero {
              transform-box: fill-box;
              transform-origin: center center;
              transform: translate(${heroSlideX}px, ${heroFloatY}px) rotate(${heroTilt}deg) scale(${heroScale});
            }
            .story-svg-stage #layer-fx {
              transform-box: fill-box;
              transform-origin: center center;
              opacity: ${fxOpacity};
              transform: scale(${fxScale});
            }
          `}</style>
          <div
            className="story-svg-stage"
            style={{ width: '100%', height: '100%' }}
            dangerouslySetInnerHTML={{ __html: activeScene.svgCode }}
          />
        </AbsoluteFill>
      ) : activeScene?.imageUrl ? (
        <AbsoluteFill style={{ overflow: 'hidden' }}>
          <Img
            src={activeScene.imageUrl}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </AbsoluteFill>
      ) : null}

      {/* Olas de agua animadas */}
      {(activeScene?.overlayType === 'flood_waves' || activeScene?.weather === 'rain') && (
        <AnimatedWaterWaves localFrame={localFrame} durFrames={sceneDurFrames} />
      )}

      {/* Medidor animado de nivel */}
      {activeScene?.overlayType === 'level_gauge' && (
        <LevelGaugeOverlay
          localFrame={localFrame}
          durFrames={sceneDurFrames}
          label={activeScene.gaugeLabel}
        />
      )}

      {/* Lluvia intensa + relámpagos */}
      {activeScene?.weather === 'rain' && <RainAndLightningOverlay frame={frame} />}

      {/* Barra superior de progreso */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 8,
          backgroundColor: 'rgba(255,255,255,0.28)',
          zIndex: 50,
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${globalProgress}%`,
            backgroundColor: '#ef4444',
          }}
        />
      </div>

      {/* Subtítulos superiores estilo infografía */}
      {currentChunk.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: isVertical ? 120 : 54,
            left: 44,
            right: 44,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            zIndex: 40,
          }}
        >
          {currentChunk.map((w, i) => {
            const isActive = currentTime >= w.start && currentTime <= w.end + 0.16;
            return (
              <span
                key={i}
                style={{
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: isVertical ? 54 : 42,
                  lineHeight: 1.15,
                  padding: isActive ? '2px 16px' : '2px 6px',
                  borderRadius: 14,
                  backgroundColor: isActive ? '#ef4444' : 'transparent',
                  border: isActive ? '3px solid #ffffff' : '3px solid transparent',
                  WebkitTextStroke: isActive ? '0px' : '2.5px #09090b',
                  paintOrder: 'stroke fill',
                  textShadow: '0 4px 10px rgba(0,0,0,0.65)',
                  transform: `scale(${isActive ? 1.06 : 1})`,
                }}
              >
                {w.word.trim()}
              </span>
            );
          })}
        </div>
      )}

      {/* Sello de impacto rojo con rebote */}
      {activeScene?.stampText && (
        <div
          style={{
            position: 'absolute',
            bottom: isVertical ? 230 : 90,
            left: '50%',
            transform: `translateX(-50%) rotate(-4deg) scale(${0.4 + 0.6 * stampEnter})`,
            opacity: stampEnter,
            border: '6px solid #ef4444',
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            color: '#ef4444',
            fontFamily: antonFont,
            fontSize: isVertical ? 64 : 48,
            padding: '10px 30px',
            borderRadius: 14,
            letterSpacing: 2,
            textTransform: 'uppercase',
            boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
            zIndex: 45,
          }}
        >
          {activeScene.stampText}
        </div>
      )}
    </AbsoluteFill>
  );
};
