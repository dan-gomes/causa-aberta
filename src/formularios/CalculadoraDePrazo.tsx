import { Campo, Marcacao, Selecao } from '../componentes/campos.tsx';
import { useApp } from '../estado/app.tsx';
import { formatarData, formatarDataComDia } from '../nucleo/datas.ts';
import { calcularPrazo, type DadosDoPrazo, type Prazo } from '../nucleo/prazos.ts';
import { plural } from '../texto.ts';

const listarDias = (dias: Prazo['avisos']) =>
  dias.map(([dia, nome]) => `${formatarData(dia).slice(0, 5)} ${nome}`).join(', ');

function Resultado({ prazo, forma }: { prazo: Prazo; forma: DadosDoPrazo['forma'] }) {
  const explicacao = [
    forma === 'djen' && `Publicação: ${formatarDataComDia(prazo.pub)}.`,
    `Primeiro dia contado: ${formatarDataComDia(prazo.ini)}.`,
    prazo.sus > 0 && `${plural(prazo.sus, 'dia', 'dias')} de suspensão.`,
    prazo.pulados.length > 0 && `Feriados descontados: ${listarDias(prazo.pulados)}.`,
    prazo.prorrogado && 'O último dia caiu em dia sem expediente e foi prorrogado.',
  ];
  return (
    <div id="res" aria-live="polite">
      <b>Vence {formatarDataComDia(prazo.fim)}</b>
      <p>{explicacao.filter(Boolean).join(' ')}</p>
      {prazo.avisos.length > 0 && (
        <p>
          <strong>Confira no tribunal:</strong> {listarDias(prazo.avisos)}. Aqui contam como dias
          normais. Se não houver expediente, cadastre em Configurações e recalcule.
        </p>
      )}
      <p>Confirme sempre com a certidão do processo e o calendário do tribunal.</p>
    </div>
  );
}

export function CalculadoraDePrazo({
  dados,
  aoMudar,
}: {
  dados: DadosDoPrazo;
  aoMudar(dados: DadosDoPrazo): void;
}) {
  const { feriados } = useApp().dados.config;
  const mudar =
    <C extends keyof DadosDoPrazo>(campo: C) =>
    (valor: DadosDoPrazo[C]) =>
      aoMudar({ ...dados, [campo]: valor });
  const prazo = calcularPrazo(dados, feriados);

  return (
    <fieldset>
      <legend>Calcular o vencimento</legend>
      <Selecao
        id="forma"
        rotulo="Data conhecida"
        valor={dados.forma}
        aoMudar={(forma) => mudar('forma')(forma as DadosDoPrazo['forma'])}
        opcoes={[
          ['djen', 'Disponibilização no DJEN ou diário eletrônico'],
          ['pub', 'Publicação'],
          ['ciencia', 'Intimação, ciência ou juntada'],
        ]}
      />
      <div className="g2">
        <Campo id="base" rotulo="Data" type="date" valor={dados.base} aoMudar={mudar('base')} />
        <Campo
          id="dias"
          rotulo="Prazo em dias"
          type="number"
          min={1}
          max={2000}
          inputMode="numeric"
          valor={dados.dias ? String(dados.dias) : ''}
          aoMudar={(dias) => mudar('dias')(Math.floor(Number(dias)))}
        />
      </div>
      <Selecao
        id="tipo"
        rotulo="Contagem"
        valor={dados.tipo}
        aoMudar={(tipo) => mudar('tipo')(tipo as DadosDoPrazo['tipo'])}
        opcoes={[
          ['uteis', 'Dias úteis'],
          ['corridos', 'Dias corridos'],
        ]}
      />
      <Marcacao
        id="susp"
        rotulo="Suspender de 20/12 a 20/01"
        marcado={dados.susp}
        aoMudar={mudar('susp')}
      />
      <Marcacao
        id="jf"
        rotulo="Usar feriados da Justiça Federal (Lei 5.010/66)"
        marcado={dados.jf}
        aoMudar={mudar('jf')}
      />
      {prazo && <Resultado prazo={prazo} forma={dados.forma} />}
    </fieldset>
  );
}
