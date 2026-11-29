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
  imageUrl: string;
  heroUrl?: string;
  heroMotion?: 'tilt_pour' | 'drop_top' | 'slide_right' | 'pulse' | 'rise_from_bottom' | 'none';
  heroX?: number;
  heroY?: number;
  heroScale?: number;
  weather?: 'none' | 'rain' | 'sun';
  overlayType?:
    | 'none'
    | 'flood_waves'
    | 'level_gauge'
    | 'clock'
    | 'arrows'
    | 'billboard'
    | 'year_badge'
    | 'alert_icon'
    | 'season_tag'
    | 'label'
    | 'question_mark';
  overlayText?: string;
  gaugeLabel?: string;
  stampText?: string;
  highlightWords?: string[];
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
  const drops = Array.from({ length: 40 }).map((_, i) => {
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
  const flashOpacity = cycle === 10 || cycle === 14 ? 0.22 : cycle === 11 ? 0.08 : 0;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 26 }}>
      {flashOpacity > 0 && (
        <AbsoluteFill style={{ backgroundColor: `rgba(224, 242, 254, ${flashOpacity})` }} />
      )}
      {drops}
    </AbsoluteFill>
  );
};

const SunRaysOverlay: React.FC<{ frame: number }> = ({ frame }) => {
  const rot = (frame * 0.4) % 360;
  return (
    <div
      style={{
        position: 'absolute',
        top: -120,
        right: -120,
        width: 440,
        height: 440,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(253,224,71,0.55) 0%, rgba(253,224,71,0) 70%)',
        transform: `rotate(${rot}deg)`,
        pointerEvents: 'none',
        zIndex: 15,
      }}
    />
  );
};

const AnimatedWaterWaves: React.FC<{ localFrame: number; durFrames: number }> = ({
  localFrame,
  durFrames,
}) => {
  const risePct = interpolate(localFrame, [0, durFrames], [12, 28], { extrapolateRight: 'clamp' });
  const shift1 = (localFrame * 6) % 360;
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
        zIndex: 25,
      }}
    >
      <svg
        viewBox="0 0 1200 220"
        preserveAspectRatio="none"
        style={{ position: 'absolute', top: -32, left: `-${shift1 / 4}%`, width: '160%', height: 55 }}
      >
        <path
          d="M0,30 Q150,0 300,30 T600,30 T900,30 T1200,30 L1200,220 L0,220 Z"
          fill="rgba(14, 165, 233, 0.55)"
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          top: 20,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'linear-gradient(180deg, rgba(14,165,233,0.58) 0%, rgba(2,132,199,0.82) 100%)',
        }}
      />
    </div>
  );
};

const LevelGaugeOverlay: React.FC<{ localFrame: number; durFrames: number; label?: string }> = ({
  localFrame,
  durFrames,
  label,
}) => {
  const waterHeightPct = interpolate(localFrame, [6, Math.max(24, durFrames - 12)], [14, 46], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const waveShift = (localFrame * 5) % 360;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: `${waterHeightPct}%`,
        pointerEvents: 'none',
        zIndex: 28,
      }}
    >
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        style={{ position: 'absolute', top: -28, left: `-${waveShift / 4}%`, width: '160%', height: 44 }}
      >
        <path
          d="M0,22 Q150,0 300,22 T600,22 T900,22 T1200,22 L1200,120 L0,120 Z"
          fill="rgba(14, 165, 233, 0.72)"
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'linear-gradient(180deg, rgba(14, 165, 233, 0.62) 0%, rgba(2, 132, 199, 0.84) 100%)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 36,
          right: 36,
          borderTop: '4px dashed #ffffff',
          display: 'flex',
          justifyContent: 'flex-end',
        }}
      >
        <div
          style={{
            marginTop: -22,
            backgroundColor: '#ef4444',
            border: '3px solid #ffffff',
            color: '#ffffff',
            fontWeight: 800,
            fontSize: 24,
            padding: '6px 16px',
            borderRadius: 12,
            boxShadow: '0 8px 20px rgba(0,0,0,0.4)',
          }}
        >
          {label || 'NIVEL CRÍTICO'}
        </div>
      </div>
    </div>
  );
};

const SceneDynamicOverlay: React.FC<{
  type?: StorySceneItem['overlayType'];
  text?: string;
  localFrame: number;
  durFrames: number;
  fps: number;
}> = ({ type, text, localFrame, durFrames, fps }) => {
  if (!type || type === 'none') return null;
  if (type === 'flood_waves') return <AnimatedWaterWaves localFrame={localFrame} durFrames={durFrames} />;
  if (type === 'level_gauge') return <LevelGaugeOverlay localFrame={localFrame} durFrames={durFrames} label={text} />;

  const pop = spring({ frame: Math.max(0, localFrame - 6), fps, config: { damping: 12, stiffness: 170 } });

  if (type === 'year_badge' || type === 'season_tag' || type === 'label') {
    const bg = type === 'year_badge' ? '#ef4444' : type === 'season_tag' ? '#f59e0b' : '#0f172a';
    return (
      <div
        style={{
          position: 'absolute',
          bottom: 180,
          left: '50%',
          transform: `translateX(-50%) scale(${0.6 + 0.4 * pop})`,
          opacity: pop,
          backgroundColor: bg,
          border: '4px solid #ffffff',
          color: '#ffffff',
          fontWeight: 800,
          fontSize: 34,
          padding: '10px 28px',
          borderRadius: 18,
          boxShadow: '0 14px 32px rgba(0,0,0,0.38)',
          letterSpacing: 1,
          textTransform: 'uppercase',
          zIndex: 35,
        }}
      >
        {text || 'DATO CLAVE'}
      </div>
    );
  }

  if (type === 'billboard' || type === 'clock') {
    const barPct = interpolate(localFrame, [8, Math.max(25, durFrames - 8)], [10, 74], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    return (
      <div
        style={{
          position: 'absolute',
          bottom: 155,
          left: '50%',
          width: '78%',
          transform: `translateX(-50%) scale(${0.7 + 0.3 * pop})`,
          opacity: pop,
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          border: '4px solid #38bdf8',
          borderRadius: 22,
          padding: '18px 26px',
          color: '#ffffff',
          boxShadow: '0 20px 45px rgba(0,0,0,0.45)',
          zIndex: 35,
        }}
      >
        <div style={{ fontSize: 28, fontWeight: 800, textAlign: 'center', marginBottom: 12 }}>
          {text || 'INDICADOR CLAVE'}
        </div>
        <div style={{ width: '100%', height: 18, backgroundColor: '#1e293b', borderRadius: 99, overflow: 'hidden' }}>
          <div style={{ width: `${barPct}%`, height: '100%', backgroundColor: '#facc15', borderRadius: 99 }} />
        </div>
      </div>
    );
  }

  if (type === 'alert_icon' || type === 'question_mark') {
    const symbol = type === 'alert_icon' ? '⚠️' : '❓';
    return (
      <div
        style={{
          position: 'absolute',
          bottom: 170,
          left: '50%',
          transform: `translateX(-50%) scale(${0.5 + 0.5 * pop})`,
          opacity: pop,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
          zIndex: 35,
        }}
      >
        <div style={{ fontSize: 88, filter: 'drop-shadow(0 10px 20px rgba(0,0,0,0.4))' }}>{symbol}</div>
        {text && (
          <div
            style={{
              backgroundColor: '#ef4444',
              border: '3px solid #ffffff',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 28,
              padding: '6px 20px',
              borderRadius: 14,
            }}
          >
            {text}
          </div>
        )}
      </div>
    );
  }

  if (type === 'arrows') {
    const bounce = Math.sin(localFrame / 5) * 14;
    return (
      <div
        style={{
          position: 'absolute',
          bottom: 220,
          left: '50%',
          transform: `translate(-50%, ${bounce}px)`,
          fontSize: 72,
          color: '#ef4444',
          fontWeight: 900,
          textShadow: '0 6px 18px rgba(0,0,0,0.45)',
          zIndex: 35,
        }}
      >
        ⬆️ {text || ''} ⬆️
      </div>
    );
  }

  return null;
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

  const localFrame = activeScene ? Math.max(0, Math.round((currentTime - activeScene.start) * fps)) : 0;
  const sceneDurFrames = activeScene ? Math.max(1, Math.round(activeScene.duration * fps)) : 90;

  const bgScale = interpolate(localFrame, [0, sceneDurFrames], [1.03, 1.11], { extrapolateRight: 'clamp' });

  const heroEnter = spring({
    frame: Math.max(0, localFrame - 4),
    fps,
    config: { damping: 11, stiffness: 135 },
  });

  const motion = activeScene?.heroMotion || 'slide_right';
  let offsetX = 0;
  let offsetY = motion === 'none' ? 0 : Math.sin(localFrame / 10) * 8;
  let rotateDeg = motion === 'none' ? 0 : Math.sin(localFrame / 14) * 2.5;
  let dynScale = motion === 'none' ? 1 : 0.85 + 0.15 * heroEnter;

  if (motion === 'slide_right') {
    offsetX = (1 - heroEnter) * 240;
  } else if (motion === 'drop_top') {
    offsetY = (1 - heroEnter) * -300 + Math.sin(localFrame / 12) * 8;
  } else if (motion === 'rise_from_bottom') {
    offsetY = (1 - heroEnter) * 280;
  } else if (motion === 'tilt_pour') {
    offsetX = (1 - heroEnter) * 200;
    rotateDeg = interpolate(heroEnter, [0, 1], [20, -18]) + Math.sin(localFrame / 8) * 3;
  } else if (motion === 'pulse') {
    dynScale = 0.92 + 0.08 * heroEnter + 0.04 * Math.sin(localFrame / 6);
  }

  const stampDelay = Math.min(18, Math.floor(sceneDurFrames * 0.35));
  const stampEnter = spring({
    frame: Math.max(0, localFrame - stampDelay),
    fps,
    config: { damping: 10, stiffness: 210 },
  });
  const impactShake =
    localFrame >= stampDelay && localFrame <= stampDelay + 8
      ? Math.sin(localFrame * 3.5) * (stampDelay + 8 - localFrame) * 1.1
      : 0;

  const activeIdx = words.findIndex((w) => currentTime >= w.start && currentTime <= w.end + 0.2);
  const chunkIndex = activeIdx >= 0 ? Math.floor(activeIdx / 4) : -1;
  const currentChunk = chunkIndex >= 0 ? words.slice(chunkIndex * 4, chunkIndex * 4 + 4) : [];
  const highlights = (activeScene?.highlightWords || []).map((h) => h.replace(/[.,!?;:]/g, '').toLowerCase());

  const heroBaseWidth = (isVertical ? 1080 : 1200) * (activeScene?.heroScale ?? 0.52);

  return (
    <AbsoluteFill style={{ backgroundColor: '#56a8f5', fontFamily: jakartaFont }}>
      {audioUrl && <Audio src={audioUrl} volume={1} />}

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
              <Sequence from={startFrame + Math.min(18, Math.floor(durFrames * 0.35))} durationInFrames={15}>
                <Audio src={staticFile('sfx/stamp_hit.wav')} volume={0.58} />
              </Sequence>
            )}
          </React.Fragment>
        );
      })}

      {/* CAPA 1: Escenario base */}
      {activeScene?.imageUrl && (
        <AbsoluteFill style={{ overflow: 'hidden' }}>
          <Img
            src={activeScene.imageUrl}
            onError={() => {}}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${bgScale}) translateY(${impactShake}px)`,
            }}
          />
        </AbsoluteFill>
      )}

      {activeScene?.weather === 'sun' && <SunRaysOverlay frame={frame} />}

      {/* CAPA 2: Objeto protagonista transparente */}
      {activeScene?.heroUrl && (
        <div
          style={{
            position: 'absolute',
            left: `${activeScene.heroX ?? 50}%`,
            top: `${activeScene.heroY ?? 58}%`,
            width: heroBaseWidth,
            opacity: motion === 'none' ? 1 : heroEnter,
            transform: `translate(-50%, -50%) translate(${offsetX}px, ${offsetY + impactShake}px) rotate(${rotateDeg}deg) scale(${dynScale})`,
            filter: 'drop-shadow(0 22px 26px rgba(15, 23, 42, 0.34))',
            pointerEvents: 'none',
            zIndex: 20,
          }}
        >
          <Img
            src={activeScene.heroUrl}
            onError={() => {}}
            style={{ width: '100%', height: 'auto', display: 'block' }}
          />
        </div>
      )}

      {/* CAPA 3: Overlays dinámicos universales */}
      <SceneDynamicOverlay
        type={activeScene?.overlayType}
        text={activeScene?.overlayText || activeScene?.gaugeLabel}
        localFrame={localFrame}
        durFrames={sceneDurFrames}
        fps={fps}
      />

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
        <div style={{ height: '100%', width: `${globalProgress}%`, backgroundColor: '#ef4444' }} />
      </div>

      {/* Subtítulos superiores con palabra clave en caja roja y palabra activa en amarillo */}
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
            const cleanToken = w.word.trim().replace(/[.,!?;:]/g, '').toLowerCase();
            const isKey = highlights.includes(cleanToken);
            const isActive = currentTime >= w.start && currentTime <= w.end + 0.16;
            return (
              <span
                key={i}
                style={{
                  color: isActive && !isKey ? '#facc15' : '#ffffff',
                  fontWeight: 800,
                  fontSize: isVertical ? 54 : 42,
                  lineHeight: 1.15,
                  padding: isKey || isActive ? '2px 16px' : '2px 6px',
                  borderRadius: 14,
                  backgroundColor: isKey ? '#ef4444' : isActive ? 'rgba(15, 23, 42, 0.78)' : 'transparent',
                  border: isKey ? '3px solid #ffffff' : '3px solid transparent',
                  WebkitTextStroke: isKey ? '0px' : '2.5px #09090b',
                  paintOrder: 'stroke fill',
                  textShadow: '0 4px 10px rgba(0,0,0,0.65)',
                  transform: `scale(${isActive ? 1.07 : 1})`,
                }}
              >
                {w.word.trim()}
              </span>
            );
          })}
        </div>
      )}

      {/* Sello de impacto rojo sincronizado al clímax de la frase */}
      {activeScene?.stampText && (
        <div
          style={{
            position: 'absolute',
            bottom: isVertical ? 230 : 90,
            left: '50%',
            transform: `translateX(-50%) rotate(-4deg) scale(${0.4 + 0.6 * stampEnter})`,
            opacity: stampEnter,
            border: '6px solid #ef4444',
            backgroundColor: 'rgba(15, 23, 42, 0.92)',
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
