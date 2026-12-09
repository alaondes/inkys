-- Esquema inicial do Supabase para a Inkys.
-- Uma tabela por coleção do Firestore: id (texto) + data (jsonb com o documento inteiro).
-- Isso preserva todos os campos do backup sem perda e permite normalizar depois.
-- RLS ligado e SEM políticas = ninguém acessa pela API pública até definirmos as regras.

do $$
declare
  t text;
  colecoes text[] := array[
    'products','orders','order_tracking','customers','coupons','kits',
    'avulso_products','materials','suppliers','documents','feedbacks',
    'agenda_tasks','finance_pending','fixed_costs',
    'accounting_entries','accounting_chart_accounts','accounting_settings',
    'accounting_invoices','accounting_xml_vault',
    'hr_employees','hr_payrolls','hr_vacations',
    'admin_users','config','settings','counters','audit_logs'
  ];
begin
  foreach t in array colecoes loop
    execute format(
      'create table if not exists public.%I (
         id text primary key,
         data jsonb not null default ''{}''::jsonb,
         created_at timestamptz not null default now(),
         updated_at timestamptz not null default now()
       )', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
