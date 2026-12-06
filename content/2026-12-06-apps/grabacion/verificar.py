"""Revisa un mp4 terminado contra la lista de eventos con que se armó.

    python3 verificar.py video.mp4 eventos.json carpeta-de-tiras

- Formato: 1080×1920, 30 fps, entre 15 y 45 s, con audio que no está en silencio.
- Cuadro por cuadro: cada frase (y cada cambio de escena) tiene que aparecer
  justo en su cuadro: la franja del subtítulo cambia entre el cuadro n-1 y el n,
  y no antes. El cierre: la pantalla blanca empieza a entrar en su cuadro.
- Audio (del mp4 ya codificado): el ataque de cada click/tick/chime y el punto
  más fuerte de cada whoosh, comparados con su cuadro. Se acepta hasta 1 cuadro (33 ms).
- Guarda una tira de 5 cuadros (n-2 … n+2) alrededor de cada cambio de escena y del cierre.
"""
import json
import pathlib
import subprocess
import sys

import numpy as np
from PIL import Image

FPS = 30
SR = 48000
W, H = 1080, 1920
SUB = (90, 1150, 890, 1370)  # franja del subtítulo (x0, y0, x1, y1)


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "stream=codec_type,width,height,r_frame_rate:format=duration",
                          "-of", "json", path], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def frames(path, scale=4):
    w, h = W // scale, H // scale
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={w}:{h}", "-f", "rawvideo",
                          "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.float32), scale


def audio(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def main(video, eventos, tiras):
    spec = json.load(open(eventos))
    tiras = pathlib.Path(tiras)
    tiras.mkdir(parents=True, exist_ok=True)
    problemas = []

    info = probe(video)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    a = [s for s in info["streams"] if s["codec_type"] == "audio"]
    dur = float(info["format"]["duration"])
    print(f"{pathlib.Path(video).name}: {v['width']}x{v['height']} {v['r_frame_rate']} fps, {dur:.2f} s, audio: {'sí' if a else 'NO'}")
    if (v["width"], v["height"]) != (W, H):
        problemas.append("no es 1080x1920")
    if v["r_frame_rate"] != "30/1":
        problemas.append("no es 30 fps")
    if not 15 <= dur <= 45:
        problemas.append(f"dura {dur:.2f} s")
    if not a:
        problemas.append("sin audio")

    fr, sc = frames(video)
    x0, y0, x1, y1 = (c // sc for c in SUB)
    band = fr[:, y0:y1, x0:x1]
    diff = np.r_[0, np.abs(np.diff(band, axis=0)).mean(axis=(1, 2))]
    brillo = fr.mean(axis=(1, 2))

    print("\nCuadro por cuadro (cambio en la franja del subtítulo):")
    for c in spec["cues"]:
        n = round(c["t"] * FPS)
        if c["kind"] == "cta":
            ok = brillo[n] > brillo[n - 1] + 0.5 and abs(brillo[n - 1] - brillo[n - 2]) < 3
            print(f"  {c['t']:6.2f} s  cuadro {n:4d}  CTA      brillo {brillo[n-2]:.0f} → {brillo[n-1]:.0f} → {brillo[n]:.0f} → {brillo[n+3]:.0f}  {'OK' if ok else 'REVISAR'}")
        elif n == 0:
            ok = band[0].std() > 10
            print(f"  {c['t']:6.2f} s  cuadro    0  portada  frase visible desde el primer cuadro  {'OK' if ok else 'REVISAR'}  «{c['text']}»")
        else:
            antes = diff[max(1, n - 3):n].max()
            # En un cambio de escena la tarjeta que sale también mueve la franja en los
            # cuadros de antes; lo que se pide es que el salto más grande sea el del cuadro n.
            ok = diff[n] > 4 and diff[n] > (1.5 if c["kind"] == "escena" else 2.5) * antes
            print(f"  {c['t']:6.2f} s  cuadro {n:4d}  {c['kind']:7s}  cambio {diff[n]:5.1f} (antes {antes:4.1f})  {'OK' if ok else 'REVISAR'}  «{c['text']}»")
        if not ok:
            problemas.append(f"cuadro {n}: «{c['text']}»")

    # Tiras alrededor de cada cambio de escena y del cierre, a tamaño real reducido.
    cambios = [c for c in spec["cues"] if c["kind"] in ("escena", "cta") and c["t"] > 0]
    for c in cambios:
        n = round(c["t"] * FPS)
        out = tiras / f"{pathlib.Path(video).stem}-cuadro-{n:04d}.png"
        sel = "+".join(f"eq(n\\,{k})" for k in range(n - 2, n + 3))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", video, "-vf",
                        f"select='{sel}',scale=270:480,drawtext=text='%{{n}}':x=10:y=10:fontsize=28:fontcolor=yellow:box=1:boxcolor=black,tile=5x1",
                        "-frames:v", "1", "-fps_mode", "passthrough", str(out)], check=True)

    print("\nAudio (mp4 codificado):")
    au = audio(video)
    if np.abs(au).max() < 1e-3:
        problemas.append("el audio está en silencio")
    win = int(0.002 * SR)
    env = np.sqrt(np.convolve(au ** 2, np.ones(win) / win, mode="same"))
    peor = 0.0
    for e in spec["eventos"]:
        t = e["t"]
        i = int(t * SR)
        if e["tipo"] == "whoosh":
            lo, hi = int((t - 0.2) * SR), int((t + 0.12) * SR)
            medido = (lo + int(np.argmax(env[lo:hi]))) / SR
        else:
            lo, hi = max(0, i - int(0.06 * SR)), i + int(0.06 * SR)
            seg = env[lo:hi]
            umbral = 0.25 * seg.max()
            medido = (lo + int(np.argmax(seg > umbral))) / SR
        d = (medido - t) * 1000
        peor = max(peor, abs(d))
        ok = abs(d) <= 1000 / FPS
        if not ok:
            problemas.append(f"{e['tipo']} a {t:.2f} s se oye a {medido:.3f} s")
        print(f"  {t:6.2f} s  {e['tipo']:6s} se oye a {medido:7.3f} s  ({d:+5.0f} ms)  {'OK' if ok else 'REVISAR'}")
    print(f"\nDesfase máximo audio/cuadro: {peor:.0f} ms (tolerancia {1000 / FPS:.0f} ms)")
    print("RESULTADO:", "OK" if not problemas else "PROBLEMAS: " + "; ".join(problemas))
    return 0 if not problemas else 1


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:4]))
