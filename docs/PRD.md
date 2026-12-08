# PRD — Fiados Moreira

## Visão do produto

O Fiados Moreira será a fonte confiável de informações sobre vendas e serviços fiados da oficina, permitindo registrar, cobrar e acompanhar valores a receber mesmo sem internet. A experiência deve parecer tão direta quanto uma caderneta, mas oferecer cálculo, histórico e segurança de um sistema financeiro.

## Problema

Registros dispersos e dependentes de memória causam esquecimento de cobranças, dificuldade para conferir pagamentos parciais, pouca visibilidade do caixa futuro e risco de divergências com clientes.

## Objetivos

- Centralizar clientes, serviços, peças, fiados, pagamentos e cobranças.
- Mostrar saldo, situação e vencimento sem cálculo manual.
- Tornar cobranças e consultas rápidas no celular.
- Funcionar imediatamente sem conta, login, internet ou servidor.
- Manter histórico auditável e proteger informações pessoais e financeiras.

## Público-alvo

O usuário é o proprietário de uma oficina mecânica, que opera o aplicativo no próprio aparelho e precisa de uma interface simples, legível e rápida.

## Requisitos funcionais planejados

| ID    | Requisito                                                                | Versão 1.0 |
| ----- | ------------------------------------------------------------------------ | ---------- |
| RF-01 | Cadastrar, editar, consultar e inativar clientes.                        | Sim        |
| RF-02 | Consultar o histórico financeiro completo de cada cliente.               | Sim        |
| RF-03 | Registrar fiados com serviços, peças, valor, data e vencimento opcional. | Sim        |
| RF-04 | Registrar pagamentos parciais ou totais e estornos auditáveis.           | Sim        |
| RF-05 | Calcular saldo e situação do fiado automaticamente.                      | Sim        |
| RF-06 | Exibir histórico financeiro por cliente.                                 | Sim        |
| RF-07 | Pesquisar e filtrar clientes, fiados e pagamentos.                       | Sim        |
| RF-08 | Exibir dashboard e relatórios de valores a receber/recebidos.            | Sim        |
| RF-09 | Agendar lembretes e notificações locais de cobrança.                     | Sim        |
| RF-10 | Preparar mensagem de cobrança para envio pelo WhatsApp.                  | Sim        |
| RF-11 | Gerar e compartilhar comprovante de pagamento.                           | Sim        |
| RF-12 | Abrir diretamente no dashboard após preparar o banco local.              | Sim        |
| RF-13 | Fazer backup e restauração local.                                        | Sim        |
| RF-14 | Funcionar localmente sem internet em todas as operações internas.        | Sim        |
| RF-15 | Permitir tema claro/escuro e preferências do aplicativo.                 | Sim        |

## Requisitos não funcionais

- **RNF-01 — Plataformas:** Android e iOS por meio de Expo/React Native.
- **RNF-02 — Idioma e moeda:** português brasileiro e BRL.
- **RNF-03 — Integridade:** valores em centavos inteiros; operações financeiras transacionais.
- **RNF-04 — Disponibilidade:** cadastro, consulta e pagamento essenciais disponíveis offline.
- **RNF-05 — Desempenho:** interações locais comuns devem responder sem espera perceptível; listas devem escalar com paginação/virtualização.
- **RNF-06 — Idempotência:** operações repetidas não podem duplicar pagamentos ou estornos.
- **RNF-07 — Segurança:** dados no sandbox do aplicativo, entradas validadas e ausência de credenciais ou segredos no bundle/repositório.
- **RNF-08 — Acessibilidade:** contraste, alvos de toque, labels, ordem de leitura e suporte a escala de fonte.
- **RNF-09 — Manutenibilidade:** TypeScript estrito, módulos coesos, testes e documentação atualizada.
- **RNF-10 — Recuperação:** backup validado e restauração que preserve integridade e auditoria.

## Mapeamento preliminar de telas

1. Inicialização do banco local.
2. Dashboard.
3. Clientes: lista, busca, detalhes e formulário.
4. Fiados: lista, detalhes, novo fiado e edição controlada.
5. Pagamentos: novo pagamento, confirmação, comprovante e estorno.
6. Histórico financeiro do cliente.
7. Pesquisa e filtros globais.
8. Lembretes e vencimentos.
9. Relatórios.
10. Backup e restauração local.
11. Configurações, segurança e aparência.

## Escopo da versão 1.0

Inclui os RF-01 a RF-15 para um fluxo de uso individual da oficina, com SQLite como única fonte persistente, auditoria financeira local e distribuição direta por APK Android. A compatibilidade web serve apenas a testes de interface. Contas, servidores, sincronização em nuvem, colaboração multiempresa, emissão fiscal, estoque, ordens de serviço completas, pagamentos online e integrações contábeis não fazem parte da 1.0.

## Funcionalidades futuras

- Múltiplas oficinas e perfis com permissões distintas.
- Estoque e ordem de serviço completa.
- Importação/exportação avançada e integrações contábeis.
- Cobrança automatizada multicanal e pagamentos online.
- Indicadores preditivos e versão web administrativa.

## Critérios de aceitação da versão 1.0

- O usuário consegue concluir clientes → fiado → pagamentos até quitação.
- Saldos e estados obedecem integralmente às regras documentadas.
- Operações locais persistem após reiniciar ou atualizar o aplicativo sem duplicação.
- Alterações, pagamentos e estornos financeiros possuem trilha de auditoria.
- Backup e restauração são validados em cenário de teste.
- Fluxos críticos têm testes automatizados e não apresentam erros no TypeScript, ESLint ou Expo Doctor.
- Nenhum segredo real ou dado pessoal de teste é versionado.
- O APK Android atende aos critérios essenciais de acessibilidade e possui build de lançamento validado.

## Estado atual

A fundação Expo, o Design System, a navegação, a infraestrutura local SQLite/Drizzle e os fluxos financeiros funcionam sem serviços externos e respeitam o workspace. O aplicativo abre diretamente no dashboard depois da inicialização local. Exportação criptografada e restauração local estão implementadas e aguardam aceite em dispositivo Android.
