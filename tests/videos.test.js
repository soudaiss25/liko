import { describe, it, expect } from 'vitest'
import {
  analyserLienVideo, siteDuLien, erreurFichierVideo, cheminVideoDepuisUrl, estFichierVideo,
  MAX_OCTETS_VIDEO,
} from '@/lib/videos'

describe('liens vidéo', () => {
  it('accepte TikTok, YouTube et Instagram (https)', () => {
    expect(analyserLienVideo('https://www.tiktok.com/@boutique/video/123')).toMatchObject({ ok: true, site: 'TikTok' })
    expect(analyserLienVideo('https://vm.tiktok.com/ZMabc/')).toMatchObject({ ok: true, site: 'TikTok' })
    expect(analyserLienVideo(' https://youtu.be/abc123 ')).toMatchObject({ ok: true, site: 'YouTube' })
    expect(analyserLienVideo('https://m.youtube.com/watch?v=abc')).toMatchObject({ ok: true, site: 'YouTube' })
    expect(analyserLienVideo('https://www.instagram.com/reel/abc/')).toMatchObject({ ok: true, site: 'Instagram' })
  })
  it('refuse les autres sites, http, les faux sous-domaines et les textes qui ne sont pas des liens', () => {
    expect(analyserLienVideo('https://exemple.com/video').ok).toBe(false)
    expect(analyserLienVideo('http://www.tiktok.com/video/1').ok).toBe(false)
    expect(analyserLienVideo('https://tiktok.com.pirate.fr/video').ok).toBe(false)
    expect(analyserLienVideo('https://pirate.fr/tiktok.com').ok).toBe(false)
    expect(analyserLienVideo('https://faux-tiktok.com/video').ok).toBe(false)
    expect(analyserLienVideo('javascript:alert(1)').ok).toBe(false)
    expect(analyserLienVideo('bonjour').ok).toBe(false)
    expect(analyserLienVideo('').ok).toBe(false)
    expect(siteDuLien('https://evil.com@tiktok.com/x')).toBe('TikTok') // le vrai site est celui après l'arobase
  })
})

describe('fichiers vidéo', () => {
  it('refuse un mauvais format ou un fichier trop lourd, avec un message en français', () => {
    expect(erreurFichierVideo({ type: 'video/mp4', size: 5_000_000 })).toBeNull()
    expect(erreurFichierVideo({ type: 'video/webm', size: MAX_OCTETS_VIDEO })).toBeNull()
    expect(erreurFichierVideo({ type: 'video/quicktime', size: 1000 })).toBeNull()
    expect(erreurFichierVideo({ type: 'video/mp4', size: MAX_OCTETS_VIDEO + 1 })).toMatch(/20 Mo maximum/)
    expect(erreurFichierVideo({ type: 'video/avi', size: 1000 })).toMatch(/Format non accepté/)
    expect(erreurFichierVideo(null)).toMatch(/Aucune vidéo/)
  })
  it('reconnaît nos fichiers du stockage et les liens externes', () => {
    const fichier = 'https://abc.supabase.co/storage/v1/object/public/videos/id-produit/xyz.mp4'
    expect(cheminVideoDepuisUrl(fichier)).toBe('id-produit/xyz.mp4')
    expect(estFichierVideo(fichier)).toBe(true)
    expect(estFichierVideo('https://www.tiktok.com/@a/video/1')).toBe(false)
  })
})
