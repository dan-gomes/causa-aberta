import { useState } from 'react';
import { useApp } from '../estado/app.tsx';
import {
  DIAS_DA_SEMANA,
  diasNoMes,
  ehFimDeSemana,
  formatarData,
  paraData,
  somarMeses,
} from '../nucleo/datas.ts';
import { emSuspensao, feriado } from '../nucleo/feriados.ts';
import { plural } from '../texto.ts';
import type { Compromisso, TipoDeCompromisso } from '../tipos.ts';

const NOMES: Record<TipoDeCompromisso, [string, string]> = {
  prazo: ['prazo', 'prazos'],
  audiencia: ['audiência', 'audiências'],
  tarefa: ['tarefa', 'tarefas'],
};
const ORDEM = Object.keys(NOMES) as TipoDeCompromisso[];

export function Calendario({
  itens,
  hoje,
  dia,
  aoEscolher,
}: {
  itens: Compromisso[];
  hoje: string;
  dia: string | null;
  aoEscolher(dia: string | null): void;
}) {
  const { feriados } = useApp().dados.config;
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const primeiro = paraData(`${mes}-01`);

  const contarTipos = (data: string) =>
    ORDEM.map(
      (tipo) =>
        [tipo, itens.filter((c) => !c.feito && c.data === data && c.tipo === tipo).length] as const,
    ).filter(([, quantos]) => quantos);

  const celula = (numero: number) => {
    const data = `${mes}-${String(numero).padStart(2, '0')}`;
    const nome = feriado(data, feriados);
    const tipos = contarTipos(data);
    const classes = [
      (ehFimDeSemana(data) || nome || emSuspensao(data)) && 'off',
      data === hoje && 'hoje',
      data === dia && 'sel',
    ];
    const descricao = [
      formatarData(data),
      nome,
      ...tipos.map(([tipo, quantos]) => plural(quantos, ...NOMES[tipo])),
    ];
    return (
      <button
        key={data}
        className={classes.filter(Boolean).join(' ')}
        title={nome ?? undefined}
        aria-label={descricao.filter(Boolean).join(', ')}
        aria-pressed={data === dia}
        onClick={() => aoEscolher(data === dia ? null : data)}
      >
        {numero}
        <span className="dots">
          {tipos.map(([tipo, quantos]) => (
            <span key={tipo} className={`dot ${tipo}`}>
              {quantos}
            </span>
          ))}
        </span>
      </button>
    );
  };

  return (
    <div className="pn">
      <div className="row entre">
        <h2 id="mes">{primeiro.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h2>
        <div className="row">
          <button aria-label="Mês anterior" onClick={() => setMes(somarMeses(mes, -1))}>
            ‹
          </button>
          <button
            onClick={() => {
              setMes(hoje.slice(0, 7));
              aoEscolher(null);
            }}
          >
            Hoje
          </button>
          <button aria-label="Próximo mês" onClick={() => setMes(somarMeses(mes, 1))}>
            ›
          </button>
        </div>
      </div>
      <div className="cal" id="cal">
        {DIAS_DA_SEMANA.map((nome) => (
          <b key={nome}>{nome}</b>
        ))}
        {Array.from({ length: primeiro.getDay() }, (_, i) => (
          <span key={i} />
        ))}
        {Array.from({ length: diasNoMes(mes) }, (_, i) => celula(i + 1))}
      </div>
      <p className="m legenda">
        {ORDEM.map((tipo) => (
          <span key={tipo}>
            <span className={`dot ${tipo}`} aria-hidden="true" /> {NOMES[tipo][1]}
          </span>
        ))}
        <span>Só com contorno: fim de semana, feriado ou suspensão de 20/12 a 20/01.</span>
      </p>
    </div>
  );
}
