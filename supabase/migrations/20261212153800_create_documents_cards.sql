create table if not exists public.documents_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  card_type text not null check (card_type in ('payment', 'identity')),
  encrypted_payload text not null,
  encrypted_payload_iv text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists documents_cards_user_created_idx
  on public.documents_cards (user_id, created_at desc);

alter table public.documents_cards enable row level security;

create policy "Users can read their own encrypted cards"
  on public.documents_cards for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own encrypted cards"
  on public.documents_cards for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own encrypted cards"
  on public.documents_cards for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own encrypted cards"
  on public.documents_cards for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.documents_cards to authenticated;
