# Fiados Moreira

Aplicativo mobile para organizar os fiados de uma oficina mecânica, com foco em clareza financeira, rapidez de uso e funcionamento offline.

> **Seu trabalho. Seu dinheiro. Seu controle.**

## Problema

O controle informal de serviços e peças vendidos a prazo dificulta saber quem deve, quanto ainda falta pagar e quais cobranças estão vencidas. O Fiados Moreira concentrará clientes, fiados, pagamentos e cobranças em um histórico confiável, sem depender de conexão constante com a internet.

## Objetivos

- Registrar e consultar os valores a receber com segurança.
- Reduzir esquecimentos e divergências em cobranças.
- Manter rastreabilidade de pagamentos, alterações e estornos.
- Oferecer uma experiência mobile simples ao proprietário da oficina.
- Funcionar integralmente sem conta, login, internet ou servidor.

## Escopo planejado

Cadastro de clientes; fiados com serviços e peças; pagamentos parciais e totais; saldo automático; histórico financeiro; vencimentos e lembretes; cobrança pelo WhatsApp; dashboard e relatórios; comprovantes; tema claro/escuro e configurações.

O aplicativo adota arquitetura exclusivamente local. Após inicializar o SQLite e aplicar as migrations locais, a navegação abre diretamente no dashboard. Não existe cadastro de conta, login, sessão remota, sincronização ou configuração obrigatória de serviço externo.

## Stack

- Implementado: React Native 0.88, Expo SDK 58, TypeScript estrito, Expo Router, NativeWind 4/Tailwind CSS 3, Lucide React Native, React Native SVG/Reanimated, Inter/Expo Font, AsyncStorage para aparência, Zustand para rascunhos efêmeros, Expo SQLite, Drizzle ORM/Kit, Expo Crypto, Expo Notifications, Expo Clipboard, Expo Print/FileSystem/Sharing, React Hook Form, Zod, Jest 30, React Native Testing Library, ESLint e Prettier.
- Planejado: EAS Build.

Dependências planejadas serão adicionadas apenas quando houver uso real.

## Arquitetura

O projeto adota arquitetura modular por funcionalidades e estratégia Local First. Rotas ficam em `src/app`; regras e fluxos pertencem a `src/features`; persistência, integrações opcionais e estado são isolados em suas respectivas camadas. Consulte [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Estrutura

```text
fiados-moreira/
├── assets/                # Ativos estáticos e identidade visual oficial
├── docs/                  # Produto, arquitetura e decisões do projeto
├── src/
│   ├── app/               # Rotas, tabs, stacks e galeria de desenvolvimento
│   ├── components/
│   │   ├── brand/         # Componente de aplicação da identidade visual
│   │   ├── cards/         # Apresentações financeiras sem regras de domínio
│   │   ├── layouts/       # Estados e composições compartilhadas de tela
│   │   ├── navigation/    # Cabeçalhos e controles de navegação
│   │   └── ui/            # Primitivas reutilizáveis
│   ├── database/          # Conexão, schema, repositórios e provider SQLite
│   ├── features/          # Telas, domínio e serviços financeiros
│   ├── hooks/             # Hooks compartilhados, tema e banco
│   ├── services/          # Adaptadores locais e integrações externas opcionais
│   ├── theme/             # Tokens e sistema global de temas
│   └── utils/             # Moeda, iniciais e composição de classes
├── drizzle/               # Migrations SQL e metadados versionados
├── tests/                 # Testes unitários, componentes e SQLite real isolado
├── drizzle.config.ts
├── AGENTS.md
├── app.json
├── babel.config.js
├── eslint.config.js
├── jest.config.js
├── metro.config.js
├── package.json
├── tailwind.config.js
└── tsconfig.json
```

Diretórios futuros de integrações externas e stores serão criados somente quando tiverem implementação real.

## Pré-requisitos

- Node.js 24 LTS (recomendado) ou uma faixa aceita pelo campo `engines` do projeto.
- npm 10 ou superior.
- Expo Go compatível com SDK 58 ou ambiente Android/iOS configurado.
- macOS com Xcode para executar o simulador iOS localmente.

## Instalação e execução

```bash
npm install
npm start
```

Após iniciar, leia o QR code no Expo Go. Também é possível usar:

```bash
npm run android
npm run ios
npm run web
```

O APK Android é o alvo de distribuição. O alvo web existe apenas para testes de interface e não altera o funcionamento nativo nem a persistência local no Android.

## Scripts

| Script                 | Finalidade                                           |
| ---------------------- | ---------------------------------------------------- |
| `npm start`            | Inicia o servidor Expo.                              |
| `npm run start:clear`  | Inicia o Expo limpando o cache do bundler.           |
| `npm run android`      | Abre o projeto no Android.                           |
| `npm run ios`          | Abre o projeto no iOS (requer macOS para simulador). |
| `npm run web`          | Abre o alvo web para testes de interface.            |
| `npm test`             | Executa os testes automatizados uma vez.             |
| `npm run test:watch`   | Executa os testes em modo interativo.                |
| `npm run typecheck`    | Verifica tipos sem gerar arquivos.                   |
| `npm run lint`         | Executa o ESLint pela CLI do Expo.                   |
| `npm run format`       | Formata arquivos com Prettier.                       |
| `npm run format:check` | Verifica a formatação.                               |
| `npm run doctor`       | Executa o Expo Doctor.                               |
| `npm run db:generate`  | Gera migration versionada a partir do schema.        |
| `npm run db:check`     | Verifica o histórico de migrations Drizzle.          |
| `npm run db:test`      | Executa testes de persistência e domínio.            |
| `npm run validate`     | Executa tipos, lint, formatação e testes.            |

## Design System e temas

O aplicativo usa o tema claro como padrão e oferece também os modos escuro e automático, com preferência persistida localmente. A navegação e todas as telas acompanham o tema; a família Inter é carregada antes de liberar a interface.

Em desenvolvimento, execute `npm start`, abra **Ajustes → Sobre** e use o botão **Abrir galeria do Design System**. A rota protegida `/dev/design-system` reúne os componentes e permite testar inputs, moeda, toasts, diálogo, ocultação de saldo e troca de tema. Todo o segmento `/dev` redireciona em bundles de produção.

Consulte [docs/NAVIGATION.md](docs/NAVIGATION.md) para o mapa completo de rotas, convenções de parâmetros e status das telas.

Consulte [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) antes de implementar uma tela. Tokens e componentes compartilhados devem ser reutilizados em vez de estilos arbitrários por feature.

## Funcionamento local

Nenhuma variável de ambiente, conta ou credencial é necessária para usar o aplicativo. O banco `fiados-moreira.db` é aberto no armazenamento privado, as migrations SQLite são aplicadas sem recriar o arquivo e o workspace local existente é reutilizado. Recursos externos iniciados pelo usuário, como o envio pelo WhatsApp, podem depender de conexão e do aplicativo correspondente.

## Documentação

- [PRD](docs/PRD.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Banco de dados](docs/DATABASE.md)
- [Backup e restauração](docs/BACKUP.md)
- [Módulo de clientes](docs/CUSTOMERS.md)
- [Módulo de fiados](docs/DEBTS.md)
- [Módulo de pagamentos](docs/PAYMENTS.md)
- [Histórico financeiro do cliente](docs/CUSTOMER_HISTORY.md)
- [Dashboard financeiro](docs/DASHBOARD.md)
- [Pesquisa global e filtros](docs/SEARCH.md)
- [Cobrança pelo WhatsApp](docs/WHATSAPP_COLLECTIONS.md)
- [Relatórios financeiros](docs/REPORTS.md)
- [Comprovantes de pagamento](docs/PAYMENT_RECEIPTS.md)
- [Regras de negócio](docs/BUSINESS_RULES.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Navegação](docs/NAVIGATION.md)
- [Roadmap](docs/ROADMAP.md)
- [Segurança e dependências](docs/SECURITY.md)

## Status

**Prompt 17 — Simplificação da arquitetura local:** infraestrutura remota e autenticação obrigatória foram removidas. SQLite/Drizzle, workspaces, dados financeiros, auditoria e migrations locais foram preservados; o dashboard é acessado diretamente após a inicialização do banco.

**Prompt 18 — Backup e restauração:** arquivos `.fmbak` protegidos por senha podem ser salvos, compartilhados e validados antes de restaurar. A substituição transacional cria uma cópia de segurança recuperável dos dados atuais.

**Prompt 19 — Finalização do backup:** o Android salva pelo seletor nativo com conferência dos bytes, a leitura da importação é limitada e a restauração registra auditoria local. Importação, restauração, salvamento em Downloads e folha de compartilhamento foram validados em emulador Android sem rede. A transferência entre aparelhos físicos continua pendente.
