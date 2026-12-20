/* ─────────── tests-e2e/variantes.spec.js ───────────
   Le parcours de l'associé sur son téléphone (360 px) : créer un T-shirt avec tailles, couleurs
   et photos, puis des chaussures avec pointures ; modifier le T-shirt ; vérifier la fiche client.
   Tout ce qui est créé s'appelle « E2E … » et est supprimé à la fin (même si le test échoue). */

import zlib from 'node:zlib'
import { test, expect, seConnecter, sansDebordement } from './fixtures'

test.use({ viewport: { width: 360, height: 740 } })

/* Petite image PNG unie, fabriquée ici (pas de fichier à stocker dans le dépôt) */
function crc32(buf) {
  let c, crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = (crc ^ buf[i]) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}
function png(r, g, b, taille = 96) {
  const morceau = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const corps = Buffer.concat([Buffer.from(type), data])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corps))
    return Buffer.concat([len, corps, crc])
  }
  const entete = Buffer.alloc(13)
  entete.writeUInt32BE(taille, 0); entete.writeUInt32BE(taille, 4); entete[8] = 8; entete[9] = 2
  const ligne = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: taille }, () => [r, g, b]).flat())])
  const brut = Buffer.concat(Array.from({ length: taille }, () => ligne))
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    morceau('IHDR', entete), morceau('IDAT', zlib.deflateSync(brut)), morceau('IEND', Buffer.alloc(0)),
  ])
}
const photos = (n) => Array.from({ length: n }, (_, i) => ({
  name: `e2e-${i + 1}.png`, mimeType: 'image/png', buffer: png((i * 37) % 256, (i * 91) % 256, (i * 53) % 256),
}))

const NOMS = ['E2E T-shirt', 'E2E Chaussures']

async function allerAuxProduits(page) {
  await page.goto('/admin')
  await page.getByRole('button', { name: /^Produits/ }).click()
  await expect(page.getByRole('button', { name: /Ajouter un produit/ })).toBeVisible()
}

async function supprimerProduitsDeTest(page) {
  page.on('dialog', (d) => d.accept())
  await allerAuxProduits(page)
  for (const nom of NOMS) {
    for (let essai = 0; essai < 3; essai++) {
      const bouton = page.getByRole('button', { name: `Supprimer ${nom}`, exact: true })
      if (await bouton.count() === 0) break
      await bouton.first().click()
      await page.waitForTimeout(1500)
    }
  }
}

test.describe('Création de produits avec tailles, couleurs et photos', () => {
  test.setTimeout(240_000)

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 360, height: 740 }, baseURL: 'http://localhost:3000' })
    try {
      await seConnecter(page, 'ADMIN')
      await supprimerProduitsDeTest(page)
    } finally {
      await page.close()
    }
  })

  test('T-shirt, chaussures, modification, fiche client', async ({ page }) => {
    await seConnecter(page, 'ADMIN')
    await allerAuxProduits(page)
    await supprimerProduitsDeTest(page) // repart d'un catalogue propre si un test précédent a été interrompu

    /* ── 1. T-shirt : S, M, L × Noir, Blanc, 8 photos ── */
    const debutTshirt = Date.now()
    await page.getByRole('button', { name: /Ajouter un produit/ }).click()
    await page.locator('input[type=file][accept^="image"]').setInputFiles(photos(8))
    await expect(page.getByText('8/15 photos')).toBeVisible({ timeout: 60_000 })
    await page.locator('#nom').fill('E2E T-shirt')
    for (const t of ['S', 'M', 'L', 'Noir', 'Blanc']) await page.getByRole('button', { name: t, exact: true }).click()
    await expect(page.getByText('6 configurations seront proposées aux clients (toutes les options se combinent).')).toBeVisible()
    await page.locator('#prix_detail').fill('2500')
    if (process.env.E2E_CAPTURES) {
      // capture propre : les barres collantes ne doivent pas se répéter sur la page entière
      await page.addStyleTag({ content: 'header, .fp-barre, nav { position: static !important; }' })
      await page.screenshot({ path: `${process.env.E2E_CAPTURES}/formulaire-360.png`, fullPage: true })
    }
    await sansDebordement(page)
    await page.getByRole('button', { name: 'Créer le produit' }).click()
    await expect(page.getByText('Produit enregistré avec 6 configurations.')).toBeVisible({ timeout: 30_000 })
    const dureeTshirt = (Date.now() - debutTshirt) / 1000

    /* ── 2. Chaussures : pointures 40 à 43, 3 photos ── */
    const debutChaussures = Date.now()
    await page.getByRole('button', { name: /Ajouter un produit/ }).click()
    await page.locator('input[type=file][accept^="image"]').setInputFiles(photos(3))
    await expect(page.getByText('3/15 photos')).toBeVisible({ timeout: 60_000 })
    await page.locator('#nom').fill('E2E Chaussures')
    await page.locator('#categorie').selectOption('Chaussures')
    await expect(page.getByRole('heading', { name: 'Pointures disponibles' })).toBeVisible()
    for (const t of ['40', '41', '42', '43']) await page.getByRole('button', { name: t, exact: true }).click()
    await page.locator('#prix_detail').fill('8000')
    await page.getByRole('button', { name: 'Créer le produit' }).click()
    await expect(page.getByText('Produit enregistré avec 4 configurations.')).toBeVisible({ timeout: 30_000 })
    const dureeChaussures = (Date.now() - debutChaussures) / 1000
    console.log(`DUREES (robot, sans temps de réflexion) : T-shirt ${dureeTshirt.toFixed(0)} s, chaussures ${dureeChaussures.toFixed(0)} s`)

    /* ── 3. Modifier le T-shirt : retirer L, 2e photo en principale ── */
    const ligne = page.locator('.ligne-produit', { hasText: 'E2E T-shirt' })
    await ligne.getByRole('button', { name: /Modifier/ }).click()
    for (const t of ['S', 'M', 'Noir', 'Blanc']) {
      await expect(page.getByRole('button', { name: t, exact: true })).toHaveAttribute('aria-pressed', 'true')
    }
    await expect(page.getByRole('button', { name: 'L', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'L', exact: true }).click()
    await expect(page.getByText('4 configurations seront proposées aux clients (toutes les options se combinent).')).toBeVisible()
    await page.getByRole('button', { name: 'Mettre la photo 2 en principale' }).click()
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
    await expect(page.getByText('Produit enregistré avec 4 configurations.')).toBeVisible({ timeout: 30_000 })

    /* ── 4. Fiche client du T-shirt ── */
    await page.goto('/')
    await page.getByRole('link', { name: /E2E T-shirt/ }).first().click()
    await page.waitForURL('**/produits/**')
    await expect(page.getByRole('button', { name: 'L', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Noir', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Ajouter au panier' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Choisis : couleur et taille.' })).toBeVisible()
    await page.getByRole('button', { name: 'M', exact: true }).click()
    await page.getByRole('button', { name: 'Noir', exact: true }).click()
    await page.getByRole('button', { name: 'Ajouter au panier' }).click()
    await expect(page.getByText('Ajouté au panier')).toBeVisible()
    await sansDebordement(page)

    /* ── 5. Fiche client des chaussures ── */
    await page.goto('/')
    await page.getByRole('link', { name: /E2E Chaussures/ }).first().click()
    await page.waitForURL('**/produits/**')
    await expect(page.getByText('Pointure', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Ajouter au panier' }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'Choisis : pointure.' })).toBeVisible()
    await page.getByRole('button', { name: '42', exact: true }).click()
    await page.getByRole('button', { name: '42', exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: process.env.E2E_CAPTURES ? `${process.env.E2E_CAPTURES}/fiche-client-360.png` : undefined })
    await sansDebordement(page)
  })

  test('15 photos d’un coup : le compteur, le plafond et la photo principale', async ({ page }) => {
    await seConnecter(page, 'ADMIN')
    await allerAuxProduits(page)
    await page.getByRole('button', { name: /Ajouter un produit/ }).click()
    await page.locator('input[type=file][accept^="image"]').setInputFiles(photos(15))
    await expect(page.getByText('15/15 photos')).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('input[type=file][accept^="image"]')).toHaveCount(0) // plus de place : le bouton « Ajouter » disparaît
    await expect(page.getByText('Principale', { exact: true })).toHaveCount(1)
    await page.getByRole('button', { name: 'Mettre la photo 5 en principale' }).click()
    await expect(page.getByText('Principale', { exact: true })).toHaveCount(1)
    await sansDebordement(page)
    // On quitte sans enregistrer : le produit n'est pas créé
    await page.getByRole('button', { name: 'Annuler' }).click()
  })
})
