import { Area, Campo } from '../componentes/campos.tsx';
import { useApp } from '../estado/app.tsx';
import { chaveDoAndamento, type Andamento } from '../nucleo/andamentos.ts';
import { hoje } from '../nucleo/datas.ts';
import type { Dados } from '../tipos.ts';
import { Moldura, useCampos, useFalta } from './Moldura.tsx';

const itensDo = (dados: Dados, pid: string) => (dados.andamentos[pid] ??= { itens: [] }).itens;
const posicaoDe = (itens: Andamento[], andamento: Andamento) =>
  itens.findIndex((a) => chaveDoAndamento(a) === chaveDoAndamento(andamento));

export function FormAndamento({ pid, original }: { pid: string; original?: Andamento }) {
  const { salvar, avisar, fechar } = useApp();
  const falta = useFalta();
  const [campos, mudar] = useCampos({
    data: original?.data ?? hoje(),
    hora: original?.hora ?? '',
    texto: original?.texto ?? '',
  });

  const enviar = async () => {
    const texto = campos.texto.trim();
    if (!campos.data || !texto) {
      return falta(campos.data ? 'texto' : 'data', 'Informe a data e o texto do andamento.');
    }
    const novo = { ...campos, texto };
    const gravou = await salvar((dados) => {
      const itens = itensDo(dados, pid);
      const posicao = original ? posicaoDe(itens, original) : -1;
      if (posicao < 0) itens.push(novo);
      else itens[posicao] = novo;
    });
    if (!gravou) return;
    fechar();
    avisar('Salvo.');
  };
  const excluir = async () => {
    if (!original) return;
    const gravou = await salvar((dados) => {
      const itens = itensDo(dados, pid);
      const posicao = posicaoDe(itens, original);
      if (posicao >= 0) itens.splice(posicao, 1);
    });
    if (!gravou) return;
    fechar();
    avisar('Andamento excluído.', () =>
      salvar((dados) => {
        itensDo(dados, pid).push(original);
      }),
    );
  };

  return (
    <Moldura
      titulo={original ? 'Editar andamento' : 'Lançar andamento'}
      botao="Salvar andamento"
      aoEnviar={enviar}
      aoExcluir={original && excluir}
    >
      <div className="g2">
        <Campo id="data" rotulo="Data" type="date" valor={campos.data} aoMudar={mudar('data')} />
        <Campo id="hora" rotulo="Hora" type="time" valor={campos.hora} aoMudar={mudar('hora')} />
      </div>
      <Area id="texto" rotulo="Andamento" valor={campos.texto} aoMudar={mudar('texto')} rows={6} />
    </Moldura>
  );
}
