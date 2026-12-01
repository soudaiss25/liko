/* ─────────── tests-e2e/fixtures.js ───────────
   Surveille chaque page : un test ÉCHOUE s'il y a une erreur dans la console du navigateur,
   une exception JavaScript ou une violation de la politique de sécurité (CSP).
   Seule exception tolérée : les messages qui viennent de vercel.live (barre des aperçus Vercel). */

import { test as base, expect } from '@playwright/test'

const IGNORES = [/vercel\.live/i]

export function identifiants(role) {
  const utilisateur = process.env[`E2E_${role}_USER`]
  const motDePasse = process.env[`E2E_${role}_PASSWORD`]
  if (!utilisateur || !motDePasse) {
    throw new Error(`E2E_${role}_USER / E2E_${role}_PASSWORD absents de .env.local`)
  }
  return { utilisateur, motDePasse }
}

export const test = base.extend({
  /* `erreurs` : la liste des problèmes vus par la page, vérifiée à la fin de chaque test */
  erreurs: [async ({ page }, use) => {
    const erreurs = []
    const noter = (texte, lieu = '') => {
      if (IGNORES.some((re) => re.test(texte) || re.test(lieu))) return
      erreurs.push(texte)
    }
    page.on('console', (m) => {
      if (m.type() === 'error') noter(m.text(), m.location()?.url || '')
      else if (/content security policy|refused to (load|connect|apply)/i.test(m.text())) noter(m.text(), m.location()?.url || '')
    })
    page.on('pageerror', (e) => noter('Exception : ' + e.message))
    await use(erreurs)
    expect(erreurs, 'Erreurs console / CSP :\n' + erreurs.join('\n')).toEqual([])
  }, { auto: true }],
})

export { expect }

/* Connexion par le formulaire /login ; attend la sortie de la page de connexion.
   L'API limite les connexions (5 par compte et 20 par adresse, toutes les 15 minutes) : on ne passe
   donc par le formulaire qu'UNE fois par compte et par exécution, puis on réutilise les cookies. */
const sessions = new Map()

export async function seConnecter(page, role) {
  if (sessions.has(role)) {
    await page.context().addCookies(sessions.get(role))
    return
  }
  const { utilisateur, motDePasse } = identifiants(role)
  await page.goto('/login')
  await page.locator('#identifiant').fill(utilisateur)
  await page.locator('#password').fill(motDePasse)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 })
  sessions.set(role, await page.context().cookies())
}

/* La page ne doit pas déborder en largeur (pas de défilement horizontal) */
export async function sansDebordement(page) {
  const debord = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(debord, 'défilement horizontal').toBeLessThanOrEqual(1)
}
