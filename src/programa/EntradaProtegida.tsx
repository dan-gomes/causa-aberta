import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Programa, Segredo } from '../../programa/contrato.ts';
import type { Banco } from '../banco.ts';
import { Campo } from '../componentes/campos.tsx';
import { dadosVazios, paraTexto } from '../dados.ts';
import { ChaveDeRecuperacao } from './ChaveDeRecuperacao.tsx';
import { bancoProtegido, exigir } from './instalado.ts';

type Passo =
  | { nome: 'carregando' | 'criar' | 'entrar' | 'recuperar' }
  | { nome: 'guardarChave'; chave: string; texto: string }
  | { nome: 'restaurar'; arquivo: string; comChave: boolean; voltar: 'criar' | 'entrar' };

function CampoDeSenha(props: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar(valor: string): void;
  nova?: boolean;
  focar?: boolean;
}) {
  const { nova, focar, ...campo } = props;
  return (
    <Campo
      {...campo}
      type="password"
      autoFocus={focar}
      autoComplete={nova ? 'new-password' : 'current-password'}
      maxLength={200}
    />
  );
}

/** Formulário que mostra o andamento e o erro do próprio envio. */
function Etapa({
  titulo,
  botao,
  aoEnviar,
  children,
  outros,
}: {
  titulo: string;
  botao: string;
  aoEnviar(): Promise<void>;
  children: ReactNode;
  outros?: ReactNode;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setErro('');
    try {
      await aoEnviar();
    } catch (motivo) {
      setErro((motivo as Error).message);
      setOcupado(false);
    }
  };
  return (
    <form onSubmit={enviar}>
      <h2>{titulo}</h2>
      {children}
      <p id="pe" role="alert">
        {erro}
      </p>
      <div className="row">
        <button className="pri" disabled={ocupado}>
          {ocupado ? 'Aguarde…' : botao}
        </button>
        {outros}
      </div>
    </form>
  );
}

function useNovaSenha() {
  const [senha, setSenha] = useState('');
  const [repetida, setRepetida] = useState('');
  const campos = (focar = false) => (
    <>
      <CampoDeSenha
        id="nova"
        rotulo="Nova senha (10 caracteres ou mais)"
        valor={senha}
        aoMudar={setSenha}
        nova
        focar={focar}
      />
      <CampoDeSenha
        id="repetir"
        rotulo="Repita a senha"
        valor={repetida}
        aoMudar={setRepetida}
        nova
      />
    </>
  );
  const conferir = () => {
    if (senha !== repetida) throw new Error('As duas senhas estão diferentes.');
    return senha;
  };
  return { campos, conferir };
}

/** Senha do dia a dia, ou chave de recuperação com uma senha nova. */
function useSegredo(comChave: boolean) {
  const [senha, setSenha] = useState('');
  const [chave, setChave] = useState('');
  const nova = useNovaSenha();
  const campos = comChave ? (
    <>
      <Campo
        id="recuperacao"
        rotulo="Chave de recuperação"
        placeholder="0000-0000-0000-0000-0000-0000-0000-0000"
        valor={chave}
        aoMudar={setChave}
        autoComplete="off"
        autoFocus
      />
      {nova.campos()}
    </>
  ) : (
    <CampoDeSenha id="senha" rotulo="Senha" valor={senha} aoMudar={setSenha} focar />
  );
  const obter = (): Segredo => (comChave ? { chave, novaSenha: nova.conferir() } : { senha });
  return { campos, obter };
}

interface PropsDoPasso {
  programa: Programa;
  irPara(passo: Passo): void;
  aoAbrir(texto: string): void;
}

function Criar({ programa, irPara, restaurar }: PropsDoPasso & { restaurar: ReactNode }) {
  const { campos, conferir } = useNovaSenha();
  const texto = paraTexto(dadosVazios());
  return (
    <Etapa
      titulo="Crie a senha dos seus dados"
      botao="Criar senha"
      aoEnviar={async () => {
        const chave = await exigir(programa.criar(conferir(), texto));
        irPara({ nome: 'guardarChave', chave, texto });
      }}
      outros={restaurar}
    >
      <p>
        Os processos ficam só neste computador, em um arquivo criptografado com esta senha. Uma
        frase com algumas palavras é mais segura e mais fácil de lembrar.
      </p>
      {campos(true)}
    </Etapa>
  );
}

function Entrar({
  programa,
  irPara,
  aoAbrir,
  comChave,
  restaurar,
}: PropsDoPasso & { comChave: boolean; restaurar: ReactNode }) {
  const { campos, obter } = useSegredo(comChave);
  return (
    <Etapa
      titulo={comChave ? 'Recuperar o acesso' : 'Digite sua senha'}
      botao={comChave ? 'Trocar a senha e abrir' : 'Abrir'}
      aoEnviar={async () => aoAbrir(await exigir(programa.abrir(obter())))}
      outros={
        <>
          <button type="button" onClick={() => irPara({ nome: comChave ? 'entrar' : 'recuperar' })}>
            {comChave ? 'Voltar' : 'Esqueci a senha'}
          </button>
          {!comChave && restaurar}
        </>
      }
    >
      {campos}
    </Etapa>
  );
}

function Restaurar({
  programa,
  irPara,
  aoAbrir,
  passo,
}: PropsDoPasso & { passo: Extract<Passo, { nome: 'restaurar' }> }) {
  const { campos, obter } = useSegredo(passo.comChave);
  return (
    <Etapa
      titulo="Restaurar um backup"
      botao="Restaurar"
      aoEnviar={async () => aoAbrir(await exigir(programa.restaurar(obter())))}
      outros={
        <>
          <button type="button" onClick={() => irPara({ ...passo, comChave: !passo.comChave })}>
            {passo.comChave ? 'Usar a senha' : 'Usar a chave de recuperação'}
          </button>
          <button type="button" onClick={() => irPara({ nome: passo.voltar })}>
            Voltar
          </button>
        </>
      }
    >
      <p>
        Arquivo: <strong>{passo.arquivo}</strong>. Use a senha que valia quando ele foi feito.
        {passo.voltar === 'entrar' &&
          ' Ele vai substituir os dados deste computador; os atuais ficam guardados na pasta de backups.'}
      </p>
      {campos}
    </Etapa>
  );
}

export function EntradaProtegida({
  programa,
  aoAbrir,
}: {
  programa: Programa;
  aoAbrir(banco: Banco): void;
}) {
  const [passo, setPasso] = useState<Passo>({ nome: 'carregando' });
  useEffect(() => {
    void programa.estado().then(({ existe }) => setPasso({ nome: existe ? 'entrar' : 'criar' }));
  }, [programa]);

  const abrir = (texto: string) => aoAbrir(bancoProtegido(programa, texto));
  const comum = { programa, irPara: setPasso, aoAbrir: abrir };
  const botaoRestaurar = (voltar: 'criar' | 'entrar') => (
    <button
      type="button"
      onClick={async () => {
        const arquivo = await programa.escolherBackup();
        if (arquivo) setPasso({ nome: 'restaurar', arquivo, comChave: false, voltar });
      }}
    >
      Restaurar um backup
    </button>
  );

  const conteudo = () => {
    switch (passo.nome) {
      case 'carregando':
        return <p>Abrindo…</p>;
      case 'criar':
        return <Criar {...comum} restaurar={botaoRestaurar('criar')} />;
      case 'entrar':
      case 'recuperar':
        return (
          <Entrar
            key={passo.nome}
            {...comum}
            comChave={passo.nome === 'recuperar'}
            restaurar={botaoRestaurar('entrar')}
          />
        );
      case 'restaurar':
        return <Restaurar key={String(passo.comChave)} {...comum} passo={passo} />;
      case 'guardarChave':
        return (
          <ChaveDeRecuperacao
            chave={passo.chave}
            aoGuardar={async () => {
              await programa.confirmarChaveGuardada();
              abrir(passo.texto);
            }}
          />
        );
    }
  };
  return (
    <main id="cofre">
      <div className="pn">
        <h1>Causa Aberta</h1>
        {conteudo()}
      </div>
    </main>
  );
}
