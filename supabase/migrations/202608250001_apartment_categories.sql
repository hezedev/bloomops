-- New and updated apartment records use the three categories published by Bloom Living.
-- NOT VALID preserves older free-text records until management confirms their real category.
alter table public.apartments
  add constraint apartments_bloom_category
  check (apartment_type in ('Studio', 'Premium', 'Superior')) not valid;
