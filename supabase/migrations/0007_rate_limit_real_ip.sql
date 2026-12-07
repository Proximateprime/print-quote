-- For review: not applied to any database yet.
--
-- The per-IP limit on quote requests (10 an hour) read the FIRST x-forwarded-for entry. A client
-- can send its own X-Forwarded-For header, and proxies append to it, so the first entry is
-- whatever the client chose: a script could rotate it and never hit the limit.
-- cf-connecting-ip is set by Cloudflare in front of Supabase and can't be supplied by the client,
-- so it's read first now. The old order stays as the fallback.
--
-- Before applying, it's worth confirming the header reaches PostgREST on this project:
--   select current_setting('request.headers', true)::json->>'cf-connecting-ip';
-- run through the REST API (an RPC), not the SQL editor, where there are no request headers.

create or replace function public.pq_orders_before_insert()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare hdrs json; ip text; h text; n int;
begin
  begin hdrs := current_setting('request.headers', true)::json; exception when others then hdrs := null; end;
  ip := coalesce(
    nullif(trim(hdrs->>'cf-connecting-ip'), ''),
    nullif(trim(split_part(hdrs->>'x-forwarded-for', ',', 1)), ''),
    'unknown'
  );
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
