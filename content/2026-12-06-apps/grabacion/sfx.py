"""Efectos de interfaz (sin música) en el segundo exacto de cada evento.

    python3 sfx.py eventos.json salida.wav

eventos.json: {"duracion": s, "eventos": [{"t": s, "tipo": "click|tick|whoosh|chime"}]}
`t` es el instante en que el efecto se oye: el ataque del click y del tick, el
punto más fuerte del whoosh y la primera nota del chime. Todo se sintetiza aquí
(ruido y senos), así no hay muestras con derechos.
"""
import json
import sys
import wave

import numpy as np

SR = 48000
rng = np.random.default_rng(7)


def env(n, attack, decay):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-t / decay)


def click():
    n = int(0.05 * SR)
    t = np.arange(n) / SR
    s = 0.6 * np.sin(2 * np.pi * 1900 * t) * env(n, 0.0008, 0.010)
    s += 0.35 * rng.standard_normal(n) * env(n, 0.0003, 0.004)
    return s, 0.0


def tick():
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    f = 1150 - 450 * (t / t[-1])
    s = 0.55 * np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.025)
    return s, 0.0


def whoosh():
    n = int(0.42 * SR)
    t = np.arange(n) / SR
    peak = 0.26
    shape = np.where(t < peak, (t / peak) ** 2, np.exp(-(t - peak) / 0.05))
    noise = rng.standard_normal(n)
    # Paso bajo que sube con el barrido: suena a "fff" que pasa.
    out = np.zeros(n)
    y = 0.0
    for i in range(n):
        a = 0.02 + 0.25 * min(1.0, t[i] / peak)
        y += a * (noise[i] - y)
        out[i] = y
    out = out / (np.abs(out).max() + 1e-9)
    return 0.55 * out * shape, peak


def chime():
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for start, f in ((0.0, 880.0), (0.11, 1318.5)):
        m = t >= start
        tt = t[m] - start
        s[m] += 0.32 * (np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt / 0.22) * np.clip(tt / 0.003, 0, 1)
    return s, 0.0


SONIDOS = {"click": click, "tick": tick, "whoosh": whoosh, "chime": chime}


def main(spec_path, out):
    spec = json.load(open(spec_path))
    total = int(round(spec["duracion"] * SR))
    pista = np.zeros(total)
    for ev in spec["eventos"]:
        s, offset = SONIDOS[ev["tipo"]]()
        i0 = int(round((ev["t"] - offset) * SR))
        a, b = max(0, i0), min(total, i0 + len(s))
        if b > a:
            pista[a:b] += s[a - i0:b - i0] * ev.get("gain", 1.0)
    pico = np.abs(pista).max()
    if pico > 0:
        pista *= 10 ** (-1.5 / 20) / pico
    data = (np.stack([pista, pista], 1) * 32767).astype(np.int16)
    with wave.open(out, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


if __name__ == "__main__":
    main(*sys.argv[1:3])
