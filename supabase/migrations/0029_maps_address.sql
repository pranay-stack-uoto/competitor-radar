-- 0029 the street address Google Maps shows for each listing, for the competitor contact table. Additive and re-runnable: the column is nullable
-- and the old application keeps working (the function ignores rows without an address). Replaces job_write_maps() from 0025; never edit once applied.

alter table public.maps_results add column if not exists address text;

create or replace function public.job_write_maps(p_id bigint, p_worker text, p_token uuid, p_rows jsonb)
returns boolean language plpgsql volatile security definer set search_path = public, pg_temp
as $$
declare j public.jobs;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'bad payload'; end if;
  if jsonb_array_length(p_rows) > 3000 then raise exception 'payload too large'; end if;
  j := public.job_fence(p_id, p_worker, p_token, 'discover');
  if j.id is null then return false; end if;
  delete from public.maps_results where project_id = j.project_id and day = j.day;
  insert into public.maps_results (project_id, day, keyword, location, position, domain, name, rating, rating_count, category, phone, address)
  select j.project_id, j.day, left(r->>'keyword', 200), left(coalesce(r->>'location', ''), 200), (r->>'position')::int, left(coalesce(lower(r->>'domain'), ''), 253),
         left(coalesce(r->>'name', ''), 120), nullif(r->>'rating', '')::numeric, nullif(r->>'rating_count', '')::int, left(r->>'category', 80), left(r->>'phone', 30), left(r->>'address', 200)
  from jsonb_array_elements(p_rows) r
  where (r->>'position') ~ '^[0-9]+$' and (r->>'position')::int between 1 and 100
  on conflict do nothing;
  return true;
end $$;

revoke all on function public.job_write_maps(bigint, text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.job_write_maps(bigint, text, uuid, jsonb) to service_role;
