import { createClient } from "@supabase/supabase-js";
import { execSync } from "child_process";
import fs from "fs";

const { CODIGO, SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY);

async function main() {
  fs.mkdirSync("out", { recursive: true });
  const rawOut = `out/${CODIGO}_raw.mp4`;
  const finalOut = `out/${CODIGO}_editado.mp4`;

  console.log(`[${CODIGO}] Renderizando Stickman 3D con Remotion (--gl=angle)...`);
  execSync(`npx remotion render src/index.ts Fregona ${rawOut} --gl=angle --concurrency=2`, {
    stdio: "inherit",
  });

  console.log(`[${CODIGO}] Nivelando audio a -16 LUFS...`);
  execSync(`node tools/volumen.mjs ${rawOut} ${finalOut}`, { stdio: "inherit" });

  const finalFileName = "editado.mp4";
  const destPath = `${CODIGO}/${finalFileName}`;
  const fileBuffer = fs.readFileSync(finalOut);

  const { error: upErr } = await supabase.storage
    .from("videos-editados")
    .upload(destPath, fileBuffer, { contentType: "video/mp4", upsert: true });
  if (upErr) throw upErr;

  const { data: pub } = supabase.storage.from("videos-editados").getPublicUrl(destPath);

  await supabase
    .from("pedidos")
    .update({ estado: "completado", url_video_final: pub.publicUrl })
    .eq("codigo", CODIGO);

  // Limpiar temporales locales y en Supabase Storage
  try {
    if (fs.existsSync(rawOut)) fs.unlinkSync(rawOut);
    if (fs.existsSync(finalOut)) fs.unlinkSync(finalOut);
    const { data: editadosFiles } = await supabase.storage.from("videos-editados").list(CODIGO, { limit: 1000 });
    if (editadosFiles?.length) {
      const tempFiles = editadosFiles
        .filter((f) => f.name && !f.name.startsWith(".") && f.name !== finalFileName)
        .map((f) => `${CODIGO}/${f.name}`);
      if (tempFiles.length) await supabase.storage.from("videos-editados").remove(tempFiles);
    }
  } catch (_) {}

  console.log(`[${CODIGO}] ¡Stickman 3D completado!: ${pub.publicUrl}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
