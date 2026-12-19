-- Persistent WhatsApp Studio threads across Vercel serverless instances
create table if not exists public.whatsapp_threads (
    id text primary key,
    payload jsonb not null,
    updated_at timestamptz not null default now()
);

create index if not exists whatsapp_threads_updated_at_idx
    on public.whatsapp_threads (updated_at desc);

alter table public.whatsapp_threads enable row level security;
