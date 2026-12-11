-- Tipo do post: 'feed' (post ou carrossel) ou 'story'.
alter table public.instagram_posts add column if not exists tipo text not null default 'feed';
