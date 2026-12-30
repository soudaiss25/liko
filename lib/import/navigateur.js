/* ─────────── lib/import/navigateur.js ───────────
   Ce qui a besoin du navigateur : découper un PDF en images de pages, découper les photos
   d'une page, et appeler la route de lecture.
*/

import { compresserImage } from '@/lib/photos'

export const TAILLE_FICHIERS_MAX = 60 * 1024 * 1024
export const PAGES_MAX = 200
const LARGEUR_PAGE = 1600
const POIDS_PAGE_MAX = 4 * 1024 * 1024

export const estPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
export const estImage = (f) => /^image\/(jpeg|png|webp)$/.test(f.type)

const versJpeg = (canvas, qualite) =>
  new Promise((ok, non) => canvas.toBlob((b) => (b ? ok(b) : non(new Error('Image impossible'))), 'image/jpeg', qualite))

/* Toujours sous les 4 Mo acceptés par le serveur */
async function jpegLeger(canvas) {
  for (const qualite of [0.85, 0.7, 0.55]) {
    const blob = await versJpeg(canvas, qualite)
    if (blob.size <= POIDS_PAGE_MAX) return blob
  }
  return versJpeg(canvas, 0.4)
}

function toile(largeur, hauteur) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(largeur))
  canvas.height = Math.max(1, Math.round(hauteur))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  return { canvas, ctx }
}

/* Un PDF, ou une ou plusieurs photos (une photo = une page) → { nbPages, rendre(n), fermer() } */
export async function ouvrirSource(fichiers) {
  if (estPdf(fichiers[0])) {
    // Version « legacy » : elle marche aussi sur les iPhone qui ne sont pas à jour
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString()
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichiers[0].arrayBuffer()), useWasm: false }).promise
    return {
      nbPages: doc.numPages,
      async rendre(n) {
        const page = await doc.getPage(n)
        const vue = page.getViewport({ scale: LARGEUR_PAGE / page.getViewport({ scale: 1 }).width })
        const { canvas, ctx } = toile(vue.width, vue.height)
        await page.render({ canvas, canvasContext: ctx, viewport: vue }).promise
        const blob = await jpegLeger(canvas)
        page.cleanup()
        canvas.width = 0 // rend la mémoire tout de suite (important sur téléphone)
        return blob
      },
      fermer: () => doc.loadingTask?.destroy(),
    }
  }
  return {
    nbPages: fichiers.length,
    async rendre(n) {
      const image = await createImageBitmap(fichiers[n - 1])
      const ratio = Math.min(1, LARGEUR_PAGE / image.width)
      const { canvas, ctx } = toile(image.width * ratio, image.height * ratio)
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      image.close?.()
      return jpegLeger(canvas)
    },
    fermer: () => {},
  }
}

/* Juste le nombre de pages, dès que le fichier est choisi */
export async function compterPages(fichiers) {
  if (!estPdf(fichiers[0])) return fichiers.length
  const source = await ouvrirSource(fichiers)
  source.fermer()
  return source.nbPages
}

/* La photo contenue dans un cadre (fractions de 0 à 1 de la page), compressée comme les autres photos */
export async function decouper(page, cadre) {
  const image = await createImageBitmap(page)
  const x = Math.round(cadre.x0 * image.width)
  const y = Math.round(cadre.y0 * image.height)
  const l = Math.round((cadre.x1 - cadre.x0) * image.width)
  const h = Math.round((cadre.y1 - cadre.y0) * image.height)
  if (l < 20 || h < 20) { image.close?.(); return null }
  const { canvas, ctx } = toile(l, h)
  ctx.drawImage(image, x, y, l, h, 0, 0, l, h)
  image.close?.()
  return compresserImage(await versJpeg(canvas, 0.92))
}

export async function appelerRoute(supabase, image, action = '') {
  const { data: { session } = {} } = await supabase.auth.getSession()
  let res
  try {
    res = await fetch(`/api/import-catalogue${action ? `?action=${action}` : ''}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session?.access_token || ''}`, 'Content-Type': image.type },
      body: image,
    })
  } catch {
    return { ok: false, code: 'RESEAU' }
  }
  const donnees = await res.json().catch(() => null)
  if (res.ok && donnees) return { ok: true, donnees }
  // Sans réponse lisible : le serveur a été coupé (trop long) ou a refusé le poids
  return { ok: false, code: donnees?.code || (res.status === 413 ? 'IMAGE_TROP_GROSSE' : res.status >= 500 ? 'DELAI' : 'ERREUR') }
}
