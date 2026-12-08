import { defineConfig, normalizePath } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { createRequire } from 'node:module'
import { env } from 'node:process'

const require = createRequire(import.meta.url)
const ocrModels = ['chi_sim', 'chi_tra', 'eng']

export default defineConfig({
  plugins: [
    vue(),
    viteStaticCopy({
      targets: ocrModels.map(code => ({
        src: normalizePath(require.resolve(`@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`)),
        dest: 'assets/ocr-models',
      })),
    }),
  ],
  server: {
    host: '127.0.0.1',
    port: Number(env.LEE_TOOLBOX_WEB_PORT || 5173),
    strictPort: true,
    proxy: { '/api': { target: `http://127.0.0.1:${env.LEE_TOOLBOX_API_PORT || 8000}`, changeOrigin: false } },
  },
  build: { outDir: 'dist' },
})
