import { useEffect, useState } from 'react';
import { buscarIndice, type Indice } from '../../indices.ts';
import { INDICES, SERIE_TAXA_LEGAL, type NomeDoIndice } from '../../nucleo/correcao.ts';

export type EstadoDosIndices =
  | { situacao: 'buscando' }
  | { situacao: 'falhou' }
  | { situacao: 'pronto'; correcao: Indice; taxaLegal?: Indice };

const buscar = (indice: NomeDoIndice, comTaxaLegal: boolean, forcar = false) =>
  Promise.all([
    buscarIndice(INDICES[indice].serie, forcar),
    comTaxaLegal ? buscarIndice(SERIE_TAXA_LEGAL, forcar) : undefined,
  ]);

/** Séries usadas pelo cálculo e uma função que as baixa de novo. */
export function useIndices(indice: NomeDoIndice, comTaxaLegal: boolean) {
  const [pedido, setPedido] = useState(0);
  const chave = `${indice}|${comTaxaLegal}|${pedido}`;
  const [resposta, setResposta] = useState<{ chave: string; estado: EstadoDosIndices }>();

  useEffect(() => {
    let atual = true;
    const responder = (estado: EstadoDosIndices) => {
      if (atual) setResposta({ chave, estado });
    };
    buscar(indice, comTaxaLegal).then(
      ([correcao, taxaLegal]) => responder({ situacao: 'pronto', correcao, taxaLegal }),
      () => responder({ situacao: 'falhou' }),
    );
    return () => {
      atual = false; // chegou depois de a pessoa trocar o índice
    };
  }, [chave, indice, comTaxaLegal]);

  const atualizar = async () => {
    await buscar(indice, comTaxaLegal, true).catch(() => {});
    setPedido((n) => n + 1);
  };
  const estado: EstadoDosIndices =
    resposta?.chave === chave ? resposta.estado : { situacao: 'buscando' };
  return [estado, atualizar] as const;
}
