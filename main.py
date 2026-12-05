import os
import re
import math
import json
import time
import base64
import asyncio
import threading
import subprocess
import tempfile
import traceback
from concurrent.futures import ThreadPoolExecutor
import requests
import edge_tts
from fastapi import FastAPI, BackgroundTasks, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client, Client
from groq import Groq

app = FastAPI(title="edita.red AI Video Worker")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip()
SUPABASE_SECRET_KEY = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "").strip()
PIXABAY_API_KEY = os.environ.get("PIXABAY_API_KEY", "").strip()
GCP_PROJECT_ID = os.environ.get("GCP_PROJECT_ID", "gen-lang-client-0039928911").strip()
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
TELEGRAM_CHAT_ID = os.environ.get("TELEGRAM_CHAT_ID", "").strip()

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY) if SUPABASE_URL and SUPABASE_SECRET_KEY else None
groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

storage_lock = threading.Lock()


def upload_to_supabase_safe(bucket: str, path: str, data: bytes, content_type: str) -> str:
    for attempt in range(3):
        try:
            with storage_lock:
                supabase.storage.from_(bucket).upload(
                    path, data, {"content-type": content_type, "upsert": "true"}
                )
                return supabase.storage.from_(bucket).get_public_url(path)
        except Exception as err:
            if attempt == 2:
                raise
            print(f"Reintentando subida a {path} ({attempt+1}/3): {err}", flush=True)
            time.sleep(1.2 * (attempt + 1))
    return ""


class ProcessRequest(BaseModel):
    codigo: str


class NotifyRecargaPayload(BaseModel):
    recarga_id: str


def run_cmd(cmd: list[str]):
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0:
        print(f"FFMPEG FAILED (code {res.returncode}):\n", res.stderr[-1500:], flush=True)
        raise RuntimeError(f"FFmpeg error (code {res.returncode})")
    return res


async def synthesize_tts_with_words(text: str, voice_name: str, audio_out: str) -> list[dict]:
    spoken_text = re.sub(r"\bvideo(s)?\b", r"vídeo\1", text, flags=re.IGNORECASE)
    communicate = edge_tts.Communicate(spoken_text, voice_name, rate="+6%")
    words_timing = []
    with open(audio_out, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start_sec = chunk["offset"] / 10_000_000.0
                dur_sec = chunk["duration"] / 10_000_000.0
                clean_word = re.sub(r"\bvídeo(s)?\b", r"video\1", chunk["text"], flags=re.IGNORECASE)
                words_timing.append({
                    "word": clean_word,
                    "start": round(start_sec, 3),
                    "end": round(start_sec + max(dur_sec, 0.14), 3),
                })
    return words_timing


def group_words_into_phrases(words: list[dict], max_words: int = 8) -> list[dict]:
    if not words:
        return []
    phrases = []
    cur_words = []
    for idx, w in enumerate(words):
        cur_words.append(w)
        token = w["word"].strip()
        next_gap = (words[idx + 1]["start"] - w["end"]) if idx + 1 < len(words) else 1.0
        ends_punct = bool(re.search(r"[.!?;:,]$", token)) and len(cur_words) >= 5
        too_long = len(cur_words) >= max_words

        if ends_punct or next_gap > 0.38 or too_long or idx == len(words) - 1:
            phrases.append({
                "start": cur_words[0]["start"],
                "end": cur_words[-1]["end"],
                "text": " ".join(x["word"].strip() for x in cur_words),
            })
            cur_words = []
    return phrases


def fetch_pixabay_urls(broll_plan: list[dict], formato: str, limit: int = 2) -> list[dict]:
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
                "duration": float(item.get("duration", 2.6)),
                "url": v_url,
            })
    return brolls_out


def get_gcp_access_token() -> str:
    try:
        r = requests.get(
            "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
            headers={"Metadata-Flavor": "Google"},
            timeout=5,
        )
        if r.status_code == 200:
            return r.json().get("access_token", "")
    except Exception as err:
        print(f"Error obteniendo token GCP metadata: {err}", flush=True)
    return ""


def generate_google_text(prompt: str, json_mode: bool = False, prefer_pro: bool = False) -> str:
    token = get_gcp_access_token()
    if not token or not GCP_PROJECT_ID:
        raise RuntimeError("No hay token GCP o GCP_PROJECT_ID configurado para Gemini")

    gen_config: dict = {"temperature": 0.45 if prefer_pro else 0.6}
    if json_mode:
        gen_config["responseMimeType"] = "application/json"

    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [{"text": prompt}],
            }
        ],
        "generationConfig": gen_config,
    }

    if prefer_pro:
        endpoints = [
            f"https://aiplatform.googleapis.com/v1/projects/{GCP_PROJECT_ID}/locations/global/publishers/google/models/gemini-3-flash-preview:generateContent",
            f"https://us-central1-aiplatform.googleapis.com/v1/projects/{GCP_PROJECT_ID}/locations/us-central1/publishers/google/models/gemini-2.5-flash:generateContent",
            f"https://us-central1-aiplatform.googleapis.com/v1/projects/{GCP_PROJECT_ID}/locations/us-central1/publishers/google/models/gemini-2.5-flash-lite:generateContent",
        ]
    else:
        endpoints = [
            f"https://us-central1-aiplatform.googleapis.com/v1/projects/{GCP_PROJECT_ID}/locations/us-central1/publishers/google/models/gemini-2.5-flash-lite:generateContent",
            f"https://aiplatform.googleapis.com/v1/projects/{GCP_PROJECT_ID}/locations/global/publishers/google/models/gemini-2.5-flash-lite:generateContent",
            f"https://aiplatform.googleapis.com/v1/projects/{GCP_PROJECT_ID}/locations/global/publishers/google/models/gemini-3-flash-preview:generateContent",
        ]

    last_err = ""
    for url in endpoints:
        for attempt in range(4):
            if attempt > 0:
                token = get_gcp_access_token() or token
            headers = {
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            }
            res = requests.post(url, headers=headers, json=payload, timeout=180)
            if res.status_code == 200:
                data = res.json()
                candidates = data.get("candidates") or []
                for cand in candidates:
                    parts = (cand.get("content") or {}).get("parts") or []
                    text_out = "".join(p.get("text", "") for p in parts).strip()
                    if text_out:
                        return text_out
                last_err = f"Gemini devolvió respuesta vacía: {json.dumps(data)[:250]}"
                time.sleep(2)
                continue

            if res.status_code == 404:
                last_err = f"404 en {url}: {res.text[:200]}"
                break

            if res.status_code in (429, 500, 502, 503, 504):
                wait_s = min(45, 5 * (2 ** attempt))
                print(f"Vertex Gemini Text {res.status_code} (intento {attempt + 1}/4), esperando {wait_s}s...", flush=True)
                last_err = f"Vertex Gemini Text error {res.status_code}: {res.text[:300]}"
                time.sleep(wait_s)
                continue

            raise RuntimeError(f"Vertex Gemini Text error {res.status_code}: {res.text[:350]}")

    raise RuntimeError(last_err or "Vertex Gemini Text agotó todos los modelos disponibles")


def generate_google_image_bytes(prompt: str, formato: str) -> bytes:
    token = get_gcp_access_token()
    if not token or not GCP_PROJECT_ID:
        raise RuntimeError("No hay token GCP o GCP_PROJECT_ID configurado para generar imágenes")

    aspect = "9:16" if formato == "9:16" else "16:9"
    url = (
        f"https://aiplatform.googleapis.com/v1/projects/{GCP_PROJECT_ID}"
        f"/locations/global/publishers/google/models/gemini-2.5-flash-image:generateContent"
    )
    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [{"text": prompt}],
            }
        ],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {
                "aspectRatio": aspect,
            },
        },
    }

    last_err = ""
    for attempt in range(6):
        if attempt > 0:
            token = get_gcp_access_token() or token
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        }
        res = requests.post(url, headers=headers, json=payload, timeout=60)
        if res.status_code == 200:
            data = res.json()
            candidates = data.get("candidates") or []
            for cand in candidates:
                parts = (cand.get("content") or {}).get("parts") or []
                for part in parts:
                    inline = part.get("inlineData") or part.get("inline_data")
                    if inline and inline.get("data"):
                        return base64.b64decode(inline["data"])
            last_err = f"Respuesta sin bytes de imagen: {json.dumps(data)[:250]}"
            time.sleep(3)
            continue

        if res.status_code in (429, 500, 502, 503, 504):
            wait_s = min(60, 8 * (2 ** attempt))
            print(
                f"Vertex Gemini Image {res.status_code} (intento {attempt + 1}/6), esperando {wait_s}s...",
                flush=True,
            )
            last_err = f"Vertex Gemini Image error {res.status_code}: {res.text[:300]}"
            time.sleep(wait_s)
            continue

        raise RuntimeError(f"Vertex Gemini Image error {res.status_code}: {res.text[:350]}")

    raise RuntimeError(last_err or "Vertex Gemini Image agotó reintentos tras 429")


def generate_single_illustration(codigo: str, idx: int, prompt_en: str, formato: str) -> str:
    full_prompt = (
        f"{prompt_en}, stylized 3D low-poly diorama background with expressive 2D cartoon characters, "
        f"bright daylight lighting, vibrant clean colors, NO blank billboards, NO empty signboards, "
        f"zero charts, zero raindrops drawn in the image, STRICTLY NO text, NO letters, NO numbers."
    )
    img_bytes = generate_google_image_bytes(full_prompt, formato)
    storage_path = f"{codigo}/card_illus_{idx}.png"
    return upload_to_supabase_safe("videos-editados", storage_path, img_bytes, "image/png")


def animate_scene_with_gemini_video(
    codigo: str, idx: int, img_bytes: bytes, motion_prompt: str, formato: str
) -> str:
    if not GCP_PROJECT_ID or not img_bytes:
        return ""
    token = get_gcp_access_token()
    if not token:
        print(f"[{codigo}] No se pudo obtener token IAM de Cloud Run para Vertex AI", flush=True)
        return ""

    location = "us-central1"
    model_id = "veo-3.1-lite-generate-001"
    base_url = (
        f"https://{location}-aiplatform.googleapis.com/v1/projects/{GCP_PROJECT_ID}"
        f"/locations/{location}/publishers/google/models/{model_id}"
    )
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    aspect = "9:16" if formato == "9:16" else "16:9"
    payload = {
        "instances": [
            {
                "prompt": (
                    f"{motion_prompt}. Smooth natural character and environment motion, "
                    f"subtle camera push-in, consistent stylized 3D diorama and 2D cartoon style, no morphing, no text."
                ),
                "image": {
                    "bytesBase64Encoded": base64.b64encode(img_bytes).decode("utf-8"),
                    "mimeType": "image/png",
                },
            }
        ],
        "parameters": {
            "aspectRatio": aspect,
            "durationSeconds": 4,
            "resolution": "720p",
            "sampleCount": 1,
            "generateAudio": False,
        },
    }
    try:
        sub = requests.post(f"{base_url}:predictLongRunning", headers=headers, json=payload, timeout=25)
        if sub.status_code not in (200, 201):
            print(f"[{codigo}] Vertex Veo enqueue {sub.status_code} (escena {idx}): {sub.text[:350]}", flush=True)
            return ""
        op_name = sub.json().get("name")
        if not op_name:
            print(f"[{codigo}] Vertex Veo sin operationName (escena {idx}): {sub.text[:300]}", flush=True)
            return ""

        print(f"[{codigo}] Vertex Veo encolado escena {idx}: {op_name}", flush=True)

        for attempt in range(90):
            time.sleep(3)
            poll = requests.post(
                f"{base_url}:fetchPredictOperation",
                headers=headers,
                json={"operationName": op_name},
                timeout=20,
            )
            if poll.status_code != 200:
                if attempt % 10 == 0:
                    print(f"[{codigo}] Vertex Veo poll {poll.status_code} (escena {idx}): {poll.text[:250]}", flush=True)
                continue
            st = poll.json()
            if st.get("done"):
                if "error" in st:
                    print(f"[{codigo}] Vertex Veo job error (escena {idx}): {st['error']}", flush=True)
                    return ""
                resp_obj = st.get("response") or {}
                videos = resp_obj.get("videos") or []
                if not videos:
                    print(f"[{codigo}] Vertex Veo sin videos (escena {idx}): {json.dumps(resp_obj)[:350]}", flush=True)
                    return ""
                vid_item = videos[0]
                b64_vid = vid_item.get("bytesBase64Encoded", "")
                if b64_vid:
                    vid_bytes = base64.b64decode(b64_vid)
                    url_out = upload_to_supabase_safe(
                        "videos-editados", f"{codigo}/story_pro_{idx}.mp4", vid_bytes, "video/mp4"
                    )
                    print(f"[{codigo}] Clip animado listo escena {idx}: {url_out}", flush=True)
                    return url_out

                gcs_uri = vid_item.get("gcsUri", "")
                if gcs_uri.startswith("gs://"):
                    bucket_and_obj = gcs_uri[5:]
                    b_name, obj_name = bucket_and_obj.split("/", 1)
                    dl_url = f"https://storage.googleapis.com/storage/v1/b/{b_name}/o/{requests.utils.quote(obj_name, safe='')}?alt=media"
                    dl_res = requests.get(dl_url, headers={"Authorization": f"Bearer {token}"}, timeout=60)
                    if dl_res.status_code == 200:
                        url_out = upload_to_supabase_safe(
                            "videos-editados", f"{codigo}/story_pro_{idx}.mp4", dl_res.content, "video/mp4"
                        )
                        print(f"[{codigo}] Clip animado (GCS) listo escena {idx}: {url_out}", flush=True)
                        return url_out

                print(f"[{codigo}] Vertex Veo formato inesperado (escena {idx}): {list(vid_item.keys())}", flush=True)
                return ""

        print(f"[{codigo}] Vertex Veo timeout esperando escena {idx} tras 270s", flush=True)
    except Exception as err:
        print(f"[{codigo}] Vertex Veo exception (escena {idx}): {err}", flush=True)
    return ""


def build_stickman_code_with_gemini(script_text: str, words: list[dict], total_dur: float) -> dict:
    """Usa Vertex AI (gemini-2.5-flash) para generar palabras.ts y mundo.tsx con tipos 100% exactos."""
    palabras_rows = ",\n  ".join(
        f'[{json.dumps(w["word"], ensure_ascii=False)}, {round(w["start"], 2)}, {round(w["end"], 2)}]'
        for w in words
    )
    palabras_ts = f"export const PALABRAS: [string, number, number][] = [\n  {palabras_rows},\n];\n"
    fin_sec = round(total_dur + 0.7, 2)
    loop_sec = round(max(1.0, total_dur - 1.1), 2)

    prompt = f"""
Genera ÚNICAMENTE el archivo TypeScript `src/mundo.tsx` (sin markdown) para Remotion + Three.js ('Estudio Stickman') basado en este guion de {total_dur:.2f}s.

GUION:
{script_text}

PALABRAS Y TIEMPOS (s):
{palabras_rows}

REGLAS DE TIPOS TYPESCRIPT ESTRICTAS (PROHIBIDO INVENTAR PROPS O USAR TIPOS COMO FUNCIONES):
1. IMPORTS EXACTOS:
   `import React from "react";`
   `import * as THREE from "three";`
   `import {{ SALAS, Sala, V3, clamp, enSala, hash, lienzo, mix, pop, sale, suave, ROT_SALA }} from "./base";`
   `import {{ Pose, Stickman, cabezaDe, vivo }} from "./personaje";`
   `import {{ Cartel, Flexo, FrascoSangre, Lanceta, Libreta, Peana, Patente, Jeringuilla, Cubo }} from "./objetos";`
   `import {{ InfoSujeto, PlanoCualquiera, Sujetos, camaraPorPlanos }} from "./camara";`

2. `V3`, `Sala` y `Pose` SON SOLO TIPOS DE TYPESCRIPT (`type V3 = [number, number, number]`). NUNCA escribas `V3(...)`, `Sala(...)` ni `Pose(...)`. Escribe tuplas literales `[0, 0, 0]`.

3. PROPS EXACTAS DE CADA COMPONENTE (NO USES OTRAS):
   - `<Cartel pos={{[0, 2.8, -3.9]}} ancho={{4.6}} alto={{1.1}} lineas={{["LINEA 1", "LINEA 2"]}} color="#181818" fondo="#f7f2e4" tam={{120}} />` (NO tiene prop `texto` ni `opacidad`, usa `lineas` array de strings).
   - `<Peana pos={{[1.0, 0, 0.7]}} sube={{1}} />` (usa `sube`, NO `scale`).
   - `<Libreta pos={{[0.4, 0.87, -0.7]}} rot={{[0, 0, 0]}} escala={{1}} />` (usa `escala`, NO `scale`).
   - `<Lanceta pos={{[0.05, 0.87, -0.65]}} rot={{[Math.PI / 2, 0, 0]}} escala={{1}} brillo={{0}} />`
   - `<FrascoSangre pos={{[-0.45, 0.85, -0.65]}} escala={{1}} />`
   - `<Flexo pos={{[0.75, 0.83, -0.05]}} encendido={{0.1}} />`
   - `<Cubo pos={{[0.8, 0, 0.2]}} tipo="simple" escala={{1}} />`
   - `<Stickman id="actor1" tipo="ingeniero" pose={{vivo(pose, t, 1)}} />` -> `tipo` SOLO puede ser uno de: `"soldado" | "ingeniero" | "mujer" | "vdlt" | "maestra" | "alumno" | "artesano" | "carrion" | "medico" | "paciente"`.
   - Para suelo, paredes y muebles define localmente:
     `const Caja: React.FC<{{ p: V3; s: V3; color: number | string; rough?: number; nombre?: string }}> = ({{ p, s, color, rough = 0.7, nombre = "mueble" }}) => (<mesh position={{p}} castShadow receiveShadow userData={{{{ solido: nombre }}}}><boxGeometry args={{s}} /><meshStandardMaterial color={{color}} roughness={{rough}} /></mesh>);`
     `const Suelo: React.FC<{{ ancho: number; fondo: number; z?: number; color?: number }}> = ({{ ancho, fondo, z = 0, color = 0xd8dfd8 }}) => (<mesh rotation={{[-Math.PI / 2, 0, 0]}} position={{[0, 0, z]}} receiveShadow><planeGeometry args={{[ancho, fondo]}} /><meshStandardMaterial color={{color}} roughness={{0.6}} /></mesh>);`
     `const Pared: React.FC<{{ ancho: number; alto: number; z: number; color?: number }}> = ({{ ancho, alto, z, color = 0xdfe9e8 }}) => (<mesh position={{[0, alto / 2, z]}} receiveShadow userData={{{{ pared: true }}}}><planeGeometry args={{[ancho, alto]}} /><meshStandardMaterial color={{color}} roughness={{0.9}} /></mesh>);`

4. `enSala(sala, p)` recibe EXACTAMENTE 2 argumentos: `(sala: Sala, p: V3)` y devuelve `THREE.Vector3`.

5. `sujetos` ES UNA FUNCIÓN `(sala, id, t) => InfoSujeto`, NO UN OBJETO:
   `const actor = (pose: Pose): InfoSujeto => ({{ p: cabezaDe(pose), mira: pose.giro + (pose.cabeza?.giro ?? 0) * 0.6, actor: true }});`
   `const cosa = (p: V3, tam: number, mira = 0): InfoSujeto => ({{ p, tam, mira }});`
   `export const sujetos: Sujetos = (sala, id, t) => {{ ... }};`
   Usa SOLO las salas `"hospital"`, `"aula"`, `"estudio"`, `"clinica"`. Cubre cada `(sala, id)` que aparezca en `PLANOS` y al final devuelve `cosa([0, 1.5, 0], 3.5, 0)` como fallback seguro para no lanzar excepciones.

6. `PLANOS`:
   `export const PLANOS: PlanoCualquiera[] = [ ... ];`
   Cada item tiene SOLO: `{{ t: 0.0, sala: "hospital", sujeto: "actor1", tipo: "entero", angulo: "izq", mov: "acercar" }}`.
   Valores válidos:
   - `tipo`: `"general" | "entero" | "medio" | "primer" | "detalle"`
   - `angulo`: `"frente" | "izq" | "dcha" | "espalda"` (PROHIBIDO usar `mirada`).
   - `mov`: `"acercar" | "alejar" | "rodearIzq" | "rodearDcha" | "quieto"`
   El último plano en `t: {loop_sec}` repite el primer plano para hacer bucle.

7. EXPORTS OBLIGATORIOS AL FINAL:
   - `export const TT = {{ FIN: {fin_sec} }};`
   - `export const camara = (t: number) => camaraPorPlanos(PLANOS, t, sujetos);`
   - `export const Entorno: React.FC = () => (<><ambientLight intensity={{0.7}} /><directionalLight position={{[8, 12, 6]}} intensity={{1.6}} castShadow /><hemisphereLight args={{[0xfff4e0, 0x3a2c22, 0.5]}} /></>);`
   - `export const Mundo: React.FC<{{ t: number }}> = ({{ t }}) => (<>{{(["hospital", "aula", "estudio", "clinica"] as Sala[]).map((s) => (<group key={{s}} position={{[0, 0, SALAS[s]]}} rotation={{[0, ROT_SALA, 0]}}>...</group>))}}</>);`

Devuelve ÚNICAMENTE el código TypeScript limpio de `src/mundo.tsx`.
"""
    raw = generate_google_text(prompt, json_mode=False, prefer_pro=True)
    mundo_tsx = re.sub(r"^```(?:tsx|ts|typescript)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)
    if "export const Mundo" not in mundo_tsx:
        raise ValueError("Gemini no devolvió un mundo.tsx válido")
    return {
        "palabras_ts": palabras_ts,
        "mundo_tsx": mundo_tsx,
    }

def generate_story_layered_scenes(
    codigo: str,
    words: list[dict],
    formato: str,
    style_hint: str = "",
    animate_pro: bool = False,
) -> list[dict]:
    phrases = group_words_into_phrases(words, max_words=9)
    total_dur = max((w["end"] for w in words), default=25.0)

    while len(phrases) > 11:
        merged = []
        i = 0
        while i < len(phrases):
            if i + 1 < len(phrases) and len(merged) + (len(phrases) - i) > 11:
                merged.append({
                    "start": phrases[i]["start"],
                    "end": phrases[i + 1]["end"],
                    "text": f"{phrases[i]['text']} {phrases[i + 1]['text']}",
                })
                i += 2
            else:
                merged.append(phrases[i])
                i += 1
        phrases = merged

    phrases_text = "\n".join(
        f"Escena {i+1} [{s['start']:.2f}s -> {s['end']:.2f}s]: {s['text']}"
        for i, s in enumerate(phrases)
    )

    orientacion_txt = "verticales (9:16)" if formato == "9:16" else "horizontales (16:9)"
    prompt_story = (
        f"Eres un director de arte senior de Shorts animados {orientacion_txt} estilo Kurzgesagt / Creativamente, "
        f"combinando escenarios 3D estilizados (low-poly diorama) con personajes 2D expresivos.\n"
        f"{style_hint}\n"
        f"Analiza este guion y diseña {len(phrases)} escenas VISUALMENTE MUY DISTINTAS entre sí (0s a {total_dur:.1f}s):\n"
        f"{phrases_text}\n\n"
        f"PASO 0 - CONTEXTO REAL ('worldContext' en INGLÉS):\n"
        f"Define el lugar, época, clima y arquitectura real del tema (ej. si habla de costa norte peruana/Piura: casas bajas de 1-2 pisos con techos planos; si habla de oficina, hospital, laboratorio o ciudad moderna: su entorno real).\n\n"
        f"REGLA DE VARIEDAD DE PLANOS (CRÍTICA — PROHIBIDO REPETIR EL MISMO ENCUADRE SEGUIDO):\n"
        f"Cada escena DEBE alternar entre estos 4 tipos de plano cinematográfico ('shotType') para que NUNCA haya dos escenas seguidas parecidas:\n"
        f"1. 'MACRO_OBJECT' (Primer plano cerrado de objeto/metáfora): cámara muy cerca de un objeto sobre una mesa o superficie limpia (ej. plano cerrado de un balde vertiendo agua en una bandeja sobre mesa de madera, plano cerrado de un reloj, moneda, plano arquitectónico o dispositivo — SIN calles ni casas de fondo).\n"
        f"2. 'SIDE_CUTAWAY' (Corte transversal técnico): vista lateral 2D/3D mostrando la superficie arriba y el interior oculto abajo (subsuelo, tuberías, interior de máquina o edificio).\n"
        f"3. 'INTERIOR_ACTION' (Escena en interior): dentro de un hospital, oficina, casa, laboratorio o taller con personajes actuando según la frase.\n"
        f"4. 'WIDE_EXTERIOR' (Plano general exterior): vista amplia de la calle, paisaje, obra de construcción o entorno exterior.\n\n"
        f"REGLAS DE COMPOSICIÓN Y OVERLAYS:\n"
        f"1. 'bgPrompt' (INGLÉS): describe la escena completa respetando el 'shotType' elegido y 'worldContext'. Deja el tercio superior limpio para los subtítulos. Especifica la emoción facial exacta de los personajes ('worried, stressed, sad expressions, NO smiling' en crisis; 'curious' o 'happy' solo en soluciones).\n"
        f"2. 'motionPrompt' (INGLÉS): 1 frase breve describiendo la acción física de personajes, agua, objetos o cámara en esta escena.\n"
        f"3. PROHIBIDO TEXTO EN LA IMAGEN: incluye siempre 'NO signs, NO billboards, NO banners, NO labels, strictly zero text, zero letters and zero numbers'.\n"
        f"4. 'weather': 'rain' solo en exteriores si la frase menciona lluvia/tormenta; 'sun' en exteriores despejados/calor; 'none' en MACRO_OBJECT, SIDE_CUTAWAY e INTERIOR_ACTION.\n"
        f"5. 'overlayType' (ÚSALO CON MODERACIÓN — solo en 3 o 4 escenas donde aporte un dato real, en el resto pon 'none'):\n"
        f"   - 'billboard': cartel con una cifra o dato concreto del guion (ej. '1 DÍA = 1 AÑO', '0% AVANCE'). NUNCA repitas una palabra suelta del subtítulo.\n"
        f"   - 'level_gauge': solo cuando la frase mencione una altura física medible (ej. 'HASTA LOS HOMBROS').\n"
        f"   - 'year_badge': solo cuando cite un año o fecha exacta (ej. '2017').\n"
        f"   - 'arrows': cota de referencia abajo con etiqueta corta (ej. 'AL NIVEL DEL MAR').\n"
        f"   - 'none': en la mayoría de escenas para dejar lucir la ilustración.\n"
        f"6. 'stampText': máximo 2 en todo el video, MAYÚSCULAS, máx 3 palabras, solo en el clímax o incumplimiento (ej. 'NUNCA SE HIZO').\n"
        f"7. SINCRONÍA: cubre desde 0s hasta {total_dur:.1f}s sin huecos.\n\n"
        f"Devuelve SOLO un JSON válido (sin markdown) con:\n"
        f"- 'worldContext': string en INGLÉS\n"
        f"- 'scenes': lista de {len(phrases)} objetos con:\n"
        f"  * 'start': float\n"
        f"  * 'end': float\n"
        f"  * 'shotType': 'MACRO_OBJECT' | 'SIDE_CUTAWAY' | 'INTERIOR_ACTION' | 'WIDE_EXTERIOR'\n"
        f"  * 'bgPrompt': string en INGLÉS\n"
        f"  * 'motionPrompt': string corto en INGLÉS\n"
        f"  * 'weather': 'rain' | 'sun' | 'none'\n"
        f"  * 'overlayType': 'billboard' | 'level_gauge' | 'year_badge' | 'arrows' | 'none'\n"
        f"  * 'overlayText': texto corto en español (máx 4 palabras) o ''\n"
        f"  * 'stampText': sello o ''\n"
        f"  * 'highlightWords': 1 palabra clave de la frase\n"
    )

    story_json_raw = generate_google_text(prompt_story, json_mode=True)
    parsed_story = json.loads(story_json_raw)
    world_context = (parsed_story.get("worldContext") or "").strip()
    raw_scenes = parsed_story.get("scenes", [])[:len(phrases)]

    for sc in raw_scenes:
        shot = (sc.get("shotType") or "WIDE_EXTERIOR").upper()
        bg_low = (sc.get("bgPrompt") or "").lower()
        is_non_weather_shot = shot in {"MACRO_OBJECT", "SIDE_CUTAWAY", "INTERIOR_ACTION"} or any(
            k in bg_low for k in ("table", "desk", "interior", "room", "hospital", "cutaway", "cross-section")
        )
        if is_non_weather_shot:
            sc["weather"] = "none"

    def _render_scene_image(idx: int, sc: dict) -> tuple[str, bytes]:
        shot = (sc.get("shotType") or "WIDE_EXTERIOR").upper()
        shot_directive = {
            "MACRO_OBJECT": "Close-up macro studio shot focused on a single physical object on a clean tabletop, blurred simple studio background, NO buildings, NO streets",
            "SIDE_CUTAWAY": "Clean architectural side cutaway cross-section diagram showing surface above and underground/interior layers below",
            "INTERIOR_ACTION": "Cozy detailed indoor room scene with expressive 2D cartoon characters",
            "WIDE_EXTERIOR": f"Wide establishing outdoor diorama scene. Setting context: {world_context}",
        }.get(shot, f"Setting context: {world_context}")

        bg_style = (
            "stylized 3D low-poly diorama combined with expressive 2D cartoon characters with big expressive eyes, "
            "crisp clean edges, vibrant editorial colors, NO signs, NO billboards, NO banners, "
            "zero charts, zero raindrops drawn in the image, STRICTLY NO text, NO letters, NO numbers"
        )
        bg_prompt = f"{shot_directive}. {sc.get('bgPrompt', 'Stylized 3D diorama scene')}, {bg_style}"
        bg_bytes = generate_google_image_bytes(bg_prompt, formato)
        url = upload_to_supabase_safe("videos-editados", f"{codigo}/story_bg_{idx}.png", bg_bytes, "image/png")
        return url, bg_bytes

    rendered_items = []
    for idx, sc in enumerate(raw_scenes):
        if idx > 0:
            time.sleep(2.0)
        rendered_items.append(_render_scene_image(idx, sc))

    video_urls = [""] * len(raw_scenes)
    if animate_pro and GCP_PROJECT_ID and raw_scenes:
        candidate_indices = [
            i for i, sc in enumerate(raw_scenes)
            if i != 0 and (sc.get("shotType") or "").upper() in {"WIDE_EXTERIOR", "INTERIOR_ACTION", "SIDE_CUTAWAY"}
        ]
        selected_indices = [0] + candidate_indices[:6]

        def _anim_worker(i: int) -> tuple[int, str]:
            _, raw_bytes = rendered_items[i]
            m_prompt = (raw_scenes[i].get("motionPrompt") or raw_scenes[i].get("bgPrompt") or "Gentle camera movement").strip()
            clip_url = animate_scene_with_gemini_video(codigo, i, raw_bytes, m_prompt, formato)
            return i, clip_url

        with ThreadPoolExecutor(max_workers=2) as anim_pool:
            anim_futures = [anim_pool.submit(_anim_worker, i) for i in selected_indices]
            for fut in anim_futures:
                try:
                    idx_done, clip_url = fut.result()
                    if clip_url:
                        video_urls[idx_done] = clip_url
                except Exception as anim_err:
                    print(f"[{codigo}] Animacion escena fallida, usando imagen: {anim_err}", flush=True)

    final_scenes = []
    for idx, sc in enumerate(raw_scenes):
        s_t = 0.0 if idx == 0 else float(sc.get("start", 0))
        next_s = float(raw_scenes[idx + 1].get("start", total_dur + 0.6)) if idx + 1 < len(raw_scenes) else total_dur + 0.7
        dur = round(max(2.0, next_s - s_t), 2)

        final_scenes.append({
            "start": round(s_t, 2),
            "duration": dur,
            "imageUrl": rendered_items[idx][0],
            "videoUrl": video_urls[idx] or "",
            "heroUrl": "",
            "heroMotion": "none",
            "weather": sc.get("weather", "none"),
            "overlayType": sc.get("overlayType", "none"),
            "overlayText": sc.get("overlayText", ""),
            "overlayItems": [],
            "stampText": sc.get("stampText", ""),
            "highlightWords": [str(w).lower() for w in (sc.get("highlightWords") or [])],
        })
    return final_scenes


def plan_editorial_scenes(
    full_text: str, words: list[dict], modalidad: str, codigo: str = "", formato: str = "9:16"
) -> tuple[list[dict], list[dict]]:
    if len(full_text.strip()) < 10 or not words:
        return [], []

    sentences = group_words_into_phrases(words, max_words=12)
    total_dur = max((w["end"] for w in words), default=20.0)
    sentences_text = "\n".join(
        f"Frase {i+1} [{s['start']:.2f}s -> {s['end']:.2f}s]: {s['text']}"
        for i, s in enumerate(sentences)
    )

    scene_catalog = (
        "Tipos visuales disponibles (NUNCA repitas el mismo tipo dos veces seguidas):\n"
        "1. 'line_chart': curva de crecimiento exponencial, subida de ventas, trafico o resultados ('statValue': '+300%' o '3X', 'title': max 3 palabras).\n"
        "2. 'gauge_meter': velocimetro / medidor de eficiencia, rendimiento o productividad ('numericPercent': int 75-98, 'statValue': '95%', 'title': max 3 palabras).\n"
        "3. 'funnel_stage': embudo de conversion, captacion de clientes o filtrado ('title': 'EMBUDO DE VENTAS', 'items': ['1,000 Visitas', '120 Leads', '35 Clientes']).\n"
        "4. 'coin_badge': dinero, precios, soles o rentabilidad ('statValue': 'S/ 24', 'title': max 3 palabras distintas del statValue).\n"
        "5. 'clock_timer': velocidad, minutos, horas o ahorro de tiempo ('statValue': '3 MIN' o '5 HORAS', 'title': contexto de 2-3 palabras, NUNCA repitas el statValue en el title).\n"
        "6. 'waveform_timeline': voz, audio, sincronizacion o ritmo ('title': 'SINCRONIZACION IA', 'items': 3 palabras clave).\n"
        "7. 'typewriter_box': escribir idea, prompt, comando o guion ('title': 'TU IDEA', 'subtitle': frase corta de max 4 palabras).\n"
        "8. 'deliverables_stack': beneficios, resultados o entregables ('title': max 3 palabras, 'items': lista de 3 items cortos).\n"
        "9. 'donut': porcentaje exacto ('numericPercent': int 1-100, 'statValue': '92%', 'title': sustantivo corto de 2-3 palabras SIN repetir el porcentaje).\n"
        "10. 'bars': comparacion de barras Antes vs Despues ('title': max 3 palabras, 'items': ['Antes', 'Con IA'], 'statValue': '10X').\n"
        "11. 'checklist': pasos numerados ('title': 'EN 4 PASOS', 'items': 3-4 pasos cortos).\n"
        "12. 'pills': 3 pilares o herramientas ('title': '3 PILARES', 'items': 3 palabras).\n"
        "13. 'comparison': contraste Antes vs Despues ('title': 'EL CAMBIO', 'items': ['Antes: ...', 'Ahora: ...']).\n"
        "14. 'window_ui': software, plataforma o estudio ('title': 'edita.red Studio', 'subtitle': 'Automatizacion IA', 'items': ['Voz neural', 'Motion Graphics', 'Subtitulos']).\n"
        "15. 'hero_title': ganchos o llamados a la accion ('title': max 4 palabras MAYUSCULAS, 'subtitle': frase cursiva max 5 palabras).\n"
        "16. 'ai_illustration': SOLO cuando la frase cuente una situacion, historia o escena visual donde ningun grafico anterior encaje ('title': max 3 palabras en espanol, 'imagePrompt': descripcion visual detallada en INGLES de la escena narrativa sin texto ni graficos; maximo 3 por video).\n"
    )

    if modalidad == "faceless":
        prompt_llm = (
            f"Eres un director de arte senior en Remotion. El audio dura {total_dur:.1f}s y tiene {len(sentences)} frases exactas:\n"
            f"{sentences_text}\n\n"
            f"{scene_catalog}\n"
            f"TAREA: Crea UNA escena visual en 'cards' por cada Frase para cubrir TODO el video sin huecos vacios.\n"
            f"Devuelve un JSON con:\n"
            f"1. 'clips': []\n"
            f"2. 'cards': lista de {len(sentences)} escenas (una por frase, alternando 'surface': 'dark' y 'light' para contraste visual):\n"
            f"   - 'start': float (inicio exacto de esa frase)\n"
            f"   - 'end': float (fin exacto de esa frase)\n"
            f"   - 'theme': SOLO uno de estos 4 valores exactos: 'urgent' | 'growth' | 'tech' | 'creative'\n"
            f"   - 'surface': 'dark' | 'light'\n"
            f"   - 'type': uno de los 16 tipos del catalogo (distinto al de la frase anterior)\n"
            f"   - 'layout': 'fullscreen'\n"
            f"   - 'title', 'subtitle', 'statValue', 'numericPercent', 'items', 'imagePrompt'\n"
        )
    else:
        prompt_llm = (
            f"Eres un director de edicion para videos Talking Head (persona hablando a camara).\n"
            f"Frases con tiempos:\n{sentences_text}\n\n"
            f"REGLAS ESTRICTAS PARA TALKING HEAD:\n"
            f"1. NUNCA inventes porcentajes, estadisticas ni metricas.\n"
            f"2. Elige maximo 3 momentos clave de la historia y usa SOLO tipos narrativos fieles al audio: "
            f"'ai_illustration' (maximo 2 por video; incluye 'imagePrompt' en INGLES sin texto y 'title' corto en espanol), "
            f"'hero_title', 'checklist', 'pills', 'comparison' o 'clock_timer'.\n"
            f"Devuelve un JSON con:\n"
            f"1. 'cards': maximo 3 escenas usando 'start' y 'end' exactos de la frase (3.0s a 5.0s, sin superponerse). "
            f"Incluye 'start', 'end', 'theme', 'surface', 'type', 'layout' (alterna 'split' y 'floating'), 'title', 'subtitle', 'statValue', 'items', 'imagePrompt'.\n"
            f"2. 'clips': maximo 2 momentos donde NO haya card para ventana flotante B-roll: {{'start': float, 'duration': 2.6, 'query': '2 palabras en ingles'}}.\n"
        )

    editorial_json_raw = generate_google_text(prompt_llm, json_mode=True)
    parsed = json.loads(editorial_json_raw)
    raw_cards = sorted(parsed.get("cards", []), key=lambda x: float(x.get("start", 0)))

    valid_themes = {"urgent", "growth", "tech", "creative"}
    alt_types = ["pills", "checklist", "comparison", "hero_title"]

    if modalidad == "faceless" and raw_cards:
        synced_cards = []
        prev_type = ""
        illus_count = 0
        for idx, c in enumerate(raw_cards):
            s_t = 0.0 if idx == 0 else float(c.get("start", 0))
            next_s = (
                float(raw_cards[idx + 1].get("start", total_dur + 0.6))
                if idx + 1 < len(raw_cards)
                else total_dur + 0.7
            )
            e_t = max(float(c.get("end", next_s)), next_s)
            dur = round(max(2.2, e_t - s_t), 2)

            if c.get("theme") not in valid_themes:
                c["theme"] = "tech"

            c_type = c.get("type", "hero_title")
            if c_type == prev_type:
                c_type = alt_types[idx % len(alt_types)]
            if c_type == "ai_illustration" and illus_count >= 3:
                c_type = alt_types[idx % len(alt_types)]

            if c_type == "ai_illustration" and codigo:
                try:
                    c["imageUrl"] = generate_single_illustration(
                        codigo, idx, c.get("imagePrompt") or c.get("title", "modern concept"), formato
                    )
                    illus_count += 1
                except Exception as img_err:
                    print(f"[{codigo}] Fallback SVG en escena {idx}: {img_err}", flush=True)
                    c_type = alt_types[idx % len(alt_types)]

            c["type"] = c_type
            prev_type = c_type

            stat_v = str(c.get("statValue") or "").strip()
            title_v = str(c.get("title") or "").strip()
            if stat_v and (title_v.upper() == stat_v.upper() or stat_v.upper() in title_v.upper()):
                c["title"] = "TIEMPO INVERTIDO" if c_type == "clock_timer" else "IMPACTO CLAVE"

            c["start"] = round(s_t, 2)
            c["duration"] = dur
            c["layout"] = "fullscreen"
            synced_cards.append(c)
        return synced_cards, []

    clean_th_cards = []
    last_end = 0.0
    th_illus_count = 0
    for idx, c in enumerate(raw_cards[:3]):
        s_t = max(float(c.get("start", 1.0)), last_end + 0.4)
        e_t = max(float(c.get("end", s_t + 3.8)), s_t + 3.2)
        dur = round(min(6.0, e_t - s_t), 2)
        if s_t >= total_dur - 1.0:
            break
        last_end = s_t + dur
        if c.get("theme") not in valid_themes:
            c["theme"] = "tech"

        c_type = c.get("type", "hero_title")
        if c_type == "ai_illustration" and th_illus_count >= 2:
            c_type = "hero_title"
        if c_type == "ai_illustration" and codigo:
            try:
                c["imageUrl"] = generate_single_illustration(
                    codigo, idx, c.get("imagePrompt") or c.get("title", "daily story scene"), formato
                )
                th_illus_count += 1
            except Exception as img_err:
                print(f"[{codigo}] Fallback en talking_head escena {idx}: {img_err}", flush=True)
                c_type = "hero_title"

        c["type"] = c_type
        c["start"] = round(s_t, 2)
        c["duration"] = dur
        c["layout"] = "split"
        clean_th_cards.append(c)

    return clean_th_cards, parsed.get("clips", [])[:2]


def process_video_job(codigo: str):
    print(f"[{codigo}] 1. Iniciando job en Cloud Run...", flush=True)
    try:
        res = supabase.table("pedidos").select("*").eq("codigo", codigo).single().execute()
        pedido = res.data
        if not pedido:
            print(f"[{codigo}] Pedido no encontrado en Supabase", flush=True)
            return

        modalidad = (pedido.get("modalidad") or "talking_head").lower()
        tipo_texto = (pedido.get("tipo_texto") or "").lower()
        formato = pedido.get("formato") or "9:16"
        ruta_orig = pedido.get("ruta_video_original")
        guion_texto = (pedido.get("guion_texto") or "").strip()
        voz_ia = (pedido.get("voz_ia") or "femenina").lower()
        target_w, target_h = (1080, 1920) if formato == "9:16" else (1920, 1080)

        with tempfile.TemporaryDirectory() as tmp:
            words = []
            full_text = ""
            media_public_url = ""

            if modalidad == "talking_head":
                raw_path = os.path.join(tmp, "raw.mp4")
                cut_path = os.path.join(tmp, "cut.mp4")
                audio_path = os.path.join(tmp, "audio.mp3")

                actual_path = ruta_orig
                try:
                    if not actual_path or actual_path == "pendiente":
                        raise FileNotFoundError("Ruta pendiente")
                    file_bytes = supabase.storage.from_("videos-crudos").download(actual_path)
                except Exception:
                    files_in_folder = supabase.storage.from_("videos-crudos").list(codigo)
                    video_files = [f for f in (files_in_folder or []) if f.get("name") and not f["name"].startswith(".")]
                    if not video_files:
                        raise FileNotFoundError(f"No hay archivos de video en videos-crudos/{codigo}/")
                    actual_path = f"{codigo}/{video_files[0]['name']}"
                    print(f"[{codigo}] Usando archivo encontrado en bucket: {actual_path}", flush=True)
                    file_bytes = supabase.storage.from_("videos-crudos").download(actual_path)

                with open(raw_path, "wb") as f:
                    f.write(file_bytes)

                vf_main = f"scale={target_w}:{target_h}:force_original_aspect_ratio=increase,crop={target_w}:{target_h},fps=30,format=yuv420p"
                af_studio = "aresample=async=1:first_pts=0,highpass=f=80,lowpass=f=13000,loudnorm=I=-16:TP=-1.5:LRA=11"
                run_cmd([
                    "ffmpeg", "-y", "-threads", "2", "-i", raw_path,
                    "-vf", vf_main, "-af", af_studio,
                    "-vsync", "cfr", "-r", "30",
                    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "22", "-threads", "2",
                    "-c:a", "aac", "-b:a", "128k",
                    cut_path
                ])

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
                        filter_parts, concat_inputs = [], []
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

                base_storage_path = f"{codigo}/base_cut.mp4"
                with open(cut_path, "rb") as bf:
                    supabase.storage.from_("videos-editados").upload(
                        base_storage_path, bf.read(), {"content-type": "video/mp4", "upsert": "true"}
                    )
                media_public_url = supabase.storage.from_("videos-editados").get_public_url(base_storage_path)

                try:
                    supabase.storage.from_("videos-crudos").remove([actual_path])
                except Exception:
                    pass

            else:
                if not guion_texto:
                    raise ValueError(f"El pedido {modalidad} no tiene guion_texto")

                should_expand = tipo_texto == "idea" or (tipo_texto == "" and len(guion_texto.split()) < 35)
                if should_expand:
                    if modalidad == "stickman_3d":
                        script_prompt = (
                            f"Eres un guionista viral de Shorts animados (Estudio Stickman). "
                            f"Toma esta idea o historia real y escribe un guion narrado en espanol de 110 a 125 palabras (~42 segundos) siguiendo esta formula:\n"
                            f"1. Primera frase: alguien haciendo una accion concreta, en menos de 15 palabras (prohibido '¿Sabias que...?').\n"
                            f"2. Frases cortas y directas, maximo 3 cifras en todo el guion.\n"
                            f"3. Giro sorprendente al final y una ultima frase corta que se pueda citar.\n"
                            f"Tema: '{guion_texto}'\n\n"
                            f"Devuelve UNICAMENTE el texto narrado limpio, sin titulos ni emojis."
                        )
                    else:
                        script_prompt = (
                            f"Eres un guionista experto en Reels y TikToks educativos/virales. "
                            f"Toma esta idea del cliente y redacta un guion listo para narrar en espanol "
                            f"de entre 105 y 140 palabras (~45 segundos), dividido en 6 a 8 oraciones claras y directas:\n"
                            f"Idea: '{guion_texto}'\n\n"
                            f"Devuelve UNICAMENTE el texto narrado limpio con buena puntuacion (puntos y comas), sin titulos ni emojis."
                        )
                    full_text = generate_google_text(script_prompt, json_mode=False)
                else:
                    palabras = guion_texto.split()
                    full_text = " ".join(palabras[:145])

                tts_raw_path = os.path.join(tmp, "voice_raw.mp3")
                tts_norm_path = os.path.join(tmp, "voice_studio.mp3")
                voice_id = "es-MX-JorgeNeural" if "masc" in voz_ia else "es-PE-CamilaNeural"

                words = asyncio.run(synthesize_tts_with_words(full_text, voice_id, tts_raw_path))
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

                if modalidad == "stickman_3d":
                    wav_path = os.path.join(tmp, "voz.wav")
                    run_cmd([
                        "ffmpeg", "-y", "-threads", "2", "-i", tts_raw_path,
                        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                        "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le",
                        wav_path
                    ])
                    with open(wav_path, "rb") as wf:
                        media_public_url = upload_to_supabase_safe(
                            "videos-editados", f"{codigo}/voz.wav", wf.read(), "audio/wav"
                        )
                else:
                    run_cmd([
                        "ffmpeg", "-y", "-threads", "2", "-i", tts_raw_path,
                        "-af", "loudnorm=I=-15:TP=-1.5:LRA=11",
                        "-c:a", "libmp3lame", "-b:a", "192k",
                        tts_norm_path
                    ])
                    voice_storage_path = f"{codigo}/voice_track.mp3"
                    with open(tts_norm_path, "rb") as vf:
                        supabase.storage.from_("videos-editados").upload(
                            voice_storage_path, vf.read(), {"content-type": "audio/mpeg", "upsert": "true"}
                        )
                    media_public_url = supabase.storage.from_("videos-editados").get_public_url(voice_storage_path)

            gh_repo = os.environ.get("GITHUB_REPO", "")
            gh_token = os.environ.get("GITHUB_TOKEN", "")

            if modalidad == "stickman_3d":
                max_sec = max((w["end"] for w in words), default=35.0)
                code_bundle = build_stickman_code_with_gemini(full_text, words, max_sec)
                payload_b64 = base64.b64encode(
                    json.dumps(code_bundle, ensure_ascii=False).encode("utf-8")
                ).decode("utf-8")

                gh_res = requests.post(
                    f"https://api.github.com/repos/{gh_repo}/dispatches",
                    headers={
                        "Authorization": f"Bearer {gh_token}",
                        "Accept": "application/vnd.github+json",
                    },
                    json={
                        "event_type": "render-stickman",
                        "client_payload": {
                            "codigo": codigo,
                            "audio_url": media_public_url,
                            "dur_sec": str(math.ceil(max_sec + 2)),
                            "payload_b64": payload_b64,
                        },
                    },
                    timeout=20,
                )
                print(f"[{codigo}] GitHub Actions Stickman 3D disparado: status={gh_res.status_code}, dur={max_sec:.1f}s", flush=True)
                return

            if modalidad in ("story_animated", "story_animated_pro"):
                is_pro = modalidad == "story_animated_pro"
                story_scenes = generate_story_layered_scenes(
                    codigo, words, formato, animate_pro=is_pro
                )
                max_sec = max((w["end"] for w in words), default=20.0)
                props_payload = {
                    "modalidad": modalidad,
                    "audioUrl": media_public_url,
                    "formato": formato,
                    "durationInFrames": int(round((max_sec + 0.8) * 30)),
                    "words": words,
                    "scenes": story_scenes,
                }
                scene_count = len(story_scenes)
            else:
                cards_plan, broll_plan = plan_editorial_scenes(full_text, words, modalidad, codigo, formato)
                brolls_for_remotion = (
                    fetch_pixabay_urls(broll_plan, formato, limit=2)
                    if modalidad == "talking_head"
                    else []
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
                scene_count = len(cards_plan)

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
            print(f"[{codigo}] GitHub Actions Remotion disparado ({modalidad}): status={gh_res.status_code}, scenes={scene_count}", flush=True)

    except Exception as e:
        print(f"[{codigo}] ERROR FATAL: {e}", flush=True)
        traceback.print_exc()


@app.post("/notify/recarga")
def notify_recarga_telegram(payload: NotifyRecargaPayload):
    if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
        print("[TELEGRAM] Faltan variables TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID", flush=True)
        return {"status": "skipped", "reason": "Falta configurar Telegram"}

    try:
        res = supabase.table("recargas_saldo").select("*").eq("id", payload.recarga_id).limit(1).execute()
        rows = res.data or []
        if not rows:
            print(f"[TELEGRAM] Recarga no encontrada: {payload.recarga_id}", flush=True)
            return {"status": "not_found", "recarga_id": payload.recarga_id}

        rec = rows[0]
        monto = float(rec.get("monto_pen") or 0)
        email = rec.get("email") or rec.get("user_email") or "Cliente"
        titular = rec.get("codigo_operacion") or rec.get("titular") or "No especificado"

        texto = (
            f"💰 *Nuevo aviso de Yape en edita.red*\n"
            f"• *Monto:* *S/ {monto:.2f}*\n"
            f"• *Titular Yape:* {titular}\n"
            f"• *Cuenta:* {email}\n\n"
            f"Revisa tu Yape y confirma:"
        )

        tg_res = requests.post(
            f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
            json={
                "chat_id": TELEGRAM_CHAT_ID,
                "text": texto,
                "parse_mode": "Markdown",
                "reply_markup": {
                    "inline_keyboard": [
                        [
                            {"text": f"✅ Aprobar S/ {monto:.2f}", "callback_data": f"aprobar:{rec['id']}"},
                            {"text": "❌ Rechazar", "callback_data": f"rechazar:{rec['id']}"},
                        ]
                    ]
                },
            },
            timeout=10,
        )
        print(f"[TELEGRAM] Respuesta API Telegram ({tg_res.status_code}): {tg_res.text}", flush=True)
        return {"status": "sent", "telegram_code": tg_res.status_code}
    except Exception as err:
        print(f"[TELEGRAM] Error en notify_recarga: {err}", flush=True)
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(err))


@app.post("/telegram/webhook")
async def telegram_callback_webhook(request: Request):
    body = await request.json()
    callback = body.get("callback_query")
    if not callback:
        return {"ok": True}

    chat_id = str((callback.get("message") or {}).get("chat", {}).get("id", ""))
    if chat_id != TELEGRAM_CHAT_ID:
        return {"ok": True}

    data = callback.get("data", "")
    callback_id = callback.get("id")
    message_id = (callback.get("message") or {}).get("message_id")

    if data.startswith("aprobar:"):
        recarga_id = data.split(":", 1)[1]
        rec_res = supabase.table("recargas_saldo").select("*").eq("id", recarga_id).single().execute()
        rec = rec_res.data

        if not rec:
            answer_txt = "No se encontró la recarga"
        elif rec.get("estado") == "aprobada":
            answer_txt = "Esta recarga ya estaba aprobada"
        else:
            monto = round(float(rec.get("monto_pen") or 0), 2)
            user_id = rec.get("user_id")
            email = rec.get("email")

            supabase.table("recargas_saldo").update({"estado": "aprobada"}).eq("id", recarga_id).execute()

            if user_id:
                bill_res = supabase.table("billeteras").select("*").eq("user_id", user_id).limit(1).execute()
                if bill_res.data:
                    saldo_actual = float(bill_res.data[0].get("saldo_pen") or 0)
                    nuevo_saldo = round(saldo_actual + monto, 2)
                    supabase.table("billeteras").update({"saldo_pen": nuevo_saldo}).eq("user_id", user_id).execute()
                else:
                    supabase.table("billeteras").insert({
                        "user_id": user_id,
                        "email": email,
                        "saldo_pen": monto,
                    }).execute()

            answer_txt = f"¡Aprobado! Se sumaron S/ {monto:.2f}"
            requests.post(
                f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/editMessageText",
                json={
                    "chat_id": TELEGRAM_CHAT_ID,
                    "message_id": message_id,
                    "text": f"✅ *RECARGA APROBADA — S/ {monto:.2f}*\nCliente: {email}",
                    "parse_mode": "Markdown",
                },
                timeout=10,
            )

        requests.post(
            f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/answerCallbackQuery",
            json={"callback_query_id": callback_id, "text": answer_txt},
            timeout=10,
        )

    elif data.startswith("rechazar:"):
        recarga_id = data.split(":", 1)[1]
        supabase.table("recargas_saldo").update({"estado": "rechazado"}).eq("id", recarga_id).execute()
        requests.post(
            f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/editMessageText",
            json={
                "chat_id": TELEGRAM_CHAT_ID,
                "message_id": message_id,
                "text": "❌ *RECARGA RECHAZADA* (No se recibió el Yape)",
                "parse_mode": "Markdown",
            },
            timeout=10,
        )
        requests.post(
            f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/answerCallbackQuery",
            json={"callback_query_id": callback_id, "text": "Recarga rechazada"},
            timeout=10,
        )

    return {"ok": True}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/process")
def start_processing(req: ProcessRequest, background_tasks: BackgroundTasks):
    if not req.codigo:
        raise HTTPException(status_code=400, detail="Falta codigo")
    background_tasks.add_task(process_video_job, req.codigo)
    return {"status": "queued", "codigo": req.codigo}
