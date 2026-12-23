import { describe, it, expect, vi } from 'vitest'
import { creerCompteInvite, usernameDepuisPrenom } from '@/lib/compteInvite'
import { usernameValide } from '@/lib/username'

const base = (signUp) => ({
  auth: { getSession: async () => ({ data: { session: null } }), signUp: vi.fn(signUp) },
  rpc: vi.fn(async () => ({ error: null })),
})
const args = { telephone: '+2693334455', prenom: 'Saïd', motDePasse: 'motdepasse', codeSuivi: 'abc' }
const reponse = (status, corps = {}) => ({ status, ok: status < 300, json: async () => corps })

describe('compte créé après la commande', () => {
  it('choisit un nom d’utilisateur valide à partir du prénom', () => {
    expect(usernameDepuisPrenom('Saïd', () => 0.4821)).toBe('said4821')
    expect(usernameValide(usernameDepuisPrenom('2 é'))).toBe(true)
  })
  it('inscrit, crée le profil puis rattache la commande', async () => {
    const supabase = base(async () => ({ data: { session: { access_token: 'j' } }, error: null }))
    const envoyer = vi.fn(async () => reponse(200, { success: true }))
    expect(await creerCompteInvite({ supabase, envoyer, ...args })).toEqual({ ok: true, rattachee: true })
    expect(supabase.rpc).toHaveBeenCalledWith('rattacher_commandes', { p_codes: ['abc'] })
  })
  it('numéro déjà inscrit : on propose de se connecter, sans rien créer', async () => {
    const supabase = base(async () => ({ data: {}, error: { code: 'user_already_exists' } }))
    const envoyer = vi.fn()
    expect(await creerCompteInvite({ supabase, envoyer, ...args })).toEqual({ ok: false, existe: true })
    expect(envoyer).not.toHaveBeenCalled()
  })
})
