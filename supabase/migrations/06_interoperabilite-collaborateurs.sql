-- ══════════════════════════════════════════════════════════════════
--  06 — INTEROPÉRABILITÉ ÉTRANGER ↔ COMORES ↔ ADMIN
--  À lancer APRÈS 05_rattachement-commandes.sql
--
--  Retour de démo : le collaborateur Comores est le contact des clients.
--  Il doit donc voir chaque commande dès son arrivée, pouvoir relancer
--  l'étranger, et annuler à la demande du client tant que rien n'est expédié.
-- ══════════════════════════════════════════════════════════════════


-- ─────────── 1. RELANCES ET ALERTES ───────────
alter table commandes add column if not exists relance_le timestamptz;
alter table commandes add column if not exists relance_note text;
alter table commandes add column if not exists relance_par uuid references users(id);

-- Messages laissés sur un envoi pour l'étranger (ex : "CMD-0012 annulée, ligne retirée")
alter table envois add column if not exists alertes jsonb not null default '[]'::jsonb;


-- ─────────── 2. QUAND UNE COMMANDE EST ANNULÉE : PLUS D'ACHAT "POUR LE STOCK" ───────────
-- Avant : une ligne annulée dans un envoi en préparation devenait un achat pour le stock.
-- Maintenant (pas de stock aux Comores) : la ligne est RETIRÉE de l'envoi, et l'étranger
-- reçoit une alerte sur cet envoi. Ce qui est déjà arrivé aux Comores va toujours au stock.
create or replace function public._liberer_ligne(p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ei envoi_items%rowtype;
  v_statut_envoi text;
  v_quantite integer;
  v_numero bigint;
  v_nom text;
begin
  select * into v_ei from envoi_items where commande_item_id = p_item;
  if not found then return; end if;

  select statut into v_statut_envoi from envois where id = v_ei.envoi_id;
  select ci.quantite, c.numero into v_quantite, v_numero
  from commande_items ci join commandes c on c.id = ci.commande_id where ci.id = p_item;
  select nom into v_nom from produits where id = v_ei.produit_id;

  if v_statut_envoi = 'brouillon' then
    delete from envoi_items where id = v_ei.id;
    update envois
       set alertes = alertes || jsonb_build_array(jsonb_build_object(
             'date', now(),
             'message', 'CMD-' || lpad(v_numero::text, 4, '0') || ' annulée : « ' || coalesce(v_nom, '?')
                        || ' » × ' || v_ei.quantite_envoyee || ' retiré de cet envoi. Ne l''achète pas pour cette commande.')),
           updated_at = now()
     where id = v_ei.envoi_id;

  elsif v_statut_envoi in ('recu', 'recu_avec_ecarts') then
    update produits
       set stock_comores = stock_comores + least(coalesce(v_ei.quantite_recue, 0), v_quantite)
     where id = v_ei.produit_id;
  end if;
  -- En route : rien maintenant, la réception enverra le produit au stock.
end;
$$;


-- ─────────── 3. GUICHET COMORES : ANNULER (à la demande du client) ───────────
-- Règle : possible tant que RIEN n'est parti (même partiellement).
create or replace function public.annuler_commande_comores(p_commande uuid, p_motif text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_statut text;
  v_item uuid;
  v_prenom text;
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  if coalesce(trim(p_motif), '') = '' then raise exception 'MOTIF_OBLIGATOIRE'; end if;

  select statut into v_statut from commandes where id = p_commande for update;
  if v_statut is null then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_statut = 'annulee' then raise exception 'DEJA_ANNULEE'; end if;
  if v_statut = 'livree' then raise exception 'DEJA_LIVREE'; end if;
  if v_statut not in ('recue', 'confirmee', 'en_achat') then raise exception 'DEJA_EXPEDIEE'; end if;

  -- "en_achat" peut cacher une ligne déjà partie dans un AUTRE envoi : on vérifie
  if exists (
    select 1 from commande_items ci
    join envoi_items ei on ei.commande_item_id = ci.id
    join envois e on e.id = ei.envoi_id
    where ci.commande_id = p_commande and e.statut <> 'brouillon'
  ) then
    raise exception 'DEJA_EXPEDIEE';
  end if;

  for v_item in select id from commande_items where commande_id = p_commande and etat <> 'retiree' loop
    perform public._liberer_ligne(v_item);
  end loop;

  select prenom into v_prenom from users where id = auth.uid();
  perform set_config('app.guichet', 'oui', true);
  update commandes set motif_annulation = trim(p_motif) where id = p_commande;
  perform public._changer_statut(p_commande, 'annulee',
    'Annulée par ' || coalesce(v_prenom, 'le collaborateur Comores') || ' : ' || trim(p_motif));
end;
$$;


-- ─────────── 4. GUICHET COMORES : RELANCER L'ACHAT ───────────
-- La commande remonte en tête de la liste "À acheter" de l'étranger, avec le message.
-- Anti-harcèlement : une relance par 24 h et par commande.
create or replace function public.relancer_achat(p_commande uuid, p_message text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_c commandes%rowtype;
  v_prenom text;
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  select * into v_c from commandes where id = p_commande for update;
  if not found then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_c.statut not in ('confirmee', 'en_achat') then raise exception 'RELANCE_IMPOSSIBLE'; end if;
  if v_c.relance_le is not null and v_c.relance_le > now() - interval '24 hours' then
    raise exception 'DEJA_RELANCEE';
  end if;

  select prenom into v_prenom from users where id = auth.uid();
  perform set_config('app.guichet', 'oui', true);
  update commandes
     set relance_le = now(), relance_note = nullif(trim(p_message), ''), relance_par = auth.uid()
   where id = p_commande;
  perform public._suivi(p_commande, v_c.statut,
    'Relance de l''achat par ' || coalesce(v_prenom, 'Comores') || coalesce(' : ' || nullif(trim(p_message), ''), ''));
end;
$$;


-- ─────────── 5. ESPACE COMORES : TOUTES les commandes, dès leur arrivée ───────────
create or replace function public.commandes_comores()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'numero', c.numero, 'statut', c.statut, 'created_at', c.created_at,
      'confirmee_le', c.confirmee_le, 'ile', c.ile, 'adresse_livraison', c.adresse_livraison,
      'montant_total', c.montant_total, 'montant_encaisse', c.montant_encaisse, 'encaisse_le', c.encaisse_le,
      'code_suivi', c.code_suivi, 'motif_annulation', c.motif_annulation,
      'relance_le', c.relance_le, 'relance_note', c.relance_note,
      -- Peut-il annuler ? Rien ne doit être parti, même partiellement
      'peut_annuler', c.statut in ('recue', 'confirmee', 'en_achat') and not exists (
        select 1 from commande_items ci2 join envoi_items ei2 on ei2.commande_item_id = ci2.id
        join envois e2 on e2.id = ei2.envoi_id
        where ci2.commande_id = c.id and e2.statut <> 'brouillon'),
      'client', jsonb_build_object(
        'nom', coalesce(c.nom_client, trim(concat(u.prenom, ' ', u.nom))),
        'telephone', coalesce(c.telephone_invite, u.telephone)
      ),
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ci.id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'taille', v.taille, 'couleur', v.couleur, 'etat', ci.etat,
          'quantite', ci.quantite, 'quantite_recue', ei.quantite_recue,
          'envoi_numero', e.numero, 'envoi_statut', e.statut,
          'envoi_arrivee_prevue', e.date_arrivee_estimee, 'envoi_transporteur', e.transporteur
        ) order by p.nom), '[]'::jsonb)
        from commande_items ci
        left join produits p on p.id = ci.produit_id
        left join variantes v on v.id = ci.variante_id
        left join envoi_items ei on ei.commande_item_id = ci.id
        left join envois e on e.id = ei.envoi_id
        where ci.commande_id = c.id and ci.etat <> 'retiree'
      ),
      'derniere_note', (
        select s.note from suivi_statuts s where s.commande_id = c.id order by s.created_at desc limit 1
      )
    ) order by c.created_at desc)
    from commandes c left join users u on u.id = c.user_id
    where c.statut not in ('livree', 'annulee')
       or (c.statut = 'livree' and c.encaisse_le > now() - interval '30 days')
       or (c.statut = 'annulee' and c.created_at > now() - interval '30 days')
  ), '[]'::jsonb);
end;
$$;


-- ─────────── 6. ESPACE ÉTRANGER : "à acheter" avec les relances ───────────
create or replace function public.lignes_a_acheter()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.mon_role(), '') not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', ci.id, 'commande_numero', c.numero, 'confirmee_le', c.confirmee_le, 'ile', c.ile,
      'produit_id', ci.produit_id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
      'prix_achat', p.prix_achat, 'taille', v.taille, 'couleur', v.couleur,
      'quantite', ci.quantite, 'etat', ci.etat, 'note_etat', ci.note_etat,
      'relance_le', c.relance_le, 'relance_note', c.relance_note
    ) order by c.relance_le desc nulls last, c.confirmee_le, c.numero)
    from commande_items ci
    join commandes c on c.id = ci.commande_id
    left join produits p on p.id = ci.produit_id
    left join variantes v on v.id = ci.variante_id
    where c.statut in ('confirmee', 'en_achat')
      and ci.etat in ('active', 'indisponible')
      and not exists (select 1 from envoi_items ei where ei.commande_item_id = ci.id)
  ), '[]'::jsonb);
end;
$$;

-- Ses envois, avec le numéro de commande de chaque ligne et les alertes
-- (il ne peut pas lire la table commandes directement : confidentialité des clients)
create or replace function public.envois_etranger()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_role text := coalesce(public.mon_role(), '');
begin
  if v_role not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(to_jsonb(e) || jsonb_build_object(
      'envoi_items', (
        select coalesce(jsonb_agg(to_jsonb(ei) || jsonb_build_object(
          'commande_numero', c.numero, 'taille', v.taille, 'couleur', v.couleur
        )), '[]'::jsonb)
        from envoi_items ei
        left join commande_items ci on ci.id = ei.commande_item_id
        left join commandes c on c.id = ci.commande_id
        left join variantes v on v.id = ci.variante_id
        where ei.envoi_id = e.id
      )
    ) order by e.created_at desc)
    from envois e
    where v_role = 'admin' or e.cree_par = auth.uid()
  ), '[]'::jsonb);
end;
$$;

-- "J'ai compris" : l'étranger efface les alertes d'un de ses envois
create or replace function public.effacer_alertes_envoi(p_envoi_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_role text := coalesce(public.mon_role(), '');
begin
  if v_role not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  update envois set alertes = '[]'::jsonb
   where id = p_envoi_id and (cree_par = auth.uid() or v_role = 'admin');
end;
$$;


-- ─────────── 7. ADMIN : voir aussi les relances ───────────
-- (on complète la vue admin existante sans la réécrire : un petit guichet dédié)
create or replace function public.relances_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  return coalesce((
    select jsonb_object_agg(id::text, jsonb_build_object('le', relance_le, 'note', relance_note))
    from commandes where relance_le is not null
  ), '{}'::jsonb);
end;
$$;


-- ─────────── 8. DROITS ───────────
do $$
declare f text;
begin
  foreach f in array array[
    'annuler_commande_comores(uuid, text)',
    'relancer_achat(uuid, text)',
    'commandes_comores()',
    'lignes_a_acheter()',
    'envois_etranger()',
    'effacer_alertes_envoi(uuid)',
    'relances_admin()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function public._liberer_ligne(uuid) from public, anon, authenticated;
