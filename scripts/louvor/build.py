"""Monta os dados finais de cada música do app do louvor.

Junta:
  - scripts/louvor/letras/<música>.txt          (letra, quem canta, contracantos)
  - scripts/louvor/cache/<música>.audio.json     (prep_audio.py: ondas, trechos de cada voz, batida)
  - scripts/louvor/cache/<música>__<voz>.asr.json (asr.py: tempo de cada palavra)
e grava src/data/louvor/<música>.json e src/data/louvor/index.json.

Uso: python3 scripts/louvor/build.py
Para músicas novas, rode antes prep_audio.py e asr.py.
"""
import difflib, json, os, re, sys, unicodedata
sys.path.insert(0, os.path.dirname(__file__))
from songs import SONGS

HERE = os.path.dirname(__file__)
CACHE = os.path.join(HERE, "cache")
OUT = os.path.abspath(os.path.join(HERE, "..", "..", "src", "data", "louvor"))
# Ordem de preferência da faixa usada para achar o tempo de uma linha cantada por várias vozes.
SOURCE_PRIORITY = ["melodia-masculina", "melodia-feminina", "soprano", "contralto", "baritono"]
WORD_SEC = 0.45  # duração média de uma palavra quando não há nenhuma referência
MAX_JUMP = 45.0  # uma linha não casa a mais que isso (s) depois de onde a música está


def norm(w):
    w = unicodedata.normalize("NFD", w.lower())
    w = "".join(c for c in w if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", w)


def parse_lyrics(path):
    lines, section, singers = [], None, []
    for raw in open(path, encoding="utf-8"):
        s = raw.strip()
        if not s or s.startswith("# ") or s == "#":
            continue
        if s.startswith("## "):
            section = s[3:].strip()
            continue
        if s.startswith("@"):
            singers = [v.strip() for v in s[1:].split(",") if v.strip()]
            continue
        only = s.startswith("!")
        text = s[1:].strip() if only else s
        lines.append({"section": section, "singers": singers, "only": only,
                      "words": text.split()})
        section = None
    return lines


def fuzzy(tok, tokens):
    """Troca a palavra transcrita pela da letra quando são quase iguais ("emmanuel" -> "emanuel")."""
    if tok in tokens or len(tok) < 4:
        return tok
    best = max(tokens, key=lambda t: difflib.SequenceMatcher(None, tok, t).ratio())
    return best if difflib.SequenceMatcher(None, tok, best).ratio() >= 0.75 else tok


def match_line(tokens, asr, start_idx):
    """Acha a primeira ocorrência plausível da linha na transcrição, a partir de start_idx.
    Devolve (índices da linha -> índice na transcrição, último índice usado) ou (None, None)."""
    n = len(tokens)
    if not any(len(t) >= 3 for t in tokens):
        return None, None  # só vocalização ("Ô-ô-ô"): não dá para casar com segurança
    window = asr[start_idx: start_idx + n * 3 + 25]
    if window:
        limit = window[0]["s"] + MAX_JUMP
        window = [w for w in window if w["s"] <= limit]
    at = [fuzzy(norm(w["w"]), tokens) for w in window]
    best = None
    heads = set(t for t in tokens[: min(3, n)] if t)
    for i in range(len(at)):
        if at[i] not in heads:
            continue
        sm = difflib.SequenceMatcher(None, tokens, at[i: i + n + 3], autojunk=False)
        pairs = {}
        for a, b, size in sm.get_matching_blocks():
            for k in range(size):
                pairs[a + k] = start_idx + i + b + k
        m = len(pairs)
        if m >= max(1, 0.6 * n):
            return pairs, max(pairs.values())
        if m >= max(1, 0.34 * n) and (best is None or m > best[0]):
            best = (m, pairs)
    if best:
        return best[1], max(best[1].values())
    return None, None


def fill_line(words, anchors, lo, hi):
    """anchors: {índice da palavra: (início, fim)}. Preenche as palavras sem tempo."""
    n = len(words)
    times = [None] * n
    for i, t in anchors.items():
        times[i] = list(t)
    known = sorted(anchors)
    if not known:
        return None
    first, last = known[0], known[-1]
    if first:  # antes da primeira âncora: espalha entre o início possível e a âncora
        t1 = times[first][0]
        t0 = max(lo, t1 - first * WORD_SEC * 2)
        step = (t1 - t0) / first
        for i in range(first):
            times[i] = [round(t0 + i * step, 2), round(t0 + (i + 1) * step, 2)]
    for i in range(last + 1, n):  # depois da última
        s = times[i - 1][1]
        times[i] = [round(s, 2), round(min(hi, s + WORD_SEC), 2)]
    for a, b in zip(known, known[1:]):  # entre âncoras, proporcional ao tamanho
        if b - a <= 1:
            continue
        gap = list(range(a + 1, b))
        t0, t1 = times[a][1], times[b][0]
        weights = [len(words[i]) + 1 for i in gap]
        acc = t0
        for i, w in zip(gap, weights):
            d = (t1 - t0) * w / sum(weights)
            times[i] = [round(acc, 2), round(acc + d, 2)]
            acc += d
    return times


def align(lines, asr_by_voice, active_by_voice, duration):
    cursor = {v: 0 for v in asr_by_voice}
    floor, block_floor, block_max = 0.0, None, 0.0
    for ln in lines:
        if ln["only"]:
            if block_floor is None:
                block_floor, block_max = floor, floor
            lfloor = block_floor
        else:
            if block_floor is not None:
                floor, block_floor = max(floor, block_max), None
            lfloor = floor
        ln["times"] = None
        tokens = [norm(w) for w in ln["words"]]
        pairs = None
        for src in [v for v in SOURCE_PRIORITY if v in ln["singers"] and v in asr_by_voice]:
            asr = asr_by_voice[src]
            start = cursor[src]
            while start < len(asr) and asr[start]["s"] < lfloor - 1.0:
                start += 1
            pairs, last = match_line(tokens, asr, start)
            if pairs is not None:
                break
        if pairs is None:
            continue
        anchors = {i: (asr[j]["s"], asr[j]["e"]) for i, j in pairs.items()}
        # Palavras antes da primeira âncora começam, no mínimo, no início do trecho em que a voz canta.
        first_t = min(t[0] for t in anchors.values())
        seg_start = next((a for a, b in active_by_voice.get(src, []) if a - 0.3 <= first_t <= b + 0.3), first_t)
        times = fill_line(ln["words"], anchors, max(lfloor, seg_start - 0.2), duration)
        ln["times"] = times
        cursor[src] = last + 1
        line_start = times[0][0]
        if ln["only"]:
            block_max = max(block_max, line_start)
        else:
            floor = max(floor, line_start)
    # Linhas que não casaram com a transcrição: cada sequência delas é espalhada, palavra a palavra,
    # entre a linha anterior e a próxima que têm tempo.
    idx = 0
    while idx < len(lines):
        if lines[idx]["times"]:
            idx += 1
            continue
        run_end = idx
        while run_end + 1 < len(lines) and not lines[run_end + 1]["times"]:
            run_end += 1
        run = lines[idx: run_end + 1]
        prev = next((l["times"][-1][1] for l in reversed(lines[:idx]) if l["times"]), 0.0)
        nxt = next((l["times"][0][0] for l in lines[run_end + 1:] if l["times"]), duration)
        total = sum(len(l["words"]) for l in run)
        singers = {v for l in run for v in l["singers"]}
        # Começa onde uma das vozes entra a cantar nesse intervalo, se houver.
        starts = [a for v in singers for a, b in active_by_voice.get(v, []) if prev - 0.3 <= a < nxt]
        t0 = min(starts) if starts else prev
        span = (nxt - t0) if starts else min(nxt - prev, total * WORD_SEC * 1.5)
        step = span / total
        k = 0
        for l in run:
            l["times"] = []
            for _ in l["words"]:
                l["times"].append([round(t0 + k * step, 2), round(t0 + (k + 1) * step, 2)])
                k += 1
            l["estimated"] = True
            print("  aviso: linha sem referência, tempo estimado:", " ".join(l["words"]))
        idx = run_end + 1


def main():
    os.makedirs(OUT, exist_ok=True)
    index = []
    for song in SONGS:
        slug = song["slug"]
        audio = json.load(open(os.path.join(CACHE, slug + ".audio.json")))
        asr = {}
        for v in song["voices"]:
            p = os.path.join(CACHE, f"{slug}__{v}.asr.json")
            if os.path.exists(p):
                # Descarta o que o Whisper "ouviu" fora dos trechos em que a voz canta (alucinações no silêncio).
                act = audio["voices"][v]["active"]
                asr[v] = [w for w in json.load(open(p))["words"]
                          if any(a - 1.5 <= w["s"] <= b + 1.0 for a, b in act)]
        lyr_path = os.path.join(HERE, "letras", slug + ".txt")
        lines = parse_lyrics(lyr_path) if os.path.exists(lyr_path) else []
        print(slug, len(lines), "linhas")
        align(lines, asr, {v: x["active"] for v, x in audio["voices"].items()}, audio["duration"])
        out_lines = []
        for ln in lines:
            item = {"w": [[w, t[0], t[1]] for w, t in zip(ln["words"], ln["times"])]}
            if ln["section"]:
                item["section"] = ln["section"]
            if ln["only"]:
                item["only"] = ln["singers"]
            out_lines.append(item)
        data = {
            "slug": slug, "title": song["title"], "artist": song["artist"],
            "key": song["key"], "bpm": song["bpm"], "meter": song["meter"],
            "beat": audio["beat"], "duration": audio["duration"],
            "voices": audio["voices"], "lines": out_lines,
        }
        json.dump(data, open(os.path.join(OUT, slug + ".json"), "w"), ensure_ascii=False, separators=(",", ":"))
        index.append({"slug": slug, "title": song["title"], "artist": song["artist"],
                      "key": song["key"], "bpm": song["bpm"], "voices": list(song["voices"])})
    json.dump(index, open(os.path.join(OUT, "index.json"), "w"), ensure_ascii=False, indent=2)
    with open(os.path.join(OUT, "all.ts"), "w") as f:
        f.write("// Gerado por scripts/louvor/build.py. Não edite à mão.\n")
        for i, song in enumerate(SONGS):
            f.write(f'import s{i} from "./{song["slug"]}.json";\n')
        f.write("\nconst songs: Record<string, unknown> = {\n")
        for i, song in enumerate(SONGS):
            f.write(f'  "{song["slug"]}": s{i},\n')
        f.write("};\n\nexport default songs;\n")


if __name__ == "__main__":
    main()
