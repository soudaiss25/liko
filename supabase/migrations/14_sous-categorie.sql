-- Appliquée en base par Claude le 18/12/2026
-- ══════════════════════════════════════════════════════════════════
--  14 — SOUS-CATÉGORIE DES PRODUITS
--  Deuxième niveau de filtre (ex. Véhicules → Voiture, Moto, Scooter, Pièces et accessoires).
--  Facultative : null = pas de sous-catégorie. La liste des valeurs est gérée dans le code (lib/produit.js).
--  La lecture publique des produits se fait colonne par colonne (prix_achat reste privé) :
--  la nouvelle colonne doit donc être ouverte explicitement en lecture.
-- ══════════════════════════════════════════════════════════════════
alter table public.produits add column if not exists sous_categorie text;
grant select (sous_categorie) on public.produits to anon, authenticated;
create index if not exists produits_categorie_sous_categorie_idx on public.produits (categorie, sous_categorie);
