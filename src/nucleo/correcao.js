import { diaNoMes, diasNoMes, diferencaEmDias, paraData, somarMeses } from './datas.js';

/** Índices de preços e respectivas séries no SGS do Banco Central. */
export const INDICES = {
  IPCA: { serie: 433, nome: 'IPCA (IBGE)' },
  INPC: { serie: 188, nome: 'INPC (IBGE)' },
  'IGP-M': { serie: 28655, nome: 'IGP-M (FGV)' },
  'IGP-DI': { serie: 190, nome: 'IGP-DI (FGV)' },
  'IPCA-E': { serie: 10764, nome: 'IPCA-E (IBGE)' },
  'IPC-BR': { serie: 191, nome: 'IPC-Brasil (FGV)' },
  'IPC-SP': { serie: 193, nome: 'IPC-SP (Fipe)' },
};
export const SERIE_TAXA_LEGAL = 29543;
export const INICIO_TAXA_LEGAL = '2024-08-30';
export const INICIO_DO_REAL = '1994-07-01';

export class ErroDeCalculo extends Error {
  /** @param {'indice'|'taxaLegal'|'moeda'} motivo @param {string} quando mês ou data do problema */
  constructor(motivo, quando) {
    super(`${motivo}: ${quando}`);
    this.motivo = motivo;
    this.quando = quando;
  }
}

const arredondar = (valor, casas) => Math.round(valor * 10 ** casas) / 10 ** casas;
export const centavos = (valor) => Math.round((valor + Number.EPSILON) * 100) / 100;
export const somar = (itens, campo) =>
  centavos(itens.reduce((total, item) => total + (item[campo] || 0), 0));

/** Último mês com variação divulgada. */
export const ultimoMes = (variacoes) => Object.keys(variacoes).sort().at(-1);

/**
 * Fator de correção: produto das variações mensais, incluindo o primeiro e o último mês,
 * com 7 casas decimais, como na Calculadora do Cidadão.
 * @param {Record<string, number>} variacoes percentual de cada mês (AAAA-MM)
 */
export function fatorDeCorrecao(variacoes, mesInicial, mesFinal) {
  let fator = 1;
  for (let mes = mesInicial; mes <= mesFinal; mes = somarMeses(mes, 1)) {
    if (variacoes[mes] === undefined) throw new ErroDeCalculo('indice', mes);
    fator *= 1 + variacoes[mes] / 100;
  }
  return arredondar(fator, 7);
}

/**
 * Percentual da Taxa Legal entre duas datas (Resolução CMN 5.171/2024): juros simples,
 * proporcionais aos dias corridos de cada mês, sem contar o dia final.
 */
export function percentualTaxaLegal(taxas, inicio, fim) {
  let total = 0;
  const [mesInicial, mesFinal] = [inicio.slice(0, 7), fim.slice(0, 7)];
  for (let mes = mesInicial; mes <= mesFinal; mes = somarMeses(mes, 1)) {
    const diasDoMes = diasNoMes(mes);
    const primeiro = mes === mesInicial ? +inicio.slice(8) : 1;
    const limite = mes === mesFinal ? +fim.slice(8) : diasDoMes + 1;
    const dias = limite - primeiro;
    if (dias <= 0) continue;
    if (taxas[mes] === undefined) throw new ErroDeCalculo('taxaLegal', mes);
    total += dias === diasDoMes ? taxas[mes] : arredondar((taxas[mes] * dias) / diasDoMes, 6);
  }
  return arredondar(total, 6);
}

/** Meses completos entre duas datas, mais os dias restantes divididos por 30. */
export function mesesEntre(inicio, fim) {
  if (fim <= inicio) return 0;
  const [de, ate] = [paraData(inicio), paraData(fim)];
  let meses = (ate.getFullYear() - de.getFullYear()) * 12 + ate.getMonth() - de.getMonth();
  const aniversario = (n) => diaNoMes(somarMeses(inicio.slice(0, 7), n), de.getDate());
  if (aniversario(meses) > fim) meses--;
  return meses + diferencaEmDias(fim, aniversario(meses)) / 30;
}

/** Percentual de juros de uma parcela e se há período anterior à Taxa Legal sem percentual. */
function jurosDaParcela(calculo, vencimento, taxas) {
  if (!calculo.juros) return { percentual: 0, semJurosAntes: false };

  const fixa = calculo.jurosDe === 'fixa' && calculo.dataJuros > vencimento;
  let inicio = fixa ? calculo.dataJuros : vencimento;
  const fim = calculo.dataCalc;
  if (fim <= inicio) return { percentual: 0, semJurosAntes: false };

  if (calculo.juros === 'fixo') {
    return { percentual: (calculo.taxa || 0) * mesesEntre(inicio, fim), semJurosAntes: false };
  }

  let percentual = 0;
  const semJurosAntes = inicio < INICIO_TAXA_LEGAL && !calculo.antes;
  if (inicio < INICIO_TAXA_LEGAL) {
    const limite = fim < INICIO_TAXA_LEGAL ? fim : INICIO_TAXA_LEGAL;
    percentual = (calculo.antes || 0) * mesesEntre(inicio, limite);
    inicio = INICIO_TAXA_LEGAL;
  }
  if (fim > inicio) percentual += percentualTaxaLegal(taxas, inicio, fim);
  return { percentual, semJurosAntes };
}

/**
 * Atualiza cada parcela de um cálculo. Juros e multa incidem sobre o valor corrigido.
 * Parcelas incompletas devolvem null na mesma posição.
 */
export function atualizarParcelas(calculo, variacoes, taxas) {
  return calculo.parcelas.map(({ data, valor }) => {
    if (!data || !(valor > 0)) return null;
    if (data < INICIO_DO_REAL) throw new ErroDeCalculo('moeda', data);

    const mesDoVencimento = data.slice(0, 7);
    const mesInicial = calculo.semIni ? somarMeses(mesDoVencimento, 1) : mesDoVencimento;
    const fator = fatorDeCorrecao(variacoes, mesInicial, calculo.mesFim);
    const corrigido = centavos(valor * fator);
    const { percentual, semJurosAntes } = jurosDaParcela(calculo, data, taxas);
    const juros = centavos((corrigido * percentual) / 100);
    const multa = centavos((corrigido * (calculo.multa || 0)) / 100);
    const total = centavos(corrigido + juros + multa);
    return { fator, corrigido, percentual, juros, multa, total, semJurosAntes };
  });
}

/** Totais do cálculo. Honorários incidem sobre a soma de corrigido, juros e multa. */
export function totalizar(calculo, resultados) {
  const validos = resultados.filter(Boolean);
  const original = somar(
    calculo.parcelas.filter((_, i) => resultados[i]),
    'valor',
  );
  const [corrigido, juros, multa] = ['corrigido', 'juros', 'multa'].map((c) => somar(validos, c));
  const subtotal = centavos(corrigido + juros + multa);
  const honorarios = centavos((subtotal * (calculo.hon || 0)) / 100);
  return { original, corrigido, juros, multa, honorarios, total: centavos(subtotal + honorarios) };
}
