import { Area, Campo, Selecao, type Opcao } from '../componentes/campos.tsx';
import { comIds, ehJusticaFederal, estaAtivo, porNome } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { hoje } from '../nucleo/datas.ts';
import { calcularPrazo, type DadosDoPrazo } from '../nucleo/prazos.ts';
import { novoId } from '../texto.ts';
import { TIPOS, type Compromisso, type Dados, type TipoDeCompromisso } from '../tipos.ts';
import { CalculadoraDePrazo } from './CalculadoraDePrazo.tsx';
import { Moldura, useCampos, useFalta } from './Moldura.tsx';

const TEXTOS = {
  prazo: { novo: 'Novo', rotulo: 'O que precisa ser feito', exemplo: 'Contestação' },
  audiencia: { novo: 'Nova', rotulo: 'Tipo de audiência', exemplo: 'Audiência de instrução' },
  tarefa: { novo: 'Nova', rotulo: 'Tarefa', exemplo: 'Ligar para o cliente' },
};

/** Processos ativos, mais o que já estiver vinculado. */
export function opcoesDeProcesso(dados: Dados, vinculado: string): Opcao[] {
  const processos = comIds(dados.processos)
    .filter((p) => estaAtivo(p) || p.id === vinculado)
    .sort(porNome);
  return [
    ['', 'Sem processo vinculado'],
    ...processos.map((p): Opcao => [p.id, p.cliente ? `${p.cliente} (${p.num})` : p.num]),
  ];
}

export function FormCompromisso({
  tipo,
  id,
  pid = '',
  base = '',
}: {
  tipo: TipoDeCompromisso;
  id?: string;
  pid?: string;
  base?: string;
}) {
  const { dados, salvar, avisar, fechar } = useApp();
  const falta = useFalta();
  const item: Partial<Compromisso> | undefined = id ? dados.agenda[id] : undefined;
  const [campos, mudar, setCampos] = useCampos(() => ({
    titulo: item?.titulo ?? '',
    pid: item?.pid ?? pid,
    data: item?.data ?? '',
    hora: item?.hora ?? '',
    interna: item?.interna ?? '',
    local: item?.local ?? '',
    resp: item?.resp ?? '',
    obs: item?.obs ?? '',
    calc: (item?.calc ?? {
      forma: 'djen',
      base,
      dias: 0,
      tipo: 'uteis',
      susp: true,
      jf: ehJusticaFederal(dados.processos[item?.pid ?? pid]),
    }) as DadosDoPrazo,
  }));
  const prazo = tipo === 'prazo';
  const { novo, rotulo, exemplo } = TEXTOS[tipo];

  /** Mudar a conta atualiza o vencimento; digitar o vencimento não muda a conta. */
  const mudarConta = (calc: DadosDoPrazo, outros = {}) =>
    setCampos((atuais) => ({
      ...atuais,
      ...outros,
      calc,
      data: calcularPrazo(calc, dados.config.feriados)?.fim ?? atuais.data,
    }));
  const mudarProcesso = (novoPid: string) => {
    const processo = dados.processos[novoPid];
    if (!prazo || !processo) return mudar('pid')(novoPid);
    mudarConta({ ...campos.calc, jf: ehJusticaFederal(processo) }, { pid: novoPid });
  };

  const enviar = async () => {
    const titulo = campos.titulo.trim();
    if (!titulo) return falta('titulo', 'Escreva um título.');
    if (tipo !== 'tarefa' && !campos.data) return falta('data', 'Informe a data.');
    const { calc, ...textos } = campos;
    const destino = id ?? novoId();
    const gravou = await salvar((d) => {
      const anterior: Partial<Compromisso> = d.agenda[destino] ?? { criado: hoje() };
      d.agenda[destino] = {
        ...anterior,
        feito: anterior.feito ?? false,
        ...textos,
        tipo,
        titulo,
        calc: prazo && calc.base && calc.dias ? calc : undefined,
      };
    });
    if (!gravou) return;
    fechar();
    avisar('Salvo.');
  };
  const excluir = async () => {
    if (!id) return;
    const excluido = dados.agenda[id];
    const gravou = await salvar((d) => {
      delete d.agenda[id];
    });
    if (!gravou) return;
    fechar();
    avisar('Excluído.', () =>
      salvar((d) => {
        d.agenda[id] = excluido;
      }),
    );
  };

  const responsavel = (
    <Campo
      id="resp"
      rotulo="Responsável"
      valor={campos.resp}
      aoMudar={mudar('resp')}
      placeholder="Eu, correspondente, cliente"
    />
  );
  return (
    <Moldura
      titulo={`${item ? 'Editar' : novo} ${TIPOS[tipo].toLowerCase()}`}
      botao="Salvar"
      aoEnviar={enviar}
      aoExcluir={item && excluir}
    >
      <Campo
        id="titulo"
        rotulo={rotulo}
        valor={campos.titulo}
        aoMudar={mudar('titulo')}
        placeholder={exemplo}
      />
      <Selecao
        id="pid"
        rotulo="Processo"
        valor={campos.pid}
        aoMudar={mudarProcesso}
        opcoes={opcoesDeProcesso(dados, campos.pid)}
      />
      {prazo && <CalculadoraDePrazo dados={campos.calc} aoMudar={mudarConta} />}
      <div className="g2">
        <Campo
          id="data"
          rotulo={prazo ? 'Vencimento' : 'Data'}
          type="date"
          valor={campos.data}
          aoMudar={mudar('data')}
        />
        {prazo && (
          <Campo
            id="interna"
            rotulo="Meta interna (opcional)"
            type="date"
            valor={campos.interna}
            aoMudar={mudar('interna')}
          />
        )}
        {tipo === 'audiencia' && (
          <Campo id="hora" rotulo="Hora" type="time" valor={campos.hora} aoMudar={mudar('hora')} />
        )}
        {tipo === 'tarefa' && responsavel}
      </div>
      {tipo === 'audiencia' && (
        <Campo
          id="local"
          rotulo="Local ou link da sala"
          valor={campos.local}
          aoMudar={mudar('local')}
        />
      )}
      {prazo && responsavel}
      <Area id="obs" rotulo="Observações" valor={campos.obs} aoMudar={mudar('obs')} rows={2} />
    </Moldura>
  );
}
