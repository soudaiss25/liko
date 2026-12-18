/* ─────────── tests-e2e/pages.spec.js ───────────
   Parcours de toutes les pages à 360 px (petit téléphone) et 1280 px (ordinateur) :
   pas d'erreur console / CSP, pas de défilement horizontal, pas de lien interne mort. */

import { test, expect, seConnecter, sansDebordement } from './fixtures'

const TAILLES = [{ width: 360, height: 740 }, { width: 1280, height: 800 }]

const PUBLIQUES = ['/', '/panier', '/commande', '/commandes', '/login', '/register',
  '/a-propos', '/conditions-de-vente', '/retours', '/mentions-legales', '/confidentialite']

const PAR_ROLE = [
  ['ADMIN', ['/admin']],
  ['COMORES', ['/espace/comores']],
  ['ETRANGER', ['/espace/etranger']],
]

/* Tous les liens internes d'une page répondent (pas de 404 / 500) */
async function liensVivants(page, vus) {
  const hrefs = await page.$$eval('a[href^="/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))])
  for (const href of hrefs) {
    const chemin = href.split('#')[0]
    if (!chemin || vus.has(chemin) || chemin.startsWith('/suivi/')) continue
    vus.add(chemin)
    const r = await page.request.get(chemin, { maxRedirects: 5 })
    expect(r.status(), `lien mort : ${chemin}`).toBeLessThan(400)
  }
}

for (const taille of TAILLES) {
  test.describe(`${taille.width} px`, () => {
    test.use({ viewport: taille })

    test('pages publiques', async ({ page }) => {
      const vus = new Set()
      for (const chemin of PUBLIQUES) {
        await page.goto(chemin)
        await page.waitForLoadState('networkidle')
        await sansDebordement(page)
        await liensVivants(page, vus)
      }
      // Une fiche produit
      await page.goto('/')
      await page.locator('a[href^="/produits/"]').first().click()
      await page.waitForLoadState('networkidle')
      await sansDebordement(page)
    })

    for (const [role, chemins] of PAR_ROLE) {
      test(`espace ${role.toLowerCase()}`, async ({ page }) => {
        await seConnecter(page, role)
        for (const chemin of chemins) {
          await page.goto(chemin)
          await page.waitForLoadState('networkidle')
          await expect(page).toHaveURL(new RegExp(chemin))
          await sansDebordement(page)
        }
      })
    }
  })
}
