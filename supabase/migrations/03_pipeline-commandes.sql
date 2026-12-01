-- ══════════════════════════════════════════════════════════════════
--  PIPELINE DES COMMANDES
--  À lancer UNE fois dans Supabase → SQL Editor (APRÈS espaces-collaborateurs.sql)
--
--  Chemin d'une commande (pour l'instant, tout est acheté après commande) :
--
--   recue → confirmee → en_achat → expediee → arrivee → en_livraison → livree
--   (client)  (admin)   (étranger, automatique)  (Comores)   (Comores)
--
--   + echec_livraison (client absent, refus…)   + annulee
--
--  Même principe que les envois : personne n'écrit directement les statuts.
--  Tout passe par des fonctions-guichets qui vérifient les règles.
-- ══════════════════════════════════════════════════════════════════


-- ─────────── 1. COMMANDES : numéro lisible, nouveaux statuts, encaissement ───────────
alter table commandes add column if not exists numero bigint generated always as identity;  -- "CMD-0012"

alter table commandes drop constraint if exists commandes_statut_check;
-- Les anciens statuts sont traduits vers les nouveaux
update commandes set statut = case statut
  when 'en_preparation' then 'en_achat'
  when 'en_transit' then 'expediee'
  when 'arrivee_port' then 'arrivee'
  else statut end;
alter table commandes add constraint commandes_statut_check check (statut in (
  'recue', 'confirmee', 'en_achat', 'expediee', 'arrivee',
  'en_livraison', 'livree', 'echec_livraison', 'annulee'
));

alter table commandes add column if not exists confirmee_le timestamptz;
alter table commandes add column if not exists motif_annulation text;
alter table commandes add column if not exists montant_encaisse numeric;
alter table commandes add column if not exists encaisse_le timestamptz;
alter table commandes add column if not exists encaisse_par uuid references users(id);
alter table commandes drop constraint if exists commandes_encaisse_positif;
alter table commandes add constraint commandes_encaisse_positif check (montant_encaisse is null or montant_encaisse >= 0);


-- ─────────── 2. LIGNES DE COMMANDE : état de chaque produit commandé ───────────
-- active       → normal
-- indisponible → le fournisseur ne l'a plus (signalé par le collaborateur étranger)
-- retiree      → l'admin l'a retirée de la commande (le total baisse d'autant)
alter table commande_items add column if not exists etat text not null default 'active';
alter table commande_items drop constraint if exists commande_items_etat_check;
alter table commande_items add constraint commande_items_etat_check check (etat in ('active', 'indisponible', 'retiree'));
alter table commande_items add column if not exists note_etat text;


-- ─────────── 3. LIEN ENVOI ↔ LIGNE DE COMMANDE ───────────
-- Une ligne d'envoi peut maintenant être "pour la commande X" (achat après commande)
-- ou "pour le stock" (commande_item_id vide).
alter table envoi_items add column if not exists commande_item_id uuid references commande_items(id);
alter table envoi_items drop column if exists commande_id;   -- remplacée par commande_item_id (plus précis)

-- Avant : un produit = une ligne par envoi. Maintenant : le même produit peut
-- apparaître pour 2 commandes différentes dans le même envoi.
alter table envoi_items drop constraint if exists envoi_items_envoi_id_produit_id_key;
create unique index if not exists envoi_items_ligne_unique
  on envoi_items (envoi_id, produit_id, commande_item_id) nulls not distinct;
-- Une ligne de commande ne peut être que dans UN seul envoi
create unique index if not exists envoi_items_commande_item_unique
  on envoi_items (commande_item_id) where commande_item_id is not null;


-- ─────────── 4. PROTECTION : impossible de tricher en écrivant directement ───────────
-- Le client crée sa commande depuis le navigateur : il pourrait envoyer
-- statut = 'livree'. Ce déclencheur remet tout d'aplomb, et bloque toute
-- modification de statut qui ne passe pas par un guichet.
-- (Le SQL Editor et le serveur n'ont pas d'auth.uid() : ils ne sont pas bloqués.)
create or replace function public.proteger_commande()
returns trigger language plpgsql as $$
begin
  if auth.uid() is null or coalesce(current_setting('app.guichet', true), '') = 'oui' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.statut := 'recue';
    new.confirmee_le := null;
    new.motif_annulation := null;
    new.montant_encaisse := null;
    new.encaisse_le := null;
    new.encaisse_par := null;
    return new;
  end if;

  if new.statut is distinct from old.statut
     or new.montant_total is distinct from old.montant_total
     or new.montant_encaisse is distinct from old.montant_encaisse
     or new.user_id is distinct from old.user_id then
    raise exception 'MODIFICATION_INTERDITE';
  end if;
  return new;
end;
$$;
drop trigger if exists proteger_commande on commandes;
create trigger proteger_commande before insert or update on commandes
  for each row execute function public.proteger_commande();

create or replace function public.proteger_ligne_commande()
returns trigger language plpgsql as $$
begin
  if auth.uid() is null or coalesce(current_setting('app.guichet', true), '') = 'oui' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.etat := 'active';
    new.note_etat := null;
    return new;
  end if;
  raise exception 'MODIFICATION_INTERDITE';
end;
$$;
drop trigger if exists proteger_ligne_commande on commande_items;
create trigger proteger_ligne_commande before insert or update on commande_items
  for each row execute function public.proteger_ligne_commande();

create or replace function public.proteger_suivi()
returns trigger language plpgsql as $$
begin
  if auth.uid() is null or coalesce(current_setting('app.guichet', true), '') = 'oui' then
    return new;
  end if;
  -- Le client n'a le droit d'écrire que la 1re ligne de suivi ("commande reçue")
  if new.statut <> 'recue' then raise exception 'MODIFICATION_INTERDITE'; end if;
  return new;
end;
$$;
drop trigger if exists proteger_suivi on suivi_statuts;
create trigger proteger_suivi before insert on suivi_statuts
  for each row execute function public.proteger_suivi();


-- ─────────── 5. OUTILS INTERNES (pas appelables depuis le site) ───────────

-- Écrit une ligne dans l'historique de la commande.
-- clock_timestamp() = l'heure EXACTE (à la microseconde). now() donnerait la même
-- heure à toutes les lignes d'une même opération, et l'ordre deviendrait aléatoire.
create or replace function public._suivi(p_commande uuid, p_statut text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.guichet', 'oui', true);
  insert into suivi_statuts (commande_id, statut, note, updated_by, created_at)
  values (p_commande, p_statut, p_note, auth.uid(), clock_timestamp());
end;
$$;

-- Change le statut + écrit l'historique
create or replace function public._changer_statut(p_commande uuid, p_statut text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.guichet', 'oui', true);
  update commandes set statut = p_statut where id = p_commande;
  perform public._suivi(p_commande, p_statut, p_note);
end;
$$;

-- Recalcule automatiquement confirmee / en_achat / expediee / arrivee
-- à partir de l'état des envois qui contiennent les lignes de la commande.
create or replace function public._recalculer_statut_commande(p_commande uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_statut text;
  v_total integer;
  v_liees integer;
  v_parties integer;
  v_recues integer;
  v_nouveau text;
begin
  select statut into v_statut from commandes where id = p_commande for update;
  if v_statut is null or v_statut not in ('confirmee', 'en_achat', 'expediee', 'arrivee') then
    return; -- les autres statuts ne changent que par une action humaine
  end if;

  -- Les lignes "indisponibles" comptent : tant que l'admin n'a pas décidé,
  -- la commande ne peut pas être considérée comme complète.
  select count(*),
         count(ei.id),
         count(ei.id) filter (where e.statut <> 'brouillon'),
         count(ei.id) filter (where e.statut in ('recu', 'recu_avec_ecarts'))
    into v_total, v_liees, v_parties, v_recues
  from commande_items ci
  left join envoi_items ei on ei.commande_item_id = ci.id
  left join envois e on e.id = ei.envoi_id
  where ci.commande_id = p_commande and ci.etat in ('active', 'indisponible');

  if v_total = 0 then return; end if;

  v_nouveau := case
    when v_recues = v_total then 'arrivee'
    when v_parties = v_total then 'expediee'
    when v_liees > 0 then 'en_achat'
    else 'confirmee'
  end;

  if v_nouveau <> v_statut then
    perform public._changer_statut(p_commande, v_nouveau, 'Mise à jour automatique');
  end if;
end;
$$;

-- Remet dans le stock Comores ce qui est déjà arrivé pour une ligne de commande
-- (utilisé quand une commande est annulée ou une ligne retirée après l'arrivée).
create or replace function public._liberer_ligne(p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ei envoi_items%rowtype;
  v_statut_envoi text;
  v_quantite integer;
begin
  select * into v_ei from envoi_items where commande_item_id = p_item;
  if not found then return; end if;

  select statut into v_statut_envoi from envois where id = v_ei.envoi_id;
  select quantite into v_quantite from commande_items where id = p_item;

  if v_statut_envoi = 'brouillon' then
    -- Pas encore parti : la ligne devient un achat "pour le stock".
    -- S'il y a déjà une ligne stock du même produit dans ce brouillon, on fusionne.
    update envoi_items set quantite_envoyee = quantite_envoyee + v_ei.quantite_envoyee
    where envoi_id = v_ei.envoi_id and produit_id = v_ei.produit_id and commande_item_id is null;
    if found then
      delete from envoi_items where id = v_ei.id;
    else
      update envoi_items set commande_item_id = null where id = v_ei.id;
    end if;

  elsif v_statut_envoi in ('recu', 'recu_avec_ecarts') then
    -- Déjà aux Comores : la partie réservée pour le client rejoint le stock
    update produits
      set stock_comores = stock_comores + least(coalesce(v_ei.quantite_recue, 0), v_quantite)
    where id = v_ei.produit_id;
  end if;
  -- En route : rien à faire maintenant, la réception s'en chargera.
end;
$$;


-- ─────────── 6. GUICHETS ADMIN ───────────

create or replace function public.confirmer_commande(p_commande uuid, p_client_joint boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_statut text;
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  -- Règle : pas de confirmation sans appel (paiement à la livraison = risque de fausses commandes)
  if not coalesce(p_client_joint, false) then raise exception 'APPEL_NON_CONFIRME'; end if;

  select statut into v_statut from commandes where id = p_commande for update;
  if v_statut is null then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_statut <> 'recue' then raise exception 'DEJA_TRAITEE'; end if;

  perform set_config('app.guichet', 'oui', true);
  update commandes set confirmee_le = now() where id = p_commande;
  perform public._changer_statut(p_commande, 'confirmee',
    coalesce(nullif(trim(p_note), ''), 'Client joint par téléphone'));
end;
$$;

create or replace function public.annuler_commande_admin(p_commande uuid, p_motif text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_statut text;
  v_item uuid;
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  if coalesce(trim(p_motif), '') = '' then raise exception 'MOTIF_OBLIGATOIRE'; end if;

  select statut into v_statut from commandes where id = p_commande for update;
  if v_statut is null then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_statut = 'livree' then raise exception 'DEJA_LIVREE'; end if;
  if v_statut = 'annulee' then raise exception 'DEJA_ANNULEE'; end if;

  -- Règle "rien n'est perdu" : ce qui a été acheté pour cette commande
  -- devient du stock (brouillon → achat pour le stock ; arrivé → stock Comores).
  for v_item in select id from commande_items where commande_id = p_commande and etat <> 'retiree' loop
    perform public._liberer_ligne(v_item);
  end loop;

  perform set_config('app.guichet', 'oui', true);
  update commandes set motif_annulation = trim(p_motif) where id = p_commande;
  perform public._changer_statut(p_commande, 'annulee', trim(p_motif));
end;
$$;

-- Retirer UN produit de la commande (ex : indisponible, le client accepte sans lui)
create or replace function public.retirer_ligne_commande(p_item uuid, p_motif text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ci commande_items%rowtype;
  v_statut text;
  v_restantes integer;
  v_statut_envoi text;
  v_nom text;
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  if coalesce(trim(p_motif), '') = '' then raise exception 'MOTIF_OBLIGATOIRE'; end if;

  select * into v_ci from commande_items where id = p_item for update;
  if not found then raise exception 'LIGNE_INTROUVABLE'; end if;
  if v_ci.etat = 'retiree' then raise exception 'DEJA_RETIREE'; end if;

  select statut into v_statut from commandes where id = v_ci.commande_id for update;
  if v_statut in ('en_livraison', 'livree', 'annulee') then raise exception 'COMMANDE_VERROUILLEE'; end if;

  -- Règle : on ne retire pas une ligne en plein transport (on attend qu'elle arrive)
  select e.statut into v_statut_envoi
  from envoi_items ei join envois e on e.id = ei.envoi_id
  where ei.commande_item_id = p_item;
  if v_statut_envoi = 'en_route' then raise exception 'LIGNE_EN_ROUTE'; end if;

  -- Règle : on ne retire pas la dernière ligne (il faut annuler la commande)
  select count(*) into v_restantes from commande_items
  where commande_id = v_ci.commande_id and etat <> 'retiree' and id <> p_item;
  if v_restantes = 0 then raise exception 'DERNIERE_LIGNE'; end if;

  perform public._liberer_ligne(p_item);

  perform set_config('app.guichet', 'oui', true);
  update commande_items set etat = 'retiree', note_etat = trim(p_motif) where id = p_item;
  update commandes
    set montant_total = greatest(coalesce(montant_total, 0) - v_ci.quantite * v_ci.prix_unitaire, 0)
  where id = v_ci.commande_id;

  select nom into v_nom from produits where id = v_ci.produit_id;
  perform public._suivi(v_ci.commande_id, v_statut, 'Produit retiré : ' || coalesce(v_nom, '?') || ' — ' || trim(p_motif));
  perform public._recalculer_statut_commande(v_ci.commande_id);
end;
$$;

-- Remettre en "active" une ligne signalée indisponible (le fournisseur l'a de nouveau)
create or replace function public.reactiver_ligne_commande(p_item uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_ci commande_items%rowtype;
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  select * into v_ci from commande_items where id = p_item for update;
  if not found then raise exception 'LIGNE_INTROUVABLE'; end if;
  if v_ci.etat <> 'indisponible' then raise exception 'PAS_INDISPONIBLE'; end if;

  perform set_config('app.guichet', 'oui', true);
  update commande_items set etat = 'active', note_etat = null where id = p_item;
  perform public._recalculer_statut_commande(v_ci.commande_id);
end;
$$;

-- Tout ce dont l'admin a besoin pour suivre les commandes
create or replace function public.commandes_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'numero', c.numero, 'statut', c.statut, 'created_at', c.created_at,
      'confirmee_le', c.confirmee_le, 'ile', c.ile, 'adresse_livraison', c.adresse_livraison,
      'mode_paiement', c.mode_paiement, 'montant_total', c.montant_total,
      'montant_encaisse', c.montant_encaisse, 'encaisse_le', c.encaisse_le,
      'motif_annulation', c.motif_annulation,
      'client', jsonb_build_object('prenom', u.prenom, 'nom', u.nom, 'telephone', coalesce(u.telephone, c.telephone_invite), 'username', u.username),
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ci.id, 'produit_id', ci.produit_id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'taille', v.taille, 'couleur', v.couleur,
          'quantite', ci.quantite, 'prix_unitaire', ci.prix_unitaire,
          'etat', ci.etat, 'note_etat', ci.note_etat,
          -- Règle anti-triche : le prix payé est-il plus bas que le prix du catalogue ?
          'prix_suspect', ci.prix_unitaire < least(p.prix_detail, coalesce(round(p.prix_gros / nullif(p.qte_min_gros, 0)), p.prix_detail)),
          'envoi_numero', e.numero, 'envoi_statut', e.statut, 'quantite_recue', ei.quantite_recue
        ) order by p.nom), '[]'::jsonb)
        from commande_items ci
        left join produits p on p.id = ci.produit_id
        left join variantes v on v.id = ci.variante_id
        left join envoi_items ei on ei.commande_item_id = ci.id
        left join envois e on e.id = ei.envoi_id
        where ci.commande_id = c.id
      ),
      'suivi', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'statut', s.statut, 'note', s.note, 'created_at', s.created_at, 'par', su.prenom
        ) order by s.created_at), '[]'::jsonb)
        from suivi_statuts s left join users su on su.id = s.updated_by
        where s.commande_id = c.id
      )
    ) order by c.created_at desc)
    from commandes c left join users u on u.id = c.user_id
  ), '[]'::jsonb);
end;
$$;


-- ─────────── 7. GUICHETS COLLABORATEUR ÉTRANGER ───────────

-- Ce qu'il faut acheter : lignes des commandes confirmées, pas encore dans un envoi.
-- Règle de confidentialité : il ne voit NI le nom NI le téléphone du client.
create or replace function public.lignes_a_acheter()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.mon_role(), '') not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', ci.id, 'commande_numero', c.numero, 'confirmee_le', c.confirmee_le, 'ile', c.ile,
      'produit_id', ci.produit_id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
      'prix_achat', p.prix_achat, 'taille', v.taille, 'couleur', v.couleur,
      'quantite', ci.quantite, 'etat', ci.etat, 'note_etat', ci.note_etat
    ) order by c.confirmee_le, c.numero)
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

create or replace function public.signaler_indisponible(p_item uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ci commande_items%rowtype;
  v_statut text;
  v_nom text;
begin
  if coalesce(public.mon_role(), '') not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  select * into v_ci from commande_items where id = p_item for update;
  if not found then raise exception 'LIGNE_INTROUVABLE'; end if;
  if v_ci.etat <> 'active' then raise exception 'DEJA_SIGNALEE'; end if;
  if exists (select 1 from envoi_items where commande_item_id = p_item) then raise exception 'LIGNE_DEJA_DANS_UN_ENVOI'; end if;

  select statut into v_statut from commandes where id = v_ci.commande_id;
  if v_statut not in ('confirmee', 'en_achat') then raise exception 'COMMANDE_VERROUILLEE'; end if;

  perform set_config('app.guichet', 'oui', true);
  update commande_items set etat = 'indisponible', note_etat = nullif(trim(p_note), '') where id = p_item;

  select nom into v_nom from produits where id = v_ci.produit_id;
  perform public._suivi(v_ci.commande_id, v_statut,
    'Indisponible chez le fournisseur : ' || coalesce(v_nom, '?') || coalesce(' — ' || nullif(trim(p_note), ''), ''));
end;
$$;

-- sauver_brouillon_envoi : même fonction qu'avant, mais une ligne peut maintenant
-- être liée à une ligne de commande (champ commande_item_id).
create or replace function public.sauver_brouillon_envoi(p_envoi_id uuid, p_infos jsonb, p_lignes jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(public.mon_role(), '');
  v_envoi envois%rowtype;
  v_id uuid;
  v_ligne jsonb;
  v_depart date;
  v_arrivee date;
  v_item uuid;
  v_ci commande_items%rowtype;
  v_statut_cmd text;
  v_commandes uuid[] := '{}';
  v_cmd uuid;
begin
  if v_role not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  if coalesce(trim(p_infos->>'pays_origine'), '') = '' then raise exception 'PAYS_MANQUANT'; end if;

  v_depart := nullif(p_infos->>'date_depart', '')::date;
  v_arrivee := nullif(p_infos->>'date_arrivee_estimee', '')::date;
  if v_depart is not null and v_arrivee is not null and v_arrivee < v_depart then
    raise exception 'DATES_INCOHERENTES';
  end if;

  if p_envoi_id is null then
    insert into envois (pays_origine, fournisseur, transporteur, numero_suivi,
                        date_depart, date_arrivee_estimee, note, cree_par)
    values (trim(p_infos->>'pays_origine'),
            nullif(trim(p_infos->>'fournisseur'), ''),
            nullif(trim(p_infos->>'transporteur'), ''),
            nullif(trim(p_infos->>'numero_suivi'), ''),
            v_depart, v_arrivee,
            nullif(trim(p_infos->>'note'), ''),
            auth.uid())
    returning id into v_id;
  else
    select * into v_envoi from envois where id = p_envoi_id for update;
    if not found then raise exception 'ENVOI_INTROUVABLE'; end if;
    if v_envoi.cree_par <> auth.uid() and v_role <> 'admin' then raise exception 'ACCES_REFUSE'; end if;
    if v_envoi.statut <> 'brouillon' then raise exception 'ENVOI_VERROUILLE'; end if;

    update envois set
      pays_origine = trim(p_infos->>'pays_origine'),
      fournisseur = nullif(trim(p_infos->>'fournisseur'), ''),
      transporteur = nullif(trim(p_infos->>'transporteur'), ''),
      numero_suivi = nullif(trim(p_infos->>'numero_suivi'), ''),
      date_depart = v_depart,
      date_arrivee_estimee = v_arrivee,
      note = nullif(trim(p_infos->>'note'), ''),
      updated_at = now()
    where id = p_envoi_id;

    v_id := p_envoi_id;

    -- On retient les commandes qui étaient liées AVANT : si une ligne est retirée
    -- du brouillon, sa commande doit repasser de "en_achat" à "confirmee".
    select coalesce(array_agg(distinct ci.commande_id), '{}') into v_commandes
    from envoi_items ei join commande_items ci on ci.id = ei.commande_item_id
    where ei.envoi_id = v_id;

    delete from envoi_items where envoi_id = v_id;
  end if;

  for v_ligne in select value from jsonb_array_elements(coalesce(p_lignes, '[]'::jsonb)) loop
    if nullif(v_ligne->>'prix_achat_unitaire', '')::numeric < 0 then raise exception 'PRIX_INVALIDE'; end if;
    v_item := nullif(v_ligne->>'commande_item_id', '')::uuid;

    if v_item is null then
      -- Ligne "pour le stock" : comme avant
      if coalesce((v_ligne->>'quantite_envoyee')::int, 0) <= 0 then raise exception 'QUANTITE_INVALIDE'; end if;
      insert into envoi_items (envoi_id, produit_id, quantite_envoyee, prix_achat_unitaire)
      values (v_id, (v_ligne->>'produit_id')::uuid, (v_ligne->>'quantite_envoyee')::int,
              nullif(v_ligne->>'prix_achat_unitaire', '')::numeric);
    else
      -- Ligne "pour une commande" : produit et quantité imposés par la commande
      select * into v_ci from commande_items where id = v_item for update;
      if not found then raise exception 'LIGNE_INTROUVABLE'; end if;
      if v_ci.etat <> 'active' then raise exception 'LIGNE_INDISPONIBLE'; end if;

      select statut into v_statut_cmd from commandes where id = v_ci.commande_id;
      if v_statut_cmd = 'annulee' then raise exception 'COMMANDE_ANNULEE'; end if;
      if v_statut_cmd not in ('confirmee', 'en_achat') then raise exception 'COMMANDE_NON_CONFIRMEE'; end if;

      if exists (select 1 from envoi_items where commande_item_id = v_item and envoi_id <> v_id) then
        raise exception 'LIGNE_DEJA_DANS_UN_ENVOI';
      end if;

      insert into envoi_items (envoi_id, produit_id, quantite_envoyee, prix_achat_unitaire, commande_item_id)
      values (v_id, v_ci.produit_id, v_ci.quantite,
              nullif(v_ligne->>'prix_achat_unitaire', '')::numeric, v_item);

      v_commandes := array_append(v_commandes, v_ci.commande_id);
    end if;
  end loop;

  foreach v_cmd in array v_commandes loop
    perform public._recalculer_statut_commande(v_cmd);
  end loop;

  return v_id;

exception
  when unique_violation then raise exception 'PRODUIT_EN_DOUBLE';
  when foreign_key_violation then raise exception 'PRODUIT_INTROUVABLE';
  when invalid_text_representation then raise exception 'QUANTITE_INVALIDE';
end;
$$;

-- envoyer_envoi : même règles qu'avant + mise à jour des commandes liées
create or replace function public.envoyer_envoi(p_envoi_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(public.mon_role(), '');
  v_envoi envois%rowtype;
  v_nb integer;
  v_cmd uuid;
begin
  if v_role not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  select * into v_envoi from envois where id = p_envoi_id for update;
  if not found then raise exception 'ENVOI_INTROUVABLE'; end if;
  if v_envoi.cree_par <> auth.uid() and v_role <> 'admin' then raise exception 'ACCES_REFUSE'; end if;
  if v_envoi.statut <> 'brouillon' then raise exception 'ENVOI_VERROUILLE'; end if;

  select count(*) into v_nb from envoi_items where envoi_id = p_envoi_id;
  if v_nb = 0 then raise exception 'ENVOI_VIDE'; end if;
  if coalesce(trim(v_envoi.transporteur), '') = '' then raise exception 'TRANSPORTEUR_MANQUANT'; end if;

  update envois set statut = 'en_route', envoye_le = now(),
    date_depart = coalesce(date_depart, current_date), updated_at = now()
  where id = p_envoi_id;

  for v_cmd in
    select distinct ci.commande_id from envoi_items ei
    join commande_items ci on ci.id = ei.commande_item_id
    where ei.envoi_id = p_envoi_id
  loop
    perform public._recalculer_statut_commande(v_cmd);
  end loop;
end;
$$;

-- supprimer_brouillon_envoi : même règles + les commandes liées repassent en "confirmee"
create or replace function public.supprimer_brouillon_envoi(p_envoi_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(public.mon_role(), '');
  v_envoi envois%rowtype;
  v_commandes uuid[];
  v_cmd uuid;
begin
  if v_role not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  select * into v_envoi from envois where id = p_envoi_id for update;
  if not found then raise exception 'ENVOI_INTROUVABLE'; end if;
  if v_envoi.cree_par <> auth.uid() and v_role <> 'admin' then raise exception 'ACCES_REFUSE'; end if;
  if v_envoi.statut <> 'brouillon' then raise exception 'ENVOI_VERROUILLE'; end if;

  select coalesce(array_agg(distinct ci.commande_id), '{}') into v_commandes
  from envoi_items ei join commande_items ci on ci.id = ei.commande_item_id
  where ei.envoi_id = p_envoi_id;

  delete from envois where id = p_envoi_id;

  foreach v_cmd in array v_commandes loop
    perform public._recalculer_statut_commande(v_cmd);
  end loop;
end;
$$;


-- ─────────── 8. GUICHETS COLLABORATEUR COMORES ───────────

-- Réception : même règles qu'avant, mais les produits achetés POUR un client
-- ne vont PAS dans le stock libre (ils sont réservés à ce client).
-- Exceptions : commande annulée / ligne retirée → stock ; reçu en trop → le surplus va au stock.
create or replace function public.receptionner_envoi(p_envoi_id uuid, p_lignes jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_envoi envois%rowtype;
  v_item envoi_items%rowtype;
  v_ligne jsonb;
  v_recue integer;
  v_motif text;
  v_ecarts integer := 0;
  v_statut text;
  v_vers_stock integer;
  v_qte_cmd integer;
  v_etat_ligne text;
  v_statut_cmd text;
  v_commandes uuid[] := '{}';
  v_cmd uuid;
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  select * into v_envoi from envois where id = p_envoi_id for update;
  if not found then raise exception 'ENVOI_INTROUVABLE'; end if;
  if v_envoi.statut in ('recu', 'recu_avec_ecarts') then raise exception 'DEJA_RECU'; end if;
  if v_envoi.statut <> 'en_route' then raise exception 'PAS_EN_ROUTE'; end if;

  for v_item in select * from envoi_items where envoi_id = p_envoi_id loop
    select x.value into v_ligne
    from jsonb_array_elements(coalesce(p_lignes, '[]'::jsonb)) as x
    where x.value->>'item_id' = v_item.id::text
    limit 1;
    if v_ligne is null then raise exception 'LIGNE_MANQUANTE'; end if;

    begin
      v_recue := (v_ligne->>'quantite_recue')::int;
    exception when others then
      raise exception 'QUANTITE_INVALIDE';
    end;
    if v_recue is null or v_recue < 0 then raise exception 'QUANTITE_INVALIDE'; end if;

    v_motif := nullif(v_ligne->>'motif_ecart', '');
    if v_recue <> v_item.quantite_envoyee then
      if v_motif is null then raise exception 'MOTIF_OBLIGATOIRE'; end if;
      v_ecarts := v_ecarts + 1;
    else
      v_motif := null;
    end if;

    update envoi_items set
      quantite_recue = v_recue,
      motif_ecart = v_motif,
      note_ecart = case when v_motif is null then null else nullif(trim(v_ligne->>'note_ecart'), '') end
    where id = v_item.id;

    -- Combien part dans le stock libre ?
    if v_item.commande_item_id is null then
      v_vers_stock := v_recue;                                   -- achat pour le stock
    else
      select ci.quantite, ci.etat, c.statut, c.id
        into v_qte_cmd, v_etat_ligne, v_statut_cmd, v_cmd
      from commande_items ci join commandes c on c.id = ci.commande_id
      where ci.id = v_item.commande_item_id;

      if v_statut_cmd = 'annulee' or v_etat_ligne = 'retiree' then
        v_vers_stock := v_recue;                                 -- plus personne ne l'attend
      else
        v_vers_stock := greatest(v_recue - v_qte_cmd, 0);        -- seul le surplus va au stock
      end if;
      v_commandes := array_append(v_commandes, v_cmd);
    end if;

    if v_vers_stock > 0 then
      update produits set stock_comores = stock_comores + v_vers_stock where id = v_item.produit_id;
    end if;
  end loop;

  v_statut := case when v_ecarts > 0 then 'recu_avec_ecarts' else 'recu' end;
  update envois set statut = v_statut, recu_par = auth.uid(), recu_le = now(), updated_at = now()
  where id = p_envoi_id;

  foreach v_cmd in array v_commandes loop
    perform public._recalculer_statut_commande(v_cmd);
  end loop;

  return v_statut;
end;
$$;

-- envois_comores : même liste qu'avant, + le numéro de commande de chaque ligne
-- (pour mettre de côté les produits réservés à un client dès la réception)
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
          'commande_numero', c.numero
        ) order by p.nom), '[]'::jsonb)
        from envoi_items i
        join produits p on p.id = i.produit_id
        left join commande_items ci on ci.id = i.commande_item_id
        left join commandes c on c.id = ci.commande_id
        where i.envoi_id = e.id
      )
    ) order by e.envoye_le desc)
    from envois e
    where e.statut <> 'brouillon'
  ), '[]'::jsonb);
end;
$$;

-- Les commandes à livrer (+ les livraisons des 30 derniers jours)
create or replace function public.commandes_comores()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'numero', c.numero, 'statut', c.statut, 'ile', c.ile,
      'adresse_livraison', c.adresse_livraison, 'montant_total', c.montant_total,
      'montant_encaisse', c.montant_encaisse, 'encaisse_le', c.encaisse_le,
      'client', jsonb_build_object('prenom', u.prenom, 'nom', u.nom, 'telephone', coalesce(u.telephone, c.telephone_invite)),
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ci.id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'taille', v.taille, 'couleur', v.couleur,
          'quantite', ci.quantite, 'quantite_recue', ei.quantite_recue
        ) order by p.nom), '[]'::jsonb)
        from commande_items ci
        left join produits p on p.id = ci.produit_id
        left join variantes v on v.id = ci.variante_id
        left join envoi_items ei on ei.commande_item_id = ci.id
        where ci.commande_id = c.id and ci.etat <> 'retiree'
      ),
      'derniere_note', (
        select s.note from suivi_statuts s where s.commande_id = c.id order by s.created_at desc limit 1
      )
    ) order by c.numero)
    from commandes c left join users u on u.id = c.user_id
    where c.statut in ('arrivee', 'en_livraison', 'echec_livraison')
       or (c.statut = 'livree' and c.encaisse_le > now() - interval '30 days')
  ), '[]'::jsonb);
end;
$$;

create or replace function public.demarrer_livraison(p_commande uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_statut text;
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  select statut into v_statut from commandes where id = p_commande for update;
  if v_statut is null then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_statut not in ('arrivee', 'echec_livraison') then raise exception 'PAS_PRETE'; end if;
  perform public._changer_statut(p_commande, 'en_livraison',
    case when v_statut = 'echec_livraison' then 'Nouvelle tentative de livraison' else 'Parti en livraison' end);
end;
$$;

create or replace function public.marquer_livree(p_commande uuid, p_montant numeric, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_c commandes%rowtype;
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  select * into v_c from commandes where id = p_commande for update;
  if not found then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_c.statut <> 'en_livraison' then raise exception 'PAS_EN_LIVRAISON'; end if;
  if p_montant is null or p_montant < 0 then raise exception 'MONTANT_INVALIDE'; end if;
  -- Règle : si l'argent encaissé ne correspond pas au total, on doit dire pourquoi
  if p_montant <> coalesce(v_c.montant_total, 0) and coalesce(trim(p_note), '') = '' then
    raise exception 'NOTE_OBLIGATOIRE';
  end if;

  perform set_config('app.guichet', 'oui', true);
  update commandes set montant_encaisse = p_montant, encaisse_le = now(), encaisse_par = auth.uid()
  where id = p_commande;
  perform public._changer_statut(p_commande, 'livree',
    'Encaissé ' || p_montant || ' KMF' || coalesce(' — ' || nullif(trim(p_note), ''), ''));
end;
$$;

create or replace function public.signaler_echec_livraison(p_commande uuid, p_motif text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_statut text;
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;
  if p_motif is null or p_motif not in ('absent', 'injoignable', 'refus', 'adresse_introuvable', 'autre') then
    raise exception 'MOTIF_OBLIGATOIRE';
  end if;
  select statut into v_statut from commandes where id = p_commande for update;
  if v_statut is null then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_statut <> 'en_livraison' then raise exception 'PAS_EN_LIVRAISON'; end if;
  perform public._changer_statut(p_commande, 'echec_livraison',
    'Échec : ' || p_motif || coalesce(' — ' || nullif(trim(p_note), ''), ''));
end;
$$;


-- ─────────── 9. GUICHET CLIENT ───────────
-- Règle : le client peut annuler seul tant que la commande n'est pas confirmée
create or replace function public.annuler_ma_commande(p_commande uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_c commandes%rowtype;
begin
  select * into v_c from commandes where id = p_commande for update;
  if not found or v_c.user_id is distinct from auth.uid() then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_c.statut <> 'recue' then raise exception 'ANNULATION_IMPOSSIBLE'; end if;

  perform set_config('app.guichet', 'oui', true);
  update commandes set motif_annulation = 'Annulée par le client' where id = p_commande;
  perform public._changer_statut(p_commande, 'annulee', 'Annulée par le client');
end;
$$;


-- ─────────── 10. QUI PEUT APPELER QUOI ───────────
-- Outils internes : personne depuis le site
revoke execute on function public._suivi(uuid, text, text) from public, anon, authenticated;
revoke execute on function public._changer_statut(uuid, text, text) from public, anon, authenticated;
revoke execute on function public._recalculer_statut_commande(uuid) from public, anon, authenticated;
revoke execute on function public._liberer_ligne(uuid) from public, anon, authenticated;

-- Guichets : seulement les personnes connectées (chaque guichet vérifie ensuite le rôle)
do $$
declare f text;
begin
  foreach f in array array[
    'confirmer_commande(uuid, boolean, text)',
    'annuler_commande_admin(uuid, text)',
    'retirer_ligne_commande(uuid, text)',
    'reactiver_ligne_commande(uuid)',
    'commandes_admin()',
    'lignes_a_acheter()',
    'signaler_indisponible(uuid, text)',
    'sauver_brouillon_envoi(uuid, jsonb, jsonb)',
    'envoyer_envoi(uuid)',
    'supprimer_brouillon_envoi(uuid)',
    'receptionner_envoi(uuid, jsonb)',
    'envois_comores()',
    'commandes_comores()',
    'demarrer_livraison(uuid)',
    'marquer_livree(uuid, numeric, text)',
    'signaler_echec_livraison(uuid, text, text)',
    'annuler_ma_commande(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
