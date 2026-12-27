import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const server = { host: '0.0.0.0', allowedHosts: ['terminal.local'] }

export default defineConfig({
  plugins: [
    react(),
    {
      // Start the optional renderer download during the catalogue load.
      // The opening module knows which renderer this browser prefers.
      name: 'early-mapping',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(_, ctx) {
          const chunks = Object.values(ctx.bundle ?? {})
          const map = chunks.find((file) => file.type === 'chunk' && file.name === 'maplibre')
          const opening = chunks.find((file) => file.type === 'chunk' && file.name === 'opening')
          if (!map || !opening) return
          return [
            {
              tag: 'script',
              attrs: {
                type: 'module',
                async: true,
                src: '/' + opening.fileName,
                crossorigin: '',
                'data-webgl': '/' + map.fileName,
              },
              injectTo: 'head-prepend',
            },
          ]
        },
      },
    },
    {
      // Changing a filter updates the URL. Chromium can revalidate the
      // favicon for each change, even during a drag with the same page.
      name: 'local-brand',
      transformIndexHtml(html) {
        const image = readFileSync(resolve(import.meta.dirname, 'public/marca.webp'))
        return html.replace(
          'href="/marca.webp"',
          'href="data:image/webp;base64,' + image.toString('base64') + '"',
        )
      },
    },
  ],
  server,
  preview: server,
  build: {
    target: 'es2022',
    license: { fileName: 'licenses.md' },
    // MapLibre includes its style parser and a worker. It loads independently of the tables.
    rollupOptions: {
      output: {
        // Shared CommonJS helpers must stay reachable if the optional engine fails.
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id.endsWith('/src/lib/opening.ts')) return 'opening'
          if (id.includes('maplibre-gl/')) return 'maplibre'
        },
      },
    },
  },
})
