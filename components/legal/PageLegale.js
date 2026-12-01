/* ─────────── components/legal/PageLegale.js ───────────
   Cadre commun des pages légales (conditions de vente, retours, mentions légales, confidentialité)
   et le repère rouge « À COMPLÉTER » pour tout ce que le site ne peut pas connaître.

   <PageLegale titre="Retours">…</PageLegale>
   <AFaire>nom de l'entreprise</AFaire>   →   [À COMPLÉTER : nom de l'entreprise]  (en rouge)
*/

import Header from '@/components/Header'
import Footer from '@/components/Footer'
import BarreNavMobile from '@/components/BarreNavMobile'
import { C } from '@/lib/theme'

export function AFaire({ children }) {
  return <strong style={{ color: C.clay }}>[À COMPLÉTER : {children}]</strong>
}

export default function PageLegale({ titre, children, brouillon = true }) {
  return (
    <div className="pl-app">
      <style>{css}</style>
      <Header />
      <main className="pl-page">
        <h1>{titre}</h1>
        {brouillon && (
          <p className="pl-brouillon">
            Version provisoire : ce texte doit être relu et validé avant la mise en ligne.
            Les passages <AFaire>à remplir</AFaire> sont des informations que le site ne connaît pas.
          </p>
        )}
        {children}
      </main>
      <Footer />
      <BarreNavMobile />
    </div>
  )
}

const css = `
  .pl-app { background: ${C.bgGrey}; min-height: 100vh; color: ${C.inkDeep}; font-family: var(--font-jakarta), system-ui, sans-serif; padding-bottom: 72px; }
  .pl-page { max-width: 760px; margin: 0 auto; padding: 24px 16px 48px; line-height: 1.65; font-size: 16px; }
  .pl-page h1 { font-size: 28px; font-weight: 800; margin: 0 0 16px; }
  .pl-page h2 { font-size: 20px; font-weight: 800; margin: 32px 0 8px; }
  .pl-page p, .pl-page li { margin: 0 0 12px; }
  .pl-page ul { padding-left: 20px; margin: 0 0 12px; }
  .pl-page a { color: ${C.ink}; font-weight: 700; }
  .pl-brouillon { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 8px; padding: 12px 16px; font-size: 14px; color: ${C.inkSoft}; }
  @media (min-width: 1000px) { .pl-app { padding-bottom: 0; } }
`
