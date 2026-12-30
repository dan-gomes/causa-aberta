import { useMemo, useState } from 'react';
import { Area, Campo, Selecao } from '../componentes/campos.tsx';
import { useApp } from '../estado/app.tsx';
import { somar } from '../nucleo/correcao.ts';
import { formatarData } from '../nucleo/datas.ts';
import { gerarParcelas, lerNumero, lerParcelas, type Parcela } from '../nucleo/parcelas.ts';
import { plural, reais } from '../texto.ts';
import { Moldura, useCampos, useFalta } from './Moldura.tsx';

type Props = { aoAdicionar: (parcelas: Parcela[]) => void };

const EXEMPLO = '05/03/2024  1.500,00  Aluguel de março\n05/04/2024  1.500,00  Aluguel de abril';

export function FormColarParcelas({ aoAdicionar }: Props) {
  const { avisar, fechar } = useApp();
  const falta = useFalta();
  const [texto, setTexto] = useState('');
  const { ok, ruins } = useMemo(() => lerParcelas(texto), [texto]);

  const enviar = () => {
    if (!ok.length) return falta('pcola', 'Nenhuma linha com data e valor foi reconhecida.');
    aoAdicionar(ok);
    fechar();
    avisar(plural(ok.length, 'parcela adicionada.', 'parcelas adicionadas.'));
  };
  const ignoradas = ruins.slice(0, 4).join('; ') + (ruins.length > 4 ? '…' : '');
  return (
    <Moldura titulo="Colar parcelas" botao="Adicionar parcelas" aoEnviar={enviar}>
      <Area
        id="pcola"
        rotulo="Copie do Excel, do extrato ou da petição. Uma parcela por linha, com data e valor."
        valor={texto}
        aoMudar={setTexto}
        rows={9}
        placeholder={EXEMPLO}
      />
      <p className="m" id="pinfo" aria-live="polite">
        {texto.trim() &&
          `${plural(ok.length, 'parcela reconhecida', 'parcelas reconhecidas')}, ` +
            `somando ${reais(somar(ok, 'valor'))}.` +
            (ruins.length ? ` Linhas ignoradas: ${ignoradas}` : '')}
      </p>
    </Moldura>
  );
}

const MAXIMO = 600;

export function FormGerarParcelas({ aoAdicionar }: Props) {
  const { avisar, fechar } = useApp();
  const falta = useFalta();
  const [campos, mudar] = useCampos({
    inicio: '',
    valor: '',
    quantidade: '12',
    intervalo: '1',
    descricao: '',
  });
  const valor = lerNumero(campos.valor);
  const quantidade = Math.floor(Number(campos.quantidade));
  const completo = campos.inicio && valor > 0 && quantidade > 0 && quantidade <= MAXIMO;
  const parcelas = completo
    ? gerarParcelas({
        inicio: campos.inicio,
        valor,
        quantidade,
        intervalo: Number(campos.intervalo),
        descricao: campos.descricao.trim() || 'Parcela',
      })
    : [];

  const enviar = () => {
    if (!parcelas.length) return falta('pdata', 'Informe a data, o valor e a quantidade.');
    aoAdicionar(parcelas);
    fechar();
    avisar(plural(parcelas.length, 'parcela gerada.', 'parcelas geradas.'));
  };
  return (
    <Moldura titulo="Gerar parcelas iguais" botao="Gerar parcelas" aoEnviar={enviar}>
      <div className="g2">
        <Campo
          id="pdata"
          rotulo="Primeiro vencimento"
          type="date"
          valor={campos.inicio}
          aoMudar={mudar('inicio')}
        />
        <Campo
          id="pvalor"
          rotulo="Valor de cada parcela"
          inputMode="decimal"
          placeholder="1.500,00"
          valor={campos.valor}
          aoMudar={mudar('valor')}
        />
        <Campo
          id="pqtd"
          rotulo="Quantidade"
          type="number"
          min={1}
          max={MAXIMO}
          valor={campos.quantidade}
          aoMudar={mudar('quantidade')}
        />
        <Selecao
          id="pper"
          rotulo="Periodicidade"
          valor={campos.intervalo}
          aoMudar={mudar('intervalo')}
          opcoes={[
            ['1', 'Mensal'],
            ['2', 'Bimestral'],
            ['3', 'Trimestral'],
            ['6', 'Semestral'],
            ['12', 'Anual'],
          ]}
        />
      </div>
      <Campo
        id="pdesc"
        rotulo="Descrição (opcional)"
        placeholder="Aluguel"
        valor={campos.descricao}
        aoMudar={mudar('descricao')}
      />
      <p className="m" id="ginfo" aria-live="polite">
        {parcelas.length > 0 &&
          `De ${formatarData(parcelas[0].data)} a ${formatarData(parcelas.at(-1)!.data)}, ` +
            `somando ${reais(somar(parcelas, 'valor'))}.`}
      </p>
    </Moldura>
  );
}
