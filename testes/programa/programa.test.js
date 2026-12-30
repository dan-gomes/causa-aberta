import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { _electron as electron } from 'playwright';

/** Usa o programa compilado, com janela, arquivos e isolamento de verdade. */
const SENHA = 'frase secreta do escritório';
const NOVA = 'outra frase bem diferente';
const NUMERO = '9999991-04.2025.8.26.0999';

let base;
before(async () => {
  base = await mkdtemp(join(tmpdir(), 'causa-programa-'));
});
after(() => rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }));

async function abrir(nome, opcoes = []) {
  const pasta = join(base, nome);
  const aplicativo = await electron.launch({
    args: [...opcoes, '.'],
    env: { ...process.env, CAUSA_ABERTA_PASTA: pasta },
  });
  const pagina = await aplicativo.firstWindow();
  const erros = [];
  pagina.on('pageerror', (erro) => erros.push(erro.message));
  await pagina.locator('#cofre h2').waitFor();
  return { aplicativo, pagina, erros, pasta };
}
const enviar = (pagina) => pagina.click('#cofre .pri');

/** Primeiro uso: cria a senha, confirma a chave e devolve a chave. */
async function criarSenha(pagina) {
  await pagina.fill('#i-nova', SENHA);
  await pagina.fill('#i-repetir', SENHA);
  await enviar(pagina);
  const chave = await pagina.locator('#chave').innerText();
  await pagina.fill('#i-conferir', chave.slice(-4).toLowerCase());
  await pagina.click('text=Já guardei a chave');
  await pagina.locator('#inicio').waitFor();
  return chave;
}
async function entrar(pagina, senha = SENHA) {
  await pagina.fill('#i-senha', senha);
  await enviar(pagina);
}
async function cadastrar(pagina, cliente) {
  await pagina.click('#inicio button');
  await pagina.fill('#i-lote', `${NUMERO} ${cliente}`);
  await pagina.click('#form [type=submit]');
  await pagina.locator('.pr', { hasText: cliente }).waitFor();
}

test('primeiro uso, bloqueio e reabertura com a senha', async () => {
  const { aplicativo, pagina, erros, pasta } = await abrir('uso');
  await pagina.fill('#i-nova', 'curta');
  await pagina.fill('#i-repetir', 'curta');
  await enviar(pagina);
  await pagina.locator('#pe >> text=pelo menos 10 caracteres').waitFor();

  const chave = await criarSenha(pagina);
  assert.match(chave, /^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  await cadastrar(pagina, 'Cliente Sigiloso');

  await pagina.click('nav >> text=Bloquear');
  await pagina.locator('text=Digite sua senha').waitFor();
  assert.ok(!(await pagina.content()).includes('Sigiloso'), 'a tela esquece os dados');
  await entrar(pagina, 'senha errada mesmo');
  await pagina.locator('#pe >> text=Senha incorreta').waitFor();
  await entrar(pagina);
  await pagina.click('nav >> text=Processos');
  await pagina.locator('.pr >> text=Cliente Sigiloso').waitFor();

  // Fechar logo depois de mudar um cálculo não perde a mudança.
  await pagina.click('nav >> text=Cálculos');
  await pagina.locator('text=Novo cálculo').first().click();
  await pagina.fill('#i-ctitulo', 'Salvo ao fechar');
  await pagina.click('text=Adicionar uma');
  await aplicativo.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await aplicativo.waitForEvent('close');
  assert.deepEqual(erros, []);

  const dados = await readFile(join(pasta, 'dados', 'dados.causa'), 'utf8');
  assert.ok(!dados.includes('Sigiloso') && !dados.includes('9999991'), 'arquivo ilegível');

  const segunda = await abrir('uso');
  await entrar(segunda.pagina);
  await segunda.pagina.click('nav >> text=Cálculos');
  await segunda.pagina.locator('.lc >> text=Salvo ao fechar').waitFor();
  await segunda.aplicativo.close();

  const terceira = await abrir('uso');
  await terceira.pagina.click('text=Esqueci a senha');
  await terceira.pagina.fill('#i-recuperacao', chave.toLowerCase().replaceAll('-', ' '));
  await terceira.pagina.fill('#i-nova', NOVA);
  await terceira.pagina.fill('#i-repetir', NOVA);
  await enviar(terceira.pagina);
  await terceira.pagina.click('nav >> text=Processos');
  await terceira.pagina.locator('.pr >> text=Cliente Sigiloso').waitFor();
  await terceira.aplicativo.close();
});

test('backup em outra pasta restaura em outro computador', async () => {
  const externa = await mkdtemp(join(base, 'pendrive-'));
  const { aplicativo, pagina } = await abrir('origem');
  await criarSenha(pagina);
  await aplicativo.evaluate(({ dialog }, caminho) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [caminho] });
  }, externa);
  await pagina.click('nav >> text=Configurações');
  await pagina.click('text=Escolher onde copiar');
  await pagina.locator('#backup-externo >> text=Última cópia').waitFor();
  await pagina.click('nav >> text=Agenda');
  await cadastrar(pagina, 'Cliente do Backup');
  await aplicativo.close();
  const [copia] = await readdir(externa);
  assert.match(copia, /^causa-aberta-\d{4}-\d\d-\d\d\.causa$/);

  const outro = await abrir('destino');
  await outro.aplicativo.evaluate(
    ({ dialog }, caminho) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [caminho] });
    },
    join(externa, copia),
  );
  await outro.pagina.click('text=Restaurar um backup');
  await outro.pagina.locator(`text=${copia}`).waitFor();
  await entrar(outro.pagina);
  await outro.pagina.click('nav >> text=Processos');
  await outro.pagina.locator('.pr >> text=Cliente do Backup').waitFor();
  await outro.aplicativo.close();
});

test('traz os dados da versão em HTML e troca a senha', async () => {
  const { aplicativo, pagina, erros } = await abrir('migracao');
  await criarSenha(pagina);
  await pagina.click('nav >> text=Configurações');
  const antigo = {
    versao: 1,
    processos: {
      abc1234: { num: NUMERO, tribunal: 'TJSP', cliente: 'Vindo do HTML', fase: 'Recursal' },
    },
  };
  await pagina.setInputFiles('#frest', {
    name: 'dados-processos.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(antigo)),
  });
  await pagina.locator('#toast >> text=1 processo recuperado').waitFor();

  await pagina.fill('#i-atual', SENHA);
  await pagina.fill('#i-nova', NOVA);
  await pagina.fill('#i-repetir', NOVA);
  await pagina.click('#trocar-senha button');
  await pagina.locator('#toast >> text=Senha trocada').waitFor();
  await pagina.selectOption('#i-minutos', '5');
  await pagina.click('nav >> text=Bloquear');
  await entrar(pagina, NOVA);
  await pagina.click('nav >> text=Processos');
  await pagina.locator('.pr >> text=Vindo do HTML').waitFor();
  await pagina.click('nav >> text=Configurações');
  assert.equal(await pagina.locator('#i-minutos').inputValue(), '5');
  assert.deepEqual(erros, []);
  await aplicativo.close();
});

test('bloqueia por falta de uso, com aviso antes', async () => {
  const { aplicativo, pagina } = await abrir('inatividade');
  await criarSenha(pagina);
  await pagina.clock.install();
  // O relógio simulado vale a partir da próxima carga da página.
  await pagina.click('nav >> text=Bloquear');
  await entrar(pagina);
  await pagina.locator('#inicio').waitFor();
  await pagina.clock.runFor(9 * 60_000 + 10_000);
  await pagina.locator('text=menos de um minuto').waitFor();
  await pagina.clock.runFor(60_000);
  await pagina.locator('text=Digite sua senha').waitFor();
  await aplicativo.close();
});

test('a tela não alcança o sistema nem sai do programa', async () => {
  const { aplicativo, pagina } = await abrir('isolamento');
  const alcance = await pagina.evaluate(() => [
    typeof window.require,
    typeof window.process,
    typeof window.ipcRenderer,
  ]);
  assert.deepEqual(alcance, ['undefined', 'undefined', 'undefined']);
  const semSenha = await pagina.evaluate(() => window.programa.gravar('{}'));
  assert.equal(semSenha.ok, false);
  await pagina.evaluate(() => {
    location.href = 'https://exemplo.invalid/';
  });
  await pagina.waitForTimeout(500);
  assert.equal(new URL(pagina.url()).protocol, 'causa:');
  await aplicativo.close();
});

test('abrir o programa não faz nenhuma conexão', async () => {
  const conexoes = [];
  const intermediario = createServer().listen(0, '127.0.0.1');
  intermediario.on('connect', ({ url }, conexao) => {
    conexoes.push(url);
    conexao.end('HTTP/1.1 502 Recusada\r\n\r\n');
  });
  intermediario.on('request', ({ url }, resposta) => {
    conexoes.push(url);
    resposta.writeHead(502).end();
  });
  await new Promise((pronto) => intermediario.once('listening', pronto));
  const { aplicativo, pagina } = await abrir('conexoes', [
    `--proxy-server=http://127.0.0.1:${intermediario.address().port}`,
  ]);
  await criarSenha(pagina);
  await pagina.waitForTimeout(5000);
  await aplicativo.close();
  intermediario.close();
  assert.deepEqual(conexoes, []);
});
