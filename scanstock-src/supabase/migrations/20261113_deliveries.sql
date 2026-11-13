-- Deliveries tab: suppliers, supplier price comparison, purchase orders (with
-- "mark delivered" -> stock in), and photo stock takes.
--
-- All owner-only. Stock is only ever changed through the two SECURITY DEFINER
-- functions below (ss_receive_order, ss_submit_stocktake), same principle as
-- ss_record_sale: clients never get a raw path to rewrite stock counts.

-- ---------------------------------------------------------------- suppliers
create table public.ss_suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  branch text,
  website text,
  phone text,
  whatsapp text,
  email text,
  notes text,
  created_at timestamptz not null default now()
);
create index ss_suppliers_business_id_idx on public.ss_suppliers(business_id);

create table public.ss_supplier_prices (
  supplier_id uuid not null references public.ss_suppliers(id) on delete cascade,
  product_id uuid not null references public.ss_products(id) on delete cascade,
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  price numeric(12,2) not null check (price >= 0),
  updated_at timestamptz not null default now(),
  primary key (supplier_id, product_id)
);
create index ss_supplier_prices_business_id_idx on public.ss_supplier_prices(business_id);
create index ss_supplier_prices_product_id_idx on public.ss_supplier_prices(product_id);

-- ---------------------------------------------------------------- orders
create table public.ss_orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  supplier_id uuid references public.ss_suppliers(id) on delete set null,
  warehouse_id uuid not null references public.ss_warehouses(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft', 'sent', 'delivered', 'cancelled')),
  notes text,
  created_by uuid references public.ss_members(id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  delivered_at timestamptz
);
create index ss_orders_business_created_idx on public.ss_orders(business_id, created_at desc);
create index ss_orders_supplier_id_idx on public.ss_orders(supplier_id);
create index ss_orders_warehouse_id_idx on public.ss_orders(warehouse_id);
create index ss_orders_created_by_idx on public.ss_orders(created_by);

create table public.ss_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ss_orders(id) on delete cascade,
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  product_id uuid not null references public.ss_products(id) on delete cascade,
  qty integer not null check (qty > 0),
  unit_price numeric(12,2) check (unit_price >= 0),
  unique (order_id, product_id)
);
create index ss_order_items_business_id_idx on public.ss_order_items(business_id);
create index ss_order_items_product_id_idx on public.ss_order_items(product_id);

-- A delivered order has already added its items to stock. Only ss_receive_order may
-- move an order to 'delivered', and nothing may move it back out (that would let the
-- same delivery be received twice).
create or replace function public.ss_orders_guard_status()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if coalesce(current_setting('ss.receiving', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'delivered' or new.delivered_at is not null then
      raise exception 'orders can only be marked delivered via ss_receive_order';
    end if;
    return new;
  end if;
  if old.status = 'delivered' then
    raise exception 'a delivered order cannot be changed';
  end if;
  if new.status = 'delivered' or new.delivered_at is distinct from old.delivered_at then
    raise exception 'orders can only be marked delivered via ss_receive_order';
  end if;
  return new;
end;
$$;
create trigger ss_orders_guard_status
  before insert or update on public.ss_orders
  for each row execute function public.ss_orders_guard_status();

-- ---------------------------------------------------------------- stock takes
create table public.ss_stocktakes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  warehouse_id uuid not null references public.ss_warehouses(id) on delete cascade,
  created_by uuid references public.ss_members(id) on delete set null,
  notes text,
  photo_paths text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index ss_stocktakes_business_created_idx on public.ss_stocktakes(business_id, created_at desc);
create index ss_stocktakes_warehouse_id_idx on public.ss_stocktakes(warehouse_id);
create index ss_stocktakes_created_by_idx on public.ss_stocktakes(created_by);

create table public.ss_stocktake_lines (
  stocktake_id uuid not null references public.ss_stocktakes(id) on delete cascade,
  product_id uuid not null references public.ss_products(id) on delete cascade,
  business_id uuid not null references public.ss_businesses(id) on delete cascade,
  expected integer not null,
  counted integer not null check (counted >= 0),
  primary key (stocktake_id, product_id)
);
create index ss_stocktake_lines_business_id_idx on public.ss_stocktake_lines(business_id);
create index ss_stocktake_lines_product_id_idx on public.ss_stocktake_lines(product_id);

-- ---------------------------------------------------------------- RLS
alter table public.ss_suppliers enable row level security;
alter table public.ss_supplier_prices enable row level security;
alter table public.ss_orders enable row level security;
alter table public.ss_order_items enable row level security;
alter table public.ss_stocktakes enable row level security;
alter table public.ss_stocktake_lines enable row level security;

-- suppliers / supplier prices / orders: owner reads, owner + live subscription writes
create policy "owner reads suppliers" on public.ss_suppliers for select
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));
create policy "owner inserts suppliers" on public.ss_suppliers for insert
  with check (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and (select ss_subscription_ok()));
create policy "owner updates suppliers" on public.ss_suppliers for update
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()))
  with check (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and (select ss_subscription_ok()));
create policy "owner deletes suppliers" on public.ss_suppliers for delete
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));

create policy "owner reads supplier prices" on public.ss_supplier_prices for select
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));
create policy "owner inserts supplier prices" on public.ss_supplier_prices for insert
  with check (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and (select ss_subscription_ok()));
create policy "owner updates supplier prices" on public.ss_supplier_prices for update
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()))
  with check (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and (select ss_subscription_ok()));
create policy "owner deletes supplier prices" on public.ss_supplier_prices for delete
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));

create policy "owner reads orders" on public.ss_orders for select
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));
create policy "owner inserts orders" on public.ss_orders for insert
  with check (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and (select ss_subscription_ok()));
create policy "owner updates orders" on public.ss_orders for update
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()))
  with check (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and (select ss_subscription_ok()));
create policy "owner deletes open orders" on public.ss_orders for delete
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and status in ('draft', 'cancelled'));

-- order lines are only editable while the order is still open (draft/sent)
create policy "owner reads order items" on public.ss_order_items for select
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));
create policy "owner inserts order items" on public.ss_order_items for insert
  with check (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and (select ss_subscription_ok())
    and exists (select 1 from public.ss_orders o where o.id = order_id and o.business_id = ss_order_items.business_id and o.status in ('draft', 'sent')));
create policy "owner updates order items" on public.ss_order_items for update
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()))
  with check (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()) and (select ss_subscription_ok())
    and exists (select 1 from public.ss_orders o where o.id = order_id and o.business_id = ss_order_items.business_id and o.status in ('draft', 'sent')));
create policy "owner deletes order items" on public.ss_order_items for delete
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner())
    and exists (select 1 from public.ss_orders o where o.id = order_id and o.business_id = ss_order_items.business_id and o.status in ('draft', 'sent')));

-- stock takes: read-only to the owner; every write goes through ss_submit_stocktake
create policy "owner reads stocktakes" on public.ss_stocktakes for select
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));
create policy "owner reads stocktake lines" on public.ss_stocktake_lines for select
  using (business_id = (select ss_my_business_id()) and (select ss_i_am_owner()));

-- ---------------------------------------------------------------- receive a delivery
create or replace function public.ss_receive_order(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_business_id uuid;
  v_order public.ss_orders;
  v_count integer := 0;
  r record;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  v_business_id := public.ss_my_business_id();
  if v_business_id is null or not public.ss_i_am_owner() then raise exception 'owner only'; end if;
  if not public.ss_subscription_ok() then raise exception 'subscription inactive'; end if;

  select * into v_order from public.ss_orders
  where id = p_order_id and business_id = v_business_id
  for update;
  if not found then raise exception 'order not found'; end if;
  if v_order.status not in ('draft', 'sent') then
    raise exception 'order is already %', v_order.status;
  end if;
  if not exists (select 1 from public.ss_warehouses where id = v_order.warehouse_id and business_id = v_business_id) then
    raise exception 'warehouse not found';
  end if;

  for r in
    select i.product_id, i.qty
    from public.ss_order_items i
    join public.ss_products p on p.id = i.product_id and p.business_id = v_business_id
    where i.order_id = p_order_id and i.business_id = v_business_id
  loop
    insert into public.ss_stock(product_id, warehouse_id, business_id, price, stock)
    values (r.product_id, v_order.warehouse_id, v_business_id, null, r.qty)
    on conflict (product_id, warehouse_id) do update set stock = public.ss_stock.stock + excluded.stock;
    v_count := v_count + 1;
  end loop;

  perform set_config('ss.receiving', 'on', true);
  update public.ss_orders set status = 'delivered', delivered_at = now() where id = p_order_id;
  perform set_config('ss.receiving', 'off', true);

  return v_count;
end;
$$;
revoke execute on function public.ss_receive_order(uuid) from public, anon;
grant execute on function public.ss_receive_order(uuid) to authenticated;

-- ---------------------------------------------------------------- submit a stock take
-- p_lines: [{"product_id": "...", "counted": 12}, ...]. Records expected-vs-counted
-- and sets the warehouse's stock to the counted figure.
create or replace function public.ss_submit_stocktake(
  p_warehouse_id uuid, p_lines jsonb, p_notes text default null, p_photo_paths text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_business_id uuid;
  v_member_id uuid;
  v_id uuid;
  v_line jsonb;
  v_product_id uuid;
  v_counted integer;
  v_expected integer;
  v_path text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select business_id, id into v_business_id, v_member_id from public.ss_members where user_id = auth.uid();
  if v_business_id is null or not public.ss_i_am_owner() then raise exception 'owner only'; end if;
  if not public.ss_subscription_ok() then raise exception 'subscription inactive'; end if;
  if not exists (select 1 from public.ss_warehouses where id = p_warehouse_id and business_id = v_business_id) then
    raise exception 'warehouse not found';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'nothing counted';
  end if;
  if coalesce(array_length(p_photo_paths, 1), 0) > 30 then raise exception 'too many photos'; end if;
  foreach v_path in array coalesce(p_photo_paths, '{}') loop
    if v_path is null or v_path not like v_business_id::text || '/%' then
      raise exception 'invalid photo path';
    end if;
  end loop;

  insert into public.ss_stocktakes(business_id, warehouse_id, created_by, notes, photo_paths)
  values (v_business_id, p_warehouse_id, v_member_id, nullif(btrim(p_notes), ''), coalesce(p_photo_paths, '{}'))
  returning id into v_id;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_product_id := (v_line->>'product_id')::uuid;
    v_counted := (v_line->>'counted')::integer;
    if v_counted is null or v_counted < 0 then raise exception 'invalid count'; end if;
    if not exists (select 1 from public.ss_products where id = v_product_id and business_id = v_business_id) then
      raise exception 'product not found';
    end if;
    if exists (select 1 from public.ss_stocktake_lines where stocktake_id = v_id and product_id = v_product_id) then
      continue; -- duplicate line in payload: first one wins
    end if;

    select stock into v_expected from public.ss_stock
    where product_id = v_product_id and warehouse_id = p_warehouse_id and business_id = v_business_id
    for update;

    insert into public.ss_stocktake_lines(stocktake_id, product_id, business_id, expected, counted)
    values (v_id, v_product_id, v_business_id, coalesce(v_expected, 0), v_counted);

    if v_expected is not null then
      update public.ss_stock set stock = v_counted
      where product_id = v_product_id and warehouse_id = p_warehouse_id and business_id = v_business_id;
    elsif v_counted > 0 then
      insert into public.ss_stock(product_id, warehouse_id, business_id, price, stock)
      values (v_product_id, p_warehouse_id, v_business_id, null, v_counted);
    end if;
  end loop;

  return v_id;
end;
$$;
revoke execute on function public.ss_submit_stocktake(uuid, jsonb, text, text[]) from public, anon;
grant execute on function public.ss_submit_stocktake(uuid, jsonb, text, text[]) to authenticated;

-- ---------------------------------------------------------------- stock-take photos
-- Private bucket (shelf photos can show more than product packaging), paths
-- {business_id}/{uuid}.jpg, served to the owner via short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ss-stocktake-photos', 'ss-stocktake-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "ss owner uploads stocktake photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'ss-stocktake-photos'
    and (storage.foldername(name))[1] = (select public.ss_my_business_id())::text
    and (select public.ss_i_am_owner()) and (select public.ss_subscription_ok()));
create policy "ss owner reads stocktake photos" on storage.objects for select to authenticated
  using (bucket_id = 'ss-stocktake-photos'
    and (storage.foldername(name))[1] = (select public.ss_my_business_id())::text
    and (select public.ss_i_am_owner()));
create policy "ss owner deletes stocktake photos" on storage.objects for delete to authenticated
  using (bucket_id = 'ss-stocktake-photos'
    and (storage.foldername(name))[1] = (select public.ss_my_business_id())::text
    and (select public.ss_i_am_owner()));
