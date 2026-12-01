-- ══════════════════════════════════════════════════════════════════
--  01 — PHOTOS PRODUITS + DROITS ADMIN
--  (Déjà appliqué sur ta base : ce fichier sert à reconstruire une base neuve.
--   Il peut être relancé sans risque.)
-- ══════════════════════════════════════════════════════════════════

-- Liste des adresses photo d'un produit (la 1re = photo principale)
alter table produits add column if not exists images text[] default '{}';

-- Le "hangar" des photos : visible par tous, 5 Mo max, images uniquement
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produits', 'produits', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- "La personne connectée est-elle admin ?" (utilisée par toutes les règles admin)
create or replace function public.est_admin()
returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'admin');
$$;

-- Seuls les admins ajoutent / modifient / suppriment des photos
drop policy if exists "Admins ajoutent des photos produits" on storage.objects;
create policy "Admins ajoutent des photos produits" on storage.objects for insert to authenticated
  with check (bucket_id = 'produits' and public.est_admin());
drop policy if exists "Admins modifient des photos produits" on storage.objects;
create policy "Admins modifient des photos produits" on storage.objects for update to authenticated
  using (bucket_id = 'produits' and public.est_admin());
drop policy if exists "Admins suppriment des photos produits" on storage.objects;
create policy "Admins suppriment des photos produits" on storage.objects for delete to authenticated
  using (bucket_id = 'produits' and public.est_admin());

-- L'admin lit toutes les commandes (tableau de bord)
drop policy if exists "Admins lisent toutes les commandes" on commandes;
create policy "Admins lisent toutes les commandes" on commandes for select to authenticated
  using (public.est_admin());
drop policy if exists "Admins lisent toutes les lignes de commande" on commande_items;
create policy "Admins lisent toutes les lignes de commande" on commande_items for select to authenticated
  using (public.est_admin());
