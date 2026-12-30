import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  atualizarParcelas,
  type Calculo,
  fatorDeCorrecao,
  mesesEntre,
  percentualTaxaLegal,
  totalizar,
} from '../src/nucleo/correcao.ts';

const series = JSON.parse(readFileSync(new URL('./dados/series.json', import.meta.url), 'utf8'));
const PADRAO: Calculo = {
  indice: 'IPCA',
  mesFim: '2026-11',
  semIni: false,
  juros: '',
  taxa: 0,
  antes: 0,
  jurosDe: 'venc',
  dataJuros: '',
  dataCalc: '2026-12-29',
  multa: 0,
  hon: 0,
  parcelas: [],
};
const parcela = (data: string, valor: number) => ({ data, valor, desc: '' });
const atualizar = (dados: Partial<Calculo>) =>
  atualizarParcelas({ ...PADRAO, ...dados }, series.ipca, series.taxaLegal);

// Resultados obtidos na Calculadora do Cidadão, do Banco Central, em 29/12/2026.
test('correção igual à da Calculadora do Cidadão', () => {
  const casos: [Record<string, number>, string, number, number, number][] = [
    [series.ipca, '2024-03', 1500, 1.1277561, 1691.63],
    [series.ipca, '2025-07', 1500, 1.0576211, 1586.43],
    [series.igpm, '2023-01', 987.65, 1.0847145, 1071.32],
  ];
  for (const [variacoes, mes, valor, fator, corrigido] of casos) {
    assert.equal(fatorDeCorrecao(variacoes, mes, '2026-11'), fator);
    const calculo = { ...PADRAO, parcelas: [parcela(`${mes}-10`, valor)] };
    assert.equal(atualizarParcelas(calculo, variacoes)[0]?.corrigido, corrigido);
  }
});

test('Taxa Legal igual à da Calculadora do Cidadão', () => {
  const casos: [string, string, number][] = [
    ['2024-08-30', '2024-08-31', 0.019526],
    ['2025-10-15', '2026-12-20', 10.798811],
    ['2026-11-05', '2026-11-25', 0.499722],
    ['2026-11-01', '2026-11-30', 0.724597],
    ['2026-11-01', '2026-12-01', 0.749583],
  ];
  for (const [inicio, fim, esperado] of casos) {
    assert.equal(percentualTaxaLegal(series.taxaLegal, inicio, fim), esperado);
  }
});

test('meses completos mais dias sobre 30', () => {
  assert.equal(mesesEntre('2026-01-31', '2026-02-28'), 1);
  assert.equal(mesesEntre('2026-01-05', '2026-03-20'), 2.5);
  assert.equal(mesesEntre('2026-03-20', '2026-01-05'), 0);
});

test('sinaliza juros anteriores à Taxa Legal sem percentual informado', () => {
  const dados = { juros: 'legal' } as const;
  const parcelas = [parcela('2024-03-05', 1500)];
  assert.equal(atualizar({ ...dados, parcelas })[0]?.semJurosAntes, true);
  const comPercentual = atualizar({ ...dados, parcelas, antes: 1 })[0];
  assert.equal(comPercentual?.semJurosAntes, false);
  assert.equal(comPercentual?.juros, 430.61);
});

test('honorários incidem sobre corrigido, juros e multa', () => {
  const calculo = { ...PADRAO, multa: 2, hon: 10, parcelas: [parcela('2025-07-05', 1500)] };
  const totais = totalizar(calculo, atualizarParcelas(calculo, series.ipca));
  assert.deepEqual(totais, {
    original: 1500,
    corrigido: 1586.43,
    juros: 0,
    multa: 31.73,
    honorarios: 161.82,
    total: 1779.98,
  });
});

test('índice não divulgado e moeda anterior ao Real são erros explícitos', () => {
  const parcelas = [parcela('2025-01-10', 100)];
  assert.throws(() => atualizar({ mesFim: '2026-12', parcelas }), {
    motivo: 'indice',
    quando: '2026-12',
  });
  assert.throws(() => atualizar({ parcelas: [parcela('1994-06-30', 1)] }), {
    motivo: 'moeda',
  });
});
