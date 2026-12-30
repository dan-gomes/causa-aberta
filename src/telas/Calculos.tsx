import { LinhaDoCalculo } from '../componentes/LinhaDoCalculo.tsx';
import { comIds } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { ir } from '../estado/rota.ts';

export function Calculos() {
  const calculos = comIds(useApp().dados.calculos).sort((a, b) =>
    (b.alterado ?? '').localeCompare(a.alterado ?? ''),
  );
  const novo = (
    <button className="pri" onClick={() => ir('calc-novo')}>
      Novo cálculo
    </button>
  );
  return (
    <section id="v-calculos">
      <div className="row entre intro">
        <p className="m">Correção pelos índices do Banco Central, com juros, multa e honorários.</p>
        {calculos.length > 0 && novo}
      </div>
      <div id="calcs" className="tb">
        {calculos.map((calculo) => (
          <LinhaDoCalculo key={calculo.id} calculo={calculo} />
        ))}
        {!calculos.length && (
          <div className="vazio">
            <h3>Atualize todas as parcelas de uma vez</h3>
            <p>
              Cole a lista do Excel ou gere parcelas iguais. O sistema busca os índices no Banco
              Central, corrige cada parcela, soma juros, multa e honorários e monta a memória de
              cálculo.
            </p>
            {novo}
          </div>
        )}
      </div>
    </section>
  );
}
