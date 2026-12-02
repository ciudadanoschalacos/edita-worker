import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

const {
  CODIGO,
  PROPS_JSON,
  SUPABASE_URL,
  SUPABASE_SECRET_KEY,
} = process.env;

const supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY);
const inputProps = JSON.parse(PROPS_JSON);

async function main() {
  console.log(`[${CODIGO}] Empaquetando Remotion...`);
  const bundleLocation = await bundle({
    entryPoint: path.resolve('./src/index.ts'),
  });

  const compositionId =
    inputProps.modalidad === 'story_animated' || inputProps.modalidad === 'story_animated_pro'
      ? 'StoryVideo'
      : 'ProVideo';

  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: compositionId,
    inputProps,
  });

  const outFile = `/tmp/${CODIGO}_pro.mp4`;
  console.log(
    `[${CODIGO}] Renderizando [${compositionId}] (${composition.durationInFrames} frames)...`
  );

  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: 'h264',
    outputLocation: outFile,
    inputProps,
    concurrency: 2,
  });

  const finalFileName = 'editado.mp4';
  const destPath = `${CODIGO}/${finalFileName}`;
  const fileBuffer = fs.readFileSync(outFile);

  const { error: upErr } = await supabase.storage
    .from('videos-editados')
    .upload(destPath, fileBuffer, { contentType: 'video/mp4', upsert: true });

  if (upErr) throw upErr;

  const { data: pub } = supabase.storage
    .from('videos-editados')
    .getPublicUrl(destPath);

  await supabase
    .from('pedidos')
    .update({ estado: 'completado', url_video_final: pub.publicUrl })
    .eq('codigo', CODIGO);

  // 1. Limpiar archivo temporal local
  try {
    if (fs.existsSync(outFile)) fs.unlinkSync(outFile);
  } catch (_) {}

  // 2. Limpiar archivos temporales en videos-editados (deja solo editado.mp4)
  try {
    const { data: editadosFiles } = await supabase.storage
      .from('videos-editados')
      .list(CODIGO, { limit: 1000 });

    if (editadosFiles && editadosFiles.length > 0) {
      const tempFiles = editadosFiles
        .filter((f) => f.name && !f.name.startsWith('.') && f.name !== finalFileName)
        .map((f) => `${CODIGO}/${f.name}`);

      if (tempFiles.length > 0) {
        await supabase.storage.from('videos-editados').remove(tempFiles);
        console.log(`[${CODIGO}] Temporales eliminados en videos-editados: ${tempFiles.length} archivos.`);
      }
    }
  } catch (cleanupErr) {
    console.warn(`[${CODIGO}] Aviso limpiando videos-editados:`, cleanupErr.message);
  }

  // 3. Limpiar video original en videos-crudos (si existía)
  try {
    const { data: crudosFiles } = await supabase.storage
      .from('videos-crudos')
      .list(CODIGO, { limit: 1000 });

    if (crudosFiles && crudosFiles.length > 0) {
      const rawFiles = crudosFiles
        .filter((f) => f.name && !f.name.startsWith('.'))
        .map((f) => `${CODIGO}/${f.name}`);

      if (rawFiles.length > 0) {
        await supabase.storage.from('videos-crudos').remove(rawFiles);
        console.log(`[${CODIGO}] Video crudo eliminado: ${rawFiles.length} archivo(s).`);
      }
    }
  } catch (rawCleanupErr) {
    console.warn(`[${CODIGO}] Aviso limpiando videos-crudos:`, rawCleanupErr.message);
  }

  console.log(`[${CODIGO}] ¡Remotion completado!: ${pub.publicUrl}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
