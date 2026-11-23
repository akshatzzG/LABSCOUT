-- =============================================================================
-- 20261118090600_catalog — canonical tests, price books, packages, read models
-- =============================================================================
-- Design notes (DATABASE_SCHEMA.md §4.7–4.9, §7):
--   * `diagnostic_tests` is the canonical identity. Labs never invent a test.
--   * `laboratory_tests` is the per-lab price book, unique per (lab, test).
--   * `package_tests` uses composite foreign keys, so the database itself
--     refuses a package containing another lab's test or a test the lab does
--     not sell.
--   * Every price-book and package write goes through a SECURITY DEFINER RPC.
--     Direct DML is not granted to any API role: this keeps validation,
--     auditing and the all-or-nothing bulk update in one place.
--   * Price changes are audited by a trigger, so even a future definer write
--     cannot bypass the old → new record.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Slug generation for admin-curated catalog rows
-- -----------------------------------------------------------------------------
create or replace function private.unique_catalog_slug(
  p_table text,
  p_name text
)
returns extensions.citext
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_candidate text;
  v_suffix integer := 1;
begin
  v_base := lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '-', 'g'));
  v_base := btrim(v_base, '-');
  v_base := left(v_base, 60);

  if char_length(v_base) < 3 then
    v_base := 'item-' || substr(md5(random()::text), 1, 6);
  end if;

  v_candidate := v_base;

  if p_table = 'test_categories' then
    while exists (select 1 from public.test_categories c where c.slug = v_candidate) loop
      v_suffix := v_suffix + 1;
      v_candidate := v_base || '-' || v_suffix;
    end loop;
  elsif p_table = 'diagnostic_tests' then
    while exists (select 1 from public.diagnostic_tests t where t.slug = v_candidate) loop
      v_suffix := v_suffix + 1;
      v_candidate := v_base || '-' || v_suffix;
    end loop;
  else
    raise exception 'VALIDATION_FAILED: unknown catalog table %', p_table;
  end if;

  return v_candidate;
end;
$$;

create or replace function private.set_catalog_slug()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.slug is null or btrim(new.slug::text) = '' then
    new.slug := private.unique_catalog_slug(tg_table_name, new.name);
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Canonical catalog
-- -----------------------------------------------------------------------------
create table public.test_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        extensions.citext not null unique,
  name        text not null check (char_length(name) between 2 and 100),
  description text check (description is null or char_length(description) <= 2000),
  icon        text check (icon is null or char_length(icon) <= 40),
  sort_order  smallint not null default 100 check (sort_order between 0 and 1000),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.test_categories is
  'Admin-curated canonical categories. Deactivate instead of deleting.';

create index test_categories_active_idx
  on public.test_categories (sort_order, name)
  where is_active;

create table public.diagnostic_tests (
  id               uuid primary key default gen_random_uuid(),
  category_id      uuid not null references public.test_categories (id) on delete restrict,
  slug             extensions.citext not null unique,
  name             text not null check (char_length(name) between 2 and 200),
  short_name       text check (short_name is null or char_length(short_name) <= 80),
  aliases          text[] not null default '{}',
  description      text check (description is null or char_length(description) <= 4000),
  sample_type      text check (sample_type is null or char_length(sample_type) <= 40),
  container        text check (container is null or char_length(container) <= 60),
  fasting_required boolean not null default false,
  fasting_hours    smallint check (fasting_hours between 0 and 24),
  report_tat_hours integer check (report_tat_hours > 0 and report_tat_hours <= 720),
  is_active        boolean not null default true,
  search_vector    tsvector generated always as (
                     to_tsvector(
                       'english'::regconfig,
                       coalesce(name, '') || ' ' || coalesce(short_name, '') || ' ' ||
                       coalesce(array_to_string(aliases, ' '), '')
                     )
                   ) stored,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint fasting_requires_hours check (not fasting_required or fasting_hours is not null)
);

comment on table public.diagnostic_tests is
  'Canonical test identity, independent of any laboratory. One row per real-world test.';

create index diagnostic_tests_search_idx
  on public.diagnostic_tests using gin (search_vector);

create index diagnostic_tests_name_trgm
  on public.diagnostic_tests using gin (name extensions.gin_trgm_ops);

create index diagnostic_tests_category_idx
  on public.diagnostic_tests (category_id)
  where is_active;

-- -----------------------------------------------------------------------------
-- Per-lab price book
-- -----------------------------------------------------------------------------
create table public.laboratory_tests (
  id                        uuid primary key default gen_random_uuid(),
  laboratory_id             uuid not null references public.laboratories (id) on delete cascade,
  diagnostic_test_id        uuid not null references public.diagnostic_tests (id) on delete restrict,
  price_paise               bigint not null check (price_paise between 1 and 10000000),
  list_price_paise          bigint check (
                              list_price_paise is null
                              or (list_price_paise between price_paise and 10000000)
                            ),
  is_available              boolean not null default true,
  home_collection_available boolean not null default true,
  report_tat_hours          integer check (report_tat_hours between 1 and 720),
  preparation_notes         text check (preparation_notes is null or char_length(preparation_notes) <= 1000),
  updated_by                uuid references public.profiles (id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (laboratory_id, diagnostic_test_id),
  unique (laboratory_id, id)
);

comment on table public.laboratory_tests is
  'Per-lab offer. Quantity one canonical test → many lab prices. Writes are RPC-only.';

create index laboratory_tests_offer_idx
  on public.laboratory_tests (diagnostic_test_id, price_paise)
  where is_available;

create index laboratory_tests_lab_idx
  on public.laboratory_tests (laboratory_id);

-- -----------------------------------------------------------------------------
-- Packages
-- -----------------------------------------------------------------------------
create table public.test_packages (
  id                        uuid primary key default gen_random_uuid(),
  laboratory_id             uuid not null references public.laboratories (id) on delete cascade,
  name                      text not null check (char_length(name) between 2 and 160),
  description               text check (description is null or char_length(description) <= 2000),
  price_paise               bigint not null check (price_paise between 1 and 10000000),
  list_price_paise          bigint check (
                              list_price_paise is null
                              or (list_price_paise between price_paise and 10000000)
                            ),
  is_active                 boolean not null default true,
  home_collection_available boolean not null default true,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (laboratory_id, name),
  unique (id, laboratory_id)
);

comment on table public.test_packages is
  'A lab-defined bundle. The itemised total is derived from the current price book.';

create index test_packages_lab_idx
  on public.test_packages (laboratory_id)
  where is_active;

create table public.package_tests (
  package_id         uuid not null,
  laboratory_id      uuid not null,
  diagnostic_test_id uuid not null,
  primary key (package_id, diagnostic_test_id),
  foreign key (package_id, laboratory_id)
    references public.test_packages (id, laboratory_id) on delete cascade,
  foreign key (laboratory_id, diagnostic_test_id)
    references public.laboratory_tests (laboratory_id, diagnostic_test_id) on delete restrict
);

comment on table public.package_tests is
  'Composite FKs make cross-lab and non-offered package items impossible at the storage layer.';

-- -----------------------------------------------------------------------------
-- updated_at triggers
-- -----------------------------------------------------------------------------
create trigger test_categories_set_updated_at
  before update on public.test_categories
  for each row execute function private.set_updated_at();

create trigger diagnostic_tests_set_updated_at
  before update on public.diagnostic_tests
  for each row execute function private.set_updated_at();

create trigger laboratory_tests_set_updated_at
  before update on public.laboratory_tests
  for each row execute function private.set_updated_at();

create trigger test_packages_set_updated_at
  before update on public.test_packages
  for each row execute function private.set_updated_at();

create trigger test_categories_set_slug
  before insert on public.test_categories
  for each row execute function private.set_catalog_slug();

create trigger diagnostic_tests_set_slug
  before insert on public.diagnostic_tests
  for each row execute function private.set_catalog_slug();

-- -----------------------------------------------------------------------------
-- Audit: canonical catalog and price changes
-- -----------------------------------------------------------------------------
create or replace function private.audit_catalog_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity text := case
    when tg_table_name = 'test_categories' then 'test_category'
    else 'diagnostic_test'
  end;
  v_action text := v_entity || '.' || lower(tg_op);
begin
  if tg_op = 'DELETE' then
    perform private.write_audit(
      v_action,
      v_entity,
      old.id,
      to_jsonb(old) - 'search_vector',
      null
    );
    return old;
  end if;

  perform private.write_audit(
    v_action,
    v_entity,
    new.id,
    case when tg_op = 'INSERT' then null else to_jsonb(old) - 'search_vector' end,
    to_jsonb(new) - 'search_vector'
  );

  return new;
end;
$$;

create trigger test_categories_audit
  after insert or update or delete on public.test_categories
  for each row execute function private.audit_catalog_row();

create trigger diagnostic_tests_audit
  after insert or update or delete on public.diagnostic_tests
  for each row execute function private.audit_catalog_row();

create or replace function private.audit_lab_test_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_before jsonb;
  v_after jsonb;
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(
      'lab_test.created',
      'laboratory_test',
      new.id,
      null,
      jsonb_build_object(
        'laboratory_id', new.laboratory_id,
        'diagnostic_test_id', new.diagnostic_test_id,
        'price_paise', new.price_paise,
        'list_price_paise', new.list_price_paise,
        'is_available', new.is_available,
        'home_collection_available', new.home_collection_available,
        'report_tat_hours', new.report_tat_hours
      )
    );
    return new;
  end if;

  if tg_op = 'DELETE' then
    perform private.write_audit(
      'lab_test.deleted',
      'laboratory_test',
      old.id,
      jsonb_build_object(
        'laboratory_id', old.laboratory_id,
        'diagnostic_test_id', old.diagnostic_test_id,
        'price_paise', old.price_paise
      ),
      null
    );
    return old;
  end if;

  -- Ignore writes that only refresh `updated_by` or `updated_at`.
  if new.diagnostic_test_id is not distinct from old.diagnostic_test_id
     and new.price_paise is not distinct from old.price_paise
     and new.list_price_paise is not distinct from old.list_price_paise
     and new.is_available is not distinct from old.is_available
     and new.home_collection_available is not distinct from old.home_collection_available
     and new.report_tat_hours is not distinct from old.report_tat_hours
     and new.preparation_notes is not distinct from old.preparation_notes then
    return new;
  end if;

  if new.diagnostic_test_id is distinct from old.diagnostic_test_id then
    v_action := 'lab_test.merged';
  elsif new.price_paise is distinct from old.price_paise
        or new.list_price_paise is distinct from old.list_price_paise then
    v_action := 'lab_test.price_changed';
  else
    v_action := 'lab_test.updated';
  end if;

  v_before := jsonb_build_object(
    'diagnostic_test_id', old.diagnostic_test_id,
    'price_paise', old.price_paise,
    'list_price_paise', old.list_price_paise,
    'is_available', old.is_available,
    'home_collection_available', old.home_collection_available,
    'report_tat_hours', old.report_tat_hours,
    'preparation_notes', old.preparation_notes
  );

  v_after := jsonb_build_object(
    'diagnostic_test_id', new.diagnostic_test_id,
    'price_paise', new.price_paise,
    'list_price_paise', new.list_price_paise,
    'is_available', new.is_available,
    'home_collection_available', new.home_collection_available,
    'report_tat_hours', new.report_tat_hours,
    'preparation_notes', new.preparation_notes
  );

  perform private.write_audit(v_action, 'laboratory_test', new.id, v_before, v_after);
  return new;
end;
$$;

create trigger laboratory_tests_audit
  after insert or update or delete on public.laboratory_tests
  for each row execute function private.audit_lab_test_row();

-- -----------------------------------------------------------------------------
-- RPC: bulk price-book update (all-or-nothing)
-- -----------------------------------------------------------------------------
create or replace function public.bulk_upsert_lab_tests(
  p_lab uuid,
  p_items jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_test uuid;
  v_price bigint;
  v_list bigint;
  v_tat integer;
  v_price_text text;
  v_list_text text;
  v_tat_text text;
  v_notes text;
  v_is_available boolean;
  v_home_available boolean;
  v_seen uuid[] := '{}';
  v_count integer := 0;
begin
  perform private.require_lab_manager(p_lab);

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'VALIDATION_FAILED: send a list of price rows';
  end if;

  if jsonb_array_length(p_items) = 0 then
    raise exception 'VALIDATION_FAILED: there is nothing to save';
  end if;

  if jsonb_array_length(p_items) > 500 then
    raise exception 'VALIDATION_FAILED: save at most 500 rows at once';
  end if;

  -- Pass 1: validate everything. Nothing is written until every row passes,
  -- so one bad row cannot leave a partially updated price book behind.
  for v_item in select value from jsonb_array_elements(p_items) as t(value) loop
    v_test := private.try_uuid(v_item ->> 'diagnostic_test_id');
    if v_test is null then
      raise exception 'VALIDATION_FAILED: every row needs a valid diagnostic test id';
    end if;

    if v_test = any (v_seen) then
      raise exception 'VALIDATION_FAILED: the same test appears more than once';
    end if;
    v_seen := v_seen || v_test;

    if not exists (
      select 1 from public.diagnostic_tests dt
      where dt.id = v_test and dt.is_active
    ) then
      raise exception 'VALIDATION_FAILED: test % is not in the active catalogue', v_test;
    end if;

    v_price_text := btrim(coalesce(v_item ->> 'price_paise', ''));
    if v_price_text !~ '^[0-9]+$' then
      raise exception 'VALIDATION_FAILED: enter a whole-rupee price for every row';
    end if;
    v_price := v_price_text::bigint;

    if v_price < 1 or v_price > 10000000 then
      raise exception 'VALIDATION_FAILED: price must be between 1 paise and 1,00,000 rupees';
    end if;

    v_list_text := btrim(coalesce(v_item ->> 'list_price_paise', ''));
    if v_list_text = '' then
      v_list := null;
    elsif v_list_text !~ '^[0-9]+$' then
      raise exception 'VALIDATION_FAILED: the list price must be a whole number of paise';
    else
      v_list := v_list_text::bigint;
    end if;

    if v_list is not null and v_list < v_price then
      raise exception 'VALIDATION_FAILED: the list price cannot be lower than the selling price';
    end if;

    if v_list is not null and v_list > 10000000 then
      raise exception 'VALIDATION_FAILED: the list price is too high';
    end if;

    v_tat_text := btrim(coalesce(v_item ->> 'report_tat_hours', ''));
    if v_tat_text = '' then
      v_tat := null;
    elsif v_tat_text !~ '^[0-9]+$' then
      raise exception 'VALIDATION_FAILED: the turnaround time must be a whole number of hours';
    else
      v_tat := v_tat_text::integer;
    end if;

    if v_tat is not null and (v_tat < 1 or v_tat > 720) then
      raise exception 'VALIDATION_FAILED: the turnaround time must be between 1 and 720 hours';
    end if;

    v_notes := nullif(btrim(coalesce(v_item ->> 'preparation_notes', '')), '');
    if v_notes is not null and char_length(v_notes) > 1000 then
      raise exception 'VALIDATION_FAILED: preparation notes must be 1000 characters or fewer';
    end if;

    v_is_available := coalesce((v_item ->> 'is_available')::boolean, true);
    v_home_available := coalesce((v_item ->> 'home_collection_available')::boolean, true);
  end loop;

  -- Pass 2: write.
  for v_item in select value from jsonb_array_elements(p_items) as t(value) loop
    v_test := (v_item ->> 'diagnostic_test_id')::uuid;
    v_price := (v_item ->> 'price_paise')::bigint;
    v_list := nullif(btrim(coalesce(v_item ->> 'list_price_paise', '')), '')::bigint;
    v_tat := nullif(btrim(coalesce(v_item ->> 'report_tat_hours', '')), '')::integer;
    v_notes := nullif(btrim(coalesce(v_item ->> 'preparation_notes', '')), '');
    v_is_available := coalesce((v_item ->> 'is_available')::boolean, true);
    v_home_available := coalesce((v_item ->> 'home_collection_available')::boolean, true);

    insert into public.laboratory_tests (
      laboratory_id,
      diagnostic_test_id,
      price_paise,
      list_price_paise,
      is_available,
      home_collection_available,
      report_tat_hours,
      preparation_notes,
      updated_by
    )
    values (
      p_lab,
      v_test,
      v_price,
      v_list,
      v_is_available,
      v_home_available,
      v_tat,
      v_notes,
      auth.uid()
    )
    on conflict (laboratory_id, diagnostic_test_id) do update
    set price_paise = excluded.price_paise,
        list_price_paise = excluded.list_price_paise,
        is_available = excluded.is_available,
        home_collection_available = excluded.home_collection_available,
        report_tat_hours = excluded.report_tat_hours,
        preparation_notes = excluded.preparation_notes,
        updated_by = excluded.updated_by;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

comment on function public.bulk_upsert_lab_tests(uuid, jsonb) is
  'Manager-only, transactional price-book upsert. Pass 1 validates every row; pass 2 writes.';

-- -----------------------------------------------------------------------------
-- RPC: remove a price-book row
-- -----------------------------------------------------------------------------
create or replace function public.delete_lab_test(
  p_lab uuid,
  p_offer uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_test uuid;
begin
  perform private.require_lab_manager(p_lab);

  select lt.diagnostic_test_id
    into v_test
    from public.laboratory_tests lt
   where lt.id = p_offer and lt.laboratory_id = p_lab;

  if v_test is null then
    raise exception 'NOT_FOUND: that price row does not belong to this laboratory';
  end if;

  if exists (
    select 1 from public.package_tests pt
    where pt.laboratory_id = p_lab and pt.diagnostic_test_id = v_test
  ) then
    raise exception 'CONFLICT: this test is used by a package; remove it from the package or mark it unavailable instead';
  end if;

  delete from public.laboratory_tests where id = p_offer;
end;
$$;

comment on function public.delete_lab_test(uuid, uuid) is
  'Removes a price row only when no package references it; otherwise mark it unavailable.';

-- -----------------------------------------------------------------------------
-- RPC: create or update a package atomically
-- -----------------------------------------------------------------------------
create or replace function public.save_test_package(
  p_lab uuid,
  p_package uuid,
  p_payload jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_package;
  v_name text;
  v_description text;
  v_price bigint;
  v_list bigint;
  v_is_active boolean;
  v_home_available boolean;
  v_test_ids uuid[] := '{}';
  v_test_text text;
  v_test uuid;
  v_before jsonb;
  v_after jsonb;
begin
  perform private.require_lab_manager(p_lab);

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'VALIDATION_FAILED: send the package details';
  end if;

  v_name := btrim(coalesce(p_payload ->> 'name', ''));
  if char_length(v_name) < 2 or char_length(v_name) > 160 then
    raise exception 'VALIDATION_FAILED: enter a package name between 2 and 160 characters';
  end if;

  v_description := nullif(btrim(coalesce(p_payload ->> 'description', '')), '');
  if v_description is not null and char_length(v_description) > 2000 then
    raise exception 'VALIDATION_FAILED: the description must be 2000 characters or fewer';
  end if;

  if btrim(coalesce(p_payload ->> 'price_paise', '')) !~ '^[0-9]+$' then
    raise exception 'VALIDATION_FAILED: enter a whole-rupee package price';
  end if;
  v_price := (p_payload ->> 'price_paise')::bigint;

  if v_price < 1 or v_price > 10000000 then
    raise exception 'VALIDATION_FAILED: price must be between 1 paise and 1,00,000 rupees';
  end if;

  if nullif(btrim(coalesce(p_payload ->> 'list_price_paise', '')), '') is null then
    v_list := null;
  elsif btrim(p_payload ->> 'list_price_paise') !~ '^[0-9]+$' then
    raise exception 'VALIDATION_FAILED: the list price must be a whole number of paise';
  else
    v_list := (p_payload ->> 'list_price_paise')::bigint;
  end if;

  if v_list is not null and (v_list < v_price or v_list > 10000000) then
    raise exception 'VALIDATION_FAILED: the list price must be at least the package price and at most 1,00,000 rupees';
  end if;

  v_is_active := coalesce((p_payload ->> 'is_active')::boolean, true);
  v_home_available := coalesce((p_payload ->> 'home_collection_available')::boolean, true);

  if p_payload -> 'test_ids' is null or jsonb_typeof(p_payload -> 'test_ids') <> 'array' then
    raise exception 'VALIDATION_FAILED: choose at least one test for the package';
  end if;

  if jsonb_array_length(p_payload -> 'test_ids') < 1 then
    raise exception 'VALIDATION_FAILED: choose at least one test for the package';
  end if;

  if jsonb_array_length(p_payload -> 'test_ids') > 100 then
    raise exception 'VALIDATION_FAILED: a package can contain at most 100 tests';
  end if;

  for v_test_text in
    select value from jsonb_array_elements_text(p_payload -> 'test_ids') as t(value)
  loop
    v_test := private.try_uuid(v_test_text);

    if v_test is null then
      raise exception 'VALIDATION_FAILED: every package item must be a valid test id';
    end if;

    if v_test = any (v_test_ids) then
      raise exception 'VALIDATION_FAILED: the same test appears more than once in the package';
    end if;

    v_test_ids := v_test_ids || v_test;
  end loop;

  foreach v_test in array v_test_ids loop
    if not exists (
      select 1 from public.laboratory_tests lt
      where lt.laboratory_id = p_lab and lt.diagnostic_test_id = v_test
    ) then
      raise exception 'VALIDATION_FAILED: this laboratory does not offer one of the selected tests';
    end if;
  end loop;

  if v_id is null then
    insert into public.test_packages (
      laboratory_id, name, description, price_paise, list_price_paise,
      is_active, home_collection_available
    )
    values (
      p_lab, v_name, v_description, v_price, v_list, v_is_active, v_home_available
    )
    returning id into v_id;

    v_before := null;
  else
    select jsonb_build_object(
             'name', tp.name,
             'description', tp.description,
             'price_paise', tp.price_paise,
             'list_price_paise', tp.list_price_paise,
             'is_active', tp.is_active,
             'test_ids', (
               select jsonb_agg(pt.diagnostic_test_id order by pt.diagnostic_test_id)
               from public.package_tests pt
               where pt.package_id = tp.id
             )
           )
      into v_before
      from public.test_packages tp
     where tp.id = v_id and tp.laboratory_id = p_lab
     for update;

    if v_before is null then
      raise exception 'NOT_FOUND: that package does not belong to this laboratory';
    end if;

    update public.test_packages
       set name = v_name,
           description = v_description,
           price_paise = v_price,
           list_price_paise = v_list,
           is_active = v_is_active,
           home_collection_available = v_home_available
     where id = v_id;
  end if;

  delete from public.package_tests where package_id = v_id;

  insert into public.package_tests (package_id, laboratory_id, diagnostic_test_id)
  select v_id, p_lab, t from unnest(v_test_ids) as t;

  v_after := jsonb_build_object(
    'name', v_name,
    'description', v_description,
    'price_paise', v_price,
    'list_price_paise', v_list,
    'is_active', v_is_active,
    'test_ids', to_jsonb(v_test_ids)
  );

  perform private.write_audit(
    case when p_package is null then 'package.created' else 'package.updated' end,
    'test_package',
    v_id,
    v_before,
    v_after
  );

  return v_id;
end;
$$;

comment on function public.save_test_package(uuid, uuid, jsonb) is
  'Manager-only. Replaces the package and its item set in one transaction; audit includes both prices and test ids.';

-- -----------------------------------------------------------------------------
-- RPC: merge duplicate canonical tests (admin)
-- -----------------------------------------------------------------------------
create or replace function public.merge_diagnostic_tests(
  p_source uuid,
  p_target uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lab uuid;
  v_package uuid;
begin
  perform private.require_admin();

  if p_source is null or p_target is null or p_source = p_target then
    raise exception 'VALIDATION_FAILED: choose two different tests to merge';
  end if;

  if not exists (select 1 from public.diagnostic_tests where id = p_source) then
    raise exception 'NOT_FOUND: the source test does not exist';
  end if;

  if not exists (select 1 from public.diagnostic_tests where id = p_target and is_active) then
    raise exception 'VALIDATION_FAILED: the target test must exist and be active';
  end if;

  if exists (select 1 from public.diagnostic_tests where id = p_source and not is_active) then
    raise exception 'CONFLICT: that test has already been merged or deactivated';
  end if;

  for v_lab in
    select lt.laboratory_id
      from public.laboratory_tests lt
     where lt.diagnostic_test_id = p_source
  loop
    if exists (
      select 1 from public.laboratory_tests lt
       where lt.laboratory_id = v_lab and lt.diagnostic_test_id = p_target
    ) then
      -- This lab already sells the target. Keep the target offer, move any
      -- package membership across, and drop the duplicate offer.
      for v_package in
        select pt.package_id
          from public.package_tests pt
         where pt.laboratory_id = v_lab and pt.diagnostic_test_id = p_source
      loop
        if exists (
          select 1 from public.package_tests pt
           where pt.package_id = v_package and pt.diagnostic_test_id = p_target
        ) then
          delete from public.package_tests
           where package_id = v_package and diagnostic_test_id = p_source;
        else
          update public.package_tests
             set diagnostic_test_id = p_target
           where package_id = v_package and diagnostic_test_id = p_source;
        end if;
      end loop;

      delete from public.laboratory_tests lt
       where lt.laboratory_id = v_lab and lt.diagnostic_test_id = p_source;
    else
      -- No conflict: repoint the single offer, then its package memberships.
      update public.laboratory_tests lt
         set diagnostic_test_id = p_target
       where lt.laboratory_id = v_lab and lt.diagnostic_test_id = p_source;

      update public.package_tests pt
         set diagnostic_test_id = p_target
       where pt.laboratory_id = v_lab and pt.diagnostic_test_id = p_source;
    end if;
  end loop;

  update public.diagnostic_tests
     set is_active = false
   where id = p_source;

  perform private.write_audit(
    'catalog.test.merged',
    'diagnostic_test',
    p_source,
    jsonb_build_object('is_active', true),
    jsonb_build_object('merged_into', p_target, 'is_active', false)
  );
end;
$$;

comment on function public.merge_diagnostic_tests(uuid, uuid) is
  'Admin-only dedupe. Repoints price rows and package items, then deactivates the source.';

-- -----------------------------------------------------------------------------
-- Canonical search (trigram + prefix)
-- -----------------------------------------------------------------------------
create or replace function public.search_diagnostic_tests(
  p_query text default null,
  p_limit integer default 20
)
returns table (
  id uuid,
  slug text,
  name text,
  short_name text,
  category_id uuid,
  category_name text,
  sample_type text,
  fasting_required boolean,
  report_tat_hours integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    dt.id,
    dt.slug::text,
    dt.name,
    dt.short_name,
    dt.category_id,
    tc.name,
    dt.sample_type,
    dt.fasting_required,
    dt.report_tat_hours
  from public.diagnostic_tests dt
  join public.test_categories tc on tc.id = dt.category_id
  where dt.is_active and tc.is_active
    and (
      p_query is null
      or btrim(p_query) = ''
      or dt.name ilike '%' || btrim(p_query) || '%'
      or dt.short_name ilike '%' || btrim(p_query) || '%'
      or exists (
        select 1 from unnest(dt.aliases) a
        where a ilike '%' || btrim(p_query) || '%'
      )
      or extensions.similarity(dt.name, btrim(p_query)) > 0.3
    )
  order by
    case
      when p_query is null or btrim(p_query) = '' then 0
      else extensions.similarity(dt.name, btrim(p_query))
    end desc,
    dt.name
  limit least(coalesce(p_limit, 20), 50);
$$;

comment on function public.search_diagnostic_tests(text, integer) is
  'Trigram-assisted canonical test search. Invoker rights: RLS still applies.';

-- -----------------------------------------------------------------------------
-- Public read models
-- -----------------------------------------------------------------------------
create view public.v_public_lab_tests
with (security_invoker = true) as
select
  lt.id as offer_id,
  lt.laboratory_id,
  l.slug::text as laboratory_slug,
  l.name as laboratory_name,
  l.rating_avg,
  l.rating_count,
  la.locality,
  la.pincode,
  la.latitude,
  la.longitude,
  dt.id as diagnostic_test_id,
  dt.slug::text as test_slug,
  dt.name as test_name,
  dt.short_name,
  tc.name as category_name,
  lt.price_paise,
  lt.list_price_paise,
  lt.home_collection_available,
  lt.report_tat_hours,
  lt.updated_at as price_updated_at
from public.laboratory_tests lt
join public.laboratories l on l.id = lt.laboratory_id
join public.laboratory_addresses la on la.laboratory_id = l.id and la.is_primary
join public.diagnostic_tests dt on dt.id = lt.diagnostic_test_id
join public.test_categories tc on tc.id = dt.category_id
where lt.is_available
  and l.status = 'verified'
  and l.archived_at is null
  and dt.is_active
  and tc.is_active;

comment on view public.v_public_lab_tests is
  'Public price comparison. security_invoker so RLS remains the authority.';

create view public.v_public_laboratory_cards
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
  count(lt.id) filter (where lt.is_available) as test_count,
  min(lt.price_paise) filter (where lt.is_available) as min_price_paise
from public.laboratories l
left join public.laboratory_addresses la
  on la.laboratory_id = l.id and la.is_primary
left join public.laboratory_tests lt on lt.laboratory_id = l.id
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

comment on view public.v_public_laboratory_cards is
  'Directory card data. security_invoker; suspended and archived labs never appear.';

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.test_categories enable row level security;
alter table public.diagnostic_tests enable row level security;
alter table public.laboratory_tests enable row level security;
alter table public.test_packages enable row level security;
alter table public.package_tests enable row level security;

-- Anonymous visitors see only active rows. Signed-in users see the whole
-- canonical catalog so a laboratory console can still name a test that an
-- admin has since deactivated. The data is public knowledge either way.
create policy test_categories_select_anon
  on public.test_categories for select
  to anon
  using (is_active);

create policy test_categories_select_authenticated
  on public.test_categories for select
  to authenticated
  using (true);

create policy test_categories_insert_admin
  on public.test_categories for insert
  to authenticated
  with check (private.is_admin());

create policy test_categories_update_admin
  on public.test_categories for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

create policy diagnostic_tests_select_anon
  on public.diagnostic_tests for select
  to anon
  using (is_active);

create policy diagnostic_tests_select_authenticated
  on public.diagnostic_tests for select
  to authenticated
  using (true);

create policy diagnostic_tests_insert_admin
  on public.diagnostic_tests for insert
  to authenticated
  with check (private.is_admin());

create policy diagnostic_tests_update_admin
  on public.diagnostic_tests for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

create policy laboratory_tests_select_public
  on public.laboratory_tests for select
  to anon, authenticated
  using (
    is_available
    and exists (
      select 1 from public.laboratories l
      where l.id = laboratory_id
        and l.status = 'verified'
        and l.archived_at is null
    )
    and exists (
      select 1 from public.diagnostic_tests dt
      where dt.id = diagnostic_test_id and dt.is_active
    )
  );

create policy laboratory_tests_select_member
  on public.laboratory_tests for select
  to authenticated
  using (private.is_lab_member(laboratory_id));

create policy laboratory_tests_select_admin
  on public.laboratory_tests for select
  to authenticated
  using (private.is_admin());

create policy test_packages_select_public
  on public.test_packages for select
  to anon, authenticated
  using (
    is_active
    and exists (
      select 1 from public.laboratories l
      where l.id = laboratory_id
        and l.status = 'verified'
        and l.archived_at is null
    )
  );

create policy test_packages_select_member
  on public.test_packages for select
  to authenticated
  using (private.is_lab_member(laboratory_id));

create policy test_packages_select_admin
  on public.test_packages for select
  to authenticated
  using (private.is_admin());

create policy package_tests_select_public
  on public.package_tests for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.test_packages p
      join public.laboratories l on l.id = p.laboratory_id
      where p.id = package_id
        and p.is_active
        and l.status = 'verified'
        and l.archived_at is null
    )
  );

create policy package_tests_select_member
  on public.package_tests for select
  to authenticated
  using (private.is_lab_member(laboratory_id));

create policy package_tests_select_admin
  on public.package_tests for select
  to authenticated
  using (private.is_admin());

-- -----------------------------------------------------------------------------
-- Privileges
-- -----------------------------------------------------------------------------
revoke all on table public.test_categories from anon, authenticated;
grant select on table public.test_categories to anon, authenticated;
grant insert (name, description, icon, sort_order, is_active)
  on table public.test_categories to authenticated;
grant update (name, description, icon, sort_order, is_active)
  on table public.test_categories to authenticated;

revoke all on table public.diagnostic_tests from anon, authenticated;
grant select on table public.diagnostic_tests to anon, authenticated;
grant insert (
  category_id, name, short_name, aliases, description, sample_type, container,
  fasting_required, fasting_hours, report_tat_hours, is_active
) on table public.diagnostic_tests to authenticated;
grant update (
  category_id, name, short_name, aliases, description, sample_type, container,
  fasting_required, fasting_hours, report_tat_hours, is_active
) on table public.diagnostic_tests to authenticated;

revoke all on table public.laboratory_tests from anon, authenticated;
grant select on table public.laboratory_tests to anon, authenticated;

revoke all on table public.test_packages from anon, authenticated;
grant select on table public.test_packages to anon, authenticated;

revoke all on table public.package_tests from anon, authenticated;
grant select on table public.package_tests to anon, authenticated;

revoke all on table public.v_public_lab_tests from anon, authenticated;
grant select on table public.v_public_lab_tests to anon, authenticated;

revoke all on table public.v_public_laboratory_cards from anon, authenticated;
grant select on table public.v_public_laboratory_cards to anon, authenticated;

-- RPC surface
revoke all on function public.bulk_upsert_lab_tests(uuid, jsonb) from public, anon;
revoke all on function public.delete_lab_test(uuid, uuid) from public, anon;
revoke all on function public.save_test_package(uuid, uuid, jsonb) from public, anon;
revoke all on function public.merge_diagnostic_tests(uuid, uuid) from public, anon;
revoke all on function public.search_diagnostic_tests(text, integer) from public, anon;
revoke all on function private.unique_catalog_slug(text, text) from public;
revoke all on function private.set_catalog_slug() from public;
revoke all on function private.audit_catalog_row() from public;
revoke all on function private.audit_lab_test_row() from public;

grant execute on function public.bulk_upsert_lab_tests(uuid, jsonb) to authenticated;
grant execute on function public.delete_lab_test(uuid, uuid) to authenticated;
grant execute on function public.save_test_package(uuid, uuid, jsonb) to authenticated;
grant execute on function public.merge_diagnostic_tests(uuid, uuid) to authenticated;
grant execute on function public.search_diagnostic_tests(text, integer) to anon, authenticated;
