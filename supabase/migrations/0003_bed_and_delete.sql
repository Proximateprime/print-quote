-- Printer bed size (defaults = Bambu Lab P1S 256mm cube) and owner delete of orders.
alter table public.pq_shops add column if not exists bed_x_mm integer not null default 256 check (bed_x_mm between 10 and 2000);
alter table public.pq_shops add column if not exists bed_y_mm integer not null default 256 check (bed_y_mm between 10 and 2000);
alter table public.pq_shops add column if not exists bed_z_mm integer not null default 256 check (bed_z_mm between 10 and 2000);
grant insert (bed_x_mm, bed_y_mm, bed_z_mm) on public.pq_shops to authenticated;
grant update (bed_x_mm, bed_y_mm, bed_z_mm) on public.pq_shops to authenticated;
grant delete on public.pq_orders to authenticated;
drop policy if exists pq_orders_owner_delete on public.pq_orders;
create policy pq_orders_owner_delete on public.pq_orders for delete to authenticated
  using (exists (select 1 from public.pq_shops s where s.id = shop_id and s.owner_id = (select auth.uid())));
