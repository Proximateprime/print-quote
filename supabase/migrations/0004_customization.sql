-- Seller customization: brand color, gallery, custom option lists, field visibility.
-- Idempotent and additive only — safe to run against the schema from 0001-0003.
-- NOT applied by the app; run manually against the Supabase project before deploying code that
-- depends on it (see README "Mark-only setup").

-- ---------------------------------------------------------------------------
-- pq_shops: branding, gallery, customer-facing option lists, field visibility
-- ---------------------------------------------------------------------------
alter table public.pq_shops add column if not exists brand_color text not null default '#E8590C'
  check (brand_color ~ '^#[0-9a-fA-F]{6}$');

alter table public.pq_shops add column if not exists gallery jsonb not null default '[]'::jsonb
  check (jsonb_typeof(gallery) = 'array' and jsonb_array_length(gallery) <= 8);

alter table public.pq_shops add column if not exists infill_choices jsonb not null default '[10,15,20,40,100]'::jsonb
  check (jsonb_typeof(infill_choices) = 'array' and jsonb_array_length(infill_choices) between 1 and 10);

alter table public.pq_shops add column if not exists layer_height_choices jsonb not null default
  '[{"mm":0.12,"multiplier":1.3,"label":"Fine (0.12 mm)"},{"mm":0.2,"multiplier":1,"label":"Standard (0.2 mm)"},{"mm":0.28,"multiplier":0.75,"label":"Draft (0.28 mm)"}]'::jsonb
  check (jsonb_typeof(layer_height_choices) = 'array' and jsonb_array_length(layer_height_choices) between 1 and 6);

alter table public.pq_shops add column if not exists default_layer_height_mm numeric(4,2) not null default 0.2
  check (default_layer_height_mm between 0.05 and 1);

alter table public.pq_shops add column if not exists max_quantity integer not null default 100
  check (max_quantity between 1 and 1000);

alter table public.pq_shops add column if not exists turnaround_options jsonb not null default
  '[{"id":"standard","label":"Standard (5-7 days)","surchargePct":0,"surchargeFlat":0},{"id":"rush","label":"Rush (2 days)","surchargePct":25,"surchargeFlat":0}]'::jsonb
  check (jsonb_typeof(turnaround_options) = 'array' and jsonb_array_length(turnaround_options) between 1 and 10);

alter table public.pq_shops add column if not exists field_visibility jsonb not null default
  '{"material":true,"color":true,"infill":true,"layerHeight":true,"quantity":true,"turnaround":true,"shipping":true,"neededBy":true,"phone":true,"notes":true,"modelStats":true,"priceDisplay":"range"}'::jsonb
  check (jsonb_typeof(field_visibility) = 'object');

grant insert (brand_color, gallery, infill_choices, layer_height_choices, default_layer_height_mm, max_quantity, turnaround_options, field_visibility) on public.pq_shops to authenticated;
grant update (brand_color, gallery, infill_choices, layer_height_choices, default_layer_height_mm, max_quantity, turnaround_options, field_visibility) on public.pq_shops to authenticated;

-- ---------------------------------------------------------------------------
-- pq_orders: the choices a customer made that affect price, for the seller's record
-- ---------------------------------------------------------------------------
alter table public.pq_orders add column if not exists layer_height_mm numeric(4,2)
  check (layer_height_mm is null or layer_height_mm between 0.05 and 1);
alter table public.pq_orders add column if not exists turnaround_option text
  check (turnaround_option is null or char_length(turnaround_option) <= 60);
alter table public.pq_orders add column if not exists turnaround_surcharge numeric(10,2)
  check (turnaround_surcharge is null or turnaround_surcharge >= 0);
alter table public.pq_orders add column if not exists needed_by date;

grant insert (layer_height_mm, turnaround_option, turnaround_surcharge, needed_by) on public.pq_orders to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: pq-gallery (public-read, owner-only write, keyed by shop id like pq-logos is by user id)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pq-gallery', 'pq-gallery', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists pq_gallery_read on storage.objects;
create policy pq_gallery_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'pq-gallery');

drop policy if exists pq_gallery_owner_insert on storage.objects;
create policy pq_gallery_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'pq-gallery'
    and exists (select 1 from public.pq_shops s where s.id::text = (storage.foldername(objects.name))[1] and s.owner_id = (select auth.uid()))
  );
drop policy if exists pq_gallery_owner_update on storage.objects;
create policy pq_gallery_owner_update on storage.objects for update to authenticated
  using (
    bucket_id = 'pq-gallery'
    and exists (select 1 from public.pq_shops s where s.id::text = (storage.foldername(objects.name))[1] and s.owner_id = (select auth.uid()))
  );
drop policy if exists pq_gallery_owner_delete on storage.objects;
create policy pq_gallery_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'pq-gallery'
    and exists (select 1 from public.pq_shops s where s.id::text = (storage.foldername(objects.name))[1] and s.owner_id = (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- Storage: tighten pq-logos to match the app's client-side checks (<=1MB, no SVG — SVGs can
-- carry scripts, and a 1x1 logo square doesn't benefit from vector precision).
-- ---------------------------------------------------------------------------
update storage.buckets
set file_size_limit = 1048576, allowed_mime_types = array['image/png','image/jpeg','image/webp']
where id = 'pq-logos';
