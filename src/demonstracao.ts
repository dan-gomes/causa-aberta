import { hoje, somarDias } from './nucleo/datas.ts';
import { gerarParcelas } from './nucleo/parcelas.ts';
import { calcularPrazo, type DadosDoPrazo } from './nucleo/prazos.ts';
import type { Compromisso, Dados, Processo, TipoDeCompromisso } from './tipos.ts';

/** Pessoas, empresas e processos inventados. Datas relativas a hoje. */
export function dadosDeDemonstracao(): Dados {
  const dia = (n: number) => somarDias(hoje(), n);
  /** Vencimento em dias úteis de algo disponibilizado hoje; nunca cai em dia sem expediente. */
  const contar = (dias: number) => {
    const calc: DadosDoPrazo = {
      forma: 'djen',
      base: hoje(),
      dias,
      tipo: 'uteis',
      susp: true,
      jf: false,
    };
    return { calc, data: calcularPrazo(calc)!.fim };
  };
  const processo = (dados: Omit<Processo, 'criado'>): Processo => ({ ...dados, criado: dia(-60) });
  const compromisso = (
    tipo: TipoDeCompromisso,
    titulo: string,
    pid: string,
    dados: Partial<Compromisso>,
  ): Compromisso => ({ tipo, titulo, pid, feito: false, criado: dia(-10), ...dados });

  return {
    processos: {
      demo001: processo({
        num: '9999991-04.2025.8.26.0999',
        tribunal: 'TJSP',
        cliente: 'Marina Exemplo',
        contraria: 'Imobiliária Fictícia',
        papel: 'Autor',
        acao: 'Cobrança de aluguéis',
        vara: '3ª Vara Cível',
        fase: 'Conhecimento',
        conferido: dia(-2),
      }),
      demo002: processo({
        num: '9999992-14.2024.5.03.0999',
        tribunal: 'TRT3',
        cliente: 'João Modelo',
        contraria: 'Transportes Inventados Ltda',
        papel: 'Autor',
        acao: 'Verbas rescisórias',
        vara: '12ª Vara do Trabalho',
        fase: 'Recursal',
        conferido: dia(-9),
      }),
      demo003: processo({
        num: '9999993-53.2023.4.04.9999',
        tribunal: 'TRF4',
        cliente: 'Padaria Amostra ME',
        contraria: 'União',
        papel: 'Autor',
        acao: 'Repetição de indébito',
        vara: '2ª Vara Federal',
        fase: 'Cumprimento ou execução',
      }),
    },
    andamentos: {
      demo001: {
        itens: [
          { data: dia(-3), hora: '14:20', texto: 'Expedida intimação para réplica' },
          { data: dia(-15), hora: '', texto: 'Juntada de contestação' },
          { data: dia(-40), hora: '', texto: 'Citação confirmada' },
        ],
      },
      demo002: {
        itens: [
          {
            data: dia(-9),
            hora: '09:12',
            texto: 'Recurso ordinário recebido\nRemetidos os autos ao segundo grau',
          },
        ],
      },
    },
    agenda: {
      demo101: compromisso('prazo', 'Réplica à contestação', 'demo001', {
        ...contar(15),
        interna: contar(12).data,
      }),
      demo102: compromisso('audiencia', 'Audiência de instrução', 'demo002', {
        data: contar(8).data,
        hora: '14:00',
        local: 'Sala 4',
      }),
      demo103: compromisso('tarefa', 'Pedir extratos ao cliente', 'demo003', {
        data: dia(-1),
        resp: 'Eu',
      }),
      demo104: compromisso('prazo', 'Impugnação aos cálculos', 'demo003', contar(5)),
    },
    calculos: {
      demo201: {
        titulo: 'Aluguéis em atraso',
        pid: 'demo001',
        indice: 'IPCA',
        mesFim: '',
        semIni: false,
        juros: 'legal',
        taxa: 1,
        antes: 0,
        jurosDe: 'venc',
        dataJuros: '',
        dataCalc: hoje(),
        multa: 10,
        hon: 10,
        parcelas: gerarParcelas({
          inicio: '2025-01-10',
          valor: 1850,
          quantidade: 10,
          descricao: 'Aluguel',
        }),
        total: null,
        alterado: '',
      },
    },
    config: { feriados: [] },
  };
}
