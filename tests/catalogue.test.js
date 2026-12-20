import { describe, it, expect } from 'vitest'
import {
  lireFiltres, versAdresse, calculerFacettes, correspondALaRecherche, categoriesVisibles, produitVisible,
  nomNeutre, affichable, valeursPublic, nombreFiltres, FILTRES_VIDES, appliquerFiltres, appliquerTri,
} from '@/lib/catalogue'
import {
  categorieCanonique, valeursCategorie, normaliserLibelle, nettoyerLibelle, libelleProche, typeObligatoire, marquesDe, sousCategoriesDe,
} from '@/lib/produit'
import { messageWhatsAppClient } from '@/lib/commandes'

const adresse = (q) => lireFiltres(new URLSearchParams(q))

describe('arborescence et alias', () => {
  it('« Maison » est un alias de « Maison et cuisine »', () => {
    expect(categorieCanonique('Maison')).toBe('Maison et cuisine')
    expect(valeursCategorie('Maison et cuisine')).toEqual(['Maison et cuisine', 'Maison'])
    expect(valeursCategorie('Tech')).toEqual(['Tech'])
    expect(sousCategoriesDe('Maison')).toContain('Ustensiles de cuisine')
    expect(adresse('cat=Maison').cat).toBe('Maison et cuisine')
  })
  it('types obligatoires et marques suggérées', () => {
    expect(typeObligatoire('Tech')).toBe(true)
    expect(typeObligatoire('Maison')).toBe(true)
    expect(typeObligatoire('Vêtements')).toBe(false)
    expect(marquesDe('Téléphones')).toContain('Samsung')
    expect(marquesDe('Inconnu')).toEqual([])
  })
})

describe('adresse partageable', () => {
  it('lit et réécrit /?cat=Tech&type=Téléphones&marque=Samsung', () => {
    const f = adresse('cat=Tech&type=T%C3%A9l%C3%A9phones&marque=Samsung,Tecno&max=100000&tri=prix-asc')
    expect(f).toMatchObject({ cat: 'Tech', type: 'Téléphones', marques: ['Samsung', 'Tecno'], max: 100000, min: null, tri: 'prix-asc' })
    expect(adresse(versAdresse(f))).toEqual(f)
  })
  it('un type créé par l\u2019admin fonctionne aussi', () => {
    expect(adresse(new URLSearchParams({ cat: 'Tech', type: 'Power banks' }).toString()).type).toBe('Power banks')
  })
  it('ignore les valeurs inconnues ou piégées', () => {
    expect(adresse('cat=Nimporte&pour=mixte&tri=x&min=-5&max=abc')).toEqual({ ...FILTRES_VIDES })
    expect(nombreFiltres(adresse('cat=Tech&type=Téléphones&marque=Samsung&max=5000'))).toBe(3)
  })
  it('un produit Mixte va à Femme et à Homme', () => {
    expect(valeursPublic('femme')).toEqual(['femme', 'mixte'])
    expect(valeursPublic('enfant')).toEqual(['enfant'])
    expect(valeursPublic('tout')).toBeNull()
  })
})

describe('types et marques calculés sur les produits en ligne', () => {
  const lignes = [
    { sous_categorie: 'Téléphones', marque: 'Samsung' }, { sous_categorie: 'Téléphones', marque: 'Samsung' }, { sous_categorie: 'Téléphones', marque: 'Tecno' },
    { sous_categorie: 'Consoles et jeux vidéo', marque: 'PlayStation' },
    { sous_categorie: 'Power banks', marque: null }, { sous_categorie: 'Power banks', marque: null }, { sous_categorie: 'Ventilateurs', marque: null },
  ]
  it('les suggestions d\u2019abord (dans leur ordre), puis les types créés (plus de produits d\u2019abord)', () => {
    const { types } = calculerFacettes(lignes, { categorie: 'Tech' })
    expect(types.map((t) => t.valeur)).toEqual(['Téléphones', 'Consoles et jeux vidéo', 'Power banks', 'Ventilateurs'])
    expect(types[0]).toEqual({ valeur: 'Téléphones', nombre: 3 })
  })
  it('un type créé apparaît ; un type sans produit n\u2019apparaît pas', () => {
    const { types } = calculerFacettes(lignes, { categorie: 'Tech' })
    expect(types.some((t) => t.valeur === 'Power banks')).toBe(true)
    expect(types.some((t) => t.valeur === 'Tablettes')).toBe(false)
  })
  it('marques du type choisi, avec leur nombre', () => {
    const { marques } = calculerFacettes(lignes, { categorie: 'Tech', type: 'Téléphones' })
    expect(marques).toEqual([{ valeur: 'Samsung', nombre: 2 }, { valeur: 'Tecno', nombre: 1 }])
  })
})

describe('anti-doublons', () => {
  it('« telephone » = « Téléphones »', () => {
    expect(normaliserLibelle('telephone')).toBe(normaliserLibelle('Téléphones'))
    expect(normaliserLibelle('  TÉLÉPHONES ')).toBe(normaliserLibelle('telephone'))
    expect(normaliserLibelle('Tech')).not.toBe(normaliserLibelle('Tec'))
  })
  it('propose le libellé existant, sauf si c\u2019est déjà exactement lui', () => {
    expect(libelleProche('telephone', ['Téléphones', 'Tablettes'])).toBe('Téléphones')
    expect(libelleProche('Téléphones', ['Téléphones'])).toBeNull()
    expect(libelleProche('Power banks', ['Téléphones'])).toBeNull()
  })
  it('libellé propre : espaces nettoyés, majuscule', () => {
    expect(nettoyerLibelle('  power   banks ')).toBe('Power banks')
  })
})

describe('recherche : marque et type compris', () => {
  const iphone = { nom: 'Coque rose', categorie: 'Tech', sous_categorie: 'Téléphones', marque: 'Apple', description: '' }
  it('« apple » trouve la marque, « iphone » trouve les produits Apple de Téléphones', () => {
    expect(correspondALaRecherche(iphone, 'apple')).toBe(true)
    expect(correspondALaRecherche(iphone, 'iphone')).toBe(true)
    expect(correspondALaRecherche({ ...iphone, marque: 'Samsung' }, 'iphone')).toBe(false)
    expect(correspondALaRecherche(iphone, 'telephones')).toBe(true)
  })
})

describe('rayon Adulte', () => {
  const capote = { nom: 'Préservatifs Durex', categorie: 'Adulte', sous_categorie: 'Préservatifs', marque: 'Durex' }
  it('jamais dans les recherches sans âge confirmé ou sans mot précis', () => {
    expect(correspondALaRecherche(capote, 'préservatif')).toBe(false)
    expect(correspondALaRecherche(capote, 'préservatif', { ageConfirme: true })).toBe(true)
    expect(correspondALaRecherche(capote, 'pr', { ageConfirme: true })).toBe(false)
    expect(correspondALaRecherche(capote, '', { ageConfirme: true })).toBe(false)
  })
  it('interrupteur coupé : invisible partout', () => {
    expect(categoriesVisibles(true)).toContain('Adulte')
    expect(categoriesVisibles(true).at(-1)).toBe('Adulte')
    expect(categoriesVisibles(false)).not.toContain('Adulte')
    expect(adresse('cat=Adulte')).toMatchObject({ cat: 'Adulte' })
    expect(lireFiltres(new URLSearchParams('cat=Adulte'), false).cat).toBe('Tout')
    expect(produitVisible(capote, false)).toBe(false)
    expect(produitVisible(capote, true)).toBe(true)
    expect(correspondALaRecherche(capote, 'préservatif', { ageConfirme: true, adulteActif: false })).toBe(false)
  })
  it('nom neutre dans le panier, la commande et le suivi', () => {
    expect(nomNeutre(12)).toBe('Article Liko #12')
    expect(nomNeutre(12, 1)).toBe('Article Liko #12-2')
    const a = affichable({ ...capote, id: 'x', images: ['https://x/photo.jpg'] }, 12)
    expect(a.nom).toBe('Article Liko #12')
    expect(a.images).toEqual([])
    const normal = { nom: 'Robe', categorie: 'Vêtements', images: ['https://x/robe.jpg'] }
    expect(affichable(normal, 12)).toBe(normal)
  })
  it('les messages WhatsApp n\u2019affichent jamais le nom d\u2019un produit', () => {
    for (const statut of ['recue', 'confirmee', 'en_achat', 'expediee', 'arrivee', 'en_livraison', 'livree', 'echec_livraison', 'annulee']) {
      const m = messageWhatsAppClient({ statut, numero: 12, client: { nom: 'Amina' }, code_suivi: 'abc', montant_total: 5000, lignes: [{ nom: 'Préservatifs Durex' }] })
      expect(m).not.toMatch(/Pr.servatifs|Durex/)
    }
  })
})

import { vi, afterEach } from 'vitest'
import { produitsPublics } from '@/lib/site'

describe('sitemap', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
  it('la liste publique exclut toujours le rayon Adulte', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://exemple.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'cle')
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => [] }))
    vi.stubGlobal('fetch', fetchMock)
    await produitsPublics('id,created_at')
    expect(fetchMock.mock.calls[0][0]).toContain('categorie=neq.Adulte')
  })
})

describe('promotions', () => {
  const requete = () => {
    const appels = []
    const r = new Proxy({}, { get: (_, nom) => (...args) => { appels.push([nom, ...args]); return r } })
    return { r, appels }
  }
  it('le filtre et le tri « Promotions » existent et se lisent dans l\u2019adresse', () => {
    expect(adresse('promo=1&tri=promotions')).toMatchObject({ promo: true, tri: 'promotions' })
    expect(adresse('')).toMatchObject({ promo: false })
    expect(versAdresse({ ...FILTRES_VIDES, promo: true, tri: 'promotions' })).toBe('tri=promotions&promo=1')
    expect(nombreFiltres({ ...FILTRES_VIDES, promo: true })).toBe(1)
  })
  it('filtre sur le prix barré du produit ou de l\u2019une de ses configurations', () => {
    const a = requete()
    appliquerFiltres(a.r, { ...FILTRES_VIDES, promo: true })
    expect(a.appels).toContainEqual(['not', 'prix_barre', 'is', null])
    const b = requete()
    appliquerFiltres(b.r, { ...FILTRES_VIDES, promo: true }, { idsPromo: ['x1', 'x2'] })
    expect(b.appels).toContainEqual(['or', 'prix_barre.not.is.null,id.in.(x1,x2)'])
    const c = requete()
    appliquerFiltres(c.r, { ...FILTRES_VIDES })
    expect(c.appels.some(([n]) => n === 'not')).toBe(false)
  })
  it('le tri Promotions met les produits en promotion en premier', () => {
    const a = requete()
    appliquerTri(a.r, 'promotions')
    expect(a.appels[0]).toEqual(['order', 'prix_barre', { ascending: false, nullsFirst: false }])
  })
})
