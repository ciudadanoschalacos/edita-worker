import os
import re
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

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip()
SUPABASE_SECRET_KEY = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "").strip()
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "").strip()
PIXABAY_API_KEY = os.environ.get("PIXABAY_API_KEY", "").strip()

supabase: Client = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY) if SUPABASE_URL and SUPABASE_SECRET_KEY else None
groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None
openai_client = OpenAI(api_key=OPENAI_API_KEY) if OPENAI_API_KEY else None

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


def group_words_into_sentences(words: list[dict]) -> list[dict]:
    if not words:
        return []
    sentences = []
    cur_words = []
    for idx, w in enumerate(words):
        cur_words.append(w)
        token = w["word"].strip()
        next_gap = (words[idx + 1]["start"] - w["end"]) if idx + 1 < len(words) else 1.0
        ends_punct = bool(re.search(r"[.!?;:]$", token))
        too_long = len(cur_words) >= 14 and (next_gap > 0.25 or token.endswith(","))

        if ends_punct or next_gap > 0.42 or too_long or idx == len(words) - 1:
            sentences.append({
                "start": cur_words[0]["start"],
                "end": cur_words[-1]["end"],
                "text": " ".join(x["word"].strip() for x in cur_words),
            })
            cur_words = []
    return sentences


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


def generate_single_illustration(codigo: str, idx: int, prompt_en: str, formato: str) -> str:
    img_size = "1024x1536" if formato == "9:16" else "1536x1024"
    full_prompt = (
        f"{prompt_en}, single cohesive narrative scene, expressive flat 2D editorial vector art style "
        f"with subtle 2.5D depth shading, daylight sky blue background (#56A8F5), clean vibrant pastel colors, "
        f"crisp geometric shapes, NO blank billboards, NO empty signboards, zero charts, zero graphs, "
        f"zero raindrops drawn in the image, STRICTLY NO text, NO letters, NO numbers."
    )
    img_res = openai_client.images.generate(
        model="gpt-image-1-mini",
        prompt=full_prompt,
        size=img_size,
        quality="medium",
    )
    img_bytes = base64.b64decode(img_res.data[0].b64_json)
    storage_path = f"{codigo}/card_illus_{idx}.png"
    supabase.storage.from_("videos-editados").upload(
        storage_path, img_bytes, {"content-type": "image/png", "upsert": "true"}
    )
    return supabase.storage.from_("videos-editados").get_public_url(storage_path)


def generate_story_layered_scenes(codigo: str, words: list[dict], formato: str, style_hint: str = "") -> list[dict]:
    sentences = group_words_into_sentences(words)
    total_dur = max((w["end"] for w in words), default=25.0)

    while len(sentences) > 10:
        merged = []
        i = 0
        while i < len(sentences):
            if i + 1 < len(sentences) and len(merged) + (len(sentences) - i) > 10:
                merged.append({
                    "start": sentences[i]["start"],
                    "end": sentences[i + 1]["end"],
                    "text": f"{sentences[i]['text']} {sentences[i + 1]['text']}",
                })
                i += 2
            else:
                merged.append(sentences[i])
                i += 1
        sentences = merged

    sentences_text = "\n".join(
        f"Escena {i+1} [{s['start']:.2f}s -> {s['end']:.2f}s]: {s['text']}"
        for i, s in enumerate(sentences)
    )

    orientacion_txt = "verticales (9:16)" if formato == "9:16" else "horizontales (16:9)"
    prompt_story = (
        f"Eres un director de arte senior de documentales animados {orientacion_txt} estilo Kurzgesagt, "
        f"con el look de un explainer viral: ilustración vectorial flat 2D con volumen suave 2.5D, "
        f"paleta saturada y coherente con el tema (elige 1 color dominante, 1 secundario y 1 acento de alerta), "
        f"personajes estilizados con ojos grandes expresivos cuya emoción coincida exactamente con la escena "
        f"(preocupados o tensos en crisis/problemas, curiosos o esperanzados en soluciones).\n"
        f"{style_hint}\n"
        f"Diseña {len(sentences)} escenas que cubran TODO el video (0s a {total_dur:.1f}s), con un corte "
        f"cada 2-6 segundos y UNA idea visual por frase:\n"
        f"{sentences_text}\n\n"
        f"PASO 0 - ANALIZA EL GUION ANTES DE DISEÑAR:\n"
        f"Identifica (a) el tema y el lugar/contexto, (b) el gancho inicial, (c) las causas o pasos de la "
        f"explicación, (d) el dato de magnitud (cifras, porcentajes, comparaciones), (e) el impacto humano, "
        f"(f) el clímax (dato crítico, contradicción o promesa incumplida), (g) el cierre o pregunta final. "
        f"Reparte las escenas siguiendo ese arco: gancho -> contexto -> causa(s) -> metáfora física -> "
        f"consecuencia humana -> clímax -> alerta/futuro -> cierre con pregunta o llamado a la acción.\n\n"
        f"RECURSOS VISUALES SEGÚN EL TIPO DE FRASE (elige el que corresponda, no todos):\n"
        f"- Ubicación o geografía: vista aérea estilizada de la costa/ciudad o paisaje representativo (PROHIBIDO pedir siluetas de mapas geográficos específicos porque se deforman) + rótulo corto vía 'overlayText'.\n"
        f"- Proceso o causa-efecto invisible: corte de sección (cutaway) lateral que muestre lo oculto "
        f"(subsuelo, interior de una máquina, órgano, circuito, edificio).\n"
        f"- Concepto abstracto o sistémico: METÁFORA FÍSICA sobre una mesa de madera vacía en 'bgPrompt' y el objeto protagonista en 'heroPrompt' (ej. bandeja con balde vertiendo agua, maqueta, fichas, balanza).\n"
        f"- Magnitud o escala: medidor ('level_gauge' o 'clock') con etiqueta corta.\n"
        f"- Impacto humano: escena completa en 'bgPrompt' con 1 o 2 personajes de cuerpo entero a escala normal en la situación descrita, dejando 'heroPrompt': ''.\n"
        f"- Institución, obra o promesa: escena de obra detenida o inconclusa (excavadora parada, zanja abierta, plano arquitectónico) + cartel/panel 'billboard' con título o estado.\n"
        f"- Línea de tiempo: insignia de año o fecha ('year_badge') sobre el fondo.\n"
        f"- País, ciudad, empresa o concepto como protagonista: mascota-personaje en 'heroPrompt' (el símbolo con ojos grandes y emoción acorde a la frase) sobre fondo limpio.\n"
        f"- Advertencia: icono de peligro ('alert_icon'), rayo o cambio de color del ambiente.\n"
        f"- Pregunta final al espectador: escena familiar del tema en 'bgPrompt' con 'heroPrompt': '' y 'overlayType': 'question_mark' (NUNCA dibujes signos de interrogación dentro de bgPrompt ni heroPrompt).\n\n"
        f"ACTOR VECTORIAL ANIMADO DE REMOTION ('actorType' y 'actorMood'):\n"
        f"- Remotion renderiza un personaje SVG animado real (ojos que parpadean, boca que habla, brazos articulados) en una esquina inferior como narrador/reacción.\n"
        f"- Usa 'actorType': 'character' en 3 o 4 escenas clave (gancho inicial, impacto humano o pregunta final) cuando 'heroPrompt' esté vacío (''), para dar vida y movimiento real sin tapar el centro.\n"
        f"- Usa 'actorType': 'none' cuando haya 'heroPrompt' o cuando la escena ya tenga muchos personajes en primer plano.\n"
        f"- 'actorMood': 'curious' | 'worried' | 'alert' | 'happy' (debe coincidir con la emoción de la frase).\n\n"
        f"REGLAS DE COMPOSICIÓN:\n"
        f"1. 'bgPrompt' (INGLÉS): escenario completo, con horizonte claro en el tercio inferior y espacio libre en el tercio superior para subtítulos.\n"
        f"2. 'heroPrompt' (INGLÉS - OPCIONAL): UN ÚNICO sujeto u objeto individual aislado. DÉJALO VACÍO ('') siempre que 'bgPrompt' ya contenga la escena completa con sus personajes o edificios.\n"
        f"3. CERO DUPLICIDAD ENTRE CAPAS: jamás pongas en 'heroPrompt' un objeto o personaje que ya esté en 'bgPrompt'.\n"
        f"4. ANCLAJE Y MOVIMIENTO ('heroMotion'):\n"
        f"   - Objetos apoyados en mesa/suelo -> 'heroY': 64, 'heroScale': 0.56. Si vierte algo -> 'tilt_pour'. Si emerge o está fijo -> 'rise_from_bottom' o 'static_action'.\n"
        f"   - Objetos flotando -> 'heroY': 42, 'heroScale': 0.50, 'heroMotion': 'slide_right' o 'pulse'. Si 'heroPrompt' está vacío -> 'none'.\n"
        f"5. CONTINUIDAD: si varias frases seguidas hablan del mismo espacio, REUTILIZA exactamente el mismo 'bgPrompt' textual.\n"
        f"6. SIN TEXTO NI CARTELES VACÍOS: en 'bgPrompt' escribe siempre 'NO blank billboards, NO empty signboards, NO banners, zero text, zero letters and zero numbers'.\n"
        f"7. CLIMA: 'rain' solo si el guion menciona lluvia o tormenta; 'sun' en calor/cielo despejado; 'none' en interiores, mesas y cortes secos.\n"
        f"8. EFECTOS: 'level_gauge' | 'flood_waves' | 'clock' | 'arrows' | 'billboard' | 'year_badge' | 'alert_icon' | 'season_tag' | 'label' | 'question_mark' | 'none'.\n"
        f"9. SELLO DE IMPACTO ('stampText'): máximo 2 en todo el video, MAYÚSCULAS, máx 3 palabras, solo en clímax/incumplimiento.\n"
        f"10. SINCRONÍA: cada escena debe cubrir exactamente su frase (0s a {total_dur:.1f}s).\n\n"
        f"Devuelve SOLO un JSON válido (sin markdown) con 'scenes', lista de {len(sentences)} objetos con:\n"
        f"- 'start': float\n- 'end': float\n"
        f"- 'bgPrompt': string en INGLÉS\n- 'heroPrompt': string en INGLÉS o ''\n"
        f"- 'heroMotion': 'static_action' | 'tilt_pour' | 'drop_top' | 'slide_right' | 'pulse' | 'rise_from_bottom' | 'none'\n"
        f"- 'heroX': int 40-60\n- 'heroY': int 42-66\n- 'heroScale': float 0.48-0.58\n"
        f"- 'actorType': 'character' | 'none'\n"
        f"- 'actorMood': 'curious' | 'worried' | 'alert' | 'happy'\n"
        f"- 'weather': 'rain' | 'sun' | 'none'\n"
        f"- 'overlayType': 'level_gauge' | 'flood_waves' | 'clock' | 'arrows' | 'billboard' | 'year_badge' | 'alert_icon' | 'season_tag' | 'label' | 'question_mark' | 'none'\n"
        f"- 'overlayText': texto corto en español (máx 4 palabras) o ''\n"
        f"- 'stampText': sello o ''\n"
        f"- 'highlightWords': 1-2 palabras clave de la frase\n"
    )

    chat = openai_client.chat.completions.create(
        model="gpt-4o",
        response_format={"type": "json_object"},
        messages=[{"role": "user", "content": prompt_story}],
    )
    raw_scenes = json.loads(chat.choices[0].message.content).get("scenes", [])[:len(sentences)]
    img_size = "1024x1536" if formato == "9:16" else "1536x1024"

    stopwords = {
        "with", "from", "into", "over", "under", "clean", "bright", "flat", "vector", "style",
        "single", "small", "large", "blue", "red", "yellow", "green", "pastel", "dark", "light",
        "empty", "minimalist", "background", "scene", "view", "side", "front", "open", "full",
    }
    for sc in raw_scenes:
        bg_words = {
            w.rstrip("s") for w in re.findall(r"[a-z]{4,}", (sc.get("bgPrompt") or "").lower())
            if w not in stopwords
        }
        hero_words = {
            w.rstrip("s") for w in re.findall(r"[a-z]{4,}", (sc.get("heroPrompt") or "").lower())
            if w not in stopwords
        }
        if bg_words & hero_words:
            sc["heroPrompt"] = ""
            sc["heroMotion"] = "none"

        # Evita encimar actor animado si ya hay heroPrompt en esa escena
        if (sc.get("heroPrompt") or "").strip():
            sc["actorType"] = "none"

        # Protege interiores y mesas de efectos climáticos fuera de contexto
        bg_low = (sc.get("bgPrompt") or "").lower()
        is_indoor = any(k in bg_low for k in ("table", "desk", "interior", "room", "office", "studio", "indoor"))
        if is_indoor:
            sc["weather"] = "none"
            if sc.get("overlayType") == "flood_waves":
                sc["overlayType"] = "none"

    unique_bgs = {}
    for idx, sc in enumerate(raw_scenes):
        bg_key = (sc.get("bgPrompt") or "").strip().lower()
        if bg_key and bg_key in unique_bgs:
            sc["_reuse_from"] = unique_bgs[bg_key]
        else:
            unique_bgs[bg_key] = idx

    def _render_scene_assets(idx: int, sc: dict) -> tuple[str, str]:
        bg_style = (
            "expressive editorial flat 2D vector art style with subtle 2.5D depth shading, "
            "Kurzgesagt documentary look, rich vibrant pastel colors, crisp geometric shapes, "
            "solid clean fills, NO blank billboards, NO empty signboards, zero charts, zero graphs, "
            "zero raindrops drawn in the image, STRICTLY NO text, NO letters, NO numbers"
        )
        hero_style = (
            "single isolated 2.5D vector object with subtle soft depth shading, "
            "Kurzgesagt editorial style, clean crisp edges, vibrant pastel colors, "
            "isolated on completely transparent background with NO floor plane, NO background scenery, "
            "STRICTLY NO text, NO letters, NO numbers"
        )
        bg_url = ""
        if "_reuse_from" not in sc:
            bg_prompt = f"{sc.get('bgPrompt', 'Minimalist flat 2D vector background')}, {bg_style}"
            bg_res = openai_client.images.generate(
                model="gpt-image-1-mini",
                prompt=bg_prompt,
                size=img_size,
                quality="medium",
            )
            bg_bytes = base64.b64decode(bg_res.data[0].b64_json)
            bg_url = upload_to_supabase_safe("videos-editados", f"{codigo}/story_bg_{idx}.png", bg_bytes, "image/png")

        hero_url = ""
        hero_prompt_raw = (sc.get("heroPrompt") or "").strip()
        if hero_prompt_raw and hero_prompt_raw.lower() not in {"none", "null", "empty"}:
            hero_prompt = (
                f"Single isolated object centered with generous margin: {hero_prompt_raw}, {hero_style}"
            )
            hero_res = openai_client.images.generate(
                model="gpt-image-1-mini",
                prompt=hero_prompt,
                size="1024x1024",
                quality="medium",
                background="transparent",
                output_format="png",
            )
            hero_bytes = base64.b64decode(hero_res.data[0].b64_json)
            hero_url = upload_to_supabase_safe("videos-editados", f"{codigo}/story_hero_{idx}.png", hero_bytes, "image/png")

        return bg_url, hero_url

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(_render_scene_assets, idx, sc) for idx, sc in enumerate(raw_scenes)]
        rendered_pairs = [f.result() for f in futures]

    final_scenes = []
    for idx, sc in enumerate(raw_scenes):
        s_t = 0.0 if idx == 0 else float(sc.get("start", 0))
        next_s = float(raw_scenes[idx + 1].get("start", total_dur + 0.6)) if idx + 1 < len(raw_scenes) else total_dur + 0.7
        dur = round(max(2.2, next_s - s_t), 2)
        bg_url, hero_url = rendered_pairs[idx]
        if "_reuse_from" in sc:
            bg_url = rendered_pairs[sc["_reuse_from"]][0]

        h_motion = sc.get("heroMotion", "rise_from_bottom") if hero_url else "none"
        o_type = sc.get("overlayType", "none")
        if h_motion == "tilt_pour" and o_type == "none":
            o_type = "pour_stream"

        final_scenes.append({
            "start": round(s_t, 2),
            "duration": dur,
            "imageUrl": bg_url,
            "heroUrl": hero_url,
            "heroMotion": h_motion,
            "heroX": int(sc.get("heroX", 50)),
            "heroY": int(sc.get("heroY", 64)),
            "heroScale": float(sc.get("heroScale", 0.56)),
            "actorType": sc.get("actorType", "none") if not hero_url else "none",
            "actorMood": sc.get("actorMood", "curious"),
            "weather": sc.get("weather", "none"),
            "overlayType": o_type,
            "overlayText": sc.get("overlayText", ""),
            "stampText": sc.get("stampText", ""),
            "highlightWords": [str(w).lower() for w in (sc.get("highlightWords") or [])],
        })
    return final_scenes


def plan_editorial_scenes(
    full_text: str, words: list[dict], modalidad: str, codigo: str = "", formato: str = "9:16"
) -> tuple[list[dict], list[dict]]:
    if len(full_text.strip()) < 10 or not words:
        return [], []

    sentences = group_words_into_sentences(words)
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
            f"Incluye 'start', 'end', 'theme', 'surface', 'type', 'layout': 'split', 'title', 'subtitle', 'statValue', 'items', 'imagePrompt'.\n"
            f"2. 'clips': maximo 2 momentos donde NO haya card para ventana flotante B-roll: {{'start': float, 'duration': 2.6, 'query': '2 palabras en ingles'}}.\n"
        )

    chat = openai_client.chat.completions.create(
        model="gpt-4o-mini",
        response_format={"type": "json_object"},
        messages=[{"role": "user", "content": prompt_llm}],
    )
    parsed = json.loads(chat.choices[0].message.content)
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
                    script_chat = openai_client.chat.completions.create(
                        model="gpt-4o-mini",
                        messages=[{
                            "role": "user",
                            "content": (
                                f"Eres un guionista experto en Reels y TikToks educativos/virales. "
                                f"Toma esta idea del cliente y redacta un guion listo para narrar en espanol "
                                f"de entre 105 y 140 palabras (~45 segundos), dividido en 6 a 8 oraciones claras y directas:\n"
                                f"Idea: '{guion_texto}'\n\n"
                                f"Devuelve UNICAMENTE el texto narrado limpio con buena puntuacion (puntos y comas), sin titulos ni emojis."
                            )
                        }],
                    )
                    full_text = script_chat.choices[0].message.content.strip()
                else:
                    full_text = guion_texto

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

            if modalidad == "story_animated":
                story_scenes = generate_story_layered_scenes(codigo, words, formato)
                max_sec = max((w["end"] for w in words), default=20.0)
                props_payload = {
                    "modalidad": "story_animated",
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
            print(f"[{codigo}] GitHub Actions Remotion disparado ({modalidad}): status={gh_res.status_code}, scenes={scene_count}", flush=True)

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
