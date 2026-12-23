'use client'

/* L'encadré facultatif de l'écran de confirmation : créer son compte avec un seul champ. */

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { creerCompteInvite, MOT_DE_PASSE_MIN, MESSAGE_COMPTE_EXISTANT } from '@/lib/compteInvite'
import { telephoneLisible } from '@/lib/livraison'
import { C } from '@/lib/theme'

export default function CreerCompte({ telephone, prenom, nom, email, adresse, codeSuivi }) {
  const [motDePasse, setMotDePasse] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [resultat, setResultat] = useState(null)

  const creer = async (e) => {
    e.preventDefault()
    if (envoi) return
    if (motDePasse.length < MOT_DE_PASSE_MIN) { setResultat({ ok: false, message: `Le mot de passe doit faire au moins ${MOT_DE_PASSE_MIN} caractères.` }); return }
    setEnvoi(true)
    setResultat(null)
    setResultat(await creerCompteInvite({ supabase: createClient(), telephone, prenom, nom, email, adresse, motDePasse, codeSuivi }))
    setEnvoi(false)
  }

  return (
    <section className="cc" aria-labelledby="cc-titre">
      <style href="commande-creer-compte" precedence="default">{css}</style>
      {resultat?.ok ? (
        <p className="cc-ok" role="status">
          Ton compte est créé. Tu te connecteras avec le {telephoneLisible(telephone)} et ton mot de passe.
          {!resultat.rattachee && ' Ouvre ton lien de suivi pour ajouter cette commande à ton compte.'}
        </p>
      ) : (
        <form onSubmit={creer} noValidate>
          <h2 id="cc-titre">Facultatif : crée ton compte</h2>
          <label htmlFor="cc-mdp">Mot de passe ({MOT_DE_PASSE_MIN} caractères minimum)</label>
          <input id="cc-mdp" type="password" autoComplete="new-password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
          {resultat?.existe && (
            <p className="cc-erreur" role="alert">{MESSAGE_COMPTE_EXISTANT}. <a href={`/login?suite=/suivi/${codeSuivi}`}>Me connecter</a></p>
          )}
          {resultat?.message && <p className="cc-erreur" role="alert">{resultat.message}</p>}
          <button type="submit" disabled={envoi}>{envoi ? 'Création…' : 'Créer mon compte'}</button>
          <p className="cc-aide">Tu peux ignorer cette étape : ta commande est déjà enregistrée.</p>
        </form>
      )}
    </section>
  )
}

const css = `
  .cc { border: 2px dashed ${C.line}; border-radius: 12px; padding: 16px; text-align: left; margin: 0 0 16px; background: ${C.white}; }
  .cc h2 { font-size: 17px; font-weight: 800; margin: 0 0 10px; color: ${C.inkDeep}; }
  .cc label { display: block; font-size: 14px; font-weight: 600; margin-bottom: 6px; }
  .cc input { display: block; width: 100%; min-height: 48px; padding: 0 12px; border: 1px solid ${C.line}; border-radius: 8px; font-size: 16px; font-family: inherit; box-sizing: border-box; }
  .cc button { display: block; width: 100%; min-height: 48px; margin-top: 10px; border: 2px solid ${C.ink}; border-radius: 8px; background: ${C.white}; color: ${C.ink}; font-family: inherit; font-size: 16px; font-weight: 800; cursor: pointer; }
  .cc-aide { font-size: 13px; color: ${C.inkSoft}; margin: 8px 0 0; line-height: 1.4; }
  .cc-erreur { font-size: 14px; font-weight: 600; color: ${C.clay}; margin: 8px 0 0; line-height: 1.4; }
  .cc-erreur a { color: ${C.ink}; text-decoration: underline; display: inline-block; padding: 6px 0; }
  .cc-ok { margin: 0; font-size: 15px; font-weight: 700; color: #2c6e4d; line-height: 1.45; }
`
