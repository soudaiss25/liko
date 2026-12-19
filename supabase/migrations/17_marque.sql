-- Appliquée en base par Claude le 19/12/2026
-- ══════════════════════════════════════════════════════════════════
--  17 — MARQUE DES PRODUITS
--  Troisième niveau de filtre, surtout pour la Tech (Samsung, Apple, Tecno, PlayStation…).
--  Facultatif : null = sans marque. Les listes de marques proposées sont gérées dans le code (lib/produit.js) ;
--  l'admin peut aussi saisir une marque libre.
-- ══════════════════════════════════════════════════════════════════
alter table public.produits add column if not exists marque text;
alter table public.produits drop constraint if exists produits_marque_longueur;
alter table public.produits add constraint produits_marque_longueur
  check (marque is null or char_length(trim(marque)) between 1 and 40);
grant select (marque) on public.produits to anon, authenticated;
create index if not exists produits_categorie_sous_marque_idx on public.produits (categorie, sous_categorie, marque);
