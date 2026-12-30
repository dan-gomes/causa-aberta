import { useEffect, useState, type FormEvent } from 'react';
import type { EstadoDoBackup, Programa, Resposta } from '../../programa/contrato.ts';
import { Campo, Selecao } from '../componentes/campos.tsx';
import { useApp } from '../estado/app.tsx';
import { ChaveDeRecuperacao } from './ChaveDeRecuperacao.tsx';
import { exigir } from './instalado.ts';

const senha = { type: 'password', maxLength: 200 } as const;

function TrocarSenha({ programa }: { programa: Programa }) {
  const { avisar } = useApp();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetida, setRepetida] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const trocar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (nova !== repetida) return avisar('As duas senhas novas estão diferentes.');
    setOcupado(true);
    try {
      await exigir(programa.trocarSenha(atual, nova));
      [setAtual, setNova, setRepetida].forEach((limpar) => limpar(''));
      avisar('Senha trocada. Os backups antigos continuam com a senha anterior.');
    } catch (erro) {
      avisar((erro as Error).message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <form id="trocar-senha" className="cfgc" onSubmit={trocar}>
      <h3>Trocar a senha</h3>
      <Campo id="atual" rotulo="Senha atual" valor={atual} aoMudar={setAtual} {...senha} />
      <div className="g2">
        <Campo id="nova" rotulo="Senha nova" valor={nova} aoMudar={setNova} {...senha} />
        <Campo
          id="repetir"
          rotulo="Repita a senha nova"
          valor={repetida}
          aoMudar={setRepetida}
          {...senha}
        />
      </div>
      <div>
        <button disabled={ocupado}>{ocupado ? 'Aguarde…' : 'Trocar senha'}</button>
      </div>
    </form>
  );
}

function NovaChave({ programa, guardada }: { programa: Programa; guardada: boolean }) {
  const { avisar } = useApp();
  const [atual, setAtual] = useState('');
  const [chave, setChave] = useState('');
  const [confirmada, setConfirmada] = useState(guardada);

  const gerar = async (evento: FormEvent) => {
    evento.preventDefault();
    try {
      setChave(await exigir(programa.novaChave(atual)));
      setAtual('');
      setConfirmada(false);
    } catch (erro) {
      avisar((erro as Error).message);
    }
  };
  if (chave) {
    return (
      <ChaveDeRecuperacao
        chave={chave}
        aoGuardar={async () => {
          await programa.confirmarChaveGuardada();
          setChave('');
          setConfirmada(true);
          avisar('Chave confirmada. A anterior não vale mais para os dados atuais.');
        }}
      />
    );
  }
  return (
    <form id="nova-chave" className="cfgc" onSubmit={gerar}>
      <h3>Chave de recuperação</h3>
      <p className={confirmada ? 'm' : 'bad'}>
        {confirmada
          ? 'Você confirmou que guardou a chave. Se a perdeu, gere outra.'
          : 'Você ainda não confirmou que guardou a chave. Gere uma nova e guarde-a fora do computador.'}
      </p>
      <Campo id="senha-da-chave" rotulo="Senha atual" valor={atual} aoMudar={setAtual} {...senha} />
      <div>
        <button>Gerar nova chave</button>
      </div>
    </form>
  );
}

function BackupExterno({ programa }: { programa: Programa }) {
  const { avisar } = useApp();
  const [estado, setEstado] = useState<EstadoDoBackup>();
  useEffect(() => {
    void programa.backup().then(setEstado);
  }, [programa]);
  if (!estado) return null;

  const pedir = (pedido: () => Promise<Resposta<EstadoDoBackup>>) => async () => {
    try {
      setEstado(await exigir(pedido()));
    } catch (erro) {
      avisar((erro as Error).message);
    }
  };
  const ultimo =
    estado.ultimo &&
    new Date(estado.ultimo).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <div className="pn" id="backup-externo">
      <h2>Cópia em outro lugar</h2>
      <p>
        Escolha um pendrive, um HD externo ou uma pasta de nuvem. A cada alteração, o programa
        atualiza ali a cópia do dia, criptografada com a sua senha, e mantém as 30 mais recentes.
      </p>
      {estado.pasta ? (
        <>
          <p>
            Pasta: <b>{estado.pasta}</b>
            <br />
            {ultimo ? `Última cópia: ${ultimo}.` : 'Nenhuma cópia feita ainda.'}
          </p>
          {estado.erro && <p className="bad">{estado.erro}</p>}
          <div className="row">
            <button onClick={pedir(programa.copiarAgora)}>Copiar agora</button>
            <button onClick={pedir(programa.escolherPastaDeBackup)}>Trocar de pasta</button>
            <button className="txt bad" onClick={pedir(programa.desligarBackup)}>
              Desligar
            </button>
          </div>
        </>
      ) : (
        <button className="pri" onClick={pedir(programa.escolherPastaDeBackup)}>
          Escolher onde copiar
        </button>
      )}
    </div>
  );
}

const TEMPOS: [string, string][] = [
  ['5', '5 minutos'],
  ['10', '10 minutos'],
  ['15', '15 minutos'],
  ['30', '30 minutos'],
  ['60', '1 hora'],
  ['0', 'Nunca'],
];

/** Cartões de Configurações que só existem no programa instalado. */
export function Seguranca({ programa }: { programa: Programa }) {
  const { avisar } = useApp();
  const [minutos, setMinutos] = useState('');
  const [guardada, setGuardada] = useState(true);
  useEffect(() => {
    void programa.estado().then((estado) => {
      setMinutos(String(estado.minutosParaBloquear));
      setGuardada(estado.chaveGuardada);
    });
  }, [programa]);
  if (!minutos) return null;

  const definir = async (valor: string) => {
    try {
      await exigir(programa.definirMinutos(Number(valor)));
      setMinutos(valor);
    } catch (erro) {
      avisar((erro as Error).message);
    }
  };
  return (
    <>
      <div className="pn" id="seguranca">
        <h2>Segurança</h2>
        <p>
          Seus dados ficam neste computador, em um arquivo criptografado. Para os cálculos, o
          programa apenas baixa os índices do Banco Central.
        </p>
        <Selecao
          id="minutos"
          rotulo="Bloquear quando ficar sem uso por"
          valor={minutos}
          aoMudar={definir}
          opcoes={TEMPOS}
        />
        <TrocarSenha programa={programa} />
        <NovaChave programa={programa} guardada={guardada} />
      </div>
      <BackupExterno programa={programa} />
    </>
  );
}
