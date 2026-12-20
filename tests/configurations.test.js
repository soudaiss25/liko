import { describe, it, expect } from 'vitest'
import {
  combinaisonsConfigs, planConfigs, libelleConfig, libelleCourt, prixConfig, prixMinimum, prixCatalogue, aPrixPropres,
  optionsDuProduit, valeurPossible, prixDepartValeur, nettoyerChoix, configChoisie, choixInitial,
  appliquerSupplement, memePrixPourTous, cleConfig, optionsTechParDefaut, prixBarreConfig, preparerPrix, choixDepuisFicheTelephone, prixSelonChoix, completerChoix,
} from '@/lib/configurations'
import {
  enEuros, enDollars, ligneDevises, pourcentageReduction, prixBarreValide, KMF_PAR_EUR,
} from '@/lib/devises'
import { libelleVariante } from '@/lib/produit'

const iphone = { id: 'p1', prix_detail: 300000, prix_barre: null }
const base = { produit_id: 'p1', taille: null, disponible: true, prix_barre: null }
const V = [
  { ...base, id: 'a', stockage: '128 Go', reseau: 'Avec carte SIM', etat_produit: 'Reconditionné', couleur: 'Noir', prix: 300000 },
  { ...base, id: 'b', stockage: '256 Go', reseau: 'Avec carte SIM', etat_produit: 'Reconditionné', couleur: 'Noir', prix: 380000 },
  { ...base, id: 'c', stockage: '128 Go', reseau: 'Wi-Fi uniquement', etat_produit: 'Neuf', couleur: 'Blanc', prix: 450000 },
  { ...base, id: 'd', stockage: '256 Go', reseau: 'Avec carte SIM', etat_produit: 'Neuf', couleur: 'Blanc', prix: null, disponible: false },
]

describe('combinaisons à plusieurs options', () => {
  it('multiplie toutes les options choisies', () => {
    const c = combinaisonsConfigs({ stockage: ['128 Go', '256 Go'], reseau: ['Avec carte SIM', 'Wi-Fi uniquement'], couleur: ['Noir'] })
    expect(c).toHaveLength(4)
    expect(c[0]).toEqual({ etat_produit: null, stockage: '128 Go', reseau: 'Avec carte SIM', couleur: 'Noir', taille: null })
  })
  it('ignore les doublons, les vides et les options sans choix', () => {
    expect(combinaisonsConfigs({ stockage: ['128 Go', ' 128 go ', ''], couleur: [] })).toHaveLength(1)
    expect(combinaisonsConfigs({})).toEqual([])
  })
  it('reste compatible avec taille × couleur', () => {
    expect(combinaisonsConfigs({ taille: ['S', 'M'], couleur: ['Noir', 'Blanc'] })).toHaveLength(4)
  })
  it('plan : n\u2019ajoute que les manquantes, retire les autres, réactive les re-choisies', () => {
    const existantes = [{ ...V[0] }, { ...V[3], disponible: false }]
    const voulues = combinaisonsConfigs({ etat_produit: ['Reconditionné', 'Neuf'], stockage: ['128 Go', '256 Go'], reseau: ['Avec carte SIM'], couleur: ['Noir', 'Blanc'] })
    const plan = planConfigs(existantes, voulues, { stockage: ['128 Go'], reseau: ['Avec carte SIM'], etat_produit: ['Reconditionné'], couleur: ['Noir'] })
    expect(plan.aAjouter).toHaveLength(voulues.length - 2)   // « a » et « d » existent déjà
    expect(plan.aRetirer).toEqual([])
    expect(plan.aReactiver.map((v) => v.id)).toEqual(['d']) // 256 Go et Neuf viennent d'être re-choisis
    const sans = planConfigs([{ ...V[0] }, { ...V[2] }], voulues, {})
    expect(sans.aRetirer.map((v) => v.id)).toEqual(['c'])
  })
  it('une configuration indisponible à la main reste indisponible si les choix n\u2019ont pas bougé', () => {
    const existantes = [{ ...V[0], disponible: false }]
    const voulues = combinaisonsConfigs({ stockage: ['128 Go'], reseau: ['Avec carte SIM'], etat_produit: ['Reconditionné'], couleur: ['Noir'] })
    const initiales = { stockage: ['128 Go'], reseau: ['Avec carte SIM'], etat_produit: ['Reconditionné'], couleur: ['Noir'] }
    expect(planConfigs(existantes, voulues, initiales).aReactiver).toEqual([])
    expect(planConfigs(existantes, voulues, { ...initiales, couleur: [] }).aReactiver).toHaveLength(1)
  })
})

describe('libellés', () => {
  it('libellé complet d\u2019une configuration', () => {
    expect(libelleConfig(V[0])).toBe('128 Go · Avec carte SIM · Reconditionné · Noir')
    expect(libelleConfig({ taille: 'M', couleur: 'Noir' })).toBe('Taille M · Noir')
    expect(libelleVariante(V[1])).toBe('256 Go · Avec carte SIM · Reconditionné · Noir')
    expect(libelleVariante({ taille: 'M', couleur: 'Noir' })).toBe('Taille M · Noir')
  })
  it('libellé court du bouton', () => {
    expect(libelleCourt({ stockage: '256 Go', reseau: 'Avec carte SIM', couleur: 'Noir' })).toBe('256 Go · SIM · Noir')
    expect(libelleCourt({ reseau: 'Wi-Fi uniquement' })).toBe('Wi-Fi')
  })
  it('options affichées d\u2019office pour téléphones, tablettes, ordinateurs', () => {
    expect(optionsTechParDefaut('Tech', 'Téléphones')).toBe(true)
    expect(optionsTechParDefaut('Tech', 'Ordinateurs')).toBe(true)
    expect(optionsTechParDefaut('Vêtements', 'Robes')).toBe(false)
  })
})

describe('prix', () => {
  it('prix propre, sinon prix du produit', () => {
    expect(prixConfig(V[1], iphone)).toBe(380000)
    expect(prixConfig({ prix: null }, iphone)).toBe(300000)
  })
  it('prix minimum des configurations disponibles', () => {
    expect(prixMinimum(iphone, V)).toBe(300000)       // « d » est indisponible : ignorée
    expect(prixMinimum(iphone, [])).toBe(300000)
    expect(prixMinimum({ prix_detail: 100 }, [{ ...V[0], prix: null, disponible: true }])).toBe(100)
  })
  it('carte du catalogue : « dès » seulement si les prix diffèrent', () => {
    expect(prixCatalogue(iphone, V)).toEqual({ prix: 300000, des: true })
    expect(prixCatalogue(iphone, [{ ...V[0], prix: 300000 }, { ...V[1], prix: 300000 }])).toEqual({ prix: 300000, des: false })
    expect(prixCatalogue(iphone, [])).toEqual({ prix: 300000, des: false })
  })
  it('pas de prix par lot quand une configuration a son prix', () => {
    expect(aPrixPropres(V)).toBe(true)
    expect(aPrixPropres([{ prix: null }])).toBe(false)
  })
  it('prix barré : celui de la configuration, sinon celui du produit', () => {
    expect(prixBarreConfig({ prix_barre: 400000 }, { prix_barre: 500000 })).toBe(400000)
    expect(prixBarreConfig({ prix_barre: null }, { prix_barre: 500000 })).toBe(500000)
    expect(prixBarreConfig({}, {})).toBeNull()
  })
})

describe('choix du client : options grisées', () => {
  it('liste les valeurs de chaque option dans l\u2019ordre habituel', () => {
    const o = optionsDuProduit(V)
    expect(o.stockage).toEqual(['128 Go', '256 Go'])
    expect(o.etat_produit).toEqual(['Neuf', 'Reconditionné'])
    expect(o.reseau).toEqual(['Avec carte SIM', 'Wi-Fi uniquement'])
  })
  it('grise ce qui n\u2019existe pas avec les choix déjà faits', () => {
    expect(valeurPossible(V, { etat_produit: 'Reconditionné' }, 'reseau', 'Wi-Fi uniquement')).toBe(false)
    expect(valeurPossible(V, { etat_produit: 'Neuf' }, 'reseau', 'Wi-Fi uniquement')).toBe(true)
    expect(valeurPossible(V, { etat_produit: 'Neuf', reseau: 'Avec carte SIM' }, 'stockage', '256 Go')).toBe(false) // « d » indisponible
  })
  it('prix de départ de chaque choix', () => {
    expect(prixDepartValeur(V, iphone, {}, 'stockage', '256 Go')).toBe(380000)
    expect(prixDepartValeur(V, iphone, { etat_produit: 'Neuf' }, 'stockage', '256 Go')).toBeNull()
  })
  it('retire un choix devenu impossible', () => {
    const r = nettoyerChoix(V, { etat_produit: 'Neuf', reseau: 'Avec carte SIM', stockage: '128 Go' })
    expect(r.choix).toEqual({ etat_produit: 'Neuf', stockage: '128 Go' })
    expect(r.retires).toEqual([{ cle: 'reseau', valeur: 'Avec carte SIM' }])
  })
  it('trouve la configuration choisie seulement quand tout est choisi', () => {
    expect(configChoisie(V, { etat_produit: 'Reconditionné', stockage: '256 Go' })).toBeUndefined()
    expect(configChoisie(V, { etat_produit: 'Reconditionné', stockage: '256 Go', reseau: 'Avec carte SIM', couleur: 'Noir' })?.id).toBe('b')
  })
  it('présélectionne ce qui est imposé', () => {
    expect(choixInitial([V[0]])).toEqual({ etat_produit: 'Reconditionné', stockage: '128 Go', reseau: 'Avec carte SIM', couleur: 'Noir' })
  })
})

describe('remplissage rapide', () => {
  it('même prix pour toutes et supplément par option', () => {
    expect(memePrixPourTous(V, 300000)[cleConfig(V[0])]).toBe('300000')
    const p = appliquerSupplement({}, V, 'stockage', '256 Go', 300000, 80000)
    expect(p[cleConfig(V[1])]).toBe('380000')
    expect(p[cleConfig(V[0])]).toBeUndefined()
  })
})

describe('devises', () => {
  const t = { EUR: KMF_PAR_EUR, USD: 440 }
  it('convertit et arrondit à l\u2019unité', () => {
    expect(enEuros(300000, t)).toBe(610)
    expect(enDollars(300000, t)).toBe(682)
    expect(enEuros(0, t)).toBeNull()
    expect(enDollars(1000, { EUR: KMF_PAR_EUR, USD: null })).toBeNull()
  })
  it('ligne « ≈ 610 € · ≈ 682 $ »', () => {
    expect(ligneDevises(300000, t)).toBe('≈ 610 € · ≈ 682 $')
    expect(ligneDevises(300000, { EUR: KMF_PAR_EUR, USD: null })).toBe('≈ 610 €')
  })
})

describe('prix barré', () => {
  it('pourcentage arrondi à l\u2019entier', () => {
    expect(pourcentageReduction(350000, 300000)).toBe(14)
    expect(pourcentageReduction(300000, 300000)).toBe(0)
    expect(pourcentageReduction(200000, 300000)).toBe(0)
  })
  it('refusé s\u2019il n\u2019est pas plus élevé que le prix de vente', () => {
    expect(prixBarreValide(350000, 300000)).toBe(true)
    expect(prixBarreValide(300000, 300000)).toBe(false)
    expect(prixBarreValide(100, 300000)).toBe(false)
    expect(prixBarreValide('', 300000)).toBe(true)
  })
})

describe('enregistrement', () => {
  it('sans prix propre : le prix du produit reste la base', () => {
    expect(preparerPrix([{ prix: '', disponible: true }], 300000)).toEqual({ prixDetail: 300000, prix: [null] })
  })
  it('avec des prix propres : les vides prennent la base, le produit prend le plus bas prix disponible', () => {
    const r = preparerPrix([{ prix: 250000, disponible: true }, { prix: '', disponible: true }, { prix: 200000, disponible: false }], 300000)
    expect(r).toEqual({ prixDetail: 250000, prix: [250000, 300000, 200000] })
  })
  it('pré-coche l\u2019état et le réseau d\u2019après l\u2019ancienne fiche téléphone', () => {
    expect(choixDepuisFicheTelephone({ etat: 'neuf', sim: 'Wi-Fi uniquement (pas de SIM)' })).toEqual({ etat_produit: ['Neuf'], reseau: ['Wi-Fi uniquement'] })
    expect(choixDepuisFicheTelephone({ etat: '', sim: 'Accepte une carte SIM' })).toEqual({ reseau: ['Avec carte SIM'] })
    expect(choixDepuisFicheTelephone({})).toEqual({})
  })
})

describe('fiche client : prix selon les choix', () => {
  it('prix de départ, puis prix exact une fois tout choisi', () => {
    expect(prixSelonChoix(V, iphone, {})).toMatchObject({ prix: 300000, des: true, variante: null })
    const exact = prixSelonChoix(V, iphone, { etat_produit: 'Reconditionné', stockage: '256 Go', reseau: 'Avec carte SIM', couleur: 'Noir' })
    expect(exact).toMatchObject({ prix: 380000, des: false })
    expect(exact.variante.id).toBe('b')
  })
  it('affiche le prix barré de la configuration, seulement s\u2019il est plus élevé', () => {
    const avec = [{ ...V[0], prix_barre: 350000 }]
    expect(prixSelonChoix(avec, iphone, {}).barre).toBe(350000)
    expect(prixSelonChoix([{ ...V[0], prix_barre: 200000 }], iphone, {}).barre).toBeNull()
  })
  it('le choix qu\u2019on vient de faire gagne en cas de conflit', () => {
    const r = nettoyerChoix(V, { etat_produit: 'Reconditionné', reseau: 'Wi-Fi uniquement' }, 'reseau')
    expect(r.choix).toEqual({ reseau: 'Wi-Fi uniquement' })
    expect(r.retires).toEqual([{ cle: 'etat_produit', valeur: 'Reconditionné' }])
  })
})

describe('choix imposés', () => {
  it('choisit d\u2019office ce qui n\u2019a plus qu\u2019une possibilité', () => {
    expect(completerChoix(V, { etat_produit: 'Reconditionné', stockage: '256 Go' }))
      .toEqual({ etat_produit: 'Reconditionné', stockage: '256 Go', reseau: 'Avec carte SIM', couleur: 'Noir' })
    // « Neuf » : la configuration « d » est indisponible, il ne reste que « c » → tout le reste est imposé
    expect(completerChoix(V, { etat_produit: 'Neuf' })).toEqual({ etat_produit: 'Neuf', stockage: '128 Go', reseau: 'Wi-Fi uniquement', couleur: 'Blanc' })
    // Plusieurs possibilités : rien n'est ajouté
    expect(completerChoix(V, { stockage: '128 Go' })).toEqual({ stockage: '128 Go' })
  })
})
