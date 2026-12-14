"""Transcreve cada faixa isolada com o tempo de cada palavra (Whisper rodando no Mac, via mlx-whisper).

Grava scripts/louvor/cache/<música>__<voz>.asr.json. Já transcritas são puladas.
Uso: python3 scripts/louvor/asr.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from songs import SONGS, KITS

CACHE = os.path.join(os.path.dirname(__file__), "cache")
MODEL = "mlx-community/whisper-large-v3-turbo"

def main():
    import mlx_whisper
    os.makedirs(CACHE, exist_ok=True)
    for song in SONGS:
        for voice, v in song["voices"].items():
            out = os.path.join(CACHE, f"{song['slug']}__{voice}.asr.json")
            if os.path.exists(out):
                continue
            path = os.path.join(KITS, song["dir"], "Faixas Separadas", v["stems"][0])
            r = mlx_whisper.transcribe(path, path_or_hf_repo=MODEL, language="pt",
                                       word_timestamps=True, condition_on_previous_text=False)
            words = [{"w": w["word"].strip(), "s": round(w["start"], 2), "e": round(w["end"], 2)}
                     for seg in r["segments"] for w in seg.get("words", [])]
            json.dump({"words": words}, open(out, "w"), ensure_ascii=False)
            print("transcrito", song["slug"], voice, len(words), "palavras", flush=True)

if __name__ == "__main__":
    main()
