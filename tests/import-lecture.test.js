import { describe, it, expect, vi, afterEach } from 'vitest'
import { lireCatalogueEntier, ATTENTES } from '@/lib/import/lecture'
import { MESSAGE_LIMITE_GRATUITE } from '@/lib/import/messages'
import { lireCatalogue } from '@/lib/ia/lireCatalogue'

const produit = { reference: 'Y1', nom_propose: 'Robe', description_proposee: '', prix_achat: 3, devise: 'USD', tailles: [], remarques: '',
  couleurs: [{ code: 'Y1-1', nom_fr: 'Vert prairie', a_verifier: true, photo: { x0: 0, y0: 0, x1: 0.5, y1: 0.5 } }], photo_principale: null }
const bon = { ok: true, donnees: { produits: [produit], ignores: [] } }
const limite = { ok: false, code: 'LIMITE_GRATUITE' }

const outils = (appelerPage, patch = {}) => ({
  nbPages: 3,
  reglages: { categorie: 'Vêtements', tailles: ['M'], multiplicateur: 3, arrondi: 500 },
  taux: { USD: 440 },
  rendre: async (n) => `page-${n}`,
  decouper: async () => 'photo',
  appelerPage,
  appelerCouleur: async () => ({ ok: true, donnees: { nom: 'Noir' } }),
  attendre: vi.fn(async () => {}),
  arret: () => false,
  sauver: vi.fn(async () => {}),
  ...patch,
})

describe('Lecture page par page', () => {
  it('après un 429, attend puis réessaie la même page', async () => {
    const appeler = vi.fn().mockResolvedValueOnce(limite).mockResolvedValue(bon)
    const o = outils(appeler)
    const r = await lireCatalogueEntier(o)
    expect(r).toEqual({ fini: true, prochaine: 4, message: '' })
    expect(appeler).toHaveBeenCalledTimes(4)
    expect(o.attendre).toHaveBeenCalledWith(ATTENTES[0])
    expect(o.sauver.mock.calls.map((c) => c[0])).toEqual([1, 2, 3])
  })
  it('après 3 nouveaux essais, s’arrête en gardant les pages lues, puis reprend à la bonne page', async () => {
    const appeler = vi.fn(async (image) => (image === 'page-2' ? limite : bon))
    const o = outils(appeler)
    const r = await lireCatalogueEntier(o)
    expect(r).toEqual({ fini: false, prochaine: 2, message: MESSAGE_LIMITE_GRATUITE })
    expect(appeler).toHaveBeenCalledTimes(1 + 4)
    expect(o.sauver.mock.calls.map((c) => c[0])).toEqual([1])

    const suite = outils(async () => bon, { depart: r.prochaine })
    expect((await lireCatalogueEntier(suite)).fini).toBe(true)
    expect(suite.sauver.mock.calls.map((c) => c[0])).toEqual([2, 3])
  })
  it('vérifie la couleur douteuse sur sa photo et garde « à vérifier »', async () => {
    const o = outils(async () => bon, { nbPages: 1 })
    await lireCatalogueEntier(o)
    expect(o.sauver.mock.calls[0][1].brouillons[0].couleurs[0]).toMatchObject({ nom: 'Noir', aVerifier: true, photo: 'photo' })
  })
  it('une page illisible n’arrête pas les suivantes ; une clé refusée arrête tout', async () => {
    const o = outils(async (image) => (image === 'page-1' ? { ok: false, code: 'REPONSE_ILLISIBLE' } : bon))
    expect((await lireCatalogueEntier(o)).fini).toBe(true)
    expect(o.sauver.mock.calls[0][1].ignores[0].motif).toBe('page non lue')
    const refus = outils(async () => ({ ok: false, code: 'CLE_REFUSEE' }))
    expect(await lireCatalogueEntier(refus)).toMatchObject({ fini: false, prochaine: 1 })
    expect(refus.sauver).not.toHaveBeenCalled()
  })
})

describe('Appel à Gemini (simulé)', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })
  it('reprend tout seul après un 429', async () => {
    vi.useFakeTimers()
    vi.stubEnv('GEMINI_API_KEY', 'cle-de-test')
    const fetchFaux = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}) })
      .mockResolvedValue({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"produits":[]}' }] } }] }) })
    vi.stubGlobal('fetch', fetchFaux)
    const lecture = lireCatalogue({ image: 'AA', mimeType: 'image/jpeg' })
    await vi.advanceTimersByTimeAsync(5000)
    expect((await lecture).produits).toEqual([])
    expect(fetchFaux).toHaveBeenCalledTimes(2)
  })
})
