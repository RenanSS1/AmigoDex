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
1. **Campanha / Decks Prontos (PvE):** batalhas contra decks temáticos controlados pela IA para subir o nível da conta e testar sinergias. **Recompensa única (1ª vitória / First Clear):** cada deck PvE paga moedas e/ou 1 pacote bônus **apenas na primeira vez** que é vencido (impedindo farm infinito). Rejogar depois dá apenas XP cosmético/treino ou status de desafio.
   - Exemplos de decks temáticos: *Lobby do LoL*, *Farmadores de PokeIdle*, *Debate de Domingo*, *Tropa da Academia*, *Máfia do Maraca*.
2. **Chefe / Raid:** boss com HP alto para o grupo enfrentar (individualmente ou somando dano coletivo no período) e desbloquear recompensas/cartas evento.
   - Exemplos de Chefes: *O Motor do Portão*, *Escort 96*, *A Lagartixa do Valheim*, *O Ban Hammer do Admin*.
3. **Duelo entre Amigos (PvP):** x1 contra o deck montado por outro membro do grupo (com modo assíncrono — desafia mesmo se a pessoa não estiver online na hora).

### Regra de Economia Anti-Farm (Todos no Mesmo Ritmo)
- **Abertura diária é o coração do jogo:** o limite rígido de **1 pacote grátis por dia** mantém todo o grupo no mesmo ritmo e faz a resenha diária valer a pena.
- **Zero farm infinito de moedas/pacotes:** vitórias repetidas em PvE **não** geram moedas nem pacotes extras.
- **Recompensa única por marco (*First Clear*):** cada fase PvE paga moedas ou pacote bônus **uma única vez** por conta (`first_clear_claimed = true`).
- **Teto opcional para compras com moedas:** se houver loja de pacotes extras com moedas ganhas em marcos/eventos, limitar a **no máximo 1 pacote extra por semana** (ou usar as moedas principalmente para molduras, cosméticos e evolução/trocas).

## 3. Raridades e Variantes (Temporadas)
Ao longo do tempo serão lançadas novas variantes (coleções/temporadas) dos mesmos personagens:
- **Comum (C):** versão base / dia a dia.
- **Incomum (I):** momento icônico / variação de hobby.
- **Rara (R):** meme clássico / bordão forte.
- **Épica (E):** edição especial com efeito brilhante (*holofoil* em CSS).
- **Mítica (M):** edição lendária / evento histórico do grupo (drop baixíssimo).

*Sugestão de proteção (pity):* todo pacote garante ao menos 1 carta Incomum+ (ou a cada 5 pacotes sem Rara+, uma Rara+ é garantida).

### Carta Promo Exclusiva da Temporada 1 — "Criador do AmigoDex" (Mítica)
- **Carta:** **Renan Sousa — Criador do AmigoDex** (Tipo único: **Magia**, arte salva em `03_FOTOS/geradas/renan_sousa_criador_mitica.jpg`).
- **Exclusividade:** **não cai em pacotes diários** e não pode ser evoluída por repetidas comuns.
- **Como desbloquear:** derrotar o **Desafio do Criador** no PvE — um deck propositalmente **difícil** (esquadrão evoluído com o Criador do AmigoDex e IA agressiva) que exige o jogador evoluir e equilibrar o próprio deck antes de conseguir vencer.
- **Prestígio visual no site:** selo dourado fixo **`EDIÇÃO DO CRIADOR • T1`** + **numeração de série automática** no Supabase (`#001`, `#002`, `#003`...) pela ordem em que cada jogador venceu o desafio.

## 4. Sistema de Evolução por Cópias Repetidas
Cartas iguais não ficam paradas — servem para evoluir a mesma carta:
- **Estágio 1 (Base):** 1 cópia (desbloqueia a carta no álbum).
- **Estágio 2 (Aprimorada):** +2 cópias acumuladas (total 3) — moldura nova, buff de HP/ATQ.
- **Estágio 3 (Veterana):** +4 cópias acumuladas (total 7) — efeito visual animado, melhoria nos golpes.
- **Estágio 4 (Dourada / Máx):** +5 cópias acumuladas (total 12) — arte/borda dourada e título especial.

*(Os números exatos podem ser ajustados depois no balanceamento conforme o tamanho final do catálogo.)*

## 5. Regras Oficiais de Batalha e Balanceamento (Regras da Arena)
- **Atributos da Carta (3 números + 1 Passiva):**
  - **Custo / Poder (`cost`, 1 a 6):** cristal azul no topo esquerdo; gasto do Poder do turno para baixar a carta na mesa.
  - **Ataque (`atk`, 1 a 6):** medalhão dourado no canto inferior esquerdo.
  - **Vida (`hp`, 2 a 7):** gota rubi no canto inferior direito.
  - **Passiva / Efeito:** texto curto usando palavras-chave claras (**Entrada**, **Provocar**, **Escudo**, **Investida**).
  - *Sem poder de ataque individual por golpe:* os antigos `DEF`, `VEL` e `power` por golpe foram removidos.
- **Fluxo de Turnos (Mobile Vertical):**
  - **HP do Herói:** `20` para cada lado (partidas rápidas de 2–4 min).
  - **Sorteio Inicial:** moeda (*cara ou coroa*) define quem joga primeiro. O modal exibe o resultado (ordem, compra inicial e bônus de Cristal de Poder) e permanece aberto até confirmação explícita no botão **Começar**, que fica bloqueado durante o giro inicial (~0,85s) para evitar toque acidental. Quem começa compra **3 cartas**; o 2º compra **4 cartas + 1 Cristal de Poder** (custo `0`, dá `+1 Poder` no turno).
  - **Rampa de Poder (Mana):** começa em `1/1` no Turno 1 e sobe `+1` por turno (até `10/10`), recarregando totalmente no início de cada turno. Ambos os lados exibem o Poder com o mesmo componente de cristais azuis de Poder (versão compacta de 1 linha no topo para o oponente).
  - **Interface Mobile da Arena:** tabuleiro leve em CSS/SVG da Arena (gradiente radial escuro, geometria hexagonal/runas em baixa opacidade, eixo divisor central e vinheta nas bordas) e medalhões de ATQ/VIDA nas cartas em campo reposicionados para preservar a leitura do nome.
  - **Fila de Animações (Game Feel ~60fps):** eventos de passiva/sinergia são processados em fila curta (destaque com aura + badge `ENTRADA`/`SINERGIA`/`ESCUDO`/`PASSIVA`, projétil direcional opcional e impacto com número flutuante), separados da sequência de ataque (antecipação → investida → impacto sincronizado com atualização de HP/Escudo/morte, tremor contido e quebra visual de Escudo).
  - **HUD da Mão e Deck (Mobile):** contador de deck compacto com ícone de pilha (`Layers`) + número ancorado na linha do Poder (fora do trilho da mão, com `title`/`aria-label`); cartas na mão com badges internos (Custo, status, nome e ATQ/VIDA dentro do frame sem vazar sobre vizinhas), overlap reduzido e destaque (`translateY` + `z-index`) no 1º toque/hover preservando o fluxo de 2 toques.
  - **Limite de Mesa:** até **4 cartas por lado** (otimizado para celular vertical).
  - **Combate:** carta recém-baixada descansa 1 turno (*Enjoo de invocação*, exceto com **Investida**). Ao atacar outra carta, ambas trocam dano simultaneamente. Não há tabela de vantagem elemental; em seu lugar, vigora a **Sinergia de Mesa (2+)** com **1 Tipo único** por carta (`Tanque`, `Físico`, `Suporte`, `Magia`).
  - **Sinergia de Mesa (2+ aliados do mesmo tipo em campo):**
    - **2+ Tanque:** cartas `Tanque` sofrem `-1` de dano no 1º ataque recebido por turno (mínimo `1`; **Escudo** anula normalmente).
    - **2+ Físico:** cartas `Físico` ganham `+1` de Ataque ao atacar.
    - **2+ Suporte:** ao fim do turno do dono, cura `+1` de Vida do aliado mais ferido (ou `+1` do Herói).
    - **2+ Magia:** habilidades de **Entrada** de cartas `Magia` causam `+1` de dano extra (ou `1` de dano ao Herói inimigo se não tiver dano de entrada).
  - **Bloqueio de Herói:** não é possível atacar diretamente a Vida do Herói inimigo enquanto houver **qualquer carta inimiga** viva em campo (e cartas com **Provocar** têm prioridade obrigatória).
  - **Condições de Derrota e Encerramento:** o estado da partida registra explicitamente `endReason` (`'hp_zero' | 'no_cards' | 'concede' | null`). Um lado perde imediatamente ao atingir **HP do Herói `<= 0`** (`hp_zero`), ao ficar **sem recursos** (**campo vazio + mão vazia + deck vazio** após resolver todos os efeitos pendentes da ação/fim de turno → `no_cards`) ou por desistência/saída voluntária (`concede`). Quando o deck está vazio e há tentativa de compra, simplesmente nenhuma carta é comprada (sem dano extra ao Herói fora de ataques diretos e efeitos explícitos de cartas).
  - **Sequência de Fim de Batalha (2 Tempos):**
    - **Tempo 1 (~800ms, mesa visível e input bloqueado):** anima a causa do fim da partida (`hp_zero` destaca o cristal de vida derrotado drenando até `0`, com leve tremor, flash curto, trinca e selo `0 HP`; `no_cards` pulsa a área vazia e o contador `0` do deck com a pílula `SEM CARTAS DISPONÍVEIS`; `concede` ou `prefers-reduced-motion` pulam direto para o Tempo 2).
    - **Tempo 2 (Modal Final):** placa chanfrada azul-marinho profundo (`ArenaHudPrimitives`) com filete dourado (**VITÓRIA!**) ou vermelho/cobre (**DERROTA**), subtítulo curto com o motivo e exatamente 2 botões: **`Jogar novamente`** e **`OK`**.
- **Fórmula Oficial de Precificação Justa:**
  - `Pontos = (ATQ × 1.0) + (VIDA × 0.75) + PesoPassiva`
  - **Peso da Passiva:** `none = 0` | `light = 0.75` | `medium = 1.5` | `strong = 2.5`
  - **`cost = clamp(round(Pontos / 2.5), 1, 6)`**

## 6. Arquitetura Técnica Definida
- **Plataforma:** Web App mobile-first / **PWA** (instalável na tela inicial do celular).
- **Hospedagem Frontend:** **Cloudflare Pages** (interface iterada via **Google AI Studio**).
- **Backend / Banco / Auth / Storage:** **Supabase**
  - **Login:** Google Auth (1 clique) + trava simples de convite/whitelist para manter o jogo restrito ao grupo.
  - **Banco (Postgres):** perfis, coleções/temporadas, cartas, inventário (`quantidade`, `nível`), decks, histórico de pacotes diários, batalhas e raids.
  - **Storage:** hospedagem das artes finais das cartas.
- **Painel `/admin`:** tela restrita para criar novas cartas, variantes, ajustar raridades/drops e subir imagens sem precisar mexer em código ou fazer novo deploy.

## 7. Roadmap Sugerido
- **Fase 1 (MVP):** Login Google + Álbum (AmigoDex) + Pacote diário com animação + Evolução por repetidas + Painel `/admin` + Botão copiar pro WhatsApp.
- **Fase 2 (Batalhas):** Arena (regras da Arena, PvE) + Sistema de 4 Tipos e Sinergia de Mesa (2+) + Nível da conta.
- **Fase 3 (Social):** Chefe/Raid em grupo + X1 entre amigos + Ranking + Trocas de repetidas.
