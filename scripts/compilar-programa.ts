import { readFile, rm, writeFile } from 'node:fs/promises';
import { build, type BuildOptions } from 'esbuild';

/** Compila o processo principal e a ponte para `dist-programa/`, com tudo embutido. */

const DESTINO = 'dist-programa';
const comum: BuildOptions = {
  bundle: true,
  platform: 'node',
  target: 'node24',
  external: ['electron'],
  charset: 'utf8',
};

await rm(DESTINO, { recursive: true, force: true });
const { metafile } = await build({
  ...comum,
  metafile: true,
  entryPoints: ['programa/principal.ts'],
  outfile: `${DESTINO}/principal.mjs`,
  format: 'esm',
  // Dependências antigas ainda chamam require().
  banner: {
    js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);",
  },
});
await build({
  ...comum,
  entryPoints: ['programa/ponte.ts'],
  outfile: `${DESTINO}/ponte.cjs`,
  format: 'cjs',
});

/** As licenças das dependências embutidas precisam acompanhar o programa. */
const pastas = new Set(
  Object.keys(metafile.inputs).flatMap((arquivo) => {
    const pasta = arquivo.match(/^(?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+/);
    return pasta ? [pasta[0]] : [];
  }),
);
const licencas = await Promise.all(
  [...pastas].sort().map(async (pasta) => {
    const { name, version, license } = JSON.parse(await readFile(`${pasta}/package.json`, 'utf8'));
    let texto = '';
    for (const nome of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license', 'License']) {
      texto ||= await readFile(`${pasta}/${nome}`, 'utf8').catch(() => '');
    }
    return `${name} ${version} (${license})\n\n${texto}`;
  }),
);
await writeFile(`${DESTINO}/LICENCAS.txt`, licencas.join('\n----------\n\n'));
