# Guia de Fotos e Artes — AmigoDex

Coloque as fotos originais dentro de `03_FOTOS/originais/<pasta_da_pessoa>/`.
As artes estilizadas geradas por IA ficarão salvas depois em `03_FOTOS/geradas/`.

## Padrão Recomendado de Arquivo
- **Foto base (principal):** `base.jpg` ou `base.png` (rosto nítido, de frente ou 3/4).
- **Fotos extras para variantes futuras:** `var_1.jpg`, `var_2.jpg`, `meme_1.jpg`, etc.
- Pode mandar mais de uma foto por pessoa se quiser que a IA tenha referências melhores.

## Onde Colocar a Foto de Cada Pessoa

| Pessoa | Tier Atual | Pasta | Status da Foto |
| --- | --- | --- | --- |
| MatheuX | **Tier 1** *(promovido)* | `03_FOTOS/originais/matheux/` | OK (`base.jpg`) |
| Victor | Tier 1 | `03_FOTOS/originais/victor/` | OK (`base.jpg`) |
| Yago | Tier 1 | `03_FOTOS/originais/yago/` | OK (`base.jpg`) |
| Thomas | Tier 1 | `03_FOTOS/originais/thomas/` | OK (`base.jpg`) |
| Juka | Tier 1 | `03_FOTOS/originais/juka/` | OK (`base.jpg`) |
| Matheus Jean | Tier 1 | `03_FOTOS/originais/matheus_jean/` | OK (`base.jpg`) |
| Davisão | Tier 1 | `03_FOTOS/originais/davisao/` | OK (`base.jpg`) |
| Renan Sousa | Tier 1 | `03_FOTOS/originais/renan_sousa/` | OK (`base.jpg`) |
| Pinto | Tier 1 | `03_FOTOS/originais/pinto/` | OK (`base.jpg`) |
| Maga | Tier 1 | `03_FOTOS/originais/maga/` | OK (`base.jpg`) |
| Enrico | Tier 2 | `03_FOTOS/originais/enrico/` | OK (arte final em `public/cards/enrico.webp`) |
| Daniel Francisco Mendonça (Frodo) | Tier 2 | `03_FOTOS/originais/daniel_frodo/` | OK (`base.jpg`) |
| Leonardo Ceschin | Tier 2 | `03_FOTOS/originais/leonardo_ceschin/` | Faltando |
| Vinicius Cintra | Tier 3 | `03_FOTOS/originais/vinicius_cintra/` | OK (`base.jpg`) |
| Jonathan | Tier 3 | `03_FOTOS/originais/jonathan/` | OK (`base.jpg`) |
| Rafael Foscolo | Raro | `03_FOTOS/originais/rafael_foscolo/` | OK (`base.jpg`) |
| Erick Gordao | Raro | `03_FOTOS/originais/erick_gordao/` | OK (`base.jpg`) |

*(Para não poluir os arquivos de documentação, os números de telefone não são armazenados nas fichas do projeto. Resumo atual: **16 artes/fotos prontas / 1 pendente** — 100% do Tier 1 completo!)*

## Direção de Arte Definida — "AmigoDex" (Pokémon + LoL)
- **Visual geral:** ilustração anime/semi-painterly colorida e vibrante, misturando dinamismo de **splash art de LoL** com composição de **carta Full Art de Pokémon TCG**.
- **Elementos Steampunk / Arcanos:** engrenagens sutis, latão/cobre envelhecido, rebites, núcleos de energia brilhantes e runas/filigranas geométricas.
- **Formato e moldura:** quinas **angulares/pontiagudas** (corte chanfrado ou pontas metálicas nos cantos, nada infantil demais), com brilho/aura acompanhando a cor do tipo elemental primário da carta.
- **Escala por raridade (para não poluir o visual):**
  - **Comum / Incomum:** fundo mais limpo com poucos detalhes mecânicos e brilho sutil.
  - **Rara:** iluminação dramática, partículas de energia e ornamentos metálicos/arcanos mais ricos.
  - **Épica / Mítica:** efeito holográfico/metálico (CSS *holofoil*), quinas douradas/neon e explosão de energia no fundo.
- **Separação IA x Frontend:** a IA gera apenas a **ilustração do personagem** (sem texto, sem HP/dano/números escritos na imagem). A moldura angular, ícones elementais, nome, status e golpes são renderizados por CSS/HTML no site — assim dá para balancear cartas sem refazer arte.

### Prompt Base Sugerido (para gerar as artes)
> *Vibrant anime-style trading card illustration inspired by Pokémon TCG full art and arcane steampunk splash art, dynamic pose, cel-shaded with crisp painterly highlights, rich saturated colors, glowing elemental energy aura, subtle steampunk brass gears and glowing crystal accents in the background, dramatic rim lighting, sharp angular geometric composition, faithful stylized likeness based on the reference photo, high detail, no text, no card frame, no numbers, no watermark.*
