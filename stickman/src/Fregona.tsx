import React from "react";
import { AbsoluteFill, Audio, Sequence, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ARCHIVO_BLACK, loadVdltFonts } from "./fonts/vdlt";
import { FPS, H, W, clamp, hash } from "./base";
import { Entorno, Mundo, PLANOS, TT, camara } from "./mundo";
import { Revisor } from "./revisor";
import { crearDibujo } from "./dibujo";
import { PALABRAS } from "./palabras";

export const DUR = Math.max(90, Math.round((TT?.FIN ?? 40) * FPS));
const LIMA = "#C6F94D";

const CamRig: React.FC<{ pos: THREE.Vector3; look: THREE.Vector3; fov: number }> = ({ pos, look, fov }) => {
  const { camera } = useThree();
  const pc = camera as THREE.PerspectiveCamera;
  pc.fov = fov;
  pc.near = pos.y > 25 ? 2 : 0.25;
  pc.far = pos.y > 25 ? 700 : 120;
  pc.position.copy(pos);
  pc.lookAt(look);
  pc.updateProjectionMatrix();
  return null;
};

export const Efectos: React.FC<{ t: number; mira: THREE.Vector3 }> = ({ t, mira }) => {
  const { gl, scene, camera, size } = useThree();
  const { composer, dibujo } = React.useMemo(() => {
    const target = new THREE.WebGLRenderTarget(size.width, size.height, { type: THREE.HalfFloatType, samples: 4 });
    const c = new EffectComposer(gl, target);
    c.addPass(new RenderPass(scene, camera));
    const d = crearDibujo(gl, scene, camera, size.width, size.height);
    c.addPass(d.pintura);
    c.addPass(d.trazo);
    c.addPass(d.foco);
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.22, 0.35, 1.25));
    c.addPass(new OutputPass());
    c.addPass(d.color);
    c.setSize(size.width, size.height);
    return { composer: c, dibujo: d };
  }, [gl, scene, camera, size.width, size.height]);
  useFrame(() => {
    dibujo.antes(t, camera.position.distanceTo(mira));
    composer.render();
  }, 1);
  return null;
};

const Escena: React.FC<{ t: number; revisar: boolean; subtitulos: boolean }> = ({ t, revisar, subtitulos }) => {
  const { pos, look, fov, plano, llegando, foco } = camara(t);
  const sujeto = "libre" in plano ? undefined : plano.sujeto;
  return (
    <>
      <Entorno />
      <CamRig pos={pos} look={look} fov={fov} />
      <Mundo t={t} />
      <Efectos t={t} mira={foco?.p ?? look} />
      {revisar ? (
        <Revisor
          t={t}
          sujeto={sujeto}
          tipo={"libre" in plano ? "mapa" : plano.tipo}
          subtitulos={subtitulos}
          llegando={llegando}
          foco={foco}
          efectos
        />
      ) : null}
    </>
  );
};

type Grupo = { palabras: [string, number, number][]; a: number; b: number };
const GRUPOS: Grupo[] = (() => {
  const out: Grupo[] = [];
  let cur: [string, number, number][] = [];
  PALABRAS.forEach((w, i) => {
    cur.push(w);
    const corta = /[.,:…]$/.test(w[0]) || cur.length >= 3;
    const siguiente = PALABRAS[i + 1];
    if (corta || !siguiente) {
      out.push({ palabras: cur, a: cur[0][1], b: siguiente ? siguiente[1] : cur[cur.length - 1][2] + 0.5 });
      cur = [];
    }
  });
  return out;
})();

const Subtitulos: React.FC<{ t: number }> = ({ t }) => {
  const g = GRUPOS.find((x) => t >= x.a - 0.05 && t < x.b);
  if (!g) return null;
  const k = clamp((t - g.a + 0.05) / 0.12);
  return (
    <div
      style={{
        position: "absolute",
        top: 1190,
        left: 70,
        width: W - 140,
        display: "flex",
        justifyContent: "center",
        flexWrap: "wrap",
        gap: "0 22px",
        transform: `scale(${0.9 + 0.1 * k})`,
        opacity: k,
      }}
    >
      {g.palabras.map(([p, a], i) => {
        const activa = t >= a - 0.03;
        const esActual =
          i === g.palabras.findIndex((w) => t >= w[1] - 0.03 && (g.palabras[g.palabras.indexOf(w) + 1]?.[1] ?? 999) > t);
        return (
          <span
            key={i}
            style={{
              fontFamily: ARCHIVO_BLACK,
              fontSize: 84,
              lineHeight: 1.08,
              textTransform: "uppercase",
              color: activa ? (esActual ? LIMA : "#ffffff") : "rgba(255,255,255,0.55)",
              textShadow:
                "0 0 3px #000, 0 5px 0 #111, 4px 4px 0 #111, -4px 4px 0 #111, 4px -3px 0 #111, -4px -3px 0 #111, 0 10px 24px rgba(0,0,0,0.55)",
            }}
          >
            {p.replace(/[.,]$/, "")}
          </span>
        );
      })}
    </div>
  );
};

/* Sonidos dinámicos sincronizados con los cambios de plano */
const WHOOSH = ["whoosh", "whoosh2", "whoosh3", "whoosh4"];
const SONIDOS_PLANOS: [number, string, number][] = (() => {
  const list: [number, string, number][] = [[0.0, "whoosh", 0.28]];
  let lastT = 0;
  let wIdx = 1;
  (PLANOS || []).forEach((pl, idx) => {
    if (idx === 0) return;
    if (pl.t - lastT >= 2.8) {
      list.push([pl.t, WHOOSH[wIdx % WHOOSH.length], 0.28]);
      wIdx++;
      lastT = pl.t;
    } else if ("tipo" in pl && pl.tipo === "detalle") {
      list.push([pl.t, "pop", 0.26]);
    }
  });
  const fin = TT?.FIN ?? 35;
  if (fin > 5) list.push([Math.max(1, fin - 3.5), "logro", 0.32]);
  return list;
})();

export const Fregona: React.FC<{ limpio?: boolean; revisar?: boolean }> = ({ limpio = false, revisar = false }) => {
  const [handle] = React.useState(() => delayRender("fuentes VDLT + mundo stickman"));
  const [ok, setOk] = React.useState(false);
  React.useEffect(() => {
    loadVdltFonts()
      .then(() => document.fonts.ready)
      .then(() => setOk(true))
      .catch(() => setOk(true));
  }, []);
  React.useEffect(() => {
    if (ok) continueRender(handle);
  }, [ok, handle]);
  const f = useCurrentFrame();
  const t = f / FPS;
  const v = camara(t).pos.distanceTo(camara(Math.max(0, t - 1 / FPS)).pos) * FPS;
  const blur = v > 60 ? 0 : clamp((v - 9) * 0.22, 0, 7);
  return (
    <AbsoluteFill style={{ background: "#111" }}>
      <AbsoluteFill
        style={{
          filter: `contrast(1.06) saturate(1.1)${blur > 0.2 ? ` blur(${blur.toFixed(1)}px)` : ""}`,
        }}
      >
        <ThreeCanvas
          width={W}
          height={H}
          shadows
          gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
          camera={{ fov: 40, near: 0.25, far: 120, position: [0, 5, 10] }}
        >
          {ok ? <Escena t={t} revisar={revisar} subtitulos={!limpio} /> : null}
        </ThreeCanvas>
      </AbsoluteFill>
      <AbsoluteFill
        style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 55%, rgba(10,6,2,0.55) 100%)" }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: `url(${staticFile("grano.png")})`,
          backgroundSize: "256px 256px",
          backgroundPosition: `${Math.floor(hash(f) * 256)}px ${Math.floor(hash(f + 7) * 256)}px`,
          mixBlendMode: "soft-light",
          opacity: 0.07,
        }}
      />
      {limpio ? null : <Subtitulos t={t} />}
      <Audio src={staticFile("stickman/voz.wav")} />
      <Audio src={staticFile("stickman/sonidos/musica.wav")} volume={0.16} />
      {SONIDOS_PLANOS.map(([a, tipo, vol], i) => (
        <Sequence key={i} from={Math.max(0, Math.round(a * FPS))} durationInFrames={60} layout="none">
          <Audio src={staticFile(`stickman/sonidos/${tipo}.wav`)} volume={vol} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
