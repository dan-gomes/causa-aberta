import { useMemo, useState } from 'react';
import { Area } from '../componentes/campos.tsx';
import { andamentosDo, nomeDoProcesso } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { chaveDoAndamento, lerAndamentos, type Andamento } from '../nucleo/andamentos.ts';
import { formatarData, hoje } from '../nucleo/datas.ts';
import { plural } from '../texto.ts';
import { Moldura, useFalta } from './Moldura.tsx';

function separarNovos(texto: string, existentes: Andamento[]) {
  const vistos = new Set(existentes.map(chaveDoAndamento));
  const lidos = lerAndamentos(texto);
  const novos = lidos.filter((andamento) => {
    const chave = chaveDoAndamento(andamento);
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
  return { novos, repetidos: lidos.length - novos.length };
}

function resumir(texto: string, novos: number, repetidos: number) {
  if (!texto.trim()) {
    return 'Cada andamento precisa trazer a data, como 10/12/2026 ou 10 dez 2026.';
  }
  if (!novos && !repetidos) {
    return 'Nenhuma data reconhecida. Cole o texto com as datas dos andamentos.';
  }
  const ignorados = repetidos
    ? `, ${plural(repetidos, 'repetido ignorado', 'repetidos ignorados')}`
    : '';
  return `${plural(novos, 'andamento novo', 'andamentos novos')}${ignorados}.`;
}

export function FormColarAndamentos({ pid }: { pid: string }) {
  const { dados, salvar, avisar, fechar } = useApp();
  const falta = useFalta();
  const [texto, setTexto] = useState('');
  const [recusados, setRecusados] = useState<Set<string>>(new Set());
  const { novos, repetidos } = useMemo(
    () => separarNovos(texto, andamentosDo(dados, pid)),
    [texto, dados, pid],
  );

  const alternar = (chave: string) =>
    setRecusados((atuais) => {
      const proximos = new Set(atuais);
      if (!proximos.delete(chave)) proximos.add(chave);
      return proximos;
    });
  const enviar = async () => {
    const escolhidos = novos.filter((a) => !recusados.has(chaveDoAndamento(a)));
    if (!escolhidos.length) return falta('cola', 'Nenhum andamento selecionado.');
    const gravou = await salvar((d) => {
      (d.andamentos[pid] ??= { itens: [] }).itens.push(...escolhidos);
      d.processos[pid].conferido = hoje();
    });
    if (!gravou) return;
    fechar();
    avisar(plural(escolhidos.length, 'andamento importado.', 'andamentos importados.'));
  };

  return (
    <Moldura titulo="Colar andamentos" botao="Importar selecionados" aoEnviar={enviar}>
      <p className="m">{dados.processos[pid] && nomeDoProcesso(dados.processos[pid])}</p>
      <Area
        id="cola"
        rotulo="Texto copiado do site do tribunal"
        valor={texto}
        aoMudar={setTexto}
        rows={7}
      />
      <p id="colainfo" className="m" aria-live="polite">
        {resumir(texto, novos.length, repetidos)}
      </p>
      <div id="prev">
        {novos.map((andamento) => {
          const chave = chaveDoAndamento(andamento);
          return (
            <label key={chave}>
              <input
                type="checkbox"
                checked={!recusados.has(chave)}
                onChange={() => alternar(chave)}
              />
              <span>
                <b className="num">{formatarData(andamento.data)}</b>{' '}
                {andamento.texto.slice(0, 220)}
              </span>
            </label>
          );
        })}
      </div>
    </Moldura>
  );
}
