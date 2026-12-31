-- 23_contact-whatsapp.sql — Mission 24 : savoir quand un client clique sur « Écrire sur WhatsApp »
-- Après ce clic, la conversation continue sur WhatsApp et on perdait toute trace.
-- 1) commandes.whatsapp_premier_clic / whatsapp_dernier_clic / whatsapp_nb_clics : résumé visible par l'admin et les Comores
-- 2) table commande_clics_whatsapp : l'historique complet (quand, depuis quelle page, pour quel motif)
-- 3) signaler_clic_whatsapp(code_suivi, contexte) : appelée par le site au moment du clic (client invité ou connecté)
-- 4) commandes_admin et commandes_comores renvoient le résumé

alter table public.commandes add column if not exists whatsapp_premier_clic timestamptz;
alter table public.commandes add column if not exists whatsapp_dernier_clic timestamptz;
alter table public.commandes add column if not exists whatsapp_nb_clics integer not null default 0;

create table if not exists public.commande_clics_whatsapp (
  id bigint generated always as identity primary key,
  commande_id uuid not null references public.commandes(id) on delete cascade,
  contexte text not null check (contexte in ('paiement', 'question', 'retrait_article')),
  page text not null check (page in ('confirmation', 'suivi')),
  created_at timestamptz not null default now()
);
create index if not exists commande_clics_whatsapp_commande_idx on public.commande_clics_whatsapp (commande_id, created_at desc);
alter table public.commande_clics_whatsapp enable row level security; -- aucune policy : lecture seulement via les fonctions admin
revoke all on public.commande_clics_whatsapp from anon, authenticated;

-- Appelée au clic. Ne renvoie jamais d'erreur au client (le clic doit toujours ouvrir WhatsApp),
-- sauf paramètres invalides. Limite : 20 clics par commande et par heure.
create or replace function public.signaler_clic_whatsapp(p_code text, p_contexte text, p_page text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if p_code is null or length(p_code) < 20 or length(p_code) > 64 then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if p_contexte not in ('paiement', 'question', 'retrait_article') or p_page not in ('confirmation', 'suivi') then
    raise exception 'PARAMETRES_INVALIDES';
  end if;
  select id into v_id from commandes where code_suivi = p_code;
  if v_id is null then return; end if;
  if not public.verifier_limite('wa:' || p_code, 20, 3600) then return; end if;

  insert into commande_clics_whatsapp (commande_id, contexte, page) values (v_id, p_contexte, p_page);
  update commandes
     set whatsapp_premier_clic = coalesce(whatsapp_premier_clic, now()),
         whatsapp_dernier_clic = now(),
         whatsapp_nb_clics = whatsapp_nb_clics + 1
   where id = v_id;
end; $function$;

revoke all on function public.signaler_clic_whatsapp(text, text, text) from public;
grant execute on function public.signaler_clic_whatsapp(text, text, text) to anon, authenticated;

-- Historique des clics d'une commande (admin et collaborateur Comores)
create or replace function public.clics_whatsapp_commande(p_commande uuid)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('contexte', contexte, 'page', page, 'le', created_at) order by created_at desc)
                   from commande_clics_whatsapp where commande_id = p_commande), '[]'::jsonb);
end; $function$;

revoke all on function public.clics_whatsapp_commande(uuid) from public, anon;
grant execute on function public.clics_whatsapp_commande(uuid) to authenticated;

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
      'motif_annulation', c.motif_annulation, 'code_suivi', c.code_suivi, 'whatsapp_premier_clic', c.whatsapp_premier_clic, 'whatsapp_dernier_clic', c.whatsapp_dernier_clic, 'whatsapp_nb_clics', c.whatsapp_nb_clics,
      'client', jsonb_build_object(
        'nom', coalesce(c.nom_client, trim(concat(u.prenom, ' ', u.nom))),
        'telephone', coalesce(c.telephone_invite, u.telephone),
        'email', c.email_client, 'compte', u.username),
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ci.id, 'produit_id', ci.produit_id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'stockage', v.stockage, 'reseau', v.reseau, 'etat_produit', v.etat_produit, 'modele', v.modele, 'type_version', v.type_version, 'prix_variante', v.prix,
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
      'code_suivi', c.code_suivi, 'motif_annulation', c.motif_annulation, 'whatsapp_premier_clic', c.whatsapp_premier_clic, 'whatsapp_dernier_clic', c.whatsapp_dernier_clic, 'whatsapp_nb_clics', c.whatsapp_nb_clics,
      'relance_le', c.relance_le, 'relance_note', c.relance_note,
      'peut_annuler', c.statut in ('recue', 'confirmee', 'en_achat') and not exists (
        select 1 from commande_items ci2 join envoi_items ei2 on ei2.commande_item_id = ci2.id
        join envois e2 on e2.id = ei2.envoi_id where ci2.commande_id = c.id and e2.statut <> 'brouillon'),
      'client', jsonb_build_object('nom', coalesce(c.nom_client, trim(concat(u.prenom, ' ', u.nom))),
                                   'telephone', coalesce(c.telephone_invite, u.telephone)),
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ci.id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'stockage', v.stockage, 'reseau', v.reseau, 'etat_produit', v.etat_produit, 'modele', v.modele, 'type_version', v.type_version, 'prix_variante', v.prix,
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
