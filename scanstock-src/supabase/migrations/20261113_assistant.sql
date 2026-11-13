-- AI assistant (ss-assistant edge function): per-business monthly usage, used to cap spend.
-- Also: UK shops are the target market, so new businesses default to £.

create table public.ss_ai_usage (
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),     -- 'YYYY-MM' (UTC)
  requests integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  cache_write_tokens bigint not null default 0,
  web_searches integer not null default 0,
  cost_usd numeric(10,4) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (business_id, month)
);
alter table public.ss_ai_usage enable row level security;

-- Owner can see their own usage; nobody writes from the client.
create policy "owner reads ai usage" on public.ss_ai_usage for select
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));

-- Called only by the edge function with the service role.
create or replace function public.ss_ai_add_usage(
  p_business_id uuid, p_month text, p_input bigint, p_output bigint,
  p_cache_read bigint, p_cache_write bigint, p_searches integer, p_cost numeric
)
returns numeric
language sql
security definer
set search_path to 'public'
as $$
  insert into public.ss_ai_usage as u
    (business_id, month, requests, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, web_searches, cost_usd, updated_at)
  values (p_business_id, p_month, 1, p_input, p_output, p_cache_read, p_cache_write, p_searches, p_cost, now())
  on conflict (business_id, month) do update set
    requests = u.requests + 1,
    input_tokens = u.input_tokens + excluded.input_tokens,
    output_tokens = u.output_tokens + excluded.output_tokens,
    cache_read_tokens = u.cache_read_tokens + excluded.cache_read_tokens,
    cache_write_tokens = u.cache_write_tokens + excluded.cache_write_tokens,
    web_searches = u.web_searches + excluded.web_searches,
    cost_usd = u.cost_usd + excluded.cost_usd,
    updated_at = now()
  returning cost_usd;
$$;
revoke execute on function public.ss_ai_add_usage(uuid, text, bigint, bigint, bigint, bigint, integer, numeric) from public, anon, authenticated;
grant execute on function public.ss_ai_add_usage(uuid, text, bigint, bigint, bigint, bigint, integer, numeric) to service_role;

alter table public.ss_businesses alter column currency set default '£';
