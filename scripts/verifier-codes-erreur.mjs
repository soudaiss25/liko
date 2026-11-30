/* ─────────── scripts/verifier-codes-erreur.mjs ───────────
   Cohérence base ↔ interface : chaque code d'erreur que la base peut renvoyer doit avoir un
   message en français pour l'utilisateur.

   1. Extrait tous les codes  raise exception 'CODE'  (ou 'CODE:%' / 'CODE: …') des fichiers
      supabase/migrations/*.sql  (la partie avant le « : » éventuel).
   2. Vérifie que CHAQUE code apparaît dans lib/commandes.js ou lib/envois.js
      (là où les codes sont traduits en phrases).
   Échoue (code 1) en listant les codes sans message.

   Utilisation :  node scripts/verifier-codes-erreur.mjs
*/

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/* Les codes d'une liste de fichiers SQL → { CODE: [fichiers] } */
export function codesDeLaBase(dossierSql) {
  const codes = new Map()
  if (!fs.existsSync(dossierSql)) return codes
  for (const fichier of fs.readdirSync(dossierSql).filter((f) => /\.sql$/i.test(f)).sort()) {
    const sql = fs.readFileSync(path.join(dossierSql, fichier), 'utf8')
    for (const m of sql.matchAll(/raise\s+exception\s+'([A-Z][A-Z0-9_]*)/gi)) {
      const code = m[1].toUpperCase()
      if (code !== m[1]) continue // un message en minuscules n'est pas un code
      codes.set(code, [...new Set([...(codes.get(code) || []), fichier])])
    }
  }
  return codes
}

/* Les codes qui n'ont aucun message dans les fichiers de traduction */
export function codesSansMessage(codes, fichiersMessages) {
  const texte = fichiersMessages
    .filter((f) => fs.existsSync(f))
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n')
  return [...codes.entries()]
    .filter(([code]) => !new RegExp(`\\b${code}\\b`).test(texte))
    .map(([code, fichiers]) => ({ code, fichiers }))
}

const lance = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (lance) {
  const codes = codesDeLaBase(path.resolve('supabase/migrations'))
  const manquants = codesSansMessage(codes, [path.resolve('lib/commandes.js'), path.resolve('lib/envois.js')])
  if (manquants.length > 0) {
    console.error(`${manquants.length} code(s) d'erreur de la base sans message en français :\n`)
    manquants.forEach(({ code, fichiers }) => console.error(`  - ${code}  (vu dans ${fichiers.join(', ')})`))
    console.error('\nAjoute-les dans MESSAGES de lib/commandes.js ou lib/envois.js.')
    process.exit(1)
  }
  console.log(`${codes.size} code(s) d'erreur de la base, tous traduits (lib/commandes.js, lib/envois.js).`)
}
