-- ══════════════════════════════════════════════════════════════════
--  RATTACHER UNE COMMANDE PASSÉE SANS COMPTE À UN COMPTE
--  À lancer APRÈS commandes-clients.sql
--
--  Avant : "Mes commandes" affichait aussi les commandes du même téléphone.
--  Problème : le téléphone n'est pas vérifié à l'inscription → quelqu'un
--  pouvait s'inscrire avec le numéro d'un autre et voir ses commandes.
--
--  Maintenant : on rattache une commande seulement avec une PREUVE,
--  c'est-à-dire son lien de suivi secret (que seul le client possède).
-- ══════════════════════════════════════════════════════════════════


-- ─────────── 1. MES COMMANDES : uniquement celles rattachées au compte ───────────
create or replace function public.mes_commandes()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'ACCES_REFUSE'; end if;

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
  ), '[]'::jsonb);
end;
$$;


-- ─────────── 2. SUIVI : indique si la commande est déjà rattachée (et à qui) ───────────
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
    'rattachee', v_c.user_id is not null,                              -- liée à un compte ?
    'a_moi', coalesce(v_c.user_id = auth.uid(), false),                -- liée à MON compte ?
    'lignes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'nom', p.nom, 'categorie', p.categorie, 'images', p.images,
        'quantite', ci.quantite, 'prix_unitaire', ci.prix_unitaire, 'etat', ci.etat
      ) order by p.nom), '[]'::jsonb)
      from commande_items ci left join produits p on p.id = ci.produit_id
      where ci.commande_id = v_c.id
    ),
    'etapes', (
      select coalesce(jsonb_object_agg(statut, premiere), '{}'::jsonb)
      from (select statut, min(created_at) as premiere from suivi_statuts
            where commande_id = v_c.id group by statut) s
    )
  );
end;
$$;


-- ─────────── 3. GUICHET : RATTACHER DES COMMANDES À MON COMPTE ───────────
-- On reçoit des LIENS DE SUIVI (la preuve), jamais des numéros de commande.
-- Règles :
--   - il faut être connecté
--   - une commande déjà liée à un compte n'est jamais "volée" : elle est ignorée
--   - maximum 50 liens à la fois (anti-abus)
-- Renvoie le nombre de commandes effectivement ajoutées au compte.
create or replace function public.rattacher_commandes(p_codes text[])
returns integer language plpgsql security definer set search_path = public as $$
declare v_nb integer;
begin
  if auth.uid() is null then raise exception 'ACCES_REFUSE'; end if;
  if p_codes is null or cardinality(p_codes) = 0 then return 0; end if;
  if cardinality(p_codes) > 50 then raise exception 'TROP_DE_COMMANDES'; end if;

  perform set_config('app.guichet', 'oui', true);
  update commandes
     set user_id = auth.uid()
   where code_suivi = any(p_codes)
     and user_id is null;
  get diagnostics v_nb = row_count;

  return v_nb;
end;
$$;

revoke execute on function public.rattacher_commandes(text[]) from public, anon;
grant execute on function public.rattacher_commandes(text[]) to authenticated;
