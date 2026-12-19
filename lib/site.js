/* ─────────── lib/site.js ───────────
   Adresse publique du site (pour le sitemap, les liens de partage et les images Open Graph).
   À renseigner : NEXT_PUBLIC_SITE_URL (ex. https://mon-domaine.com).
   À défaut, Vercel fournit l'adresse de production ; en local : http://localhost:3000. */

import { RAYON_ADULTE_ACTIF } from '@/lib/config'

export function urlDuSite() {
  const choisie = process.env.NEXT_PUBLIC_SITE_URL
  if (choisie) return choisie.replace(/\/+$/, '')
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL
  if (vercel) return `https://${vercel}`
  return 'http://localhost:3000'
}

/* Lecture publique des produits en ligne, côté serveur (sans le prix d'achat : colonnes listées une à une) */
export async function produitsPublics(colonnes) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !cle) return []
  try {
    // Le rayon Adulte n'est jamais listé (sitemap compris)
    const r = await fetch(`${url}/rest/v1/produits?select=${colonnes}&actif=eq.true&categorie=neq.Adulte&order=created_at.desc`, {
      headers: { apikey: cle, Authorization: `Bearer ${cle}` },
      next: { revalidate: 300 },
    })
    return r.ok ? await r.json() : []
  } catch {
    return []
  }
}

export async function produitPublic(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !cle) return null
  try {
    const r = await fetch(
      `${url}/rest/v1/produits?select=id,nom,description,images,prix_detail,mode_paiement,avance_unitaire,categorie&actif=eq.true&id=eq.${id}&limit=1`,
      { headers: { apikey: cle, Authorization: `Bearer ${cle}` }, next: { revalidate: 300 } },
    )
    const lignes = r.ok ? await r.json() : []
    const p = lignes[0] || null
    return p && p.categorie === 'Adulte' && !RAYON_ADULTE_ACTIF ? null : p // rayon coupé : fiche introuvable
  } catch {
    return null
  }
}
