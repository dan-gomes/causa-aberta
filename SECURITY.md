# Segurança

## Relatar uma vulnerabilidade

Não abra uma issue pública. Use **Security > Report a vulnerability** no GitHub e descreva como repetir o problema, sem dados reais de clientes.

Interessam, por exemplo: leitura dos dados sem a senha, execução de código a partir de texto importado, envio de dados para fora do computador e perda ou corrupção do arquivo.

## Programa instalado: o que protege

- **Computador perdido ou roubado, ou alguém que copie o arquivo:** os dados são cifrados com AES-256-GCM por uma chave aleatória. Essa chave só é aberta pela senha, com scrypt (N = 2¹⁷, r = 8, p = 1), ou pela chave de recuperação de 160 bits.
- **Alteração do arquivo:** qualquer mudança é percebida, e o arquivo não é aberto.
- **Alguém usando o computador na sua ausência:** o programa bloqueia sem uso, na suspensão e no bloqueio de tela, e apaga a chave e os dados da tela.
- **Texto malicioso importado:** a tela roda isolada, sem acesso a arquivos nem ao sistema, e só executa o código do próprio programa.

## O que não protege

- **Computador com vírus.** Enquanto o programa está aberto, um programa malicioso com as suas permissões pode ler a memória e o que você digita.
- **Senha fraca ou reutilizada.** Quem copiar o arquivo pode tentar adivinhá-la sem limite de tentativas.
- **Backups antigos** continuam abrindo com a senha que valia quando foram feitos. Se ela vazar, apague-os.
- **Arquivos exportados** em planilha, calendário, PDF ou JSON não são criptografados.
- **A versão em HTML** não tem senha nem criptografia.

## Instaladores e atualizações

Os instaladores são gerados pelo GitHub Actions e ainda não têm certificado de assinatura. O programa baixa atualizações dos lançamentos deste repositório por HTTPS e confere o SHA-512 publicado com elas. Portanto, a segurança das atualizações depende da conta do GitHub que publica as versões, que deve usar verificação em duas etapas.

## Versões

Só a versão mais recente recebe correções.
