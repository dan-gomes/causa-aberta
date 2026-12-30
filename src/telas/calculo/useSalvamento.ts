import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../estado/app.tsx';
import { novoId } from '../../texto.ts';
import type { CalculoSalvo } from '../../tipos.ts';

const ESPERA = 900;
type Conteudo = Omit<CalculoSalvo, 'alterado'>;

/**
 * Salva o cálculo sozinho, um instante depois da última mudança e ao sair da tela.
 * Só grava depois que `marcar` for chamada: abrir um cálculo não o altera.
 */
export function useSalvamento(idInicial: string | null, conteudo: Conteudo) {
  const { salvar } = useApp();
  const [situacao, setSituacao] = useState(
    idInicial ? 'Salvo' : 'O cálculo é salvo sozinho quando houver parcelas.',
  );
  const id = useRef(idInicial);
  const pendente = useRef(false);
  const naTela = useRef(true);
  const ultimo = useRef(conteudo);

  const gravar = useCallback(async () => {
    const vazio = !id.current && !ultimo.current.parcelas.length;
    if (!pendente.current || vazio) return;
    pendente.current = false;
    if (!id.current) {
      id.current = novoId();
      if (naTela.current) history.replaceState(null, '', `#calc-${id.current}`);
    }
    const destino = id.current;
    const calculo = { ...ultimo.current, alterado: new Date().toISOString() };
    setSituacao('Salvando…');
    const gravou = await salvar((dados) => {
      dados.calculos[destino] = calculo;
    });
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setSituacao(gravou ? `Salvo às ${hora}` : 'Não foi salvo');
  }, [salvar]);

  const texto = JSON.stringify(conteudo);
  useEffect(() => {
    ultimo.current = JSON.parse(texto);
    if (!pendente.current) return;
    const tempo = setTimeout(gravar, ESPERA);
    return () => clearTimeout(tempo);
  }, [texto, gravar]);

  useEffect(() => {
    naTela.current = true;
    const aoFechar = (evento: BeforeUnloadEvent) => {
      if (pendente.current && ultimo.current.parcelas.length) evento.preventDefault();
    };
    addEventListener('beforeunload', aoFechar);
    return () => {
      naTela.current = false;
      removeEventListener('beforeunload', aoFechar);
      void gravar();
    };
  }, [gravar]);

  return {
    situacao,
    id,
    marcar: useCallback(() => {
      pendente.current = true;
    }, []),
    /** Descarta mudanças ainda não gravadas. */
    desistir: () => {
      pendente.current = false;
    },
  };
}
