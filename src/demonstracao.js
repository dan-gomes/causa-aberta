import { hoje, somarDias } from './nucleo/datas.js';
import { calcularPrazo } from './nucleo/prazos.js';
import { gerarParcelas } from './nucleo/parcelas.js';

/** Pessoas, empresas e processos inventados. Datas relativas a hoje. */
export function dadosDeDemonstracao() {
  const dia = (n) => somarDias(hoje(), n);
  /** Vencimento de `dias` úteis para algo disponibilizado hoje; nunca cai em dia sem expediente. */
  const contar = (dias, base = hoje()) => {
    const calc = { forma: 'djen', base, dias, tipo: 'uteis', susp: true, jf: false };
    return { data: calcularPrazo(calc).fim, calc };
  };
  const processo = (num, tribunal, cliente, contraria, acao, vara, fase, conferido) => ({
    num,
    tribunal,
    cliente,
    contraria,
    acao,
    vara,
    fase,
    conferido,
    papel: 'Autor',
    valor: '',
    link: '',
    obs: '',
    criado: dia(-60),
  });
  const compromisso = (tipo, titulo, pid, data, extras = {}) => ({
    tipo,
    titulo,
    pid,
    data,
    feito: false,
    criado: dia(-10),
    hora: '',
    local: '',
    resp: '',
    obs: '',
    ...extras,
  });
  return {
    'processos/demo001': processo(
      NUMEROS[0],
      'TJSP',
      'Marina Exemplo',
      'Imobiliária Fictícia',
      'Cobrança de aluguéis',
      '3ª Vara Cível',
      'Conhecimento',
      dia(-2),
    ),
    'processos/demo002': processo(
      NUMEROS[1],
      'TRT3',
      'João Modelo',
      'Transportes Inventados Ltda',
      'Verbas rescisórias',
      '12ª Vara do Trabalho',
      'Recursal',
      dia(-9),
    ),
    'processos/demo003': processo(
      NUMEROS[2],
      'TRF4',
      'Padaria Amostra ME',
      'União',
      'Repetição de indébito',
      '2ª Vara Federal',
      'Cumprimento ou execução',
      '',
    ),
    'andamentos/demo001': {
      itens: [
        { data: dia(-3), hora: '14:20', texto: 'Expedida intimação para réplica' },
        { data: dia(-15), hora: '', texto: 'Juntada de contestação' },
        { data: dia(-40), hora: '', texto: 'Citação confirmada' },
      ],
    },
    'andamentos/demo002': {
      itens: [
        {
          data: dia(-9),
          hora: '09:12',
          texto: 'Recurso ordinário recebido\nRemetidos os autos ao segundo grau',
        },
      ],
    },
    'agenda/demo101': compromisso('prazo', 'Réplica à contestação', 'demo001', contar(15).data, {
      calc: contar(15).calc,
      interna: contar(12).data,
    }),
    'agenda/demo102': compromisso(
      'audiencia',
      'Audiência de instrução',
      'demo002',
      contar(8).data,
      {
        hora: '14:00',
        local: 'Sala 4',
      },
    ),
    'agenda/demo103': compromisso('tarefa', 'Pedir extratos ao cliente', 'demo003', dia(-1), {
      resp: 'Eu',
    }),
    'agenda/demo104': compromisso('prazo', 'Impugnação aos cálculos', 'demo003', contar(5).data, {
      calc: contar(5).calc,
    }),
    'calculos/demo201': {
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
    'config/geral': { feriados: [] },
  };
}

const NUMEROS = [
  '9999991-04.2025.8.26.0999',
  '9999992-14.2024.5.03.0999',
  '9999993-53.2023.4.04.9999',
];
