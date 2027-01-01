-- 24_prix-avant-publication.sql — Mission 26 : l'import garde les produits sans prix
-- Beaucoup de catalogues fournisseurs n'affichent pas de prix. L'import crée donc les produits
-- MASQUÉS avec prix_detail = 0, et l'admin met le prix plus tard.
-- Filet de sécurité : un produit à 0 KMF (ou moins) ne peut jamais être en ligne, même si l'interface a un bug.
-- (Vérifié avant : aucun produit existant n'a un prix <= 0.)

alter table public.produits drop constraint if exists produits_prix_pour_publier;
alter table public.produits add constraint produits_prix_pour_publier
  check (coalesce(actif, true) = false or prix_detail > 0);
