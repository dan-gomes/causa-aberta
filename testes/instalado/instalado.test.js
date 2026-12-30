import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';

/**
 * Uso básico do programa instalado, no caminho informado em PROGRAMA.
 * O instalador desliga a inspeção do Node, então o teste conversa só com a janela.
 */
const SENHA = 'frase secreta do escritório';
const { PROGRAMA } = process.env;

async function portaLivre() {
  const servidor = createServer().listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const { port } = servidor.address();
  servidor.close();
  return port;
}

async function abrir(pasta) {
  const porta = await portaLivre();
  const processo = spawn(PROGRAMA, [`--remote-debugging-port=${porta}`], {
    env: { ...process.env, CAUSA_ABERTA_PASTA: pasta },
    stdio: 'inherit',
  });
  const encerrado = once(processo, 'exit');
  for (let tentativa = 0; tentativa < 60; tentativa++) {
    await new Promise((r) => setTimeout(r, 1000));
    if (processo.exitCode !== null) throw new Error(`Encerrou com código ${processo.exitCode}`);
    const navegador = await chromium.connectOverCDP(`http://127.0.0.1:${porta}`).catch(() => null);
    const pagina = navegador?.contexts()[0]?.pages()[0];
    if (!pagina) continue;
    await pagina.locator('#cofre h2').waitFor();
    const fechar = async () => {
      await pagina.evaluate(() => window.close());
      await encerrado;
    };
    return { pagina, fechar };
  }
  processo.kill();
  throw new Error('O programa não abriu');
}

test('programa instalado cria, fecha, reabre e mantém os dados', { skip: !PROGRAMA }, async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'causa-instalado-'));
  const { pagina, fechar } = await abrir(pasta);
  await pagina.fill('#i-nova', SENHA);
  await pagina.fill('#i-repetir', SENHA);
  await pagina.click('#cofre .pri');
  const chave = await pagina.locator('#chave').innerText();
  await pagina.fill('#i-conferir', chave.slice(-4));
  await pagina.click('text=Já guardei a chave');
  await pagina.click('#inicio button');
  await pagina.fill('#i-lote', '9999991-04.2025.8.26.0999 Cliente Sigiloso');
  await pagina.click('#form [type=submit]');
  await pagina.locator('.pr >> text=Cliente Sigiloso').waitFor();
  await fechar();
  const dados = await readFile(join(pasta, 'dados', 'dados.causa'), 'utf8');
  assert.ok(!dados.includes('Sigiloso'));

  const outra = await abrir(pasta);
  await outra.pagina.fill('#i-senha', SENHA);
  await outra.pagina.click('#cofre .pri');
  await outra.pagina.click('nav >> text=Processos');
  await outra.pagina.locator('.pr >> text=Cliente Sigiloso').waitFor();
  await outra.fechar();
  await rm(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
});
