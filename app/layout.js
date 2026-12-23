import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { urlDuSite } from "@/lib/site";
import { NOM_BOUTIQUE } from "@/lib/config"
import { TEXTE_GLOBAL } from "@/lib/paiement"
import { C } from "@/lib/theme"
import SynchroPanier from "@/components/SynchroPanier";

// Chargée UNE seule fois pour tout le site (pas de clignotement du texte)
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata = {
  metadataBase: new URL(urlDuSite()),
  openGraph: { siteName: NOM_BOUTIQUE, locale: "fr_FR", type: "website", images: [{ url: "/logo.png" }] },
  title: `${NOM_BOUTIQUE} — La marketplace des Comores`,
  description:
    `Des produits venus de Chine, livrés sur les 3 îles des Comores. ${TEXTE_GLOBAL}.`,
  icons: { icon: "/logo.png" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <div role="note" style={{ background: C.sand, color: C.inkDeep, fontSize: 13, textAlign: "center", padding: "6px 12px", borderBottom: `1px solid ${C.line}` }}>
          Site en phase de test
        </div>
        {children}
        <SynchroPanier />
      </body>
    </html>
  );
}
