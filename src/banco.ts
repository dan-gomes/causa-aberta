import type { Dados } from './tipos.ts';

/** Dados em memória com uma fila de gravação. */
export interface Banco {
  obter(): Dados;
  assinar(ouvinte: () => void): () => void;
  /** Aplica a mudança em uma cópia, grava e só então atualiza a memória. */
  alterar(mudanca: (dados: Dados) => void): Promise<void>;
  /** Relê o disco e avisa se algo mudou por fora. */
  reler(): Promise<void>;
  /** Espera as gravações já pedidas. */
  concluir(): Promise<void>;
}

export interface Disco {
  /** Devolve os dados mais recentes, ou os próprios `atuais` se nada mudou por fora. */
  recentes(atuais: Dados): Promise<Dados>;
  gravar(novos: Dados): Promise<void>;
}

const SEM_DISCO: Disco = { recentes: async (atuais) => atuais, gravar: async () => {} };

export function criarBanco(iniciais: Dados, disco: Disco = SEM_DISCO): Banco {
  let dados = iniciais;
  let fila: Promise<void> = Promise.resolve();
  const ouvintes = new Set<() => void>();

  const publicar = (novos: Dados) => {
    dados = novos;
    ouvintes.forEach((ouvinte) => ouvinte());
  };
  // Uma operação por vez; a falha de uma não impede as seguintes.
  const enfileirar = (operacao: () => Promise<void>) => {
    const vez = fila.catch(() => {}).then(operacao);
    fila = vez;
    return vez;
  };

  return {
    obter: () => dados,
    assinar(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
    alterar: (mudanca) =>
      enfileirar(async () => {
        const novos = structuredClone(await disco.recentes(dados));
        mudanca(novos);
        await disco.gravar(novos);
        publicar(novos);
      }),
    reler: () =>
      enfileirar(async () => {
        const recentes = await disco.recentes(dados);
        if (recentes !== dados) publicar(recentes);
      }).catch(() => {}),
    concluir: () => fila.catch(() => {}),
  };
}
