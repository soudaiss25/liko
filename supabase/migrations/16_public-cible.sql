-- À appliquer par Claude après accord de Soudaiss
-- ══════════════════════════════════════════════════════════════════
--  16 — POUR QUI ? (Femme, Homme, Enfant, Mixte)
--  Distingue les vêtements, chaussures, accessoires et produits de beauté selon le public visé.
--  Facultatif : null = non précisé (ex. Maison, Tech, Véhicules).
--  La lecture publique des produits se fait colonne par colonne : la colonne est ouverte explicitement.
-- ══════════════════════════════════════════════════════════════════
alter table public.produits add column if not exists public_cible text;
alter table public.produits drop constraint if exists produits_public_cible_check;
alter table public.produits add constraint produits_public_cible_check
  check (public_cible is null or public_cible in ('femme', 'homme', 'enfant', 'mixte'));
grant select (public_cible) on public.produits to anon, authenticated;
create index if not exists produits_public_cible_idx on public.produits (public_cible);
