-- Guarda o preço e o modelo da arte de cada post (para avisar quando o preço mudar e refazer a arte).
alter table public.instagram_posts add column if not exists preco text not null default '';
alter table public.instagram_posts add column if not exists modelo text not null default 'classico';
