// Envia os MP3 do app do louvor para o Netlify Blobs (loja "louvor-audio"), de onde o site os entrega
// só para quem entrou com a senha. Rode depois de prep_audio.py, sempre que houver música nova.
//
// Precisa de duas variáveis, que você define só no seu terminal (não salve em arquivo do repositório):
//   NETLIFY_SITE_ID     Site settings > General > Site details > Site ID
//   NETLIFY_AUTH_TOKEN  User settings > Applications > Personal access tokens
//
// Uso: NETLIFY_SITE_ID=... NETLIFY_AUTH_TOKEN=... node scripts/louvor/upload_media.mjs
import { getStore } from "@netlify/blobs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const mediaDir = path.join(here, "cache", "media");
const { NETLIFY_SITE_ID: siteID, NETLIFY_AUTH_TOKEN: token } = process.env;

if (!siteID || !token) {
  console.error("Defina NETLIFY_SITE_ID e NETLIFY_AUTH_TOKEN no terminal antes de rodar.");
  process.exit(1);
}

const store = getStore({ name: "louvor-audio", siteID, token });
let total = 0;
for (const musica of await readdir(mediaDir)) {
  const dir = path.join(mediaDir, musica);
  for (const arquivo of await readdir(dir)) {
    if (!arquivo.endsWith(".mp3")) continue;
    const bytes = await readFile(path.join(dir, arquivo));
    const key = `${musica}/${arquivo}`;
    await store.set(key, new Uint8Array(bytes).buffer);
    total += 1;
    console.log("enviado", key, `${(bytes.byteLength / 1e6).toFixed(1)} MB`);
  }
}
console.log(`Pronto: ${total} arquivos no Netlify Blobs.`);
