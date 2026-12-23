-- Appliquée en base par Claude le 21/12/2026
-- ══════════════════════════════════════════════════════════════════
--  20 — PANIER RATTACHÉ AU COMPTE
--  Le panier reste gardé dans le navigateur (invités), et en plus, pour un client connecté, il est
--  enregistré ici : il le retrouve sur tous ses appareils. Une ligne par compte, chacun ne voit que la sienne.
--  Les prix ne sont jamais lus d'ici : la commande les recalcule toujours (passer_commande).
-- ══════════════════════════════════════════════════════════════════
create table if not exists public.paniers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  lignes jsonb not null default '[]'::jsonb,
  maj_le timestamptz not null default now(),
  constraint paniers_lignes_tableau check (jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) <= 50),
  constraint paniers_taille_raisonnable check (pg_column_size(lignes) <= 32000)
);
alter table public.paniers enable row level security;
revoke all on public.paniers from anon, authenticated;
grant select, insert, update, delete on public.paniers to authenticated;

drop policy if exists "Chacun lit son panier" on public.paniers;
drop policy if exists "Chacun crée son panier" on public.paniers;
drop policy if exists "Chacun modifie son panier" on public.paniers;
drop policy if exists "Chacun vide son panier" on public.paniers;
create policy "Chacun lit son panier" on public.paniers for select to authenticated using (user_id = auth.uid());
create policy "Chacun crée son panier" on public.paniers for insert to authenticated with check (user_id = auth.uid());
create policy "Chacun modifie son panier" on public.paniers for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Chacun vide son panier" on public.paniers for delete to authenticated using (user_id = auth.uid());
