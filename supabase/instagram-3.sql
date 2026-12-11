-- Carrossel: fotos extras de cada post (lista de { url, path }).
alter table public.instagram_posts add column if not exists extras jsonb not null default '[]'::jsonb;
