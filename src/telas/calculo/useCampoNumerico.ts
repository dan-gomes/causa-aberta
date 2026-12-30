import { useState } from 'react';
import { lerNumero } from '../../nucleo/parcelas.ts';
import { percentual } from '../../texto.ts';

/** Guarda o que a pessoa digita ("1,") e entrega o número correspondente; inválido vira zero. */
export function useCampoNumerico(valor: number, aoMudar: (valor: number) => void) {
  const [texto, setTexto] = useState(() => percentual(valor));
  const mudar = (digitado: string) => {
    setTexto(digitado);
    const numero = lerNumero(digitado);
    aoMudar(numero > 0 ? numero : 0);
  };
  return [texto, mudar] as const;
}
