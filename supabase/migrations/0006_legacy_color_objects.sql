-- Data fix: shops created before 0004 stored material colors as plain strings ("Black").
-- The 0004-era app expects {name, hex} objects; convert any leftover strings. Idempotent.
update public.pq_shops s
set materials = (
  select jsonb_agg(
    case when jsonb_typeof(m->'colors') = 'array' then
      jsonb_set(m, '{colors}', (
        select coalesce(jsonb_agg(case when jsonb_typeof(c) = 'string' then jsonb_build_object('name', c #>> '{}') else c end), '[]'::jsonb)
        from jsonb_array_elements(m->'colors') c))
    else m end)
  from jsonb_array_elements(s.materials) m)
where jsonb_typeof(s.materials) = 'array'
  and exists (select 1 from jsonb_array_elements(s.materials) m, jsonb_array_elements(case when jsonb_typeof(m->'colors')='array' then m->'colors' else '[]'::jsonb end) c where jsonb_typeof(c) = 'string');
