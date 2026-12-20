/* ─────────── tests-e2e/parcours.spec.js ───────────
   Parcours réels sur un écran de 390 px :
     1. un client commande (panier → formulaire → confirmation → suivi), prénom « E2E » ;
     2. l'admin se connecte et voit la commande ;
     3. les espaces Comores et Étranger s'ouvrent avec leurs comptes ;
     4. les espaces protégés renvoient un visiteur vers /login.
   Chaque test échoue s'il y a une erreur console / CSP (voir fixtures.js). */

import { test, expect, seConnecter, sansDebordement } from './fixtures'

const numeroAleatoire = () => '3' + String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')

test.describe.configure({ mode: 'serial' })

test('1. Un client commande et suit sa commande', async ({ page }) => {
  await page.goto('/')
  const carte = page.locator('a[href^="/produits/"]').first()
  await expect(carte).toBeVisible()
  await sansDebordement(page)
  await carte.click()

  // Produit à tailles / couleurs : le client choisit d'abord (depuis la mission 17, le bouton ne se bloque plus, il alerte)
  await page.waitForLoadState('networkidle') // les tailles et couleurs arrivent après le produit
  for (const groupe of ['État', 'Stockage', 'Réseau', 'Couleur', 'Taille', 'Pointure']) {
    const pastilles = page.getByRole('group', { name: groupe, exact: true }).locator('button:enabled')
    if (await pastilles.count()) await pastilles.first().click()
  }
  await page.getByRole('button', { name: 'Ajouter au panier' }).click()
  await expect(page.getByText('Ajouté au panier')).toBeVisible()

  await page.goto('/panier')
  await sansDebordement(page)
  await page.getByRole('link', { name: /Passer la commande/ }).click()
  await page.waitForURL('**/commande')

  await page.locator('#champ-prenom').fill('E2E')
  await page.locator('#champ-nom').fill('Test')
  await page.locator('#champ-numero').fill(numeroAleatoire())
  await page.locator('.cm-ile').first().click()
  await page.locator('#champ-adresse').fill('E2E, quartier test, à côté de la mosquée')
  await sansDebordement(page)

  // Si le produit demande une avance, il faut cocher la case de compréhension
  const compris = page.locator('.cm-comprendre input')
  if (await compris.count()) await compris.check()

  await page.getByRole('button', { name: /Confirmer ma commande/ }).click()
  await expect(page.getByRole('heading', { name: /ta commande est reçue/ })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('heading', { name: /Merci E2E/ })).toBeVisible()
  await expect(page.getByText(/Garde ton téléphone près de toi/)).toBeVisible()
  await expect(page.getByText(/Livraison estimée entre le .+ et le .+/)).toBeVisible()

  await page.getByRole('link', { name: 'Suivre ma commande' }).click()
  await page.waitForURL('**/suivi/**')
  await expect(page.getByText(/E2E/).first()).toBeVisible()
  await expect(page.getByText(/Ma commande CMD-\d+/)).toBeVisible()
  await expect(page.getByText(/Tu veux retirer un seul article/)).toBeVisible()
  await sansDebordement(page)
})

test('2. L’admin voit les commandes', async ({ page }) => {
  await seConnecter(page, 'ADMIN')
  await page.goto('/admin')
  await expect(page.getByRole('heading').first()).toBeVisible()
  await sansDebordement(page)
})

test('3. Les espaces Comores et Étranger s’ouvrent avec leurs comptes', async ({ page }) => {
  await seConnecter(page, 'COMORES')
  await page.goto('/espace/comores')
  await expect(page).toHaveURL(/\/espace\/comores/)
  await expect(page.getByRole('heading').first()).toBeVisible()
  await sansDebordement(page)

  await page.context().clearCookies()
  await seConnecter(page, 'ETRANGER')
  await page.goto('/espace/etranger')
  await expect(page).toHaveURL(/\/espace\/etranger/)
  await expect(page.getByRole('heading').first()).toBeVisible()
  await sansDebordement(page)
})

test('4. Un visiteur est renvoyé vers la connexion', async ({ page }) => {
  for (const chemin of ['/admin', '/espace/comores', '/espace/etranger']) {
    await page.goto(chemin)
    await expect(page).toHaveURL(/\/login/)
  }
})
