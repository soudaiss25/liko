import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import ChoixVariantes from '@/components/admin/ChoixVariantes'
import TableauConfigs from '@/components/admin/TableauConfigs'
import { combinaisonsConfigs } from '@/lib/configurations'

/* Le rendu ci-dessous a été enregistré AVANT la mission 22 : l'ancien formulaire ne doit pas bouger. */
const choix = { etat_produit: ['Neuf'], stockage: ['128 Go', '256 Go'], reseau: ['Avec carte SIM'], couleur: ['Noir'], taille: ['M'] }
const rien = () => {}

describe('Ancien formulaire (interrupteur décoché)', () => {
  it('les choix d’options sont les mêmes qu’avant la mission', () => {
    const html = renderToString(createElement(ChoixVariantes, {
      categorie: 'Tech', choix, onChoix: rien, techActives: ['etat_produit', 'stockage', 'reseau'], onActiver: rien, avis: '',
    }))
    expect(html).toMatchSnapshot()
    expect(html).not.toMatch(/Modèle|Autre type/)
  })
  it('le tableau des prix est le même qu’avant la mission', () => {
    const html = renderToString(createElement(TableauConfigs, {
      configs: combinaisonsConfigs(choix), reglages: {}, prixBase: '1000', onChange: rien, onReglages: rien,
    }))
    expect(html).toMatchSnapshot()
  })
})
