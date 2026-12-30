import { useCallback, useMemo, useRef, useState, type ClipboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../estado/app.tsx';
import { ir } from '../../estado/rota.ts';
import { baixar, paraCsv } from '../../exportacao.ts';
import {
  ErroDeCalculo,
  INDICES,
  atualizarParcelas,
  totalizar,
  ultimoMes,
  type ParcelaAtualizada,
} from '../../nucleo/correcao.ts';
import { diaNoMes, formatarData, formatarMes, hoje, somarMeses } from '../../nucleo/datas.ts';
import { lerParcelas, type Parcela } from '../../nucleo/parcelas.ts';
import { plural, reais } from '../../texto.ts';
import type { CalculoSalvo } from '../../tipos.ts';
import { DadosDoCalculo } from './DadosDoCalculo.tsx';
import { LinhaDeParcela, type Linha } from './LinhaDeParcela.tsx';
import { Memoria, linhasDosTotais, memoriaEmCelulas, type Conta } from './memoria.tsx';
import { useIndices, type EstadoDosIndices } from './useIndices.ts';
import { useSalvamento } from './useSalvamento.ts';

const MAXIMO_DE_PARCELAS = 2000;

let ultimaChave = 0;
const comChave = (parcela: Parcela): Linha => ({ ...parcela, chave: ++ultimaChave });

const contaNova = (pid: string): Conta => ({
  titulo: '',
  pid,
  indice: 'IPCA',
  mesFim: '',
  semIni: false,
  juros: '',
  taxa: 1,
  antes: 0,
  jurosDe: 'venc',
  dataJuros: '',
  dataCalc: hoje(),
  multa: 0,
  hon: 0,
  parcelas: [],
});

type Resultado = { parcelas: (ParcelaAtualizada | null)[]; aviso: string };

function explicar(erro: ErroDeCalculo) {
  switch (erro.motivo) {
    case 'indice':
      return `O índice de ${formatarMes(erro.quando)} ainda não foi divulgado. Escolha um mês anterior em “Corrigir até o mês”.`;
    case 'taxaLegal':
      return `A Taxa Legal de ${formatarMes(erro.quando)} ainda não foi divulgada. Escolha uma data anterior em “Juros até”.`;
    case 'moeda':
      return `A parcela de ${formatarData(erro.quando)} é anterior ao Real. O cálculo aceita vencimentos a partir de 01/07/1994.`;
  }
}

function calcular(conta: Conta, indices: EstadoDosIndices): Resultado {
  const sem = (aviso: string): Resultado => ({ parcelas: [], aviso });
  if (indices.situacao === 'buscando') return sem('');
  if (indices.situacao === 'falhou') {
    return sem(
      'Não foi possível buscar os índices no Banco Central. Verifique a internet e clique em “Usar índices mais recentes”.',
    );
  }
  const faltaData = !conta.dataCalc || (conta.jurosDe === 'fixa' && !conta.dataJuros);
  if (conta.juros && faltaData) return sem('Preencha as datas dos juros.');
  try {
    if (conta.mesFim > ultimoMes(indices.correcao.v)) {
      throw new ErroDeCalculo('indice', conta.mesFim);
    }
    const parcelas = atualizarParcelas(conta, indices.correcao.v, indices.taxaLegal?.v);
    if (parcelas.some((p) => p?.semJurosAntes)) {
      return {
        parcelas,
        aviso:
          'Há juros anteriores a 30/08/2024, quando a Taxa Legal começou. Esse período está sem juros: informe o percentual em “Juros antes de 30/08/2024”.',
      };
    }
    const futuras = conta.parcelas.some((p) => p.data.slice(0, 7) > conta.mesFim);
    return {
      parcelas,
      aviso: futuras ? 'Parcelas que vencem depois do mês final não foram corrigidas.' : '',
    };
  } catch (erro) {
    if (erro instanceof ErroDeCalculo) return sem(explicar(erro));
    throw erro;
  }
}

/** Parcela nova, um mês depois da última e com o mesmo valor. */
function proximaParcela(ultima?: Parcela): Parcela {
  if (!ultima?.data) return { data: '', valor: ultima?.valor ?? 0, desc: '' };
  const mes = somarMeses(ultima.data.slice(0, 7), 1);
  return { data: diaNoMes(mes, +ultima.data.slice(8)), valor: ultima.valor, desc: '' };
}

function SobreOsIndices({ conta, indices }: { conta: Conta; indices: EstadoDosIndices }) {
  const { nome, serie } = INDICES[conta.indice];
  if (indices.situacao !== 'pronto') {
    return (
      <p className="m" id="cind">
        {indices.situacao === 'buscando' && 'Buscando índices no Banco Central…'}
      </p>
    );
  }
  const { correcao, taxaLegal } = indices;
  const antigo = correcao.velho || taxaLegal?.velho;
  return (
    <p className="m" id="cind">
      {nome}: último índice divulgado em {formatarMes(ultimoMes(correcao.v))}.{' '}
      {antigo
        ? `Sem conexão: usando os índices baixados em ${formatarData(correcao.em)}.`
        : `Fonte: Banco Central, série ${serie}.`}
    </p>
  );
}

export function EditorDeCalculo({ id, pid }: { id: string | null; pid: string }) {
  const { dados, abrir, avisar, salvar } = useApp();
  const [rascunho, setRascunho] = useState(() => {
    const salvo: Partial<CalculoSalvo> = id ? dados.calculos[id] : {};
    const { total: _, alterado: __, ...conta } = { ...contaNova(pid), ...salvo } as CalculoSalvo;
    return { ...conta, parcelas: conta.parcelas.map(comChave) };
  });
  const [focada, setFocada] = useState(0);
  const memoria = useRef<HTMLDivElement>(null);

  const linhas = rascunho.parcelas;
  const [indices, atualizarIndices] = useIndices(rascunho.indice, rascunho.juros === 'legal');
  const ultimo = indices.situacao === 'pronto' ? ultimoMes(indices.correcao.v) : '';
  const conta = useMemo<Conta>(
    () => ({
      ...rascunho,
      mesFim: rascunho.mesFim || ultimo,
      parcelas: rascunho.parcelas.map(({ data, valor, desc }) => ({ data, valor, desc })),
    }),
    [rascunho, ultimo],
  );
  const resultado = useMemo(() => calcular(conta, indices), [conta, indices]);
  const calculado = resultado.parcelas.some(Boolean);
  const totais = totalizar(conta, resultado.parcelas);

  const salvamento = useSalvamento(id, { ...conta, total: calculado ? totais.total : null });
  const { marcar } = salvamento;

  const mudar = (mudanca: Partial<Omit<Conta, 'parcelas'>>) => {
    marcar();
    setRascunho((atual) => ({ ...atual, ...mudanca }));
  };
  const mudarLinhas = useCallback(
    (mudanca: (linhas: Linha[]) => Linha[]) => {
      marcar();
      setRascunho((atual) => ({ ...atual, parcelas: mudanca(atual.parcelas) }));
    },
    [marcar],
  );
  const adicionar = useCallback(
    (novas: Parcela[]) =>
      mudarLinhas((atuais) =>
        [...atuais.filter((l) => l.data || l.valor || l.desc), ...novas.map(comChave)].slice(
          0,
          MAXIMO_DE_PARCELAS,
        ),
      ),
    [mudarLinhas],
  );
  const mudarLinha = useCallback(
    (chave: number, mudanca: Partial<Parcela>) =>
      mudarLinhas((atuais) => atuais.map((l) => (l.chave === chave ? { ...l, ...mudanca } : l))),
    [mudarLinhas],
  );
  const remover = useCallback(
    (linha: Linha, posicao: number) => {
      mudarLinhas((atuais) => atuais.filter((l) => l.chave !== linha.chave));
      avisar('Parcela removida.', () =>
        mudarLinhas((atuais) => atuais.toSpliced(posicao, 0, linha)),
      );
    },
    [avisar, mudarLinhas],
  );
  /** Colar várias linhas em qualquer célula acrescenta todas como parcelas. */
  const colar = useCallback(
    (evento: ClipboardEvent<HTMLInputElement>) => {
      const texto = evento.clipboardData.getData('text');
      const { ok } = lerParcelas(texto);
      if (!/\n.*\d/.test(texto) || !ok.length) return;
      evento.preventDefault();
      adicionar(ok);
      avisar(plural(ok.length, 'parcela adicionada.', 'parcelas adicionadas.'));
    },
    [adicionar, avisar],
  );
  const adicionarUma = () => {
    const nova = comChave(proximaParcela(linhas.at(-1)));
    setFocada(nova.chave);
    mudarLinhas((atuais) => [...atuais, nova]);
  };

  const usarIndicesRecentes = async () => {
    await atualizarIndices();
    mudar({ dataCalc: hoje(), mesFim: '' });
  };
  const celulas = () => memoriaEmCelulas(conta, resultado.parcelas, totais);
  const exportar = (acao: () => void) => {
    if (calculado) acao();
    else avisar('Adicione parcelas e confira os dados antes de exportar.');
  };
  const copiar = () => {
    const texto = celulas()
      .map((linha) => linha.join('\t'))
      .join('\n');
    const conteudo = new ClipboardItem({
      'text/html': new Blob([memoria.current!.innerHTML], { type: 'text/html' }),
      'text/plain': new Blob([texto], { type: 'text/plain' }),
    });
    navigator.clipboard.write([conteudo]).then(
      () => avisar('Copiado. Cole no Word ou no Excel.'),
      () => avisar('O navegador não permitiu copiar. Use “Baixar planilha”.'),
    );
  };
  const excluir = async () => {
    salvamento.desistir();
    const destino = salvamento.id.current;
    const salvo = destino && dados.calculos[destino];
    if (destino && salvo) {
      const gravou = await salvar((d) => {
        delete d.calculos[destino];
      });
      if (!gravou) return;
      avisar('Cálculo excluído.', () =>
        salvar((d) => {
          d.calculos[destino] = salvo;
        }),
      );
    }
    ir('calculos');
  };

  return (
    <section id="v-calc">
      <div className="row entre intro">
        <a href="#calculos">Todos os cálculos</a>
        <span className="m" role="status">
          {salvamento.situacao}
        </span>
      </div>
      <div className="ed">
        <DadosDoCalculo conta={conta} mudar={mudar} ultimoMes={ultimo}>
          <SobreOsIndices conta={conta} indices={indices} />
          <button onClick={usarIndicesRecentes}>Usar índices mais recentes</button>
        </DadosDoCalculo>
        <div className="pn">
          <div className="row entre">
            <h3>Parcelas</h3>
            <div className="row">
              <button
                className="pri"
                onClick={() => abrir({ nome: 'colarParcelas', aoAdicionar: adicionar })}
              >
                Colar do Excel
              </button>
              <button onClick={() => abrir({ nome: 'gerarParcelas', aoAdicionar: adicionar })}>
                Gerar iguais
              </button>
              <button onClick={adicionarUma}>Adicionar uma</button>
            </div>
          </div>
          <p id="cerr" className="bad" role="alert">
            {resultado.aviso}
          </p>
          <div className="scroll">
            <table id="ctab">
              <thead>
                <tr>
                  <th>Vencimento</th>
                  <th>Descrição</th>
                  <th className="r">Valor</th>
                  <th className="r">Fator</th>
                  <th className="r">Corrigido</th>
                  <th className="r">Juros</th>
                  <th className="r">Total</th>
                  <th>
                    <span className="vh">Remover</span>
                  </th>
                </tr>
              </thead>
              <tbody id="cbody">
                {linhas.map((linha, i) => (
                  <LinhaDeParcela
                    key={linha.chave}
                    linha={linha}
                    posicao={i}
                    resultado={resultado.parcelas[i] ?? null}
                    comJuros={conta.juros !== ''}
                    focar={linha.chave === focada}
                    aoMudar={mudarLinha}
                    aoRemover={remover}
                    aoColar={colar}
                  />
                ))}
                {!linhas.length && (
                  <tr>
                    <td colSpan={8} className="m vz">
                      Copie as linhas do Excel com data e valor e clique em “Colar do Excel”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div id="ctot">
            {calculado && (
              <dl className="tot">
                {linhasDosTotais(conta, totais).map(([nome, valor]) => (
                  <div key={nome}>
                    <dt>{nome}</dt>
                    <dd className="num">{reais(valor)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <div className="row dica">
            <button onClick={() => exportar(() => print())}>Imprimir ou salvar PDF</button>
            <button onClick={() => exportar(copiar)}>Copiar para Word ou Excel</button>
            <button onClick={() => exportar(() => baixar('calculo.csv', paraCsv(celulas())))}>
              Baixar planilha
            </button>
            <button className="txt bad excluir" onClick={excluir}>
              Excluir cálculo
            </button>
          </div>
        </div>
      </div>
      {calculado &&
        createPortal(
          <div id="memoria" ref={memoria}>
            <Memoria
              conta={conta}
              resultados={resultado.parcelas}
              totais={totais}
              processo={dados.processos[conta.pid]}
            />
          </div>,
          document.body,
        )}
    </section>
  );
}
