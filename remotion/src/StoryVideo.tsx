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
  heroMotion?:
    | 'static_action'
    | 'tilt_pour'
    | 'drop_top'
    | 'slide_right'
    | 'pulse'
    | 'rise_from_bottom'
    | 'none';
  heroX?: number;
  heroY?: number;
  heroScale?: number;
  actorType?: 'character' | 'none';
  actorMood?: 'curious' | 'worried' | 'alert' | 'happy';
  weather?: 'none' | 'rain' | 'sun';
  overlayType?:
    | 'none'
    | 'pour_stream'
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

const AnimatedCharacter: React.FC<{
  localFrame: number;
  fps: number;
  mood: 'curious' | 'worried' | 'alert' | 'happy';
  isSpeaking: boolean;
  isVertical: boolean;
}> = ({ localFrame, fps, mood, isSpeaking, isVertical }) => {
  const enter = spring({
    frame: Math.max(0, localFrame - 3),
    fps,
    config: { damping: 12, stiffness: 140 },
  });

  // Parpadeo natural cada ~65 frames
  const blinkCycle = localFrame % 68;
  const eyeScaleY = blinkCycle === 40 || blinkCycle === 41 ? 0.1 : 1;

  // Respiración y gesticulación de brazos al hablar
  const bodyBob = Math.sin(localFrame / 9) * 5;
  const armWave = isSpeaking
    ? Math.sin(localFrame / 3.5) * 18
    : Math.sin(localFrame / 14) * 5;
  const mouthOpen = isSpeaking ? 5 + Math.abs(Math.sin(localFrame / 2.2)) * 8 : 2;

  const shirtColor =
    mood === 'alert' || mood === 'worried'
      ? '#ef4444'
      : mood === 'happy'
      ? '#10b981'
      : '#2563eb';

  const browAngle =
    mood === 'worried' ? -14 : mood === 'alert' ? 16 : mood === 'happy' ? -6 : 0;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: isVertical ? -18 : -24,
        right: isVertical ? 24 : 56,
        width: isVertical ? 290 : 250,
        height: isVertical ? 340 : 290,
        transform: `translateY(${(1 - enter) * 140 + bodyBob}px)`,
        opacity: enter,
        pointerEvents: 'none',
        zIndex: 37,
        filter: 'drop-shadow(0 14px 24px rgba(15, 23, 42, 0.35))',
      }}
    >
      <svg viewBox="0 0 260 300" style={{ width: '100%', height: '100%' }}>
        {/* Brazo izquierdo articulado */}
        <g transform={`rotate(${-15 + armWave} 78 190)`}>
          <rect x="44" y="182" width="38" height="72" rx="19" fill={shirtColor} stroke="#0f172a" strokeWidth="4" />
          <circle cx="63" cy="252" r="14" fill="#fed7aa" stroke="#0f172a" strokeWidth="4" />
        </g>

        {/* Brazo derecho articulado */}
        <g transform={`rotate(${15 - armWave} 182 190)`}>
          <rect x="178" y="182" width="38" height="72" rx="19" fill={shirtColor} stroke="#0f172a" strokeWidth="4" />
          <circle cx="197" cy="252" r="14" fill="#fed7aa" stroke="#0f172a" strokeWidth="4" />
        </g>

        {/* Torso */}
        <path
          d="M 72 180 Q 130 162 188 180 L 200 295 L 60 295 Z"
          fill={shirtColor}
          stroke="#0f172a"
          strokeWidth="4.5"
        />

        {/* Cuello */}
        <rect x="114" y="145" width="32" height="32" rx="10" fill="#fdba74" stroke="#0f172a" strokeWidth="4" />

        {/* Cabeza estilizada */}
        <circle cx="130" cy="104" r="56" fill="#fed7aa" stroke="#0f172a" strokeWidth="4.5" />

        {/* Cabello moderno */}
        <path
          d="M 74 96 C 72 52, 188 52, 186 96 C 174 72, 92 72, 74 96 Z"
          fill="#1e293b"
          stroke="#0f172a"
          strokeWidth="4"
        />

        {/* Ojos grandes expresivos con parpadeo */}
        <g transform={`translate(108, 104) scale(1, ${eyeScaleY})`}>
          <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#0f172a" strokeWidth="3.5" />
          <circle cx="2" cy="0" r="6" fill="#0f172a" />
          <circle cx="4" cy="-3" r="2.2" fill="#ffffff" />
        </g>
        <g transform={`translate(152, 104) scale(1, ${eyeScaleY})`}>
          <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#0f172a" strokeWidth="3.5" />
          <circle cx="2" cy="0" r="6" fill="#0f172a" />
          <circle cx="4" cy="-3" r="2.2" fill="#ffffff" />
        </g>

        {/* Cejas expresivas */}
        <line
          x1="94"
          y1="86"
          x2="120"
          y2="86"
          stroke="#0f172a"
          strokeWidth="4.5"
          strokeLinecap="round"
          transform={`rotate(${browAngle} 107 86)`}
        />
        <line
          x1="140"
          y1="86"
          x2="166"
          y2="86"
          stroke="#0f172a"
          strokeWidth="4.5"
          strokeLinecap="round"
          transform={`rotate(${-browAngle} 153 86)`}
        />

        {/* Boca animada según emoción y habla */}
        {mood === 'happy' ? (
          <path
            d={`M 116 128 Q 130 ${136 + mouthOpen} 144 128`}
            fill={isSpeaking ? '#991b1b' : 'none'}
            stroke="#0f172a"
            strokeWidth="4"
            strokeLinecap="round"
          />
        ) : mood === 'worried' || mood === 'alert' ? (
          <ellipse
            cx="130"
            cy="132"
            rx="10"
            ry={Math.max(4, mouthOpen * 0.7)}
            fill="#991b1b"
            stroke="#0f172a"
            strokeWidth="3.5"
          />
        ) : (
          <ellipse
            cx="130"
            cy="131"
            rx="9"
            ry={Math.max(3, mouthOpen * 0.65)}
            fill="#991b1b"
            stroke="#0f172a"
            strokeWidth="3.5"
          />
        )}
      </svg>
    </div>
  );
};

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
    cycle === 10 || cycle === 14 ? 0.2 : cycle === 11 ? 0.08 : 0;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 34 }}>
      {flashOpacity > 0 && (
        <AbsoluteFill style={{ backgroundColor: `rgba(224, 242, 254, ${flashOpacity})` }} />
      )}
      {drops}
    </AbsoluteFill>
  );
};

const SunRaysOverlay: React.FC<{ localFrame: number }> = ({ localFrame }) => {
  const rot = (localFrame * 0.5) % 360;
  return (
    <div
      style={{
        position: 'absolute',
        top: -90,
        right: -90,
        width: 320,
        height: 320,
        pointerEvents: 'none',
        zIndex: 24,
        transform: `rotate(${rot}deg)`,
      }}
    >
      <svg viewBox="0 0 200 200" style={{ width: '100%', height: '100%' }}>
        <circle cx="100" cy="100" r="44" fill="#fde047" opacity={0.9} />
        <circle cx="100" cy="100" r="66" fill="#fef08a" opacity={0.32} />
      </svg>
    </div>
  );
};

const PouringStreamOverlay: React.FC<{
  localFrame: number;
  heroX: number;
  heroY: number;
}> = ({ localFrame, heroX, heroY }) => {
  const flowOffset = (localFrame * 9) % 40;
  const ripple1 = (localFrame % 36) / 36;
  const ripple2 = ((localFrame + 18) % 36) / 36;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${heroX}%`,
        top: `${heroY}%`,
        transform: 'translate(-50%, -50%)',
        width: 540,
        height: 540,
        pointerEvents: 'none',
        zIndex: 32,
      }}
    >
      <svg viewBox="0 0 1000 1000" style={{ width: '100%', height: '100%' }}>
        <path
          d="M 465 370 Q 438 490 462 615"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray="24 26"
          strokeDashoffset={-flowOffset}
          opacity={0.88}
        />
        <ellipse
          cx={485}
          cy={635}
          rx={35 + ripple1 * 125}
          ry={12 + ripple1 * 42}
          fill="none"
          stroke="#e0f2fe"
          strokeWidth={4 * (1 - ripple1)}
          opacity={0.9 * (1 - ripple1)}
        />
        <ellipse
          cx={485}
          cy={635}
          rx={35 + ripple2 * 125}
          ry={12 + ripple2 * 42}
          fill="none"
          stroke="#7dd3fc"
          strokeWidth={4 * (1 - ripple2)}
          opacity={0.9 * (1 - ripple2)}
        />
      </svg>
    </div>
  );
};

const AnimatedWaterWaves: React.FC<{ localFrame: number; durFrames: number }> = ({
  localFrame,
  durFrames,
}) => {
  const risePct = interpolate(localFrame, [0, durFrames], [10, 26], {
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
        zIndex: 26,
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
          background:
            'linear-gradient(180deg, rgba(14,165,233,0.55) 0%, rgba(2,132,199,0.78) 100%)',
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
  const waterHeightPct = interpolate(localFrame, [6, Math.max(24, durFrames - 12)], [14, 44], {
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
        zIndex: 31,
      }}
    >
      <svg
        viewBox="0 0 1200 120"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          top: -28,
          left: `-${waveShift / 4}%`,
          width: '160%',
          height: 44,
        }}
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
          background:
            'linear-gradient(180deg, rgba(14, 165, 233, 0.6) 0%, rgba(2, 132, 199, 0.82) 100%)',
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
            letterSpacing: 0.5,
          }}
        >
          {label || 'NIVEL CRÍTICO'}
        </div>
      </div>
    </div>
  );
};

const EditorialOverlayBadge: React.FC<{
  type: StorySceneItem['overlayType'];
  text?: string;
  localFrame: number;
  fps: number;
  isVertical: boolean;
}> = ({ type, text, localFrame, fps, isVertical }) => {
  const enter = spring({
    frame: Math.max(0, localFrame - 4),
    fps,
    config: { damping: 13, stiffness: 170 },
  });

  if (!type || type === 'none') return null;

  if (type === 'billboard' && text) {
    return (
      <div
        style={{
          position: 'absolute',
          top: isVertical ? '25%' : '20%',
          left: '50%',
          transform: `translate(-50%, 0) scale(${0.85 + 0.15 * enter})`,
          opacity: enter,
          backgroundColor: '#ffffff',
          border: '5px solid #1e293b',
          borderRadius: 18,
          padding: '16px 32px',
          boxShadow: '0 18px 40px rgba(0,0,0,0.35)',
          zIndex: 35,
          textAlign: 'center',
          maxWidth: '82%',
        }}
      >
        <div
          style={{
            fontFamily: antonFont,
            fontSize: isVertical ? 46 : 36,
            color: '#0f172a',
            textTransform: 'uppercase',
            letterSpacing: 1,
          }}
        >
          {text}
        </div>
      </div>
    );
  }

  if (
    (type === 'year_badge' ||
      type === 'season_tag' ||
      type === 'label' ||
      type === 'clock') &&
    text
  ) {
    return (
      <div
        style={{
          position: 'absolute',
          top: isVertical ? 260 : 140,
          left: '50%',
          transform: `translateX(-50%) scale(${0.85 + 0.15 * enter})`,
          opacity: enter,
          backgroundColor: type === 'year_badge' ? '#0f172a' : '#2563eb',
          border: '3px solid #ffffff',
          color: '#ffffff',
          fontFamily: antonFont,
          fontSize: isVertical ? 40 : 30,
          padding: '8px 26px',
          borderRadius: 999,
          letterSpacing: 1.5,
          textTransform: 'uppercase',
          boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
          zIndex: 35,
        }}
      >
        {text}
      </div>
    );
  }

  if (type === 'alert_icon') {
    const pulse = 1 + 0.06 * Math.sin(localFrame / 5);
    return (
      <div
        style={{
          position: 'absolute',
          bottom: isVertical ? 140 : 50,
          left: '50%',
          transform: `translateX(-50%) scale(${enter * pulse})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 8,
          zIndex: 36,
        }}
      >
        <div
          style={{
            width: 78,
            height: 78,
            borderRadius: 20,
            backgroundColor: '#facc15',
            border: '4px solid #0f172a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: antonFont,
            fontSize: 52,
            color: '#0f172a',
            boxShadow: '0 12px 30px rgba(0,0,0,0.4)',
          }}
        >
          !
        </div>
        {text && (
          <span
            style={{
              backgroundColor: '#dc2626',
              border: '2px solid #ffffff',
              color: '#ffffff',
              fontWeight: 800,
              fontSize: 22,
              padding: '4px 14px',
              borderRadius: 10,
            }}
          >
            {text}
          </span>
        )}
      </div>
    );
  }

  if (type === 'question_mark') {
    const bob = Math.sin(localFrame / 8) * 10;
    return (
      <div
        style={{
          position: 'absolute',
          top: isVertical ? '23%' : '18%',
          left: '50%',
          transform: `translate(-50%, ${bob}px) scale(${0.6 + 0.4 * enter})`,
          opacity: enter,
          fontFamily: antonFont,
          fontSize: isVertical ? 170 : 120,
          color: '#facc15',
          WebkitTextStroke: '6px #0f172a',
          paintOrder: 'stroke fill',
          textShadow: '0 16px 35px rgba(0,0,0,0.45)',
          zIndex: 36,
          pointerEvents: 'none',
        }}
      >
        ?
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

  const localFrame = activeScene
    ? Math.max(0, Math.round((currentTime - activeScene.start) * fps))
    : 0;
  const sceneDurFrames = activeScene ? Math.max(1, Math.round(activeScene.duration * fps)) : 90;

  const bgScale = interpolate(localFrame, [0, sceneDurFrames], [1.03, 1.12], {
    extrapolateRight: 'clamp',
  });

  const heroEnter = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 155 },
  });

  const motion = activeScene?.heroMotion || 'rise_from_bottom';
  let heroTransform = `translate(-50%, -50%) scale(${0.92 + 0.08 * heroEnter})`;

  if (motion === 'static_action' || motion === 'tilt_pour') {
    heroTransform = `translate(-50%, -50%) scale(${0.92 + 0.08 * heroEnter})`;
  } else if (motion === 'rise_from_bottom') {
    heroTransform = `translate(-50%, calc(-50% + ${(1 - heroEnter) * 48}px)) scale(${0.9 + 0.1 * heroEnter})`;
  } else if (motion === 'drop_top') {
    heroTransform = `translate(-50%, calc(-50% - ${(1 - heroEnter) * 95}px)) scale(${0.94 + 0.06 * heroEnter})`;
  } else if (motion === 'slide_right') {
    const travelX = interpolate(localFrame, [0, sceneDurFrames], [-26, 26], {
      extrapolateRight: 'clamp',
    });
    heroTransform = `translate(calc(-50% + ${travelX}px), -50%) scale(${0.94 + 0.06 * heroEnter})`;
  } else if (motion === 'pulse') {
    const pulse = 1 + 0.04 * Math.sin(localFrame / 7);
    heroTransform = `translate(-50%, -50%) scale(${pulse})`;
  }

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
  const isSpeaking = activeIdx >= 0;
  const chunkIndex = activeIdx >= 0 ? Math.floor(activeIdx / 4) : -1;
  const currentChunk = chunkIndex >= 0 ? words.slice(chunkIndex * 4, chunkIndex * 4 + 4) : [];

  const highlightSet = new Set(
    (activeScene?.highlightWords || []).map((w) =>
      w.toLowerCase().replace(/[.,!?¡¿"']/g, '').trim()
    )
  );

  return (
    <AbsoluteFill style={{ backgroundColor: '#56a8f5', fontFamily: jakartaFont }}>
      {audioUrl && <Audio src={audioUrl} volume={1} />}

      <Loop durationInFrames={240}>
        <Audio src={staticFile('sfx/ambient.wav')} volume={0.14} />
      </Loop>

      {scenes.map((sc, idx) => (
        <Sequence key={idx} from={Math.max(0, Math.round(sc.start * fps))} durationInFrames={10}>
          <Audio src={staticFile('sfx/whoosh.wav')} volume={0.16} />
        </Sequence>
      ))}

      {activeScene?.imageUrl && (
        <AbsoluteFill style={{ overflow: 'hidden' }}>
          <Img
            src={activeScene.imageUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${bgScale}) translateY(${impactShake}px)`,
            }}
          />
        </AbsoluteFill>
      )}

      {activeScene?.weather === 'sun' && <SunRaysOverlay localFrame={localFrame} />}

      {activeScene?.heroUrl && (
        <div
          style={{
            position: 'absolute',
            left: `${activeScene.heroX ?? 50}%`,
            top: `${activeScene.heroY ?? 64}%`,
            width: `${Math.round((activeScene.heroScale ?? 0.56) * (isVertical ? 1080 : 1200))}px`,
            height: `${Math.round((activeScene.heroScale ?? 0.56) * (isVertical ? 1080 : 1200))}px`,
            transform: heroTransform,
            opacity: heroEnter,
            pointerEvents: 'none',
            zIndex: 29,
          }}
        >
          <Img
            src={activeScene.heroUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              filter: 'drop-shadow(0 18px 26px rgba(15, 23, 42, 0.25))',
            }}
          />
        </div>
      )}

      {/* Actor vectorial SVG animado a 30 fps estilo Kurzgesagt */}
      {activeScene?.actorType === 'character' && !activeScene?.heroUrl && (
        <AnimatedCharacter
          localFrame={localFrame}
          fps={fps}
          mood={activeScene.actorMood || 'curious'}
          isSpeaking={isSpeaking}
          isVertical={isVertical}
        />
      )}

      {(activeScene?.overlayType === 'pour_stream' || activeScene?.heroMotion === 'tilt_pour') && (
        <PouringStreamOverlay
          localFrame={localFrame}
          heroX={activeScene.heroX ?? 50}
          heroY={activeScene.heroY ?? 64}
        />
      )}

      {(activeScene?.overlayType === 'flood_waves' || activeScene?.weather === 'rain') && (
        <AnimatedWaterWaves localFrame={localFrame} durFrames={sceneDurFrames} />
      )}

      {activeScene?.overlayType === 'level_gauge' && (
        <LevelGaugeOverlay
          localFrame={localFrame}
          durFrames={sceneDurFrames}
          label={activeScene.overlayText || activeScene.gaugeLabel}
        />
      )}

      <EditorialOverlayBadge
        type={activeScene?.overlayType}
        text={activeScene?.overlayText}
        localFrame={localFrame}
        fps={fps}
        isVertical={isVertical}
      />

      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(9,9,11,0.18) 0%, rgba(9,9,11,0) 25%, rgba(9,9,11,0) 80%, rgba(9,9,11,0.22) 100%)',
          pointerEvents: 'none',
          zIndex: 33,
        }}
      />

      {activeScene?.weather === 'rain' && <RainAndLightningOverlay frame={frame} />}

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
            const cleanWord = w.word
              .toLowerCase()
              .replace(/[.,!?¡¿"']/g, '')
              .trim();
            const isKey = highlightSet.has(cleanWord);

            return (
              <span
                key={i}
                style={{
                  color: isActive && !isKey ? '#facc15' : '#ffffff',
                  fontWeight: 800,
                  fontSize: isVertical ? 54 : 42,
                  lineHeight: 1.15,
                  padding: isKey ? '2px 16px' : '2px 6px',
                  borderRadius: 14,
                  backgroundColor: isKey
                    ? '#ef4444'
                    : isActive
                    ? 'rgba(15, 23, 42, 0.82)'
                    : 'transparent',
                  border: isKey ? '3px solid #ffffff' : '3px solid transparent',
                  WebkitTextStroke: isKey ? '0px' : '2.5px #09090b',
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
