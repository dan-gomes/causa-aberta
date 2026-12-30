import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerAndamentos } from '../src/nucleo/andamentos.ts';
import { ehFimDeSemana } from '../src/nucleo/datas.ts';
import { emSuspensao, feriado } from '../src/nucleo/feriados.ts';
import { lerNumeroCnj } from '../src/nucleo/cnj.ts';
import { gerarParcelas, lerNumero, lerParcelas } from '../src/nucleo/parcelas.ts';
import { deTexto, paraTexto } from '../src/dados.ts';
import { dadosDeDemonstracao } from '../src/demonstracao.ts';
import { interpretarSerie } from '../src/indices.ts';

test('número CNJ: tribunal, ano e dígito verificador', () => {
  const certo = lerNumeroCnj('99999910420258260999');
  assert.equal(certo?.ok, true);
  assert.equal(certo?.sigla, 'TJSP');
  assert.equal(certo?.ano, '2025');
  assert.equal(lerNumeroCnj('9999991-00.2025.8.26.0999')?.ok, false);
  assert.equal(lerNumeroCnj('123'), null);
});

test('andamentos do e-SAJ, do eproc e do PJe', () => {
  const texto = [
    '10/12/2026\tConclusos para Decisão',
    '09/12/2026\tJuntada de Petição',
    'Nº Protocolo: 123',
    '3\t08/12/2026 14:33:12\tExpedida intimação',
    '5 dez 2026',
    'PROFERIDO DESPACHO',
    '14:20',
    'PUBLICADO EM 04/12/2026',
    '10:00',
  ].join('\n');
  assert.deepEqual(lerAndamentos(texto), [
    { data: '2026-12-10', hora: '', texto: 'Conclusos para Decisão' },
    { data: '2026-12-09', hora: '', texto: 'Juntada de Petição\nNº Protocolo: 123' },
    { data: '2026-12-08', hora: '14:33', texto: 'Expedida intimação' },
    { data: '2026-12-05', hora: '14:20', texto: 'PROFERIDO DESPACHO' },
    { data: '2026-12-05', hora: '10:00', texto: 'PUBLICADO EM 04/12/2026' },
  ]);
});

test('valores em formatos brasileiros e americanos', () => {
  const casos = {
    '1.500,00': 1500,
    'R$ 1.234.567,8': 1234567.8,
    '1500.50': 1500.5,
    '1,500.25': 1500.25,
    '1.500': 1500,
    250: 250,
  };
  for (const [texto, numero] of Object.entries(casos))
    assert.equal(lerNumero(texto), numero, texto);
  assert.ok(Number.isNaN(lerNumero('sem valor')));
});

test('parcelas coladas de planilha', () => {
  const texto =
    'Vencimento\tValor\n1\t05/03/2024\tAluguel março\tR$ 1.500,00\n10/08/2025 1500\n12/2025 - R$ 800,50 - taxa 13\n2026-01-15;300.75;extra\nTotal\t2.601,25';
  const { ok, ruins } = lerParcelas(texto);
  assert.deepEqual(ok, [
    { data: '2024-03-05', valor: 1500, desc: 'Aluguel março' },
    { data: '2025-08-10', valor: 1500, desc: '' },
    { data: '2025-12-01', valor: 800.5, desc: 'taxa 13' },
    { data: '2026-01-15', valor: 300.75, desc: 'extra' },
  ]);
  assert.equal(ruins.length, 2);
});

test('parcelas geradas respeitam o fim do mês', () => {
  const datas = gerarParcelas({ inicio: '2026-01-31', valor: 100, quantidade: 3 }).map(
    (p) => p.data,
  );
  assert.deepEqual(datas, ['2026-01-31', '2026-02-28', '2026-03-31']);
});

test('arquivo de dados: ida e volta sem perdas', () => {
  const dados = dadosDeDemonstracao();
  assert.deepEqual(deTexto(paraTexto(dados)), dados);
  assert.throws(() => deTexto('{"versao":99}'));
});

test('demonstração usa números com dígito válido', () => {
  for (const p of Object.values(dadosDeDemonstracao().processos)) {
    const lido = lerNumeroCnj(p.num);
    assert.ok(lido?.ok, p.num);
    assert.equal(lido?.sigla, p.tribunal);
  }
});

test('série do Banco Central em formato inesperado é recusada', () => {
  assert.deepEqual(interpretarSerie([{ data: '01/11/2026', valor: '0.36' }]), { '2026-11': 0.36 });
  assert.throws(() => interpretarSerie([]));
  assert.throws(() => interpretarSerie([{ data: '2026-11-01', valor: '0.36' }]));
  assert.throws(() => interpretarSerie([{ data: '01/11/2026', valor: '' }]));
});

test('prazos da demonstração caem em dia com expediente', () => {
  for (const item of Object.values(dadosDeDemonstracao().agenda)) {
    if (item.tipo !== 'prazo') continue;
    assert.ok(
      item.data && !ehFimDeSemana(item.data) && !feriado(item.data) && !emSuspensao(item.data),
      item.data,
    );
  }
});

test('arquivo da versão 0.1, com id repetido nos registros, continua legível', () => {
  const antigo = {
    versao: 1,
    processos: { abc123: { id: 'abc123', num: '1', tribunal: '', fase: 'Suspenso', criado: '' } },
    config: { feriados: [{ data: '2026-08-10', nome: 'Local' }] },
  };
  const dados = deTexto(JSON.stringify(antigo));
  assert.deepEqual(dados.processos.abc123, {
    num: '1',
    tribunal: '',
    fase: 'Suspenso',
    criado: '',
  });
  assert.deepEqual(dados.calculos, {});
  assert.equal(dados.config.feriados.length, 1);
});
