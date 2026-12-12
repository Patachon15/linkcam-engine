// LinkCam engine — configuration de construction (GitHub Pages).
// La copie du runtime WASM de LiteRT reprend le principe du vite.config.ts d'InstaDarts.
import { cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const wasmDir = fileURLToPath(new URL('./node_modules/@litertjs/core/wasm/', import.meta.url));

function litertWasm(): Plugin {
  return {
    name: 'litert-wasm',
    configureServer(server) {
      // En développement, /wasm/ est servi depuis node_modules.
      server.middlewares.use('/wasm', (req, res, next) => {
        const name = (req.url ?? '').split('?')[0]?.replace(/^\//, '');
        if (!name || name.includes('..')) return next();
        import('node:fs').then(({ existsSync, createReadStream }) => {
          const file = wasmDir + name;
          if (!existsSync(file)) return next();
          res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript');
          createReadStream(file).pipe(res);
        });
      });
    },
    closeBundle() {
      cpSync(wasmDir, fileURLToPath(new URL('./dist/wasm/', import.meta.url)), { recursive: true });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [litertWasm()],
  build: { outDir: 'dist', target: 'es2022' },
});
