# Mapa das músicas do app do louvor: qual MP3 a pessoa ouve (mix com a voz em destaque)
# e qual faixa isolada diz quando aquela voz está cantando.
KITS = "/Users/danbuck/Documents/Dan/IBFarol/Kits Vocais"
APP = KITS + "/Kits App"

# Tom e andamento vêm do PDF "Letra e Cifra" de cada música.
SONGS = [
    {
        # As melodias usam os mixes "(destaque)" da pasta do kit: em Kits App, "Lead Soprano" e
        # "Lead Tenor" de Isaías 9 eram o mesmo arquivo, com as duas vozes no mesmo volume.
        "slug": "isaias-9", "title": "Isaías 9", "artist": "Purples", "dir": "Isaías 9", "key": "G", "bpm": 73, "meter": 4,
        "voices": {
            "soprano": {"mix": "01 Coro Soprano - Isaías 9.mp3", "stems": ["04 Coro Soprano (sem efeito) - Isaías 9.mp3"]},
            "contralto": {"mix": "02 Coro Contralto - Isaías 9.mp3", "stems": ["05 Coro Contralto (sem efeito) - Isaías 9.mp3"]},
            "baritono": {"mix": "03 Coro Barítono - Isaías 9.mp3", "stems": ["07 Coro Barítono 1 (sem efeito) - Isaías 9.mp3", "08 Coro Barítono 2 (sem efeito) - Isaías 9.mp3"]},
            "melodia-feminina": {"mix": "../Isaías 9/05 Voz Feminina (destaque) - Isaías 9.mp3", "stems": ["03 Voz Feminina - Isaías 9.mp3"]},
            "melodia-masculina": {"mix": "../Isaías 9/04 Voz Masculina (destaque) - Isaías 9.mp3", "stems": ["02 Voz Masculina - Isaías 9.mp3"]},
        },
    },
    {
        "slug": "emanuel", "title": "Emanuel", "artist": "Purples", "dir": "Emanuel", "key": "C", "bpm": 113, "meter": 4,
        "voices": {
            "contralto": {"mix": "03 Coro Contralto - Emanuel.mp3", "stems": ["05 Contralto - Emanuel.mp3"]},
            "baritono": {"mix": "04 Coro Barítono - Emanuel.mp3", "stems": ["04 Barítono - Emanuel.mp3"]},
            "melodia-feminina": {"mix": "02 Lead Feminino - Emanuel.mp3", "stems": ["03 Voz Feminina - Emanuel.mp3"]},
            "melodia-masculina": {"mix": "01 Lead Masculino - Emanuel.mp3", "stems": ["02 Voz Masculina - Emanuel.mp3"]},
        },
    },
    {
        "slug": "surgem-anjos", "title": "Surgem Anjos Proclamando", "artist": "Os Meireles", "dir": "Surgem Anjos Proclamando", "key": "F", "bpm": 105, "meter": 4,
        "voices": {
            # Conferido por regressão de energia: o mix "Lead Tenor" destaca a faixa "Voz Melodia"
            # e o "Lead Soprano" destaca a "Voz Apoio".
            "melodia-feminina": {"mix": "02 Lead Soprano - Surgem Anjos Proclamando.mp3", "stems": ["03 Voz Apoio - Surgem Anjos Proclamando.mp3"]},
            "melodia-masculina": {"mix": "01 Lead Tenor - Surgem Anjos Proclamando.mp3", "stems": ["02 Voz Melodia - Surgem Anjos Proclamando.mp3"]},
        },
    },
]
