-- Fix: unqualified `name` inside subqueries resolved to pq_shops.name. Qualify with objects.name.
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
