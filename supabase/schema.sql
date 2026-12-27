-- =====================================================================
-- Décor Home Gestion — Schéma Supabase (Mode hybride hors ligne + cloud)
-- À exécuter une seule fois dans : Supabase → SQL Editor → New query
-- =====================================================================

create table if not exists public.store_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Droits d’accès API explicites (nécessaire sur les projets Supabase récents)
grant usage on schema public to authenticated;
revoke all on table public.store_state from anon;
grant select, insert, update, delete on table public.store_state to authenticated;

-- Sécurité stricte par utilisateur (Row Level Security)
alter table public.store_state enable row level security;

drop policy if exists "Lecture de ses propres données magasin" on public.store_state;
create policy "Lecture de ses propres données magasin"
  on public.store_state
  for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Insertion de ses propres données magasin" on public.store_state;
create policy "Insertion de ses propres données magasin"
  on public.store_state
  for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Mise à jour de ses propres données magasin" on public.store_state;
create policy "Mise à jour de ses propres données magasin"
  on public.store_state
  for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Suppression de ses propres données magasin" on public.store_state;
create policy "Suppression de ses propres données magasin"
  on public.store_state
  for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Mise à jour automatique de la date updated_at
create or replace function public.handle_store_state_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_store_state_updated_at on public.store_state;
create trigger set_store_state_updated_at
  before update on public.store_state
  for each row
  execute function public.handle_store_state_updated_at();
