-- À appliquer par Claude après accord (testée sur la préproduction le 30/11/2026)
-- ══════════════════════════════════════════════════════════════════
--  13 — TAILLE ET COULEUR À LA RÉCEPTION AUX COMORES
--  envois_comores renvoie la taille et la couleur de chaque ligne liée à une commande,
--  pour que le collaborateur mette de côté le bon article pour le bon client.
-- ══════════════════════════════════════════════════════════════════
create or replace function public.envois_comores()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id, 'numero', e.numero, 'pays_origine', e.pays_origine,
      'transporteur', e.transporteur, 'numero_suivi', e.numero_suivi,
      'date_depart', e.date_depart, 'date_arrivee_estimee', e.date_arrivee_estimee,
      'note', e.note, 'statut', e.statut, 'envoye_le', e.envoye_le, 'recu_le', e.recu_le,
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', i.id, 'produit_id', i.produit_id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'quantite_envoyee', i.quantite_envoyee, 'quantite_recue', i.quantite_recue,
          'motif_ecart', i.motif_ecart, 'note_ecart', i.note_ecart,
          'commande_numero', c.numero, 'taille', v.taille, 'couleur', v.couleur
        ) order by p.nom), '[]'::jsonb)
        from envoi_items i
        join produits p on p.id = i.produit_id
        left join commande_items ci on ci.id = i.commande_item_id
        left join commandes c on c.id = ci.commande_id
        left join variantes v on v.id = ci.variante_id
        where i.envoi_id = e.id)
    ) order by e.envoye_le desc)
    from envois e where e.statut <> 'brouillon'
  ), '[]'::jsonb);
end; $$;
