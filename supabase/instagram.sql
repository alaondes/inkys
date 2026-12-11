-- Posts agendados do Instagram. RLS ligado e SEM políticas: só o servidor (chave secreta) lê e grava.
create table if not exists public.instagram_posts (
  id uuid primary key default gen_random_uuid(),
  produto text not null default '',
  legenda text not null,
  image_url text not null,
  image_path text not null,
  quando timestamptz not null,
  status text not null default 'agendado',
  erro text,
  media_id text,
  created_at timestamptz not null default now()
);
alter table public.instagram_posts enable row level security;

-- Guarda a chave do Instagram e a senha do relógio.
create table if not exists public.instagram_secrets (
  id text primary key,
  data jsonb not null default '{}'::jsonb
);
alter table public.instagram_secrets enable row level security;

insert into public.instagram_secrets (id, data)
values ('cron', jsonb_build_object('cronKey', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
on conflict (id) do nothing;

-- Relógio: a cada 5 minutos pede ao site para publicar o que chegou na hora.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('instagram-publicar', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://www.inkys.com.br/api/instagram',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-key', (select data->>'cronKey' from public.instagram_secrets where id = 'cron')
    ),
    body := '{"action":"publicar"}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from public.instagram_posts where status = 'agendado' and quando <= now());
$$);
