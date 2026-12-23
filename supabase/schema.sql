-- ============================================================
-- AmigoDex — Schema Oficial para Supabase (Postgres + Auth)
-- Temporada 1: PalHeimMon - Os Arautos da Discórdia Quântica
-- Acesso aberto (sem whitelist) · Script 100% idempotente
-- ============================================================

-- 1. Perfis (sincronizado com Google Login / auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_url text,
  level integer not null default 1,
  xp integer not null default 0,
  coins integer not null default 100,
  wins_pve integer not null default 0,
  wins_pvp integer not null default 0,
  creator_challenge_cleared boolean not null default false,
  is_admin boolean not null default false,
  is_test_account boolean not null default false,
  has_chosen_starter boolean not null default false,
  last_daily_pack_date text,
  last_weekly_coin_pack_at timestamptz,
  packs_opened_count integer not null default 0,
  packs_since_rare integer not null default 0,
  cleared_pve_ids text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- Migrações idempotentes para bancos já existentes
alter table public.profiles add column if not exists has_chosen_starter boolean not null default false;
alter table public.profiles add column if not exists last_daily_pack_date text;
alter table public.profiles add column if not exists last_weekly_coin_pack_at timestamptz;
alter table public.profiles add column if not exists packs_opened_count integer not null default 0;
alter table public.profiles add column if not exists packs_since_rare integer not null default 0;
alter table public.profiles add column if not exists cleared_pve_ids text[] not null default '{}';
alter table public.profiles add column if not exists is_test_account boolean not null default false;
alter table public.profiles drop column if exists is_whitelisted;

create index if not exists idx_profiles_is_test_account
  on public.profiles (is_test_account)
  where is_test_account = true;

-- 2. Temporadas / Coleções
create table if not exists public.seasons (
  id text primary key,
  name text not null,
  is_active boolean not null default true,
  released_at timestamptz not null default now()
);

-- 3. Catálogo de Cartas (seed inicial + painel /admin)
create table if not exists public.cards (
  id text primary key,
  season_id text not null references public.seasons(id),
  character_slug text not null,
  name text not null,
  subtitle text,
  rarity text not null check (rarity in ('comum','incomum','rara','epica','mitica')),
  card_kind text not null default 'miniao' check (card_kind in ('miniao','acessorio')),
  is_promo boolean not null default false, -- promo não cai em pacote diário
  pity_only boolean not null default false,
  is_tier1_base boolean not null default false,
  primary_type text not null check (primary_type in ('tanque','fisico','suporte','magia')),
  secondary_type text, -- legado (sempre null no sistema de tipo único)
  base_hp integer not null,
  base_atk integer not null,
  base_def integer not null,
  base_spd integer not null,
  cost integer not null default 1,
  passive_tier text not null default 'none',
  has_taunt boolean not null default false,
  has_shield boolean not null default false,
  has_charge boolean not null default false,
  passive_name text not null,
  passive_desc text not null,
  moves jsonb not null default '[]'::jsonb,
  image_url text not null,
  created_at timestamptz not null default now()
);

-- Migrações idempotentes para bancos já existentes
alter table public.cards add column if not exists card_kind text not null default 'miniao';
alter table public.cards add column if not exists cost integer not null default 1;
alter table public.cards add column if not exists passive_tier text not null default 'none';
alter table public.cards add column if not exists has_taunt boolean not null default false;
alter table public.cards add column if not exists has_shield boolean not null default false;
alter table public.cards add column if not exists has_charge boolean not null default false;
alter table public.cards add column if not exists is_tier1_base boolean not null default false;
alter table public.cards add column if not exists pity_only boolean not null default false;

alter table public.cards drop constraint if exists cards_card_kind_check;
alter table public.cards add constraint cards_card_kind_check
  check (card_kind in ('miniao','acessorio'));

-- 4. Inventário de Cartas por Jogador (cópias repetidas = evolução)
create table if not exists public.user_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  card_id text not null references public.cards(id) on delete cascade,
  copies integer not null default 1,
  stage integer not null default 1 check (stage between 1 and 4),
  serial_number integer, -- ex.: #001, #002 para cartas promo como Criador do AmigoDex
  unlocked_at timestamptz not null default now(),
  unique (user_id, card_id)
);

-- Sequência oficial para numeração da Carta do Criador
create sequence if not exists public.creator_card_serial_seq start 1;

-- 5. Decks do Jogador (múltiplos decks salvos, até 5 por jogador, 0..8 cartas + 1 acessório opcional)
create table if not exists public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_deck_id text not null default 'deck_principal',
  name text not null default 'Deck Principal',
  card_ids text[] not null check (cardinality(card_ids) between 0 and 8),
  accessory_card_id text references public.cards(id) on delete set null,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (user_id, client_deck_id)
);

-- Migrações idempotentes para bancos já existentes
alter table public.decks add column if not exists client_deck_id text not null default 'deck_principal';
alter table public.decks add column if not exists accessory_card_id text references public.cards(id) on delete set null;

alter table public.decks drop constraint if exists decks_card_ids_check;
alter table public.decks add constraint decks_card_ids_check
  check (cardinality(card_ids) between 0 and 8);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'decks_user_id_client_deck_id_key'
      and conrelid = 'public.decks'::regclass
  ) then
    alter table public.decks
      add constraint decks_user_id_client_deck_id_key unique (user_id, client_deck_id);
  end if;
end;
$$;

-- 6. Histórico de Pacotes (diários, comprados com moedas e recompensas)
create table if not exists public.pack_openings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  opened_on date not null default current_date,
  source text not null default 'daily' check (source in ('daily','coins','pve_reward','raid_reward','admin_gift')),
  card_ids text[] not null,
  created_at timestamptz not null default now()
);

alter table public.pack_openings drop constraint if exists pack_openings_source_check;
alter table public.pack_openings add constraint pack_openings_source_check
  check (source in ('daily','coins','pve_reward','raid_reward','admin_gift'));

-- 7. Registro de Batalhas (PvE / Desafio do Criador / Raid / PvP)
create table if not exists public.battles (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('pve','creator_challenge','raid','pvp')),
  opponent_id text not null,
  won boolean not null,
  turns integer not null default 1,
  created_at timestamptz not null default now()
);

-- 7b. Salas PvP por Código Compartilhável (Item 4A — Supabase Realtime + Postgres)
create table if not exists public.pvp_rooms (
  code text primary key,
  host_id uuid not null references public.profiles(id) on delete cascade,
  host_name text not null,
  guest_id uuid references public.profiles(id) on delete set null,
  guest_name text,
  host_deck jsonb not null,
  guest_deck jsonb,
  seed integer not null,
  status text not null default 'waiting' check (status in ('waiting','playing','finished','abandoned')),
  is_public boolean not null default true,
  winner_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Migração idempotente para bancos já existentes
alter table public.pvp_rooms add column if not exists is_public boolean not null default true;

create index if not exists idx_pvp_rooms_status on public.pvp_rooms (status);
create index if not exists idx_pvp_rooms_open_public on public.pvp_rooms (status, is_public, created_at desc);

create or replace function public.touch_pvp_rooms_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_touch_pvp_rooms_updated_at on public.pvp_rooms;
create trigger trg_touch_pvp_rooms_updated_at
  before update on public.pvp_rooms
  for each row execute procedure public.touch_pvp_rooms_updated_at();

create table if not exists public.pvp_room_actions (
  id bigserial primary key,
  room_code text not null references public.pvp_rooms(code) on delete cascade,
  seq integer not null,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  action jsonb not null,
  created_at timestamptz not null default now(),
  unique (room_code, seq)
);

create index if not exists idx_pvp_room_actions_room_seq on public.pvp_room_actions (room_code, seq);

-- Publicação Realtime idempotente para Postgres Changes em pvp_rooms
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'pvp_rooms'
    ) then
      alter publication supabase_realtime add table public.pvp_rooms;
    end if;
  end if;
end;
$$;

-- 7c. Registro coletivo de conclusões PvE por fase (1 linha por usuário/fase)
create table if not exists public.pve_stage_clears (
  id uuid primary key default gen_random_uuid(),
  stage_id text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rounds integer not null check (rounds >= 1),
  cleared_at timestamptz not null default now(),
  unique (stage_id, user_id)
);

create index if not exists idx_pve_stage_clears_stage_cleared_at
  on public.pve_stage_clears (stage_id, cleared_at asc);

create index if not exists idx_pve_stage_clears_cleared_at
  on public.pve_stage_clears (cleared_at asc);

-- Backfill idempotente de vitórias PvE já registradas em public.battles (exclui contas de teste)
insert into public.pve_stage_clears (stage_id, user_id, rounds, cleared_at)
select
  b.opponent_id as stage_id,
  b.player_id as user_id,
  greatest(1, min(b.turns)) as rounds,
  min(b.created_at) as cleared_at
from public.battles b
inner join public.profiles p on p.id = b.player_id
where b.won = true
  and b.mode in ('pve', 'raid', 'creator_challenge')
  and nullif(trim(b.opponent_id), '') is not null
  and p.is_test_account = false
group by b.opponent_id, b.player_id
on conflict (stage_id, user_id) do nothing;

-- 8. Seed da Temporada 1
insert into public.seasons (id, name, is_active)
values ('t1-palheimmon', 'PalHeimMon — Os Arautos da Discórdia Quântica', true)
on conflict (id) do update set
  name = excluded.name,
  is_active = excluded.is_active;

-- 9. Seed completo do Catálogo de Cartas (INITIAL_CARDS — 17 cartas da Temporada 1)
insert into public.cards (
  id,
  season_id,
  character_slug,
  name,
  subtitle,
  rarity,
  card_kind,
  is_promo,
  pity_only,
  is_tier1_base,
  primary_type,
  secondary_type,
  base_hp,
  base_atk,
  base_def,
  base_spd,
  cost,
  passive_tier,
  has_taunt,
  has_shield,
  has_charge,
  passive_name,
  passive_desc,
  moves,
  image_url
)
values
  ('renan_sousa_t1', 't1-palheimmon', 'renan_sousa', 'Renan Sousa', 'Regenego Tático', 'comum', 'miniao', false, false, true, 'magia', null, 2, 1, 66, 88, 1, 'light', false, false, false, 'Mestre das Figurinhas', 'Entrada: causa 1 de dano a uma carta inimiga aleatória.', '[{"id":"renan_m1","name":"Rajada de 80 Imagens","type":"magia","ignoreDefPct":0.15,"description":"Chuva de figurinhas polêmicas sobre o alvo."},{"id":"renan_m2","name":"Torcida pro Dia de Treino","type":"magia","description":"Irrita profundamente o oponente em busca de tilt."},{"id":"renan_m3","name":"Ash do Velho Testamento","type":"magia","critChanceBonus":0.2,"description":"Ataque nostálgico anos 2000."}]'::jsonb, '/cards/renan_sousa.webp'),
  ('jonathan_t1', 't1-palheimmon', 'jonathan', 'Jonathan', 'Aparição Lendária', 'comum', 'miniao', false, false, true, 'fisico', null, 1, 2, 60, 96, 1, 'light', false, false, true, 'Aparição Lendária', 'Investida (ataca no turno em que entra).', '[{"id":"jonathan_m1","name":"Drop Surpresa","type":"fisico","description":"Surge do nada e acerta no mesmo segundo."},{"id":"jonathan_m2","name":"Vulto do Chat","type":"fisico","description":"Manda uma mensagem lendária e some por semanas."}]'::jsonb, '/cards/jonathan.webp'),
  ('davisao_t1', 't1-palheimmon', 'davisao', 'Davisão', 'Bom Dia, Família', 'comum', 'miniao', false, false, true, 'suporte', null, 3, 2, 84, 72, 2, 'light', false, false, false, 'Teste da Garrafinha', 'Entrada: se houver aliado Tanque ou Físico em campo, concede +1 de Vida a um deles; caso contrário, cura +1 do Herói.', '[{"id":"davisao_m1","name":"Bom Dia, Família 🌹","type":"suporte","healAmount":1,"description":"Cumprimento gentil que mantém o foco."},{"id":"davisao_m2","name":"Extensão /hunt & Milotic","type":"suporte","critChanceBonus":0.2,"description":"Ataque preciso com brilho de Shiny Feebas."},{"id":"davisao_m3","name":"Projeto Embarcado às 3h","type":"suporte","description":"Ataque concentrado movido a café solúvel."}]'::jsonb, '/cards/davisao.webp'),
  ('matheus_jean_t1', 't1-palheimmon', 'matheus_jean', 'Matheus Jean', 'Engenheiro de Automação', 'comum', 'miniao', false, false, true, 'suporte', null, 3, 2, 70, 86, 2, 'medium', false, false, false, 'Script de Auto-Hunt', 'Ao fim de cada turno seu, cura +1 de Vida nesta carta.', '[{"id":"mj_m1","name":"Streak de Arena (295/2)","type":"suporte","critChanceBonus":0.15,"description":"Golpe preciso com leitura de Clash."},{"id":"mj_m2","name":"Bot FarmPontos","type":"suporte","description":"Script de farm constante rodando em Twitch e Kick."},{"id":"mj_m3","name":"Celular Estilhaçado","type":"suporte","ignoreDefPct":0.2,"description":"Ataque rápido direto no ponto fraco."}]'::jsonb, '/cards/matheus_jean.webp'),
  ('maga_t1', 't1-palheimmon', 'maga', 'Maga', 'Vinho na Sala VIP', 'comum', 'miniao', false, false, true, 'suporte', null, 4, 1, 84, 72, 2, 'medium', false, false, false, 'Dividendos Trimestrais', 'Ao fim de cada turno seu, cura +1 de Vida do seu Herói.', '[{"id":"maga_m1","name":"Passivo Oculto","type":"suporte","ignoreDefPct":0.2,"description":"Comentário seco que atravessa a defesa inimiga."},{"id":"maga_m2","name":"Vinho na Sala VIP","type":"suporte","healAmount":1,"description":"Acalma o confronto e rende dividendos."},{"id":"maga_m3","name":"Ordem de Compra 10k","type":"suporte","description":"Ataque estratégico de dividendos."}]'::jsonb, '/cards/maga.webp'),
  ('vinicius_cintra_t1', 't1-palheimmon', 'vinicius_cintra', 'Vinícius Cintra', 'Embaixador da Paz', 'comum', 'miniao', false, false, true, 'suporte', null, 3, 1, 78, 74, 2, 'medium', false, false, false, 'Declarada a Paz!', 'Entrada: cura +2 de Vida de uma carta aliada ferida (ou do seu Herói se nenhuma estiver ferida).', '[{"id":"vc_m1","name":"Tratado de Trégua","type":"suporte","healAmount":2,"description":"Restaura o fôlego dos aliados na mesa."},{"id":"vc_m2","name":"Boa Vibração","type":"suporte","description":"Baixa a temperatura de qualquer discussão."}]'::jsonb, '/cards/vinicius_cintra.webp'),
  ('rafael_foscolo_t1', 't1-palheimmon', 'rafael_foscolo', 'Rafael Foscolo', 'Punhos Arcanos', 'comum', 'miniao', false, false, true, 'magia', null, 4, 1, 86, 64, 2, 'light', true, false, false, 'Guarda Arcana', 'Provocar. Recebe -1 de dano de cartas Físico (mín. 1).', '[{"id":"rf_m1","name":"Bloqueio de Manopla","type":"magia","description":"Segura a linha de frente com blindagem arcana."},{"id":"rf_m2","name":"Pulso de Contenção","type":"magia","description":"Absorve e reduz o impacto de cartas Físico."}]'::jsonb, '/cards/rafael_foscolo.webp'),
  ('pinto_t1', 't1-palheimmon', 'pinto', 'Pinto', 'Rei do Truco & Plantão', 'comum', 'miniao', false, false, true, 'tanque', null, 5, 2, 88, 58, 3, 'medium', true, false, false, 'Projeto Shape', 'Provocar. Ao sobreviver a um ataque, cura +1 de Vida se houver um aliado Suporte em campo.', '[{"id":"pinto_m1","name":"Truco Valendo Tudo","type":"tanque","doubleDmgChance":0.3,"description":"Blefe arriscado na mesa de truco."},{"id":"pinto_m2","name":"Alguém Joga Uminha?","type":"tanque","description":"Investida pesada chamando a galera pro LoL/CS."},{"id":"pinto_m3","name":"Vingança da Correntinha","type":"tanque","lowHpBonus":true,"description":"Fúria concentrada quando o HP está baixo."}]'::jsonb, '/cards/pinto.webp'),
  ('thomas_t1', 't1-palheimmon', 'thomas', 'Thomas', 'Executivo Evosolar', 'comum', 'miniao', false, false, true, 'tanque', null, 4, 2, 84, 68, 2, 'light', true, false, false, 'Mão de Vaca', 'Provocar. Não dou nada, não recebo nada.', '[{"id":"thomas_m1","name":"Pede Ban pro Admin","type":"tanque","description":"Pressão direta sem filtro no chat."},{"id":"thomas_m2","name":"Check-in 7h / 19h / 22h","type":"tanque","defBuffPct":0.2,"description":"Disciplina solar que reforça a guarda."},{"id":"thomas_m3","name":"Dia de Sol Sem Chuva","type":"tanque","critChanceBonus":0.15,"description":"Ataque solar concentrado."}]'::jsonb, '/cards/thomas.webp'),
  ('juka_t1', 't1-palheimmon', 'juka', 'Juka', 'Jukas Mentality', 'comum', 'miniao', false, false, true, 'magia', null, 4, 3, 74, 85, 3, 'light', false, false, false, 'Jukas Mentality', 'Entrada: se houver outro aliado Magia em campo, causa 2 de dano a uma carta inimiga aleatória.', '[{"id":"juka_m1","name":"Sepa Depois","type":"magia","defBuffPct":0.15,"description":"Ataque despretensioso com calma de Outlands."},{"id":"juka_m2","name":"27 Shinies, 0 Capturas","type":"magia","description":"Descarrega a frustração do RNG no alvo."},{"id":"juka_m3","name":"Alakazam de Outlands","type":"magia","description":"Explosão psíquica e elétrica (\"Dia de Hospício!\")."}]'::jsonb, '/cards/juka.webp?v=2'),
  ('erick_gordao_t1', 't1-palheimmon', 'erick_gordao', 'Erick Gordão', 'Alquimista das Bolhas', 'comum', 'miniao', false, false, true, 'fisico', null, 2, 4, 66, 84, 3, 'medium', false, false, false, 'Mistura Borbulhante', 'Sempre que destrói uma carta inimiga, ganha +1 de Ataque.', '[{"id":"erick_gordao_m1","name":"Poção de Espuma","type":"fisico","description":"Aumenta a potência da mistura a cada baixa adversária."},{"id":"erick_gordao_m2","name":"Joinha Quântico","type":"fisico","description":"Chega sorrindo no laboratório e vira a mesa."}]'::jsonb, '/cards/erick_gordao.webp'),
  ('daniel_frodo_t1', 't1-palheimmon', 'daniel_frodo', 'Daniel Frodo', 'Só Responde no Discas', 'comum', 'miniao', false, false, true, 'fisico', null, 3, 5, 72, 80, 4, 'medium', false, true, false, 'Só Responde no Discas', 'Entra em campo com Escudo.', '[{"id":"df_m1","name":"Modo Invisível","type":"fisico","description":"Ignora o Zap e aparece protegido no Discord."},{"id":"df_m2","name":"Call Privada","type":"fisico","description":"Golpe limpo protegido por fone fechado."}]'::jsonb, '/cards/daniel_frodo.webp'),
  ('victor_t1', 't1-palheimmon', 'victor', 'Victor', 'Baleia de Ragnarok', 'comum', 'miniao', false, false, true, 'fisico', null, 5, 4, 64, 82, 4, 'medium', false, false, false, 'Baleia de Ragnarok', 'Tem +1 de Ataque enquanto estiver com mais da metade da Vida.', '[{"id":"victor_m1","name":"Montagem Face-Swap (IA)","type":"fisico","enemyAtkDebuffPct":0.1,"description":"Embaralha a identidade do oponente na mesa."},{"id":"victor_m2","name":"Análise do CFO","type":"fisico","enemyDefDebuffPct":0.15,"description":"Pressão estratégica sobre a linha inimiga."},{"id":"victor_m3","name":"One Time Fee de 10k","type":"fisico","description":"Golpe pesado direto no orçamento adversário."}]'::jsonb, '/cards/victor.webp'),
  ('matheux_t1', 't1-palheimmon', 'matheux', 'MatheuX', 'Arauto das 4 Contas', 'comum', 'miniao', false, false, true, 'suporte', null, 5, 4, 72, 82, 4, 'medium', false, false, false, 'RNG Boostado da Alt', 'Entrada: 50% de ganhar +1/+1 (Shiny!) ou 50% de curar +2 de Vida do seu Herói.', '[{"id":"matheux_m1","name":"4 Contas VIP","type":"suporte","description":"Pressão constante na arena.","ignoreDefPct":0.15},{"id":"matheux_m2","name":"Café do Marido Troféu","type":"suporte","healAmount":2,"atkBuffPct":0.15,"description":"Serve pão caseiro da Airfryer e recupera +2 HP."},{"id":"matheux_m3","name":"Nincada por 300 Gemas","type":"suporte","description":"Impacto inesperado na mesa."}]'::jsonb, '/cards/matheux.webp'),
  ('yago_t1', 't1-palheimmon', 'yago', 'Yago', 'Ditador do PalHeimMon', 'comum', 'miniao', false, false, true, 'tanque', null, 6, 5, 82, 72, 5, 'strong', true, false, false, 'Autoridade de Admin', 'Provocar. 1x por partida, evita dano fatal ficando com 1 de Vida.', '[{"id":"yago_m1","name":"Martelo do Ban","type":"tanque","description":"Impacto sólido com autoridade absoluta de admin."},{"id":"yago_m2","name":"Apagão da Enel","type":"tanque","enemyAtkDebuffPct":0.12,"description":"Corta a energia da arena por um instante."},{"id":"yago_m3","name":"Motor do Portão","type":"tanque","description":"Investida pesada do chefe lendário do terreno."}]'::jsonb, '/cards/yago.webp'),
  ('renan_sousa_criador_mitica', 't1-palheimmon', 'renan_sousa', 'Renan Sousa', 'Criador do AmigoDex', 'mitica', 'miniao', true, false, false, 'magia', null, 7, 6, 78, 94, 6, 'strong', false, true, false, 'Arquiteto Quântico', 'Entrada: causa 1 de dano em todas as cartas inimigas e ganha Escudo.', '[{"id":"rc_m1","name":"Código Fonte Quântico","type":"magia","ignoreDefPct":0.2,"description":"Reescreve as regras da arena."},{"id":"rc_m2","name":"Tempestade Regenego","type":"magia","critChanceBonus":0.25,"description":"Descarga elétrica de alta voltagem."},{"id":"rc_m3","name":"Selo da Temporada 1","type":"magia","healAmount":2,"description":"Golpe mítico exclusivo que drena energia (+2 HP)."}]'::jsonb, '/cards/renan_sousa_criador_mitica.webp'),
  ('amizade_rara', 't1-palheimmon', 'amizade', 'Amizade', 'Em Nome da Amizade', 'rara', 'acessorio', false, true, false, 'suporte', null, 0, 0, 0, 0, 2, 'strong', false, false, false, 'Em nome da AMIZAAAAAAAADE!', 'Todos os seus aliados em campo ganham +1/+1. Se Yago e Victor forem os únicos aliados no seu campo, ambos ganham +2/+2 e Escudo.', '[]'::jsonb, '/cards/amizade.webp')
on conflict (id) do update set
  season_id = excluded.season_id,
  character_slug = excluded.character_slug,
  name = excluded.name,
  subtitle = excluded.subtitle,
  rarity = excluded.rarity,
  card_kind = excluded.card_kind,
  is_promo = excluded.is_promo,
  pity_only = excluded.pity_only,
  is_tier1_base = excluded.is_tier1_base,
  primary_type = excluded.primary_type,
  secondary_type = excluded.secondary_type,
  base_hp = excluded.base_hp,
  base_atk = excluded.base_atk,
  base_def = excluded.base_def,
  base_spd = excluded.base_spd,
  cost = excluded.cost,
  passive_tier = excluded.passive_tier,
  has_taunt = excluded.has_taunt,
  has_shield = excluded.has_shield,
  has_charge = excluded.has_charge,
  passive_name = excluded.passive_name,
  passive_desc = excluded.passive_desc,
  moves = excluded.moves,
  image_url = excluded.image_url;

-- 9b. Seed idempotente da carta Enrico (Leva 2 — /cards/enrico.webp)
insert into public.cards (
  id,
  season_id,
  character_slug,
  name,
  subtitle,
  rarity,
  card_kind,
  is_promo,
  pity_only,
  is_tier1_base,
  primary_type,
  secondary_type,
  base_hp,
  base_atk,
  base_def,
  base_spd,
  cost,
  passive_tier,
  has_taunt,
  has_shield,
  has_charge,
  passive_name,
  passive_desc,
  moves,
  image_url
)
values (
  'enrico',
  't1-palheimmon',
  'enrico',
  'Enrico',
  'Mercador do Gengar',
  'comum',
  'miniao',
  false,
  false,
  true,
  'fisico',
  null,
  3,
  3,
  70,
  82,
  3,
  'medium',
  false,
  false,
  false,
  'Olho de Mercado (550M)',
  'Sempre que destrói uma carta inimiga, ganha +1 de Ataque.',
  '[{"id":"enrico_m1","name":"Giro de 550 Milhões","type":"fisico","description":"Valoriza seu poder de ataque a cada baixa adversária."},{"id":"enrico_m2","name":"Linhas Perdidas","type":"fisico","description":"Solta uma frase cirúrgica no meio da treta e vira o jogo."}]'::jsonb,
  '/cards/enrico.webp'
)
on conflict (id) do nothing;

-- 9c. Seed idempotente da carta Leonardo Ceschin (Leva 2 — /cards/leonardo_ceschin.webp)
insert into public.cards (
  id,
  season_id,
  character_slug,
  name,
  subtitle,
  rarity,
  card_kind,
  is_promo,
  pity_only,
  is_tier1_base,
  primary_type,
  secondary_type,
  base_hp,
  base_atk,
  base_def,
  base_spd,
  cost,
  passive_tier,
  has_taunt,
  has_shield,
  has_charge,
  passive_name,
  passive_desc,
  moves,
  image_url
)
values (
  'leonardo_ceschin',
  't1-palheimmon',
  'leonardo_ceschin',
  'Leonardo Ceschin',
  'Diplomata do Grupo',
  'comum',
  'miniao',
  false,
  false,
  true,
  'tanque',
  null,
  4,
  1,
  80,
  65,
  2,
  'light',
  true,
  false,
  false,
  'Paz Sim, Violência Não',
  'Provocar. Entrada: se houver outro aliado Tanque ou Suporte em campo, ganha +1 de Vida.',
  '[]'::jsonb,
  '/cards/leonardo_ceschin.webp'
)
on conflict (id) do nothing;

-- 10. Trigger: cria perfil automaticamente após Google Login (acesso aberto)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 11. Triggers de segurança: protege is_admin / is_test_account e impede serial oficial em contas de teste
create or replace function public.prevent_is_admin_escalation()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.is_admin is distinct from old.is_admin
     or new.is_test_account is distinct from old.is_test_account then
    if coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
       or auth.uid() is null then
      return new;
    end if;
    raise exception 'Apenas service_role ou SQL direto no painel pode alterar is_admin ou is_test_account.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_is_admin_escalation on public.profiles;
create trigger trg_prevent_is_admin_escalation
  before update on public.profiles
  for each row execute procedure public.prevent_is_admin_escalation();

create or replace function public.enforce_test_account_no_serial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.serial_number is not null and exists (
    select 1
    from public.profiles p
    where p.id = new.user_id
      and p.is_test_account = true
  ) then
    new.serial_number := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_test_account_no_serial on public.user_cards;
create trigger trg_enforce_test_account_no_serial
  before insert or update of user_id, serial_number on public.user_cards
  for each row execute procedure public.enforce_test_account_no_serial();

-- 11b. Saneamento idempotente de contas de teste e reenumeração oficial da Carta do Criador
update public.profiles p
set is_test_account = true
where regexp_replace(lower(trim(p.display_name)), '\s+', ' ', 'g') = 'sann labs'
   or exists (
     select 1
     from auth.users u
     where u.id = p.id
       and regexp_replace(
             lower(trim(coalesce(u.raw_user_meta_data->>'full_name', ''))),
             '\s+',
             ' ',
             'g'
           ) = 'sann labs'
   );

do $$
declare
  v_card_id constant text := 'renan_sousa_criador_mitica';
  v_needs_renumber boolean := false;
  v_offset integer := 0;
  v_max_serial integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('claim_numbered_card:' || v_card_id));

  -- Remove qualquer serial_number atribuído a contas de teste
  update public.user_cards uc
  set serial_number = null
  from public.profiles p
  where uc.user_id = p.id
    and p.is_test_account = true
    and uc.serial_number is not null;

  -- Remove clears coletivos PvE registrados por contas de teste
  delete from public.pve_stage_clears c
  using public.profiles p
  where c.user_id = p.id
    and p.is_test_account = true;

  -- Verifica se a série oficial precisa de reenumeração sequencial (1, 2, 3...)
  select exists (
    select 1
    from (
      select
        uc.serial_number,
        row_number() over (order by uc.serial_number asc, uc.unlocked_at asc, uc.id asc)::integer as target_serial
      from public.user_cards uc
      inner join public.profiles p on p.id = uc.user_id
      where uc.card_id = v_card_id
        and p.is_test_account = false
        and uc.serial_number is not null
    ) s
    where s.serial_number <> s.target_serial
  ) into v_needs_renumber;

  if v_needs_renumber then
    select coalesce(max(uc.serial_number), 0) + 1000000
    into v_offset
    from public.user_cards uc
    where uc.card_id = v_card_id
      and uc.serial_number is not null;

    -- Fase 1: desloca seriais oficiais para faixa temporária (evita conflito de UNIQUE)
    with ranked as (
      select
        uc.id,
        row_number() over (order by uc.serial_number asc, uc.unlocked_at asc, uc.id asc)::integer as target_serial
      from public.user_cards uc
      inner join public.profiles p on p.id = uc.user_id
      where uc.card_id = v_card_id
        and p.is_test_account = false
        and uc.serial_number is not null
    )
    update public.user_cards uc
    set serial_number = v_offset + r.target_serial
    from ranked r
    where uc.id = r.id;

    -- Fase 2: aplica numeração oficial definitiva (1, 2, 3...)
    update public.user_cards uc
    set serial_number = uc.serial_number - v_offset
    where uc.card_id = v_card_id
      and uc.serial_number >= v_offset;
  end if;

  -- Ressincroniza a sequence oficial com o maior serial válido restante
  select coalesce(max(uc.serial_number), 0)
  into v_max_serial
  from public.user_cards uc
  inner join public.profiles p on p.id = uc.user_id
  where uc.card_id = v_card_id
    and p.is_test_account = false
    and uc.serial_number is not null;

  if v_max_serial > 0 then
    perform setval('public.creator_card_serial_seq', v_max_serial, true);
  else
    perform setval('public.creator_card_serial_seq', 1, false);
  end if;
end;
$$;

-- Índice único parcial: impede duplicidade de serial oficial por carta permitindo NULL para contas de teste
create unique index if not exists idx_user_cards_card_serial_unique
  on public.user_cards (card_id, serial_number)
  where serial_number is not null;

-- 12. RPC: Conceder a Carta Mítica Exclusiva do Criador (ou futura carta numerada) sem consumir número para contas de teste
create or replace function public.claim_creator_card(p_card_id text default 'renan_sousa_criador_mitica')
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_card_id text := coalesce(nullif(trim(p_card_id), ''), 'renan_sousa_criador_mitica');
  v_is_test boolean := false;
  v_serial integer;
  v_max_serial integer := 0;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado';
  end if;

  select coalesce(p.is_test_account, false)
  into v_is_test
  from public.profiles p
  where p.id = v_uid;

  if coalesce(v_is_test, false) then
    insert into public.user_cards (user_id, card_id, copies, stage, serial_number)
    values (v_uid, v_card_id, 1, 1, null)
    on conflict (user_id, card_id) do update set
      serial_number = null;

    if v_card_id = 'renan_sousa_criador_mitica' then
      update public.profiles
      set creator_challenge_cleared = true
      where id = v_uid;
    end if;

    return null;
  end if;

  perform pg_advisory_xact_lock(hashtext('claim_numbered_card:' || v_card_id));

  select uc.serial_number into v_serial
  from public.user_cards uc
  where uc.user_id = v_uid
    and uc.card_id = v_card_id;

  if v_serial is not null then
    if v_card_id = 'renan_sousa_criador_mitica' then
      update public.profiles
      set creator_challenge_cleared = true
      where id = v_uid;
    end if;
    return v_serial;
  end if;

  select coalesce(max(uc.serial_number), 0)
  into v_max_serial
  from public.user_cards uc
  inner join public.profiles p on p.id = uc.user_id
  where uc.card_id = v_card_id
    and p.is_test_account = false
    and uc.serial_number is not null;

  if v_card_id = 'renan_sousa_criador_mitica' then
    perform setval('public.creator_card_serial_seq', v_max_serial + 1, false);
    v_serial := nextval('public.creator_card_serial_seq');
  else
    v_serial := v_max_serial + 1;
  end if;

  insert into public.user_cards (user_id, card_id, copies, stage, serial_number)
  values (v_uid, v_card_id, 1, 1, v_serial)
  on conflict (user_id, card_id) do update set
    serial_number = coalesce(public.user_cards.serial_number, excluded.serial_number);

  if v_card_id = 'renan_sousa_criador_mitica' then
    update public.profiles
    set creator_challenge_cleared = true
    where id = v_uid;
  end if;

  return v_serial;
end;
$$;

create or replace function public.get_numbered_card_series_summary(
  p_card_id text default 'renan_sousa_criador_mitica'
)
returns table (
  card_id text,
  claimed_count integer,
  highest_serial integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(nullif(trim(p_card_id), ''), 'renan_sousa_criador_mitica') as card_id,
    count(uc.id)::integer as claimed_count,
    coalesce(max(uc.serial_number), 0)::integer as highest_serial
  from public.user_cards uc
  inner join public.profiles p on p.id = uc.user_id
  where uc.card_id = coalesce(nullif(trim(p_card_id), ''), 'renan_sousa_criador_mitica')
    and p.is_test_account = false
    and uc.serial_number is not null;
$$;

-- 12b. RPCs do Hub PvP (Ranking, Últimos Duelos e Salas Abertas — excluem contas de teste)
create or replace function public.get_pvp_ranking()
returns table (
  id uuid,
  display_name text,
  avatar_url text,
  level integer,
  wins_pvp integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.display_name,
    p.avatar_url,
    p.level,
    p.wins_pvp
  from public.profiles p
  where p.is_test_account = false
    and (
      p.wins_pvp > 0
      or exists (
        select 1
        from public.pvp_rooms r
        left join public.profiles hp on hp.id = r.host_id
        left join public.profiles gp on gp.id = r.guest_id
        where (
          r.status = 'finished'
          or (r.status = 'abandoned' and r.guest_id is not null and r.winner_id is not null)
        )
          and (r.host_id = p.id or r.guest_id = p.id)
          and coalesce(hp.is_test_account, false) = false
          and coalesce(gp.is_test_account, false) = false
      )
    )
  order by p.wins_pvp desc, p.level desc, p.display_name asc;
$$;

create or replace function public.get_recent_pvp_matches(limit_count int default 8)
returns table (
  room_id text,
  winner_id uuid,
  winner_name text,
  loser_name text,
  finished_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.code as room_id,
    r.winner_id,
    case
      when r.winner_id = r.host_id then coalesce(nullif(trim(hp.display_name), ''), r.host_name, 'Jogador')
      else coalesce(nullif(trim(gp.display_name), ''), r.guest_name, 'Jogador')
    end as winner_name,
    case
      when r.winner_id = r.host_id then coalesce(nullif(trim(gp.display_name), ''), r.guest_name, 'Jogador')
      else coalesce(nullif(trim(hp.display_name), ''), r.host_name, 'Jogador')
    end as loser_name,
    r.updated_at as finished_at
  from public.pvp_rooms r
  left join public.profiles hp on hp.id = r.host_id
  left join public.profiles gp on gp.id = r.guest_id
  where (
    r.status = 'finished'
    or (r.status = 'abandoned' and r.guest_id is not null and r.winner_id is not null)
  )
    and r.winner_id is not null
    and r.guest_id is not null
    and (r.winner_id = r.host_id or r.winner_id = r.guest_id)
    and coalesce(hp.is_test_account, false) = false
    and coalesce(gp.is_test_account, false) = false
  order by r.updated_at desc
  limit greatest(1, least(coalesce(limit_count, 8), 50));
$$;

create or replace function public.get_open_pvp_rooms()
returns table (
  code text,
  host_id uuid,
  host_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    r.code,
    r.host_id,
    coalesce(nullif(trim(hp.display_name), ''), r.host_name, 'Desafiante') as host_name,
    r.created_at
  from public.pvp_rooms r
  left join public.profiles hp on hp.id = r.host_id
  where r.status = 'waiting'
    and r.is_public = true
    and r.guest_id is null
    and r.created_at >= now() - interval '15 minutes'
    and coalesce(hp.is_test_account, false) = false
  order by r.created_at desc
  limit 20;
$$;

-- 12c. RPCs de Clears Coletivos PvE (excluem contas de teste)
create or replace function public.record_pve_stage_clear(
  p_stage_id text,
  p_rounds int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_stage_id text := nullif(trim(p_stage_id), '');
  v_is_test boolean := false;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado';
  end if;

  if v_stage_id is null then
    raise exception 'stage_id inválido';
  end if;

  if p_rounds is null or p_rounds < 1 then
    raise exception 'rounds deve ser inteiro positivo';
  end if;

  select coalesce(p.is_test_account, false)
  into v_is_test
  from public.profiles p
  where p.id = v_uid;

  if coalesce(v_is_test, false) then
    return;
  end if;

  insert into public.pve_stage_clears (stage_id, user_id, rounds, cleared_at)
  values (v_stage_id, v_uid, p_rounds, now())
  on conflict (stage_id, user_id) do update set
    rounds = least(public.pve_stage_clears.rounds, excluded.rounds);
end;
$$;

create or replace function public.get_pve_stage_clears_summary()
returns table (
  stage_id text,
  user_id uuid,
  display_name text,
  rounds integer,
  cleared_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.stage_id,
    c.user_id,
    coalesce(nullif(trim(p.display_name), ''), 'Desafiante') as display_name,
    c.rounds,
    c.cleared_at
  from public.pve_stage_clears c
  inner join public.profiles p on p.id = c.user_id
  where p.is_test_account = false
  order by c.stage_id asc, c.cleared_at asc, c.id asc;
$$;

-- 13. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.cards enable row level security;
alter table public.user_cards enable row level security;
alter table public.decks enable row level security;
alter table public.pack_openings enable row level security;
alter table public.battles enable row level security;
alter table public.pvp_rooms enable row level security;
alter table public.pvp_room_actions enable row level security;
alter table public.pve_stage_clears enable row level security;

-- profiles
drop policy if exists "Perfis visíveis para autenticados" on public.profiles;
create policy "Perfis visíveis para autenticados" on public.profiles
  for select using (auth.role() = 'authenticated');

drop policy if exists "Atualizar próprio perfil" on public.profiles;
create policy "Atualizar próprio perfil" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id);

-- cards
drop policy if exists "Catálogo de cartas público para leitura" on public.cards;
create policy "Catálogo de cartas público para leitura" on public.cards
  for select using (true);

drop policy if exists "Admin gerencia cartas" on public.cards;
create policy "Admin gerencia cartas" on public.cards
  for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- user_cards
drop policy if exists "Ver próprias cartas" on public.user_cards;
create policy "Ver próprias cartas" on public.user_cards
  for select using (auth.uid() = user_id);

drop policy if exists "Inserir próprias cartas" on public.user_cards;
create policy "Inserir próprias cartas" on public.user_cards
  for insert with check (auth.uid() = user_id);

drop policy if exists "Atualizar próprias cartas" on public.user_cards;
create policy "Atualizar próprias cartas" on public.user_cards
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- decks
drop policy if exists "Ver próprios decks" on public.decks;
create policy "Ver próprios decks" on public.decks
  for select using (auth.uid() = user_id);

drop policy if exists "Inserir próprios decks" on public.decks;
create policy "Inserir próprios decks" on public.decks
  for insert with check (auth.uid() = user_id);

drop policy if exists "Atualizar próprios decks" on public.decks;
create policy "Atualizar próprios decks" on public.decks
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Excluir próprios decks" on public.decks;
create policy "Excluir próprios decks" on public.decks
  for delete using (auth.uid() = user_id);

-- pack_openings
drop policy if exists "Ver próprios pacotes" on public.pack_openings;
create policy "Ver próprios pacotes" on public.pack_openings
  for select using (auth.uid() = user_id);

drop policy if exists "Inserir próprios pacotes" on public.pack_openings;
create policy "Inserir próprios pacotes" on public.pack_openings
  for insert with check (auth.uid() = user_id);

-- battles
drop policy if exists "Ver próprias batalhas" on public.battles;
create policy "Ver próprias batalhas" on public.battles
  for select using (auth.uid() = player_id);

drop policy if exists "Inserir próprias batalhas" on public.battles;
create policy "Inserir próprias batalhas" on public.battles
  for insert with check (auth.uid() = player_id);

-- pvp_rooms
drop policy if exists "Salas PvP visíveis para autenticados" on public.pvp_rooms;
create policy "Salas PvP visíveis para autenticados" on public.pvp_rooms
  for select using (auth.role() = 'authenticated');

drop policy if exists "Criar própria sala PvP" on public.pvp_rooms;
create policy "Criar própria sala PvP" on public.pvp_rooms
  for insert with check (auth.uid() = host_id);

drop policy if exists "Atualizar sala PvP permitida" on public.pvp_rooms;
create policy "Atualizar sala PvP permitida" on public.pvp_rooms
  for update using (
    auth.uid() = host_id
    or auth.uid() = guest_id
    or (status = 'waiting' and guest_id is null)
  )
  with check (
    auth.uid() = host_id
    or auth.uid() = guest_id
  );

-- pvp_room_actions
drop policy if exists "Ver ações da sala PvP" on public.pvp_room_actions;
create policy "Ver ações da sala PvP" on public.pvp_room_actions
  for select using (
    exists (
      select 1
      from public.pvp_rooms r
      where r.code = room_code
        and (r.host_id = auth.uid() or r.guest_id = auth.uid())
    )
  );

drop policy if exists "Inserir ações da sala PvP" on public.pvp_room_actions;
create policy "Inserir ações da sala PvP" on public.pvp_room_actions
  for insert with check (
    auth.uid() = actor_id
    and exists (
      select 1
      from public.pvp_rooms r
      where r.code = room_code
        and (r.host_id = auth.uid() or r.guest_id = auth.uid())
    )
  );

-- pve_stage_clears (leitura coletiva e gravação ocorrem via RPCs SECURITY DEFINER)
drop policy if exists "Ver próprios clears PvE" on public.pve_stage_clears;
create policy "Ver próprios clears PvE" on public.pve_stage_clears
  for select using (auth.uid() = user_id);

-- 14. Permissões (GRANTs)
grant usage on schema public to anon, authenticated;

-- Leitura pública do catálogo
grant select on table public.seasons, public.cards to anon, authenticated;

-- Perfis (RLS garante que só altera o próprio perfil; trigger bloqueia is_admin e is_test_account)
grant select, insert, update on table public.profiles to authenticated;

-- Gerenciamento de cartas (RLS garante que só is_admin = true escreve)
grant insert, update, delete on table public.cards to authenticated;

-- Inventário, decks, pacotes e batalhas (RLS restringe ao próprio user_id)
grant select, insert, update on table public.user_cards to authenticated;
grant select, insert, update, delete on table public.decks to authenticated;
grant select, insert on table public.pack_openings to authenticated;
grant select, insert on table public.battles to authenticated;

-- Sequence e RPCs de Cartas Numeradas / Criador
grant usage, select on sequence public.creator_card_serial_seq to authenticated;
revoke all on function public.claim_creator_card(text) from public;
revoke all on function public.get_numbered_card_series_summary(text) from public;
grant execute on function public.claim_creator_card(text) to authenticated;
grant execute on function public.get_numbered_card_series_summary(text) to authenticated;

-- Salas PvP e ações (RLS restringe criação/atualização/participação)
grant select, insert, update on table public.pvp_rooms to authenticated;
grant select, insert on table public.pvp_room_actions to authenticated;
grant usage, select on sequence public.pvp_room_actions_id_seq to authenticated;

-- RPCs do Hub PvP (acesso restrito a usuários autenticados)
revoke all on function public.get_pvp_ranking() from public;
revoke all on function public.get_recent_pvp_matches(int) from public;
revoke all on function public.get_open_pvp_rooms() from public;

grant execute on function public.get_pvp_ranking() to authenticated;
grant execute on function public.get_recent_pvp_matches(int) to authenticated;
grant execute on function public.get_open_pvp_rooms() to authenticated;

-- Clears coletivos PvE (RPCs restritas a usuários autenticados)
grant select on table public.pve_stage_clears to authenticated;

revoke all on function public.record_pve_stage_clear(text, int) from public;
revoke all on function public.get_pve_stage_clears_summary() from public;

grant execute on function public.record_pve_stage_clear(text, int) to authenticated;
grant execute on function public.get_pve_stage_clears_summary() to authenticated;
