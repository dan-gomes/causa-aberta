# Arquitetura

O resultado da compilação é um arquivo HTML único. Isso permite abri-lo direto do disco, sem servidor, já que navegadores não carregam módulos separados em páginas `file://`.

| Arquivo | Responsabilidade |
| --- | --- |
| `src/nucleo/` | Regras puras, sem tela nem rede: datas, feriados, prazos, número CNJ, andamentos, parcelas e correção |
| `src/indices.js` | Busca e guarda as séries do Banco Central |
| `src/dados.js` | Formato do arquivo de dados e do backup |
| `src/banco.js` | Registros em memória, fila de gravação e avisos de mudança |
| `src/armazenamento.js` | Pasta do usuário, backups diários e tela de entrada |
| `src/demonstracao.js` | Dados fictícios |
| `src/app.js` | Telas e formulários |
| `scripts/construir.mjs` | Junta tudo em `dist/causa-aberta.html` |

## Gravação

Cada mudança passa por uma fila e segue esta ordem: relê o arquivo se ele mudou por fora, faz a cópia do dia, grava e só então atualiza a memória. Se a gravação falhar, a tela continua mostrando o último estado gravado. Um arquivo danificado nunca é sobrescrito.

O arquivo tem o campo `versao`. Mudanças incompatíveis precisam aumentar esse número e converter arquivos antigos.

## Segurança

A compilação calcula o hash do código e o inclui na política de segurança de conteúdo da página. Assim, o navegador:

- executa apenas o código compilado, mesmo que um texto importado contenha HTML;
- só aceita conexões com `https://api.bcb.gov.br`.
