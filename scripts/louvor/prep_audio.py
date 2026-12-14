"""Prepara o áudio do app do louvor.

Para cada música de songs.py:
  - converte o mix de cada voz para MP3 96 kbps em scripts/louvor/cache/media/<música>/<voz>.mp3
  - calcula as "ondas" (picos) de cada mix
  - detecta, pela faixa isolada, os trechos em que cada voz canta
  - acha onde cai cada tempo e cada compasso (para o metrônomo), pela faixa de playback
Grava tudo em scripts/louvor/cache/<música>.audio.json.

Uso: python3 scripts/louvor/prep_audio.py
"""
import json, os, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from songs import SONGS, KITS, APP

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CACHE = os.path.join(os.path.dirname(__file__), "cache")
# Fora do Git (o repositório é público). Daqui os MP3 vão para o Netlify Blobs com upload_media.mjs.
MEDIA = os.path.join(CACHE, "media")
PEAKS = 480

def load(path, sr=16000):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32), sr

def rms_env(x, sr, hop=0.05):
    h = int(sr * hop); n = len(x) // h
    return np.sqrt((x[: n * h].reshape(n, h) ** 2).mean(1) + 1e-12)

def peaks(x, n=PEAKS):
    b = len(x) // n
    p = np.abs(x[: b * n]).reshape(n, b).max(1)
    p = p / (np.percentile(p, 99.5) + 1e-9)
    return [int(v) for v in np.clip(p * 100, 2, 100)]

def activity(env, hop=0.05, gap=0.35, min_len=0.2):
    db = 20 * np.log10(env)
    thr = max(np.percentile(db, 95) - 28, -55)
    on = db > thr
    segs, start = [], None
    for i, v in enumerate(on):
        if v and start is None: start = i
        if not v and start is not None: segs.append([start * hop, i * hop]); start = None
    if start is not None: segs.append([start * hop, len(on) * hop])
    merged = []
    for s in segs:
        if merged and s[0] - merged[-1][1] < gap: merged[-1][1] = s[1]
        else: merged.append(s)
    return [[round(a, 2), round(b, 2)] for a, b in merged if b - a >= min_len]

def onset_env(x, sr, hop=0.01, low=False):
    h = int(sr * hop); win = 2048
    n = (len(x) - win) // h
    frames = np.lib.stride_tricks.as_strided(x, (n, win), (x.strides[0] * h, x.strides[0]))
    spec = np.abs(np.fft.rfft(frames * np.hanning(win), axis=1))
    if low: spec = spec[:, : int(150 / (sr / win))]
    spec = np.log1p(spec * 10)
    flux = np.maximum(np.diff(spec, axis=0), 0).sum(1)
    return np.concatenate([[0], flux])

def beat_grid(x, sr, bpm, meter, dur):
    hop = 0.01
    on = onset_env(x, sr, hop); low = onset_env(x, sr, hop, low=True)
    best = None
    for b in np.arange(bpm * 0.995, bpm * 1.005, bpm * 0.0005):
        period = 60 / b
        for phi in np.arange(0, period, hop):
            idx = (np.arange(phi, dur, period) / hop).astype(int)
            idx = idx[idx < len(on)]
            score = on[idx].mean()
            if best is None or score > best[0]: best = (score, b, phi)
    _, b, phi = best
    period = 60 / b
    beats = np.arange(phi, dur, period)
    idx = np.clip((beats / hop).astype(int), 0, len(low) - 1)
    down = max(range(meter), key=lambda k: low[idx[k::meter]].mean())
    first_down = beats[down]
    while first_down - meter * period >= 0: first_down -= meter * period
    return {"bpm": round(float(b), 3), "offset": round(float(first_down % period), 3),
            "downbeat": round(float(first_down), 3), "meter": meter}

def main():
    os.makedirs(CACHE, exist_ok=True)
    for song in SONGS:
        d = os.path.join(KITS, song["dir"], "Faixas Separadas")
        out_dir = os.path.join(MEDIA, song["slug"]); os.makedirs(out_dir, exist_ok=True)
        pb_path = [f for f in os.listdir(d) if f.startswith("01 Playback")][0]
        pb, sr = load(os.path.join(d, pb_path))
        dur = len(pb) / sr
        data = {"slug": song["slug"], "duration": round(dur, 2),
                "beat": beat_grid(pb, sr, song["bpm"], song["meter"], dur), "voices": {}}
        for voice, v in song["voices"].items():
            mix_path = os.path.join(APP, v["mix"])
            dst = os.path.join(out_dir, voice + ".mp3")
            if not os.path.exists(dst):
                subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mix_path, "-map_metadata", "-1",
                                "-codec:a", "libmp3lame", "-b:a", "96k", dst], check=True)
            mix, _ = load(mix_path, 8000)
            env = None
            for s in v["stems"]:
                e = rms_env(*load(os.path.join(d, s), 8000))
                env = e if env is None else np.sqrt(env[: len(e)] ** 2 + e[: len(env)] ** 2)
            data["voices"][voice] = {"audio": f"/api/louvor/audio/{song['slug']}/{voice}",
                                     "peaks": peaks(mix), "active": activity(env)}
            print(song["slug"], voice, len(data["voices"][voice]["active"]), "trechos", flush=True)
        print(song["slug"], data["beat"], flush=True)
        json.dump(data, open(os.path.join(CACHE, song["slug"] + ".audio.json"), "w"), ensure_ascii=False)

if __name__ == "__main__":
    main()
