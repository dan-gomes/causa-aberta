/**
 * Formato do arquivo de dados. Internamente, cada registro tem um caminho "colecao/id".
 * No disco, o arquivo agrupa os registros por coleção e é o mesmo do backup.
 */

const COLECOES = ['processos', 'andamentos', 'agenda', 'calculos'];
const VERSAO = 1;

export function paraTexto(registros) {
  const arquivo = { versao: VERSAO };
  for (const colecao of COLECOES) arquivo[colecao] = {};
  arquivo.config = registros['config/geral'] ?? { feriados: [] };
  for (const [caminho, valor] of Object.entries(registros)) {
    const [colecao, id] = caminho.split('/');
    if (COLECOES.includes(colecao)) arquivo[colecao][id] = valor;
  }
  return JSON.stringify(arquivo, null, 1);
}

export function deTexto(texto) {
  const arquivo = JSON.parse(texto);
  if (arquivo.versao !== VERSAO || !arquivo.processos) throw new Error('Formato desconhecido');
  const registros = {};
  for (const colecao of COLECOES) {
    for (const [id, valor] of Object.entries(arquivo[colecao] ?? {})) {
      const { id: _, ...semId } = valor;
      registros[`${colecao}/${id}`] = semId;
    }
  }
  registros['config/geral'] = { feriados: arquivo.config?.feriados ?? [] };
  return registros;
}
