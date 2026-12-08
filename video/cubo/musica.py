"""Genera una pista de música de fondo original (sintetizada, sin derechos de terceros).

    python cubo/musica.py 118 voces/musica.wav

Pop alegre a 104 BPM: arpegio tipo "pluck", bajo, acordes suaves, bombo, palmas y hi-hats.
Progresión I–V–vi–IV en Do mayor. Pensada para ir por debajo de la voz.
"""
import sys
import wave

import numpy as np

SR = 44100
BPM = 104
BEAT = 60 / BPM
rng = np.random.default_rng(7)


def nota(n):  # número MIDI -> Hz
    return 440.0 * 2 ** ((n - 69) / 12)


def envolvente(n, ataque, decaimiento):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(ataque, 1e-4)) * np.exp(-t * decaimiento)


def pluck(f, dur, vol):
    n = int(dur * SR); t = np.arange(n) / SR
    onda = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    return vol * onda * envolvente(n, 0.004, 7.5)


def bajo(f, dur, vol):
    n = int(dur * SR); t = np.arange(n) / SR
    onda = np.tanh(1.6 * (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)))
    return vol * onda * envolvente(n, 0.008, 3.2)


def pad(fs, dur, vol):
    n = int(dur * SR); t = np.arange(n) / SR
    onda = sum(np.sin(2 * np.pi * f * t + i) + 0.5 * np.sin(2 * np.pi * f * 1.003 * t) for i, f in enumerate(fs))
    env = np.minimum(1, t / 0.6) * np.minimum(1, (dur - t) / 0.4)
    return vol * onda / len(fs) * env


def bombo(vol):
    n = int(0.35 * SR); t = np.arange(n) / SR
    f = 50 + 90 * np.exp(-t * 30)
    return vol * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)


def palmas(vol):
    n = int(0.25 * SR); t = np.arange(n) / SR
    ruido = rng.standard_normal(n)
    ruido = np.diff(np.concatenate([[0], ruido]))  # aclara el ruido (paso alto simple)
    env = np.exp(-t * 22) * (1 + 0.6 * (np.sin(2 * np.pi * 90 * t) > 0))
    return vol * ruido * env * 0.5


def hihat(vol):
    n = int(0.06 * SR)
    ruido = np.diff(np.diff(np.concatenate([[0, 0], rng.standard_normal(n)])))
    return vol * ruido * np.exp(-np.arange(n) / SR * 70) * 0.25


def poner(pista, sonido, t, pan=0.0):
    i = int(t * SR)
    if i >= pista.shape[1]:
        return
    s = sonido[: pista.shape[1] - i]
    pista[0, i:i + len(s)] += s * (1 - max(0, pan))
    pista[1, i:i + len(s)] += s * (1 + min(0, pan))


def main():
    dur = float(sys.argv[1]) if len(sys.argv) > 1 else 118
    salida = sys.argv[2] if len(sys.argv) > 2 else "musica.wav"
    pista = np.zeros((2, int((dur + 1) * SR)))
    acordes = [(48, [60, 64, 67, 72]), (43, [59, 62, 67, 71]), (45, [60, 64, 69, 72]), (41, [60, 65, 69, 72])]  # C G Am F
    compas = 4 * BEAT
    t, k = 0.0, 0
    while t < dur:
        raiz, notas = acordes[(k // 2) % 4]
        intro = t < 4 * compas / 2          # primeros compases: sin batería
        final = t > dur - 2 * compas
        poner(pista, pad([nota(n) for n in notas], compas + 0.3, 0.10), t)
        for b in range(4):
            tb = t + b * BEAT
            poner(pista, bajo(nota(raiz), BEAT * 0.95, 0.20 if not intro else 0.1), tb)
            if not intro and not final:
                poner(pista, bombo(0.55), tb) if b in (0, 2) else poner(pista, palmas(0.22), tb)
            for c in range(2):  # arpegio en corcheas
                idx = (b * 2 + c) % 4
                f = nota(notas[[0, 2, 1, 3][idx]] + (12 if (b * 2 + c) % 8 >= 6 else 0))
                poner(pista, pluck(f, BEAT * 0.9, 0.16), tb + c * BEAT / 2, pan=[-0.3, 0.3][c])
                if not intro and not final:
                    poner(pista, hihat(0.35 if c else 0.2), tb + c * BEAT / 2 + BEAT / 4, pan=0.2)
        t += compas
        k += 1
    pista = pista[:, : int(dur * SR)]
    fade = int(2.5 * SR)
    pista[:, -fade:] *= np.linspace(1, 0, fade)
    pista[:, : int(0.5 * SR)] *= np.linspace(0, 1, int(0.5 * SR))
    pista /= np.max(np.abs(pista)) * 1.12
    datos = (pista.T * 32767).astype(np.int16)
    with wave.open(salida, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(datos.tobytes())
    print(f"Listo: {salida} ({dur:.1f} s)")


if __name__ == "__main__":
    main()
