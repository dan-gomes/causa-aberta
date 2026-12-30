import type { Dados } from './tipos.ts';

/** Formato do arquivo de dados, que é o mesmo do backup. */

const COLECOES = ['processos', 'andamentos', 'agenda', 'calculos'] as const;
const VERSAO = 1;

export const dadosVazios = (): Dados => ({
  processos: {},
  andamentos: {},
  agenda: {},
  calculos: {},
  config: { feriados: [] },
});

export const paraTexto = (dados: Dados): string =>
  JSON.stringify({ versao: VERSAO, ...dados }, null, 1);

export function deTexto(texto: string): Dados {
  const arquivo = JSON.parse(texto);
  if (arquivo?.versao !== VERSAO || !arquivo.processos) throw new Error('Formato desconhecido');
  const dados = dadosVazios();
  for (const colecao of COLECOES) {
    const registros = Object.entries(arquivo[colecao] ?? {}) as [string, object][];
    // Backups da versão 0.1 repetiam o identificador dentro de cada registro.
    dados[colecao] = Object.fromEntries(
      registros.map(([id, registro]) => {
        const { id: _, ...semId } = registro as { id?: string };
        return [id, semId];
      }),
    ) as never;
  }
  dados.config.feriados = arquivo.config?.feriados ?? [];
  return dados;
}
