import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  Cofre,
  CofreDanificado,
  SegredoIncorreto,
  lerEnvelope,
  normalizarChave,
  problemaDaSenha,
} from '../programa/cofre.ts';
import { diaLocal } from '../programa/disco.ts';
import { Guarda, PedidoInvalido } from '../programa/guarda.ts';

const SENHA = 'frase secreta do escritório';
const NOVA = 'outra frase bem diferente';
const SEGREDO = 'Cliente Sigiloso';

async function comPasta(usar: (pasta: string) => Promise<void>) {
  const pasta = await mkdtemp(join(tmpdir(), 'causa-'));
  try {
    await usar(pasta);
  } finally {
    await rm(pasta, { recursive: true });
  }
}
async function novaGuarda(pasta: string) {
  const guarda = new Guarda(join(pasta, 'programa'));
  await guarda.iniciar();
  return guarda;
}

test('cofre: abre com a senha ou com a chave de recuperação, e só com elas', async () => {
  const { cofre, recuperacao } = await Cofre.criar(SENHA);
  const arquivo = cofre.cifrar(SEGREDO);
  assert.ok(!arquivo.includes(SEGREDO));
  assert.ok(!arquivo.includes(Buffer.from(SEGREDO).toString('base64').slice(0, 12)));
  const envelope = lerEnvelope(arquivo);

  assert.equal((await Cofre.abrirComSenha(envelope, SENHA)).texto, SEGREDO);
  assert.equal(Cofre.abrirComRecuperacao(envelope, recuperacao).texto, SEGREDO);
  await assert.rejects(Cofre.abrirComSenha(envelope, `${SENHA} `), SegredoIncorreto);
  const errada = (recuperacao[0] === '0' ? '1' : '0') + recuperacao.slice(1);
  assert.throws(() => Cofre.abrirComRecuperacao(envelope, errada), SegredoIncorreto);
});

test('cofre: a mesma gravação nunca se repete no disco', async () => {
  const { cofre } = await Cofre.criar(SENHA);
  assert.notEqual(cofre.cifrar(SEGREDO), cofre.cifrar(SEGREDO));
});

test('cofre: chave copiada do papel com minúsculas, espaços e letras trocadas', () => {
  assert.equal(normalizarChave(' 0a1b-c2d3 '), '0A1BC2D3');
  assert.equal(normalizarChave('oAlB-iiOO'), '0A1B1100');
});

test('cofre: qualquer alteração no arquivo é percebida', async () => {
  const { cofre } = await Cofre.criar(SENHA);
  const original = lerEnvelope(cofre.cifrar(SEGREDO));
  const trocar = (texto: string) => (texto[0] === 'A' ? 'B' : 'A') + texto.slice(1);

  for (const campo of ['iv', 'dados', 'selo'] as const) {
    const adulterado = structuredClone(original);
    adulterado.conteudo[campo] = trocar(adulterado.conteudo[campo]);
    await assert.rejects(Cofre.abrirComSenha(adulterado, SENHA), CofreDanificado);
  }
  const trocado = { ...original, conteudo: original.senha };
  await assert.rejects(Cofre.abrirComSenha(trocado, SENHA), CofreDanificado);
  assert.throws(() => lerEnvelope('{quebrado'), CofreDanificado);
  const caro = { ...original, custo: { N: 2 ** 30, r: 8, p: 1 } };
  assert.throws(() => lerEnvelope(JSON.stringify(caro)), CofreDanificado);
});

test('cofre: fechado, não cifra mais nada', async () => {
  const { cofre } = await Cofre.criar(SENHA);
  cofre.fechar();
  assert.throws(() => cofre.cifrar(SEGREDO), /fechado/);
});

test('senhas curtas ou óbvias são recusadas', () => {
  for (const ruim of ['curta', '1234567890', 'aaaaaaaaaaaa', 'abcdefghij']) {
    assert.ok(problemaDaSenha(ruim), ruim);
  }
  assert.equal(problemaDaSenha(SENHA), null);
});

test('guarda: cria, bloqueia, reabre e recupera com senha nova', () =>
  comPasta(async (pasta) => {
    const guarda = await novaGuarda(pasta);
    assert.equal((await guarda.estado()).existe, false);
    await assert.rejects(guarda.criar('curta', ''), PedidoInvalido);
    const chave = await guarda.criar(SENHA, 'um');
    await assert.rejects(guarda.criar(SENHA, 'outro'), PedidoInvalido);
    await guarda.gravar('dois');
    await guarda.bloquear();
    await assert.rejects(guarda.gravar('três'), PedidoInvalido);

    const reaberta = await novaGuarda(pasta);
    await assert.rejects(reaberta.abrir({ senha: 'errada de verdade' }), SegredoIncorreto);
    assert.equal(reaberta.aberta, false);
    assert.equal(await reaberta.abrir({ senha: SENHA }), 'dois');
    await reaberta.bloquear();
    assert.equal(await reaberta.abrir({ chave, novaSenha: NOVA }), 'dois');
    await reaberta.bloquear();
    await assert.rejects(reaberta.abrir({ senha: SENHA }), SegredoIncorreto);
    assert.equal(await reaberta.abrir({ senha: NOVA }), 'dois');
  }));

test('guarda: trocar senha e chave exige a senha atual e invalida as antigas', () =>
  comPasta(async (pasta) => {
    const guarda = await novaGuarda(pasta);
    const antiga = await guarda.criar(SENHA, 'dados');
    await guarda.confirmarChaveGuardada();
    await assert.rejects(guarda.trocarSenha('não é a senha', NOVA), SegredoIncorreto);
    await guarda.trocarSenha(SENHA, NOVA);
    const nova = await guarda.novaChave(NOVA);
    assert.equal((await guarda.estado()).chaveGuardada, false);
    await guarda.bloquear();
    await assert.rejects(guarda.abrir({ chave: antiga, novaSenha: SENHA }), SegredoIncorreto);
    assert.equal(await guarda.abrir({ chave: nova, novaSenha: SENHA }), 'dados');
  }));

test('guarda: cópia do dia guarda o estado anterior e nada fica legível no disco', () =>
  comPasta(async (pasta) => {
    const guarda = await novaGuarda(pasta);
    await guarda.criar(SENHA, `${SEGREDO} 1`);
    await guarda.gravar(`${SEGREDO} 2`);
    await guarda.gravar(`${SEGREDO} 3`);
    const copia = join(guarda.pastaDeCopias, `causa-aberta-${diaLocal()}.causa`);
    const { texto } = await Cofre.abrirComSenha(lerEnvelope(await readFile(copia, 'utf8')), SENHA);
    assert.equal(texto, `${SEGREDO} 1`);

    const arquivos = await readdir(join(pasta, 'programa'), {
      recursive: true,
      withFileTypes: true,
    });
    for (const arquivo of arquivos.filter((a) => a.isFile())) {
      const conteudo = await readFile(join(arquivo.parentPath, arquivo.name), 'utf8');
      assert.ok(!conteudo.includes('Sigiloso'), arquivo.name);
      assert.ok(!arquivo.name.endsWith('.tmp'), arquivo.name);
    }
  }));

test('guarda: backup externo acompanha cada gravação e sobrevive ao pendrive removido', () =>
  comPasta(async (pasta) => {
    const externa = await mkdtemp(join(pasta, 'pendrive-'));
    const guarda = await novaGuarda(pasta);
    await guarda.criar(SENHA, 'um');
    await writeFile(join(externa, 'foto.jpg'), 'da pessoa');
    assert.equal((await guarda.definirPastaDeBackup(externa)).erro, null);
    await guarda.gravar('dois');
    const copia = join(externa, `causa-aberta-${diaLocal()}.causa`);

    // Outro computador restaura a partir do pendrive.
    const outra = new Guarda(join(pasta, 'outro-computador'));
    assert.equal(await outra.restaurar(copia, { senha: SENHA }), 'dois');

    await rm(externa, { recursive: true });
    await guarda.gravar('três');
    assert.match(guarda.backup().erro ?? '', /pendrive/);
    await guarda.bloquear();
    assert.equal(await guarda.abrir({ senha: SENHA }), 'três');
  }));

test('guarda: mantém 30 cópias e não apaga outros arquivos da pasta', () =>
  comPasta(async (pasta) => {
    const externa = await mkdtemp(join(pasta, 'hd-'));
    for (let dia = 1; dia <= 31; dia++) {
      const nome = `causa-aberta-2020-01-${String(dia).padStart(2, '0')}.causa`;
      await writeFile(join(externa, nome), 'antiga');
    }
    await writeFile(join(externa, 'causa-aberta-contrato.causa'), 'da pessoa');
    const guarda = await novaGuarda(pasta);
    await guarda.criar(SENHA, 'um');
    await guarda.definirPastaDeBackup(externa);
    const nomes = await readdir(externa);
    assert.equal(nomes.length, 31);
    assert.ok(nomes.includes('causa-aberta-contrato.causa'));
    assert.ok(!nomes.includes('causa-aberta-2020-01-01.causa'));
  }));

test('guarda: restaurar com segredo errado não mexe nos dados atuais', () =>
  comPasta(async (pasta) => {
    const guarda = await novaGuarda(pasta);
    await guarda.criar(SENHA, 'atuais');
    const { cofre } = await Cofre.criar(NOVA);
    const backup = join(pasta, 'backup.causa');
    await writeFile(backup, cofre.cifrar('do backup'));
    await assert.rejects(guarda.restaurar(backup, { senha: SENHA }), SegredoIncorreto);
    await guarda.gravar('atuais 2');
    assert.equal(await guarda.restaurar(backup, { senha: NOVA }), 'do backup');
    const copias = await readdir(guarda.pastaDeCopias);
    assert.ok(copias.some((nome) => nome.startsWith('substituido-')));
  }));

test('guarda: preferências ilegíveis não impedem o acesso', () =>
  comPasta(async (pasta) => {
    const guarda = await novaGuarda(pasta);
    await guarda.criar(SENHA, 'dados');
    await writeFile(join(pasta, 'programa', 'preferencias.json'), '{quebrado');
    const outra = await novaGuarda(pasta);
    assert.equal(await outra.abrir({ senha: SENHA }), 'dados');
  }));
