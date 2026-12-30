import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pascoa } from '../src/nucleo/feriados.js';
import { calcularPrazo } from '../src/nucleo/prazos.js';

const PADRAO = { forma: 'djen', dias: 15, tipo: 'uteis', susp: true, jf: false };
const calcular = (dados, feriados) => calcularPrazo({ ...PADRAO, ...dados }, feriados);

test('prazo publicado no recesso começa em 21/01', () => {
  const prazo = calcular({ base: '2026-12-28' });
  assert.equal(prazo.pub, '2026-12-29');
  assert.equal(prazo.ini, '2027-01-21');
  assert.equal(prazo.fim, '2027-02-10');
  assert.equal(prazo.sus, 22);
});

test('avisa quando o prazo passa pelo Carnaval sem descontá-lo', () => {
  const dias = calcular({ base: '2026-12-28' }).avisos.map(([dia]) => dia);
  assert.deepEqual(dias, ['2027-02-08', '2027-02-09', '2027-02-10']);
});

test('Justiça Federal desconta segunda e terça de Carnaval', () => {
  assert.equal(calcular({ base: '2026-12-28', jf: true }).fim, '2027-02-12');
});

test('contagem comum em dias úteis', () => {
  assert.equal(calcular({ base: '2026-08-03' }).fim, '2026-08-25');
  assert.equal(calcular({ base: '2026-08-03', jf: true }).fim, '2026-08-26');
});

test('feriado local cadastrado adia o vencimento', () => {
  const feriados = [{ data: '2026-08-10', nome: 'Feriado municipal' }];
  assert.equal(calcular({ base: '2026-08-03' }, feriados).fim, '2026-08-26');
});

test('dias corridos: último dia sem expediente é prorrogado', () => {
  const corridos = { forma: 'ciencia', base: '2026-08-07', tipo: 'corridos' };
  assert.equal(calcular({ ...corridos, dias: 5 }).fim, '2026-08-14');
  const prorrogado = calcular({ ...corridos, dias: 6 });
  assert.equal(prorrogado.fim, '2026-08-17');
  assert.equal(prorrogado.prorrogado, true);
});

test('prazo que atravessa a suspensão continua depois dela', () => {
  const prazo = calcular({ forma: 'pub', base: '2026-12-16', dias: 5 });
  assert.equal(prazo.ini, '2026-12-17');
  assert.equal(prazo.fim, '2027-01-25');
});

test('dados incompletos não geram prazo', () => {
  assert.equal(calcular({ base: '' }), null);
  assert.equal(calcular({ base: '2026-08-03', dias: 0 }), null);
});

test('domingo de Páscoa', () => {
  assert.deepEqual([2024, 2025, 2026, 2027].map(pascoa), [
    '2024-03-31',
    '2025-04-20',
    '2026-04-05',
    '2027-03-28',
  ]);
});
