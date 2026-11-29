import os
import json
import asyncio
import subprocess
import tempfile
import traceback
import requests
import edge_tts
from fastapi import FastAPI, BackgroundTasks, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client, Client
from groq import Groq
from openai import OpenAI

app = FastAPI(title="edita.red AI Video Worker")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SECRET_KEY = os.environ["SUPABASE_SECRET_KEY"]
GROQ_API_KEY = os.environ["GROQ_API_KEY"]
OPENAI_API_KEY = os.environ["OPENAI_API_KEY"]
PIXABAY_API_KEY = os.environ["PIXABAY_API_KEY"]

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY)
groq_client = Groq(api_key=GROQ_API_KEY)
openai_client = OpenAI(api_key=OPENAI_API_KEY)


class ProcessRequest(BaseModel):
    codigo: str


def run_cmd(cmd: list[str]):
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        print(f"FFMPEG FAILED (code {res.returncode}):\n", res.stderr[-1500:], flush=True)
        raise RuntimeError(f"FFmpeg error (code {res.returncode})")
    return res


async def synthesize_tts_with_words(text: str, voice_name: str, audio_out: str) -> list[dict]:
    """Genera audio MP3 con Edge-TTS y devuelve los timestamps exactos palabra por palabra."""
    communicate = edge_tts.Communicate(text, voice_name, rate="+6%")
    words_timing = []
    with open(audio_out, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start_sec = chunk["offset"] / 10_000_000.0
                dur_sec = chunk["duration"] / 10_000_000.0
                words_timing.append({
                    "word": chunk["text"],
                    "start": round(start_sec, 3),
                    "end": round(start_sec + max(dur_sec, 0.12), 3),
                })
    return words_timing


def fetch_pixabay_urls(broll_plan: list[dict], formato: str, limit: int = 4) -> list[dict]:
    brolls_out = []
    for item in broll_plan[:limit]:
        query = item.get("query", "technology workspace")
        r_pix = requests.get(
            "https://pixabay.com/api/videos/",
            params={
                "key": PIXABAY_API_KEY,
                "q": query,
                "video_type": "film",
                "per_page": 5,
                "safesearch": "true",
            },
            timeout=15,
        )
        if r_pix.status_code != 200:
            continue
        hits = r_pix.json().get("hits", [])
        if not hits:
            continue

        chosen = hits[0]
        for h in hits:
            v_med = h.get("videos", {}).get("medium", {})
            w, height = v_med.get("width", 0), v_med.get("height", 0)
            if formato == "9:16" and height > w:
                chosen = h
                break
            if formato == "16:9" and w >= height:
                chosen = h
                break

        videos = chosen.get("videos", {})
        v_url = (videos.get("medium") or videos.get("small") or {}).get("url")
        if v_url:
            brolls_out.append({
                "start": float(item.get("start", 0)),
                "duration": float(item.get("duration", 3.2)),
                "url": v_url,
            })
    return brolls_out


def plan_editorial_scenes(full_text: str, words: list[dict], modalidad: str) -> tuple[list[dict], list[dict]]:
    """Usa GPT-4o-mini para diseñar escenas editoriales estilo agencia (Checklists, Píldoras, Stats, Títulos)."""
    if len(full_text.strip()) < 10:
        return [], []

    timed_lines = []
    for i in range(0, len(words), 6):
        grp = words[i : i + 6]
        t0 = grp[0]["start"]
        txt = " ".join(w["word"].strip() for w in grp)
        timed_lines.append(f"[{t0:.1f}s] {txt}")
    timed_transcript = "\n".join(timed_lines)

    max_cards = 6 if modalidad == "faceless" else 4
    max_brolls = 4 if modalidad == "faceless" else 2

    prompt_llm = (
        f"Eres un director de arte de video y motion graphics en Remotion (modalidad: '{modalidad}'). "
        f"Analiza esta transcripción con marcas de tiempo en segundos y devuelve un JSON estricto con dos listas:\n\n"
        f"1. 'cards': máximo {max_cards} escenas gráficas editoriales sincronizadas con lo que se dice en ese segundo exacto. "
        f"Cada objeto debe tener:\n"
        f"   - 'start': float (segundo exacto en que empieza la idea)\n"
        f"   - 'duration': float (entre 2.8 y 3.8 segundos, sin superponerse con la siguiente)\n"
        f"   - 'type': elige el más adecuado entre:\n"
        f"       * 'checklist': cuando enumera pasos, requisitos o puntos clave (ej: 'EN 4 PASOS'). Requiere 'items': lista de 3 a 4 textos cortos.\n"
        f"       * 'pills': cuando menciona 3 categorías, herramientas o conceptos en serie. Requiere 'title' (1-2 palabras en mayúsculas) e 'items': lista de exactamente 3 palabras/frases cortas.\n"
        f"       * 'stat': cuando dice una cifra, porcentaje, precio o dato numérico real mencionado en el audio. Requiere 'statValue' (ej: '10X', '95%', 'S/ 19') y 'title' (máx 4 palabras).\n"
        f"       * 'hero_title': para un concepto central potente o gancho. Requiere 'title' (máx 4 palabras en mayúsculas) y 'subtitle' (frase corta cursiva de máx 5 palabras).\n"
        f"   - 'layout': {'\"fullscreen\"' if modalidad == 'faceless' else '\"split\" o \"fullscreen\" (usa \"split\" para mostrar la escena arriba y la persona abajo, o \"fullscreen\" para impacto total)'}\n\n"
        f"2. 'clips': máximo {max_brolls} momentos para insertar video de apoyo (B-roll) donde NO haya una tarjeta activa. "
        f"Cada objeto: {{'start': float, 'duration': 3.0, 'query': '2 palabras en inglés para Pixabay'}}.\n\n"
        f"Regla estricta: NO inventes números ni datos que no estén en el texto.\n"
        f"Transcripción con tiempos:\n{timed_transcript}"
    )

    chat = openai_client.chat.completions.create(
        model="gpt-4o-mini",
        response_format={"type": "json_object"},
        messages=[{"role": "user", "content": prompt_llm}],
    )
    parsed = json.loads(chat.choices[0].message.content)
    return parsed.get("cards", [])[:max_cards], parsed.get("clips", [])[:max_brolls]


def process_video_job(codigo: str):
    print(f"[{codigo}] 1. Iniciando job en Cloud Run...", flush=True)
    try:
        res = supabase.table("pedidos").select("*").eq("codigo", codigo).single().execute()
        pedido = res.data
        if not pedido:
            print(f"[{codigo}] Pedido no encontrado en Supabase", flush=True)
            return

        modalidad = (pedido.get("modalidad") or "talking_head").lower()
        formato = pedido.get("formato") or "9:16"
        ruta_orig = pedido.get("ruta_video_original")
        guion_texto = (pedido.get("guion_texto") or "").strip()
        voz_ia = (pedido.get("voz_ia") or "femenina").lower()
        target_w, target_h = (1080, 1920) if formato == "9:16" else (1920, 1080)

        print(f"[{codigo}] 2. Pedido: modalidad={modalidad}, formato={formato}", flush=True)

        with tempfile.TemporaryDirectory() as tmp:
            words = []
            full_text = ""
            media_public_url = ""

            # =====================================================================
            # FLUJO A: TALKING HEAD (Persona hablando a cámara)
            # =====================================================================
            if modalidad == "talking_head":
                raw_path = os.path.join(tmp, "raw.mp4")
                cut_path = os.path.join(tmp, "cut.mp4")
                audio_path = os.path.join(tmp, "audio.mp3")

                actual_path = ruta_orig
                if not actual_path or actual_path == "pendiente":
                    files_in_folder = supabase.storage.from_("videos-crudos").list(codigo)
                    if files_in_folder:
                        actual_path = f"{codigo}/{files_in_folder[0]['name']}"

                file_bytes = supabase.storage.from_("videos-crudos").download(actual_path)
                with open(raw_path, "wb") as f:
                    f.write(file_bytes)
                print(f"[{codigo}] 3. Video crudo descargado ({len(file_bytes)} bytes)", flush=True)

                # Reencuadre CFR 30fps + audio limpio de estudio
                vf_main = f"scale={target_w}:{target_h}:force_original_aspect_ratio=increase,crop={target_w}:{target_h},fps=30,format=yuv420p"
                af_studio = "aresample=async=1:first_pts=0,highpass=f=80,lowpass=f=13000,loudnorm=I=-16:TP=-1.5:LRA=11"
                run_cmd([
                    "ffmpeg", "-y", "-threads", "2", "-i", raw_path,
                    "-vf", vf_main,
                    "-af", af_studio,
                    "-vsync", "cfr", "-r", "30",
                    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22", "-threads", "2",
                    "-c:a", "aac", "-b:a", "128k",
                    cut_path
                ])

                # Transcribir con Groq Whisper
                run_cmd(["ffmpeg", "-y", "-threads", "2", "-i", cut_path, "-vn", "-acodec", "libmp3lame", "-q:a", "4", audio_path])
                with open(audio_path, "rb") as af:
                    transcription = groq_client.audio.transcriptions.create(
                        file=("audio.mp3", af.read()),
                        model="whisper-large-v3-turbo",
                        language="es",
                        response_format="verbose_json",
                        timestamp_granularities=["word"],
                    )

                words = getattr(transcription, "words", []) or []
                full_text = getattr(transcription, "text", "")
                print(f"[{codigo}] 4. Transcripción lista ({len(words)} palabras)", flush=True)

                # Cortar silencios > 0.65s manteniendo sincronización A/V
                if len(words) > 2:
                    speech_segments = []
                    seg_start = max(0.0, float(words[0]["start"]) - 0.15)
                    seg_end = float(words[0]["end"]) + 0.15

                    for w in words[1:]:
                        w_s = float(w["start"])
                        w_e = float(w["end"])
                        if w_s - seg_end > 0.65:
                            speech_segments.append((seg_start, seg_end + 0.1))
                            seg_start = max(0.0, w_s - 0.12)
                        seg_end = w_e + 0.15
                    speech_segments.append((seg_start, seg_end + 0.15))

                    if len(speech_segments) > 1 or speech_segments[0][0] > 0.4:
                        trimmed_cut = os.path.join(tmp, "cut_nosilence.mp4")
                        filter_parts = []
                        concat_inputs = []
                        for idx_s, (s_t, e_t) in enumerate(speech_segments):
                            filter_parts.append(
                                f"[0:v]trim=start={s_t:.3f}:end={e_t:.3f},setpts=PTS-STARTPTS[v{idx_s}];"
                                f"[0:a]atrim=start={s_t:.3f}:end={e_t:.3f},asetpts=PTS-STARTPTS[a{idx_s}];"
                            )
                            concat_inputs.append(f"[v{idx_s}][a{idx_s}]")

                        filter_complex = "".join(filter_parts) + "".join(concat_inputs) + f"concat=n={len(speech_segments)}:v=1:a=1[outv][outa]"
                        run_cmd([
                            "ffmpeg", "-y", "-threads", "2", "-i", cut_path,
                            "-filter_complex", filter_complex,
                            "-map", "[outv]", "-map", "[outa]",
                            "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22", "-threads", "2",
                            "-c:a", "aac", "-b:a", "128k",
                            trimmed_cut
                        ])
                        cut_path = trimmed_cut

                        adjusted_words = []
                        acc_offset = 0.0
                        for s_t, e_t in speech_segments:
                            for w in words:
                                w_s = float(w["start"])
                                w_e = float(w["end"])
                                if w_s >= s_t - 0.05 and w_e <= e_t + 0.05:
                                    adjusted_words.append({
                                        "word": w["word"],
                                        "start": round(max(0.0, w_s - s_t + acc_offset), 3),
                                        "end": round(max(0.0, w_e - s_t + acc_offset), 3),
                                    })
                            acc_offset += (e_t - s_t)
                        if adjusted_words:
                            words = adjusted_words

                # Subir video base limpio a Storage y borrar el crudo para ahorrar espacio
                base_storage_path = f"{codigo}/base_cut.mp4"
                with open(cut_path, "rb") as bf:
                    supabase.storage.from_("videos-editados").upload(
                        base_storage_path,
                        bf.read(),
                        {"content-type": "video/mp4", "upsert": "true"},
                    )
                media_public_url = supabase.storage.from_("videos-editados").get_public_url(base_storage_path)

                try:
                    supabase.storage.from_("videos-crudos").remove([actual_path])
                    print(f"[{codigo}] Video crudo liberado de Storage", flush=True)
                except Exception:
                    pass

            # =====================================================================
            # FLUJO B: FACELESS (Desde idea o guion -> Voz en Off + Remotion)
            # =====================================================================
            else:
                if not guion_texto:
                    raise ValueError("El pedido faceless no tiene guion_texto")

                # Si el cliente escribió solo una idea corta (< 35 palabras), expandir a guion viral
                if len(guion_texto.split()) < 35:
                    print(f"[{codigo}] Expandiendo idea corta a guion narrativo...", flush=True)
                    script_chat = openai_client.chat.completions.create(
                        model="gpt-4o-mini",
                        messages=[{
                            "role": "user",
                            "content": (
                                f"Escribe un guion dinámico en español de entre 90 y 140 palabras (unos 45-60 segundos) "
                                f"para un video vertical con voz en off sobre esta idea: '{guion_texto}'. "
                                f"Usa frases cortas, gancho potente al inicio, puntos claros y cierre directo. "
                                f"Devuelve SOLO el texto narrado limpio, sin acotaciones entre corchetes ni títulos."
                            )
                        }],
                    )
                    full_text = script_chat.choices[0].message.content.strip()
                else:
                    full_text = guion_texto

                tts_raw_path = os.path.join(tmp, "voice_raw.mp3")
                tts_norm_path = os.path.join(tmp, "voice_studio.mp3")
                voice_id = "es-MX-JorgeNeural" if "masc" in voz_ia else "es-PE-CamilaNeural"

                print(f"[{codigo}] Generando voz en off con {voice_id}...", flush=True)
                words = asyncio.run(synthesize_tts_with_words(full_text, voice_id, tts_raw_path))

                # Si Edge-TTS no devolvió WordBoundary, respaldar con Groq Whisper
                if not words:
                    with open(tts_raw_path, "rb") as af:
                        tr = groq_client.audio.transcriptions.create(
                            file=("voice.mp3", af.read()),
                            model="whisper-large-v3-turbo",
                            language="es",
                            response_format="verbose_json",
                            timestamp_granularities=["word"],
                        )
                    words = getattr(tr, "words", []) or []

                # Normalizar volumen de voz estilo estudio
                run_cmd([
                    "ffmpeg", "-y", "-threads", "2", "-i", tts_raw_path,
                    "-af", "loudnorm=I=-15:TP=-1.5:LRA=11",
                    "-c:a", "libmp3lame", "-b:a", "192k",
                    tts_norm_path
                ])

                voice_storage_path = f"{codigo}/voice_track.mp3"
                with open(tts_norm_path, "rb") as vf:
                    supabase.storage.from_("videos-editados").upload(
                        voice_storage_path,
                        vf.read(),
                        {"content-type": "audio/mpeg", "upsert": "true"},
                    )
                media_public_url = supabase.storage.from_("videos-editados").get_public_url(voice_storage_path)
                print(f"[{codigo}] Voz en off lista ({len(words)} palabras): {media_public_url}", flush=True)

            # =====================================================================
            # PLANIFICACIÓN DE ESCENAS EDITORIALES + DISPARO A REMOTION
            # =====================================================================
            cards_plan, broll_plan = plan_editorial_scenes(full_text, words, modalidad)
            brolls_for_remotion = fetch_pixabay_urls(
                broll_plan,
                formato,
                limit=4 if modalidad == "faceless" else 2,
            )

            max_sec = max((w["end"] for w in words), default=15.0)
            props_payload = {
                "modalidad": modalidad,
                "videoUrl": media_public_url if modalidad == "talking_head" else "",
                "audioUrl": media_public_url if modalidad == "faceless" else "",
                "formato": formato,
                "durationInFrames": int(round((max_sec + 0.8) * 30)),
                "words": words,
                "cards": cards_plan,
                "brolls": brolls_for_remotion,
            }

            gh_repo = os.environ.get("GITHUB_REPO", "")
            gh_token = os.environ.get("GITHUB_TOKEN", "")
            gh_res = requests.post(
                f"https://api.github.com/repos/{gh_repo}/dispatches",
                headers={
                    "Authorization": f"Bearer {gh_token}",
                    "Accept": "application/vnd.github+json",
                },
                json={
                    "event_type": "render-remotion",
                    "client_payload": {
                        "codigo": codigo,
                        "props_json": json.dumps(props_payload),
                    },
                },
                timeout=15,
            )
            print(f"[{codigo}] GitHub Actions Remotion disparado: status={gh_res.status_code}", flush=True)

    except Exception as e:
        print(f"[{codigo}] ERROR FATAL: {e}", flush=True)
        traceback.print_exc()


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/process")
def start_processing(req: ProcessRequest, background_tasks: BackgroundTasks):
    if not req.codigo:
        raise HTTPException(status_code=400, detail="Falta codigo")
    background_tasks.add_task(process_video_job, req.codigo)
    return {"status": "queued", "codigo": req.codigo}
