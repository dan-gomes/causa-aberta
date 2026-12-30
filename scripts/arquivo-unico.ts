import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * Junta código e estilo em um único HTML, que abre com dois cliques e não depende de servidor.
 * A política de segurança faz o navegador aceitar só este código e só conexões com o
 * Banco Central.
 */
export function arquivoUnico(nome: string, embutidos: string[]): Plugin {
  return {
    name: 'arquivo-unico',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, pacote) {
      let codigo = '';
      let estilo = '';
      let html = '';
      for (const [caminho, item] of Object.entries(pacote)) {
        if (item.type === 'chunk') codigo += item.code;
        else if (caminho.endsWith('.css')) estilo += item.source;
        else if (caminho.endsWith('.html')) html = String(item.source);
        else this.error(`Arquivo inesperado na compilação: ${caminho}`);
        delete pacote[caminho];
      }
      codigo = `\n${codigo.replaceAll('</script', '<\\/script')}`;
      const resumo = createHash('sha256').update(codigo).digest('base64');
      const politica = [
        "default-src 'none'",
        `script-src 'sha256-${resumo}'`,
        "style-src 'unsafe-inline'",
        'connect-src https://api.bcb.gov.br',
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; ');

      const partes: [RegExp, string][] = [
        [/\s*<script type="module"[^>]*><\/script>/, ''],
        [/\s*<link rel="stylesheet"[^>]*>/, ''],
        [
          /<meta charset="utf-8" \/>/,
          `$&\n    <meta http-equiv="Content-Security-Policy" content="${politica}" />`,
        ],
      ];
      for (const [trecho, novo] of partes) {
        if (!trecho.test(html)) this.error(`Trecho não encontrado no HTML: ${trecho}`);
        html = html.replace(trecho, novo);
      }
      // As licenças do que vai embutido precisam acompanhar cada cópia.
      const licencas = embutidos.map(
        (dependencia) =>
          `${dependencia}\n\n${readFileSync(`node_modules/${dependencia}/LICENSE`, 'utf8')}`,
      );
      html = html
        .replace(
          '<head>',
          () => `<!--\n${licencas.join('\n').replaceAll('--', '- -')}-->\n  <head>`,
        )
        .replace('</head>', () => `<style>\n${estilo}</style>\n  </head>`)
        .replace('</body>', () => `<script type="module">${codigo}</script>\n  </body>`);
      this.emitFile({ type: 'asset', fileName: nome, source: html });
    },
  };
}
