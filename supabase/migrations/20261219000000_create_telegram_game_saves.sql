create table if not exists public.telegram_game_saves (
  telegram_user_id text primary key check (telegram_user_id ~ '^[0-9]{1,20}$'),
  save_data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.telegram_game_saves enable row level security;
revoke all on table public.telegram_game_saves from anon, authenticated;
revoke all on table public.telegram_game_saves from public;
grant all on table public.telegram_game_saves to service_role;
