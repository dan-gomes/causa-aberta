import { memo, useState, type ClipboardEvent } from 'react';
import { centavos, type ParcelaAtualizada } from '../../nucleo/correcao.ts';
import { lerNumero, type Parcela } from '../../nucleo/parcelas.ts';
import { comCentavos } from '../../texto.ts';
import { formatarFator } from './memoria.tsx';

export type Linha = Parcela & { chave: number };

interface Props {
  linha: Linha;
  posicao: number;
  resultado: ParcelaAtualizada | null;
  comJuros: boolean;
  focar: boolean;
  aoMudar(chave: number, mudanca: Partial<Parcela>): void;
  aoRemover(linha: Linha, posicao: number): void;
  aoColar(evento: ClipboardEvent<HTMLInputElement>): void;
}

export const LinhaDeParcela = memo(function LinhaDeParcela(props: Props) {
  const { linha, posicao, resultado, comJuros, focar, aoMudar, aoRemover, aoColar } = props;
  const [valor, setValor] = useState(linha.valor ? comCentavos(linha.valor) : '');
  return (
    <tr>
      <td>
        <input
          type="date"
          aria-label="Vencimento"
          autoFocus={focar}
          value={linha.data}
          onChange={(e) => aoMudar(linha.chave, { data: e.target.value })}
          onPaste={aoColar}
        />
      </td>
      <td>
        <input
          aria-label="Descrição"
          value={linha.desc}
          onChange={(e) => aoMudar(linha.chave, { desc: e.target.value })}
          onPaste={aoColar}
        />
      </td>
      <td>
        <input
          className="r num"
          data-k="valor"
          inputMode="decimal"
          aria-label="Valor"
          value={valor}
          onChange={(e) => {
            setValor(e.target.value);
            aoMudar(linha.chave, { valor: centavos(lerNumero(e.target.value)) || 0 });
          }}
          onBlur={() => linha.valor > 0 && setValor(comCentavos(linha.valor))}
          onPaste={aoColar}
        />
      </td>
      <td className="r num">{resultado && formatarFator(resultado.fator)}</td>
      <td className="r num">{resultado && comCentavos(resultado.corrigido)}</td>
      <td
        className="r num"
        title={
          resultado && comJuros
            ? `${resultado.percentual.toLocaleString('pt-BR', { maximumFractionDigits: 6 })}%`
            : undefined
        }
      >
        {resultado && comJuros && comCentavos(resultado.juros)}
      </td>
      <td className="r num">{resultado && comCentavos(resultado.total)}</td>
      <td>
        <button
          className="txt x"
          aria-label="Remover parcela"
          onClick={() => aoRemover(linha, posicao)}
        >
          ×
        </button>
      </td>
    </tr>
  );
});
