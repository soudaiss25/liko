-- Appliquée en base par Claude le 20/12/2026
-- ══════════════════════════════════════════════════════════════════
--  19 — CONFIGURATIONS AVEC PRIX (façon Back Market), PRIX BARRÉ, DEVISES (KMF, €, $)
--  Une variante peut maintenant décrire une configuration complète : stockage (128 Go…), réseau
--  (avec carte SIM / Wi-Fi uniquement), état (Neuf, Reconditionné, Occasion), en plus de la taille et
--  de la couleur, et avoir SON PROPRE PRIX (colonne prix, qui existait déjà sans être utilisée).
--  Prix de la variante vide = prix du produit. Le prix par lot ne s'applique pas aux variantes à prix propre.
--  La commande enregistre le prix de la configuration choisie (et l'avance / le paiement complet suivent).
-- ══════════════════════════════════════════════════════════════════
alter table public.variantes add column if not exists stockage text;
alter table public.variantes add column if not exists reseau text;
alter table public.variantes add column if not exists etat_produit text;

alter table public.variantes drop constraint if exists variantes_taille_ou_couleur;
alter table public.variantes drop constraint if exists variantes_au_moins_une_option;
alter table public.variantes add constraint variantes_au_moins_une_option check (
  nullif(trim(coalesce(taille, '')), '') is not null or nullif(trim(coalesce(couleur, '')), '') is not null
  or nullif(trim(coalesce(stockage, '')), '') is not null or nullif(trim(coalesce(reseau, '')), '') is not null
  or nullif(trim(coalesce(etat_produit, '')), '') is not null);
alter table public.variantes drop constraint if exists variantes_prix_positif;
alter table public.variantes add constraint variantes_prix_positif check (prix is null or prix > 0);
alter table public.variantes drop constraint if exists variantes_options_longueur;
alter table public.variantes add constraint variantes_options_longueur check (
  coalesce(char_length(stockage), 0) <= 30 and coalesce(char_length(reseau), 0) <= 40
  and coalesce(char_length(etat_produit), 0) <= 30);

-- ─── Prix barré (promotion) ──────────────────────────────────────
-- Prix « avant réduction », affiché barré à côté du vrai prix. Facultatif (null = pas de promotion).
-- Le prix payé reste toujours prix_detail (ou le prix de la configuration) : le prix barré n'est qu'un affichage.
alter table public.produits add column if not exists prix_barre numeric;
alter table public.produits drop constraint if exists produits_prix_barre_positif;
alter table public.produits add constraint produits_prix_barre_positif check (prix_barre is null or prix_barre > 0);
grant select (prix_barre) on public.produits to anon, authenticated;
alter table public.variantes add column if not exists prix_barre numeric;
alter table public.variantes drop constraint if exists variantes_prix_barre_positif;
alter table public.variantes add constraint variantes_prix_barre_positif check (prix_barre is null or prix_barre > 0);

-- ─── Devises affichées (KMF, euro, dollar) ───────────────────────
-- Les prix restent en KMF ; l'euro et le dollar ne sont qu'un affichage indicatif (« ≈ 610 € · ≈ 690 $ »).
-- L'euro a une parité FIXE avec le franc comorien (1 € = 491,96775 KMF) : non modifiable.
-- Le dollar varie : l'admin met le taux à jour depuis l'admin (fonction maj_taux_devise).
create table if not exists public.devises (
  code text primary key check (code in ('EUR', 'USD')),
  kmf_par_unite numeric not null check (kmf_par_unite > 0),
  fixe boolean not null default false,
  maj_le timestamptz not null default now(),
  maj_par uuid references public.users(id)
);
insert into public.devises (code, kmf_par_unite, fixe) values ('EUR', 491.96775, true), ('USD', 440, false)
on conflict (code) do nothing;
alter table public.devises enable row level security;
drop policy if exists "Devises visibles par tous" on public.devises;
create policy "Devises visibles par tous" on public.devises for select using (true);
revoke all on public.devises from anon, authenticated;
grant select on public.devises to anon, authenticated;

create or replace function public.maj_taux_devise(p_code text, p_kmf_par_unite numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  if p_kmf_par_unite is null or p_kmf_par_unite <= 0 or p_kmf_par_unite > 100000 then raise exception 'TAUX_INVALIDE'; end if;
  update devises set kmf_par_unite = p_kmf_par_unite, maj_le = now(), maj_par = auth.uid()
  where code = p_code and not fixe;
  if not found then raise exception 'DEVISE_NON_MODIFIABLE'; end if;
end; $$;
revoke all on function public.maj_taux_devise(text, numeric) from public, anon;
grant execute on function public.maj_taux_devise(text, numeric) to authenticated;

-- Une même configuration ne peut exister qu'une fois par produit
drop index if exists public.variantes_unique;
create unique index variantes_unique on public.variantes (produit_id,
  lower(trim(coalesce(taille, ''))), lower(trim(coalesce(couleur, ''))), lower(trim(coalesce(stockage, ''))),
  lower(trim(coalesce(reseau, ''))), lower(trim(coalesce(etat_produit, ''))));

-- Commande : prix de la configuration choisie
CREATE OR REPLACE FUNCTION public.passer_commande(p_lignes jsonb, p_infos jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_prenom text := trim(coalesce(p_infos->>'prenom', ''));
  v_nom text := nullif(trim(coalesce(p_infos->>'nom', '')), '');
  v_tel text := regexp_replace(coalesce(p_infos->>'telephone', ''), '[\s.()-]', '', 'g');
  v_email text := nullif(lower(trim(coalesce(p_infos->>'email', ''))), '');
  v_ile text := p_infos->>'ile';
  v_adresse text := trim(coalesce(p_infos->>'adresse', ''));
  v_ligne jsonb; v_p produits%rowtype; v_mode text; v_q integer; v_pieces integer;
  v_prix_piece numeric; v_prix_var numeric; v_avance_piece numeric; v_items jsonb := '[]'::jsonb;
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
        raise exception 'VARIANTE_INDISPONIBLE:%', v_p.nom || ' (' || concat_ws(' · ', v_var.stockage, v_var.reseau, v_var.etat_produit, v_var.taille, v_var.couleur) || ')';
      end if;
    end if;

    -- Prix propre à la configuration choisie (ex. 256 Go plus cher que 128 Go) ; sinon le prix du produit
    v_prix_var := case when v_var_id is not null then v_var.prix end;

    v_mode := coalesce(v_ligne->>'mode', 'unite');
    v_q := (v_ligne->>'quantite')::int;
    if v_q is null or v_q < 1 or v_q > 999 then raise exception 'QUANTITE_INVALIDE'; end if;
    if v_mode = 'unite' then
      v_pieces := v_q; v_prix_piece := coalesce(v_prix_var, v_p.prix_detail); v_sous_total := v_sous_total + v_q * v_prix_piece;
    elsif v_mode = 'lot' then
      if v_p.prix_gros is null or coalesce(v_p.qte_min_gros, 0) < 2 or v_prix_var is not null then raise exception 'LOT_INDISPONIBLE:%', v_p.nom; end if;
      v_pieces := v_q * v_p.qte_min_gros; v_prix_piece := v_p.prix_gros / v_p.qte_min_gros;
      v_sous_total := v_sous_total + v_q * v_p.prix_gros;
    else raise exception 'PANIER_INVALIDE'; end if;
    v_avance_piece := case when v_p.mode_paiement = 'avance' then least(v_p.avance_unitaire, v_prix_piece)
                           when v_p.mode_paiement = 'integral' then v_prix_piece   -- paiement complet : avance = prix de la pièce
                           else 0 end;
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
end; $function$;

-- Lectures : la configuration choisie est renvoyée avec la taille et la couleur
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
        'nom', p.nom, 'categorie', p.categorie, 'images', p.images, 'stockage', v.stockage, 'reseau', v.reseau, 'etat_produit', v.etat_produit, 'prix_variante', v.prix,
          'taille', v.taille, 'couleur', v.couleur,
        'quantite', ci.quantite, 'prix_unitaire', ci.prix_unitaire, 'avance_unitaire', ci.avance_unitaire, 'etat', ci.etat
      ) order by p.nom), '[]'::jsonb)
      from commande_items ci left join produits p on p.id = ci.produit_id
      left join variantes v on v.id = ci.variante_id
      where ci.commande_id = v_c.id),
    'etapes', (
      select coalesce(jsonb_object_agg(statut, premiere), '{}'::jsonb)
      from (select statut, min(created_at) as premiere from suivi_statuts where commande_id = v_c.id group by statut) s));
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
          'stockage', v.stockage, 'reseau', v.reseau, 'etat_produit', v.etat_produit, 'prix_variante', v.prix,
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
          'stockage', v.stockage, 'reseau', v.reseau, 'etat_produit', v.etat_produit, 'prix_variante', v.prix,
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

CREATE OR REPLACE FUNCTION public.envois_comores()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
          'commande_numero', c.numero, 'stockage', v.stockage, 'reseau', v.reseau, 'etat_produit', v.etat_produit, 'prix_variante', v.prix,
          'taille', v.taille, 'couleur', v.couleur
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
end; $function$;

