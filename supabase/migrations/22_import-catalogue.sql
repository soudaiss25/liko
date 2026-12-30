-- 22_import-catalogue.sql — Mission 23 : importer un catalogue fournisseur (PDF / photo) avec l'IA
-- 1) produits.reference_fournisseur (ex. « Y112 ») : sert à repérer les doublons à l'import
--    et à l'acheteur à l'étranger pour commander chez le fournisseur.
-- 2) produits.couleurs_fournisseur (ex. {"Vert prairie": "Y112-45"}) : le code couleur du fournisseur (jamais de chinois).
-- Ces 2 colonnes sont INTERNES : jamais lisibles par le public (comme prix_achat).
-- L'admin les lit via produits_admin() (select * : elles y sont d'office) et les écrit grâce à sa policy.

alter table public.produits add column if not exists reference_fournisseur text;
alter table public.produits add column if not exists couleurs_fournisseur jsonb;

alter table public.produits drop constraint if exists produits_reference_fournisseur_longueur;
alter table public.produits add constraint produits_reference_fournisseur_longueur
  check (reference_fournisseur is null or char_length(reference_fournisseur) between 1 and 60);

alter table public.produits drop constraint if exists produits_couleurs_fournisseur_forme;
alter table public.produits add constraint produits_couleurs_fournisseur_forme
  check (couleurs_fournisseur is null or (jsonb_typeof(couleurs_fournisseur) = 'object' and pg_column_size(couleurs_fournisseur) <= 8000));

-- Écriture seulement (pas de select) : même règle que prix_achat
grant insert (reference_fournisseur, couleurs_fournisseur), update (reference_fournisseur, couleurs_fournisseur)
  on public.produits to authenticated;
revoke select (reference_fournisseur, couleurs_fournisseur) on public.produits from anon, authenticated;

create index if not exists produits_reference_fournisseur_idx
  on public.produits (lower(reference_fournisseur)) where reference_fournisseur is not null;

-- L'acheteur à l'étranger voit la référence et le code couleur du fournisseur
CREATE OR REPLACE FUNCTION public.lignes_a_acheter()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(public.mon_role(), '') not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', ci.id, 'commande_numero', c.numero, 'confirmee_le', c.confirmee_le, 'ile', c.ile,
      'produit_id', ci.produit_id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
      'prix_achat', p.prix_achat, 'taille', v.taille, 'couleur', v.couleur, 'stockage', v.stockage, 'reseau', v.reseau,
      'etat_produit', v.etat_produit, 'modele', v.modele, 'type_version', v.type_version,
      'reference_fournisseur', p.reference_fournisseur,
      'reference_couleur', case when v.couleur is not null then p.couleurs_fournisseur ->> v.couleur end,
      'quantite', ci.quantite, 'etat', ci.etat, 'note_etat', ci.note_etat,
      'relance_le', c.relance_le, 'relance_note', c.relance_note
    ) order by c.relance_le desc nulls last, c.confirmee_le, c.numero)
    from commande_items ci join commandes c on c.id = ci.commande_id
    left join produits p on p.id = ci.produit_id left join variantes v on v.id = ci.variante_id
    where c.statut in ('confirmee', 'en_achat') and ci.etat in ('active', 'indisponible')
      and not exists (select 1 from envoi_items ei where ei.commande_item_id = ci.id)
  ), '[]'::jsonb);
end; $function$;
