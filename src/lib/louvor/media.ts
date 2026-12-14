import { promises as fs } from "fs";
import path from "path";

// Onde ficam os MP3 do app do louvor. Eles NÃO vão para o Git (o repositório é público).
// - Na Netlify: no Netlify Blobs, loja "louvor-audio", chave "<música>/<voz>.mp3"
//   (enviados por scripts/louvor/upload_media.mjs).
// - No computador: em scripts/louvor/cache/media/<música>/<voz>.mp3 (gerados por prep_audio.py),
//   ou na pasta indicada em LOUVOR_MEDIA_DIR.

const STORE = "louvor-audio";
const cache = new Map<string, Uint8Array<ArrayBuffer>>();
const CACHE_MAX = 8;

function naNetlify() {
  return Boolean(process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY) && !process.env.LOUVOR_MEDIA_DIR;
}

export async function lerAudio(musica: string, voz: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const key = `${musica}/${voz}.mp3`;
  const hit = cache.get(key);
  if (hit) return hit;

  let bytes: Uint8Array<ArrayBuffer> | null = null;
  if (naNetlify()) {
    const { getStore } = await import("@netlify/blobs");
    const buf = await getStore(STORE).get(key, { type: "arrayBuffer" });
    bytes = buf ? new Uint8Array(buf) : null;
  } else {
    const dir = process.env.LOUVOR_MEDIA_DIR || path.join(process.cwd(), "scripts", "louvor", "cache", "media");
    try {
      bytes = new Uint8Array(await fs.readFile(path.join(dir, musica, `${voz}.mp3`)));
    } catch {
      bytes = null;
    }
  }

  if (bytes) {
    cache.set(key, bytes);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
  }
  return bytes;
}
