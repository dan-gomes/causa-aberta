import { useMemo, useState } from 'react';
import { Area } from '../componentes/campos.tsx';
import { useApp } from '../estado/app.tsx';
import { ir } from '../estado/rota.ts';
import { lerNumeroCnj, type NumeroCnj } from '../nucleo/cnj.ts';
import { hoje } from '../nucleo/datas.ts';
import { novoId, plural } from '../texto.ts';
import { FASES } from '../tipos.ts';
import { Moldura, useFalta } from './Moldura.tsx';

const NUMERO = /\d{7}[-.\s]?\d{2}[-.\s]?\d{4}[-.\s]?\d[-.\s]?\d{2}[-.\s]?\d{4}/;

/** Lê um processo por linha, com o cliente opcional depois do número. */
function lerNumeros(texto: string, cadastrados: string[]) {
  const vistos = new Set(cadastrados);
  const novos: (NumeroCnj & { cliente: string })[] = [];
  const ruins: string[] = [];
  let repetidos = 0;
  for (const linha of texto.split('\n')) {
    if (!linha.trim()) continue;
    const trecho = linha.match(NUMERO)?.[0] ?? '';
    const numero = lerNumeroCnj(trecho);
    if (!numero?.ok) {
      ruins.push(linha.trim().slice(0, 40));
    } else if (vistos.has(numero.num)) {
      repetidos++;
    } else {
      vistos.add(numero.num);
      const cliente = linha.replace(trecho, '').replace(/^[\s,;|–-]+|[\s,;|–-]+$/g, '');
      novos.push({ ...numero, cliente });
    }
  }
  return { novos, repetidos, ruins };
}

export function FormNumeros() {
  const { dados, salvar, avisar, fechar } = useApp();
  const falta = useFalta();
  const [texto, setTexto] = useState('');
  const { novos, repetidos, ruins } = useMemo(
    () =>
      lerNumeros(
        texto,
        Object.values(dados.processos).map((p) => p.num),
      ),
    [texto, dados.processos],
  );
  const situacao = [
    novos.length &&
      plural(novos.length, 'processo pronto para cadastrar', 'processos prontos para cadastrar'),
    repetidos && plural(repetidos, 'repetido ignorado', 'repetidos ignorados'),
    ruins.length && `Revise: ${ruins.slice(0, 5).join('; ')}`,
  ];

  const enviar = async () => {
    if (!novos.length) {
      return falta('lote', 'Cole ao menos um número válido e ainda não cadastrado.');
    }
    const gravou = await salvar((d) => {
      for (const { num, sigla, cliente } of novos) {
        d.processos[novoId()] = {
          num,
          tribunal: sigla,
          cliente,
          fase: FASES[0],
          criado: hoje(),
        };
      }
    });
    if (!gravou) return;
    fechar();
    avisar(plural(novos.length, 'processo cadastrado.', 'processos cadastrados.'));
    ir('processos');
  };

  return (
    <Moldura titulo="Cadastrar processos" botao="Cadastrar" aoEnviar={enviar}>
      <Area
        id="lote"
        rotulo="Números CNJ, um por linha. Se quiser, escreva o cliente depois do número."
        valor={texto}
        aoMudar={setTexto}
        rows={9}
      />
      <p className="m" id="loteinfo" aria-live="polite">
        {situacao.filter(Boolean).join('. ')}
      </p>
    </Moldura>
  );
}
