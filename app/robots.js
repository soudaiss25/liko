import { urlDuSite } from '@/lib/site'

/* Les pages privées (admin, espaces, commande, suivi…) ne doivent pas être indexées */
export default function robots() {
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/espace', '/api', '/panier', '/commande', '/commandes', '/suivi', '/login', '/register'],
    }],
    sitemap: `${urlDuSite()}/sitemap.xml`,
  }
}
