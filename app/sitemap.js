import { urlDuSite, produitsPublics } from '@/lib/site'

export default async function sitemap() {
  const base = urlDuSite()
  const produits = await produitsPublics('id,created_at')
  return [
    { url: base, changeFrequency: 'daily', priority: 1 },
    ...['a-propos', 'conditions-de-vente', 'retours', 'mentions-legales', 'confidentialite']
      .map((p) => ({ url: `${base}/${p}`, changeFrequency: 'monthly', priority: 0.2 })),
    ...produits.map((p) => ({ url: `${base}/produits/${p.id}`, lastModified: p.created_at, changeFrequency: 'weekly', priority: 0.7 })),
  ]
}
