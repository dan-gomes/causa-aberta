import {
  INDICES,
  SERIE_TAXA_LEGAL,
  type ParcelaAtualizada,
  type Totais,
} from '../../nucleo/correcao.ts';
import { formatarData, formatarMes, hoje } from '../../nucleo/datas.ts';
import { comCentavos, percentual, reais } from '../../texto.ts';
import type { CalculoSalvo, Processo } from '../../tipos.ts';

export type Conta = Omit<CalculoSalvo, 'total' | 'alterado'>;

export const formatarFator = (fator: number) =>
  fator.toLocaleString('pt-BR', { minimumFractionDigits: 7 });
const formatarPercentual = (valor: number) =>
  valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 6 });

/** Totais na ordem de leitura, sem as linhas que não se aplicam. */
export function linhasDosTotais(conta: Conta, totais: Totais): [string, number][] {
  const linhas: [string, number, boolean][] = [
    ['Valor original', totais.original, true],
    ['Valor corrigido', totais.corrigido, true],
    ['Juros', totais.juros, conta.juros !== ''],
    [`Multa de ${percentual(conta.multa)}%`, totais.multa, conta.multa > 0],
    [`Honorários de ${percentual(conta.hon)}%`, totais.honorarios, conta.hon > 0],
    ['Total', totais.total, true],
  ];
  return linhas.filter(([, , aplica]) => aplica).map(([nome, valor]) => [nome, valor]);
}

/** Explica a conta em um parágrafo, para acompanhar a memória de cálculo. */
export function metodologia(conta: Conta) {
  const { nome, serie } = INDICES[conta.indice];
  const inicio = conta.semIni
    ? 'a partir do mês seguinte ao vencimento'
    : 'incluído o mês do vencimento';
  const frases = [
    `Correção pelo ${nome}, série ${serie} do Banco Central, até ${formatarMes(conta.mesFim)}, ` +
      `pelo produto das variações mensais, ${inicio}.`,
  ];
  if (conta.juros) {
    const antes = conta.antes ? `, e de ${percentual(conta.antes)}% ao mês até 29/08/2024` : '';
    const taxa =
      conta.juros === 'legal'
        ? `pela Taxa Legal (Lei 14.905/2024 e Resolução CMN 5.171/2024, série ${SERIE_TAXA_LEGAL})${antes}`
        : `de ${percentual(conta.taxa) || 0}% ao mês`;
    const desde =
      conta.jurosDe === 'fixa'
        ? `de ${formatarData(conta.dataJuros)} ou do vencimento, se posterior`
        : 'do vencimento de cada parcela';
    frases.push(
      `Juros simples ${taxa}, contados ${desde} até ${formatarData(conta.dataCalc)}, ` +
        'sobre o valor corrigido.',
    );
  }
  if (conta.multa) frases.push(`Multa de ${percentual(conta.multa)}% sobre o valor corrigido.`);
  if (conta.hon) {
    frases.push(
      `Honorários de ${percentual(conta.hon)}% sobre a soma de valor corrigido, juros e multa.`,
    );
  }
  return frases.join(' ');
}

/** Tabela da memória, com o cabeçalho na primeira linha. */
export function tabela(conta: Conta, resultados: (ParcelaAtualizada | null)[]): string[][] {
  const comJuros = conta.juros !== '';
  const comMulta = conta.multa > 0;
  const cabecalho = [
    'Vencimento',
    'Descrição',
    'Valor',
    'Fator',
    'Corrigido',
    ...(comJuros ? ['Juros (%)', 'Juros'] : []),
    ...(comMulta ? ['Multa'] : []),
    'Total',
  ];
  const linhas = conta.parcelas.flatMap((parcela, i) => {
    const r = resultados[i];
    if (!r) return [];
    return [
      [
        formatarData(parcela.data),
        parcela.desc,
        comCentavos(parcela.valor),
        formatarFator(r.fator),
        comCentavos(r.corrigido),
        ...(comJuros ? [formatarPercentual(r.percentual), comCentavos(r.juros)] : []),
        ...(comMulta ? [comCentavos(r.multa)] : []),
        comCentavos(r.total),
      ],
    ];
  });
  return [cabecalho, ...linhas];
}

/** Memória, totais e metodologia em células, para planilha ou texto. */
export const memoriaEmCelulas = (
  conta: Conta,
  resultados: (ParcelaAtualizada | null)[],
  totais: Totais,
): string[][] => [
  ...tabela(conta, resultados),
  [],
  ...linhasDosTotais(conta, totais).map(([nome, valor]) => [nome, comCentavos(valor)]),
  [],
  [metodologia(conta)],
];

const DIREITA = { textAlign: 'right' } as const;
const PRIMEIRA_NUMERICA = 2;

/** Versão para imprimir e para colar no Word, por isso com estilos no próprio elemento. */
export function Memoria({
  conta,
  resultados,
  totais,
  processo,
}: {
  conta: Conta;
  resultados: (ParcelaAtualizada | null)[];
  totais: Totais;
  processo?: Processo;
}) {
  const [cabecalho, ...linhas] = tabela(conta, resultados);
  const alinhar = (coluna: number) => (coluna >= PRIMEIRA_NUMERICA ? DIREITA : undefined);
  return (
    <>
      <h1>{conta.titulo || 'Memória de cálculo'}</h1>
      {processo && (
        <p>
          Processo {processo.num}
          {processo.cliente && `, ${processo.cliente}`}
          {processo.contraria && ` x ${processo.contraria}`}
        </p>
      )}
      <table border={1} cellSpacing={0} cellPadding={4}>
        <thead>
          <tr>
            {cabecalho.map((texto, coluna) => (
              <th key={texto} style={alinhar(coluna)}>
                {texto}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha, i) => (
            <tr key={i}>
              {linha.map((texto, coluna) => (
                <td key={coluna} style={alinhar(coluna)}>
                  {texto}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <table className="rs">
        <tbody>
          {linhasDosTotais(conta, totais).map(([nome, valor]) => (
            <tr key={nome}>
              <td>{nome}</td>
              <td style={DIREITA}>{reais(valor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{metodologia(conta)}</p>
      <p>Calculado em {formatarData(hoje())}.</p>
    </>
  );
}
