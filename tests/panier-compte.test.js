import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { fusionnerPaniers } from '@/lib/fusionPanier'
import { creerSynchro, CLE_COMPTE } from '@/lib/panierCompte'
import { getPanier, ajouterAuPanier, viderPanier } from '@/lib/cart'

const l = (id, quantite, variante_id) => ({ id, mode: 'unite', quantite, ...(variante_id ? { variante_id } : {}) })

describe('fusion des paniers', () => {
  it('garde la plus grande quantité pour une même version', () => {
    const { lignes, retrouves } = fusionnerPaniers([l('a', 2, 'v1')], [l('a', 5, 'v1')])
    expect(lignes).toEqual([l('a', 5, 'v1')])
    expect(retrouves).toBe(false)
  })
  it('deux versions du même produit restent deux lignes, et on signale ce qui vient du compte', () => {
    const { lignes, retrouves } = fusionnerPaniers([l('a', 2, 'v1')], [l('a', 1, 'v2')])
    expect(lignes).toHaveLength(2)
    expect(retrouves).toBe(true)
  })
  it('limite à 50 lignes et écarte les lignes abîmées', () => {
    const local = Array.from({ length: 40 }, (_, i) => l(`l${i}`, 1))
    const compte = [...Array.from({ length: 40 }, (_, i) => l(`c${i}`, 1)), { id: 'x', mode: 'autre', quantite: 1 }, null]
    expect(fusionnerPaniers(local, compte).lignes).toHaveLength(50)
    expect(fusionnerPaniers([], 'abîmé').lignes).toEqual([])
  })
})

/* Base factice : une ligne `paniers` en mémoire */
function fausseBase(initial) {
  const base = { ligne: initial, envois: 0 }
  base.client = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: base.ligne, error: null }) }) }),
      upsert: async (v) => { base.envois += 1; base.ligne = { lignes: v.lignes }; return { error: null } },
    }),
  }
  return base
}

describe('panier rattaché au compte', () => {
  let synchro
  const ecoute = () => synchro.changement()
  beforeEach(() => { vi.useFakeTimers(); window.localStorage.clear() })
  afterEach(() => { window.removeEventListener('panier-modifie', ecoute); synchro.arreter(); vi.useRealTimers() })

  const demarrer = (base, onRetrouve) => {
    synchro = creerSynchro(base.client, { onRetrouve })
    window.addEventListener('panier-modifie', ecoute)
  }

  it('sans compte, rien n’est envoyé', async () => {
    const base = fausseBase(null)
    demarrer(base)
    ajouterAuPanier('a')
    await vi.advanceTimersByTimeAsync(5000)
    expect(base.envois).toBe(0)
  })

  it('à la connexion : réunit, prévient, puis envoie au plus une fois par seconde', async () => {
    const base = fausseBase({ lignes: [l('b', 3)] })
    const retrouve = vi.fn()
    ajouterAuPanier('a')
    demarrer(base, retrouve)
    await synchro.connecte('u1')
    await vi.advanceTimersByTimeAsync(10)
    expect(retrouve).toHaveBeenCalledOnce()
    expect(getPanier().map((x) => x.id)).toEqual(['a', 'b'])
    expect(base.envois).toBe(1)
    ajouterAuPanier('a'); ajouterAuPanier('a'); ajouterAuPanier('a')
    await vi.advanceTimersByTimeAsync(1000)
    expect(base.envois).toBe(2)
    expect(base.ligne.lignes[0].quantite).toBe(4)
  })

  it('après une commande, le panier du compte est vidé aussi', async () => {
    const base = fausseBase({ lignes: [l('b', 3)] })
    demarrer(base)
    await synchro.connecte('u1')
    viderPanier()
    await vi.advanceTimersByTimeAsync(2000)
    expect(base.ligne.lignes).toEqual([])
  })

  it('à la déconnexion : le navigateur est vidé, le compte garde son panier', async () => {
    const base = fausseBase({ lignes: [l('b', 3)] })
    demarrer(base)
    await synchro.connecte('u1')
    await vi.advanceTimersByTimeAsync(2000)
    synchro.deconnecte()
    await vi.advanceTimersByTimeAsync(2000)
    expect(getPanier()).toEqual([])
    expect(base.ligne.lignes).toEqual([l('b', 3)])
    expect(window.localStorage.getItem(CLE_COMPTE)).toBeNull()
  })

  it('déjà réuni : le compte fait foi, les articles retirés ailleurs ne reviennent pas', async () => {
    window.localStorage.setItem(CLE_COMPTE, 'u1')
    const base = fausseBase({ lignes: [] })
    ajouterAuPanier('a')
    demarrer(base)
    await synchro.connecte('u1')
    expect(getPanier()).toEqual([])
  })

  it('une visite sans compte ne vide jamais le panier', () => {
    ajouterAuPanier('a')
    demarrer(fausseBase(null))
    synchro.deconnecte()
    expect(getPanier()).toHaveLength(1)
  })
})
