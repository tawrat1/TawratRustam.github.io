-- Competitor price checker (ss-price-check edge function).
--
-- ss_retail_index: public product URLs + titles from the retailers' own sitemaps
--   (Poundland, Yorkshire Trading, Home Bargains), refreshed weekly. Shared by all
--   businesses; service role only.
-- ss_competitor_prices: per-product results the owner sees (cached 3 days).
-- Fetching is done server-side, robots.txt-aware and rate-limited; see the function.

create extension if not exists pg_trgm with schema extensions;

create table public.ss_retail_index (
  url text primary key,
  retailer text not null,
  title text not null,
  seen_at timestamptz not null default now()
);
create index ss_retail_index_title_trgm on public.ss_retail_index using gin (title extensions.gin_trgm_ops);
create index ss_retail_index_retailer_seen_idx on public.ss_retail_index (retailer, seen_at);
alter table public.ss_retail_index enable row level security; -- no policies: service role only

create table public.ss_retail_refresh (
  retailer text primary key,
  refreshed_at timestamptz not null,
  url_count integer not null default 0
);
alter table public.ss_retail_refresh enable row level security; -- service role only

create table public.ss_competitor_prices (
  product_id uuid not null references public.ss_products(id) on delete cascade,
  retailer text not null,
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  url text,
  title text,
  price numeric(12,2),
  match text not null check (match in ('barcode', 'name', 'none')),
  checked_at timestamptz not null default now(),
  primary key (product_id, retailer)
);
create index ss_competitor_prices_business_id_idx on public.ss_competitor_prices (business_id);
alter table public.ss_competitor_prices enable row level security;
create policy "owner reads competitor prices" on public.ss_competitor_prices for select
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));

create table public.ss_price_check_usage (
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  day date not null,
  checks integer not null default 0,
  primary key (business_id, day)
);
alter table public.ss_price_check_usage enable row level security; -- service role only

-- Best title matches per retailer for a product name (trigram similarity).
create or replace function public.ss_retail_candidates(p_query text, p_per_retailer integer default 3)
returns table (retailer text, url text, title text, sim real)
language sql
stable
security definer
set search_path to public, extensions
as $$
  select retailer, url, title, sim from (
    select i.retailer, i.url, i.title, similarity(i.title, lower(p_query)) as sim,
           row_number() over (partition by i.retailer order by similarity(i.title, lower(p_query)) desc) as rn
    from public.ss_retail_index i
    where i.title % lower(p_query)
  ) x
  where rn <= p_per_retailer
  order by retailer, sim desc;
$$;
revoke execute on function public.ss_retail_candidates(text, integer) from public, anon, authenticated;
grant execute on function public.ss_retail_candidates(text, integer) to service_role;

-- Count one check for today; false once the daily limit is reached.
create or replace function public.ss_price_check_bump(p_business_id uuid, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path to public
as $$
declare v integer;
begin
  insert into public.ss_price_check_usage as u (business_id, day, checks)
  values (p_business_id, current_date, 1)
  on conflict (business_id, day) do update set checks = u.checks + 1
    where u.checks < p_limit
  returning checks into v;
  return v is not null;
end;
$$;
revoke execute on function public.ss_price_check_bump(uuid, integer) from public, anon, authenticated;
grant execute on function public.ss_price_check_bump(uuid, integer) to service_role;
