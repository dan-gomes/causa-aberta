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
  // Para testar em outro navegador instalado, informe o caminho dele em NAVEGADOR.
  const executavel = process.env.NAVEGADOR;
  navegador = await chromium.launch(
    executavel ? { executablePath: executavel } : { channel: 'chromium' },
  );
  servidor = createServer((_, resposta) => {
    resposta.setHeader('content-type', 'text/html; charset=utf-8').end(html);
  }).listen(0);
  endereco = `http://localhost:${servidor.address().port}/`;
});
after(async () => {
  await navegador?.close();
  servidor?.close();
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

/** Abre a pasta e cadastra um processo pela tela. */
async function comProcesso(cliente = 'Cliente Teste') {
  const visita = await visitar();
  const { pagina } = visita;
  await pagina.click('text=Escolher pasta');
  await pagina.click('#inicio button');
  await pagina.fill('#i-lote', `9999991-04.2025.8.26.0999 ${cliente}`);
  await pagina.click('#form [type=submit]');
  await pagina.locator('.pr', { hasText: cliente }).waitFor();
  return visita;
}
const conteudo = async (download) => readFileSync(await download.path(), 'utf8');

test('audiência: cria, edita, conclui e desfaz', async () => {
  const { contexto, pagina, erros } = await comProcesso();
  await pagina.click('.pr >> text=Cliente Teste');
  await pagina.click('#v-proc >> text="Audiência"');
  await pagina.fill('#i-titulo', 'Conciliação');
  await pagina.click('#form [type=submit]');
  await pagina.locator('text=Informe a data').waitFor();
  await pagina.fill('#i-data', '2027-02-02');
  await pagina.fill('#i-hora', '14:00');
  await pagina.fill('#i-local', 'https://exemplo.invalid/sala');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#v-proc .it >> text=02/02 14:00').waitFor();
  assert.equal(
    await pagina.locator('#v-proc .it >> text=Abrir sala').getAttribute('href'),
    'https://exemplo.invalid/sala',
  );

  await pagina.click('nav >> text=Agenda');
  await pagina.click('#v-agenda .it >> text=Conciliação');
  await pagina.fill('#i-titulo', 'Instrução');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#v-agenda .it >> text=Instrução').waitFor();
  await pagina.locator('#v-agenda .it input').click();
  await pagina.locator('#v-agenda .it').waitFor({ state: 'detached' });
  await pagina.click('#toast >> text=Desfazer');
  await pagina.locator('#v-agenda .it >> text=Instrução').waitFor();
  const [salvo] = Object.values((await lerDisco(pagina)).agenda);
  assert.equal(salvo.feito, false);
  assert.equal(salvo.tipo, 'audiencia');
  assert.ok(salvo.pid);
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('feriado local entra na conta do prazo e pode ser removido', async () => {
  const { contexto, pagina, erros } = await comProcesso();
  const vencimento = async () => {
    await pagina.click('header >> text=Novo prazo');
    await pagina.fill('#i-base', '2026-12-28');
    await pagina.fill('#i-dias', '15');
    const data = await pagina.inputValue('#i-data');
    await pagina.click('#form >> text=Cancelar');
    return data;
  };
  await pagina.click('nav >> text=Configurações');
  await pagina.fill('#fdata', '2027-01-25');
  await pagina.fill('#fnome', 'Aniversário da cidade');
  await pagina.click('#ff button');
  await pagina.locator('#flista >> text=Aniversário da cidade').waitFor();
  assert.equal(await vencimento(), '2027-02-11');
  await pagina.click('#flista >> text=Remover');
  await pagina.locator('#flista >> text=Nenhum feriado').waitFor();
  assert.equal(await vencimento(), '2027-02-10');
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('vencimento digitado à mão é respeitado ao salvar e reabrir', async () => {
  const { contexto, pagina } = await comProcesso();
  await pagina.click('header >> text=Novo prazo');
  await pagina.fill('#i-titulo', 'Recurso');
  await pagina.fill('#i-base', '2026-12-28');
  await pagina.fill('#i-dias', '15');
  await pagina.fill('#i-data', '2027-02-08');
  await pagina.click('#form [type=submit]');
  await pagina.click('nav >> text=Agenda');
  await pagina.click('#v-agenda .it >> text=Recurso');
  assert.equal(await pagina.inputValue('#i-data'), '2027-02-08');
  assert.equal(await pagina.inputValue('#i-dias'), '15');
  await contexto.close();
});

test('edita processo, valida o número e busca por texto de andamento', async () => {
  const { contexto, pagina, erros } = await comProcesso();
  await pagina.click('#v-processos >> text=Novo processo');
  await pagina.fill('#i-num', '9999991-00.2025.8.26.0999');
  await pagina.locator('#numinfo >> text=não confere').waitFor();
  await pagina.fill('#i-num', '9999991-04.2025.8.26.0999');
  await pagina.click('#form [type=submit]');
  await pagina.locator('text=já está cadastrado').waitFor();
  await pagina.click('#form >> text=Cancelar');

  await pagina.click('.pr >> text=Cliente Teste');
  await pagina.click('text=Editar dados');
  await pagina.fill('#i-contraria', 'Empresa & Filhos');
  await pagina.selectOption('#i-fase', 'Arquivado');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#v-proc >> text=Empresa & Filhos').first().waitFor();
  await pagina.click('text=Lançar andamento');
  await pagina.fill('#i-data', '2026-12-20');
  await pagina.fill('#i-texto', 'Sentença procedente');
  await pagina.click('#form [type=submit]');
  await pagina.locator('.an >> text=Sentença procedente').waitFor();

  await pagina.click('nav >> text=Processos');
  await pagina.locator('#plista >> text=Nenhum processo').waitFor();
  await pagina.selectOption('#fs', 'todos');
  await pagina.fill('#q', 'sentença');
  assert.equal(await pagina.locator('a.pr').count(), 1);
  await pagina.fill('#q', 'inexistente');
  assert.equal(await pagina.locator('a.pr').count(), 0);
  await pagina.fill('#q', '9999991-04');
  assert.equal(await pagina.locator('a.pr').count(), 1);
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('conferência registra a data e importação ignora repetidos', async () => {
  const { contexto, pagina, erros } = await comProcesso();
  await pagina.click('nav >> text=Conferência');
  await pagina.locator('.cf >> text=Nunca conferido').waitFor();
  await pagina.click('.cf >> text=Sem novidade');
  await pagina.locator('.cf >> text=Conferido hoje').waitFor();
  for (const [texto, total] of [
    ['10/12/2026 Conclusos', 1],
    ['10/12/2026 Conclusos\n11/12/2026 Decisão', 2],
  ]) {
    await pagina.click('.cf >> text=Colar andamentos');
    await pagina.fill('#i-cola', texto);
    assert.equal(await pagina.locator('#prev input').count(), 1);
    await pagina.click('#form [type=submit]');
    await pagina.locator('#dlg').waitFor({ state: 'hidden' });
    const [lancados] = Object.values((await lerDisco(pagina)).andamentos);
    assert.equal(lancados.itens.length, total);
  }
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('excluir processo leva os vínculos junto e desfazer traz tudo de volta', async () => {
  const { contexto, pagina, erros } = await comProcesso();
  await pagina.click('.pr >> text=Cliente Teste');
  await pagina.click('#v-proc >> text="Tarefa"');
  await pagina.fill('#i-titulo', 'Ligar');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#v-proc .it >> text=Ligar').waitFor();
  const antes = await lerDisco(pagina);
  await pagina.click('text=Editar dados');
  await pagina.click('#form >> text="Excluir"');
  await pagina.click('#form >> text=Excluir processo e tudo dele');
  await pagina.locator('#toast >> text=Processo excluído').waitFor();
  const depois = await lerDisco(pagina);
  assert.deepEqual([depois.processos, depois.agenda], [{}, {}]);
  await pagina.click('#toast >> text=Desfazer');
  await pagina.locator('.pr >> text=Cliente Teste').waitFor();
  await ate(async () => Object.keys((await lerDisco(pagina)).agenda).length === 1, 'não desfez');
  assert.deepEqual(await lerDisco(pagina), antes);
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('exporta planilha, calendário e backup, e restaura em outra pasta', async () => {
  const { contexto, pagina, erros } = await comProcesso('=Cliente "Teste"');
  await pagina.click('header >> text=Nova audiência');
  await pagina.fill('#i-titulo', 'Conciliação, 1ª');
  await pagina.fill('#i-data', '2027-02-02');
  await pagina.fill('#i-hora', '14:00');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#dlg').waitFor({ state: 'hidden' });
  await pagina.click('nav >> text=Configurações');
  const baixar = async (botao) => {
    const [download] = await Promise.all([
      pagina.waitForEvent('download'),
      pagina.click(`#exporta >> text=${botao}`),
    ]);
    return download;
  };
  const planilha = await conteudo(await baixar('Baixar planilha'));
  assert.ok(planilha.startsWith('\ufeff"Número";'));
  assert.ok(planilha.includes(`"'=Cliente ""Teste"""`), 'fórmulas são neutralizadas');
  const calendario = await conteudo(await baixar('Baixar calendário'));
  assert.match(calendario, /DTSTART:20270202T140000\r\n/);
  assert.match(calendario, /SUMMARY:Audiência: Conciliação\\, 1ª/);
  const download = await baixar('Baixar backup');
  assert.equal(download.suggestedFilename(), 'backup-processos-2026-12-29.json');
  const caminho = await download.path();
  const original = await lerDisco(pagina);

  const nova = await visitar();
  await nova.pagina.click('text=Escolher pasta');
  await nova.pagina.click('nav >> text=Configurações');
  await nova.pagina.setInputFiles('#frest', {
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: readFileSync(caminho),
  });
  await nova.pagina.locator('#toast >> text=Backup restaurado').waitFor();
  assert.deepEqual(await lerDisco(nova.pagina), original);
  assert.deepEqual([...erros, ...nova.erros], []);
  await nova.contexto.close();
  await contexto.close();
});

test('cálculo: gera parcelas, vincula ao processo, reabre e exporta', async () => {
  const { contexto, pagina, erros } = await comProcesso();
  await pagina.click('.pr >> text=Cliente Teste');
  await pagina.click('#v-proc >> text=Novo cálculo');
  await pagina.fill('#i-ctitulo', 'Aluguéis');
  await pagina.click('#v-calc >> text=Gerar iguais');
  await pagina.fill('#i-pdata', '2025-07-31');
  await pagina.fill('#i-pvalor', '1.500,00');
  await pagina.fill('#i-pqtd', '3');
  await pagina.click('#form [type=submit]');
  await pagina.locator('#cbody tr').nth(2).waitFor();
  assert.equal(await pagina.locator('#cbody input[type=date]').nth(2).inputValue(), '2025-09-30');
  await pagina.selectOption('#i-cjuros', 'legal');
  await pagina.fill('#i-chon', '10');
  await pagina.locator('#ctot >> text=Honorários de 10%').waitFor();

  await pagina.locator('.x').first().click();
  await ate(async () => (await pagina.locator('#cbody tr').count()) === 2, 'não removeu');
  await pagina.click('#toast >> text=Desfazer');
  await ate(async () => (await pagina.locator('#cbody tr').count()) === 3, 'não desfez');
  await pagina.locator('#cbody input[data-k=valor]').first().fill('2.000,00');
  await ate(
    async () => Object.values((await lerDisco(pagina)).calculos)[0]?.parcelas[0].valor === 2000,
    'não salvou a edição',
  );

  const [download] = await Promise.all([
    pagina.waitForEvent('download'),
    pagina.click('#v-calc >> text=Baixar planilha'),
  ]);
  const planilha = await conteudo(download);
  assert.match(planilha, /"31\/07\/2025";"Parcela 1\/3";"2\.000,00"/);
  assert.match(planilha, /Taxa Legal \(Lei 14\.905\/2024/);
  const total = await pagina.locator('.tot div').last().innerText();

  await pagina.reload();
  await pagina.locator('#ctot >> text=Honorários de 10%').waitFor();
  assert.equal(await pagina.locator('.tot div').last().innerText(), total);
  await pagina.click('nav >> text=Processos');
  await pagina.click('.pr >> text=Cliente Teste');
  await pagina.click('#v-proc .lc >> text=Aluguéis');
  await pagina.click('text=Excluir cálculo');
  await pagina.locator('#toast >> text=Cálculo excluído').waitFor();
  assert.deepEqual((await lerDisco(pagina)).calculos, {});
  assert.deepEqual(erros, []);
  await contexto.close();
});

test('cálculo explica índice não divulgado e falta de conexão', async () => {
  const { contexto, pagina } = await visitar();
  await pagina.click('text=Escolher pasta');
  await pagina.click('nav >> text=Cálculos');
  await pagina.locator('#v-calculos >> text=Novo cálculo').first().click();
  await pagina.locator('#cind >> text=11/2026').waitFor();
  await pagina.fill('#i-cmesFim', '2026-12');
  await pagina.click('text=Adicionar uma');
  await pagina.locator('#cbody input[type=date]').fill('2025-01-10');
  await pagina.locator('#cbody input[data-k=valor]').fill('100');
  await pagina.locator('#cerr >> text=O índice de 12/2026 ainda não foi divulgado').waitFor();
  await contexto.unroute('https://api.bcb.gov.br/**');
  await contexto.route('https://api.bcb.gov.br/**', (rota) => rota.abort());
  await pagina.selectOption('#i-cindice', 'IGP-M');
  await pagina.locator('#cerr >> text=Não foi possível buscar os índices').waitFor();
  await contexto.close();
});

test('pede autorização para reabrir a pasta lembrada', async () => {
  const { contexto, pagina, erros } = await comProcesso();
  await contexto.addInitScript(() => {
    let resposta = 'denied';
    FileSystemHandle.prototype.queryPermission = async () => 'prompt';
    FileSystemHandle.prototype.requestPermission = async () => resposta;
    window.autorizar = () => (resposta = 'granted');
  });
  await pagina.reload();
  await pagina.click('text=Abrir meus dados');
  await pagina.locator('#pe >> text=Autorize a leitura').waitFor();
  await pagina.evaluate(() => window.autorizar());
  await pagina.click('text=Abrir meus dados');
  await pagina.locator('.pr >> text=Cliente Teste').waitFor();
  assert.deepEqual(erros, []);
  await contexto.close();
});
