-- =============================================================================
-- 20261118090650_search — public discovery read models and search RPCs
-- =============================================================================
-- Design notes (DATABASE_SCHEMA.md §6–7, ADR-017):
--   * Every view and function here is `security_invoker`. RLS on the base
--     tables stays the authority, so a draft, suspended or archived laboratory
--     cannot be reached through a hand-crafted RPC payload.
--   * One call per page section, not one call per card. The functions return
--     the filtered page plus `total_count`, so the UI never runs a query inside
--     a loop.
--   * Distance is computed only when the caller supplies coordinates (usually
--     after an explicit "use my location" action). Without coordinates the
--     distance sort falls back to price so a visitor still gets a stable order.
--   * Sort keys are compared inside CASE expressions, never interpolated into
--     dynamic SQL.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Keep the directory card aggregate consistent with the public price view
-- -----------------------------------------------------------------------------
-- The M4 card counted every available offer, including offers for a canonical
-- test or category an admin has since deactivated. The price comparison view
-- already hides those rows, so the card must count the same set. `create or
-- replace` keeps the existing column list and grants intact.
create or replace view public.v_public_laboratory_cards
with (security_invoker = true) as
select
  l.id,
  l.slug::text as slug,
  l.name,
  l.description,
  l.nabl_accredited,
  l.home_collection_available,
  l.home_collection_fee_paise,
  l.rating_avg,
  l.rating_count,
  la.locality,
  la.city,
  la.pincode,
  la.latitude,
  la.longitude,
  count(lt.id) filter (
    where lt.is_available and dt.is_active and tc.is_active
  ) as test_count,
  min(lt.price_paise) filter (
    where lt.is_available and dt.is_active and tc.is_active
  ) as min_price_paise
from public.laboratories l
left join public.laboratory_addresses la
  on la.laboratory_id = l.id and la.is_primary
left join public.laboratory_tests lt on lt.laboratory_id = l.id
left join public.diagnostic_tests dt on dt.id = lt.diagnostic_test_id
left join public.test_categories tc on tc.id = dt.category_id
where l.status = 'verified' and l.archived_at is null
group by
  l.id,
  l.slug,
  l.name,
  l.description,
  l.nabl_accredited,
  l.home_collection_available,
  l.home_collection_fee_paise,
  l.rating_avg,
  l.rating_count,
  la.locality,
  la.city,
  la.pincode,
  la.latitude,
  la.longitude;

-- -----------------------------------------------------------------------------
-- Aggregated public test directory
-- -----------------------------------------------------------------------------
create view public.v_public_test_summaries
with (security_invoker = true) as
select
  dt.id as diagnostic_test_id,
  dt.slug::text as test_slug,
  dt.name as test_name,
  dt.short_name,
  dt.category_id,
  tc.name as category_name,
  dt.sample_type,
  dt.fasting_required,
  dt.report_tat_hours,
  count(distinct lt.laboratory_id)::integer as laboratory_count,
  min(lt.price_paise) as min_price_paise,
  max(lt.price_paise) as max_price_paise
from public.diagnostic_tests dt
join public.test_categories tc on tc.id = dt.category_id
join public.laboratory_tests lt on lt.diagnostic_test_id = dt.id and lt.is_available
join public.laboratories l on l.id = lt.laboratory_id
where l.status = 'verified'
  and l.archived_at is null
  and dt.is_active
  and tc.is_active
group by
  dt.id,
  dt.slug,
  dt.name,
  dt.short_name,
  dt.category_id,
  tc.name,
  dt.sample_type,
  dt.fasting_required,
  dt.report_tat_hours;

comment on view public.v_public_test_summaries is
  'Canonical tests that at least one verified laboratory offers, with price range. security_invoker.';

-- -----------------------------------------------------------------------------
-- Search: canonical tests (typo tolerant)
-- -----------------------------------------------------------------------------
create or replace function public.search_test_summaries(
  p_query text default null,
  p_category uuid default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  diagnostic_test_id uuid,
  test_slug text,
  test_name text,
  short_name text,
  category_id uuid,
  category_name text,
  sample_type text,
  fasting_required boolean,
  report_tat_hours integer,
  laboratory_count integer,
  min_price_paise bigint,
  max_price_paise bigint,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with filtered as (
    select s.*
    from public.v_public_test_summaries s
    where (p_category is null or s.category_id = p_category)
      and (
        p_query is null
        or btrim(p_query) = ''
        or s.test_name ilike '%' || btrim(p_query) || '%'
        or coalesce(s.short_name, '') ilike '%' || btrim(p_query) || '%'
        or exists (
          select 1
          from public.diagnostic_tests dt
          where dt.id = s.diagnostic_test_id
            and exists (
              select 1
              from unnest(dt.aliases) a
              where a ilike '%' || btrim(p_query) || '%'
            )
        )
        or extensions.similarity(s.test_name, btrim(p_query)) > 0.25
      )
  )
  select
    f.diagnostic_test_id,
    f.test_slug,
    f.test_name,
    f.short_name,
    f.category_id,
    f.category_name,
    f.sample_type,
    f.fasting_required,
    f.report_tat_hours,
    f.laboratory_count,
    f.min_price_paise,
    f.max_price_paise,
    count(*) over () as total_count
  from filtered f
  order by
    case
      when p_query is null or btrim(p_query) = '' then 0
      else extensions.similarity(f.test_name, btrim(p_query))
    end desc,
    f.min_price_paise asc nulls last,
    f.test_name asc
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

comment on function public.search_test_summaries(text, uuid, integer, integer) is
  'Typo-tolerant directory search with price range and lab count. security_invoker.';

-- -----------------------------------------------------------------------------
-- Search: individual offers, the comparison table
-- -----------------------------------------------------------------------------
create or replace function public.search_test_offers(
  p_query text default null,
  p_test uuid default null,
  p_locality text default null,
  p_min_price bigint default null,
  p_max_price bigint default null,
  p_home_collection boolean default null,
  p_sort text default 'price_asc',
  p_lat double precision default null,
  p_lng double precision default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  offer_id uuid,
  laboratory_id uuid,
  laboratory_slug text,
  laboratory_name text,
  rating_avg numeric,
  rating_count integer,
  locality text,
  pincode text,
  latitude double precision,
  longitude double precision,
  diagnostic_test_id uuid,
  test_slug text,
  test_name text,
  short_name text,
  category_name text,
  price_paise bigint,
  list_price_paise bigint,
  home_collection_available boolean,
  report_tat_hours integer,
  price_updated_at timestamptz,
  distance_km double precision,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with base as (
    select
      v.offer_id,
      v.laboratory_id,
      v.laboratory_slug,
      v.laboratory_name,
      v.rating_avg,
      v.rating_count,
      v.locality,
      v.pincode,
      v.latitude,
      v.longitude,
      v.diagnostic_test_id,
      v.test_slug,
      v.test_name,
      v.short_name,
      v.category_name,
      v.price_paise,
      v.list_price_paise,
      v.home_collection_available,
      v.report_tat_hours,
      v.price_updated_at,
      case
        when p_lat is not null
          and p_lng is not null
          and v.latitude is not null
          and v.longitude is not null
        then 2 * 6371.0088 * asin(
          sqrt(
            least(
              1.0,
              power(sin(radians(v.latitude - p_lat) / 2), 2)
              + cos(radians(p_lat)) * cos(radians(v.latitude))
                * power(sin(radians(v.longitude - p_lng) / 2), 2)
            )
          )
        )
      end as distance_km
    from public.v_public_lab_tests v
    where (p_test is null or v.diagnostic_test_id = p_test)
      and (
        p_locality is null
        or btrim(p_locality) = ''
        or v.locality ilike '%' || btrim(p_locality) || '%'
        or v.pincode ilike btrim(p_locality) || '%'
      )
      and (p_min_price is null or v.price_paise >= p_min_price)
      and (p_max_price is null or v.price_paise <= p_max_price)
      and (p_home_collection is null or v.home_collection_available = p_home_collection)
      and (
        p_query is null
        or btrim(p_query) = ''
        or v.test_name ilike '%' || btrim(p_query) || '%'
        or coalesce(v.short_name, '') ilike '%' || btrim(p_query) || '%'
        or v.laboratory_name ilike '%' || btrim(p_query) || '%'
        or exists (
          select 1
          from public.diagnostic_tests dt
          where dt.id = v.diagnostic_test_id
            and exists (
              select 1
              from unnest(dt.aliases) a
              where a ilike '%' || btrim(p_query) || '%'
            )
        )
        or extensions.similarity(v.test_name, btrim(p_query)) > 0.25
      )
  ),
  counted as (
    select b.*, count(*) over () as total_count from base b
  )
  select
    c.offer_id,
    c.laboratory_id,
    c.laboratory_slug,
    c.laboratory_name,
    c.rating_avg,
    c.rating_count,
    c.locality,
    c.pincode,
    c.latitude,
    c.longitude,
    c.diagnostic_test_id,
    c.test_slug,
    c.test_name,
    c.short_name,
    c.category_name,
    c.price_paise,
    c.list_price_paise,
    c.home_collection_available,
    c.report_tat_hours,
    c.price_updated_at,
    c.distance_km,
    c.total_count
  from counted c
  order by
    case when p_sort = 'price_asc' then c.price_paise end asc,
    case when p_sort = 'price_desc' then c.price_paise end desc,
    case when p_sort = 'rating' then c.rating_avg end desc,
    case when p_sort = 'distance' then c.distance_km end asc nulls last,
    case
      when p_sort = 'relevance' and p_query is not null and btrim(p_query) <> ''
      then extensions.similarity(c.test_name, btrim(p_query))
    end desc,
    c.price_paise asc,
    c.laboratory_name asc
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

comment on function public.search_test_offers(text, uuid, text, bigint, bigint, boolean, text, double precision, double precision, integer, integer) is
  'Filtered, sorted price comparison over v_public_lab_tests. security_invoker; page + total_count.';

-- -----------------------------------------------------------------------------
-- Search: laboratories
-- -----------------------------------------------------------------------------
create or replace function public.search_laboratories(
  p_query text default null,
  p_locality text default null,
  p_home_collection boolean default null,
  p_sort text default 'rating',
  p_lat double precision default null,
  p_lng double precision default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  slug text,
  name text,
  description text,
  nabl_accredited boolean,
  home_collection_available boolean,
  home_collection_fee_paise bigint,
  rating_avg numeric,
  rating_count integer,
  locality text,
  city text,
  pincode text,
  latitude double precision,
  longitude double precision,
  test_count integer,
  min_price_paise bigint,
  distance_km double precision,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with base as (
    select
      v.id,
      v.slug,
      v.name,
      v.description,
      v.nabl_accredited,
      v.home_collection_available,
      v.home_collection_fee_paise,
      v.rating_avg,
      v.rating_count,
      v.locality,
      v.city,
      v.pincode,
      v.latitude,
      v.longitude,
      v.test_count::integer as test_count,
      v.min_price_paise,
      case
        when p_lat is not null
          and p_lng is not null
          and v.latitude is not null
          and v.longitude is not null
        then 2 * 6371.0088 * asin(
          sqrt(
            least(
              1.0,
              power(sin(radians(v.latitude - p_lat) / 2), 2)
              + cos(radians(p_lat)) * cos(radians(v.latitude))
                * power(sin(radians(v.longitude - p_lng) / 2), 2)
            )
          )
        )
      end as distance_km
    from public.v_public_laboratory_cards v
    where (
      p_locality is null
      or btrim(p_locality) = ''
      or v.locality ilike '%' || btrim(p_locality) || '%'
      or v.pincode ilike btrim(p_locality) || '%'
    )
      and (p_home_collection is null or v.home_collection_available = p_home_collection)
      and (
        p_query is null
        or btrim(p_query) = ''
        or v.name ilike '%' || btrim(p_query) || '%'
        or coalesce(v.description, '') ilike '%' || btrim(p_query) || '%'
        or coalesce(v.locality, '') ilike '%' || btrim(p_query) || '%'
        or extensions.similarity(v.name, btrim(p_query)) > 0.25
      )
  ),
  counted as (
    select b.*, count(*) over () as total_count from base b
  )
  select
    c.id,
    c.slug,
    c.name,
    c.description,
    c.nabl_accredited,
    c.home_collection_available,
    c.home_collection_fee_paise,
    c.rating_avg,
    c.rating_count,
    c.locality,
    c.city,
    c.pincode,
    c.latitude,
    c.longitude,
    c.test_count,
    c.min_price_paise,
    c.distance_km,
    c.total_count
  from counted c
  order by
    case when p_sort = 'rating' then c.rating_avg end desc,
    case when p_sort = 'distance' then c.distance_km end asc nulls last,
    case when p_sort = 'name' then c.name end asc,
    case
      when p_sort = 'relevance' and p_query is not null and btrim(p_query) <> ''
      then extensions.similarity(c.name, btrim(p_query))
    end desc,
    c.rating_avg desc,
    c.name asc
  limit least(coalesce(p_limit, 20), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

comment on function public.search_laboratories(text, text, boolean, text, double precision, double precision, integer, integer) is
  'Filtered laboratory directory over v_public_laboratory_cards. security_invoker; page + total_count.';

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on table public.v_public_test_summaries from anon, authenticated;
grant select on table public.v_public_test_summaries to anon, authenticated;

revoke all on function public.search_test_summaries(text, uuid, integer, integer)
  from public, anon;
revoke all on function public.search_test_offers(
  text, uuid, text, bigint, bigint, boolean, text, double precision, double precision, integer, integer
) from public, anon;
revoke all on function public.search_laboratories(
  text, text, boolean, text, double precision, double precision, integer, integer
) from public, anon;

grant execute on function public.search_test_summaries(text, uuid, integer, integer)
  to anon, authenticated;
grant execute on function public.search_test_offers(
  text, uuid, text, bigint, bigint, boolean, text, double precision, double precision, integer, integer
) to anon, authenticated;
grant execute on function public.search_laboratories(
  text, text, boolean, text, double precision, double precision, integer, integer
) to anon, authenticated;
