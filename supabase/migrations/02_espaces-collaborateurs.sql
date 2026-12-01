-- ══════════════════════════════════════════════════════════════════
--  ESPACES COLLABORATEURS — envois (étranger → Comores) et stock local
--  À lancer UNE fois dans Supabase → SQL Editor (projet salut-marketplace)
--
--  Principe : les collaborateurs LISENT les tables, mais n'y ÉCRIVENT
--  jamais directement. Toute écriture passe par une fonction ("guichet")
--  qui vérifie les règles métier. Comme ça, même un bug dans le site
--  ne peut pas casser les règles.
-- ══════════════════════════════════════════════════════════════════


-- ─────────── 1. RÔLES ───────────
-- On remplace collab_chine par collab_etranger (un seul rôle, le pays
-- est choisi à chaque envoi).
alter table users drop constraint if exists users_role_check;
update users set role = 'collab_etranger' where role = 'collab_chine';
alter table users add constraint users_role_check
  check (role in ('client', 'admin', 'collab_etranger', 'collab_comores'));

-- Petite fonction : "quel est le rôle de la personne connectée ?"
create or replace function public.mon_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;


-- ─────────── 2. STOCK AUX COMORES ───────────
-- Règle : ce chiffre ne bouge QUE lors d'une réception confirmée.
alter table produits add column if not exists stock_comores integer not null default 0;
alter table produits drop constraint if exists produits_stock_comores_positif;
alter table produits add constraint produits_stock_comores_positif check (stock_comores >= 0);


-- ─────────── 3. TABLES ───────────
create table if not exists envois (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity,          -- affiché "ENV-0001"
  pays_origine text not null,
  fournisseur text,
  transporteur text,
  numero_suivi text,
  date_depart date,
  date_arrivee_estimee date,
  note text,
  statut text not null default 'brouillon'
    check (statut in ('brouillon', 'en_route', 'recu', 'recu_avec_ecarts')),
  cree_par uuid not null references users(id),
  envoye_le timestamptz,
  recu_par uuid references users(id),
  recu_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists envoi_items (
  id uuid primary key default gen_random_uuid(),
  envoi_id uuid not null references envois(id) on delete cascade,
  produit_id uuid not null references produits(id),
  quantite_envoyee integer not null check (quantite_envoyee > 0),
  prix_achat_unitaire numeric check (prix_achat_unitaire >= 0),   -- en KMF
  quantite_recue integer check (quantite_recue >= 0),
  motif_ecart text check (motif_ecart in ('manquant', 'abime', 'erreur_fournisseur', 'surplus', 'autre')),
  note_ecart text,
  commande_id uuid references commandes(id),   -- rempli plus tard : achat fait pour une commande client
  unique (envoi_id, produit_id)                -- un produit = une seule ligne par envoi
);


-- ─────────── 4. SÉCURITÉ (RLS) : LECTURE SEULEMENT ───────────
alter table envois enable row level security;
alter table envoi_items enable row level security;

drop policy if exists "Lecture envois" on envois;
create policy "Lecture envois" on envois for select to authenticated
  using (public.est_admin() or cree_par = auth.uid());

drop policy if exists "Lecture lignes envois" on envoi_items;
create policy "Lecture lignes envois" on envoi_items for select to authenticated
  using (
    public.est_admin()
    or exists (select 1 from envois e where e.id = envoi_id and e.cree_par = auth.uid())
  );

-- Le collaborateur étranger doit voir TOUS les produits (même masqués)
-- pour pouvoir les mettre dans un envoi avant leur mise en ligne.
drop policy if exists "Collaborateurs étrangers lisent les produits" on produits;
create policy "Collaborateurs étrangers lisent les produits" on produits for select to authenticated
  using (public.mon_role() = 'collab_etranger');

-- Le collaborateur Comores n'a AUCUN accès direct aux tables :
-- il passe uniquement par les fonctions envois_comores / stock_comores_liste /
-- receptionner_envoi, qui ne lui montrent jamais les prix d'achat.


-- ─────────── 5. GUICHET ÉTRANGER : enregistrer un brouillon ───────────
create or replace function public.sauver_brouillon_envoi(p_envoi_id uuid, p_infos jsonb, p_lignes jsonb)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := coalesce(public.mon_role(), '');
  v_envoi envois%rowtype;
  v_id uuid;
  v_ligne jsonb;
  v_depart date;
  v_arrivee date;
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
    -- "for update" = on verrouille la ligne le temps de l'opération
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
    delete from envoi_items where envoi_id = v_id;   -- on remplace toutes les lignes
  end if;

  for v_ligne in select value from jsonb_array_elements(coalesce(p_lignes, '[]'::jsonb)) loop
    if coalesce((v_ligne->>'quantite_envoyee')::int, 0) <= 0 then raise exception 'QUANTITE_INVALIDE'; end if;
    if nullif(v_ligne->>'prix_achat_unitaire', '')::numeric < 0 then raise exception 'PRIX_INVALIDE'; end if;

    insert into envoi_items (envoi_id, produit_id, quantite_envoyee, prix_achat_unitaire)
    values (v_id,
            (v_ligne->>'produit_id')::uuid,
            (v_ligne->>'quantite_envoyee')::int,
            nullif(v_ligne->>'prix_achat_unitaire', '')::numeric);
  end loop;

  return v_id;

exception
  -- On traduit les erreurs techniques de Postgres en codes lisibles
  when unique_violation then raise exception 'PRODUIT_EN_DOUBLE';
  when foreign_key_violation then raise exception 'PRODUIT_INTROUVABLE';
  when invalid_text_representation then raise exception 'QUANTITE_INVALIDE';
end;
$$;


-- ─────────── 6. GUICHET ÉTRANGER : marquer l'envoi comme parti ───────────
create or replace function public.envoyer_envoi(p_envoi_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := coalesce(public.mon_role(), '');
  v_envoi envois%rowtype;
  v_nb integer;
begin
  if v_role not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  select * into v_envoi from envois where id = p_envoi_id for update;
  if not found then raise exception 'ENVOI_INTROUVABLE'; end if;
  if v_envoi.cree_par <> auth.uid() and v_role <> 'admin' then raise exception 'ACCES_REFUSE'; end if;
  if v_envoi.statut <> 'brouillon' then raise exception 'ENVOI_VERROUILLE'; end if;

  select count(*) into v_nb from envoi_items where envoi_id = p_envoi_id;
  if v_nb = 0 then raise exception 'ENVOI_VIDE'; end if;
  if coalesce(trim(v_envoi.transporteur), '') = '' then raise exception 'TRANSPORTEUR_MANQUANT'; end if;

  update envois set
    statut = 'en_route',
    envoye_le = now(),
    date_depart = coalesce(date_depart, current_date),
    updated_at = now()
  where id = p_envoi_id;
end;
$$;


-- ─────────── 7. GUICHET ÉTRANGER : supprimer un brouillon ───────────
create or replace function public.supprimer_brouillon_envoi(p_envoi_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := coalesce(public.mon_role(), '');
  v_envoi envois%rowtype;
begin
  if v_role not in ('collab_etranger', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  select * into v_envoi from envois where id = p_envoi_id for update;
  if not found then raise exception 'ENVOI_INTROUVABLE'; end if;
  if v_envoi.cree_par <> auth.uid() and v_role <> 'admin' then raise exception 'ACCES_REFUSE'; end if;
  if v_envoi.statut <> 'brouillon' then raise exception 'ENVOI_VERROUILLE'; end if;

  delete from envois where id = p_envoi_id;   -- les lignes partent avec (on delete cascade)
end;
$$;


-- ─────────── 8. GUICHET COMORES : liste des envois (SANS les prix) ───────────
create or replace function public.envois_comores()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', e.id,
      'numero', e.numero,
      'pays_origine', e.pays_origine,
      'transporteur', e.transporteur,
      'numero_suivi', e.numero_suivi,
      'date_depart', e.date_depart,
      'date_arrivee_estimee', e.date_arrivee_estimee,
      'note', e.note,
      'statut', e.statut,
      'envoye_le', e.envoye_le,
      'recu_le', e.recu_le,
      'lignes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', i.id,
          'produit_id', i.produit_id,
          'nom', p.nom,
          'categorie', p.categorie,
          'images', p.images,
          'quantite_envoyee', i.quantite_envoyee,
          'quantite_recue', i.quantite_recue,
          'motif_ecart', i.motif_ecart,
          'note_ecart', i.note_ecart
        ) order by p.nom), '[]'::jsonb)
        from envoi_items i
        join produits p on p.id = i.produit_id
        where i.envoi_id = e.id
      )
    ) order by e.envoye_le desc)
    from envois e
    where e.statut <> 'brouillon'
  ), '[]'::jsonb);
end;
$$;


-- ─────────── 9. GUICHET COMORES : réceptionner un envoi ───────────
-- Tout se passe dans UNE transaction : si une seule ligne est invalide,
-- RIEN n'est enregistré (pas de stock à moitié mis à jour).
create or replace function public.receptionner_envoi(p_envoi_id uuid, p_lignes jsonb)
returns text
language plpgsql security definer
set search_path = public
as $$
declare
  v_envoi envois%rowtype;
  v_item envoi_items%rowtype;
  v_ligne jsonb;
  v_recue integer;
  v_motif text;
  v_ecarts integer := 0;
  v_statut text;
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  -- Verrou : si deux personnes cliquent en même temps, la 2e attend,
  -- puis tombe sur DEJA_RECU → pas de stock compté deux fois.
  select * into v_envoi from envois where id = p_envoi_id for update;
  if not found then raise exception 'ENVOI_INTROUVABLE'; end if;
  if v_envoi.statut in ('recu', 'recu_avec_ecarts') then raise exception 'DEJA_RECU'; end if;
  if v_envoi.statut <> 'en_route' then raise exception 'PAS_EN_ROUTE'; end if;

  for v_item in select * from envoi_items where envoi_id = p_envoi_id loop
    -- On cherche la ligne envoyée par l'écran pour ce produit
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

    -- Règle : tout écart doit être justifié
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

    -- Règle : le stock n'augmente qu'ici, avec ce qui est VRAIMENT arrivé
    update produits set stock_comores = stock_comores + v_recue where id = v_item.produit_id;
  end loop;

  v_statut := case when v_ecarts > 0 then 'recu_avec_ecarts' else 'recu' end;

  update envois set
    statut = v_statut,
    recu_par = auth.uid(),
    recu_le = now(),
    updated_at = now()
  where id = p_envoi_id;

  return v_statut;
end;
$$;


-- ─────────── 10. GUICHET COMORES : stock local ───────────
create or replace function public.stock_comores_liste()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if coalesce(public.mon_role(), '') not in ('collab_comores', 'admin') then raise exception 'ACCES_REFUSE'; end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id,
      'nom', p.nom,
      'categorie', p.categorie,
      'images', p.images,
      'actif', p.actif,
      'stock_comores', p.stock_comores
    ) order by p.nom)
    from produits p
    where p.stock_comores > 0
  ), '[]'::jsonb);
end;
$$;


-- ─────────── 11. QUI PEUT APPELER LES GUICHETS ───────────
-- Seulement les personnes connectées (jamais les visiteurs anonymes).
revoke execute on function public.sauver_brouillon_envoi(uuid, jsonb, jsonb) from public, anon;
revoke execute on function public.envoyer_envoi(uuid) from public, anon;
revoke execute on function public.supprimer_brouillon_envoi(uuid) from public, anon;
revoke execute on function public.envois_comores() from public, anon;
revoke execute on function public.receptionner_envoi(uuid, jsonb) from public, anon;
revoke execute on function public.stock_comores_liste() from public, anon;

grant execute on function public.sauver_brouillon_envoi(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.envoyer_envoi(uuid) to authenticated;
grant execute on function public.supprimer_brouillon_envoi(uuid) to authenticated;
grant execute on function public.envois_comores() to authenticated;
grant execute on function public.receptionner_envoi(uuid, jsonb) to authenticated;
grant execute on function public.stock_comores_liste() to authenticated;
