"""Arma la narración final a partir de grabaciones separadas (una por persona, o varias tomas).

    python armar_narracion.py voces/audio1.ogg voces/audio2.ogg

- Transcribe cada audio en local (faster-whisper small) y busca cada línea de GUION_ANIMADO.md
  en el audio donde mejor aparece. Si se repitió, usa la última toma completa.
- Amplía cada toma hasta la palabra pegada (para no cortar el inicio ni el final).
- Acorta los silencios internos largos, aplica las ediciones de voces/ediciones.json
  y, si el total no cabe en 2:00, acelera ligeramente el ritmo (como máximo un 8 %).
- Limpia ruido, iguala el volumen de las dos voces y exporta:
    voces/completo.wav   narración final
    voces/tiempos.json   tiempos de cada línea y cada palabra (con el texto corregido)
"""
import json
import re
import subprocess
import sys
from difflib import SequenceMatcher
from pathlib import Path

import recortar_voz as rv

AQUI = Path(__file__).resolve().parent
VOCES = AQUI / "voces"
FFMPEG = rv.FFMPEG
OBJETIVO = 111.0          # segundos máximos de narración (el video añade ~2.5 s de entrada y salida)
PAUSA_INTERNA = 0.2      # los silencios internos mayores a UMBRAL_PAUSA se reducen a esto
UMBRAL_PAUSA = 0.3
PAUSA_LINEA, PAUSA_ESCENA = 0.22, 0.42
ANTES, DESPUES = 0.07, 0.14


def transcripcion(ruta):
    cache = VOCES / f"_trans_{ruta.stem}.json"
    if cache.exists() and cache.stat().st_mtime > ruta.stat().st_mtime:
        return json.loads(cache.read_text(encoding="utf-8"))
    p = rv.transcribir(ruta)
    cache.write_text(json.dumps(p, ensure_ascii=False), encoding="utf-8")
    return p


def limpiar(ruta):
    """Quita ruido y normaliza cada grabación por separado para que las dos voces suenen parecido."""
    sal = VOCES / f"_limpio_{ruta.stem}.wav"
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(ruta), "-af",
                    "highpass=f=85,lowpass=f=11000,afftdn=nf=-28,"
                    "equalizer=f=3200:t=q:w=1.2:g=2.5,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120,"
                    "loudnorm=I=-18:TP=-2:LRA=8", "-ac", "1", "-ar", "48000", str(sal)], check=True)
    return sal


def silencios(ruta, umbral_db=-36, minimo=0.25):
    """Intervalos de silencio (inicio, fin) detectados en la señal."""
    err = subprocess.run([FFMPEG, "-hide_banner", "-i", str(ruta), "-af", f"silencedetect=noise={umbral_db}dB:d={minimo}",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    ini = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", err)]
    fin = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", err)]
    return list(zip(ini, fin))


def mapear_palabras(texto, palabras):
    """Pone los tiempos de lo transcrito sobre las palabras del texto corregido."""
    destino = texto.split()
    norm_d = [" ".join(rv.normalizar(w)) or "_" for w in destino]
    norm_o = [p["w"] for p in palabras]
    out = [None] * len(destino)
    sm = SequenceMatcher(None, norm_d, norm_o, autojunk=False)
    for op, a1, a2, b1, b2 in sm.get_opcodes():
        if op == "equal":
            for k in range(a2 - a1):
                out[a1 + k] = (palabras[b1 + k]["ini"], palabras[b1 + k]["fin"])
        elif b2 > b1 and a2 > a1:  # reemplazo: reparte el tramo
            t0, t1 = palabras[b1]["ini"], palabras[b2 - 1]["fin"]
            for k in range(a2 - a1):
                out[a1 + k] = (t0 + (t1 - t0) * k / (a2 - a1), t0 + (t1 - t0) * (k + 1) / (a2 - a1))
    # palabras sin tiempo: interpolar entre vecinas
    for k, v in enumerate(out):
        if v is None:
            prev = next((out[j][1] for j in range(k - 1, -1, -1) if out[j]), palabras[0]["ini"])
            nxt = next((out[j][0] for j in range(k + 1, len(out)) if out[j]), palabras[-1]["fin"])
            out[k] = (prev, max(prev + 0.05, nxt))
    return [{"w": w, "t0": a, "t1": b} for w, (a, b) in zip(destino, out)]


def main():
    archivos = [Path(a).resolve() for a in sys.argv[1:]]
    if not archivos:
        sys.exit(__doc__)
    guion = rv.leer_guion()
    textos = json.loads((VOCES / "textos.json").read_text(encoding="utf-8")) if (VOCES / "textos.json").exists() else {}
    ediciones = json.loads((VOCES / "ediciones.json").read_text(encoding="utf-8")) if (VOCES / "ediciones.json").exists() else {}
    fuentes = []
    for a in archivos:
        print(f"Transcribiendo {a.name}…")
        limpio = limpiar(a)
        fuentes.append({"ruta": a, "palabras": transcripcion(a), "limpio": limpio, "cursor": 0,
                        "silencios": silencios(limpio)})

    # --- encontrar cada línea en el audio donde mejor aparece (respetando el orden dentro de cada audio)
    tomas = []
    for k, linea in enumerate(guion):
        mejor = None
        for f in fuentes:
            cands = rv.candidatos(linea, f["palabras"], f["cursor"])
            if not cands:
                continue
            sig = [l for l in guion[k + 1:] if l["voz"] == linea["voz"]][:1]
            limite = len(f["palabras"])
            if sig:
                cs = [c for c in rv.candidatos(sig[0], f["palabras"], cands[0][2]) if c[0] >= rv.UMBRAL + 0.1]
                if cs:
                    limite = cs[0][1]
            validas = [c for c in cands if c[1] < limite] or cands[:1]
            c = validas[-1]
            if not mejor or c[0] > mejor[0][0] + 0.05:
                mejor = (c, f)
        if not mejor:
            print(f"FALTA línea {k + 1}: {linea['texto']}")
            tomas.append(None)
            continue
        (r, i, j), f = mejor
        P = f["palabras"]
        # ampliar hasta palabras pegadas que quedaron fuera (sin invadir otra línea)
        # (máximo 2 palabras, y nunca más allá de un signo de puntuación: ahí termina otra frase)
        fin_frase = re.compile(r"[.,;:?!]$")
        for _ in range(2):
            if i > f["cursor"] and P[i]["ini"] - P[i - 1]["fin"] < 0.45 and not fin_frase.search(P[i - 1]["orig"]):
                i -= 1
        for _ in range(3):
            if j < len(P) and P[j]["ini"] - P[j - 1]["fin"] < 0.45 and not re.search(r"[.?!]$", P[j - 1]["orig"]):
                j += 1
        f["cursor"] = j
        tomas.append({"fuente": f, "i": i, "j": j, "puntaje": r})

    # --- construir los cortes
    partes, tiempos, t = [], [], 0.0
    escena_prev = None
    for k, (linea, tm) in enumerate(zip(guion, tomas)):
        if not tm:
            continue
        P = tm["fuente"]["palabras"][tm["i"]:tm["j"]]
        quitar = ediciones.get(str(k + 1), {}).get("quitar")
        if quitar:  # elimina una frase dicha por error
            q = rv.normalizar(quitar)
            ws = [p["w"] for p in P]
            for a in range(len(ws) - len(q) + 1):
                if ws[a:a + len(q)] == q:
                    P = P[:a] + [dict(p, corte=True) if n == 0 else p for n, p in enumerate(P[a + len(q):])]
                    break
            else:
                print(f"AVISO: no encontré «{quitar}» en la línea {k + 1}")
        if escena_prev is not None:
            t += PAUSA_ESCENA if linea["escena"] != escena_prev else PAUSA_LINEA
        escena_prev = linea["escena"]
        # agrupar palabras en bloques separados por pausas largas (o por un corte de edición)
        bloques = [[P[0]]]
        for a, b in zip(P, P[1:]):
            if b["ini"] - a["fin"] > UMBRAL_PAUSA or b.get("corte"):
                bloques.append([b])
            else:
                bloques[-1].append(b)
        palabras_linea, inicio_linea, mapa = [], t, []
        for n, bl in enumerate(bloques):
            a0, a1 = max(0, bl[0]["ini"] - ANTES), bl[-1]["fin"] + DESPUES
            # quitar los silencios reales (detectados en la señal) que haya dentro del bloque
            piezas = [[a0, a1]]
            for s0, s1 in tm["fuente"]["silencios"]:
                if s1 - s0 < UMBRAL_PAUSA:
                    continue
                c0, c1 = s0 + PAUSA_INTERNA / 2, s1 - PAUSA_INTERNA / 2
                nuevas = []
                for x0, x1 in piezas:
                    if c1 <= x0 or c0 >= x1:
                        nuevas.append([x0, x1])
                        continue
                    if c0 > x0 + 0.05:
                        nuevas.append([x0, c0])
                    if c1 < x1 - 0.05:
                        nuevas.append([c1, x1])
                piezas = nuevas
            for m, (x0, x1) in enumerate(piezas):
                if n and m == 0:
                    t += PAUSA_INTERNA
                partes.append({"src": tm["fuente"]["limpio"], "a": x0, "b": x1, "t": t})
                mapa.append((x0, x1, t))
                t += x1 - x0
            palabras_linea += [{"w": p["orig"], "ini": p["ini"], "fin": p["fin"], "_w": p["w"]} for p in bl]

        def destino(x):  # tiempo de la grabación -> tiempo en la narración final
            for x0, x1, td in mapa:
                if x < x0:
                    return td
                if x <= x1:
                    return td + x - x0
            return mapa[-1][2] + mapa[-1][1] - mapa[-1][0]
        for p in palabras_linea:
            p["ini"], p["fin"] = destino(p["ini"]), destino(p["fin"])
        texto = textos.get(str(k + 1), linea["texto"])
        tiempos.append({"n": k + 1, "escena": linea["escena"], "voz": linea["voz"], "texto": texto,
                        "puntaje": round(tm["puntaje"], 2), "desde": inicio_linea + ANTES, "hasta": t - DESPUES,
                        "palabras": mapear_palabras(texto, [{"w": p["_w"], "ini": p["ini"], "fin": p["fin"]} for p in palabras_linea])})
    total = t + 0.3
    tempo = min(1.08, max(1.0, total / OBJETIVO))

    # --- mezclar
    entradas, filtros = [], []
    fuentes_idx = {}
    for p in partes:
        if p["src"] not in fuentes_idx:
            fuentes_idx[p["src"]] = len(fuentes_idx)
            entradas += ["-i", str(p["src"])]
    usos = {}
    for n, p in enumerate(partes):
        usos.setdefault(fuentes_idx[p["src"]], []).append(n)
    for idx, ns in usos.items():
        filtros.append(f"[{idx}:a]asplit={len(ns)}" + "".join(f"[s{n}]" for n in ns))
    for n, p in enumerate(partes):
        d = p["b"] - p["a"]; ms = int(round(p["t"] * 1000))
        filtros.append(f"[s{n}]atrim={p['a']:.3f}:{p['b']:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,"
                       f"afade=t=out:st={max(0, d - 0.05):.3f}:d=0.05,adelay={ms}|{ms}[c{n}]")
    filtros.append("".join(f"[c{n}]" for n in range(len(partes))) +
                   f"amix=inputs={len(partes)}:normalize=0,apad=pad_dur=0.3,atempo={tempo:.4f},"
                   "loudnorm=I=-16:TP=-1.5:LRA=7[a]")
    salida = VOCES / "completo.wav"
    (VOCES / "_filtro.txt").write_text(";\n".join(filtros), encoding="utf-8")
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", *entradas, "-/filter_complex",
                    str(VOCES / "_filtro.txt"), "-map", "[a]", "-ar", "48000", "-ac", "2", str(salida)], check=True)
    # tiempos en la escala final (tras el cambio de ritmo)
    for l in tiempos:
        l["desde"] = round(l["desde"] / tempo, 3); l["hasta"] = round(l["hasta"] / tempo, 3)
        for p in l["palabras"]:
            p["t0"] = round(p["t0"] / tempo, 3); p["t1"] = round(p["t1"] / tempo, 3)
    (VOCES / "tiempos.json").write_text(json.dumps({"duracion": round(total / tempo, 2), "ritmo": round(tempo, 3),
                                                    "lineas": tiempos}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n{'#':>2} {'Voz':7} {'Parecido':>8} {'Desde':>6} {'Hasta':>6}  Texto")
    for l in tiempos:
        print(f"{l['n']:>2} {l['voz']:7} {l['puntaje']:>8.2f} {l['desde']:>6.1f} {l['hasta']:>6.1f}  {l['texto'][:70]}")
    print(f"\nDuración: {total:.1f} s sin acelerar → {total / tempo:.1f} s con ritmo ×{tempo:.3f}")
    print(f"Listo: {salida}")


if __name__ == "__main__":
    main()
