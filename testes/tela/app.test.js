import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const html = readFileSync(new URL('../../dist/causa-aberta.html', import.meta.url));
const series = JSON.parse(readFileSync(new URL('../dados/series.json', import.meta.url)));
const POR_SERIE = { 433: series.ipca, 28655: series.igpm, 29543: series.taxaLegal };
const AGORA = new Date('2026-12-29T12:40:00Z');

let navegador, servidor, endereco;

before(async () => {
  servidor = createServer((_, resposta) => {
    resposta.setHeader('content-type', 'text/html; charset=utf-8').end(html);
  }).listen(0);
  endereco = `http://localhost:${servidor.address().port}/`;
  // O Chromium completo é o mais próximo do navegador de quem usa; a versão reduzida encerra
  // ao recuperar a pasta lembrada depois de recarregar a página.
  navegador = await chromium.launch({ channel: process.env.CANAL || undefined });
});
after(async () => {
  await navegador.close();
  servidor.close();
});

/** Abre uma visita com pasta simulada e Banco Central falso. */
async function visitar() {
  const contexto = await navegador.newContext({
    viewport: { width: 1360, height: 860 },
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  });
  const erros = [];
  await contexto.route('https://api.bcb.gov.br/**', (rota) => {
    const variacoes =
      POR_SERIE[
        rota
          .request()
          .url()
          .match(/sgs\.(\d+)/)[1]
      ];
    const json = Object.entries(variacoes).map(([mes, valor]) => ({
      data: `01/${mes.slice(5)}/${mes.slice(0, 4)}`,
      valor: String(valor),
    }));
    return rota.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
  });
  await contexto.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('Processos', { create: true });
  });
  const pagina = await contexto.newPage();
  await pagina.clock.setFixedTime(AGORA);
  pagina.on('pageerror', (erro) => erros.push(erro.message));
  pagina.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
  await pagina.goto(endereco);
  return { contexto, pagina, erros };
}

const lerDisco = (pagina) =>
  pagina.evaluate(async () => {
    const pasta = await window.showDirectoryPicker();
    const arquivo = await (await pasta.getFileHandle('dados-processos.json')).getFile();
    return JSON.parse(await arquivo.text());
  });
async function ate(condicao, mensagem) {
  for (let i = 0; i < 60; i++) {
    if (await condicao()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.fail(mensagem);
}

test('cadastra processo, importa andamentos, lança prazo e grava na pasta', async () => {
  const { contexto, pagina, erros } = await visitar();
  await pagina.click('text=Escolher pasta');
  await pagina.click('#inicio button');
  await pagina.fill('#i-lote', '9999991-04.2025.8.26.0999 Cliente Teste');
  await pagina.click('#form [type=submit]');
  await pagina.click('.pr >> text=Cliente Teste');

  await pagina.click('#v-proc >> text=Colar andamentos');
  await pagina.fill('#i-cola', '10/12/2026 Conclusos\n09/12/2026 <img src=x onerror=alert(1)>');
  await pagina.click('#form [type=submit]');
  await pagina.locator('.an').nth(1).waitFor();
  assert.equal(await pagina.locator('.an img').count(), 0, 'texto importado nunca vira HTML');

  await pagina.locator('text=Criar prazo').first().click();
  await pagina.fill('#i-titulo', 'Contestação');
  await pagina.fill('#i-base', '2026-12-28');
  await pagina.fill('#i-dias', '15');
  assert.equal(await pagina.inputValue('#i-data'), '2027-02-10');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#v-proc .it').waitFor();

  const disco = await lerDisco(pagina);
  assert.equal(Object.keys(disco.processos).length, 1);
  assert.equal(Object.values(disco.agenda)[0].data, '2027-02-10');

  await pagina.reload();
  await pagina.locator('.an').first().waitFor();
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('duas abas não apagam os dados uma da outra', async () => {
  const { contexto, pagina } = await visitar();
  await pagina.click('text=Escolher pasta');
  const outra = await contexto.newPage();
  await outra.goto(endereco);
  for (const [aba, titulo] of [
    [outra, 'Da outra aba'],
    [pagina, 'Desta aba'],
  ]) {
    await aba.click('header >> text=Nova tarefa');
    await aba.fill('#i-titulo', titulo);
    await aba.click('#form [type=submit]');
    await aba.locator('#dlg').waitFor({ state: 'hidden' });
  }
  const titulos = Object.values((await lerDisco(pagina)).agenda).map((a) => a.titulo);
  assert.deepEqual(titulos.sort(), ['Da outra aba', 'Desta aba']);
  await contexto.close();
});

test('calcula parcelas coladas e salva sozinho', async () => {
  const { contexto, pagina, erros } = await visitar();
  await pagina.click('text=Escolher pasta');
  await pagina.click('nav >> text=Cálculos');
  await pagina.locator('#v-calculos >> text=Novo cálculo').first().click();
  await pagina.click('#v-calc >> text=Colar do Excel');
  await pagina.fill('#i-pcola', '05/03/2024\t1.500,00\n05/07/2025\t1.500,00');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#ctot >> text=3.278,06').first().waitFor();
  await ate(
    async () => Object.values((await lerDisco(pagina)).calculos)[0]?.total === 3278.06,
    'não salvou',
  );
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('demonstração funciona sem gravar e cabe no celular', async () => {
  const { contexto, pagina, erros } = await visitar();
  await pagina.click('text=Ver demonstração');
  await pagina.locator('.it').first().waitFor();
  await pagina.setViewportSize({ width: 375, height: 780 });
  for (const tela of [
    'agenda',
    'processos',
    'proc-demo001',
    'conferencia',
    'calculos',
    'calc-demo201',
    'ajustes',
  ]) {
    await pagina.evaluate((h) => (location.hash = h), tela);
    await pagina.waitForTimeout(150);
    assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), 375, tela);
  }
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('a página não consegue se conectar a outros endereços', async () => {
  const { contexto, pagina } = await visitar();
  const bloqueado = await pagina.evaluate(
    () =>
      new Promise((resolver) => {
        document.addEventListener('securitypolicyviolation', (e) => resolver(e.effectiveDirective));
        fetch('https://exemplo.invalid/').catch(() => {});
      }),
  );
  assert.equal(bloqueado, 'connect-src');
  await contexto.close();
});

test('guarda o estado do dia anterior no backup e não altera arquivo danificado', async () => {
  const { contexto, pagina } = await visitar();
  const escrever = (texto) =>
    pagina.evaluate(async (conteudo) => {
      const pasta = await window.showDirectoryPicker();
      const arquivo = await pasta.getFileHandle('dados-processos.json', { create: true });
      const escrita = await arquivo.createWritable();
      await escrita.write(conteudo);
      await escrita.close();
    }, texto);
  const antigo = {
    versao: 1,
    processos: {},
    agenda: { antigo1: { tipo: 'tarefa', titulo: 'Antiga' } },
  };
  await escrever(JSON.stringify(antigo));
  await pagina.click('text=Escolher pasta');
  await pagina.click('header >> text=Nova tarefa');
  await pagina.fill('#i-titulo', 'Nova');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#dlg').waitFor({ state: 'hidden' });
  const copia = await pagina.evaluate(async () => {
    const pasta = await (await window.showDirectoryPicker()).getDirectoryHandle('backups');
    return JSON.parse(
      await (await (await pasta.getFileHandle('backup-2026-12-29.json')).getFile()).text(),
    );
  });
  assert.deepEqual(Object.keys(copia.agenda), ['antigo1']);

  await escrever('{quebrado');
  await pagina.reload();
  await pagina.locator('#pe >> text=danificado').waitFor();
  await assert.rejects(lerDisco(pagina), /JSON/);
  await contexto.close();
});
