-- Preserve controlled Bloom categories without blocking operational status changes
-- on historical apartments whose category has not yet been confirmed by management.
-- A NOT VALID check constraint still evaluates every updated row, including updates
-- that only change `status`, so it can break housekeeping and maintenance workflows.

alter table public.apartments
  drop constraint if exists apartments_bloom_category;

create or replace function public.enforce_bloom_apartment_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.apartment_type not in ('Studio', 'Premium', 'Superior') then
    raise exception 'Choose a Bloom apartment category: Studio, Premium, or Superior.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger apartments_enforce_bloom_category
before insert or update of apartment_type on public.apartments
for each row execute function public.enforce_bloom_apartment_category();
