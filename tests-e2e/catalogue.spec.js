/* Catalogue organisé comme Amazon : types, marques, filtres, adresses partageables, rayon Adulte.
   Les produits de test s'appellent « E2E … » et sont supprimés à la fin (le catalogue de l'associé reste propre).
   Ils sont créés avec la session ADMIN, par l'API de la base (pas par le formulaire, déjà couvert ailleurs). */
import fs from 'node:fs'
import { test, expect, seConnecter, sansDebordement } from './fixtures'

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL
const CLE = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const CAPTURES = process.env.CAPTURE_DIR

const PRODUITS = [
  { nom: 'E2E Samsung Galaxy', categorie: 'Tech', sous_categorie: 'Téléphones', marque: 'Samsung', prix_detail: 85000 },
  { nom: 'E2E Tecno Spark', categorie: 'Tech', sous_categorie: 'Téléphones', marque: 'Tecno', prix_detail: 60000 },
  { nom: 'E2E Console PS5', categorie: 'Tech', sous_categorie: 'Consoles et jeux vidéo', marque: 'PlayStation', prix_detail: 250000 },
  { nom: 'E2E Ordinateur HP', categorie: 'Tech', sous_categorie: 'Ordinateurs', marque: 'HP', prix_detail: 300000 },
  { nom: 'E2E Power bank', categorie: 'Tech', sous_categorie: 'Power banks', marque: null, prix_detail: 9000 },
  { nom: 'E2E Poêle antiadhésive', categorie: 'Maison et cuisine', sous_categorie: 'Ustensiles de cuisine', marque: null, prix_detail: 7000 },
  { nom: 'E2E Canapé trois places', categorie: 'Maison et cuisine', sous_categorie: 'Meubles', marque: null, prix_detail: 150000 },
  { nom: 'E2E Boîte préservatifs', categorie: 'Adulte', sous_categorie: 'Préservatifs', marque: 'Durex', prix_detail: 3000 },
]

function jetonAdmin(cookies) {
  const morceaux = cookies.filter((c) => /^sb-.*auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name)).map((c) => decodeURIComponent(c.value))
  let brut = morceaux.join('')
  if (brut.startsWith('base64-')) brut = Buffer.from(brut.slice(7), 'base64').toString('utf8')
  return JSON.parse(brut).access_token
}

async function api(jeton, chemin, options = {}) {
  const r = await fetch(`${URL_BASE}/rest/v1/${chemin}`, {
    ...options,
    headers: { apikey: CLE, Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json', Prefer: 'return=minimal', ...options.headers },
  })
  if (!r.ok) throw new Error(`API ${chemin} : ${r.status} ${await r.text()}`)
}

const photo = async (page, nom) => { if (CAPTURES) { fs.mkdirSync(CAPTURES, { recursive: true }); await page.screenshot({ path: `${CAPTURES}/${nom}.png` }) } }

test.describe.serial('Catalogue : types, marques, filtres, rayon Adulte', () => {
  test.setTimeout(240_000)
  let jeton

  const nettoyer = async (browser) => {
    const page = await browser.newPage({ baseURL: 'http://localhost:3000' })
    try {
      await seConnecter(page, 'ADMIN')
      jeton = jetonAdmin(await page.context().cookies())
      await api(jeton, 'produits?nom=like.E2E*', { method: 'DELETE' })
    } finally { await page.close() }
  }

  test.beforeAll(async ({ browser }) => {
    await nettoyer(browser)
    await api(jeton, 'produits', {
      method: 'POST',
      body: JSON.stringify(PRODUITS.map((p) => ({ ...p, prix_achat: 1000, origine: 'Chine', actif: true, mode_paiement: 'livraison' }))),
    })
  })
  test.afterAll(async ({ browser }) => { await nettoyer(browser) })

  test('rayon Tech : types, marques, filtres et adresses partageables', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto('/?cat=Tech')
    await expect(page.getByRole('link', { name: /E2E Samsung Galaxy/ })).toBeVisible()
    await sansDebordement(page)
    await photo(page, 'catalogue-tech-360')

    // Une pastille par type en ligne, y compris le type créé « Power banks »
    const types = page.getByRole('group', { name: /Type : Tech/ })
    await expect(types.getByRole('button', { name: 'Téléphones' })).toBeVisible()
    await expect(types.getByRole('button', { name: 'Power banks' })).toBeVisible()
    await expect(types.getByRole('button', { name: 'Tablettes' })).toHaveCount(0) // aucun produit : pas de filtre

    // Téléphones → 2 produits, adresse partageable
    await types.getByRole('button', { name: 'Téléphones' }).click()
    await expect(page.getByRole('link', { name: /E2E Tecno Spark/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /E2E Console PS5/ })).toHaveCount(0)
    expect(page.url()).toContain('type=T%C3%A9l%C3%A9phones')

    // Panneau « Filtrer » : marque Samsung, bouton « Voir N produit »
    await page.getByRole('button', { name: /^Filtrer/ }).click()
    const panneau = page.getByRole('dialog', { name: 'Filtres' })
    await expect(panneau.getByText('Samsung')).toBeVisible()
    await expect(panneau.getByText('Tecno')).toBeVisible()
    await expect(panneau.getByText('Apple')).toHaveCount(0) // seules les marques réellement présentes
    await photo(page, 'filtres-panneau-360')
    await panneau.getByLabel(/Samsung/).check()
    await expect(panneau.getByRole('button', { name: /Voir 1 produit/ })).toBeVisible()
    await panneau.getByRole('button', { name: /Voir 1 produit/ }).click()
    await expect(page.getByRole('link', { name: /E2E Samsung Galaxy/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /E2E Tecno Spark/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Retirer le filtre Samsung/ })).toBeVisible()
    expect(page.url()).toContain('marque=Samsung')

    // Trouver un Samsung de moins de 100 000 KMF : 3 clics (Tech, Téléphones, Samsung) via l'adresse partageable aussi
    await page.goto('/?cat=Tech&type=T%C3%A9l%C3%A9phones&marque=Samsung&max=100000')
    await expect(page.getByRole('link', { name: /E2E Samsung Galaxy/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /Retirer le filtre Moins de 100/ })).toBeVisible()
    await page.goto('/?cat=Tech&type=T%C3%A9l%C3%A9phones&marque=Samsung&max=50000')
    await expect(page.getByText('Aucun produit ne correspond')).toBeVisible()
    await page.getByRole('button', { name: 'Tout effacer' }).click()
    await expect(page.getByRole('link', { name: /E2E Tecno Spark/ })).toBeVisible()

    // Un type créé fonctionne aussi dans l'adresse
    await page.goto('/?cat=Tech&type=Power%20banks')
    await expect(page.getByRole('link', { name: /E2E Power bank/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /E2E Samsung/ })).toHaveCount(0)

    // Ordinateur : colonne de filtres à gauche
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.goto('/?cat=Tech&type=T%C3%A9l%C3%A9phones')
    await expect(page.getByRole('complementary', { name: 'Filtres' }).getByText('Samsung')).toBeVisible()
    await photo(page, 'catalogue-tech-bureau')
  })

  test('tri, recherche par marque, rayon Maison et cuisine', async ({ page }) => {
    await page.goto('/?cat=Tech&tri=prix-desc')
    await expect(page.getByRole('link', { name: /E2E Ordinateur HP/ })).toBeVisible()
    const noms = await page.locator('.pc-name').allInnerTexts()
    const e2e = noms.filter((n) => n.startsWith('E2E'))
    expect(e2e[0]).toContain('Ordinateur HP')
    await page.goto('/?cat=Tech&tri=prix-asc')
    await expect(page.getByRole('link', { name: /E2E Power bank/ })).toBeVisible()
    expect((await page.locator('.pc-name').allInnerTexts()).filter((n) => n.startsWith('E2E'))[0]).toContain('Power bank')

    // « samsung » trouve le produit par sa marque
    await page.goto('/?q=samsung')
    await expect(page.getByRole('link', { name: /E2E Samsung Galaxy/ })).toBeVisible()
    await page.goto('/?cat=Maison%20et%20cuisine')
    await expect(page.getByRole('link', { name: /E2E Poêle/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /E2E Canapé/ })).toBeVisible()
  })

  test('fiche : fil d\u2019Ariane Tech › Téléphones › Samsung', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await page.goto('/?q=E2E%20Samsung')
    await page.getByRole('link', { name: /E2E Samsung Galaxy/ }).first().click()
    const fil = page.getByRole('navigation', { name: /Fil d.Ariane/ })
    await expect(fil.getByRole('link', { name: 'Tech' })).toBeVisible()
    await expect(fil.getByRole('link', { name: 'Téléphones' })).toBeVisible()
    await expect(fil.getByRole('link', { name: 'Samsung' })).toBeVisible()
    await photo(page, 'fiche-fil-ariane-360')
    await fil.getByRole('link', { name: 'Téléphones' }).click()
    await expect(page).toHaveURL(/cat=Tech&type=/)
    await expect(page.getByRole('link', { name: /E2E Tecno Spark/ })).toBeVisible()
  })

  test('rayon Adulte : alerte d\u2019âge, absent de « Tout », nom neutre dans le panier', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    // Jamais dans « Tout », ni dans une recherche sans âge confirmé
    await page.goto('/')
    await expect(page.locator('.pc-name').first()).toBeVisible()
    await expect(page.getByText('E2E Boîte préservatifs')).toHaveCount(0)
    await page.goto('/?q=pr%C3%A9servatifs')
    await expect(page.getByText('E2E Boîte préservatifs')).toHaveCount(0)

    // Le rayon est le dernier du rail ; l'alerte d'âge bloque l'écran
    await page.goto('/')
    const rail = page.getByRole('navigation', { name: 'Catégories' })
    await expect(rail.getByRole('button', { name: 'Adulte' })).toBeVisible()
    await rail.getByRole('button', { name: 'Adulte' }).click()
    const alerte = page.getByRole('alertdialog')
    await expect(alerte).toContainText('réservé aux personnes de 18 ans et plus')
    await photo(page, 'alerte-age-360')
    await alerte.getByRole('button', { name: /J.ai 18 ans ou plus/ }).click()
    await expect(alerte).toHaveCount(0)
    await expect(page.getByRole('link', { name: /E2E Boîte préservatifs/ })).toBeVisible()

    // Une fois l'âge confirmé, la recherche d'un mot précis trouve le produit
    await page.goto('/?q=pr%C3%A9servatifs')
    await expect(page.getByRole('link', { name: /E2E Boîte préservatifs/ })).toBeVisible()

    // Fiche : encadré d'emballage neutre, puis panier : nom neutre, jamais le vrai nom
    await page.getByRole('link', { name: /E2E Boîte préservatifs/ }).first().click()
    await expect(page.getByText('Emballage neutre, sans mention du contenu')).toBeVisible()
    await page.getByRole('button', { name: 'Ajouter au panier' }).click()
    await page.goto('/panier')
    await expect(page.getByText(/Article Liko #1/).first()).toBeVisible()
    await expect(page.getByText('E2E Boîte préservatifs')).toHaveCount(0)
  })

  test('fiche Adulte : alerte d\u2019âge à l\u2019arrivée directe', async ({ page, context }) => {
    await context.clearCookies()
    await page.goto('/?cat=Adulte') // récupère l'id via le catalogue après confirmation
    await page.getByRole('alertdialog').getByRole('button', { name: /J.ai 18 ans ou plus/ }).click()
    const href = await page.getByRole('link', { name: /E2E Boîte préservatifs/ }).first().getAttribute('href')
    await page.evaluate(() => window.sessionStorage.clear()) // comme une nouvelle session
    await page.goto(href)
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await page.getByRole('alertdialog').getByRole('button', { name: /Retour à l.accueil/ }).click()
    await expect(page).toHaveURL(/localhost:3000\/?$/)
  })
})
