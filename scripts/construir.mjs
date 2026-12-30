/** Junta tudo em um único HTML, que abre com dois cliques e não depende de servidor. */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const raiz = new URL('../', import.meta.url);
const ler = (caminho) => readFile(new URL(caminho, raiz), 'utf8');
const pacote = JSON.parse(await ler('package.json'));

const { outputFiles } = await build({
  entryPoints: [new URL('src/app.js', raiz).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  charset: 'utf8',
  target: 'chrome123',
});
const codigo = `\n${outputFiles[0].text.replaceAll('</script', '<\\/script')}`;
const resumo = createHash('sha256').update(codigo).digest('base64');

// O navegador só aceita este código e só permite conexão com o Banco Central.
const csp = [
  "default-src 'none'",
  `script-src 'sha256-${resumo}'`,
  "style-src 'unsafe-inline'",
  'connect-src https://api.bcb.gov.br',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const partes = {
  csp,
  codigo,
  estilo: `\n${await ler('src/estilo.css')}`,
  versao: pacote.version,
  repositorio: pacote.homepage,
};
const html = (await ler('src/index.html')).replace(/\{\{(\w+)\}\}/g, (_, nome) => partes[nome]);

await mkdir(new URL('dist/', raiz), { recursive: true });
await writeFile(new URL('dist/causa-aberta.html', raiz), html);
console.log(`dist/causa-aberta.html: ${(html.length / 1024).toFixed(0)} KB`);
