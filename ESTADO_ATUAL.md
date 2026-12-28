# Estado Atual — AmigoDex (Temporada 1: PalHeimMon)

> Documento de referência rápida sobre o estado real implementado no repositório.

## Arquitetura & Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Framer Motion, Lucide React
- **Backend / Realtime / Auth:** Supabase (PostgreSQL + RLS + RPCs `SECURITY DEFINER`, Google OAuth, Supabase Realtime para PvP)
- **PWA:** `vite-plugin-pwa` (`registerType: 'autoUpdate'`, cache offline de assets e cartas, reload seguro na troca de Service Worker)
- **Hospedagem / Cache HTTP (Cloudflare Pages):** `public/_headers` força revalidação em `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest` e `/registerSW.js`, mantendo cache longo apenas em `/assets/*` (com hash).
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
- **Clears Coletivos por Fase (Opção 3 — `src/components/PveStageClearsBar.tsx`):**
  - Mantém o layout atual dos cards intacto e adiciona apenas uma micro-linha discreta logo acima do botão de batalha: `1º: <Nome> (Xr)` (autor do primeiro clear em ordem cronológica) + contador de clears (ex.: `3 clears`) e chevron de expansão (`aria-expanded`).
  - Ao expandir/tocar, exibe um painel compacto e rolável listando quem já concluiu a fase em ordem cronológica (`cleared_at ASC`), com selo dourado `1º`, destaque `(Você)` no usuário logado, melhor marca de rounds (`Xr`) e tempo relativo em pt-BR.
  - Em fases sem conclusões, exibe apenas uma linha discreta `Sem clears ainda` sem inflar a altura no mobile (`393×852`).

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
- Coluna `is_test_account boolean not null default false` em `public.profiles` (migração idempotente com índice parcial `idx_profiles_is_test_account`), protegida pelo trigger `prevent_is_admin_escalation()` (somente `service_role` ou SQL direto no painel).
- **Exclusão sistêmica de contas de teste** (iniciando por `sann labs`):
  - **Cartas numeradas (`renan_sousa_criador_mitica` e futuras):** trigger `trg_enforce_test_account_no_serial` força `serial_number = NULL` em `public.user_cards` para contas de teste; índice único parcial `idx_user_cards_card_serial_unique` garante unicidade apenas para seriais oficiais (`WHERE serial_number IS NOT NULL`); `claim_creator_card()` não consome sequence nem atribui número para `is_test_account = true` e usa `pg_advisory_xact_lock` para contas reais; `get_numbered_card_series_summary()` contabiliza apenas claims oficiais.
  - **Hub PvP:** `get_pvp_ranking()`, `get_open_pvp_rooms()` e `get_recent_pvp_matches()` excluem contas/partidas envolvendo `is_test_account = true`.
  - **Clears coletivos PvE:** `record_pve_stage_clear()` ignora gravações de `is_test_account = true`; backfill e `get_pve_stage_clears_summary()` filtram apenas `p.is_test_account = false`.
- Coluna `is_public boolean not null default true` em `public.pvp_rooms` (migração idempotente com `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`) + índice `idx_pvp_rooms_open_public`.
- Tabela `public.pve_stage_clears` (1 linha por `stage_id` + `user_id`, com `rounds >= 1`, `cleared_at timestamptz default now()`, índices `idx_pve_stage_clears_stage_cleared_at` e `idx_pve_stage_clears_cleared_at`, RLS habilitado e backfill idempotente a partir de vitórias PvE em `public.battles`, excluindo contas de teste).
- RPCs `SECURITY DEFINER` com `set search_path = public`:
  - `public.claim_creator_card(p_card_id text default 'renan_sousa_criador_mitica')`
  - `public.get_numbered_card_series_summary(p_card_id text default 'renan_sousa_criador_mitica')`
  - `public.get_pvp_ranking()`
  - `public.get_open_pvp_rooms()`
  - `public.get_recent_pvp_matches(limit_count int default 8)`
  - `public.record_pve_stage_clear(p_stage_id text, p_rounds int)` — registra/atualiza o clear do usuário autenticado preservando o `cleared_at` original do primeiro clear e mantendo o menor `rounds` (`LEAST`).
  - `public.get_pve_stage_clears_summary()` — retorna apenas campos públicos seguros (`stage_id`, `user_id`, `display_name`, `rounds`, `cleared_at`) ordenados cronologicamente, sem expor e-mail nem colunas sensíveis de `profiles`.
- Permissões explícitas `GRANT EXECUTE ... TO authenticated;` (com `REVOKE ALL ... FROM public;`).

## Serviço de Clears PvE (`src/services/pveClears.ts`)
- Helpers puros e tipados: `normalizePveRounds()`, `mapPveStageClearRows()`, `groupPveStageClearsByStage()`, `mergeLocalPveStageClear()`, `formatPveClearCountLabel()`, `formatPveRoundsCompact()`, `formatPveRoundsLabel()`.
- Wrappers de RPC: `recordPveStageClear(stageId, rounds)` e `fetchPveStageClearsSummary()`.
- Integrado em `src/services/repository.ts` dentro de `syncBattleToSupabase()` (apenas vitórias em modos PvE/`raid`/`creator_challenge`, preservando integralmente `cleared_pve_ids` e `battles`). Expõe `waitForPendingSupabaseSync()` para atualizar a UI após o fim do duelo.

## Serviço PvP (`src/services/pvp.ts`)
- `createPvpRoom(deckSnapshot, hostName, { isPublic })` com padrão `isPublic = true`.
- Novos helpers e RPCs tipadas: `fetchPvpRanking()`, `fetchOpenPvpRooms()`, `fetchRecentPvpMatches(limitCount)`, `mapRankingRows()`, `mapOpenRoomRows()`, `mapRecentMatchRows()`, `findPlayerRankingPosition()` e `formatRelativeTimePtBr()`.

## PWA Auto-Update & Cache HTTP (Cloudflare Pages)
- **`vite.config.ts` (`vite-plugin-pwa`):** configurado com `registerType: 'autoUpdate'`, `injectRegister: null` (evita registro duplicado fora do app) e `workbox` com `skipWaiting: true`, `clientsClaim: true` e `cleanupOutdatedCaches: true`.
- **`src/main.tsx` (`virtual:pwa-register`):** registra o Service Worker via `registerSW({ immediate: true })`, escuta `controllerchange` para recarregar uma única vez quando uma nova versão assume o controle (ignorando a primeira instalação e com guarda em memória + cooldown de 10s em `sessionStorage` para evitar loops), e verifica atualizações ao voltar à aba (`visibilitychange`) e a cada 30 min.
- **`public/_headers` (copiado para `dist/_headers` no build):**
  - `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest`, `/registerSW.js` → `Cache-Control: no-cache, no-store, must-revalidate`
  - `/assets/*` → `Cache-Control: public, max-age=31536000, immutable`
  - `/cards/*` → `Cache-Control: public, max-age=86400, must-revalidate`
