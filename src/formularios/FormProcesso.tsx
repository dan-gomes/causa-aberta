import { useState } from 'react';
import { Area, Campo, Selecao } from '../componentes/campos.tsx';
import { comIds, compromissosDo } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { ir } from '../estado/rota.ts';
import { lerNumeroCnj } from '../nucleo/cnj.ts';
import { hoje } from '../nucleo/datas.ts';
import { enderecoSeguro, novoId } from '../texto.ts';
import { FASES } from '../tipos.ts';
import { Moldura, useCampos, useFalta } from './Moldura.tsx';

function situacaoDoNumero(texto: string) {
  const numero = lerNumeroCnj(texto);
  if (!texto) return '';
  if (!numero) return 'O número CNJ tem 20 dígitos.';
  if (!numero.ok) return 'O dígito verificador não confere. Revise o número.';
  return `${numero.sigla || 'Tribunal não identificado'}, ajuizado em ${numero.ano}.`;
}

export function FormProcesso({ id }: { id?: string }) {
  const { dados, salvar, avisar, fechar } = useApp();
  const falta = useFalta();
  const processo = id ? dados.processos[id] : undefined;
  const [confirmando, setConfirmando] = useState(false);
  const [campos, mudar] = useCampos(() => ({
    num: processo?.num ?? '',
    cliente: processo?.cliente ?? '',
    contraria: processo?.contraria ?? '',
    papel: processo?.papel ?? '',
    fase: processo?.fase ?? FASES[0],
    acao: processo?.acao ?? '',
    vara: processo?.vara ?? '',
    valor: processo?.valor ?? '',
    link: processo?.link ?? '',
    obs: processo?.obs ?? '',
  }));

  const enviar = async () => {
    const numero = lerNumeroCnj(campos.num);
    if (!numero?.ok) return falta('num', 'Revise o número do processo.');
    if (comIds(dados.processos).some((p) => p.num === numero.num && p.id !== id)) {
      return falta('num', 'Este processo já está cadastrado.');
    }
    if (campos.link && !enderecoSeguro(campos.link.trim())) {
      return falta('link', 'O link precisa começar com https://');
    }
    const destino = id ?? novoId();
    const limpos = Object.fromEntries(Object.entries(campos).map(([c, v]) => [c, v.trim()]));
    const gravou = await salvar((d) => {
      d.processos[destino] = {
        ...(d.processos[destino] ?? { criado: hoje() }),
        ...(limpos as typeof campos),
        num: numero.num,
        tribunal: numero.sigla,
      };
    });
    if (!gravou) return;
    fechar();
    avisar('Salvo.');
    if (!id) ir(`proc-${destino}`);
  };

  const excluir = async () => {
    if (!confirmando) return setConfirmando(true);
    if (!id || !processo) return;
    const andamentos = dados.andamentos[id];
    const agenda = compromissosDo(dados, id).map((c) => [c.id, dados.agenda[c.id]] as const);
    const calculos = Object.entries(dados.calculos).filter(([, c]) => c.pid === id);
    const gravou = await salvar((d) => {
      delete d.processos[id];
      delete d.andamentos[id];
      for (const [chave] of agenda) delete d.agenda[chave];
      for (const [chave] of calculos) delete d.calculos[chave];
    });
    if (!gravou) return;
    fechar();
    ir('processos');
    avisar('Processo excluído.', () =>
      salvar((d) => {
        d.processos[id] = processo;
        if (andamentos) d.andamentos[id] = andamentos;
        Object.assign(d.agenda, Object.fromEntries(agenda));
        Object.assign(d.calculos, Object.fromEntries(calculos));
      }),
    );
  };

  return (
    <Moldura
      titulo={processo ? 'Editar processo' : 'Novo processo'}
      botao="Salvar processo"
      aoEnviar={enviar}
      aoExcluir={processo && excluir}
      textoExcluir={confirmando ? 'Excluir processo e tudo dele' : 'Excluir'}
    >
      <Campo
        id="num"
        rotulo="Número CNJ"
        valor={campos.num}
        aoMudar={mudar('num')}
        inputMode="numeric"
        placeholder="0000000-00.0000.0.00.0000"
      />
      <p className="m" id="numinfo" aria-live="polite">
        {situacaoDoNumero(campos.num)}
      </p>
      <div className="g2">
        <Campo id="cliente" rotulo="Cliente" valor={campos.cliente} aoMudar={mudar('cliente')} />
        <Campo
          id="contraria"
          rotulo="Parte contrária"
          valor={campos.contraria}
          aoMudar={mudar('contraria')}
        />
        <Selecao
          id="papel"
          rotulo="Cliente é"
          valor={campos.papel}
          aoMudar={mudar('papel')}
          opcoes={[
            ['', 'Não informado'],
            ['Autor', 'Autor'],
            ['Réu', 'Réu'],
            ['Terceiro', 'Terceiro'],
          ]}
        />
        <Selecao
          id="fase"
          rotulo="Fase"
          valor={campos.fase}
          aoMudar={mudar('fase')}
          opcoes={FASES.map((fase) => [fase, fase])}
        />
        <Campo id="acao" rotulo="Ação ou assunto" valor={campos.acao} aoMudar={mudar('acao')} />
        <Campo id="vara" rotulo="Vara ou órgão" valor={campos.vara} aoMudar={mudar('vara')} />
        <Campo id="valor" rotulo="Valor da causa" valor={campos.valor} aoMudar={mudar('valor')} />
        <Campo
          id="link"
          rotulo="Link dos autos (https)"
          valor={campos.link}
          aoMudar={mudar('link')}
          type="url"
          placeholder="https://"
        />
      </div>
      <Area id="obs" rotulo="Observações" valor={campos.obs} aoMudar={mudar('obs')} rows={3} />
    </Moldura>
  );
}
