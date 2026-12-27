-- Standalone PostgreSQL migration generated from the Supabase migration inventory.
-- Supabase roles, RLS policies, and Storage bucket declarations are not copied.

create or replace function public.school_short_name_from_name(name_value text)
returns varchar(3)
language plpgsql
immutable
set search_path = public, pg_temp
, pg_temp
as $$
declare
  words text[];
  word_value text;
  letters text;
  short_code text := '';
  next_letter text;
  position_index integer;
begin
  words := regexp_split_to_array(
    trim(regexp_replace(upper(coalesce(name_value, '')), '[^A-Z]+', ' ', 'g')),
    '\s+'
  );

  foreach word_value in array words loop
    if word_value <> '' then
      short_code := short_code || left(word_value, 1);
    end if;
  end loop;

  short_code := left(short_code, 3);
  letters := regexp_replace(upper(coalesce(name_value, '')), '[^A-Z]', '', 'g');

  if length(short_code) < 3 and length(letters) > 0 then
    for position_index in 1..length(letters) loop
      exit when length(short_code) >= 3;
      next_letter := substr(letters, position_index, 1);
      if position(next_letter in short_code) = 0 then
        short_code := short_code || next_letter;
      end if;
    end loop;
  end if;

  return rpad(left(short_code, 3), 3, 'X')::varchar(3);
end;
$$;

create or replace function public.allocate_school_short_name(
  name_value text,
  school_id bigint
)
returns varchar(3)
language plpgsql
volatile
set search_path = public, pg_temp
, pg_temp
as $$
declare
  base_code varchar(3);
  candidate text;
  attempt integer;
  code_value integer;
begin
  perform pg_advisory_xact_lock(128019, 3029);

  base_code := public.school_short_name_from_name(name_value);
  if not exists (
    select 1
    from public.schools
    where short_name = base_code
      and (school_id is null or id <> school_id)
  ) then
    return base_code;
  end if;

  for attempt in 0..17575 loop
    code_value := ((coalesce(school_id, 0) % 17576)::integer + attempt) % 17576;
    candidate :=
      chr(65 + code_value / 676) ||
      chr(65 + (code_value / 26) % 26) ||
      chr(65 + code_value % 26);

    if not exists (
      select 1
      from public.schools
      where short_name = candidate
        and (school_id is null or id <> school_id)
    ) then
      return candidate::varchar(3);
    end if;
  end loop;

  raise exception 'No unique three-letter school short name is available.';
end;
$$;

create or replace function public.schools_assign_short_name()
returns trigger
language plpgsql
set search_path = public, pg_temp
, pg_temp
as $$
begin
  if new.short_name is null or btrim(new.short_name) = '' then
    new.short_name := public.allocate_school_short_name(
      new.school_name,
      new.id
    );
  else
    new.short_name := upper(btrim(new.short_name));
  end if;

  return new;
end;
$$;

drop trigger if exists schools_assign_short_name on public.schools;
create trigger schools_assign_short_name
  before insert or update of school_name, short_name
  on public.schools
  for each row
  execute function public.schools_assign_short_name();

do $$
declare
  school_row record;
begin
  for school_row in
    select id, school_name
    from public.schools
    where short_name is null
    order by id
  loop
    update public.schools
    set short_name = public.allocate_school_short_name(
      school_row.school_name,
      school_row.id
    )
    where id = school_row.id;
  end loop;
end;
$$;

alter table public.schools
  alter column short_name set not null;
