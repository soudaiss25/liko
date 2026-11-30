import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import { transformWithOxc } from 'vite'

/* Les composants sont des fichiers .js qui contiennent du JSX (comme dans Next.js) :
   on les fait lire comme du JSX avant que Vite analyse leurs imports. */
const jsxDansLesJs = {
  name: 'jsx-dans-les-js',
  enforce: 'pre',
  async transform(code, id) {
    const chemin = id.split('?')[0]
    if (!/[\/](app|components)[\/].*\.js$/.test(chemin)) return null
    return transformWithOxc(code, chemin, { lang: 'jsx', jsx: { runtime: 'automatic' } })
  },
}

export default defineConfig({
  plugins: [jsxDansLesJs],
  resolve: {
    // "@/lib/cart" → <racine>/lib/cart (comme dans Next.js)
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.js'],
    coverage: {
      provider: 'v8',
      include: ['lib/**/*.js'],
      exclude: ['lib/supabase*.js', 'lib/garde.js', 'lib/config.js'],
    },
  },
})
