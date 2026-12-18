# AmigoDex — Visão Geral e Game Design Document (GDD)

> **Resumo:** Card game colecionável mobile-first inspirado em *Pokémon TCG Pocket*, onde os personagens são os próprios amigos do grupo do WhatsApp, com pacotes diários, evolução por cartas repetidas, variantes ao longo do tempo e 3 modos de batalha.
> **Temporada 1 (Coleção Base):** *PalHeimMon — Os Arautos da Discórdia Quântica*.

## 1. Conceito e Loop Principal
- **Fantasia do jogador:** colecionar, evoluir e batalhar usando versões estilizadas dos amigos do grupo, baseadas nas suas personalidades, manias e piadas internas.
- **Ritual diário (menos de 1 min para abrir):**
  1. Entrar pelo celular e abrir **1 pacote gratuito por dia** (3 a 5 cartas aleatórias).
  2. Evoluir cartas repetidas usando cópias iguais.
  3. Usar o deck para enfrentar **Decks Prontos (PvE)**, o **Chefe/Raid** ou **outro amigo (PvP)**.
  4. Clicar em **"Compartilhar no Zap"** para gerar o resumo/card e zoar no grupo.

## 2. Modos de Batalha
1. **Campanha / Decks Prontos (PvE):** batalhas contra decks temáticos controlados pela IA para subir o nível da conta, testar sinergias e ganhar pacotes extras/moedas.
   - Exemplos de decks temáticos: *Lobby do LoL*, *Farmadores de PokeIdle*, *Debate de Domingo*, *Tropa da Academia*, *Máfia do Maraca*.
2. **Chefe / Raid:** boss com HP alto para o grupo enfrentar (individualmente ou somando dano coletivo no período) e desbloquear recompensas/cartas evento.
   - Exemplos de Chefes: *O Motor do Portão*, *Escort 96*, *A Lagartixa do Valheim*, *O Ban Hammer do Admin*.
3. **Duelo entre Amigos (PvP):** x1 contra o deck montado por outro membro do grupo (com modo assíncrono — desafia mesmo se a pessoa não estiver online na hora).

## 3. Raridades e Variantes (Temporadas)
Ao longo do tempo serão lançadas novas variantes (coleções/temporadas) dos mesmos personagens:
- **Comum (C):** versão base / dia a dia.
- **Incomum (I):** momento icônico / variação de hobby.
- **Rara (R):** meme clássico / bordão forte.
- **Épica (E):** edição especial com efeito brilhante (*holofoil* em CSS).
- **Mítica (M):** edição lendária / evento histórico do grupo (drop baixíssimo).

*Sugestão de proteção (pity):* todo pacote garante ao menos 1 carta Incomum+ (ou a cada 5 pacotes sem Rara+, uma Rara+ é garantida).

### Carta Promo Exclusiva da Temporada 1 — "Criador do AmigoDex" (Mítica)
- **Carta:** **Renan Sousa — Criador do AmigoDex** (`Sombra` / `Hype`, arte salva em `03_FOTOS/geradas/renan_sousa_criador_mitica.jpg`).
- **Exclusividade:** **não cai em pacotes diários** e não pode ser evoluída por repetidas comuns.
- **Como desbloquear:** derrotar o **Desafio do Criador** no PvE — um deck propositalmente **difícil** (sinergia forte de *Sombra + Hype*, cartas evoluídas e IA agressiva) que exige o jogador evoluir o próprio deck antes de conseguir vencer.
- **Prestígio visual no site:** selo dourado fixo **`EDIÇÃO DO CRIADOR • T1`** + **numeração de série automática** no Supabase (`#001`, `#002`, `#003`...) pela ordem em que cada jogador venceu o desafio.

## 4. Sistema de Evolução por Cópias Repetidas
Cartas iguais não ficam paradas — servem para evoluir a mesma carta:
- **Estágio 1 (Base):** 1 cópia (desbloqueia a carta no álbum).
- **Estágio 2 (Aprimorada):** +2 cópias acumuladas (total 3) — moldura nova, buff de HP/ATQ.
- **Estágio 3 (Veterana):** +4 cópias acumuladas (total 7) — efeito visual animado, melhoria nos golpes.
- **Estágio 4 (Dourada / Máx):** +5 cópias acumuladas (total 12) — arte/borda dourada e título especial.

*(Os números exatos podem ser ajustados depois no balanceamento conforme o tamanho final do catálogo.)*

## 5. Arquitetura Técnica Definida
- **Plataforma:** Web App mobile-first / **PWA** (instalável na tela inicial do celular).
- **Hospedagem Frontend:** **Cloudflare Pages**.
- **Backend / Banco / Auth / Storage:** **Supabase**
  - **Login:** Google Auth (1 clique) + trava simples de convite/whitelist para manter o jogo restrito ao grupo.
  - **Banco (Postgres):** perfis, coleções/temporadas, cartas, inventário (`quantidade`, `nível`), decks, histórico de pacotes diários, batalhas e raids.
  - **Storage:** hospedagem das artes finais das cartas.
- **Painel `/admin`:** tela restrita para criar novas cartas, variantes, ajustar raridades/drops e subir imagens sem precisar mexer em código ou fazer novo deploy.

## 6. Roadmap Sugerido
- **Fase 1 (MVP):** Login Google + Álbum (AmigoDex) + Pacote diário com animação + Evolução por repetidas + Painel `/admin` + Botão copiar pro WhatsApp.
- **Fase 2 (Batalhas):** Decks Prontos (PvE) + Sistema de tipos elementais + Nível da conta.
- **Fase 3 (Social):** Chefe/Raid em grupo + X1 entre amigos + Ranking + Trocas de repetidas.
