import React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { SALAS, Sala, V3, clamp, enSala, hash, lienzo, mix, pop, sale, suave, ROT_SALA } from "./base";
import { Pose, Stickman, cabezaDe, vivo } from "./personaje";
import { Cartel, Flexo, FrascoSangre, Lanceta, Libreta, Peana } from "./objetos";
import { InfoSujeto, PlanoCualquiera, Sujetos, camaraPorPlanos } from "./camara";

/**
 * SHORT DE DANIEL ALCIDES CARRIÓN · mundo, personajes y rodaje.
 * Cada sala en coordenadas locales (se abre hacia +z, el suelo en y = 0). Todo depende solo de `t`.
 */

/* ═════════════ texturas de suelo y pared ═════════════ */
let tex: ReturnType<typeof crearTex> | null = null;
const ruido = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, claro = false) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = claro ? `rgba(255,255,255,${a * hash(i * 1.7)})` : `rgba(0,0,0,${a * hash(i * 1.7)})`;
    c.fillRect(hash(i * 3.3) * w, hash(i * 5.1) * h, 1 + hash(i) * 3, 1 + hash(i * 9.2) * 3);
  }
};
const crearTex = () => ({
  tablas: lienzo(512, 512, (c) => {
    for (let i = 0; i < 8; i++) { const l = 0.75 + hash(i * 2.2) * 0.25; c.fillStyle = `rgb(${Math.round(120 * l)},${Math.round(84 * l)},${Math.round(52 * l)})`; c.fillRect(0, i * 64, 512, 64); }
    for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(40,25,10,${0.15 * hash(i)})`; c.beginPath(); const y = hash(i * 3) * 512; c.moveTo(0, y); c.bezierCurveTo(170, y + 4, 340, y - 4, 512, y + 2); c.stroke(); }
    c.fillStyle = "rgba(20,12,6,0.7)"; for (let i = 0; i <= 8; i++) c.fillRect(0, i * 64 - 1, 512, 2);
  }, [4, 4]),
  ladrillo: lienzo(512, 256, (c) => {
    c.fillStyle = "#4b3a33"; c.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 9; x++) {
      const l = 0.7 + hash(x * 13 + y * 7) * 0.35;
      c.fillStyle = `rgb(${Math.round(150 * l)},${Math.round(72 * l)},${Math.round(52 * l)})`;
      c.fillRect(x * 64 + (y % 2) * 32 + 3, y * 32 + 3, 58, 26);
    }
    ruido(c, 512, 256, 3000, 0.15);
  }, [3, 2]),
  baldosaHospital: lienzo(256, 256, (c) => {
    c.fillStyle = "#e4ebea"; c.fillRect(0, 0, 256, 256);
    ruido(c, 256, 256, 800, 0.04);
    c.strokeStyle = "#c9d3d2"; c.lineWidth = 3; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 256); c.moveTo(0, i * 64); c.lineTo(256, i * 64); c.stroke(); }
  }, [6, 5]),
});
const T = () => (tex ??= crearTex());

const Caja: React.FC<{ p: V3; s: V3; color: number | string; rough?: number; metal?: number; mat?: THREE.Material; rot?: number; nombre?: string; decor?: boolean }> = ({ p, s, color, rough = 0.7, metal = 0, mat, rot = 0, nombre = "mueble", decor = false }) => (
  <mesh position={p} rotation={[0, rot, 0]} castShadow receiveShadow material={mat} userData={decor ? undefined : { solido: nombre }}>
    <boxGeometry args={s} />
    {mat ? null : <meshStandardMaterial color={color} roughness={rough} metalness={metal} />}
  </mesh>
);
const Suelo: React.FC<{ ancho: number; fondo: number; z?: number; map: THREE.Texture; rough?: number; color?: number }> = ({ ancho, fondo, z = 0, map, rough = 0.8, color = 0xffffff }) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, z]} receiveShadow>
    <planeGeometry args={[ancho, fondo]} />
    <meshStandardMaterial map={map} roughness={rough} color={color} />
  </mesh>
);
const Pared: React.FC<{ ancho: number; alto: number; z: number; map?: THREE.Texture; color?: number }> = ({ ancho, alto, z, map, color = 0xffffff }) => (
  <mesh position={[0, alto / 2, z]} receiveShadow userData={{ pared: true }}>
    <planeGeometry args={[ancho, alto]} />
    <meshStandardMaterial map={map} color={color} roughness={0.9} />
  </mesh>
);
const Palo2: React.FC<{ a: V3; b: V3; r?: number }> = ({ a, b, r = 0.02 }) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A);
  return (
    <mesh position={A.clone().add(B).multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())} castShadow>
      <cylinderGeometry args={[r, r, d.length(), 8]} />
      <meshStandardMaterial color={0x2b2b2b} roughness={0.5} metalness={0.6} />
    </mesh>
  );
};
const Destellos: React.FC<{ c: V3; t: number; a: number; dur?: number; radio?: number }> = ({ c, t, a, dur = 1.4, radio = 0.7 }) => {
  const u = (t - a) / dur;
  if (u < 0 || u > 1) return null;
  return (
    <group position={c}>
      {Array.from({ length: 16 }, (_, i) => {
        const ang = i * 2.4 + u * 3;
        const r = radio * (0.4 + 0.8 * sale(u, 0, 0.5)) * (0.7 + 0.4 * hash(i));
        const y = (hash(i * 3) - 0.3) * 1.4 + u * 0.8;
        const s = 0.045 * Math.sin(Math.PI * u) * (0.6 + hash(i * 5));
        return (
          <mesh key={i} position={[Math.cos(ang) * r, y, Math.sin(ang) * r]} rotation={[u * 6 + i, u * 4, 0]} scale={s}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={new THREE.Color(i % 3 ? 0xc6f94d : 0xffffff).multiplyScalar(2.5)} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
};

/* ═════════════ tiempos (de palabras.ts) ═════════════ */
export const TT = {
  inocula: 1.2,
  brazo: 2.28,
  notas: 3.4,
  y1885: 4.84,
  hospital: 6.4,
  medicos: 7.9,
  misterio: 8.88,
  verruga: 10.32,
  fiebre: 11.38,
  carrion: 13.48,
  lanceta: 16.4,
  sangre: 17.42,
  paciente: 18.0,
  libreta: 19.0,
  brotes: 21.16,
  piel: 21.64,
  dia: 22.5,
  sintoma: 24.26,
  giro: 25.16,
  jamas: 27.16,
  golpea: 29.3,
  letal: 30.1,
  muere: 30.96,
  edad28: 31.56,
  dictando: 32.68,
  demostro: 34.74,
  enfermedad: 36.88,
  cuerpo: 38.9,
  respuesta: 40.6,
  FIN: 42.15,
};

/* ═════════════ 1. HOSPITAL DOS DE MAYO (inicio, inoculación y bucle) ═════════════ */
const CARRION_H: V3 = [0.0, 0, 0.55];
const PACIENTE_H: V3 = [-2.1, 0, -1.3];
const MESA_H: V3 = [0.0, 0, -0.75];
const FRASCO_H: V3 = [-0.45, 0.85, -0.65];
const LANCETA_H: V3 = [0.05, 0.87, -0.65];
const LIBRETA_H: V3 = [0.45, 0.87, -0.75];

export const estadoHospital = (t: number) => {
  const enNotas = t < 4.1 || t > 40.8;
  const tomaLanceta = suave(t, TT.lanceta - 0.2, TT.lanceta + 0.5) * (1 - suave(t, TT.libreta, TT.libreta + 0.5));
  const carrion: Pose = {
    pos: CARRION_H,
    giro: mix(0.3, -0.35, tomaLanceta),
    inclina: enNotas ? 0.14 : 0.1,
    cabeza: { giro: enNotas ? -0.15 : 0.1, cabeceo: 0.12 },
    brazoI: { a: 0.85, r: 0.2, c: 0.85 },
    brazoD: enNotas
      ? { a: 0.95 + 0.08 * Math.sin(t * 7), r: 0.15, c: 0.95 }
      : { a: 0.65 + 0.35 * tomaLanceta, r: 0.22, c: 0.65 },
    cara: enNotas ? "concentrado" : t > TT.carrion && t < TT.lanceta ? "normal" : "concentrado",
  };
  const paciente: Pose = {
    pos: PACIENTE_H,
    giro: 0.75,
    inclina: 0.08,
    brazoI: { a: 0.15, r: 0.1, c: 0.2 },
    brazoD: { a: 0.55, r: 0.15, c: 0.5 },
    cara: "normal",
  };
  return { carrion: vivo(carrion, t, 1), paciente: vivo(paciente, t, 2) };
};

const Hospital: React.FC<{ t: number }> = ({ t }) => {
  const tx = T();
  const { carrion, paciente } = estadoHospital(t);
  const brilloLanceta = clamp(Math.sin(Math.PI * clamp((t - TT.lanceta) / 1.0)), 0, 1);
  return (
    <group>
      <Suelo ancho={16} fondo={12} z={-1} map={tx.baldosaHospital} rough={0.25} />
      <Pared ancho={16} alto={5} z={-4.2} color={0xdfe9e8} />
      <Caja p={[0, 0.55, -4.18]} s={[16, 1.1, 0.04]} color={0x8fd0c8} rough={0.4} decor />
      <Cartel pos={[0.8, 3.3, -4.14]} ancho={4.6} alto={1.05} lineas={["HOSPITAL DOS DE MAYO", "LIMA · 1885"]} color="#186a5e" fondo="#ffffff" tam={120} />
      {/* cama de hospital al fondo izquierdo */}
      <group position={[-3.7, 0, -2.3]}>
        <Caja p={[0, 0.55, 0]} s={[2.1, 0.22, 1.0]} color={0xffffff} rough={0.6} nombre="cama" />
        <Caja p={[0.75, 0.72, 0]} s={[0.45, 0.14, 0.8]} color={0xeef3f6} rough={0.7} nombre="cama" />
        {[[-1, -0.45], [-1, 0.45], [1, -0.45], [1, 0.45]].map(([x, z], i) => (
          <Palo2 key={i} a={[x, 0, z]} b={[x, 0.85, z]} r={0.03} />
        ))}
      </group>
      {/* mesa médica */}
      <group position={MESA_H}>
        <Caja p={[0, 0.82, 0]} s={[1.8, 0.06, 0.9]} color={0x8a5d3b} rough={0.55} nombre="mesa" />
        {[[-0.82, -0.38], [0.82, -0.38], [-0.82, 0.38], [0.82, 0.38]].map(([x, z], i) => (
          <Palo2 key={i} a={[x, 0, z]} b={[x, 0.8, z]} r={0.03} />
        ))}
      </group>
      <FrascoSangre pos={FRASCO_H} />
      <Lanceta pos={LANCETA_H} rot={[Math.PI / 2, 0, 0.35]} brillo={brilloLanceta} />
      <Libreta pos={LIBRETA_H} rot={[0, -0.2, 0]} />
      <Stickman id="carrion" tipo="carrion" pose={carrion} />
      <Stickman id="paciente" tipo="paciente" pose={paciente} />
    </group>
  );
};

/* ═════════════ 2. AULA / DEBATE MÉDICO ═════════════ */
const MED1_POS: V3 = [-1.25, 0, 0.1];
const MED2_POS: V3 = [1.25, 0, 0.1];
export const estadoAula = (t: number) => {
  const g1 = 0.65 + 0.35 * Math.sin(t * 5.2);
  const g2 = 0.65 + 0.35 * Math.cos(t * 4.8);
  const med1: Pose = {
    pos: MED1_POS, giro: 1.15, inclina: 0.06,
    brazoD: { a: g1, r: 0.25, c: 0.6 }, brazoI: { a: 0.3, r: 0.15, c: 0.4 },
    cara: "concentrado",
  };
  const med2: Pose = {
    pos: MED2_POS, giro: -1.15, inclina: 0.06,
    brazoI: { a: g2, r: 0.25, c: 0.6 }, brazoD: { a: 0.25, r: 0.15, c: 0.4 },
    cara: "sorpresa",
  };
  return { med1: vivo(med1, t, 3), med2: vivo(med2, t, 4) };
};
const Aula: React.FC<{ t: number }> = ({ t }) => {
  const tx = T();
  const { med1, med2 } = estadoAula(t);
  return (
    <group>
      <Suelo ancho={14} fondo={10} z={-0.5} map={tx.tablas} rough={0.55} />
      <Pared ancho={14} alto={5} z={-3.5} color={0x3e2d24} />
      <Cartel pos={[0, 2.75, -3.45]} ancho={4.8} alto={1.45} lineas={["¿VERRUGA PERUANA", "= FIEBRE DE LA OROYA?"]} color="#f7f2e4" fondo="#1e352b" tam={115} />
      {/* atril al fondo */}
      <Caja p={[0, 0.55, -1.8]} s={[0.9, 1.1, 0.55]} color={0x5c3c24} rough={0.65} nombre="atril" />
      <Libreta pos={[0, 1.13, -1.8]} />
      <Stickman id="medico1" tipo="medico" pose={med1} />
      <Stickman id="medico2" tipo="medico" pose={med2} />
    </group>
  );
};

/* ═════════════ 3. ESTUDIO DE CARRIÓN (anota día tras día) ═════════════ */
const CARRION_E: V3 = [-0.55, 0, 0.15];
const MESA_E: V3 = [0.45, 0, 0.25];
const LIBRETA_E: V3 = [0.35, 0.84, 0.25];
export const estadoEstudio = (t: number) => {
  const escribe = Math.sin(t * 9) * 0.04;
  const carrion: Pose = {
    pos: CARRION_E,
    giro: 0.85,
    inclina: 0.22,
    cabeza: { cabeceo: 0.16, giro: 0.08 },
    manoD: [0.32 + escribe, 0.88, 0.28],
    brazoI: { a: 0.55, r: 0.15, c: 0.65 },
    cara: "concentrado",
  };
  return { carrion: vivo(carrion, t, 5) };
};
const Estudio: React.FC<{ t: number }> = ({ t }) => {
  const tx = T();
  const { carrion } = estadoEstudio(t);
  return (
    <group>
      <Suelo ancho={12} fondo={10} z={-0.5} map={tx.tablas} rough={0.5} />
      <Pared ancho={12} alto={5} z={-3.2} map={tx.ladrillo} />
      <Cartel pos={[1.6, 2.55, -3.15]} ancho={2.1} alto={1.2} lineas={["AGOSTO 1885", "DÍA A DÍA"]} color="#2b2b2b" fondo="#f7f2e4" tam={120} />
      <group position={MESA_E}>
        <Caja p={[0, 0.8, 0]} s={[1.1, 0.06, 0.8]} color={0x6e4a2c} rough={0.6} nombre="escritorio" />
        {[[-0.48, -0.34], [0.48, -0.34], [-0.48, 0.34], [0.48, 0.34]].map(([x, z], i) => (
          <Palo2 key={i} a={[x, 0, z]} b={[x, 0.78, z]} r={0.025} />
        ))}
      </group>
      <Libreta pos={LIBRETA_E} rot={[0, 0.4, 0]} lineas={5} />
      <Flexo pos={[0.75, 0.83, -0.05]} encendido={0.08} />
      <Stickman id="carrion" tipo="carrion" pose={carrion} />
    </group>
  );
};

/* ═════════════ 4. CLÍNICA / EL GIRO ═════════════ */
const CARRION_C: V3 = [-0.9, 0, 0.45];
const PEANA_C: V3 = [1.0, 0, 0.7];
const PLACA_C: V3 = [1.0, 2.6, -3.95];
export const estadoClinica = (t: number) => {
  const fiebre = suave(t, TT.golpea - 0.2, TT.muere);
  const legado = suave(t, TT.demostro - 0.2, TT.demostro + 0.5);
  const carrion: Pose = {
    pos: CARRION_C,
    giro: mix(0.45, 0.35, legado),
    inclina: mix(0.08, 0.38, fiebre * (1 - legado)),
    cabeza: { cabeceo: mix(0.05, 0.2, fiebre * (1 - legado)), giro: 0.05 },
    brazoI: { a: mix(0.6, 0.15, fiebre), r: 0.15, c: 0.6 },
    brazoD: legado > 0.5 ? { a: 0.9, r: 0.35, c: 0.5 } : { a: 0.2, r: 0.12, c: 0.3 },
    cara: legado > 0.5 ? "feliz" : fiebre > 0.3 ? "parpadeo" : "sorpresa",
  };
  return { carrion: vivo(carrion, t, 6), legado };
};
const Clinica: React.FC<{ t: number }> = ({ t }) => {
  const tx = T();
  const { carrion } = estadoClinica(t);
  const sube = pop(t, TT.demostro - 0.1, 0.5);
  const placaPop = pop(t, TT.enfermedad - 0.2, 0.45);
  return (
    <group>
      <Suelo ancho={16} fondo={12} z={-1} map={tx.baldosaHospital} rough={0.3} />
      <Pared ancho={16} alto={5} z={-4.0} color={0x28363a} />
      {placaPop > 0.01 ? (
        <Cartel pos={PLACA_C} ancho={4.4} alto={1.2} lineas={["ENFERMEDAD DE CARRIÓN", "28 AÑOS"]} color="#181818" fondo="#f7f2e4" tam={115} />
      ) : (
        <Cartel pos={PLACA_C} ancho={4.4} alto={1.2} lineas={["FIEBRE DE LA OROYA", "FASE AGUDA"]} color="#f7f2e4" fondo="#7a1e1e" tam={115} />
      )}
      <Peana pos={PEANA_C} sube={Math.max(0.02, sube)} />
      {sube > 0.2 ? (
        <Libreta pos={[PEANA_C[0], 0.98 * sube + 0.06 * Math.sin(t * 2), PEANA_C[2]]} rot={[0.2, t * 0.6, 0]} escala={sube} />
      ) : null}
      <Destellos c={[PEANA_C[0], 1.35, PEANA_C[2]]} t={t} a={TT.demostro} dur={1.8} radio={0.8} />
      <Stickman id="carrion" tipo="carrion" pose={carrion} />
    </group>
  );
};

/* ═════════════ A QUIÉN MIRA LA CÁMARA ═════════════ */
const actor = (pose: Pose): InfoSujeto => ({ p: cabezaDe(pose), mira: pose.giro + (pose.cabeza?.giro ?? 0) * 0.6, actor: true });
const cosa = (p: V3, tam: number, mira = 0): InfoSujeto => ({ p, tam, mira });

export const sujetos: Sujetos = (sala, id, t) => {
  if (sala === "hospital") {
    const e = estadoHospital(t);
    if (id === "carrion") return actor(e.carrion);
    if (id === "paciente") return actor(e.paciente);
    if (id === "lanceta") return cosa(LANCETA_H, 0.42, 0.2);
    if (id === "sangre") return cosa([FRASCO_H[0], FRASCO_H[1] + 0.12, FRASCO_H[2]], 0.65, 0.2);
    if (id === "libreta") return cosa(LIBRETA_H, 0.55, -0.2);
    if (id === "cartel") return cosa([0.8, 3.3, -4.14], 4.6, 0);
    if (id === "hospital") return cosa([-0.5, 1.5, -1.0], 4.6, 0.1);
  }
  if (sala === "aula") {
    const e = estadoAula(t);
    if (id === "medico1") return actor(e.med1);
    if (id === "medico2") return actor(e.med2);
    if (id === "pizarra") return cosa([0, 2.75, -3.45], 4.8, 0);
    if (id === "aula") return cosa([0, 1.5, -0.6], 3.4, 0);
  }
  if (sala === "estudio") {
    const e = estadoEstudio(t);
    if (id === "carrion") return actor(e.carrion);
    if (id === "libreta") return cosa(LIBRETA_E, 0.52, 0.4);
    if (id === "calendario") return cosa([1.6, 2.55, -3.15], 1.8, 0);
  }
  if (sala === "clinica") {
    const e = estadoClinica(t);
    if (id === "carrion") return actor(e.carrion);
    if (id === "peana") return cosa([PEANA_C[0], 1.05, PEANA_C[2]], 1.05, 0);
    if (id === "placa") return cosa(PLACA_C, 4.5, 0);
    if (id === "clinica") return cosa([0.1, 1.5, -0.8], 4.6, 0.1);
  }
  throw new Error(`No conozco el sujeto «${id}» en la sala «${sala}»`);
};

/* ═════════════ PLANOS (uno por frase o sustantivo) ═════════════ */
export const PLANOS: PlanoCualquiera[] = [
  // «Un estudiante limeño inocula su propio brazo y empieza a tomar notas.»
  { t: 0.0, sala: "hospital", sujeto: "carrion", tipo: "entero", angulo: "izq", mov: "acercar" },
  { t: 2.2, sala: "hospital", sujeto: "carrion", tipo: "primer", angulo: "dcha", mov: "acercar" },
  // «Corre el año 1885 en el Hospital Dos de Mayo.»
  { t: 4.1, sala: "hospital", sujeto: "cartel", tipo: "detalle", mov: "alejar", llegada: 0.6 },
  { t: 6.2, sala: "hospital", sujeto: "hospital", tipo: "general", mov: "rodearDcha", llegada: 0.6 },
  // «Los médicos debaten un misterio mortal.»
  { t: 7.7, sala: "aula", sujeto: "aula", tipo: "general", mov: "acercar", llegada: 0.6 },
  // «¿La verruga peruana y la fiebre de La Oroya son distintas?»
  { t: 10.1, sala: "aula", sujeto: "pizarra", tipo: "detalle", mov: "acercar" },
  { t: 11.4, sala: "aula", sujeto: "medico1", tipo: "primer", angulo: "dcha", mov: "rodearIzq" },
  // «Daniel Alcides Carrión decide comprobarlo.»
  { t: 13.4, sala: "hospital", sujeto: "carrion", tipo: "medio", angulo: "izq", mov: "acercar", llegada: 0.6 },
  // «Usa una lanceta, introduce sangre de un paciente y abre su libreta.»
  { t: 16.05, sala: "hospital", sujeto: "lanceta", tipo: "detalle", altura: "alto", mov: "acercar" },
  { t: 17.2, sala: "hospital", sujeto: "sangre", tipo: "detalle", angulo: "dcha", mov: "rodearIzq" },
  { t: 17.65, sala: "hospital", sujeto: "paciente", tipo: "medio", angulo: "dcha", mov: "acercar", llegada: 0.35 },
  { t: 18.55, sala: "hospital", sujeto: "libreta", tipo: "detalle", altura: "alto", mov: "acercar", llegada: 0.35 },
  // «Espera describir los primeros brotes en su piel.»
  { t: 19.8, sala: "estudio", sujeto: "carrion", tipo: "medio", angulo: "izq", mov: "acercar", llegada: 0.5 },
  // «Día tras día, anota cada síntoma.»
  { t: 22.15, sala: "estudio", sujeto: "calendario", tipo: "detalle", mov: "alejar", llegada: 0.35 },
  { t: 23.4, sala: "estudio", sujeto: "libreta", tipo: "detalle", altura: "alto", mov: "rodearDcha" },
  // «Pero llega el giro. Las verrugas jamás aparecen.»
  { t: 24.85, sala: "clinica", sujeto: "carrion", tipo: "primer", angulo: "dcha", mov: "acercar", llegada: 0.3 },
  { t: 26.5, sala: "clinica", sujeto: "carrion", tipo: "medio", angulo: "izq", mov: "rodearDcha" },
  // «En su lugar, lo golpea una fiebre letal.»
  { t: 28.5, sala: "clinica", sujeto: "placa", tipo: "detalle", mov: "acercar" },
  // «Muere a los 28 años, dictando notas hasta el final.»
  { t: 30.9, sala: "clinica", sujeto: "carrion", tipo: "primer", angulo: "izq", mov: "alejar" },
  // «Así demostró que ambas eran fases de una misma enfermedad.»
  { t: 34.4, sala: "clinica", sujeto: "peana", tipo: "detalle", altura: "alto", mov: "acercar" },
  { t: 36.1, sala: "clinica", sujeto: "placa", tipo: "detalle", mov: "alejar", llegada: 0.35 },
  // «Carrión convirtió su cuerpo en prueba y su muerte en la respuesta.»
  { t: 37.9, sala: "clinica", sujeto: "clinica", tipo: "general", mov: "alejar", llegada: 0.6 },
  // bucle al inicio
  { t: 40.95, sala: "hospital", sujeto: "carrion", tipo: "entero", angulo: "izq", mov: "quieto", llegada: 0.4 },
];

export const camara = (t: number) => camaraPorPlanos(PLANOS, t, sujetos);

/* ═════════════ luz y entorno ═════════════ */
type Ambiente = { fondo: number; sol: number; solColor: number; hemi: number; niebla: [number, number] };
const AMB: Record<Sala, Ambiente> = {
  hospital: { fondo: 0x8ea3a6, sol: 1.9, solColor: 0xf6fbff, hemi: 0.55, niebla: [20, 50] },
  aula: { fondo: 0x261d17, sol: 2.1, solColor: 0xffe4c4, hemi: 0.45, niebla: [18, 45] },
  estudio: { fondo: 0x1b1512, sol: 1.5, solColor: 0xffd9b0, hemi: 0.4, niebla: [16, 40] },
  clinica: { fondo: 0x101c20, sol: 1.3, solColor: 0xcce3e8, hemi: 0.35, niebla: [18, 45] },
};
const ambiente = (z: number, alto: boolean) => {
  const orden = Object.keys(SALAS) as Sala[];
  let i = 0;
  while (i < orden.length - 1 && z < SALAS[orden[i + 1]]) i++;
  const a = orden[i], b = orden[Math.min(orden.length - 1, i + 1)];
  const k = a === b ? 0 : clamp((SALAS[a] - z) / (SALAS[a] - SALAS[b]));
  const kk = clamp((k - 0.3) / 0.4);
  const A = AMB[a], B = AMB[b];
  const col = (x: number, y: number) => new THREE.Color(x).lerp(new THREE.Color(y), kk);
  const r = { fondo: col(A.fondo, B.fondo), sol: mix(A.sol, B.sol, kk), solColor: col(A.solColor, B.solColor), hemi: mix(A.hemi, B.hemi, kk), niebla: [mix(A.niebla[0], B.niebla[0], kk), mix(A.niebla[1], B.niebla[1], kk)] as [number, number] };
  if (alto) { r.fondo = new THREE.Color(0x15120f); r.sol = 2.2; r.solColor = new THREE.Color(0xfff0dc); r.hemi = 0.6; r.niebla = [400, 900]; }
  return r;
};

export const Entorno: React.FC = () => {
  const { gl, scene } = useThree();
  React.useMemo(() => {
    const estudio = new THREE.Scene();
    estudio.add(new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), new THREE.MeshBasicMaterial({ color: 0x4a4540, side: THREE.BackSide })));
    const ventana = (w: number, h: number, p: [number, number, number], f: number, color: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(f), side: THREE.DoubleSide }));
      m.position.set(...p); m.lookAt(0, 0, 0); estudio.add(m);
    };
    ventana(9, 6, [-11, 3, 6], 6, 0xfff1dc);
    ventana(14, 3, [0, 6.8, 0], 1.6, 0xf4f8ff);
    ventana(6, 2, [0, -6.5, 8], 0.5, 0xd9b48a);
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(estudio, 0.02).texture;
    scene.environmentIntensity = 0.5;
    scene.fog = new THREE.Fog(0x000000, 20, 50);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.toneMapping = THREE.AgXToneMapping;
    gl.toneMappingExposure = 1.2;
  }, [gl, scene]);
  return null;
};

const Luces: React.FC<{ look: THREE.Vector3; amb: ReturnType<typeof ambiente>; alto: boolean }> = ({ look, amb, alto }) => {
  const { scene } = useThree();
  const sol = React.useMemo(() => {
    const l = new THREE.DirectionalLight(0xffffff, 2);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 4;
    return l;
  }, []);
  const hemi = React.useMemo(() => new THREE.HemisphereLight(0xfff1dc, 0x3a2c22, 0.5), []);
  const c = sol.shadow.camera as THREE.OrthographicCamera;
  const ext = alto ? 95 : 9;
  if (c.right !== ext) { c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.near = 0.5; c.far = alto ? 400 : 45; c.updateProjectionMatrix(); }
  sol.position.set(look.x + (alto ? 60 : 7), look.y + (alto ? 120 : 10), look.z + (alto ? 40 : 4));
  sol.target.position.copy(look);
  sol.target.updateMatrixWorld();
  sol.intensity = amb.sol;
  sol.color.copy(amb.solColor);
  hemi.intensity = amb.hemi;
  scene.background = amb.fondo;
  if (scene.fog instanceof THREE.Fog) { scene.fog.color.copy(amb.fondo); scene.fog.near = amb.niebla[0]; scene.fog.far = amb.niebla[1]; }
  return (
    <>
      <primitive object={sol} />
      <primitive object={sol.target} />
      <primitive object={hemi} />
    </>
  );
};

const Foco: React.FC<{ sala: Sala; p: V3; on: number; color?: number }> = ({ sala, p, on, color = 0xfff4e0 }) => {
  const f = React.useMemo(() => new THREE.SpotLight(color, 0, 9, 0.38, 0.6, 1.2), [color]);
  f.position.copy(enSala(sala, [p[0] + 0.4, 4.6, p[2] + 0.8]));
  f.target.position.copy(enSala(sala, [p[0], 1, p[2]]));
  f.target.updateMatrixWorld();
  f.intensity = 40 * on;
  return (
    <>
      <primitive object={f} />
      <primitive object={f.target} />
    </>
  );
};

/* ═════════════ escena completa ═════════════ */
export const Mundo: React.FC<{ t: number; pos: THREE.Vector3; look: THREE.Vector3 }> = ({ t, pos, look }) => {
  const alto = pos.y > 25;
  const amb = ambiente(look.z, alto);
  const cerca = (s: Sala) => alto || Math.abs(SALAS[s] - look.z) < 24 || Math.abs(SALAS[s] - pos.z) < 18;
  const sala = (s: Sala, el: React.ReactNode) => (
    <group key={s} position={[0, 0, SALAS[s]]} rotation={[0, ROT_SALA, 0]} visible={cerca(s)}>
      {el}
    </group>
  );
  return (
    <>
      <Luces look={look} amb={amb} alto={alto} />
      <Foco sala="clinica" p={PEANA_C} on={0.5 * suave(t, TT.demostro - 0.1, TT.demostro + 0.4)} color={0xf2fbff} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, -45]} receiveShadow>
        <planeGeometry args={[700, 700]} />
        <meshStandardMaterial color={0x221d19} roughness={0.92} />
      </mesh>
      {sala("hospital", <Hospital t={t} />)}
      {sala("aula", <Aula t={t} />)}
      {sala("estudio", <Estudio t={t} />)}
      {sala("clinica", <Clinica t={t} />)}
    </>
  );
};
