"""Recorta una grabación larga de la narración según GUION_ANIMADO.md.

    python recortar_voz.py voces/crudo.m4a            (salida en voces/)
    python recortar_voz.py prueba.wav otra/carpeta     (salida en otra carpeta)

1. Transcribe el audio en local (faster-whisper, modelo small, español) con tiempos por palabra.
2. Busca cada línea del guion en orden. Si una línea se dijo varias veces, se queda con la
   última toma completa antes de que empiece la línea siguiente.
3. Une las tomas elegidas con pausas cortas, quita ruido de fondo y normaliza el volumen.

Salida:
    voces/completo.wav        narración limpia, lista para el video
    voces/tiempos.json        dónde empieza y termina cada línea y cada palabra (para la animación)
    voces/transcripcion.txt   lo que entendió el reconocimiento de voz, para revisar
"""
import json
import re
import subprocess
import sys
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

import imageio_ffmpeg

AQUI = Path(__file__).resolve().parent
VOCES = AQUI / "voces"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
PAUSA_LINEA = 0.28     # silencio entre líneas de la misma escena (s)
PAUSA_ESCENA = 0.55    # silencio entre escenas (s)
MARGEN_ANTES, MARGEN_DESPUES = 0.10, 0.22
UMBRAL = 0.55          # parecido mínimo entre lo dicho y el guion


def normalizar(texto):
    t = unicodedata.normalize("NFD", texto.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    t = t.replace("threading.lock", "threading lock")
    return re.findall(r"[a-z0-9ñ]+", t)


def leer_guion():
    texto = (AQUI / "GUION_ANIMADO.md").read_text(encoding="utf-8").split("## Hoja de Josias")[0]
    lineas, escena = [], 0
    for fila in texto.splitlines():
        m = re.match(r"## (\d+) ·", fila)
        if m:
            escena = int(m.group(1))
        m = re.match(r".*\*\*(JOSIAS|JORGE):\*\* (.+)", fila)
        if m:
            limpio = re.sub(r"\*\(pausa\)\*", "", m.group(2)).replace("*", "").strip()
            lineas.append({"escena": escena, "voz": m.group(1).capitalize(), "texto": limpio,
                           "palabras": normalizar(limpio)})
    return lineas


def transcribir(ruta):
    from faster_whisper import WhisperModel
    modelo = WhisperModel("small", device="cpu", compute_type="int8")
    pista = " ".join(l["texto"] for l in leer_guion())[:800]
    import numpy as np  # el audio se decodifica con ffmpeg (16 kHz mono) en lugar de PyAV
    crudo = subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-i", str(ruta), "-f", "s16le",
                            "-ac", "1", "-ar", "16000", "-"], capture_output=True, check=True).stdout
    audio = np.frombuffer(crudo, np.int16).astype(np.float32) / 32768.0
    segmentos, _ = modelo.transcribe(audio, language="es", word_timestamps=True, vad_filter=True,
                                    initial_prompt=pista, beam_size=5)
    palabras = []
    for s in segmentos:
        for w in s.words or []:
            for n in normalizar(w.word):
                palabras.append({"w": n, "orig": w.word.strip(), "ini": w.start, "fin": w.end})
    return palabras


def candidatos(linea, palabras, desde):
    """Ventanas de la transcripción que se parecen a la línea, sin solaparse (mejor puntaje primero)."""
    objetivo, n = linea["palabras"], len(linea["palabras"])
    vistos = []
    for i in range(desde, len(palabras)):
        mejor = None
        for largo in range(max(1, int(n * 0.6)), int(n * 1.4) + 2):
            ventana = [p["w"] for p in palabras[i:i + largo]]
            if not ventana:
                break
            r = SequenceMatcher(None, objetivo, ventana, autojunk=False).ratio()
            if not mejor or r > mejor[0]:
                mejor = (r, i, i + len(ventana))
        if mejor and mejor[0] >= UMBRAL:
            vistos.append(mejor)
    elegidos = []
    for c in sorted(vistos, reverse=True):
        if all(c[2] <= e[1] or c[1] >= e[2] for e in elegidos):
            elegidos.append(c)
    return sorted(elegidos, key=lambda c: c[1])


def alinear(lineas, palabras):
    cursor = 0
    for k, linea in enumerate(lineas):
        cands = candidatos(linea, palabras, cursor)
        if not cands:
            linea["toma"] = None
            continue
        # la toma válida es la última antes de que empiece la línea siguiente
        limite = len(palabras)
        if k + 1 < len(lineas):
            sig = [c for c in candidatos(lineas[k + 1], palabras, cands[0][2]) if c[0] >= UMBRAL + 0.1]
            if sig:
                limite = sig[0][1]
        validas = [c for c in cands if c[1] < limite] or cands[:1]
        r, i, j = validas[-1]
        linea["toma"] = {"puntaje": round(r, 2), "i": i, "j": j, "tomas": len(validas),
                         "ini": palabras[i]["ini"], "fin": palabras[j - 1]["fin"]}
        cursor = j
    return lineas


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    global VOCES
    crudo = Path(sys.argv[1]).resolve()
    if len(sys.argv) > 2:
        VOCES = Path(sys.argv[2]).resolve()
    VOCES.mkdir(parents=True, exist_ok=True)
    wav = VOCES / "_crudo.wav"
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", crudo, "-ac", "1", "-ar", "48000", wav], check=True)
    print("Transcribiendo (puede tardar un par de minutos)…")
    palabras = transcribir(wav)
    (VOCES / "transcripcion.txt").write_text(
        "\n".join(f"{p['ini']:7.2f}  {p['orig']}" for p in palabras), encoding="utf-8")
    lineas = alinear(leer_guion(), palabras)

    # --- construir el audio final
    partes, filtros, t, tiempos, faltan = [], [], 0.0, [], []
    escena_previa = None
    for k, l in enumerate(lineas):
        if not l["toma"]:
            faltan.append(l)
            continue
        if escena_previa is not None:
            t += PAUSA_ESCENA if l["escena"] != escena_previa else PAUSA_LINEA
        escena_previa = l["escena"]
        a = max(0.0, l["toma"]["ini"] - MARGEN_ANTES)
        b = l["toma"]["fin"] + MARGEN_DESPUES
        idx = len(partes) // 2
        partes += ["-i", wav]
        ms = int(round(t * 1000))
        filtros.append(f"[{idx}:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.03,"
                       f"afade=t=out:st={b - a - 0.06:.3f}:d=0.06,adelay={ms}|{ms}[p{idx}]")
        desplaz = t - a
        tiempos.append({
            "escena": l["escena"], "voz": l["voz"], "texto": l["texto"],
            "desde": round(t + MARGEN_ANTES, 3), "hasta": round(t + (b - a) - MARGEN_DESPUES, 3),
            "palabras": [{"w": p["orig"], "t0": round(p["ini"] + desplaz, 3), "t1": round(p["fin"] + desplaz, 3)}
                         for p in palabras[l["toma"]["i"]:l["toma"]["j"]]],
        })
        t += b - a
    if not tiempos:
        sys.exit("No encontré ninguna línea del guion en el audio. Revisen voces/transcripcion.txt.")
    entradas = "".join(f"[p{i}]" for i in range(len(tiempos)))
    filtros.append(f"{entradas}amix=inputs={len(tiempos)}:normalize=0,highpass=f=80,afftdn=nf=-25,"
                   f"loudnorm=I=-16:TP=-1.5:LRA=9,apad=pad_dur=0.3[a]")
    salida = VOCES / "completo.wav"
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", *map(str, partes),
                    "-filter_complex", ";".join(filtros), "-map", "[a]", "-ar", "48000", str(salida)], check=True)
    (VOCES / "tiempos.json").write_text(json.dumps({"duracion": round(t + 0.3, 2), "lineas": tiempos},
                                                    ensure_ascii=False, indent=1), encoding="utf-8")
    wav.unlink(missing_ok=True)

    # --- informe
    print(f"\n{'#':>2} {'Voz':7} {'Esc':>3} {'Parecido':>8} {'Tomas':>5}  Línea")
    for k, l in enumerate(lineas, 1):
        tm = l["toma"]
        estado = f"{tm['puntaje']:>8.2f} {tm['tomas']:>5}" if tm else f"{'FALTA':>8} {'-':>5}"
        print(f"{k:>2} {l['voz']:7} {l['escena']:>3} {estado}  {l['texto'][:60]}")
    print(f"\nDuración de la narración: {t:.1f} s")
    if t > 115:
        print("ATENCIÓN: con la animación pasaría de 2:00. Hay que leer más rápido o recortar texto.")
    for l in faltan:
        print(f"FALTA: ({l['voz']}) {l['texto']}")
    print(f"Listo: {salida}")


if __name__ == "__main__":
    main()
