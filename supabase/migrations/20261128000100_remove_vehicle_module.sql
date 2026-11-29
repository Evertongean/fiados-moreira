drop function if exists public.create_debt(
  uuid, uuid, uuid, uuid, uuid, text, bigint, date, date, text
);
drop function if exists public.update_debt(
  uuid, uuid, uuid, uuid, text, bigint, date, date, text
);

drop index if exists public.debts_workspace_vehicle_idx;
alter table public.debts drop constraint if exists debts_workspace_customer_vehicle_fk;
alter table public.debts drop column if exists vehicle_id;

drop policy if exists vehicles_select_member on public.vehicles;
drop policy if exists vehicles_insert_member on public.vehicles;
drop policy if exists vehicles_update_member on public.vehicles;
revoke all on public.vehicles from authenticated, anon;

create function public.create_debt(
  p_workspace_id uuid,
  p_debt_id uuid,
  p_operation_id uuid,
  p_customer_id uuid,
  p_description text,
  p_total_cents bigint,
  p_service_date date,
  p_due_date date,
  p_notes text
)
returns public.debts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_debt public.debts;
  v_audit public.audit_logs;
  v_payload jsonb;
begin
  perform private.assert_workspace_member(p_workspace_id);
  perform private.lock_operation(p_workspace_id, p_operation_id);
  v_payload := jsonb_build_object(
    'customerId', p_customer_id, 'description', trim(p_description),
    'totalCents', p_total_cents, 'serviceDate', p_service_date,
    'dueDate', p_due_date, 'notes', nullif(trim(p_notes), '')
  );
  select * into v_audit from public.audit_logs
  where workspace_id = p_workspace_id and operation_id = p_operation_id;
  if found then
    if v_audit.entity_type = 'debt' and v_audit.entity_id = p_debt_id
      and v_audit.action = 'create'
      and v_audit.metadata_json ->> 'payloadFingerprint' = private.payload_fingerprint(v_payload)
    then
      select * into strict v_debt from public.debts
      where workspace_id = p_workspace_id and id = p_debt_id;
      return v_debt;
    end if;
    raise exception 'IDEMPOTENCY_CONFLICT' using errcode = '23505';
  end if;
  if not exists (
    select 1 from public.customers
    where workspace_id = p_workspace_id and id = p_customer_id
      and archived_at is null and deleted_at is null
  ) then
    raise exception 'CUSTOMER_UNAVAILABLE' using errcode = '23503';
  end if;
  insert into public.debts (
    id, workspace_id, customer_id, description, total_cents,
    service_date, due_date, notes
  ) values (
    p_debt_id, p_workspace_id, p_customer_id, trim(p_description), p_total_cents,
    p_service_date, p_due_date, nullif(trim(p_notes), '')
  ) returning * into v_debt;
  insert into public.audit_logs (
    workspace_id, actor_id, entity_type, entity_id, action, operation_id, metadata_json
  ) values (
    p_workspace_id, (select auth.uid()), 'debt', p_debt_id, 'create', p_operation_id,
    jsonb_build_object(
      'payloadFingerprint', private.payload_fingerprint(v_payload),
      'totalCents', p_total_cents
    )
  );
  return v_debt;
end;
$$;

create function public.update_debt(
  p_workspace_id uuid,
  p_debt_id uuid,
  p_operation_id uuid,
  p_description text,
  p_total_cents bigint,
  p_service_date date,
  p_due_date date,
  p_notes text
)
returns public.debts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_debt public.debts;
  v_audit public.audit_logs;
  v_paid bigint;
  v_payload jsonb;
begin
  perform private.assert_workspace_member(p_workspace_id);
  perform private.lock_operation(p_workspace_id, p_operation_id);
  v_payload := jsonb_build_object(
    'description', trim(p_description), 'totalCents', p_total_cents,
    'serviceDate', p_service_date, 'dueDate', p_due_date,
    'notes', nullif(trim(p_notes), '')
  );
  select * into v_audit from public.audit_logs
  where workspace_id = p_workspace_id and operation_id = p_operation_id;
  if found then
    if v_audit.entity_type = 'debt' and v_audit.entity_id = p_debt_id
      and v_audit.action = 'update'
      and v_audit.metadata_json ->> 'payloadFingerprint' = private.payload_fingerprint(v_payload)
    then
      select * into strict v_debt from public.debts
      where workspace_id = p_workspace_id and id = p_debt_id;
      return v_debt;
    end if;
    raise exception 'IDEMPOTENCY_CONFLICT' using errcode = '23505';
  end if;
  select * into strict v_debt from public.debts
  where workspace_id = p_workspace_id and id = p_debt_id for update;
  if v_debt.canceled_at is not null then
    raise exception 'DEBT_CANCELED' using errcode = '23514';
  end if;
  select coalesce(sum(payment.amount_cents) filter (where reversal.id is null), 0)
  into v_paid
  from public.payments payment
  left join public.payment_reversals reversal
    on reversal.workspace_id = payment.workspace_id and reversal.payment_id = payment.id
  where payment.workspace_id = p_workspace_id and payment.debt_id = p_debt_id;
  if p_total_cents < v_paid then
    raise exception 'TOTAL_BELOW_PAID' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.customers
    where workspace_id = p_workspace_id and id = v_debt.customer_id
      and (archived_at is not null or deleted_at is not null)
  ) and p_total_cents > v_paid then
    raise exception 'CUSTOMER_ARCHIVED' using errcode = '23514';
  end if;
  update public.debts set
    description = trim(p_description),
    total_cents = p_total_cents,
    service_date = p_service_date,
    due_date = p_due_date,
    notes = nullif(trim(p_notes), '')
  where workspace_id = p_workspace_id and id = p_debt_id
  returning * into v_debt;
  insert into public.audit_logs (
    workspace_id, actor_id, entity_type, entity_id, action, operation_id, metadata_json
  ) values (
    p_workspace_id, (select auth.uid()), 'debt', p_debt_id, 'update', p_operation_id,
    jsonb_build_object('payloadFingerprint', private.payload_fingerprint(v_payload))
  );
  return v_debt;
end;
$$;

revoke execute on function public.create_debt(
  uuid, uuid, uuid, uuid, text, bigint, date, date, text
) from public, anon;
revoke execute on function public.update_debt(
  uuid, uuid, uuid, text, bigint, date, date, text
) from public, anon;
grant execute on function public.create_debt(
  uuid, uuid, uuid, uuid, text, bigint, date, date, text
) to authenticated;
grant execute on function public.update_debt(
  uuid, uuid, uuid, text, bigint, date, date, text
) to authenticated;
