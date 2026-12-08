# Backup e restauração local

Em **Ajustes → Backup e restauração**, confira os registros do aparelho e a data do último arquivo gerado. Para exportar, defina uma senha de 12 a 128 caracteres e confirme-a. Guarde a senha e o arquivo separadamente. A senha pertence ao arquivo e é necessária para abri-lo em qualquer aparelho.

Depois de **Exportar dados**, escolha **Salvar no celular** ou **Compartilhar arquivo**. No Android, o diálogo de salvamento aceita Downloads, Documentos e destinos oferecidos pelo aparelho. O seletor autoriza somente o arquivo criado e resolve nomes repetidos. O app confirma o salvamento após reler e comparar os bytes gravados. **Compartilhar arquivo** abre a folha nativa para WhatsApp, Google Drive ou outro aplicativo instalado. Guarde uma cópia fora do aplicativo antes de desinstalar ou trocar de aparelho.

Para importar, instale o APK no novo aparelho, abra **Importar dados**, selecione o arquivo e informe a senha. A leitura pelo seletor aceita arquivos locais e provedores compatíveis, mesmo quando o nome ou MIME informados pelo provedor mudaram. Um arquivo disponível somente online pode depender da conexão do provedor. A prévia exibe a data, as contagens, o total a receber e a presença de dados locais. Confirmar substitui integralmente os registros. As cópias de segurança internas usam a senha informada para abrir o arquivo importado na respectiva operação.

Para validar o fluxo de distribuição, use um APK ou development build atualizado com os módulos nativos do SDK 58. Um módulo Android local abre o diálogo `ACTION_CREATE_DOCUMENT`, recebe o URI autorizado e confirma a gravação. O Expo DocumentPicker abre os arquivos e o módulo lê um fluxo limitado pelo `ContentResolver`, inclusive para provedores sem acesso aleatório. O Expo Go não inclui esse módulo local. O Expo FileSystem gerencia as cópias internas. O compartilhamento usa Expo Sharing com MIME `application/octet-stream`. O app bloqueia as permissões amplas de armazenamento no manifesto Android.

O lembrete de backup usa notificações locais e depende da permissão do sistema. O intervalo inicial é desativado. É possível escolher 1, 7, 15 ou 30 dias. O alvo web continua disponível para testes de interface e a manipulação de arquivos fica no aplicativo nativo.

## Formato e integridade

- O contêiner binário v1 usa o cabeçalho `FMBK`, um byte de versão, 16 bytes de salt e 12 bytes de nonce. Os bytes restantes são o conteúdo criptografado seguido do tag de autenticação GCM de 16 bytes. O cabeçalho é autenticado como AAD.
- O aplicativo deriva uma chave por arquivo com PBKDF2-HMAC-SHA-256 de 600.000 iterações e protege o conteúdo com AES-256-GCM. A implementação vem de `@noble/hashes` e `@noble/ciphers`. Expo Crypto fornece o salt e o nonce aleatórios. A senha não entra no arquivo ou no banco.
- O conteúdo JSON em UTF-8 inclui data em UTC, versão das migrations, preferência de tema e linhas SQLite. O limite por arquivo é 32 MiB. A leitura do provedor Android é limitada em bytes antes da decodificação e evita uma cópia integral no cache, inclusive quando o provedor omite o tamanho.
- A exportação lê todas as tabelas de dados dentro de uma transação e é interrompida se o banco contiver uma tabela ausente do formato. Inclui veículos e filas legadas, vínculos, pagamentos, estornos, cancelamentos, eventos de auditoria, tentativas de cobrança, lembretes e configurações, inclusive a chave Pix. Identificadores nativos e metadados de agendamento específicos do aparelho ficam de fora. O SQLite e o armazenamento de aparência deste aplicativo não possuem contas, senhas nem biometria.
- O SQLite temporário em memória recebe somente tabelas conhecidas e valores parametrizados. Os schemas 1 a 4, correspondentes às migrations 0000 a 0003, são validados com suas constraints e atualizados pela cadeia local quando necessário. Versões futuras do contêiner ou schema são rejeitadas. O resumo usa os mesmos cálculos de saldo do domínio.

## Substituição e recuperação

A confirmação abre `BEGIN IMMEDIATE` no banco de produção. Dentro da mesma transação, o aplicativo captura os dados atuais, valida que a cópia pode ser restaurada, criptografa e grava o arquivo no armazenamento privado de documentos. Lê e confere os bytes antes de mover a cópia para o nome final. Uma falha nesse processo aborta a operação antes de qualquer exclusão.

Depois da cópia, os registros são substituídos na ordem das chaves estrangeiras, mantendo os identificadores e valores originais. As constraints e os saldos voltam a ser conferidos antes do commit. A restauração preserva a auditoria importada e registra um novo evento local na mesma transação, sem nomes de arquivo, senha, valores ou outros dados pessoais. Uma falha ou interrupção anterior ao commit preserva o banco anterior pelo rollback do SQLite. A cópia de segurança concluída continua disponível mesmo se o commit falhar.

Após o commit, a navegação recarrega o workspace restaurado e descarta rascunhos efêmeros. A preferência de aparência, persistida separadamente, é aplicada em seguida. Um marcador local permite refazer a limpeza de notificações do aparelho e o replanejamento no próximo início ou retorno ao primeiro plano se a etapa for interrompida. A entrega depende de permissões e das condições do sistema operacional.
