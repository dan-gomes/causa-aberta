import { comIds, nomeDoProcesso, proximoCompromisso, ultimoAndamento } from './consultas.ts';
import { formatarData, somarDias } from './nucleo/datas.ts';
import { TIPOS, type Dados } from './tipos.ts';

/** Entrega um arquivo gerado na página como download. */
export function baixar(nome: string, conteudo: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([conteudo]));
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 20_000);
}

/** Célula entre aspas. O apóstrofo impede que o Excel execute o texto como fórmula. */
function celula(valor?: string) {
  const texto = valor ?? '';
  const seguro = /^[=+\-@]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

/** Planilha no formato que o Excel em português abre direto: ponto e vírgula e BOM. */
export const paraCsv = (linhas: (string | undefined)[][]) =>
  '\ufeff' + linhas.map((linha) => linha.map(celula).join(';')).join('\r\n');

const COLUNAS = [
  'Número',
  'Tribunal',
  'Cliente',
  'Parte contrária',
  'Ação',
  'Vara',
  'Fase',
  'Último andamento',
  'Data',
  'Próximo compromisso',
  'Data',
  'Conferido em',
];

export const planilhaDeProcessos = (dados: Dados) =>
  paraCsv([
    COLUNAS,
    ...comIds(dados.processos).map((p) => {
      const ultimo = ultimoAndamento(dados, p.id);
      const proximo = proximoCompromisso(dados, p.id);
      return [
        p.num,
        p.tribunal,
        p.cliente,
        p.contraria,
        p.acao,
        p.vara,
        p.fase,
        ultimo?.texto,
        formatarData(ultimo?.data),
        proximo?.titulo,
        formatarData(proximo?.data),
        formatarData(p.conferido),
      ];
    }),
  ]);

/* ---------- Calendário (RFC 5545) ---------- */

const escaparIcs = (texto: string) => texto.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');

/** Quebra linhas em até 75 bytes, sem partir caracteres acentuados. */
function dobrar(linha: string) {
  const codificador = new TextEncoder();
  const partes: string[] = [];
  let parte = '';
  let bytes = 0;
  for (const caractere of linha) {
    const tamanho = codificador.encode(caractere).length;
    if (bytes + tamanho > 73) {
      partes.push(parte);
      parte = ' ';
      bytes = 1;
    }
    parte += caractere;
    bytes += tamanho;
  }
  return [...partes, parte].join('\r\n');
}

export function calendario(dados: Dados, agora = new Date()) {
  const carimbo = agora.toISOString().replace(/[-:]|\.\d+/g, '');
  const semTracos = (iso: string) => iso.replace(/-/g, '');
  const eventos = comIds(dados.agenda).flatMap((c) => {
    if (c.feito || !c.data) return [];
    const processo = c.pid ? dados.processos[c.pid] : undefined;
    const resumo = `${TIPOS[c.tipo]}: ${c.titulo}${processo ? ` - ${nomeDoProcesso(processo)}` : ''}`;
    const descricao = [processo?.num, c.obs].filter(Boolean).join('\n');
    return [
      'BEGIN:VEVENT',
      `UID:${c.id}@causa-aberta`,
      `DTSTAMP:${carimbo}`,
      ...(c.hora
        ? [`DTSTART:${semTracos(c.data)}T${c.hora.replace(':', '')}00`, 'DURATION:PT1H']
        : [
            `DTSTART;VALUE=DATE:${semTracos(c.data)}`,
            `DTEND;VALUE=DATE:${semTracos(somarDias(c.data, 1))}`,
          ]),
      `SUMMARY:${escaparIcs(resumo)}`,
      `DESCRIPTION:${escaparIcs(descricao)}`,
      ...(c.local ? [`LOCATION:${escaparIcs(c.local)}`] : []),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Lembrete',
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT',
    ];
  });
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Causa Aberta//PT-BR',
    ...eventos,
    'END:VCALENDAR',
  ];
  return linhas.map(dobrar).join('\r\n') + '\r\n';
}
