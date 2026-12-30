// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

const etat = vi.hoisted(() => ({ user: null, admin: false, lire: null }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: etat.user }, error: etat.user ? null : {} }) },
    rpc: async (nom) => ({ data: nom === 'est_admin' ? etat.admin : true, error: null }),
  }),
}))
vi.mock('@/lib/ia/lireCatalogue', async (vrai) => ({ ...(await vrai()), lireCatalogue: (...a) => etat.lire(...a) }))

import { POST } from '@/app/api/import-catalogue/route'
import { ErreurIA } from '@/lib/ia/lireCatalogue'

const demande = (entetes = { authorization: 'Bearer j', 'content-type': 'image/jpeg' }) =>
  new Request('http://localhost/api/import-catalogue', { method: 'POST', headers: entetes, body: new Uint8Array([1, 2, 3]) })

describe('Route d’import de catalogue', () => {
  beforeEach(() => {
    etat.user = { id: 'u1' }
    etat.admin = true
    etat.lire = vi.fn(async () => ({ produits: [], ignores: [], brut: { secret: 1 }, modele: 'm' }))
  })
  it('refuse sans jeton, avec un jeton invalide et pour un non-admin (403), sans appeler l’IA', async () => {
    expect((await POST(demande({ 'content-type': 'image/jpeg' }))).status).toBe(403)
    etat.user = null
    expect((await POST(demande())).status).toBe(403)
    etat.user = { id: 'u1' }
    etat.admin = false
    expect((await POST(demande())).status).toBe(403)
    expect(etat.lire).not.toHaveBeenCalled()
  })
  it('ne renvoie jamais la réponse brute de l’IA', async () => {
    expect(await (await POST(demande())).json()).toEqual({ produits: [], ignores: [] })
  })
  it('traduit la limite gratuite en 429', async () => {
    etat.lire = async () => { throw new ErreurIA('LIMITE_GRATUITE', 'x', 429) }
    const r = await POST(demande())
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('LIMITE_GRATUITE')
  })
})
