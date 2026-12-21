# Sistema de Tipos e Sinergia de Mesa — AmigoDex

O jogo usa **4 tipos únicos fixos** (`Tanque`, `Físico`, `Suporte`, `Magia`). Toda carta possui **exatamente 1 tipo** — não existe tipo secundário nem tabela de vantagem/desvantagem elemental.

Em vez de multiplicadores ou bônus elementais, o combate recompensa **montagem de deck e controle de tabuleiro** através da regra de **Sinergia de Mesa (2+)**.

## 1. Os 4 Tipos Oficiais

| Tipo | ID | Cor | Conceito no Jogo |
| --- | --- | --- | --- |
| **Tanque** | `tanque` | `#D97706` (Âmbar) | Linha de frente, resistência, `Provocar` e proteção de mesa |
| **Físico** | `fisico` | `#EF4444` (Carmesim) | Pressão direta, dano corpo a corpo, ritmo agressivo e combate |
| **Suporte** | `suporte` | `#10B981` (Esmeralda) | Cura, sustento de aliados, controle de fôlego e utilidade |
| **Magia** | `magia` | `#A855F7` (Violeta) | Efeitos de **Entrada**, dano arcano, estratégia e impacto imediato |

## 2. Regra de Sinergia de Mesa (2+)

Uma sinergia fica **ativa automaticamente** enquanto o lado (jogador ou oponente) controlar **2 ou mais cartas do mesmo tipo simultaneamente em campo** (e desativa imediatamente se cair para menos de 2).

| Sinergia | Condição | Efeito Global em Campo |
| --- | --- | --- |
| **2+ Tanque** | 2+ aliados `Tanque` em campo | Cartas **Tanque** desse lado sofrem **-1 de dano** no primeiro ataque recebido em cada turno (mínimo `1` de dano; **Escudo** continua anulando normalmente). |
| **2+ Físico** | 2+ aliados `Físico` em campo | Cartas **Físico** desse lado ganham **+1 de Ataque** ao atacar (tanto contra cartas quanto contra o Herói inimigo; não se aplica ao defender). |
| **2+ Suporte** | 2+ aliados `Suporte` em campo | Ao fim do turno do dono, cura **+1 de Vida** do aliado mais ferido em campo (se nenhum aliado estiver ferido, cura **+1 de Vida** do Herói). |
| **2+ Magia** | 2+ aliados `Magia` em campo | Habilidades de **Entrada** de cartas **Magia** desse lado causam **+1 de dano extra** (ou, se a carta Magia não tiver dano de entrada, causa **1 de dano ao Herói inimigo** ao entrar). |

> **Nota de ativação na Entrada (2+ Magia):** quando um jogador já controla 1 carta **Magia** em campo e invoca uma 2ª carta **Magia**, a sinergia **2+ Magia** já conta essa 2ª carta na sua própria habilidade de **Entrada**.

## 3. Distribuição Oficial das Cartas por Tipo

| Tipo | Personagens |
| --- | --- |
| **Tanque** | `leonardo_ceschin` *(Leva 2)*, `pinto`, `thomas`, `yago` |
| **Físico** | `jonathan`, `enrico` *(Leva 2)*, `erick_gordao`, `daniel_frodo`, `victor` |
| **Suporte** | `maga`, `matheus_jean`, `vinicius_cintra`, `davisao`, `matheux` |
| **Magia** | `renan_sousa`, `juka`, `rafael_foscolo`, `renan_sousa_criador_mitica` *(Promo Mítica)* |
