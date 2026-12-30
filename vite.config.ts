import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import pacote from './package.json' with { type: 'json' };
import { arquivoUnico } from './scripts/arquivo-unico.ts';

export default defineConfig({
  plugins: [react(), arquivoUnico('causa-aberta.html', Object.keys(pacote.dependencies))],
  define: {
    __VERSAO__: JSON.stringify(pacote.version),
    __REPOSITORIO__: JSON.stringify(pacote.homepage),
  },
  build: { target: 'chrome123', cssCodeSplit: false, modulePreload: false },
});
