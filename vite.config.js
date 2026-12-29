import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // relative paths, so it works under /legxel/ on GitHub Pages
  plugins: [react()],
})
