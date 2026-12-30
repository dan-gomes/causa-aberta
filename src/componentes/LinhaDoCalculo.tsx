import { nomeDoProcesso } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { formatarMes } from '../nucleo/datas.ts';
import { plural, reais } from '../texto.ts';
import type { CalculoSalvo, ComId } from '../tipos.ts';

export function LinhaDoCalculo({ calculo }: { calculo: ComId<CalculoSalvo> }) {
  const processo = useApp().dados.processos[calculo.pid];
  const detalhes = [
    processo && nomeDoProcesso(processo),
    calculo.indice + (calculo.mesFim ? ` até ${formatarMes(calculo.mesFim)}` : ''),
    plural(calculo.parcelas.length, 'parcela', 'parcelas'),
  ];
  return (
    <a className="lc" href={`#calc-${calculo.id}`}>
      <div>
        <strong>{calculo.titulo || 'Cálculo sem título'}</strong>
        <div className="m">{detalhes.filter(Boolean).join(' · ')}</div>
      </div>
      <b className="num">{calculo.total !== null && reais(calculo.total)}</b>
    </a>
  );
}
