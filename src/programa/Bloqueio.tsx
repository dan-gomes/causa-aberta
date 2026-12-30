import { useEffect, useState } from 'react';
import type { Atualizacao, Programa } from '../../programa/contrato.ts';

const AVISO = 60_000;
const SINAIS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;

/**
 * Bloqueia depois de um tempo sem uso e quando o sistema suspende.
 * Mostra um aviso no último minuto.
 */
export function Bloqueio({ programa, aoBloquear }: { programa: Programa; aoBloquear(): void }) {
  const [avisando, setAvisando] = useState(false);

  useEffect(() => programa.aoPedirBloqueio(aoBloquear), [programa, aoBloquear]);

  useEffect(() => {
    let ultimoUso = Date.now();
    const usar = () => {
      ultimoUso = Date.now();
      setAvisando(false);
    };
    // Consulta a cada volta, para valer logo que a pessoa mudar o tempo.
    const relogio = setInterval(async () => {
      const { minutosParaBloquear } = await programa.estado();
      if (!minutosParaBloquear) return setAvisando(false);
      const resta = minutosParaBloquear * 60_000 - (Date.now() - ultimoUso);
      if (resta <= 0) aoBloquear();
      else setAvisando(resta <= AVISO);
    }, 5000);
    SINAIS.forEach((sinal) => addEventListener(sinal, usar, { passive: true }));
    return () => {
      clearInterval(relogio);
      SINAIS.forEach((sinal) => removeEventListener(sinal, usar));
    };
  }, [programa, aoBloquear]);

  if (!avisando) return null;
  return (
    <div className="faixa" role="alert">
      O programa será bloqueado em menos de um minuto por falta de uso. Mexa o mouse para continuar.
    </div>
  );
}

export function AvisoDeAtualizacao({
  programa,
  aoReiniciar,
}: {
  programa: Programa;
  aoReiniciar(): void;
}) {
  const [atualizacao, setAtualizacao] = useState<Atualizacao>({ situacao: 'nenhuma' });
  useEffect(() => {
    void programa.atualizacao().then(setAtualizacao);
    return programa.aoAtualizar(setAtualizacao);
  }, [programa]);

  if (atualizacao.situacao === 'nenhuma') return null;
  const pronta = atualizacao.situacao === 'pronta';
  return (
    <div className="faixa" role="status">
      {pronta
        ? `A versão ${atualizacao.versao} está pronta. Ela também é instalada quando você fechar o programa.`
        : `A versão ${atualizacao.versao} está disponível para baixar.`}{' '}
      <button onClick={pronta ? aoReiniciar : () => programa.atualizar()}>
        {pronta ? 'Reiniciar e atualizar' : 'Abrir a página de download'}
      </button>
    </div>
  );
}
