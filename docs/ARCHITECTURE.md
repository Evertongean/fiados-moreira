# Arquitetura

## Visão geral

O Fiados Moreira adota uma arquitetura modular, orientada a funcionalidades e Local First. SQLite é a única fonte persistente e todas as funcionalidades internas funcionam sem conta, login, internet ou servidor.

```text
Interface / Expo Router
        ↓
Casos de uso por feature
        ↓
Repositórios e serviços de domínio
        ↓
SQLite local + auditoria transacional
```

## Organização modular

- `src/app`: composição de rotas e layouts; não concentra regra de negócio.
- `src/features/<feature>`: casos de uso, componentes, schemas e tipos próprios do domínio.
- `src/components`: componentes compartilhados (`ui`, `forms`, `cards`) sem regra específica.
- `src/database`: schema Drizzle, migrations e implementações locais de repositórios.
- `src/services`: adaptadores de plataforma e integrações opcionais, como notificações, arquivos e WhatsApp.
- `src/stores`: estado global efêmero de interface; não substitui o banco.
- `src/hooks`, `src/types`, `src/utils`: elementos transversais pequenos e reutilizáveis.
- `src/theme`: tokens e composição visual.
- `tests`: utilitários e testes que não pertencem diretamente a um módulo.

Diretórios serão criados quando tiverem uma implementação real.

## Separação de responsabilidades

Rotas orquestram navegação; componentes renderizam; hooks conectam tela e casos de uso; casos de uso validam regras; repositórios abstraem persistência; adaptadores tratam APIs/plataforma. Entidades e regras financeiras não dependem de React, Expo ou serviços externos.

## Estratégia Local First

1. A entrada é validada no dispositivo.
2. A mudança financeira e o registro de auditoria são gravados na mesma transação SQLite.
3. A interface lê imediatamente o estado local confirmado.
4. Operações repetíveis usam identificadores locais para impedir duplicação.
5. Nenhuma confirmação depende de rede ou resposta de servidor.

Falha de persistência local deve impedir a confirmação visual da operação. A indisponibilidade de rede afeta somente recursos externos iniciados pelo usuário, como a abertura do WhatsApp.

Notificações locais são um efeito posterior à transação financeira: pagamentos, estornos e alterações de fiado são confirmados primeiro no SQLite, e uma eventual falha de agendamento não desfaz esses dados. O `ReminderService` reconcilia SQLite e o agendador nativo na inicialização, ao voltar ao primeiro plano e após mutações financeiras; o adaptador Expo fica isolado em `src/services/notifications`.

## Persistência local

Expo SQLite e Drizzle ORM foram introduzidos no Prompt 04. Migrations são incrementais, versionadas, empacotadas no bundle e aplicadas antes de liberar os repositórios. Escritas financeiras usam fila serial e `BEGIN IMMEDIATE`; FKs compostas isolam workspaces e clientes. Valores usam `INTEGER` em centavos, instantes usam ISO UTC e datas civis usam `YYYY-MM-DD`.

A tabela legada `sync_queue` permanece fisicamente e possui apenas um mapeamento de compatibilidade para preservar o histórico e impedir que uma geração futura proponha sua remoção destrutiva. Ela não possui relação, repositório, produtor ou consumidor. O banco local não é apagado automaticamente em falhas de migration.

## Inicialização e workspace

O layout raiz aguarda tema, fontes e `DatabaseProvider`. O provider abre o mesmo arquivo SQLite, aplica somente migrations locais pendentes e chama `WorkspaceRepository.initializeLocal()`. O repositório retorna o primeiro workspace existente sem alterar seu UUID e cria `Oficina Moreira` apenas quando nenhum workspace existe. Depois disso, o Stack monta `(tabs)` diretamente, cuja rota inicial é o dashboard.

## Gerenciamento de estado

SQLite permanece como fonte de dados persistentes. Zustand é usado somente para estado global efêmero: atualmente mantém em memória o rascunho do novo cliente entre as rotas do cadastro de fiado, sem persistência ou dados pessoais na URL. Estado local permanece no componente; formulários usam React Hook Form e Zod. Valores derivados financeiros são calculados por funções puras ou consultas consistentes, sem cópias mutáveis em várias stores.

## Tratamento de erros

Erros de validação geram mensagens acionáveis em português. Erros técnicos são normalizados em categorias (validação, persistência, integração opcional, conflito e inesperado). A interface não exibe detalhes sensíveis. Logs de desenvolvimento excluem dados pessoais e financeiros.

## Segurança

- O arquivo SQLite permanece no sandbox privado do aplicativo; isso não equivale a criptografia própria.
- O aplicativo não exige nem armazena credenciais de conta.
- Segredos e dados reais nunca entram no código, logs ou Git.
- Entradas são validadas nas fronteiras e consultas são parametrizadas.
- Auditoria append-only acompanha eventos financeiros na mesma transação local.
- Backup protegido, com integridade verificada antes da restauração.

## Estratégia de testes

- **Unitários:** dinheiro, saldo, status, datas, validações e políticas de conflito.
- **Integração:** repositories SQLite, migrations, transações, auditoria, primeira instalação e atualização preservadora.
- **Componentes:** formulários, estados vazios/erro e acessibilidade.
- **Fluxos:** cadastro, lançamento, pagamento, estorno e operação totalmente local.

Jest 30, `jest-expo` e React Native Testing Library foram antecipados no Prompt 02 para proteger utilitários monetários, persistência/resolução de tema e estados críticos dos componentes. O Prompt 23 ampliará a cobertura para integração e fluxos completos; não substitui os testes existentes.

## Decisões do Prompt 01

- Expo SDK 58 estável, React Native 0.88 e React 19.3.
- `src/app` conforme convenção oficial do Expo Router.
- TypeScript estrito com `noUncheckedIndexedAccess`.
- StyleSheet na tela provisória; NativeWind será configurado no Design System, quando houver componentes reutilizáveis.
- Nenhuma persistência, autenticação ou integração externa foi criada nesta etapa.

## Decisões do Prompt 02

- NativeWind 4.2.7 permanece na linha estável e usa Tailwind CSS 3.4.17; a linha NativeWind 5 ainda é pré-lançamento e não foi adotada.
- `ThemeProvider` concentra preferência, resolução e tokens. Variáveis semânticas do NativeWind são derivadas desses mesmos tokens, evitando uma segunda fonte de verdade.
- AsyncStorage persiste somente `light`, `dark` ou `system`; dados financeiros e credenciais continuam fora dessa camada.
- Inter é carregada em runtime com Expo Font e splash screen coordenada. Uma falha de fonte não bloqueia indefinidamente a inicialização.
- Componentes compartilhados vivem em `src/components/ui`; componentes de apresentação financeira em `src/components/cards` recebem somente propriedades e não conhecem domínio ou persistência.
- Dinheiro permanece inteiro em centavos desde a API dos componentes até os utilitários. Formatação separa parte inteira e centavos sem cálculo financeiro em ponto flutuante.
- A galeria, atualmente em `/dev/design-system`, existe apenas para desenvolvimento: o acesso visual usa `__DEV__` e a rota redireciona para `/` em produção.
- Reanimated é usado somente em feedback funcional e respeita redução de movimento. Haptics é reservado a ações relevantes.

## Decisões do Prompt 03

- O Expo Router compõe um Stack raiz, quatro JavaScript Tabs e stacks secundários por domínio. Detalhes e formulários ficam fora das tabs para aproveitar a tela inteira.
- Arquivos em `src/app` permanecem finos; as estruturas visuais foram distribuídas em `src/features/<feature>` e os elementos compartilhados em `src/components/navigation`.
- Cabeçalhos customizados reutilizam o Design System e o cabeçalho nativo não é montado em paralelo.
- Rotas dinâmicas transportam apenas identificadores validados e oferecem fallback seguro para acesso direto inválido.
- O tema da navegação deriva do mesmo `ThemeProvider`; não foi criado outro estado ou provider visual.
- A galeria foi movida para o segmento `/dev`, protegido no layout e na tela, e só recebe link em desenvolvimento.
- As telas estruturais não consultam dados simulados, não salvam formulários e não executam cálculos ou transações financeiras.
- A entrada permanece direta em `(tabs)` após a inicialização do banco local.

## Decisões do Prompt 04

- `DatabaseProvider` mantém uma única conexão, executa PRAGMAs/migrations e cria o workspace local idempotente antes da navegação.
- Drizzle é a fonte do schema, relações, tipos e migrations; repositórios usam um executor SQL estritamente parametrizado que também funciona em transações compartilhadas.
- A serialização de acesso combinada com `BEGIN IMMEDIATE` evita pagamento concorrente acima do saldo sem depender da interface.
- UUID v4 seguro vem de Expo Crypto. Pagamentos e estornos possuem `operation_id` único e conflito explícito.
- Status financeiro e atraso são derivados; pagamentos estornados permanecem no histórico e deixam de compor o líquido pago.
- A auditoria é atômica e minimizada, porém local e não inviolável. Segurança, criptografia e retenção serão aprofundadas no Prompt 20.
- Testes de integração usam `node:sqlite` com o SQL versionado. Isso não substitui validação do adaptador Expo em Android/iOS.

## Decisões do Prompt 05

- O módulo de clientes usa React Hook Form com `Controller` e Zod; SQLite continua sendo a única fonte persistente.
- `CustomerService` coordena normalização, idempotência, transações e auditoria. Telas não executam SQL nem usam operações inseguras do repositório para mutações.
- A busca por nome normaliza NFD e remove diacríticos após a consulta isolada por workspace/status, evitando depender do `NOCASE` ASCII do SQLite e evitando migration prematura.
- Criação reutiliza um UUID estável durante retentativas. Arquivamento calcula saldo líquido e grava auditoria dentro de `BEGIN IMMEDIATE`.
- `DebtService` revalida o estado ativo do cliente dentro da transação, impedindo que outro chamador contorne a restrição visual de cliente arquivado.
- Atualização de tela usa o ciclo de foco do Router e controle simples de versão da busca; Zustand ou cache remoto não foram necessários.

## Decisões do Prompt 07

- `DebtService` coordena criação, edição e cancelamento transacionais com auditoria e identificadores de operação reutilizáveis em reenvios da interface.
- `DebtRepository` oferece projeções agregadas por workspace; totais e situação são produzidos pelas funções financeiras do domínio, não pelas telas.
- Pesquisa por cliente e descrição normaliza texto em memória depois da consulta isolada por workspace, sem migration prematura.
- Cliente é imutável na edição e as validações são repetidas dentro da transação.
- O perfil do cliente consulta seus fiados reais e recarrega no foco. SQLite continua como fonte operacional única; Zustand mantém somente o rascunho efêmero entre as etapas do novo fiado e não funciona como cache financeiro.
- O schema do Prompt 04 já atendia ao módulo; nenhuma migration ou dependência foi adicionada.

## Decisões do Prompt 08

- `PaymentService` e `PaymentReversalService` permanecem como únicas portas de mutação: saldo, duplicidade e elegibilidade são revalidados dentro de `BEGIN IMMEDIATE`.
- A interface gera `operationId` e instante estáveis durante retentativas, pede confirmação explícita e só informa sucesso depois da transação e auditoria concluírem.
- O formulário usa React Hook Form, Zod e `CurrencyInput`; a prévia chama a mesma função pura usada pelo serviço para validar saldo e pagamento.
- Detalhes e histórico são projeções de leitura isoladas por workspace. Pagamentos e estornos continuam registros imutáveis, ligados ao fiado e cliente originais.
- Perfis e detalhes recarregam SQLite ao receber foco, portanto pagamentos e estornos atualizam saldos sem cache financeiro paralelo.
- O schema existente já possuía pagamentos, estornos, índices, FKs e auditoria; nenhuma migration ou dependência foi necessária.

## Decisões do Prompt 09

- `CustomerHistoryRepository` executa uma consulta consolidada por cliente e workspace, sem N+1, combinando eventos com `UNION ALL` e paginação determinística.
- Pagamentos e estornos vêm das tabelas financeiras; somente auditorias da entidade `debt` fornecem criação, alteração e cancelamento. Auditorias de pagamento são excluídas da consulta para não duplicar eventos.
- O resumo atual possui consulta independente da linha do tempo e de seus filtros. Valores vencidos usam a data civil do workspace e os cálculos preservam centavos inteiros.
- Metadados de auditoria são interpretados de forma defensiva. A interface não fabrica estado anterior quando o evento não registrou esse dado.
- A tela usa `FlatList`, busca páginas de 40 eventos e recarrega resumo e movimentações ao receber foco. SQLite permanece a única fonte de verdade.
- Nenhuma migration ou dependência foi necessária; os índices e relacionamentos existentes atendem ao volume inicial.

## Decisões do Prompt 10

- `DashboardRepository` concentra projeções de leitura agregadas e isoladas por workspace; a tela não executa SQL nem replica saldos em store.
- Saldos usam pagamentos válidos no histórico completo. Fluxos por período registram o pagamento em `paidAt` e o estorno em `reversedAt`, preservando bruto, estornos e líquido como conceitos distintos.
- Limites mensais e diários são convertidos da data civil do workspace para instantes UTC antes das consultas. Hoje não é atraso.
- O gráfico usa o React Native SVG já instalado. Nenhuma dependência, migration ou serviço remoto foi adicionado.
- O dashboard recarrega no foco, no retorno do aplicativo, na virada da data civil e por pull-to-refresh; SQLite permanece a única fonte de verdade.
- Os novos filtros `open` e `due_today` da lista de fiados sustentam a navegação dos indicadores e a seleção segura para registrar pagamento.

## Decisões do Prompt 11

- `GlobalSearchRepository` compõe projeções parametrizadas e isoladas por workspace; clientes e fiados reutilizam as agregações dos repositórios de domínio.
- A normalização Unicode e de telefone ocorre após o recorte por workspace. Cada categoria retorna no máximo 20 registros; índices textuais dependem de medição real.
- Debounce e versionamento impedem que respostas antigas substituam pesquisas rápidas. Nenhum termo sai do aparelho.
- Filtros de saldo usam somente pagamentos válidos e excluem cancelados; hoje não é atraso. Períodos de pagamento usam `paidAt` na data civil do workspace.
- Pagamentos, ainda sem listagem global própria, recebem seus filtros no painel da pesquisa.
- Nenhuma dependência, migration, store global ou integração remota foi adicionada.

## Decisões do Prompt 13

- `CollectionService` revalida saldo e telefone antes de entregar um link oficial `wa.me` ao adaptador de `Linking`; nenhuma tela escreve tentativas diretamente.
- `CollectionRepository` agrega pagamentos válidos e estornos por workspace sem N+1. A tabela `collection_attempts` é separada de auditorias e movimentações financeiras e não contém mensagem, telefone ou valor.
- Modelos ficam em `settings`, isolados por workspace. A mensagem é gerada offline e pode ser revisada ou copiada com Expo Clipboard.
- A conclusão de `Linking.openURL` registra somente uma tentativa de abertura; envio e entrega não são inferidos.

## Decisões do Prompt 14

- `ReportRepository` produz saldos atuais e movimentações do período em duas consultas agregadas, parametrizadas e isoladas por workspace; componentes não executam SQL.
- O saldo atual reutiliza a semântica do dashboard: exclui cancelados e subtrai somente pagamentos não estornados. Pagamentos entram no bruto por `paidAt`; estornos entram por `reversedAt` e podem ocorrer em outro período.
- Períodos são limites civis convertidos para UTC pelo utilitário já usado no dashboard. A interface não apresenta posição atual como saldo histórico retroativo.
- A evolução usa React Native SVG e agrupa períodos extensos em até 12 blocos preservando os totais. Nenhuma biblioteca de gráficos foi adicionada.
- CSV é uma transformação pura protegida contra fórmulas. O adaptador Expo cria arquivo no cache, compartilha após confirmação e o remove mesmo em falha; consultas e exportações são somente leitura.

## Decisões do Prompt 15

- `PaymentRepository.findReceiptDetails` monta uma projeção única, parametrizada e isolada por workspace com pagamento, cliente, fiado, oficina, estorno e auditorias; não há consulta por item.
- Novos pagamentos registram no mesmo evento de auditoria o total do fiado, o total pago e o saldo após a operação. Comprovantes antigos omitem essas linhas quando não existe snapshot íntegro, em vez de apresentar o saldo atual como histórico.
- `PaymentReceiptService` transforma somente pagamentos persistidos em HTML escapado. O identificador `FM-<UUID do pagamento>` é determinístico e permanece igual em reemissões.
- O adaptador Expo Print gera o PDF no cache local; Expo Sharing abre a folha nativa somente após ação do usuário e Expo FileSystem remove o arquivo temporário após o compartilhamento ou ao sair da tela.
- A geração é somente leitura, funciona offline e não cria tabela ou migration. Compartilhamento depende dos aplicativos e recursos disponíveis no dispositivo.

## Decisões do Prompt 17 — simplificação local

- A infraestrutura de nuvem, autenticação remota, sessões e rotas públicas foi removida.
- O aplicativo abre diretamente no dashboard depois que o SQLite está pronto.
- Nenhuma migration SQLite existente foi apagada ou reescrita; dados, workspaces e identificadores permanecem intactos.
- A fila legada de sincronização ficou somente com um mapeamento de compatibilidade, sem relação ou fluxo operacional, para evitar perda por migration destrutiva.
- A compatibilidade web para testes de interface foi preservada sem alterar o alvo de distribuição por APK.
- Biometria e PIN foram removidos porque a implementação existente dependia do vínculo remoto; nenhum mecanismo de autenticação novo foi introduzido.

## Decisões do Prompt 18 — backup e restauração

- O domínio gera uma captura transacional do SQLite, protegida por senha em um [arquivo `.fmbak`](BACKUP.md).
- A importação valida linhas e relacionamentos em memória usando as migrations versionadas. Uma única transação de produção grava a cópia de recuperação antes de substituir qualquer linha.
- O SQLite confirma os registros antes de recarregar as telas e reagendar as notificações. Os adaptadores de arquivos e notificações ficam separados dos cálculos financeiros.

## Decisões do Prompt 19 — finalização do backup

- O módulo Expo local usa o seletor de documentos do Android para salvar fora do sandbox. O acesso se limita ao destino escolhido, e o app só confirma o salvamento depois de comparar os bytes gravados.
- A importação usa o seletor do Android e limita a leitura do documento no `ContentResolver`. O formato criptografado continua portátil entre instalações compatíveis.
- A transação de restauração registra um evento de auditoria local depois de validar os registros importados. Uma falha nessa etapa também reverte a substituição.
