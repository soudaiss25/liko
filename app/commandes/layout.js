import { NOM_BOUTIQUE } from '@/lib/config'

export const metadata = { title: `Mes commandes — ${NOM_BOUTIQUE}`, robots: { index: false, follow: false } }

export default function Layout({ children }) {
  return children
}
