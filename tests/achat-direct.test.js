import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'

const faux = vi.hoisted(() => ({
  produit: null, variantes: [], rpc: [], push: [], replace: [], suivi: null, rpcClic: 'ok',
}))

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'p1', code: 'code-secret-de-suivi-123456' }),
  useRouter: () => ({ push: (u) => faux.push.push(u), replace: (u) => faux.replace.push(u) }),
}))
vi.mock('@/components/Header', () => ({ default: () => null }))
vi.mock('@/components/Footer', () => ({ default: () => null }))
vi.mock('@/components/BarreNavMobile', () => ({ default: () => null }))
vi.mock('@/lib/config', async (vrai) => ({ ...(await vrai()), WHATSAPP_SERVICE: '+2693334455' }))
vi.mock('@/lib/supabase-browser', () => {
  const requete = (table) => {
    let unique = false
    const q = {
      select: () => q, eq: () => q, order: () => q, in: () => q,
      single: () => { unique = true; return q },
      then: (ok, non) => Promise.resolve({
        data: table === 'produits' ? (unique ? faux.produit : [faux.produit]) : table === 'variantes' ? faux.variantes : null,
        error: null,
      }).then(ok, non),
    }
    return q
  }
  return {
    createClient: () => ({
      from: requete,
      auth: { getUser: async () => ({ data: { user: null } }) },
      rpc: async (nom, params) => {
        faux.rpc.push([nom, params])
        if (nom === 'signaler_clic_whatsapp') {
          if (faux.rpcClic === 'echec') throw new Error('réseau coupé')
          return { error: null }
        }
        if (nom === 'passer_commande') {
          return { data: { numero: 7, code_suivi: 'code-secret-de-suivi-123456', montant_total: 10000, montant_avance_requis: 3000, montant_a_la_livraison: 7000 }, error: null }
        }
        if (nom === 'suivre_commande') return { data: faux.suivi, error: null }
        return { data: null, error: null }
      },
    }),
  }
})

import FicheProduit from '@/app/produits/[id]/page'
import PageCommande from '@/app/commande/page'
import PageSuivi from '@/app/suivi/[code]/page'
import { BadgeWhatsApp } from '@/components/commande/SuiviWhatsApp'
import { etatClicWhatsapp } from '@/lib/whatsappSuivi'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const PANIER = JSON.stringify([{ id: 'autre', mode: 'unite', quantite: 2 }])
const produit = (patch) => ({ id: 'p1', nom: 'Robe', categorie: 'Vêtements', prix_detail: 10000, mode_paiement: 'livraison', actif: true, images: [], ...patch })
const tailles = () => ['S', 'M'].map((t) => ({ id: `v-${t}`, produit_id: 'p1', taille: t, disponible: true }))

let racine, page
const afficher = async (composant) => {
  page = document.body.appendChild(document.createElement('div'))
  racine = createRoot(page)
  await act(async () => racine.render(createElement(composant)))
  await act(async () => {})
}
const bouton = (classe) => page.querySelector(classe)
const parTexte = (balise, texte) => [...page.querySelectorAll(balise)].find((e) => e.textContent.trim().startsWith(texte))
const cliquer = (element) => act(async () => { element.click() })
const saisir = (selecteur, valeur) => act(async () => {
  const champ = page.querySelector(selecteur)
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(champ), 'value').set.call(champ, valeur)
  champ.dispatchEvent(new Event('input', { bubbles: true }))
})
const commander = async () => {
  await saisir('#champ-prenom', 'E2E')
  await saisir('#champ-numero', '333 44 55')
  await cliquer(page.querySelector('input[name=ile]'))
  await saisir('#champ-adresse', 'Quartier de test')
  await cliquer(parTexte('button', 'Confirmer ma commande'))
}

beforeEach(() => {
  Object.assign(faux, { produit: produit(), variantes: [], rpc: [], push: [], replace: [], suivi: null, rpcClic: 'ok' })
  localStorage.clear(); sessionStorage.clear()
  window.history.replaceState(null, '', '/')
  window.scrollTo = () => {}
})
afterEach(() => { act(() => racine?.unmount()); page?.remove(); racine = page = null })

describe('Acheter maintenant', () => {
  it('ne modifie pas le panier et n’enregistre que cet article', async () => {
    localStorage.setItem('salut_panier', PANIER)
    await afficher(FicheProduit)
    await cliquer(bouton('[aria-label="Augmenter la quantité"]'))
    await cliquer(bouton('.ba-acheter'))
    expect(localStorage.getItem('salut_panier')).toBe(PANIER)
    expect(JSON.parse(sessionStorage.getItem('liko_achat_direct'))).toEqual([{ id: 'p1', mode: 'unite', quantite: 2 }])
    expect(faux.push).toEqual(['/commande?direct=1'])
  })

  it('« Acheter » est désactivé tant que la taille n’est pas choisie, avec le texte d’aide', async () => {
    faux.variantes = tailles()
    await afficher(FicheProduit)
    expect(bouton('.ba-acheter').disabled).toBe(true)
    expect(page.querySelector('.achat-aide').textContent).toContain('Choisis')
    await cliquer([...page.querySelectorAll('#choix-variante button')].find((b) => b.textContent.trim() === 'M'))
    expect(bouton('.ba-acheter').disabled).toBe(false)
    await cliquer(bouton('.ba-acheter'))
    expect(JSON.parse(sessionStorage.getItem('liko_achat_direct'))[0].variante_id).toBe('v-M')
  })

  it('plusieurs versions : « Acheter ces 3 articles », panier intact', async () => {
    faux.produit = produit({ multi_versions: true })
    faux.variantes = [{ id: 'a', produit_id: 'p1', modele: 'A26', disponible: true }, { id: 'b', produit_id: 'p1', modele: 'A56', disponible: true }]
    await afficher(FicheProduit)
    expect(bouton('.ba-acheter').disabled).toBe(true)
    await saisir('[aria-label="Quantité A26"]', '2')
    await saisir('[aria-label="Quantité A56"]', '1')
    expect(bouton('.ba-acheter').textContent).toContain('Acheter ces 3 articles')
    await cliquer(bouton('.ba-acheter'))
    expect(localStorage.getItem('salut_panier')).toBeNull()
    expect(JSON.parse(sessionStorage.getItem('liko_achat_direct'))).toEqual([
      { id: 'p1', mode: 'unite', quantite: 2, variante_id: 'a' }, { id: 'p1', mode: 'unite', quantite: 1, variante_id: 'b' },
    ])
  })
})

describe('Page commande', () => {
  it('après une commande directe, le panier est intact et seul l’article direct est envoyé', async () => {
    localStorage.setItem('salut_panier', PANIER)
    sessionStorage.setItem('liko_achat_direct', JSON.stringify([{ id: 'p1', mode: 'unite', quantite: 1 }]))
    window.history.replaceState(null, '', '/commande?direct=1')
    await afficher(PageCommande)
    expect(page.textContent).toContain('Achat direct de cet article · ton panier est gardé')
    await commander()
    expect(faux.rpc.find(([n]) => n === 'passer_commande')[1].p_lignes).toEqual([{ produit_id: 'p1', mode: 'unite', quantite: 1 }])
    expect(localStorage.getItem('salut_panier')).toBe(PANIER)
    expect(sessionStorage.getItem('liko_achat_direct')).toBeNull()
  })

  it('/commande?direct=1 sans commande directe renvoie vers le panier', async () => {
    localStorage.setItem('salut_panier', PANIER)
    window.history.replaceState(null, '', '/commande?direct=1')
    await afficher(PageCommande)
    expect(faux.replace).toEqual(['/panier'])
  })

  it('avec une avance : plus de case, le bouton n’est pas bloqué, et le paiement passe avant le lien de suivi', async () => {
    faux.produit = produit({ mode_paiement: 'avance', avance_unitaire: 3000 })
    localStorage.setItem('salut_panier', JSON.stringify([{ id: 'p1', mode: 'unite', quantite: 1 }]))
    await afficher(PageCommande)
    expect(page.querySelector('input[type=checkbox]')).toBeNull()
    expect(page.textContent).toContain('Bon à savoir :')
    expect(parTexte('button', 'Confirmer ma commande').disabled).toBe(false)
    await commander()
    expect(localStorage.getItem('salut_panier')).toBe('[]')
    const titres = [...page.querySelectorAll('h2')].map((h) => h.textContent)
    expect(titres[0]).toContain('Ton avance')
    expect(titres.indexOf('Ton lien de suivi')).toBeGreaterThan(0)

    await cliquer(page.querySelector('.ia-wa'))
    expect(faux.rpc.at(-1)).toEqual(['signaler_clic_whatsapp', { p_code: 'code-secret-de-suivi-123456', p_contexte: 'paiement', p_page: 'confirmation' }])
  })
})

describe('Clics WhatsApp sur la page de suivi', () => {
  const suivi = { numero: 7, statut: 'recue', created_at: '2026-12-31T08:00:00Z', montant_total: 10000, montant_avance_requis: 3000, montant_avance_recu: 0, lignes: [], etapes: [], rattachee: true, ile: 'Moheli' }

  it('envoie les bons paramètres, et le lien s’ouvre même si l’appel échoue', async () => {
    faux.suivi = suivi
    faux.rpcClic = 'echec'
    await afficher(PageSuivi)
    const liens = [page.querySelector('.ia-wa'), parTexte('a', "J'ai une question"), parTexte('a', 'Écris-nous sur WhatsApp')]
    for (const lien of liens) {
      expect(lien.getAttribute('href')).toContain('wa.me/2693334455')
      const clic = new MouseEvent('click', { bubbles: true, cancelable: true })
      let bloque = null
      const noter = (e) => { bloque = e.defaultPrevented; e.preventDefault() } // jsdom ne sait pas naviguer
      window.addEventListener('click', noter)
      await act(async () => { lien.dispatchEvent(clic) })
      window.removeEventListener('click', noter)
      expect(bloque).toBe(false)
    }
    expect(faux.rpc.filter(([n]) => n === 'signaler_clic_whatsapp').map(([, p]) => [p.p_contexte, p.p_page]))
      .toEqual([['paiement', 'suivi'], ['question', 'suivi'], ['retrait_article', 'suivi']])
    // Le bloc de paiement est en haut, avant l'état de la commande
    expect(page.querySelector('.sv-doree').compareDocumentPosition(page.querySelector('.sv-hero')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('Badge WhatsApp côté équipe', () => {
  const maintenant = new Date(2026, 11, 31, 12, 0).getTime()
  const commande = (patch) => ({ statut: 'recue', montant_avance_requis: 3000, montant_avance_recu: 0, whatsapp_nb_clics: 0, created_at: new Date(2026, 11, 31, 10, 0).toISOString(), ...patch })

  it('« A écrit » avec la date et le nombre de fois', () => {
    const c = commande({ whatsapp_nb_clics: 2, whatsapp_dernier_clic: new Date(2026, 11, 31, 10, 40).toISOString() })
    expect(etatClicWhatsapp(c, maintenant)).toEqual({ ton: 'vert', texte: 'A écrit sur WhatsApp · 31/12 à 10:40 (2 fois)' })
  })
  it('« N’a pas encore écrit » seulement après 1 heure, avance non reçue', () => {
    expect(etatClicWhatsapp(commande(), maintenant)).toEqual({ ton: 'orange', texte: 'N’a pas encore écrit sur WhatsApp' })
    expect(etatClicWhatsapp(commande({ created_at: new Date(2026, 11, 31, 11, 30).toISOString() }), maintenant)).toBeNull()
    expect(etatClicWhatsapp(commande({ montant_avance_recu: 3000 }), maintenant)).toBeNull()
    expect(etatClicWhatsapp(commande({ statut: 'annulee' }), maintenant)).toBeNull()
    expect(etatClicWhatsapp(commande({ montant_avance_requis: 0 }), maintenant)).toBeNull()
  })
  it('s’affiche dans la page', async () => {
    await afficher(() => createElement(BadgeWhatsApp, { commande: commande({ created_at: '2020-01-01T00:00:00Z' }) }))
    expect(page.textContent).toContain('N’a pas encore écrit sur WhatsApp')
  })
})
