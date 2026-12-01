-- ══════════════════════════════════════════════════════════════════
--  COMMANDES CÔTÉ CLIENT : avec ou sans compte, suivi par lien secret
--  À lancer APRÈS pipeline-commandes.sql
--
--  Règle clé : le navigateur n'envoie QUE "quels produits, combien".
--  Les prix sont recalculés ici, depuis le catalogue. Impossible de
--  tricher sur le total, même en bidouillant le site.
-- ══════════════════════════════════════════════════════════════════


-- ─────────── 1. INFOS CLIENT SUR LA COMMANDE ───────────
alter table commandes add column if not exists nom_client text;
alter table commandes add column if not exists email_client text;
alter table commandes add column if not exists montant_livraison numeric not null default 0;
-- Lien secret de suivi : 32 caractères aléatoires, impossible à deviner
alter table commandes add column if not exists code_suivi text;
create unique index if not exists commandes_code_suivi_unique on commandes (code_suivi);
update commandes set code_suivi = replace(gen_random_uuid()::text, '-', '') where code_suivi is null;


-- ─────────── 2. VERROUS : on ne crée une commande QUE par le guichet ───────────
-- Correction de la faille : avant, on laissait passer tout ce qui n'avait pas
-- d'auth.uid() — donc aussi les visiteurs anonymes. Maintenant on regarde le
-- RÔLE de la requête : seuls "anon" et "authenticated" (= le site) sont verrouillés.
create or replace function public.proteger_commande()
returns trigger language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated')
     or coalesce(current_setting('app.guichet', true), '') = 'oui' then
    return new;
  end if;

  if tg_op = 'INSERT' then raise exception 'PASSER_PAR_LE_GUICHET'; end if;

  if new.statut is distinct from old.statut
     or new.montant_total is distinct from old.montant_total
     or new.montant_encaisse is distinct from old.montant_encaisse
     or new.user_id is distinct from old.user_id
     or new.code_suivi is distinct from old.code_suivi then
    raise exception 'MODIFICATION_INTERDITE';
  end if;
  return new;
end;
$$;

create or replace function public.proteger_ligne_commande()
returns trigger language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated')
     or coalesce(current_setting('app.guichet', true), '') = 'oui' then
    return new;
  end if;
  if tg_op = 'INSERT' then raise exception 'PASSER_PAR_LE_GUICHET'; end if;
  raise exception 'MODIFICATION_INTERDITE';
end;
$$;

create or replace function public.proteger_suivi()
returns trigger language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated')
     or coalesce(current_setting('app.guichet', true), '') = 'oui' then
    return new;
  end if;
  raise exception 'PASSER_PAR_LE_GUICHET';
end;
$$;


-- ─────────── 3. GUICHET : PASSER UNE COMMANDE (invité ou connecté) ───────────
-- p_lignes = [{ "produit_id": "...", "mode": "unite" | "lot", "quantite": 2 }]
-- p_infos  = { prenom, nom, telephone, email, ile, adresse }
create or replace function public.passer_commande(p_lignes jsonb, p_infos jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_prenom text := trim(coalesce(p_infos->>'prenom', ''));
  v_nom text := nullif(trim(coalesce(p_infos->>'nom', '')), '');
  v_tel text := regexp_replace(coalesce(p_infos->>'telephone', ''), '[\s.()-]', '', 'g');
  v_email text := nullif(lower(trim(coalesce(p_infos->>'email', ''))), '');
  v_ile text := p_infos->>'ile';
  v_adresse text := trim(coalesce(p_infos->>'adresse', ''));
  v_ligne jsonb;
  v_p produits%rowtype;
  v_mode text;
  v_q integer;
  v_items jsonb := '[]'::jsonb;
  v_sous_total numeric := 0;
  v_frais numeric;
  v_total numeric;
  v_en_attente integer;
  v_id uuid;
  v_numero bigint;
  v_code text;
begin
  -- Le panier
  if jsonb_typeof(p_lignes) is distinct from 'array' or jsonb_array_length(p_lignes) = 0 then
    raise exception 'PANIER_VIDE';
  end if;
  if jsonb_array_length(p_lignes) > 50 then raise exception 'PANIER_TROP_GRAND'; end if;

  -- Les coordonnées
  if length(v_prenom) < 2 then raise exception 'PRENOM_MANQUANT'; end if;
  if v_tel !~ '^\+[0-9]{8,15}$' then raise exception 'TELEPHONE_INVALIDE'; end if;
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'EMAIL_INVALIDE';
  end if;
  if v_ile is null or v_ile not in ('Grande Comore', 'Anjouan', 'Moheli') then raise exception 'ILE_INVALIDE'; end if;
  if length(v_adresse) < 5 then raise exception 'ADRESSE_MANQUANTE'; end if;

  -- Anti-abus : pas plus de 3 commandes en attente de confirmation par téléphone
  select count(*) into v_en_attente from commandes where telephone_invite = v_tel and statut = 'recue';
  if v_en_attente >= 3 then raise exception 'TROP_DE_COMMANDES_EN_ATTENTE'; end if;

  -- 1. On vérifie et on calcule TOUTES les lignes avant d'écrire quoi que ce soit
  for v_ligne in select value from jsonb_array_elements(p_lignes) loop
    select * into v_p from produits where id = (v_ligne->>'produit_id')::uuid;
    if not found or not coalesce(v_p.actif, false) then
      raise exception 'PRODUIT_INDISPONIBLE:%', coalesce(v_p.nom, 'un produit');
    end if;

    v_mode := coalesce(v_ligne->>'mode', 'unite');
    v_q := (v_ligne->>'quantite')::int;
    if v_q is null or v_q < 1 or v_q > 999 then raise exception 'QUANTITE_INVALIDE'; end if;

    if v_mode = 'unite' then
      v_sous_total := v_sous_total + v_q * v_p.prix_detail;
      v_items := v_items || jsonb_build_object(
        'produit_id', v_p.id, 'quantite', v_q, 'prix_unitaire', v_p.prix_detail);
    elsif v_mode = 'lot' then
      if v_p.prix_gros is null or coalesce(v_p.qte_min_gros, 0) < 2 then
        raise exception 'LOT_INDISPONIBLE:%', v_p.nom;
      end if;
      -- On stocke des PIÈCES au prix unitaire du lot (ex : 2 lots de 10 = 20 pièces à 1 800)
      v_sous_total := v_sous_total + v_q * v_p.prix_gros;
      v_items := v_items || jsonb_build_object(
        'produit_id', v_p.id, 'quantite', v_q * v_p.qte_min_gros,
        'prix_unitaire', v_p.prix_gros / v_p.qte_min_gros);
    else
      raise exception 'PANIER_INVALIDE';
    end if;
  end loop;

  -- 2. Frais de livraison de l'île (0 si aucun tarif n'est défini)
  select prix into v_frais from frais_livraison where ile = v_ile order by prix limit 1;
  v_frais := coalesce(v_frais, 0);
  v_total := round(v_sous_total + v_frais);
  v_code := replace(gen_random_uuid()::text, '-', '');

  -- 3. On écrit tout d'un coup (une seule transaction : tout ou rien)
  perform set_config('app.guichet', 'oui', true);

  insert into commandes (user_id, telephone_invite, nom_client, email_client, ile, adresse_livraison,
                         mode_paiement, montant_livraison, montant_total, code_suivi)
  values (auth.uid(), v_tel, v_prenom || coalesce(' ' || v_nom, ''), v_email, v_ile, v_adresse,
          'livraison', v_frais, v_total, v_code)
  returning id, numero into v_id, v_numero;

  insert into commande_items (commande_id, produit_id, quantite, prix_unitaire)
  select v_id, (x->>'produit_id')::uuid, (x->>'quantite')::int, (x->>'prix_unitaire')::numeric
  from jsonb_array_elements(v_items) as x;

  perform public._suivi(v_id, 'recue', 'Commande passée sur le site');

  return jsonb_build_object('numero', v_numero, 'code_suivi', v_code, 'montant_total', v_total);

exception
  when invalid_text_representation then raise exception 'PANIER_INVALIDE';
end;
$$;


-- ─────────── 4. SUIVI PAR LIEN SECRET (sans compte) ───────────
-- Règle de confidentialité : le lien montre la commande, mais jamais les notes
-- internes de l'équipe, et le téléphone est masqué (si le lien circule par erreur).
create or replace function public.suivre_commande(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_c commandes%rowtype;
begin
  if p_code is null or length(p_code) < 20 then raise exception 'COMMANDE_INTROUVABLE'; end if;
  select * into v_c from commandes where code_suivi = p_code;
  if not found then raise exception 'COMMANDE_INTROUVABLE'; end if;

  return jsonb_build_object(
    'numero', v_c.numero, 'statut', v_c.statut, 'created_at', v_c.created_at,
    'ile', v_c.ile, 'adresse_livraison', v_c.adresse_livraison,
    'prenom', split_part(coalesce(v_c.nom_client, ''), ' ', 1),
    'telephone_masque', left(v_c.telephone_invite, 4) || ' •••• ' || right(v_c.telephone_invite, 2),
    'montant_total', v_c.montant_total, 'montant_livraison', v_c.montant_livraison,
    'peut_annuler', v_c.statut = 'recue',
    'lignes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
        'quantite', ci.quantite, 'prix_unitaire', ci.prix_unitaire, 'etat', ci.etat
      ) order by p.nom), '[]'::jsonb)
      from commande_items ci left join produits p on p.id = ci.produit_id
      where ci.commande_id = v_c.id
    ),
    -- Uniquement la date de passage à chaque étape (pas les notes internes)
    'etapes', (
      select coalesce(jsonb_object_agg(statut, premiere), '{}'::jsonb)
      from (select statut, min(created_at) as premiere from suivi_statuts
            where commande_id = v_c.id group by statut) s
    )
  );
end;
$$;

create or replace function public.annuler_commande_par_code(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare v_c commandes%rowtype;
begin
  select * into v_c from commandes where code_suivi = p_code for update;
  if not found or p_code is null then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_c.statut <> 'recue' then raise exception 'ANNULATION_IMPOSSIBLE'; end if;

  perform set_config('app.guichet', 'oui', true);
  update commandes set motif_annulation = 'Annulée par le client' where id = v_c.id;
  perform public._changer_statut(v_c.id, 'annulee', 'Annulée par le client');
end;
$$;


-- ─────────── 5. MES COMMANDES (client connecté) ───────────
-- Inclut aussi les commandes passées SANS compte avec le même téléphone
-- (le client qui crée un compte après coup retrouve son historique).
create or replace function public.mes_commandes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_tel text;
begin
  if auth.uid() is null then raise exception 'ACCES_REFUSE'; end if;
  select telephone into v_tel from users where id = auth.uid();

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'numero', c.numero, 'statut', c.statut, 'created_at', c.created_at,
      'montant_total', c.montant_total, 'code_suivi', c.code_suivi,
      'nb_articles', (select coalesce(sum(quantite), 0) from commande_items where commande_id = c.id and etat <> 'retiree'),
      'apercu', (
        select coalesce(jsonb_agg(jsonb_build_object('nom', p.nom, 'categorie', p.categorie, 'images', p.images)), '[]'::jsonb)
        from (select produit_id from commande_items where commande_id = c.id and etat <> 'retiree' limit 3) ci
        join produits p on p.id = ci.produit_id
      )
    ) order by c.created_at desc)
    from commandes c
    where c.user_id = auth.uid()
       or (c.user_id is null and v_tel is not null and c.telephone_invite = v_tel)
  ), '[]'::jsonb);
end;
$$;


-- ─────────── 6. FRAIS DE LIVRAISON PAR ÎLE (affichés avant de commander) ───────────
create or replace function public.frais_livraison_iles()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(ile, prix), '{}'::jsonb)
  from (select ile, min(prix) as prix from frais_livraison group by ile) f;
$$;


-- ─────────── 7. VUES ADMIN / COMORES : on ajoute les coordonnées de commande ───────────
-- Le téléphone et le nom saisis à la commande passent AVANT ceux du compte :
-- c'est le contact pour CETTE livraison (ex : commande pour un proche).
create or replace function public.commandes_admin()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'numero', c.numero, 'statut', c.statut, 'created_at', c.created_at,
      'confirmee_le', c.confirmee_le, 'ile', c.ile, 'adresse_livraison', c.adresse_livraison,
      'mode_paiement', c.mode_paiement, 'montant_total', c.montant_total,
      'montant_livraison', c.montant_livraison,
      'montant_encaisse', c.montant_encaisse, 'encaisse_le', c.encaisse_le,
      'motif_annulation', c.motif_annulation, 'code_suivi', c.code_suivi,
      'client', jsonb_build_object(
        'nom', coalesce(c.nom_client, trim(concat(u.prenom, ' ', u.nom))),
        'telephone', coalesce(c.telephone_invite, u.telephone),
        'email', c.email_client,
        'compte', u.username
      ),
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', ci.id, 'produit_id', ci.produit_id, 'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
          'taille', v.taille, 'couleur', v.couleur,
          'quantite', ci.quantite, 'prix_unitaire', ci.prix_unitaire,
          'etat', ci.etat, 'note_etat', ci.note_etat,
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

create or replace function public.commandes_comores()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'numero', c.numero, 'statut', c.statut, 'ile', c.ile,
      'adresse_livraison', c.adresse_livraison, 'montant_total', c.montant_total,
      'montant_encaisse', c.montant_encaisse, 'encaisse_le', c.encaisse_le,
      'code_suivi', c.code_suivi,
      'client', jsonb_build_object(
        'nom', coalesce(c.nom_client, trim(concat(u.prenom, ' ', u.nom))),
        'telephone', coalesce(c.telephone_invite, u.telephone)
      ),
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


-- ─────────── 8. QUI PEUT APPELER QUOI ───────────
-- Ces 4 guichets sont ouverts aux visiteurs NON connectés (commande sans compte)
revoke execute on function public.passer_commande(jsonb, jsonb) from public;
revoke execute on function public.suivre_commande(text) from public;
revoke execute on function public.annuler_commande_par_code(text) from public;
revoke execute on function public.frais_livraison_iles() from public;
grant execute on function public.passer_commande(jsonb, jsonb) to anon, authenticated;
grant execute on function public.suivre_commande(text) to anon, authenticated;
grant execute on function public.annuler_commande_par_code(text) to anon, authenticated;
grant execute on function public.frais_livraison_iles() to anon, authenticated;

-- Réservés aux connectés
revoke execute on function public.mes_commandes() from public, anon;
grant execute on function public.mes_commandes() to authenticated;
revoke execute on function public.commandes_admin() from public, anon;
grant execute on function public.commandes_admin() to authenticated;
revoke execute on function public.commandes_comores() from public, anon;
grant execute on function public.commandes_comores() to authenticated;
