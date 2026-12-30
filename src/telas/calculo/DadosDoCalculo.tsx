import type { ReactNode } from 'react';
import { Campo, Marcacao, Selecao } from '../../componentes/campos.tsx';
import { useApp } from '../../estado/app.tsx';
import { opcoesDeProcesso } from '../../formularios/FormCompromisso.tsx';
import { INDICES, type NomeDoIndice } from '../../nucleo/correcao.ts';
import { useCampoNumerico } from './useCampoNumerico.ts';
import type { Conta } from './memoria.tsx';

type Mudar = (mudanca: Partial<Conta>) => void;

function CampoNumerico({
  id,
  rotulo,
  valor,
  aoMudar,
}: {
  id: string;
  rotulo: string;
  valor: number;
  aoMudar(valor: number): void;
}) {
  const [texto, mudarTexto] = useCampoNumerico(valor, aoMudar);
  return (
    <Campo
      id={id}
      rotulo={rotulo}
      inputMode="decimal"
      placeholder="0"
      valor={texto}
      aoMudar={mudarTexto}
    />
  );
}

function Juros({ conta, mudar }: { conta: Conta; mudar: Mudar }) {
  if (!conta.juros) return null;
  return (
    <div className="sub">
      {conta.juros === 'fixo' ? (
        <CampoNumerico
          id="ctaxa"
          rotulo="Juros simples (% ao mês)"
          valor={conta.taxa}
          aoMudar={(taxa) => mudar({ taxa })}
        />
      ) : (
        <CampoNumerico
          id="cantes"
          rotulo="Juros antes de 30/08/2024 (% ao mês)"
          valor={conta.antes}
          aoMudar={(antes) => mudar({ antes })}
        />
      )}
      <Selecao
        id="cjurosDe"
        rotulo="Contar juros a partir"
        valor={conta.jurosDe}
        aoMudar={(jurosDe) => mudar({ jurosDe: jurosDe as Conta['jurosDe'] })}
        opcoes={[
          ['venc', 'Do vencimento de cada parcela'],
          ['fixa', 'De uma data, como a citação'],
        ]}
      />
      {conta.jurosDe === 'fixa' && (
        <Campo
          id="cdataJuros"
          rotulo="Data inicial dos juros"
          type="date"
          valor={conta.dataJuros}
          aoMudar={(dataJuros) => mudar({ dataJuros })}
        />
      )}
      <Campo
        id="cdataCalc"
        rotulo="Juros até"
        type="date"
        valor={conta.dataCalc}
        aoMudar={(dataCalc) => mudar({ dataCalc })}
      />
    </div>
  );
}

/** Coluna de parâmetros do cálculo. */
export function DadosDoCalculo({
  conta,
  mudar,
  ultimoMes,
  children,
}: {
  conta: Conta;
  mudar: Mudar;
  /** Último mês com índice divulgado. */
  ultimoMes: string;
  children: ReactNode;
}) {
  const { dados } = useApp();
  return (
    <div className="pn cfgc">
      <h3>Dados do cálculo</h3>
      <Campo
        id="ctitulo"
        rotulo="Título"
        placeholder="Aluguéis em atraso"
        valor={conta.titulo}
        aoMudar={(titulo) => mudar({ titulo })}
      />
      <Selecao
        id="cpid"
        rotulo="Processo"
        valor={conta.pid}
        aoMudar={(pid) => mudar({ pid })}
        opcoes={opcoesDeProcesso(dados, conta.pid)}
      />
      <Selecao
        id="cindice"
        rotulo="Índice de correção"
        valor={conta.indice}
        aoMudar={(indice) => mudar({ indice: indice as NomeDoIndice })}
        opcoes={Object.entries(INDICES).map(([chave, { nome }]) => [chave, nome])}
      />
      <Campo
        id="cmesFim"
        rotulo="Corrigir até o mês"
        type="month"
        min="1994-07"
        max={ultimoMes}
        valor={conta.mesFim}
        aoMudar={(mesFim) => mudar({ mesFim })}
      />
      <Marcacao
        id="cini"
        rotulo="Incluir o índice do mês do vencimento, como faz o Banco Central"
        marcado={!conta.semIni}
        aoMudar={(incluir) => mudar({ semIni: !incluir })}
      />
      <Selecao
        id="cjuros"
        rotulo="Juros de mora"
        valor={conta.juros}
        aoMudar={(juros) => mudar({ juros: juros as Conta['juros'] })}
        opcoes={[
          ['', 'Sem juros'],
          ['legal', 'Taxa Legal (Lei 14.905/2024)'],
          ['fixo', 'Percentual fixo ao mês'],
        ]}
      />
      <Juros conta={conta} mudar={mudar} />
      <div className="g2">
        <CampoNumerico
          id="cmulta"
          rotulo="Multa (%)"
          valor={conta.multa}
          aoMudar={(multa) => mudar({ multa })}
        />
        <CampoNumerico
          id="chon"
          rotulo="Honorários (%)"
          valor={conta.hon}
          aoMudar={(hon) => mudar({ hon })}
        />
      </div>
      {children}
    </div>
  );
}
