# App do louvor (`/louvor`)

Kits de ensaio por voz: a pessoa entra com a senha do louvor, escolhe a voz, escolhe a música e ouve o mix
com a voz dela em destaque, vendo a letra acompanhar (a parte dela em âmbar), o tom e um metrônomo de liga/desliga.

## Onde fica cada coisa

| O quê | Onde | No Git? |
|---|---|---|
| Telas | `src/app/louvor/` | sim |
| Senha, sessão e áudio protegido | `src/lib/louvor/`, `src/app/api/louvor/` | sim |
| Dados das músicas (letra com tempo, ondas, trechos de cada voz, batida) | `src/data/louvor/*.json` (gerados) | sim |
| Mapa música → arquivos, tom, bpm | `scripts/louvor/songs.py` | sim |
| Letras (quem canta cada linha) | `scripts/louvor/letras/<música>.txt` | sim |
| MP3 convertidos e arquivos intermediários | `scripts/louvor/cache/` | **não** (o repositório é público) |
| MP3 no site publicado | Netlify Blobs, loja `louvor-audio` | — |

A senha **não** está no código: vem de `LOUVOR_SENHA` (variável de ambiente na Netlify; no computador, em `.env.local`).
`LOUVOR_SEGREDO` assina o cookie de sessão. Trocar qualquer uma das duas desconecta todo mundo.

## Adicionar uma música nova

1. Monte o kit como sempre. Coloque os mixes com a voz em destaque em `Kits Vocais/Kits App` e
   mantenha as faixas isoladas em `Kits Vocais/<música>/Faixas Separadas`.
2. Em `songs.py`, acrescente a música: título, artista, tom, bpm, compasso e, para cada voz, o mix e a faixa isolada.
3. Escreva `letras/<slug>.txt` (o formato está explicado no topo de `letras/isaias-9.txt`).
4. Rode, nesta ordem:
   ```bash
   python3 scripts/louvor/prep_audio.py   # converte, ondas, trechos de cada voz, batida do metrônomo
   python3 scripts/louvor/asr.py          # tempo de cada palavra (Whisper no Mac)
   python3 scripts/louvor/build.py        # junta tudo em src/data/louvor/
   ```
   O `build.py` avisa as linhas que ficaram com tempo estimado (vocalizações e melismas costumam ficar).
5. Teste em `npm run dev` → http://localhost:3000/louvor.
6. Envie os MP3 para a Netlify com `upload_media.mjs` (instruções no próprio arquivo) e publique o site.
