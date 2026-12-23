/* ─────────── lib/compteInvite.js ───────────
   Créer son compte juste après une commande sans compte : seul le mot de passe est demandé,
   le prénom et le numéro viennent de la commande. Même parcours que /register (signUp puis /api/register),
   puis la commande est rattachée au compte.
*/

export const MOT_DE_PASSE_MIN = 8
export const MESSAGE_COMPTE_EXISTANT = 'Ce numéro a déjà un compte : connecte-toi pour retrouver ta commande'

/* « Saïd » → « said4821 » : le nom d'utilisateur est choisi d'office (le client se connecte avec son numéro) */
export function usernameDepuisPrenom(prenom, hasard = Math.random) {
  const base = String(prenom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]/g, '').replace(/^[0-9]+/, '').slice(0, 14)
  return `${base.length >= 2 ? base : 'client'}${String(Math.floor(hasard() * 10000)).padStart(4, '0')}`
}

const dejaPris = (data, error) => error
  ? error.code === 'user_already_exists' || error.code === 'phone_exists' || /already (registered|exists|been registered)/i.test(error.message || '')
  : !data?.session && data?.user?.identities?.length === 0

/* Renvoie { ok: true, rattachee } ou { ok: false, existe } ou { ok: false, message } */
export async function creerCompteInvite({ supabase, envoyer = fetch, telephone, prenom, nom, email, adresse, motDePasse, codeSuivi }) {
  const echec = { ok: false, message: 'Le compte n\u2019a pas pu être créé. Ta commande est bien enregistrée ; réessaie.' }
  try {
    // Un essai précédent a pu créer l'accès sans le profil : on reprend cette session au lieu de recommencer
    let { data: { session } } = await supabase.auth.getSession()
    const chiffres = (x) => String(x || '').replace(/\D/g, '')
    if (!session || chiffres(session.user?.phone) !== chiffres(telephone)) {
      const { data, error } = await supabase.auth.signUp({ phone: telephone, password: motDePasse })
      if (dejaPris(data, error)) return { ok: false, existe: true }
      if (error || !data?.session) return echec
      session = data.session
    }

    let res, corps
    for (let essai = 0; essai < 3; essai++) {
      res = await envoyer('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ prenom, nom: nom || '', username: usernameDepuisPrenom(prenom), email: email || '', adresse: adresse || '' }),
      })
      corps = await res.json().catch(() => ({}))
      if (res.status !== 409) break   // 409 = nom d'utilisateur pris : on en tire un autre
    }
    if (!res.ok || corps.error) return { ok: false, message: corps.error || echec.message }

    const { error: erreurRattache } = await supabase.rpc('rattacher_commandes', { p_codes: [codeSuivi] })
    return { ok: true, rattachee: !erreurRattache }
  } catch {
    return echec
  }
}
