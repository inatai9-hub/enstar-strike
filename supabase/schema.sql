-- 縁スターストライク: initial online foundation
-- Apply in Supabase SQL Editor. Never put the service_role key in the browser.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '冒険者' check (char_length(display_name) between 1 and 12),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.characters (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '新人冒険者' check (char_length(name) between 1 and 12),
  main_job text not null default '見習い冒険者',
  sub_job text,
  level integer not null default 1 check (level between 1 and 100),
  job_level integer not null default 1 check (job_level between 1 and 50),
  hp integer not null default 100 check (hp >= 0),
  max_hp integer not null default 100 check (max_hp > 0),
  mp integer not null default 30 check (mp >= 0),
  max_mp integer not null default 30 check (max_mp > 0),
  exp bigint not null default 0 check (exp >= 0),
  gold bigint not null default 100 check (gold >= 0),
  stats jsonb not null default '{"atk":12,"def":8,"matk":10,"mdef":8,"speed":10,"accuracy":90,"evasion":5}'::jsonb,
  current_area text not null default 'forest',
  updated_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null,
  item_name text not null,
  rarity text not null check (rarity in ('N','R','SR','SSR','UR')),
  quantity integer not null default 1 check (quantity between 1 and 99),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(user_id, item_key, rarity)
);

create table if not exists public.player_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  area_id text not null default 'forest',
  channel_id text not null default 'forest-1',
  x real not null default 120,
  y real not null default 210,
  facing text not null default 'down',
  last_seen_at timestamptz not null default now()
);

create table if not exists public.gacha_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tickets integer not null default 0 check (tickets >= 0),
  pity_counter integer not null default 0 check (pity_counter between 0 and 99),
  exchange_points integer not null default 0 check (exchange_points >= 0),
  free_ten_pull_used boolean not null default false
);

alter table public.profiles enable row level security;
alter table public.characters enable row level security;
alter table public.inventory_items enable row level security;
alter table public.player_presence enable row level security;
alter table public.gacha_wallets enable row level security;

create policy "profiles_select_self" on public.profiles for select to authenticated using (auth.uid() = id);
-- Profiles are created by the auth trigger; clients can only update their own display profile.
create policy "profiles_update_self" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "characters_select_self" on public.characters for select to authenticated using (auth.uid() = user_id);
-- Character progression is server-owned. Do not add client INSERT/UPDATE policies.
create policy "inventory_select_self" on public.inventory_items for select to authenticated using (auth.uid() = user_id);
create policy "presence_select_authenticated" on public.player_presence for select to authenticated using (true);
-- Presence writes will be handled by a server-validated RPC/Edge Function.
create policy "wallet_select_self" on public.gacha_wallets for select to authenticated using (auth.uid() = user_id);

-- Create a profile/character/wallet row after a new account is created.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, display_name) values (new.id, coalesce(new.raw_user_meta_data->>'name', '冒険者')) on conflict do nothing;
  insert into public.characters(user_id) values (new.id) on conflict do nothing;
  insert into public.gacha_wallets(user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_en_star on auth.users;
create trigger on_auth_user_created_en_star after insert on auth.users for each row execute procedure public.handle_new_user();

-- Enable Realtime for presence synchronization. Combat/economy writes will be moved to server RPCs/Edge Functions before public release.
alter publication supabase_realtime add table public.player_presence;
