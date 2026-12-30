import { useState, type ChangeEvent, type FormEvent } from 'react';
import { escolherPasta, lembrarPasta } from '../armazenamento.ts';
import { deTexto, paraTexto } from '../dados.ts';
import { useApp } from '../estado/app.tsx';
import { baixar, calendario, planilhaDeProcessos } from '../exportacao.ts';
import { lerNumeroCnj } from '../nucleo/cnj.ts';
import { formatarDataComDia, hoje } from '../nucleo/datas.ts';
import type { Feriado } from '../nucleo/feriados.ts';
import { Seguranca } from '../programa/Seguranca.tsx';
import { plural } from '../texto.ts';
import type { Dados } from '../tipos.ts';

function Feriados() {
  const { dados, salvar, avisar } = useApp();
  const [data, setData] = useState('');
  const [nome, setNome] = useState('');
  const { feriados } = dados.config;
  const trocar = (novos: Feriado[]) =>
    salvar((d) => {
      d.config.feriados = novos;
    });

  const acrescentar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (!data || !nome.trim()) return;
    const outros = feriados.filter((f) => f.data !== data);
    if (await trocar([...outros, { data, nome: nome.trim() }])) {
      setData('');
      setNome('');
      avisar('Feriado acrescentado. Os prazos já lançados não mudam sozinhos.');
    }
  };
  const remover = async (feriado: Feriado) => {
    if (await trocar(feriados.filter((f) => f.data !== feriado.data))) {
      avisar('Feriado removido.', () => trocar(feriados));
    }
  };

  return (
    <div className="pn">
      <h2>Feriados do seu foro</h2>
      <p>
        Os feriados nacionais já são descontados. Acrescente aqui feriados estaduais, municipais e
        dias sem expediente do tribunal. Eles valem para todos os prazos novos.
      </p>
      <form id="ff" className="row" onSubmit={acrescentar}>
        <input
          type="date"
          id="fdata"
          required
          aria-label="Data do feriado"
          value={data}
          onChange={(e) => setData(e.target.value)}
        />
        <input
          id="fnome"
          required
          placeholder="Nome ou portaria"
          aria-label="Nome do feriado"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <button className="pri">Acrescentar</button>
      </form>
      <div id="flista">
        {feriados
          .toSorted((a, b) => a.data.localeCompare(b.data))
          .map((feriado) => (
            <div className="row feriado" key={feriado.data}>
              <span className="num">{formatarDataComDia(feriado.data)}</span>
              <span>{feriado.nome}</span>
              <button className="txt bad" onClick={() => remover(feriado)}>
                Remover
              </button>
            </div>
          ))}
        {!feriados.length && <p className="m">Nenhum feriado local cadastrado.</p>}
      </div>
    </div>
  );
}

function LocalDosDados() {
  const { origem, avisar } = useApp();
  if (origem.tipo === 'demonstracao') {
    return (
      <div className="pn">
        <h2>Onde estão seus dados</h2>
        <p>Esta é uma demonstração: nada do que você fizer aqui é gravado.</p>
      </div>
    );
  }
  const trocar = async () => {
    try {
      await lembrarPasta(await escolherPasta());
      location.reload();
    } catch (erro) {
      if ((erro as DOMException).name !== 'AbortError') avisar('Não foi possível usar essa pasta.');
    }
  };
  return (
    <div className="pn">
      <h2>Onde estão seus dados</h2>
      <p>
        Neste computador, no arquivo <b>dados-processos.json</b> da pasta{' '}
        <b>{origem.tipo === 'pasta' && origem.nome}</b>. Seus dados não são enviados para a
        internet. Para os cálculos, o sistema apenas baixa os índices do Banco Central.
      </p>
      <button onClick={trocar}>Usar outra pasta</button>
    </div>
  );
}

/** Junta um backup aos dados atuais sem substituir o que já existe. */
function juntar(atuais: Dados, backup: Dados) {
  for (const [id, processo] of Object.entries(backup.processos)) {
    if (lerNumeroCnj(processo.num)) atuais.processos[id] ??= processo;
  }
  atuais.andamentos = { ...backup.andamentos, ...atuais.andamentos };
  atuais.agenda = { ...backup.agenda, ...atuais.agenda };
  atuais.calculos = { ...backup.calculos, ...atuais.calculos };
  const datas = new Set(atuais.config.feriados.map((f) => f.data));
  atuais.config.feriados.push(...backup.config.feriados.filter((f) => !datas.has(f.data)));
}

function Backup() {
  const { dados, origem, salvar, avisar } = useApp();
  const instalado = origem.tipo === 'programa';
  const restaurar = async (evento: ChangeEvent<HTMLInputElement>) => {
    const campo = evento.currentTarget;
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    let backup: Dados;
    try {
      backup = deTexto(await arquivo.text());
    } catch {
      return avisar('Este arquivo não é um backup deste sistema.');
    } finally {
      campo.value = '';
    }
    let recuperados = 0;
    const gravou = await salvar((d) => {
      const antes = Object.keys(d.processos).length;
      juntar(d, backup);
      recuperados = Object.keys(d.processos).length - antes;
    });
    if (!gravou) return;
    const total = plural(recuperados, 'processo recuperado', 'processos recuperados');
    avisar(`Backup restaurado. ${total}; o que já existia foi mantido.`);
  };
  return (
    <div className="pn">
      <h2>Backup e exportação</h2>
      {instalado ? (
        <p>
          O programa guarda uma cópia criptografada por dia de uso, com as 30 mais recentes. Os
          arquivos exportados aqui <strong>não são criptografados</strong>: apague-os quando não
          precisar mais. O calendário leva prazos e audiências ao Google Agenda, Outlook ou celular.
        </p>
      ) : (
        <p>
          O sistema guarda uma cópia por dia de uso na subpasta “backups”, com as 30 mais recentes.
          Copie a pasta também para outro lugar, como um HD externo. O arquivo de calendário leva
          prazos e audiências ao Google Agenda, Outlook ou celular.
        </p>
      )}
      <div className="row" id="exporta">
        <button onClick={() => baixar(`backup-processos-${hoje()}.json`, paraTexto(dados))}>
          {instalado ? 'Exportar dados sem criptografia' : 'Baixar backup'}
        </button>
        <button onClick={() => baixar('processos.csv', planilhaDeProcessos(dados))}>
          Baixar planilha
        </button>
        <button onClick={() => baixar('agenda-processos.ics', calendario(dados))}>
          Baixar calendário
        </button>
      </div>
      <label className="f dica">
        {instalado
          ? 'Trazer dados da versão em HTML ou de uma exportação (.json)'
          : 'Restaurar um backup'}
        <input type="file" id="frest" accept=".json" onChange={restaurar} />
      </label>
    </div>
  );
}

export function Configuracoes() {
  return (
    <section id="v-ajustes" className="set">
      <Feriados />
      {window.programa ? <Seguranca programa={window.programa} /> : <LocalDosDados />}
      <Backup />
    </section>
  );
}
