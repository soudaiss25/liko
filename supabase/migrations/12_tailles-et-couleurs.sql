-- Appliquée en base le 30/11/2026 (déjà en place, ne pas relancer)
-- ══════════════════════════════════════════════════════════════════
--  12 — TAILLES ET COULEURS (variantes)
--  - L'admin définit les variantes d'un produit (taille et/ou couleur).
--  - Le prix est celui du produit (pas de prix par variante).
--  - Une variante peut être marquée indisponible (pas de stock : achat après commande).
--  - Un produit qui a des variantes ne peut être commandé qu'avec une variante disponible.
-- ══════════════════════════════════════════════════════════════════

alter table variantes add column if not exists disponible boolean not null default true;
alter table variantes drop constraint if exists variantes_taille_ou_couleur;
alter table variantes add constraint variantes_taille_ou_couleur
  check (nullif(trim(coalesce(taille, '')), '') is not null or nullif(trim(coalesce(couleur, '')), '') is not null);
create unique index if not exists variantes_unique
  on variantes (produit_id, lower(trim(coalesce(taille, ''))), lower(trim(coalesce(couleur, ''))));

-- Seul l'admin crée, modifie ou supprime des variantes (la lecture reste ouverte)
drop policy if exists "Admins ajoutent des variantes" on variantes;
create policy "Admins ajoutent des variantes" on variantes for insert to authenticated with check (public.est_admin());
drop policy if exists "Admins modifient des variantes" on variantes;
create policy "Admins modifient des variantes" on variantes for update to authenticated using (public.est_admin()) with check (public.est_admin());
drop policy if exists "Admins suppriment des variantes" on variantes;
create policy "Admins suppriment des variantes" on variantes for delete to authenticated using (public.est_admin());

-- Commande : la variante est vérifiée par la base
create or replace function public.passer_commande(p_lignes jsonb, p_infos jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_prenom text := trim(coalesce(p_infos->>'prenom', ''));
  v_nom text := nullif(trim(coalesce(p_infos->>'nom', '')), '');
  v_tel text := regexp_replace(coalesce(p_infos->>'telephone', ''), '[\s.()-]', '', 'g');
  v_email text := nullif(lower(trim(coalesce(p_infos->>'email', ''))), '');
  v_ile text := p_infos->>'ile';
  v_adresse text := trim(coalesce(p_infos->>'adresse', ''));
  v_ligne jsonb; v_p produits%rowtype; v_mode text; v_q integer; v_pieces integer;
  v_prix_piece numeric; v_avance_piece numeric; v_items jsonb := '[]'::jsonb;
  v_sous_total numeric := 0; v_avance numeric := 0; v_frais numeric; v_total numeric;
  v_en_attente integer; v_id uuid; v_numero bigint; v_code text;
  v_var_id uuid; v_var variantes%rowtype; v_a_variantes boolean;
begin
  if jsonb_typeof(p_lignes) is distinct from 'array' or jsonb_array_length(p_lignes) = 0 then raise exception 'PANIER_VIDE'; end if;
  if jsonb_array_length(p_lignes) > 50 then raise exception 'PANIER_TROP_GRAND'; end if;
  if length(v_prenom) < 2 then raise exception 'PRENOM_MANQUANT'; end if;
  if v_tel !~ '^\+[0-9]{8,15}$' then raise exception 'TELEPHONE_INVALIDE'; end if;
  if v_email is not null and v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'EMAIL_INVALIDE'; end if;
  if v_ile is null or v_ile not in ('Grande Comore', 'Anjouan', 'Moheli') then raise exception 'ILE_INVALIDE'; end if;
  if length(v_adresse) < 5 then raise exception 'ADRESSE_MANQUANTE'; end if;

  select count(*) into v_en_attente from commandes where telephone_invite = v_tel and statut = 'recue';
  if v_en_attente >= 3 then raise exception 'TROP_DE_COMMANDES_EN_ATTENTE'; end if;

  for v_ligne in select value from jsonb_array_elements(p_lignes) loop
    select * into v_p from produits where id = (v_ligne->>'produit_id')::uuid;
    if not found or not coalesce(v_p.actif, false) then raise exception 'PRODUIT_INDISPONIBLE:%', coalesce(v_p.nom, 'un produit'); end if;

    -- Variante : obligatoire si le produit en a, et doit lui appartenir et être disponible
    v_var_id := nullif(v_ligne->>'variante_id', '')::uuid;
    select exists (select 1 from variantes where produit_id = v_p.id) into v_a_variantes;
    if v_a_variantes and v_var_id is null then raise exception 'VARIANTE_OBLIGATOIRE:%', v_p.nom; end if;
    if v_var_id is not null then
      select * into v_var from variantes where id = v_var_id and produit_id = v_p.id;
      if not found then raise exception 'VARIANTE_INVALIDE:%', v_p.nom; end if;
      if not v_var.disponible then
        raise exception 'VARIANTE_INDISPONIBLE:%', v_p.nom || ' (' || concat_ws(' · ', v_var.taille, v_var.couleur) || ')';
      end if;
    end if;

    v_mode := coalesce(v_ligne->>'mode', 'unite');
    v_q := (v_ligne->>'quantite')::int;
    if v_q is null or v_q < 1 or v_q > 999 then raise exception 'QUANTITE_INVALIDE'; end if;
    if v_mode = 'unite' then
      v_pieces := v_q; v_prix_piece := v_p.prix_detail; v_sous_total := v_sous_total + v_q * v_p.prix_detail;
    elsif v_mode = 'lot' then
      if v_p.prix_gros is null or coalesce(v_p.qte_min_gros, 0) < 2 then raise exception 'LOT_INDISPONIBLE:%', v_p.nom; end if;
      v_pieces := v_q * v_p.qte_min_gros; v_prix_piece := v_p.prix_gros / v_p.qte_min_gros;
      v_sous_total := v_sous_total + v_q * v_p.prix_gros;
    else raise exception 'PANIER_INVALIDE'; end if;
    v_avance_piece := case when v_p.mode_paiement = 'avance' then least(v_p.avance_unitaire, v_prix_piece) else 0 end;
    v_avance := v_avance + v_pieces * v_avance_piece;
    v_items := v_items || jsonb_build_object('produit_id', v_p.id, 'variante_id', v_var_id, 'quantite', v_pieces,
                                             'prix_unitaire', v_prix_piece, 'avance_unitaire', v_avance_piece);
  end loop;

  select prix into v_frais from frais_livraison where ile = v_ile order by prix limit 1;
  v_frais := coalesce(v_frais, 0); v_total := round(v_sous_total + v_frais); v_avance := round(v_avance);
  v_code := replace(gen_random_uuid()::text, '-', '');

  perform set_config('app.guichet', 'oui', true);
  insert into commandes (user_id, telephone_invite, nom_client, email_client, ile, adresse_livraison,
                         mode_paiement, montant_livraison, montant_total, montant_avance_requis, code_suivi)
  values (auth.uid(), v_tel, v_prenom || coalesce(' ' || v_nom, ''), v_email, v_ile, v_adresse,
          case when v_avance > 0 then 'avance' else 'livraison' end, v_frais, v_total, v_avance, v_code)
  returning id, numero into v_id, v_numero;

  insert into commande_items (commande_id, produit_id, variante_id, quantite, prix_unitaire, avance_unitaire)
  select v_id, (x->>'produit_id')::uuid, nullif(x->>'variante_id', '')::uuid, (x->>'quantite')::int,
         (x->>'prix_unitaire')::numeric, (x->>'avance_unitaire')::numeric
  from jsonb_array_elements(v_items) as x;

  perform public._suivi(v_id, 'recue', case when v_avance > 0
    then 'Commande passée sur le site — avance à payer : ' || v_avance || ' KMF' else 'Commande passée sur le site' end);

  return jsonb_build_object('numero', v_numero, 'code_suivi', v_code, 'montant_total', v_total,
                            'montant_avance_requis', v_avance, 'montant_a_la_livraison', v_total - v_avance);
exception when invalid_text_representation then raise exception 'PANIER_INVALIDE';
end; $$;

-- Suivi client : la taille et la couleur de chaque ligne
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
end; $$;
