# Sistema Elemental — AmigoDex

O jogo usa **8 tipos elementais fixos**. Todo personagem tem **1 tipo primário obrigatório** e pode ter **1 tipo secundário opcional** (tipo duplo).

## 1. Os 8 Tipos Fixos

| Tipo | Ícone | Conceito no Grupo |
| --- | :---: | --- |
| **Caos** | 🔥 | Rage, tilt, briga quente, explosão, treta instantânea |
| **Grind** | 🌿 | Farm, academia, estudo, trabalho, consistência, pós-graduação |
| **Chill** | 🌊 | Apaziguador, calmo, rolê, cerveja, férias, "tá de boa" |
| **Tanque** | 🪨 | Resistência, teimosia, shape/peso, defesa, patrimônio |
| **Hype** | ⚡ | Agitação, meme rápido, empolgação em campeonato, energia alta |
| **Mente** | 🧠 | Debate, análise, finanças, estratégia, livros, leitura de jogo |
| **Sombra** | 👻 | Ironia, sumiço (ghosting), sarcasmo, banimento, trollagem |
| **Clérigo** | ✨ | Moral, sorte (RNG abençoado), amizade, paz, buff no grupo |

## 2. Tabela de Vantagens e Fraquezas

Cada tipo é **forte contra exatamente 2 tipos (`1.5x`)** e **fraco contra exatamente 2 tipos (`1.5x` ao receber / `0.75x` ao atacar)** — equilíbrio matemático 2×2.

| Tipo Atacante | Forte Contra (`1.5x` dano) | Fraco Contra (`0.75x` dano) | Por quê? |
| --- | --- | --- | --- |
| **Caos** 🔥 | Grind 🌿, Mente 🧠 | Chill 🌊, Clérigo ✨ | Queima a rotina e tira a paz da mente; apagado pela calma e pela paz |
| **Grind** 🌿 | Chill 🌊, Tanque 🪨 | Caos 🔥, Mente 🧠 | Absorve o descanso e derruba barreiras na constância; sofre com surto e otimização lógica |
| **Chill** 🌊 | Caos 🔥, Tanque 🪨 | Grind 🌿, Hype ⚡ | Esfria a briga e desgasta quem é rígido; perde ritmo para quem grinda ou agita |
| **Tanque** 🪨 | Hype ⚡, Clérigo ✨ | Grind 🌿, Chill 🌊 | Absorve impacto rápido e buff; cansa contra pressão constante |
| **Hype** ⚡ | Chill 🌊, Sombra 👻 | Tanque 🪨, Mente 🧠 | Acorda o grupo e quebra o silêncio; para em defesa firme e lógica |
| **Mente** 🧠 | Hype ⚡, Grind 🌿 | Caos 🔥, Sombra 👻 | Prevê o caos rápido e otimiza o farm; trava contra surto e sarcasmo |
| **Sombra** 👻 | Mente 🧠, Clérigo ✨ | Hype ⚡, Clérigo ✨ | Quebra lógica e corrompe a paz; sofre para energia direta e luz |
| **Clérigo** ✨ | Sombra 👻, Caos 🔥 | Tanque 🪨, Sombra 👻 | Acalma o surto e exorciza a sombra; sofre contra defesa dura e ironia |

### Matriz Oficial (Simétrica — 2 vitórias / 2 derrotas por tipo)

| Atacante \ Defensor | 🔥 Caos | 🌿 Grind | 🌊 Chill | 🪨 Tanque | ⚡ Hype | 🧠 Mente | 👻 Sombra | ✨ Clérigo |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **🔥 Caos** | 1.0 | **1.5** | 0.75 | 1.0 | 1.0 | **1.5** | 1.0 | 0.75 |
| **🌿 Grind** | 0.75 | 1.0 | **1.5** | **1.5** | 1.0 | 0.75 | 1.0 | 1.0 |
| **🌊 Chill** | **1.5** | 0.75 | 1.0 | **1.5** | 0.75 | 1.0 | 1.0 | 1.0 |
| **🪨 Tanque** | 1.0 | 0.75 | 0.75 | 1.0 | **1.5** | 1.0 | 1.0 | **1.5** |
| **⚡ Hype** | 1.0 | 1.0 | **1.5** | 0.75 | 1.0 | 0.75 | **1.5** | 1.0 |
| **🧠 Mente** | 0.75 | **1.5** | 1.0 | 1.0 | **1.5** | 1.0 | 0.75 | 1.0 |
| **👻 Sombra** | 1.0 | 1.0 | 1.0 | 1.0 | 0.75 | **1.5** | 1.0 | **1.5** |
| **✨ Clérigo** | **1.5** | 1.0 | 1.0 | 0.75 | 1.0 | 1.0 | **1.5** | 1.0 |

*(Nota rápida: Clérigo tem vantagem ofensiva sobre Sombra e Caos; Sombra tem vantagem sobre Mente e Clérigo — relação de "luz vs trevas", dando risco e recompensa para ambos!)*

## 3. Regra de Cálculo com Tipo Duplo
Quando uma carta defensora possui **2 tipos** (`Tipo1` e `Tipo2`):
```text
multiplicador = efetividade(tipo_golpe, Tipo1) * efetividade(tipo_golpe, Tipo2)
```
- **Limite máximo (cap):** `2.0x` (quando leva `1.5 × 1.5 = 2.25`, limita em `2.0x`).
- **Limite mínimo (piso):** `0.5x` (quando resiste `0.75 × 0.75 = 0.5625`, arredonda ou mantém `0.56x` / `0.5x`).
- **Neutro cruzado:** `1.5 × 0.75 = 1.125` (trata como `1.0x` para manter a leitura simples no card).
- **Bônus STAB (mesmo tipo):** se o golpe usado for do mesmo tipo (primário ou secundário) do atacante, ganha **+15% de dano**.
