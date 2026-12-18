-- ============================================================
-- AmigoDex — Schema Oficial para Supabase (Postgres + Auth)
-- Temporada 1: PalHeimMon - Os Arautos da Discórdia Quântica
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
  is_whitelisted boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Temporadas / Coleções
create table if not exists public.seasons (
  id text primary key,
  name text not null,
  is_active boolean not null default true,
  released_at timestamptz not null default now()
);

-- 3. Catálogo de Cartas (alimentado pelo painel /admin)
create table if not exists public.cards (
  id text primary key,
  season_id text not null references public.seasons(id),
  character_slug text not null,
  name text not null,
  subtitle text,
  rarity text not null check (rarity in ('comum','incomum','rara','epica','mitica')),
  is_promo boolean not null default false, -- promo não cai em pacote diário
  primary_type text not null check (primary_type in ('caos','grind','chill','tanque','hype','mente','sombra','clerigo')),
  secondary_type text check (secondary_type in ('caos','grind','chill','tanque','hype','mente','sombra','clerigo')),
  base_hp integer not null,
  base_atk integer not null,
  base_def integer not null,
  base_spd integer not null,
  passive_name text not null,
  passive_desc text not null,
  moves jsonb not null default '[]'::jsonb,
  image_url text not null,
  created_at timestamptz not null default now()
);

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

-- 5. Decks do Jogador (3 cartas por duelo)
create table if not exists public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null default 'Deck Principal',
  card_ids text[] not null check (cardinality(card_ids) between 1 and 3),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 6. Histórico de Pacotes Diários
create table if not exists public.pack_openings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  opened_on date not null default current_date,
  source text not null default 'daily' check (source in ('daily','pve_reward','raid_reward','admin_gift')),
  card_ids text[] not null,
  created_at timestamptz not null default now()
);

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

-- 8. Seed da Temporada 1
insert into public.seasons (id, name, is_active)
values ('t1-palheimmon', 'PalHeimMon — Os Arautos da Discórdia Quântica', true)
on conflict (id) do nothing;

-- 9. Trigger: cria perfil automaticamente após Google Login
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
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

-- 10. RPC: Conceder a Carta Mítica Exclusiva do Criador com número de série (#001, #002...)
create or replace function public.claim_creator_card(p_card_id text default 'renan_sousa_criador_mitica')
returns integer language plpgsql security definer as $$
declare
  v_uid uuid := auth.uid();
  v_serial integer;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado';
  end if;

  select serial_number into v_serial
  from public.user_cards
  where user_id = v_uid and card_id = p_card_id;

  if v_serial is not null then
    return v_serial;
  end if;

  v_serial := nextval('public.creator_card_serial_seq');

  insert into public.user_cards (user_id, card_id, copies, stage, serial_number)
  values (v_uid, p_card_id, 1, 1, v_serial);

  update public.profiles
  set creator_challenge_cleared = true
  where id = v_uid;

  return v_serial;
end;
$$;

-- 11. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.cards enable row level security;
alter table public.user_cards enable row level security;
alter table public.decks enable row level security;
alter table public.pack_openings enable row level security;
alter table public.battles enable row level security;

create policy "Perfis visíveis para autenticados" on public.profiles
  for select using (auth.role() = 'authenticated');
create policy "Atualizar próprio perfil" on public.profiles
  for update using (auth.uid() = id);

create policy "Catálogo de cartas público para leitura" on public.cards
  for select using (true);
create policy "Admin gerencia cartas" on public.cards
  for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

create policy "Ver próprias cartas" on public.user_cards
  for select using (auth.uid() = user_id);
create policy "Ver próprios decks" on public.decks
  for all using (auth.uid() = user_id);
create policy "Ver próprios pacotes" on public.pack_openings
  for select using (auth.uid() = user_id);
create policy "Ver próprias batalhas" on public.battles
  for select using (auth.uid() = player_id);
