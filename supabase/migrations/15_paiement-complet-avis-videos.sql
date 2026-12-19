-- À appliquer par Claude après accord de Soudaiss
-- ══════════════════════════════════════════════════════════════════
--  15 — PAIEMENT COMPLET À LA COMMANDE, AVIS CLIENTS, VIDÉOS PRODUITS
-- ══════════════════════════════════════════════════════════════════

-- ─── A. Paiement complet à la commande ───────────────────────────
-- Troisième mode de paiement d'un produit : 'integral'. Le client paie toute la pièce avant l'achat
-- (mêmes moyens et mêmes règles que l'avance : enregistrée par l'admin ou le Comores, non remboursable
-- une fois le produit acheté). Les frais de livraison restent payés à la réception.
-- Techniquement, c'est une avance égale au prix de la pièce (prix de gros compris) : tout le circuit
-- existant (enregistrer_avance, confirmer_commande, remboursements, marquer_livree) s'applique tel quel.
alter table public.produits drop constraint if exists produits_mode_paiement_check;
alter table public.produits add constraint produits_mode_paiement_check check (
  (mode_paiement = 'livraison' and avance_unitaire is null)
  or (mode_paiement = 'avance' and avance_unitaire > 0 and avance_unitaire <= prix_detail)
  or (mode_paiement = 'integral' and avance_unitaire is null));

-- passer_commande : la seule ligne qui change est le calcul de v_avance_piece ('integral')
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

-- ─── B. Avis clients avec photos ─────────────────────────────────
-- Un avis = une commande LIVRÉE + un produit de cette commande. Un seul avis par produit et par commande.
-- Le client prouve qu'il a commandé avec son code de suivi (comme pour la page de suivi).
-- Chaque avis attend la validation de l'admin avant d'être affiché.
-- Les photos sont envoyées par une route serveur (/api/avis/photo, clé service) dans le dossier
-- avis/<id de la commande>/ ; la base vérifie que chaque photo vient bien de ce dossier.
create table if not exists public.avis (
  id uuid primary key default gen_random_uuid(),
  produit_id uuid not null references public.produits(id) on delete cascade,
  commande_id uuid not null references public.commandes(id) on delete cascade,
  prenom text not null default 'Client',
  note smallint not null check (note between 1 and 5),
  commentaire text check (commentaire is null or char_length(commentaire) <= 1000),
  photos text[] not null default '{}' check (cardinality(photos) <= 3),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'publie', 'refuse')),
  created_at timestamptz not null default now(),
  modere_le timestamptz,
  modere_par uuid references public.users(id),
  unique (commande_id, produit_id)
);
create index if not exists avis_produit_publie_idx on public.avis (produit_id) where statut = 'publie';
alter table public.avis enable row level security;          -- aucune règle : accès uniquement par les guichets
revoke all on public.avis from anon, authenticated;

-- Avis publiés d'un produit (lecture publique) : prénom, note, texte, photos, date. Jamais la commande.
create or replace function public.avis_publics(p_produit uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'nombre', count(*),
    'moyenne', round(avg(note)::numeric, 1),
    'avis', coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'prenom', prenom, 'note', note, 'commentaire', commentaire,
      'photos', photos, 'created_at', created_at) order by created_at desc), '[]'::jsonb))
  from avis where produit_id = p_produit and statut = 'publie';
$$;

-- Produits d'une commande livrée que le client peut encore noter (à partir du code de suivi)
create or replace function public.avis_a_donner(p_code_suivi text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_c commandes%rowtype;
begin
  select * into v_c from commandes where code_suivi = p_code_suivi;
  if not found then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_c.statut <> 'livree' then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(distinct jsonb_build_object('produit_id', p.id, 'nom', p.nom, 'images', p.images))
    from commande_items ci join produits p on p.id = ci.produit_id
    where ci.commande_id = v_c.id
      and not exists (select 1 from avis a where a.commande_id = v_c.id and a.produit_id = p.id)
  ), '[]'::jsonb);
end; $$;

-- Dépôt d'un avis (client, avec ou sans compte)
create or replace function public.deposer_avis(p_code_suivi text, p_produit uuid, p_note int,
                                               p_commentaire text default null, p_photos text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c commandes%rowtype; v_photo text; v_id uuid; v_texte text := nullif(trim(coalesce(p_commentaire, '')), '');
begin
  select * into v_c from commandes where code_suivi = p_code_suivi;
  if not found then raise exception 'COMMANDE_INTROUVABLE'; end if;
  if v_c.statut <> 'livree' then raise exception 'AVIS_COMMANDE_NON_LIVREE'; end if;
  if not exists (select 1 from commande_items where commande_id = v_c.id and produit_id = p_produit) then
    raise exception 'AVIS_PRODUIT_HORS_COMMANDE'; end if;
  if p_note is null or p_note < 1 or p_note > 5 then raise exception 'AVIS_NOTE_INVALIDE'; end if;
  if v_texte is not null and char_length(v_texte) > 1000 then raise exception 'AVIS_TEXTE_TROP_LONG'; end if;
  if cardinality(coalesce(p_photos, '{}')) > 3 then raise exception 'AVIS_TROP_DE_PHOTOS'; end if;
  foreach v_photo in array coalesce(p_photos, '{}') loop
    if position('/storage/v1/object/public/avis/' || v_c.id::text || '/' in v_photo) = 0 then
      raise exception 'AVIS_PHOTO_INVALIDE'; end if;
  end loop;
  if exists (select 1 from avis where commande_id = v_c.id and produit_id = p_produit) then
    raise exception 'AVIS_DEJA_DONNE'; end if;
  insert into avis (produit_id, commande_id, prenom, note, commentaire, photos)
  values (p_produit, v_c.id, coalesce(nullif(split_part(trim(coalesce(v_c.nom_client, '')), ' ', 1), ''), 'Client'),
          p_note, v_texte, coalesce(p_photos, '{}'))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'statut', 'en_attente');
end; $$;

-- Liste pour la modération (admin)
create or replace function public.avis_admin(p_statut text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'produit_id', a.produit_id, 'produit_nom', p.nom, 'commande_numero', c.numero,
      'prenom', a.prenom, 'note', a.note, 'commentaire', a.commentaire, 'photos', a.photos,
      'statut', a.statut, 'created_at', a.created_at, 'modere_le', a.modere_le) order by a.created_at desc)
    from avis a join produits p on p.id = a.produit_id join commandes c on c.id = a.commande_id
    where p_statut is null or a.statut = p_statut
  ), '[]'::jsonb);
end; $$;

-- Publier ou refuser un avis (admin)
create or replace function public.moderer_avis(p_avis uuid, p_statut text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.est_admin() then raise exception 'ACCES_REFUSE'; end if;
  if p_statut not in ('publie', 'refuse') then raise exception 'AVIS_STATUT_INVALIDE'; end if;
  update avis set statut = p_statut, modere_le = now(), modere_par = auth.uid() where id = p_avis;
  if not found then raise exception 'AVIS_INTROUVABLE'; end if;
end; $$;

revoke all on function public.avis_publics(uuid), public.avis_a_donner(text),
  public.deposer_avis(text, uuid, int, text, text[]), public.avis_admin(text), public.moderer_avis(uuid, text) from public;
grant execute on function public.avis_publics(uuid), public.avis_a_donner(text),
  public.deposer_avis(text, uuid, int, text, text[]) to anon, authenticated;
grant execute on function public.avis_admin(text), public.moderer_avis(uuid, text) to authenticated;

-- Dossier de stockage des photos d'avis : public en lecture, 5 Mo, images seulement.
-- Aucune écriture directe pour les clients (envoi par la route serveur) ; l'admin peut supprimer.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avis', 'avis', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Admins suppriment des photos d'avis" on storage.objects;
create policy "Admins suppriment des photos d'avis" on storage.objects for delete to authenticated
  using (bucket_id = 'avis' and public.est_admin());

-- ─── C. Vidéos des produits ──────────────────────────────────────
-- Jusqu'à 3 vidéos par produit : fichier court envoyé par l'admin (dossier « videos », 20 Mo max)
-- ou lien externe (YouTube, TikTok, Instagram). Le plan gratuit offre 1 Go de stockage au total.
alter table public.produits add column if not exists videos text[] not null default '{}';
alter table public.produits drop constraint if exists produits_videos_max;
alter table public.produits add constraint produits_videos_max check (cardinality(videos) <= 3);
grant select (videos) on public.produits to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 20971520, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Admins ajoutent des vidéos produits" on storage.objects;
drop policy if exists "Admins modifient des vidéos produits" on storage.objects;
drop policy if exists "Admins suppriment des vidéos produits" on storage.objects;
create policy "Admins ajoutent des vidéos produits" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.est_admin());
create policy "Admins modifient des vidéos produits" on storage.objects for update to authenticated
  using (bucket_id = 'videos' and public.est_admin());
create policy "Admins suppriment des vidéos produits" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and public.est_admin());
