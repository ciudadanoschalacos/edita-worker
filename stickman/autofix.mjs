import { execSync } from "child_process";
import fs from "fs";

const { GCP_PROJECT_ID, GCP_LOCATION = "us-central1" } = process.env;

function run(cmd) {
  try {
    return { ok: true, out: execSync(cmd, { encoding: "utf8", stdio: "pipe" }) };
  } catch (e) {
    return { ok: false, out: (e.stdout || "") + "\n" + (e.stderr || "") };
  }
}

async function getAccessToken() {
  const res = execSync("gcloud auth print-access-token", { encoding: "utf8" }).trim();
  return res;
}

async function callVertexGemini(prompt) {
  const token = await getAccessToken();
  const url = `https://${GCP_LOCATION}-aiplatform.googleapis.com/v1/projects/${GCP_PROJECT_ID}/locations/${GCP_LOCATION}/publishers/google/models/gemini-2.5-flash:generateContent`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 16384 },
    }),
  });
  if (!resp.ok) throw new Error(`Vertex AI HTTP ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return raw.replace(/^```(?:tsx|ts|typescript)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

async function main() {
  for (let intento = 1; intento <= 2; intento++) {
    console.log(`[AUTOFIX] Verificando TypeScript (intento ${intento})...`);
    const tsc = run("npx tsc --noEmit");
    if (!tsc.ok) {
      console.warn("[AUTOFIX] Errores TS detectados, reparando mundo.tsx con Vertex AI...");
      const mundo = fs.readFileSync("src/mundo.tsx", "utf8");
      const base = fs.readFileSync("src/base.ts", "utf8");
      const fixed = await callVertexGemini(
        `Corrige los errores de TypeScript en src/mundo.tsx. Devuelve SOLO el código TSX completo de src/mundo.tsx sin markdown.\n\nERRORES:\n${tsc.out}\n\nsrc/base.ts:\n${base}\n\nsrc/mundo.tsx:\n${mundo}`
      );
      if (fixed.includes("export const Mundo")) fs.writeFileSync("src/mundo.tsx", fixed, "utf8");
      continue;
    }

    console.log("[AUTOFIX] Ejecutando revisor 3D (tools/revisar.mjs)...");
    const rev = run("node tools/revisar.mjs revision 4");
    const informe = fs.existsSync("revision/informe.txt")
      ? fs.readFileSync("revision/informe.txt", "utf8")
      : rev.out;

    if (informe.includes("✅ Todo bien") || !informe.includes("❌")) {
      console.log("[AUTOFIX] ✅ Escena 3D validada sin errores.");
      return;
    }

    console.warn("[AUTOFIX] Avisos del revisor:\n", informe);
    const mundo = fs.readFileSync("src/mundo.tsx", "utf8");
    const skill = fs.readFileSync(".agents/skills/estudio-stickman/SKILL.md", "utf8");
    const fixed = await callVertexGemini(
      `Arregla los avisos del revisor 3D en src/mundo.tsx siguiendo las reglas de SKILL.md (separa personajes de muebles, brazos <= 0.68m, intensidad de luz <= 2, cambia angulo izq/dcha si algo tapa la cara o cámara). Devuelve SOLO el código completo de src/mundo.tsx.\n\nINFORME:\n${informe}\n\nREGLAS:\n${skill}\n\nsrc/mundo.tsx:\n${mundo}`
    );
    if (fixed.includes("export const Mundo")) fs.writeFileSync("src/mundo.tsx", fixed, "utf8");
  }
}

main().catch((err) => {
  console.warn("[AUTOFIX] Continuando tras aviso:", err.message);
});
