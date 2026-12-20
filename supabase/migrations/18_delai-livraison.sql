-- Appliquée en base par Claude le 19/12/2026
-- ══════════════════════════════════════════════════════════════════
--  18 — DÉLAI DE LIVRAISON FIXÉ À LA CONFIRMATION
--  L'admin choisit, au moment de confirmer la commande, la période de livraison annoncée au client
--  (du … au …). Elle s'affiche sur le suivi, dans « Mes commandes » et dans les espaces admin / Comores.
--  Elle peut être modifiée ensuite (retard, avance) : chaque changement laisse une trace dans le suivi.
-- ══════════════════════════════════════════════════════════════════
alter table public.commandes add column if not exists livraison_debut date;
alter table public.commandes add column if not exists livraison_fin date;
alter table public.commandes drop constraint if exists commandes_livraison_coherente;
alter table public.commandes add constraint commandes_livraison_coherente check (
  (livraison_debut is null and livraison_fin is null)
  or (livraison_debut is not null and livraison_fin is not null and livraison_fin >= livraison_debut));

-- Vérifie une période de livraison : les deux dates, pas dans le passé, au plus un an
create or replace function public._verifier_periode_livraison(p_debut date, p_fin date)
returns void language plpgsql immutable set search_path = public as $$
begin
  if p_debut is null or p_fin is null then raise exception 'DELAI_LIVRAISON_MANQUANT'; end if;
  if p_fin < p_debut then raise exception 'DELAI_LIVRAISON_INVALIDE'; end if;
end; $$;

-- Texte lisible d'une période : « du 05/01/2027 au 20/01/2027 »
create or replace function public._texte_periode(p_debut date, p_fin date)
returns text language sql immutable set search_path = public as $$
  select 'du ' || to_char(p_debut, 'DD/MM/YYYY') || ' au ' || to_char(p_fin, 'DD/MM/YYYY');
$$;

-- Confirmation : la période de livraison est désormais obligatoire
drop function if exists public.confirmer_commande(uuid, boolean, text);
create or replace function public.confirmer_commande(p_commande uuid, p_client_joint boolean, p_note text default null,
                                                     p_livraison_debut date default null, p_livraison_fin date default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_c commandes%rowtype;
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  if not coalesce(p_client_joint, false) then raise exception 'APPEL_NON_CONFIRME'; end if;
  perform public._verifier_periode_livraison(p_livraison_debut, p_livraison_fin);
  if p_livraison_debut < current_date or p_livraison_fin > current_date + 365 then raise exception 'DELAI_LIVRAISON_INVALIDE'; end if;
  select * into v_c from commandes where id = p_commande for update;
  if not found then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_c.statut <> 'recue' then raise exception 'DEJA_TRAITEE'; end if;
  if v_c.montant_avance_recu - v_c.montant_a_rembourser < v_c.montant_avance_requis then raise exception 'AVANCE_INCOMPLETE'; end if;
  perform set_config('app.guichet', 'oui', true);
  update commandes set confirmee_le = now(), livraison_debut = p_livraison_debut, livraison_fin = p_livraison_fin
  where id = p_commande;
  perform public._changer_statut(p_commande, 'confirmee',
    coalesce(nullif(trim(p_note), ''), 'Client joint par téléphone')
    || ' — livraison prévue ' || public._texte_periode(p_livraison_debut, p_livraison_fin));
end; $$;

-- Modifier la période après confirmation (retard, arrivée plus rapide) : admin ou équipe Comores
create or replace function public.modifier_delai_livraison(p_commande uuid, p_livraison_debut date, p_livraison_fin date,
                                                           p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_c commandes%rowtype;
begin
  if coalesce(public.mon_role(), '') not in ('admin', 'collab_comores') then raise exception 'ACCES_REFUSE'; end if;
  perform public._verifier_periode_livraison(p_livraison_debut, p_livraison_fin);
  if p_livraison_fin > current_date + 365 then raise exception 'DELAI_LIVRAISON_INVALIDE'; end if;
  select * into v_c from commandes where id = p_commande for update;
  if not found then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_c.statut in ('recue', 'livree', 'annulee') then raise exception 'DELAI_NON_MODIFIABLE'; end if;
  perform set_config('app.guichet', 'oui', true);
  update commandes set livraison_debut = p_livraison_debut, livraison_fin = p_livraison_fin where id = p_commande;
  perform public._suivi(p_commande, v_c.statut,
    'Nouveau délai de livraison : ' || public._texte_periode(p_livraison_debut, p_livraison_fin)
    || coalesce(' — ' || nullif(trim(p_note), ''), ''));
end; $$;

revoke all on function public.confirmer_commande(uuid, boolean, text, date, date),
  public.modifier_delai_livraison(uuid, date, date, text),
  public._verifier_periode_livraison(date, date), public._texte_periode(date, date) from public, anon;
grant execute on function public.confirmer_commande(uuid, boolean, text, date, date),
  public.modifier_delai_livraison(uuid, date, date, text) to authenticated;

-- Les lectures renvoient la période (suivi client, mes commandes, admin, Comores)
CREATE OR REPLACE FUNCTION public.suivre_commande(p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_c commandes%rowtype;
begin
  if p_code is null or length(p_code) < 20 then raise exception 'COMMANDE_INTROUVABLE'; end if;
  select * into v_c from commandes where code_suivi = p_code;
  if not found then raise exception 'COMMANDE_INTROUVABLE'; end if;
  return jsonb_build_object(
    'numero', v_c.numero, 'statut', v_c.statut, 'created_at', v_c.created_at,
    'livraison_debut', v_c.livraison_debut, 'livraison_fin', v_c.livraison_fin,
    'ile', v_c.ile, 'adresse_livraison', v_c.adresse_livraison,
    'prenom', split_part(coalesce(v_c.nom_client, ''), ' ', 1),
    'telephone_masque', left(v_c.telephone_invite, 4) || ' •••• ' || right(v_c.telephone_invite, 2),
    'montant_total', v_c.montant_total, 'montant_livraison', v_c.montant_livraison,
    'montant_avance_requis', v_c.montant_avance_requis, 'montant_avance_recu', v_c.montant_avance_recu,
    'montant_a_rembourser', v_c.montant_a_rembourser, 'montant_rembourse', v_c.montant_rembourse,
    'peut_annuler', v_c.statut = 'recue' and v_c.montant_avance_recu = 0,
    'rattachee', v_c.user_id is not null,
    'a_moi', coalesce(v_c.user_id = auth.uid(), false),
    'lignes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'nom', p.nom, 'categorie', p.categorie, 'images', p.images, 'taille', v.taille, 'couleur', v.couleur,
        'quantite', ci.quantite, 'prix_unitaire', ci.prix_unitaire, 'avance_unitaire', ci.avance_unitaire, 'etat', ci.etat
      ) order by p.nom), '[]'::jsonb)
      from commande_items ci left join produits p on p.id = ci.produit_id
      left join variantes v on v.id = ci.variante_id
      where ci.commande_id = v_c.id),
    'etapes', (
      select coalesce(jsonb_object_agg(statut, premiere), '{}'::jsonb)
      from (select statut, min(created_at) as premiere from suivi_statuts where commande_id = v_c.id group by statut) s));
end; $function$;

CREATE OR REPLACE FUNCTION public.mes_commandes()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then raise exception 'ACCES_REFUSE'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'numero', c.numero, 'statut', c.statut, 'created_at', c.created_at,
      'livraison_debut', c.livraison_debut, 'livraison_fin', c.livraison_fin,
      'montant_total', c.montant_total, 'code_suivi', c.code_suivi,
      'montant_avance_requis', c.montant_avance_requis, 'montant_avance_recu', c.montant_avance_recu,
      'nb_articles', (select coalesce(sum(quantite), 0) from commande_items where commande_id = c.id and etat <> 'retiree'),
      'apercu', (
        select coalesce(jsonb_agg(jsonb_build_object('nom', p.nom, 'categorie', p.categorie, 'images', p.images)), '[]'::jsonb)
        from (select produit_id from commande_items where commande_id = c.id and etat <> 'retiree' limit 3) ci
        join produits p on p.id = ci.produit_id)
    ) order by c.created_at desc)
    from commandes c where c.user_id = auth.uid()
  ), '[]'::jsonb);
end; $function$;

CREATE OR REPLACE FUNCTION public.commandes_admin()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'numero', c.numero, 'statut', c.statut, 'created_at', c.created_at,
      'livraison_debut', c.livraison_debut, 'livraison_fin', c.livraison_fin,
      'confirmee_le', c.confirmee_le, 'ile', c.ile, 'adresse_livraison', c.adresse_livraison,
      'mode_paiement', c.mode_paiement, 'montant_total', c.montant_total,
      'montant_livraison', c.montant_livraison,
      'montant_encaisse', c.montant_encaisse, 'encaisse_le', c.encaisse_le,
      'montant_avance_requis', c.montant_avance_requis, 'montant_avance_recu', c.montant_avance_recu,
      'montant_a_rembourser', c.montant_a_rembourser, 'montant_rembourse', c.montant_rembourse,
      'motif_annulation', c.motif_annulation, 'code_suivi', c.code_suivi,
      'client', jsonb_build_object(
        'nom', coalesce(c.nom_client, trim(concat(u.prenom, ' ', u.nom))),
        'telephone', coalesce(c.telephone_invite, u.telephone),
        'email', c.email_client, 'compte', u.username),
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ci.id, 'produit_id', ci.produit_id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'taille', v.taille, 'couleur', v.couleur,
          'quantite', ci.quantite, 'prix_unitaire', ci.prix_unitaire, 'avance_unitaire', ci.avance_unitaire,
          'etat', ci.etat, 'note_etat', ci.note_etat,
          'envoi_numero', e.numero, 'envoi_statut', e.statut, 'quantite_recue', ei.quantite_recue
        ) order by p.nom), '[]'::jsonb)
        from commande_items ci
        left join produits p on p.id = ci.produit_id
        left join variantes v on v.id = ci.variante_id
        left join envoi_items ei on ei.commande_item_id = ci.id
        left join envois e on e.id = ei.envoi_id
        where ci.commande_id = c.id),
      'suivi', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'statut', s.statut, 'note', s.note, 'created_at', s.created_at, 'par', su.prenom
        ) order by s.created_at), '[]'::jsonb)
        from suivi_statuts s left join users su on su.id = s.updated_by
        where s.commande_id = c.id)
    ) order by c.created_at desc)
    from commandes c left join users u on u.id = c.user_id
  ), '[]'::jsonb);
end; $function$;

CREATE OR REPLACE FUNCTION public.commandes_comores()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'numero', c.numero, 'statut', c.statut, 'created_at', c.created_at,
      'livraison_debut', c.livraison_debut, 'livraison_fin', c.livraison_fin,
      'confirmee_le', c.confirmee_le, 'ile', c.ile, 'adresse_livraison', c.adresse_livraison,
      'montant_total', c.montant_total, 'montant_encaisse', c.montant_encaisse, 'encaisse_le', c.encaisse_le,
      'montant_avance_requis', c.montant_avance_requis, 'montant_avance_recu', c.montant_avance_recu,
      'montant_a_rembourser', c.montant_a_rembourser, 'montant_rembourse', c.montant_rembourse,
      'reste_a_encaisser', greatest(coalesce(c.montant_total, 0) - (c.montant_avance_recu - c.montant_a_rembourser), 0),
      'code_suivi', c.code_suivi, 'motif_annulation', c.motif_annulation,
      'relance_le', c.relance_le, 'relance_note', c.relance_note,
      'peut_annuler', c.statut in ('recue', 'confirmee', 'en_achat') and not exists (
        select 1 from commande_items ci2 join envoi_items ei2 on ei2.commande_item_id = ci2.id
        join envois e2 on e2.id = ei2.envoi_id where ci2.commande_id = c.id and e2.statut <> 'brouillon'),
      'client', jsonb_build_object('nom', coalesce(c.nom_client, trim(concat(u.prenom, ' ', u.nom))),
                                   'telephone', coalesce(c.telephone_invite, u.telephone)),
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ci.id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'taille', v.taille, 'couleur', v.couleur, 'etat', ci.etat,
          'quantite', ci.quantite, 'quantite_recue', ei.quantite_recue, 'avance_unitaire', ci.avance_unitaire,
          'envoi_numero', e.numero, 'envoi_statut', e.statut,
          'envoi_arrivee_prevue', e.date_arrivee_estimee, 'envoi_transporteur', e.transporteur
        ) order by p.nom), '[]'::jsonb)
        from commande_items ci left join produits p on p.id = ci.produit_id
        left join variantes v on v.id = ci.variante_id
        left join envoi_items ei on ei.commande_item_id = ci.id left join envois e on e.id = ei.envoi_id
        where ci.commande_id = c.id and ci.etat <> 'retiree'),
      'derniere_note', (select s.note from suivi_statuts s where s.commande_id = c.id order by s.created_at desc limit 1)
    ) order by c.created_at desc)
    from commandes c left join users u on u.id = c.user_id
    where c.statut not in ('livree', 'annulee')
       or (c.statut = 'livree' and c.encaisse_le > now() - interval '30 days')
       or (c.statut = 'annulee' and (c.created_at > now() - interval '30 days'
                                     or c.montant_rembourse < c.montant_a_rembourser))
  ), '[]'::jsonb);
end; $function$;
