import React from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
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
  videoUrl?: string;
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
  weather?: 'none' | 'rain' | 'sun';
  overlayType?:
    | 'none'
    | 'parts_stack'
    | 'arrows'
    | 'billboard'
    | 'level_gauge'
    | 'flood_waves'
    | 'year_badge'
    | 'label'
    | 'alert_icon';
  overlayText?: string;
  overlayItems?: string[];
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
          height: i % 2 === 0 ? 46 : 30,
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
        width: 310,
        height: 310,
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

const AnimatedWaterWaves: React.FC<{ localFrame: number; durFrames: number }> = ({
  localFrame,
  durFrames,
}) => {
  const risePct = interpolate(localFrame, [0, durFrames], [10, 22], {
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
  const waterHeightPct = interpolate(localFrame, [6, Math.max(24, durFrames - 12)], [12, 34], {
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
            'linear-gradient(180deg, rgba(14, 165, 233, 0.55) 0%, rgba(2, 132, 199, 0.78) 100%)',
        }}
      />

      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 36,
          right: 36,
          borderTop: '4px dashed #facc15',
          display: 'flex',
          justifyContent: 'flex-end',
        }}
      >
        <div
          style={{
            marginTop: -22,
            backgroundColor: '#0f172a',
            border: '3px solid #facc15',
            color: '#facc15',
            fontWeight: 800,
            fontSize: 24,
            padding: '6px 16px',
            borderRadius: 12,
            boxShadow: '0 8px 20px rgba(0,0,0,0.45)',
            letterSpacing: 0.5,
            textTransform: 'uppercase',
          }}
        >
          {label || 'NIVEL DEL MAR'}
        </div>
      </div>
    </div>
  );
};

const GroundReferenceLineOverlay: React.FC<{
  localFrame: number;
  label?: string;
}> = ({ localFrame, label }) => {
  const lineScale = interpolate(localFrame, [0, 14], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <div
      style={{
        position: 'absolute',
        bottom: '22%',
        left: 44,
        right: 44,
        pointerEvents: 'none',
        zIndex: 32,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
      }}
    >
      {label && (
        <div
          style={{
            marginBottom: 8,
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            border: '2.5px solid #facc15',
            color: '#facc15',
            fontWeight: 800,
            fontSize: 22,
            padding: '5px 14px',
            borderRadius: 10,
            textTransform: 'uppercase',
            opacity: lineScale,
          }}
        >
          {label}
        </div>
      )}
      <div
        style={{
          width: `${lineScale * 100}%`,
          borderTop: '4px dashed #facc15',
          boxShadow: '0 2px 10px rgba(0,0,0,0.5)',
        }}
      />
    </div>
  );
};

const PartsStackOverlay: React.FC<{
  items: string[];
  localFrame: number;
  fps: number;
  isVertical: boolean;
}> = ({ items, localFrame, fps, isVertical }) => {
  if (!items || items.length === 0) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: isVertical ? 255 : 145,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: isVertical ? '82%' : '52%',
        zIndex: 35,
        pointerEvents: 'none',
      }}
    >
      {items.slice(0, 3).map((item, idx) => {
        const startF = idx * Math.round(fps * 0.55);
        const pop = spring({
          frame: Math.max(0, localFrame - startF),
          fps,
          config: { damping: 13, stiffness: 175 },
        });
        if (localFrame < startF) return null;

        return (
          <div
            key={idx}
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.9)',
              border: '3px solid #facc15',
              borderRadius: 16,
              padding: '12px 22px',
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              transform: `translateY(${(1 - pop) * -22}px) scale(${0.92 + 0.08 * pop})`,
              opacity: pop,
              boxShadow: '0 14px 32px rgba(0,0,0,0.42)',
            }}
          >
            <span
              style={{
                backgroundColor: '#facc15',
                color: '#0f172a',
                fontFamily: antonFont,
                fontSize: 24,
                width: 36,
                height: 36,
                borderRadius: 999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {idx + 1}
            </span>
            <span
              style={{
                color: '#ffffff',
                fontWeight: 800,
                fontSize: isVertical ? 28 : 22,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}
            >
              {item}
            </span>
          </div>
        );
      })}
    </div>
  );
};

const EditorialOverlayBadge: React.FC<{
  type: StorySceneItem['overlayType'];
  text?: string;
  items?: string[];
  localFrame: number;
  fps: number;
  isVertical: boolean;
}> = ({ type, text, items, localFrame, fps, isVertical }) => {
  const enter = spring({
    frame: Math.max(0, localFrame - 3),
    fps,
    config: { damping: 13, stiffness: 170 },
  });

  if (!type || type === 'none') return null;

  if (type === 'parts_stack' && items && items.length > 0) {
    return (
      <PartsStackOverlay
        items={items}
        localFrame={localFrame}
        fps={fps}
        isVertical={isVertical}
      />
    );
  }

  if (type === 'arrows') {
    return <GroundReferenceLineOverlay localFrame={localFrame} label={text} />;
  }

  if (type === 'billboard' && text) {
    return (
      <div
        style={{
          position: 'absolute',
          top: isVertical ? 255 : 145,
          left: '50%',
          transform: `translate(-50%, 0) scale(${0.85 + 0.15 * enter})`,
          opacity: enter,
          backgroundColor: '#0f172a',
          border: '4px solid #facc15',
          borderRadius: 18,
          padding: '14px 30px',
          boxShadow: '0 18px 40px rgba(0,0,0,0.42)',
          zIndex: 35,
          textAlign: 'center',
          maxWidth: '84%',
        }}
      >
        <div
          style={{
            fontFamily: antonFont,
            fontSize: isVertical ? 46 : 36,
            color: '#facc15',
            textTransform: 'uppercase',
            letterSpacing: 1,
          }}
        >
          {text}
        </div>
      </div>
    );
  }

  if ((type === 'year_badge' || type === 'label') && text) {
    return (
      <div
        style={{
          position: 'absolute',
          top: isVertical ? 250 : 140,
          left: '50%',
          transform: `translateX(-50%) scale(${0.85 + 0.15 * enter})`,
          opacity: enter,
          backgroundColor: 'rgba(15, 23, 42, 0.9)',
          border: '3px solid #ffffff',
          color: '#ffffff',
          fontFamily: antonFont,
          fontSize: isVertical ? 38 : 28,
          padding: '8px 24px',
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
          top: isVertical ? 255 : 145,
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
            width: 74,
            height: 74,
            borderRadius: 20,
            backgroundColor: '#facc15',
            border: '4px solid #0f172a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: antonFont,
            fontSize: 50,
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

  const activeSceneIndex = scenes.findIndex(
    (s) => currentTime >= s.start && currentTime < s.start + s.duration
  );
  const resolvedIndex = activeSceneIndex >= 0 ? activeSceneIndex : scenes.length - 1;
  const activeScene = scenes[resolvedIndex];

  const localFrame = activeScene
    ? Math.max(0, Math.round((currentTime - activeScene.start) * fps))
    : 0;
  const sceneDurFrames = activeScene ? Math.max(1, Math.round(activeScene.duration * fps)) : 75;

  const mode = resolvedIndex % 3;
  let bgScale = 1.08;
  let bgX = 0;
  if (mode === 0) {
    bgScale = interpolate(localFrame, [0, sceneDurFrames], [1.03, 1.15], { extrapolateRight: 'clamp' });
  } else if (mode === 1) {
    bgScale = interpolate(localFrame, [0, sceneDurFrames], [1.15, 1.04], { extrapolateRight: 'clamp' });
  } else {
    bgScale = 1.12;
    bgX = interpolate(localFrame, [0, sceneDurFrames], [-26, 26], { extrapolateRight: 'clamp' });
  }

  const cutFlash =
    localFrame < 5 ? interpolate(localFrame, [0, 5], [0.2, 0], { extrapolateRight: 'clamp' }) : 0;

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
    frame: Math.max(0, localFrame - 8),
    fps,
    config: { damping: 10, stiffness: 210 },
  });
  const impactShake =
    localFrame >= 8 && localFrame <= 16
      ? Math.sin(localFrame * 3.5) * (16 - localFrame) * 1.1
      : 0;

  const activeIdx = words.findIndex((w) => currentTime >= w.start && currentTime <= w.end + 0.2);
  const chunkIndex = activeIdx >= 0 ? Math.floor(activeIdx / 3) : -1;
  const currentChunk = chunkIndex >= 0 ? words.slice(chunkIndex * 3, chunkIndex * 3 + 3) : [];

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
        <Sequence key={`sfx-${idx}`} from={Math.max(0, Math.round(sc.start * fps))} durationInFrames={10}>
          <Audio src={staticFile('sfx/whoosh.wav')} volume={0.16} />
        </Sequence>
      ))}

      {/* Fondo estático de respaldo para escenas sin videoUrl */}
      {!activeScene?.videoUrl && activeScene?.imageUrl ? (
        <AbsoluteFill style={{ overflow: 'hidden' }}>
          <Img
            src={activeScene.imageUrl}
            onError={() => {}}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              transform: `scale(${bgScale}) translate(${bgX}px, ${impactShake}px)`,
            }}
          />
        </AbsoluteFill>
      ) : null}

      {/* Clips animados Veo montados en su Sequence exacta para que arranquen desde 0s */}
      {scenes.map((sc, idx) => {
        if (!sc.videoUrl) return null;
        const fromFrame = Math.max(0, Math.round(sc.start * fps));
        const durFrames =
          idx === scenes.length - 1
            ? Math.max(1, durationInFrames - fromFrame)
            : Math.max(1, Math.round(sc.duration * fps));
        const shakeOffset = idx === resolvedIndex ? impactShake : 0;

        return (
          <Sequence key={`vid-${idx}`} from={fromFrame} durationInFrames={durFrames}>
            <Loop durationInFrames={120}>
              <AbsoluteFill style={{ overflow: 'hidden' }}>
                <OffthreadVideo
                  src={sc.videoUrl}
                  muted
                  onError={() => {}}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    transform: `scale(1.03) translateY(${shakeOffset}px)`,
                  }}
                />
              </AbsoluteFill>
            </Loop>
          </Sequence>
        );
      })}

      {activeScene?.weather === 'sun' && <SunRaysOverlay localFrame={localFrame} />}

      {activeScene?.heroUrl && (
        <div
          style={{
            position: 'absolute',
            left: `${activeScene.heroX ?? 50}%`,
            top: `${activeScene.heroY ?? 54}%`,
            width: `${Math.round((activeScene.heroScale ?? 0.50) * (isVertical ? 1080 : 1200))}px`,
            height: `${Math.round((activeScene.heroScale ?? 0.50) * (isVertical ? 1080 : 1200))}px`,
            transform: heroTransform,
            opacity: heroEnter,
            pointerEvents: 'none',
            zIndex: 29,
          }}
        >
          <Img
            src={activeScene.heroUrl}
            onError={() => {}}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              filter: 'drop-shadow(0 18px 26px rgba(15, 23, 42, 0.25))',
            }}
          />
        </div>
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
        items={activeScene?.overlayItems}
        localFrame={localFrame}
        fps={fps}
        isVertical={isVertical}
      />

      {cutFlash > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: `rgba(255, 255, 255, ${cutFlash})`,
            pointerEvents: 'none',
            zIndex: 38,
          }}
        />
      )}

      {/* Viñeta ligera superior para legibilidad de subtítulos arriba */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(9,9,11,0.42) 0%, rgba(9,9,11,0) 28%, rgba(9,9,11,0) 78%, rgba(9,9,11,0.25) 100%)',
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
            backgroundColor: '#facc15',
          }}
        />
      </div>

      {/* Subtítulos en la parte SUPERIOR para dejar libres a los personajes y la escena */}
      {currentChunk.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: isVertical ? 115 : 54,
            left: 44,
            right: 44,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 18,
            zIndex: 42,
          }}
        >
          {currentChunk.map((w, i) => {
            const isActive = currentTime >= w.start && currentTime <= w.end + 0.16;
            const cleanWord = w.word
              .toLowerCase()
              .replace(/[.,!?¡¿"']/g, '')
              .trim();
            const isKey = highlightSet.has(cleanWord) || /\d/.test(cleanWord);

            return (
              <span
                key={i}
                style={{
                  display: 'inline-block',
                  margin: '0 6px',
                  color: isActive || isKey ? '#facc15' : '#ffffff',
                  fontWeight: 800,
                  fontSize: isVertical ? 58 : 44,
                  lineHeight: 1.15,
                  WebkitTextStroke: '3.5px #09090b',
                  paintOrder: 'stroke fill',
                  textShadow: '0 6px 16px rgba(0, 0, 0, 0.85)',
                  transform: `scale(${isActive ? 1.08 : 1})`,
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
            bottom: isVertical ? 180 : 80,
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
