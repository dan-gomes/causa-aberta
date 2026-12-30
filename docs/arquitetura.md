# Arquitetura

A interface é compilada em um arquivo HTML único. Ele pode ser aberto direto no navegador, sem servidor, e é o mesmo que o programa instalado mostra.

| Caminho | Responsabilidade |
| --- | --- |
| `src/nucleo/` | Regras puras, sem tela nem rede: datas, feriados, prazos, número CNJ, andamentos, parcelas e correção |
| `src/tipos.ts` e `src/dados.ts` | Registros e formato do arquivo de dados e do backup |
| `src/banco.ts` | Dados em memória, fila de gravação e avisos de mudança |
| `src/armazenamento.ts` | Pasta do usuário e backups diários |
| `src/indices.ts` | Busca e guarda as séries do Banco Central |
| `src/exportacao.ts` | Planilha e calendário |
| `src/estado/` | Contexto do aplicativo e endereços das telas |
| `src/telas/`, `src/formularios/` e `src/componentes/` | Interface em React |
| `src/demonstracao.ts` | Dados fictícios |
| `src/programa/` | Telas que só existem no programa instalado: senha, chave, bloqueio e backup |
| `programa/` | Processo principal do Electron: janela, cofre, arquivos e atualizações |
| `scripts/arquivo-unico.ts` | Plugin do Vite que junta tudo em `dist/causa-aberta.html` |

## Estado

Os dados ficam no `banco`, fora do React. As telas os leem pelo `useApp()`, que usa `useSyncExternalStore`, e os alteram com `salvar(mudança)`. A mudança recebe uma cópia dos dados e é gravada de uma vez, então excluir um processo com seus vínculos acontece por inteiro ou não acontece.

O editor de cálculos mantém um rascunho próprio e salva sozinho, em `useSalvamento.ts`.

## Gravação

Cada mudança passa por uma fila e segue esta ordem: relê o arquivo se ele mudou por fora, faz a cópia do dia, grava e só então atualiza a memória. Se a gravação falhar, a tela continua mostrando o último estado gravado. Um arquivo danificado nunca é sobrescrito.

O arquivo tem o campo `versao`. Mudanças incompatíveis precisam aumentar esse número e converter arquivos antigos.

## Segurança

A compilação calcula o hash do código e o inclui na política de segurança de conteúdo da página. Assim, o navegador:

- executa apenas o código compilado, mesmo que um texto importado contenha HTML;
- só aceita conexões com `https://api.bcb.gov.br`.

## Programa instalado

O Electron foi escolhido porque usa o mesmo navegador nos três sistemas. Alternativas menores, como o Tauri, usam o navegador de cada sistema, e os campos de data e de mês variam entre eles.

- `programa/cofre.ts` define o formato criptografado e não conhece arquivos.
- `programa/guarda.ts` é a única parte que conhece a chave aberta. A tela recebe e entrega texto.
- `programa/ponte.ts` expõe à tela só as funções descritas em `programa/contrato.ts`. O processo principal confere a origem e o tipo de cada pedido.
- Bloquear desmonta a tela, espera as gravações, apaga a chave e recarrega a página, para os dados saírem também da memória dela.

Os dados ficam na pasta do aplicativo de cada sistema, como `%APPDATA%\Causa Aberta\dados` no Windows. Desinstalar não os apaga.
