/**
 * Banco de registros em memória com gravação delegada.
 * Imita uma API de documentos (doc/collection/onSnapshot) para que a interface
 * não precise saber onde os dados ficam.
 */

const copiar = (valor) => JSON.parse(JSON.stringify(valor));

/**
 * @param {object} iniciais registros por caminho
 * @param {object} [disco]
 * @param {(registros: object) => Promise<object>} [disco.antes] devolve o estado mais recente
 * @param {(registros: object) => Promise<void>} [disco.gravar] persiste o novo estado
 */
export function criarBanco(iniciais, { antes = async (r) => r, gravar = async () => {} } = {}) {
  let registros = iniciais;
  let fila = Promise.resolve();
  const ouvintes = [];

  const fotografar = (colecao) => ({
    docs: Object.keys(registros)
      .filter((caminho) => caminho.startsWith(`${colecao}/`))
      .map((caminho) => ({
        id: caminho.slice(colecao.length + 1),
        data: () => registros[caminho],
      })),
    metadata: { fromCache: false },
  });
  const notificar = () => ouvintes.forEach(([colecao, funcao]) => funcao(fotografar(colecao)));

  // Uma gravação por vez; o estado em memória só muda depois que a gravação dá certo.
  const alterar = (mudanca) => {
    const vez = fila
      .catch(() => {})
      .then(async () => {
        const novos = { ...(await antes(registros)) };
        mudanca(novos);
        await gravar(novos);
        registros = novos;
        notificar();
      });
    fila = vez;
    return vez;
  };

  return {
    doc: (caminho) => ({
      set: (dados) => alterar((r) => (r[caminho] = copiar(dados))),
      update: (dados) =>
        alterar((r) => {
          if (!r[caminho]) throw Object.assign(new Error('Não existe'), { code: 'ausente' });
          r[caminho] = { ...r[caminho], ...copiar(dados) };
        }),
      delete: () => alterar((r) => delete r[caminho]),
    }),
    collection: (colecao) => ({
      onSnapshot(funcao) {
        ouvintes.push([colecao, funcao]);
        queueMicrotask(() => funcao(fotografar(colecao)));
      },
    }),
    /** Relê o disco e avisa a interface se algo mudou por fora. */
    atualizar() {
      fila = fila
        .catch(() => {})
        .then(async () => {
          const recentes = await antes(registros);
          if (recentes === registros) return;
          registros = recentes;
          notificar();
        })
        .catch(() => {});
      return fila;
    },
  };
}
