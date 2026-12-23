# Estado Atual — AmigoDex (Temporada 1: PalHeimMon)

> Documento de referência rápida sobre o estado real implementado no repositório.

## Arquitetura & Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Framer Motion, Lucide React
- **Backend / Realtime / Auth:** Supabase (PostgreSQL + RLS + RPCs `SECURITY DEFINER`, Google OAuth, Supabase Realtime para PvP)
- **PWA:** `vite-plugin-pwa` (cache offline de assets e cartas)
- **Navegação principal (4 abas fixas):** `Pacotes` · `Álbum` (`Coleção` | `Meus Decks`) · `Arena` · `Perfil`

## Arena com Abas Internas (`PvP` | `PvE`)
Sem adicionar nova aba na barra de navegação inferior, a tela da **Arena** (`src/components/BattleArena.tsx`) é organizada em duas abas internas no topo seguindo a identidade visual chanfrada/Hextech (`ArenaHudPrimitives.tsx`):

### Aba `PvP` — Hub PvP (`src/components/PvpHubPanel.tsx`)
Organizado em blocos compactos mobile-first:
1. **Resumo do jogador:** avatar/inicial, nome, posição atual no ranking (ou `Sem ranking ainda`), total de vitórias (`wins_pvp`) e selo `0 moedas · 0 XP`. Exibe também botão de reconexão rápida quando há partida em andamento.
2. **Jogar PvP (Lobby embutido):**
   - **Criar Sala:** opção entre **`Sala Pública`** (padrão `is_public = true`, aparece em Desafios ao Vivo) e **`Privada por Código`** (`is_public = false`).
   - **Sala de espera:** exibe código de 6 caracteres, botões `Copiar Código`, `Copiar Link`, **`Compartilhar no WhatsApp`**, status em tempo real (`subscribeToPvpRoom` + fallback polling 4s) e `Cancelar Sala`.
   - **Entrar com Código:** input normalizado de 6 caracteres + banner automático para links `?sala=CODIGO`.
   - Mantém exigência de login Google + deck completo de 8 cartas.
3. **Desafios ao Vivo (Salas Abertas):**
   - Lista compacta das salas públicas abertas (`status = 'waiting'`, `is_public = true`, últimos 15 minutos) via RPC `get_open_pvp_rooms()`.
   - Botão **`Desafiar`** para entrar em 1 toque e botão discreto de atualização manual (exibe uma única linha discreta quando vazio e badge numérico na aba `PvP` quando há salas abertas).
4. **Ranking PvP (somente vitórias):**
   - Consumido via RPC `get_pvp_ranking()` (`SECURITY DEFINER`, `set search_path = public`), retornando apenas campos públicos (`id`, `display_name`, `avatar_url`, `level`, `wins_pvp`).
   - Filtra **somente jogadores que já jogaram PvP** (`wins_pvp > 0` ou presença em sala finalizada de `public.pvp_rooms`).
   - Ordenação: `wins_pvp DESC`, `level DESC`, `display_name ASC`.
   - **Sem coluna de derrotas**: 1º, 2º e 3º recebem badges **Ouro**, **Prata** e **Bronze**; 4º em diante em lista enumerada (`4.`, `5.`, `6.`...). Destaque sutil (`Você`) na linha do jogador logado.
5. **Últimos Duelos (Mini-feed):**
   - Consumido via RPC `get_recent_pvp_matches(limit_count)` com os últimos 8 duelos finalizados (ex.: `Yago venceu Renan · há 10 min`), usando apenas `display_name` dos jogadores.

### Aba `PvE`
Preservada integralmente com todas as fases (`OPPONENT_PRESETS`), recompensas *First Clear* / Modo Treino e o **Desafio do Criador** (`creator_challenge`) com selo `Promo #XXX`.

## Regras de Combate & Economia (Intactas)
- `src/game/arenaEngine.ts` inalterado.
- PvP concede estritamente **`0 moedas / 0 XP`** e não altera `clearedPveIds`.
- Duelos PvP funcionam de forma determinística via `seed` compartilhada + log ordenado em `pvp_room_actions` + broadcast Realtime.

## Experiência Ao Vivo no PvP (`BattleArena.tsx` + `src/services/pvp.ts`)
- **Revanche em 1 toque (somente PvP):**
  - Na tela final de Vitória/Derrota do PvP, fluxo sincronizado via Broadcast Realtime (`rematch_request`, `rematch_start`, `rematch_declined`) no canal da própria sala.
  - Um jogador toca em **`Pedir Revanche`** → botão muda para **`Aguardando oponente...`**; o outro recebe o aviso **`"Oponente pediu revanche!"`** com o botão **`Aceitar Revanche`**.
  - Quando ambos aceitam, o host cria automaticamente uma nova sala privada (`is_public = false`, nova `seed`, novo código e mesmos decks) via `createPvpRematchRoom()` e envia `rematch_start`, levando ambos direto para a nova partida sem voltar ao lobby.
  - Se um jogador sair clicando em **`OK`**, envia `rematch_declined` para liberar o botão `OK` do outro lado (com timeout de segurança de 12s em `starting`).
- **Emotes / Reações rápidas (somente PvP):**
  - Botão discreto no HUD inferior do jogador (oculto no PvE) abrindo popover compacto com 4 reações prontas: `👏 Boa jogada`, `😂 Freguês`, `😱 Eita!` e `🫡 GG`.
  - Enviadas exclusivamente via Broadcast Realtime (`pvp_emote`), sem persistência no banco de dados.
  - Balão curto próximo ao HUD de quem enviou (~2.5s), **cooldown de 3 segundos** por jogador e animação suave respeitando `prefers-reduced-motion`.
  - Todos os timers, estados de revanche e balões são limpos automaticamente ao sair da partida, iniciar revanche ou desmontar o componente.

## Supabase (`supabase/schema.sql`)
- Coluna `is_public boolean not null default true` em `public.pvp_rooms` (migração idempotente com `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`) + índice `idx_pvp_rooms_open_public`.
- RPCs `SECURITY DEFINER` com `set search_path = public`:
  - `public.get_pvp_ranking()`
  - `public.get_open_pvp_rooms()`
  - `public.get_recent_pvp_matches(limit_count int default 8)`
- Permissões explícitas `GRANT EXECUTE ... TO authenticated;` (com `REVOKE ALL ... FROM public;`).

## Serviço PvP (`src/services/pvp.ts`)
- `createPvpRoom(deckSnapshot, hostName, { isPublic })` com padrão `isPublic = true`.
- Novos helpers e RPCs tipadas: `fetchPvpRanking()`, `fetchOpenPvpRooms()`, `fetchRecentPvpMatches(limitCount)`, `mapRankingRows()`, `mapOpenRoomRows()`, `mapRecentMatchRows()`, `findPlayerRankingPosition()` e `formatRelativeTimePtBr()`.
