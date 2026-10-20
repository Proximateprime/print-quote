-- App A: instant quote pages for 3D-print sellers. Tables prefixed pq_.
create table if not exists public.pq_shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade default auth.uid(),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$'
    and slug not in ('admin','api','app','dashboard','login','logout','signup','auth','s','shop','shops','settings','new','www','help','about','pricing','terms','privacy')),
  name text not null check (char_length(name) between 1 and 80),
  tagline text check (tagline is null or char_length(tagline) <= 160),
  logo_url text check (logo_url is null or char_length(logo_url) <= 500),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  materials jsonb not null default '[]'::jsonb check (jsonb_typeof(materials) = 'array' and jsonb_array_length(materials) <= 30),
  machine_rate_per_hour numeric(8,2) not null default 1.50 check (machine_rate_per_hour >= 0 and machine_rate_per_hour <= 1000),
  volumetric_flow_mm3_s numeric(6,2) not null default 8 check (volumetric_flow_mm3_s > 0 and volumetric_flow_mm3_s <= 100),
  default_infill_pct integer not null default 15 check (default_infill_pct between 0 and 100),
  wall_factor numeric(4,2) not null default 0.25 check (wall_factor >= 0 and wall_factor <= 1),
  setup_fee numeric(8,2) not null default 3 check (setup_fee >= 0 and setup_fee <= 10000),
  labor_per_order numeric(8,2) not null default 0 check (labor_per_order >= 0 and labor_per_order <= 10000),
  markup_pct numeric(6,2) not null default 30 check (markup_pct >= 0 and markup_pct <= 1000),
  min_order numeric(8,2) not null default 10 check (min_order >= 0 and min_order <= 100000),
  range_spread_pct numeric(5,2) not null default 15 check (range_spread_pct >= 0 and range_spread_pct <= 100),
  shipping_options jsonb not null default '[]'::jsonb check (jsonb_typeof(shipping_options) = 'array' and jsonb_array_length(shipping_options) <= 15),
  max_file_mb integer not null default 50 check (max_file_mb between 1 and 50),
  contact_note text check (contact_note is null or char_length(contact_note) <= 1000),
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pq_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.pq_shops(id) on delete cascade,
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','quoted','accepted','done')),
  customer_name text not null check (char_length(customer_name) between 1 and 100),
  customer_email text not null check (char_length(customer_email) <= 200 and customer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  customer_phone text check (customer_phone is null or char_length(customer_phone) <= 40),
  material text not null check (char_length(material) <= 60),
  color text check (color is null or char_length(color) <= 60),
  quantity integer not null check (quantity between 1 and 1000),
  infill_pct integer check (infill_pct is null or infill_pct between 0 and 100),
  shipping_option text check (shipping_option is null or char_length(shipping_option) <= 100),
  customer_notes text check (customer_notes is null or char_length(customer_notes) <= 2000),
  file_path text not null check (char_length(file_path) <= 400),
  file_name text not null check (char_length(file_name) <= 200),
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes between 0 and 52428800),
  volume_cm3 numeric(12,3) check (volume_cm3 is null or volume_cm3 >= 0),
  bbox_mm jsonb,
  weight_g numeric(12,2),
  print_time_h numeric(10,2),
  est_price_low numeric(10,2),
  est_price_high numeric(10,2),
  quoted_price numeric(10,2) check (quoted_price is null or quoted_price >= 0),
  seller_notes text check (seller_notes is null or char_length(seller_notes) <= 2000),
  updated_at timestamptz not null default now()
);
create index if not exists pq_orders_shop_created_idx on public.pq_orders (shop_id, created_at desc);

-- rate limit ledger for anonymous order requests
create table if not exists public.pq_rate (
  id bigserial primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists pq_rate_ip_idx on public.pq_rate (ip_hash, created_at desc);
alter table public.pq_rate enable row level security;
revoke all on public.pq_rate from anon, authenticated;

create or replace function public.pq_orders_before_insert()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare hdrs json; ip text; h text; n int;
begin
  begin hdrs := current_setting('request.headers', true)::json; exception when others then hdrs := null; end;
  ip := coalesce(nullif(split_part(hdrs->>'x-forwarded-for', ',', 1), ''), hdrs->>'cf-connecting-ip', 'unknown');
  h := encode(extensions.digest(ip || ':pq-salt', 'sha256'), 'hex');
  select count(*) into n from public.pq_rate where ip_hash = h and created_at > now() - interval '1 hour';
  if n >= 10 then raise exception 'rate_limited: too many quote requests, try again later' using errcode = 'P0001'; end if;
  insert into public.pq_rate (ip_hash) values (h);
  delete from public.pq_rate where created_at < now() - interval '2 days';
  new.status := 'new'; new.quoted_price := null; new.seller_notes := null;
  new.created_at := now(); new.updated_at := now();
  if new.file_path not like new.shop_id::text || '/%' then
    raise exception 'invalid file path' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function public.pq_orders_before_insert() from public, anon, authenticated;
drop trigger if exists pq_orders_before_insert_trg on public.pq_orders;
create trigger pq_orders_before_insert_trg before insert on public.pq_orders for each row execute function public.pq_orders_before_insert();

create or replace function public.pq_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists pq_shops_touch on public.pq_shops;
create trigger pq_shops_touch before update on public.pq_shops for each row execute function public.pq_touch_updated_at();
drop trigger if exists pq_orders_touch on public.pq_orders;
create trigger pq_orders_touch before update on public.pq_orders for each row execute function public.pq_touch_updated_at();

-- RLS
alter table public.pq_shops enable row level security;
alter table public.pq_orders enable row level security;
revoke all on public.pq_shops from anon, authenticated;
revoke all on public.pq_orders from anon, authenticated;

grant select on public.pq_shops to anon, authenticated;
grant insert (slug, name, tagline, logo_url, currency, materials, machine_rate_per_hour, volumetric_flow_mm3_s, default_infill_pct, wall_factor, setup_fee, labor_per_order, markup_pct, min_order, range_spread_pct, shipping_options, max_file_mb, contact_note, is_published) on public.pq_shops to authenticated;
grant update (slug, name, tagline, logo_url, currency, materials, machine_rate_per_hour, volumetric_flow_mm3_s, default_infill_pct, wall_factor, setup_fee, labor_per_order, markup_pct, min_order, range_spread_pct, shipping_options, max_file_mb, contact_note, is_published) on public.pq_shops to authenticated;
grant delete on public.pq_shops to authenticated;

drop policy if exists pq_shops_read on public.pq_shops;
create policy pq_shops_read on public.pq_shops for select to anon, authenticated
  using (is_published or owner_id = (select auth.uid()));
drop policy if exists pq_shops_insert on public.pq_shops;
create policy pq_shops_insert on public.pq_shops for insert to authenticated
  with check (owner_id = (select auth.uid()));
drop policy if exists pq_shops_update on public.pq_shops;
create policy pq_shops_update on public.pq_shops for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists pq_shops_delete on public.pq_shops;
create policy pq_shops_delete on public.pq_shops for delete to authenticated
  using (owner_id = (select auth.uid()));

grant insert (id, shop_id, customer_name, customer_email, customer_phone, material, color, quantity, infill_pct, shipping_option, customer_notes, file_path, file_name, file_size_bytes, volume_cm3, bbox_mm, weight_g, print_time_h, est_price_low, est_price_high) on public.pq_orders to anon, authenticated;
grant select on public.pq_orders to authenticated;
grant update (status, quoted_price, seller_notes) on public.pq_orders to authenticated;

drop policy if exists pq_orders_insert on public.pq_orders;
create policy pq_orders_insert on public.pq_orders for insert to anon, authenticated
  with check (exists (select 1 from public.pq_shops s where s.id = shop_id and s.is_published));
drop policy if exists pq_orders_owner_read on public.pq_orders;
create policy pq_orders_owner_read on public.pq_orders for select to authenticated
  using (exists (select 1 from public.pq_shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
drop policy if exists pq_orders_owner_update on public.pq_orders;
create policy pq_orders_owner_update on public.pq_orders for update to authenticated
  using (exists (select 1 from public.pq_shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.pq_shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

-- Storage buckets
insert into storage.buckets (id, name, public, file_size_limit)
values ('pq-models', 'pq-models', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pq-logos', 'pq-logos', true, 2097152, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml'];

drop policy if exists pq_models_insert on storage.objects;
create policy pq_models_insert on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'pq-models'
    and lower(storage.extension(objects.name)) in ('stl','3mf')
    and exists (select 1 from public.pq_shops s where s.id::text = (storage.foldername(objects.name))[1] and s.is_published)
  );
drop policy if exists pq_models_owner_read on storage.objects;
create policy pq_models_owner_read on storage.objects for select to authenticated
  using (
    bucket_id = 'pq-models'
    and exists (select 1 from public.pq_shops s where s.id::text = (storage.foldername(objects.name))[1] and s.owner_id = (select auth.uid()))
  );
drop policy if exists pq_models_owner_delete on storage.objects;
create policy pq_models_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'pq-models'
    and exists (select 1 from public.pq_shops s where s.id::text = (storage.foldername(objects.name))[1] and s.owner_id = (select auth.uid()))
  );

drop policy if exists pq_logos_owner_insert on storage.objects;
create policy pq_logos_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'pq-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists pq_logos_owner_update on storage.objects;
create policy pq_logos_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'pq-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists pq_logos_owner_delete on storage.objects;
create policy pq_logos_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'pq-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists pq_logos_owner_select on storage.objects;
create policy pq_logos_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'pq-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
