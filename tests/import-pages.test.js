import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { lireCatalogueEntier } from '@/lib/import/lecture'
import { erreurPlage, pagesALire, resumePlage, completerEtat } from '@/lib/import/plage'

const faux = vi.hoisted(() => ({ memoire: null, rendues: [], nbPages: 157 }))

vi.mock('@/lib/supabase-browser', () => ({
  createClient: () => ({ from: () => ({ select: async () => ({ data: [], error: null }) }), auth: { getSession: async () => ({ data: {} }) } }),
}))
vi.mock('@/lib/import/memoire', () => ({
  lireImport: async () => faux.memoire,
  demarrerImport: async (etat) => { faux.memoire = { etat, produits: [], ignores: [] } },
  sauverPage: async (etat, page, { brouillons }) => { faux.memoire = { etat, produits: [...faux.memoire.produits, ...brouillons], ignores: [] } },
  sauverProduit: async () => {}, retirerProduit: async () => {}, effacerImport: async () => { faux.memoire = null },
}))
vi.mock('@/lib/import/navigateur', async (vrai) => {
  const reel = await vrai()
  return {
    ...reel,
    compterPages: async (fichiers) => (reel.estPdf(fichiers[0]) ? faux.nbPages : reel.compterPages(fichiers)),
    ouvrirSource: async () => ({ nbPages: faux.nbPages, rendre: async (n) => { faux.rendues.push(n); return `page-${n}` }, fermer: () => {} }),
    decouper: async () => null,
    appelerRoute: async (_s, image) => ({ ok: true, donnees: { ignores: [], produits: [{ reference: image, nom_propose: `Robe ${image}`, prix_achat: 3, devise: 'USD', couleurs: [], photo_principale: null }] } }),
  }
})

import ImportCatalogue from '@/components/admin/import/ImportCatalogue'
import ReglagesImport, { REGLAGES_DEFAUT } from '@/components/admin/import/ReglagesImport'
import { compterPages } from '@/lib/import/navigateur'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const lecture = (patch) => ({
  reglages: { categorie: 'Vêtements', tailles: [], multiplicateur: 3, arrondi: 500 }, taux: {},
  decouper: async () => null, attendre: async () => {}, arret: () => false,
  appelerPage: async () => ({ ok: true, donnees: { produits: [] } }), sauver: async () => {},
  ...patch,
})

describe('Plage de pages', () => {
  it('de 3 à 5 lit exactement les pages 3, 4 et 5', async () => {
    const lues = []
    const r = await lireCatalogueEntier(lecture({ depart: 3, fin: 5, rendre: async (n) => { lues.push(n); return n } }))
    expect(lues).toEqual([3, 4, 5])
    expect(r).toEqual({ fini: true, prochaine: 6, message: '' })
  })
  it('arrêt à la page 4, puis « Reprendre » continue à 4 et s’arrête à 5', async () => {
    const lues = []
    let stop = false
    const rendre = async (n) => { lues.push(n); return n }
    const r = await lireCatalogueEntier(lecture({ depart: 3, fin: 5, rendre, arret: () => stop, sauver: async () => { stop = true } }))
    expect(r).toMatchObject({ fini: false, prochaine: 4 })
    await lireCatalogueEntier(lecture({ depart: r.prochaine, fin: 5, rendre }))
    expect(lues).toEqual([3, 4, 5])
  })
  it('refuse une plage invalide avec le bon message', () => {
    expect(erreurPlage(8, 3, 157)).toEqual({ champ: 'debut', message: 'La première page doit être avant la dernière.' })
    expect(erreurPlage(1, 200, 157)).toEqual({ champ: 'fin', message: 'Ce catalogue n’a que 157 pages.' })
    expect(erreurPlage('', 5, 157)).toEqual({ champ: 'debut', message: 'Choisis au moins une page.' })
    expect(erreurPlage('1', '0', 157)).toEqual({ champ: 'fin', message: 'Choisis au moins une page.' })
    expect(erreurPlage('1', '157', 157)).toBeNull()
  })
  it('ne compte que les pages pas encore lues', () => {
    expect(pagesALire(1, 5, [1, 2, 4])).toEqual([3, 5])
    expect(resumePlage(12)).toBe('12 pages à lire · environ 12 minutes')
    expect(resumePlage(1)).toBe('1 page à lire · environ 1 minute')
  })
  it('un import commencé avant cette version couvre tout le catalogue', () => {
    expect(completerEtat({ nbPages: 9, prochaine: 4 })).toMatchObject({ debut: 1, fin: 9, lues: [1, 2, 3] })
  })
  it('plusieurs photos comptent comme plusieurs pages', async () => {
    const photo = (n) => new File(['x'], `${n}.jpg`, { type: 'image/jpeg' })
    expect(await compterPages([photo(1), photo(2), photo(3)])).toBe(3)
  })
})

/* ─── Les écrans ─── */
let racine, page
const afficher = async (composant, props) => {
  page = document.body.appendChild(document.createElement('div'))
  racine = createRoot(page)
  await act(async () => racine.render(createElement(composant, props)))
}
const bouton = (texte) => [...page.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(texte))
const cliquer = (texte) => act(async () => { bouton(texte).click() })
const saisir = (id, valeur) => act(async () => {
  const champ = page.querySelector(`#${id}`)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(champ, valeur)
  champ.dispatchEvent(new Event('input', { bubbles: true }))
})
const choisirFichiers = (fichiers) => act(async () => {
  const champ = page.querySelector('input[type=file]')
  Object.defineProperty(champ, 'files', { value: fichiers, configurable: true })
  champ.dispatchEvent(new Event('change', { bubbles: true }))
})
const pdf = () => new File(['x'], 'catalogue.pdf', { type: 'application/pdf' })
const ecouler = async () => { for (let i = 0; i < 6; i++) await act(async () => { await vi.advanceTimersByTimeAsync(5000) }) }

describe('Écran « Pages à lire »', () => {
  beforeEach(() => { faux.memoire = null; faux.rendues = []; faux.nbPages = 157; localStorage.clear() })
  afterEach(() => { act(() => racine.unmount()); page.remove(); vi.useRealTimers() })

  const reglages = (onLancer) => afficher(ReglagesImport, { reglages: REGLAGES_DEFAUT, onReglages: () => {}, produits: [], taux: {}, onLancer })

  it('affiche le nombre de pages, les raccourcis, et refuse une plage invalide sans griser le bouton', async () => {
    const onLancer = vi.fn()
    await reglages(onLancer)
    await choisirFichiers([pdf()])
    expect(page.textContent).toContain('Ce catalogue a 157 pages.')
    expect(page.textContent).toContain('157 pages à lire · environ 157 minutes')
    expect([page.querySelector('#im-debut').value, page.querySelector('#im-fin').value]).toEqual(['1', '157'])

    await saisir('im-debut', '8'); await saisir('im-fin', '3')
    expect(bouton('Lire le catalogue').disabled).toBe(false)
    await cliquer('Lire le catalogue')
    expect(page.textContent).toContain('La première page doit être avant la dernière.')
    await saisir('im-debut', '1'); await saisir('im-fin', '200')
    await cliquer('Lire le catalogue')
    expect(page.textContent).toContain('Ce catalogue n’a que 157 pages.')
    expect(onLancer).not.toHaveBeenCalled()

    await cliquer('Tester 3 pages')
    await cliquer('Lire le catalogue')
    expect(onLancer.mock.calls[0][1]).toEqual({ nbPages: 157, debut: 1, fin: 3 })
  })

  it('pas de bloc pour une seule photo ; 3 photos = 3 pages', async () => {
    await reglages(() => {})
    await choisirFichiers([new File(['x'], 'a.jpg', { type: 'image/jpeg' })])
    expect(page.querySelector('#im-debut')).toBeNull()
    await choisirFichiers([1, 2, 3].map((n) => new File(['x'], `${n}.jpg`, { type: 'image/jpeg' })))
    expect(page.textContent).toContain('Ce catalogue a 3 pages.')
  })

  it('« Lire d’autres pages » garde les cartes déjà lues et ne relit pas une page faite', async () => {
    vi.useFakeTimers()
    faux.nbPages = 10
    await afficher(ImportCatalogue, { produits: [], onFermer: () => {}, onCrees: () => {}, onVoirBrouillons: () => {} })
    await choisirFichiers([pdf()])
    await cliquer('Tester 3 pages')
    await cliquer('Lire le catalogue')
    await ecouler()
    expect(faux.rendues).toEqual([1, 2, 3])
    expect(page.textContent).toContain('Terminé : pages 1 à 3.')

    await cliquer('Lire d’autres pages')
    await saisir('im-debut', '2'); await saisir('im-fin', '5')
    await cliquer('Lire ces pages')
    await ecouler()
    expect(faux.rendues).toEqual([1, 2, 3, 4, 5])
    expect(page.querySelectorAll('.im-carte')).toHaveLength(5)
    expect(faux.memoire.etat).toMatchObject({ debut: 2, fin: 5, lues: [1, 2, 3, 4, 5] })
  })
})
