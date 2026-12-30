# Arquitetura

O resultado da compilação é um arquivo HTML único. Isso permite abri-lo direto do disco, sem servidor, já que navegadores não carregam módulos separados em páginas `file://`.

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
