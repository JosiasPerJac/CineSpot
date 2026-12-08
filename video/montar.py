"""Monta el video de CineSpot a partir de guion.json.

    python montar.py                 # borrador con subtítulos, sin voz
    python montar.py --final         # usa voces/completo.* (una sola grabación) o voces/escenaN.*
    python montar.py --sin-subtitulos

Si hay audio de una escena y dura más que sus imágenes, la última toma de esa
escena se alarga (congelando el último cuadro) para que la voz quepa completa.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg

AQUI = Path(__file__).resolve().parent
BUILD = AQUI / "build"
VOCES = AQUI / "voces"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
FPS = 30
FUNDIDO = 0.35          # duración de cada transición entre tomas (s)
MARGEN_VOZ = 0.5        # silencio al inicio de cada escena antes de hablar (s)
PALABRAS_POR_SEG = 2.6  # ritmo natural de lectura en español

FINAL = "--final" in sys.argv
SUBTITULOS = "--sin-subtitulos" not in sys.argv


def ffmpeg(*args):
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", *map(str, args)], check=True)


def duracion_audio(ruta):
    out = subprocess.run([FFMPEG, "-hide_banner", "-i", str(ruta)], capture_output=True, text=True).stderr
    h, m, s = re.search(r"Duration: (\d+):(\d+):([\d.]+)", out).groups()
    return int(h) * 3600 + int(m) * 60 + float(s)


def audio_de_escena(n):
    for ext in ("m4a", "mp3", "wav", "ogg", "opus", "aac", "webm"):
        ruta = VOCES / f"escena{n}.{ext}"
        if ruta.exists():
            return ruta
    return None


def audio_completo():
    """Una sola grabación de todo el guion: se le quita el silencio inicial para sincronizarla."""
    for ruta in sorted(VOCES.glob("completo.*")):
        limpio = BUILD / "voz_completa.wav"
        BUILD.mkdir(exist_ok=True)
        ffmpeg("-i", ruta, "-af", "silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.05",
               "-ar", "48000", limpio)
        return limpio
    return None


def duracion_lista(lista):
    return sum(float(l.split()[1]) for l in lista.read_text().splitlines() if l.startswith("duration"))


def preparar_toma(clip, destino, extra):
    """Convierte una toma a MP4 1080p30. `extra` congela el último cuadro esos segundos."""
    pad = f",tpad=stop_mode=clone:stop_duration={extra:.3f}" if extra > 0 else ""
    vf = f"fps={FPS},scale=1920:1080:flags=lanczos,setsar=1"
    if "escena" in clip:
        entrada = ["-framerate", FPS, "-i", BUILD / "escenas" / clip["escena"] / "f%05d.jpg"]
        dur = clip["duracion"]
    else:
        lista = BUILD / "segmentos" / clip["segmento"] / "lista.txt"
        entrada = ["-f", "concat", "-safe", "0", "-i", lista]
        total = duracion_lista(lista)
        desde, hasta = clip.get("desde", 0), clip.get("hasta", total)
        vf += f",trim=start={desde}:end={hasta},setpts=PTS-STARTPTS"
        dur = hasta - desde
    ffmpeg(*entrada, "-vf", vf + pad + ",format=yuv420p", "-r", FPS,
           "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-an", destino)
    return dur + extra


def trozos(texto, max_palabras=15):
    """Divide una línea en subtítulos cortos, por frases y luego por longitud."""
    frases = re.split(r"(?<=[.:;?!])\s+", texto)
    salida = []
    for f in frases:
        palabras = f.split()
        while len(palabras) > max_palabras:
            corte = max_palabras
            for i in range(max_palabras, max_palabras // 2, -1):  # cortar tras una coma si se puede
                if palabras[i - 1].endswith(","):
                    corte = i
                    break
            salida.append(" ".join(palabras[:corte]))
            palabras = palabras[corte:]
        if palabras:
            salida.append(" ".join(palabras))
    return salida


def tc(seg, srt=False):
    m, s = divmod(seg, 60)
    if srt:
        return f"00:{int(m):02d}:{int(s):02d},{int(round((s % 1) * 1000)) % 1000:03d}"
    return f"{int(m)}:{s:04.1f}"


def main():
    guion = json.loads((AQUI / "guion.json").read_text(encoding="utf-8"))
    clips_dir = BUILD / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)

    completo = audio_completo() if FINAL else None
    dur_completo = duracion_audio(completo) if completo else None
    if completo:
        print(f"Voz completa: {dur_completo:.1f} s (sin el silencio inicial)")

    tomas, escenas = [], []
    t = 0.0
    for k, esc in enumerate(guion["escenas"]):
        n = esc["id"]
        palabras = sum(len(l[1].split()) for l in esc["lineas"])
        voz = audio_de_escena(n) if FINAL and not completo else None
        dur_voz = duracion_audio(voz) if voz else None
        base = []
        for clip in esc["clips"]:
            if "escena" in clip:
                base.append(clip["duracion"])
            else:
                lista = BUILD / "segmentos" / clip["segmento"] / "lista.txt"
                base.append(clip.get("hasta", duracion_lista(lista)) - clip.get("desde", 0))
        visible = sum(base) - FUNDIDO * (len(base) - 1)
        necesario = (dur_voz + MARGEN_VOZ + 0.4) if dur_voz else 0
        inicio = t
        if completo and k == len(guion["escenas"]) - 1:
            # Si la grabación completa dura más que el video, se alarga el cierre.
            necesario = MARGEN_VOZ + dur_completo + 0.8 - inicio
        extra = max(0.0, necesario - visible)
        for i, clip in enumerate(esc["clips"]):
            destino = clips_dir / f"e{n}_{i}.mp4"
            dur = preparar_toma(clip, destino, extra if i == len(esc["clips"]) - 1 else 0)
            tomas.append((destino, dur))
        dur_escena = visible + extra
        fin = inicio + dur_escena
        t = fin - FUNDIDO  # la escena siguiente empieza durante el fundido
        escenas.append({**esc, "inicio": inicio, "fin": fin, "palabras": palabras,
                        "voz": voz, "dur_voz": dur_voz})
        print(f"Escena {n}: {tc(inicio)}–{tc(fin)} ({dur_escena:.1f} s)"
              + (f" · voz {dur_voz:.1f} s" if dur_voz else f" · ~{palabras / PALABRAS_POR_SEG:.0f} s de voz estimados"))

    # --- Subtítulos: repartidos según el número de palabras dentro de cada escena.
    subs = []
    for esc in escenas:
        piezas = [(guion["voces"][v], p) for v, linea in esc["lineas"] for p in trozos(linea)]
        a = esc["inicio"] + MARGEN_VOZ
        b = (a + esc["dur_voz"]) if esc["dur_voz"] else (esc["fin"] - 0.4)
        total = sum(len(p.split()) for _, p in piezas)
        cursor = a
        for voz, p in piezas:
            d = (b - a) * len(p.split()) / total
            subs.append({"voz": voz, "texto": p, "inicio": cursor, "fin": cursor + d - 0.08})
            cursor += d
    sub_dir = BUILD / "subtitulos"
    sub_dir.mkdir(parents=True, exist_ok=True)
    (sub_dir / "trozos.json").write_text(json.dumps(subs, ensure_ascii=False, indent=1), encoding="utf-8")
    if SUBTITULOS:
        subprocess.run(["node", str(AQUI / "render_escenas.mjs"), "--solo-subtitulos"], check=True, cwd=AQUI, shell=True)
    srt = "\n".join(f"{i + 1}\n{tc(s['inicio'], True)} --> {tc(s['fin'], True)}\n{s['texto']}\n"
                    for i, s in enumerate(subs))
    (BUILD / "subtitulos.srt").write_text(srt, encoding="utf-8")

    # --- Unir tomas con fundidos, superponer subtítulos y agregar audio.
    entradas, filtros = [], []
    for ruta, _ in tomas:
        entradas += ["-i", ruta]
    etiqueta, acumulado = "[0:v]", tomas[0][1]
    for i in range(1, len(tomas)):
        sal = f"[x{i}]"
        filtros.append(f"{etiqueta}[{i}:v]xfade=transition=fade:duration={FUNDIDO}:offset={acumulado - FUNDIDO:.3f}{sal}")
        etiqueta, acumulado = sal, acumulado + tomas[i][1] - FUNDIDO
    total = acumulado
    filtros.append(f"{etiqueta}fade=t=in:st=0:d=0.5,fade=t=out:st={total - 0.8:.3f}:d=0.8[base]")
    etiqueta = "[base]"
    idx = len(tomas)
    if SUBTITULOS:
        for k, s in enumerate(subs):
            entradas += ["-i", sub_dir / f"{k:02d}.png"]
            sal = f"[s{k}]"
            filtros.append(f"{etiqueta}[{idx}:v]overlay=x=(W-w)/2:y=H-h-40:"
                           f"enable='between(t,{s['inicio']:.2f},{s['fin']:.2f})'{sal}")
            etiqueta = sal
            idx += 1
    filtros.append(f"{etiqueta}format=yuv420p[v]")

    voces = [e for e in escenas if e["voz"]]
    if completo:
        entradas += ["-i", completo]
        ms = int(MARGEN_VOZ * 1000)
        filtros.append(f"[{idx}:a]adelay={ms}|{ms},apad,atrim=0:{total:.3f},loudnorm=I=-16:TP=-1.5[a]")
        audio = ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"]
    elif voces:
        mezcla = []
        for e in voces:
            entradas += ["-i", e["voz"]]
            ms = int((e["inicio"] + MARGEN_VOZ) * 1000)
            filtros.append(f"[{idx}:a]aresample=48000,adelay={ms}|{ms}[a{idx}]")
            mezcla.append(f"[a{idx}]")
            idx += 1
        filtros.append(f"{''.join(mezcla)}amix=inputs={len(mezcla)}:normalize=0,"
                       f"apad,atrim=0:{total:.3f},loudnorm=I=-16:TP=-1.5[a]")
        audio = ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"]
    else:
        entradas += ["-f", "lavfi", "-t", f"{total:.3f}", "-i", "anullsrc=r=48000:cl=stereo"]
        audio = ["-map", f"{idx}:a", "-c:a", "aac", "-b:a", "128k"]

    nombre = "CineSpot_final.mp4" if FINAL else "CineSpot_borrador.mp4"
    salida = BUILD / nombre
    (BUILD / "filtro.txt").write_text(";\n".join(filtros), encoding="utf-8")
    ffmpeg(*entradas, "-/filter_complex", BUILD / "filtro.txt", "-map", "[v]", *audio,
           "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-r", FPS, "-movflags", "+faststart",
           "-t", f"{total:.3f}", salida)

    # --- Guion con tiempos.
    lineas = [f"# Guion del video · CineSpot\n",
              f"Duración total: **{tc(total)}** (máximo permitido 2:00). "
              f"Voz A = {guion['voces']['A']} · Voz B = {guion['voces']['B']}.\n",
              "**Cómo grabar (una sola toma):** pongan `CineSpot_borrador.mp4` en pantalla, sin sonido; "
              "los subtítulos indican quién habla y cuándo. Empiecen a grabar, denle play y lean siguiendo "
              "los subtítulos. No hablen antes de la primera línea: el montaje sincroniza quitando el "
              "silencio del inicio. Guarden el audio como `voces/completo.m4a` (o .mp3 / .wav).\n",
              "Si se equivocan, repitan la toma completa: dura menos de 2 minutos.\n"]
    for e in escenas:
        disp = e["fin"] - e["inicio"] - MARGEN_VOZ - 0.4
        lineas.append(f"\n## Escena {e['id']} · {e['titulo']}  \n`{tc(e['inicio'])} – {tc(e['fin'])}` · "
                      f"tiempo disponible ≈ {disp:.0f} s · lectura estimada ≈ {e['palabras'] / PALABRAS_POR_SEG:.0f} s\n")
        for v, linea in e["lineas"]:
            lineas.append(f"- **{v} ({guion['voces'][v]}):** {linea}")
    (AQUI / "GUION.md").write_text("\n".join(lineas) + "\n", encoding="utf-8")
    print(f"\nListo: {salida} ({tc(total)})")


if __name__ == "__main__":
    main()
