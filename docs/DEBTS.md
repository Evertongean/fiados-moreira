# Módulo de fiados

## Estado da implementação

O Prompt 07 implementou o fluxo offline de fiados sobre o SQLite existente. A aba permite cadastrar, listar, pesquisar por cliente ou descrição e filtrar por pendente, parcialmente pago, atrasado, quitado ou cancelado. Cadastro e edição usam React Hook Form, Zod e o `CurrencyInput` compartilhado.

O novo fiado começa pela busca de clientes ativos por nome ou telefone. A seleção abre os dados do lançamento; a ação **Novo cliente** abre uma rota própria com nome, telefone/WhatsApp e endereço, mantendo o rascunho apenas em memória até retornar ao formulário do fiado. O aviso visual de cadastro offline foi removido, mas a operação continua local. Se for um novo cliente, ele é criado com o fiado na mesma transação; falhas revertem ambas as gravações. A entidade de clientes, seus UUIDs e todos os fiados e pagamentos relacionados permanecem inalterados.

Fiados também aparecem no perfil do cliente, que pode abrir o cadastro com o cliente preenchido. Clientes arquivados permanecem no histórico, mas não podem receber novos lançamentos.

## Regras e persistência

- `DebtService` valida o cliente dentro da mesma transação da escrita e da auditoria.
- Criação e edição iniciadas pela interface recebem um `operationId` estável para evitar duplicação em reenvios.
- Valores persistem em centavos inteiros positivos. Redução abaixo do líquido pago é rejeitada.
- Edição não pode reabrir saldo de fiado quitado enquanto o cliente estiver arquivado.
- Situação financeira e atraso continuam derivados por `finance.ts` e `status.ts`; a interface apenas apresenta o resultado.
- Cancelamento exige justificativa, preserva o registro e é bloqueado enquanto houver pagamento líquido válido.
- Consultas agregadas do `DebtRepository` isolam o workspace e retornam cliente, bruto pago, estornos, líquido e saldo.
- Novos timestamps usam ISO UTC.

A migration `0003` removeu o vínculo legado de veículo dos fiados, preservando todos os lançamentos, pagamentos e históricos existentes.

## Integração com pagamentos

O Prompt 08 habilitou **Registrar pagamento** em fiados com saldo e adicionou progresso, total líquido pago e histórico cronológico de pagamentos e estornos. Cada evento abre os detalhes do pagamento; fiados quitados ou cancelados não oferecem nova cobrança. O perfil do cliente recarrega os saldos derivados ao receber foco.

## Pesquisa e filtros avançados

Além da situação financeira já existente, a listagem combina condição de atraso, cliente, período de criação ou vencimento, faixa de valor, presença de vencimento e ordenação por data, saldo ou vencimento. A pesquisa global usa a mesma projeção agregada do `DebtRepository`, sem duplicar regras de saldo ou status.

Notificações, WhatsApp, Supabase e sincronização não fazem parte deste módulo.

A suíte automatizada cobre criação e edição idempotentes, cancelamento, busca, filtros, vencimento, dinheiro, vínculos e isolamento por workspace. A validação manual em Android e iOS continua pendente.
