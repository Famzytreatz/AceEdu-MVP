create extension if not exists pgcrypto;

create or replace function public.ensure_school_parent_for_student(
  target_school_id bigint,
  target_student_id bigint,
  parent_name text,
  parent_phone text,
  parent_password_hash text,
  setup_code_expires_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  normalized_phone text;
  normalized_surname text;
  existing_parent_id bigint;
  parent_is_active boolean;
  parent_must_change_password boolean;
  current_setup_code_expiry timestamptz;
  is_new_parent boolean := false;
  send_setup_code boolean := false;
  linked_student_count integer;
begin
  if nullif(trim(parent_name), '') is null or length(trim(parent_name)) > 160 then
    raise exception 'Enter a valid guardian name.' using errcode = '22023';
  end if;
  if parent_phone is null or parent_phone !~ '^\+?[0-9]{7,20}$' then
    raise exception 'Enter a valid guardian phone number.' using errcode = '22023';
  end if;
  if parent_password_hash is null or length(parent_password_hash) < 20 then
    raise exception 'A valid parent setup credential is required.' using errcode = '22023';
  end if;
  if setup_code_expires_at is null
    or setup_code_expires_at <= now()
    or setup_code_expires_at > now() + interval '48 hours' then
    raise exception 'The setup code expiry is invalid.' using errcode = '22023';
  end if;

  normalized_phone := regexp_replace(trim(parent_phone), '[^0-9+]', '', 'g');
  normalized_surname := lower(
    regexp_replace(
      (regexp_split_to_array(
        btrim(regexp_replace(trim(parent_name), '\s+', ' ', 'g')),
        '\s+'
      ))[array_length(
        regexp_split_to_array(
          btrim(regexp_replace(trim(parent_name), '\s+', ' ', 'g')),
          '\s+'
        ),
        1
      )],
      '[^a-z0-9]',
      '',
      'g'
    )
  );

  if normalized_surname = '' then
    raise exception 'Enter a valid guardian surname.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.enrollments
    where id = target_student_id
      and school_id = target_school_id
      and role = 'student'
  ) then
    raise exception 'Student record not found for this school.' using errcode = 'P0002';
  end if;

  with account_parts as (
    select
      pa.id,
      lower(
        regexp_replace(
          (regexp_split_to_array(
            btrim(regexp_replace(trim(pa.full_name), '\s+', ' ', 'g')),
            '\s+'
          ))[array_length(
            regexp_split_to_array(
              btrim(regexp_replace(trim(pa.full_name), '\s+', ' ', 'g')),
              '\s+'
            ),
            1
          )],
          '[^a-z0-9]',
          '',
          'g'
        )
      ) as surname
    from public.parent_accounts pa
    where pa.school_id = target_school_id
      and pa.is_active
  )
  select account_parts.id
    into existing_parent_id
  from account_parts
  where account_parts.surname = normalized_surname
    and exists (
      select 1
      from public.parent_accounts pa
      where pa.id = account_parts.id
        and pa.school_id = target_school_id
        and regexp_replace(pa.phone, '[^0-9+]', '', 'g') = normalized_phone
    )
  limit 1;

  if existing_parent_id is null
    and exists (
      select 1
      from public.parent_accounts pa
      where pa.school_id = target_school_id
        and pa.is_active
        and regexp_replace(pa.phone, '[^0-9+]', '', 'g') = normalized_phone
    ) then
    raise exception 'The guardian surname does not match the guardian phone number.' using errcode = '22023';
  end if;

  if existing_parent_id is null then
    insert into public.parent_accounts (
      school_id, full_name, phone, password_hash, must_change_password,
      initial_password_expires_at
    ) values (
      target_school_id, trim(parent_name), normalized_phone, parent_password_hash,
      true, setup_code_expires_at
    )
    returning id into existing_parent_id;
    is_new_parent := true;
    send_setup_code := true;
  else
    select is_active, must_change_password, initial_password_expires_at
      into parent_is_active, parent_must_change_password,
           current_setup_code_expiry
    from public.parent_accounts
    where id = existing_parent_id and school_id = target_school_id
    for update;

    if parent_must_change_password
      and (current_setup_code_expiry is null or current_setup_code_expiry <= now()) then
      update public.parent_accounts
      set password_hash = parent_password_hash,
          initial_password_expires_at = setup_code_expires_at
      where id = existing_parent_id and school_id = target_school_id;
      send_setup_code := true;
    end if;
  end if;

  insert into public.parent_student_links (
    school_id, parent_id, student_id, relationship
  )
  select target_school_id, existing_parent_id, e.id, 'guardian'
  from public.enrollments e
  where e.school_id = target_school_id
    and e.role = 'student'
    and e.status in ('Active', 'Pending')
    and e.guardian_phone is not null
    and regexp_replace(e.guardian_phone, '[^0-9+]', '', 'g') = normalized_phone
    and e.guardian_name is not null
    and lower(
      regexp_replace(
        (regexp_split_to_array(
          btrim(regexp_replace(trim(e.guardian_name), '\s+', ' ', 'g')),
          '\s+'
        ))[array_length(
          regexp_split_to_array(
            btrim(regexp_replace(trim(e.guardian_name), '\s+', ' ', 'g')),
            '\s+'
          ),
          1
        )],
        '[^a-z0-9]',
        '',
        'g'
      )
    ) = normalized_surname
  on conflict (school_id, parent_id, student_id) do nothing;

  select count(*) into linked_student_count
  from public.parent_student_links
  where school_id = target_school_id and parent_id = existing_parent_id;

  return jsonb_build_object(
    'parentId', existing_parent_id,
    'parentName', (
      select full_name from public.parent_accounts
      where id = existing_parent_id and school_id = target_school_id
    ),
    'created', is_new_parent,
    'sendSetupCode', send_setup_code,
    'studentCount', linked_student_count,
    'isFamily', linked_student_count > 1
  );
end;
$$;

revoke all on function public.ensure_school_parent_for_student(
  bigint, bigint, text, text, text, timestamptz
) from public, anon, authenticated;
grant execute on function public.ensure_school_parent_for_student(
  bigint, bigint, text, text, text, timestamptz
) to service_role;

do $backfill$
declare
  guardian record;
  parent_id bigint;
  normalized_phone text;
  normalized_surname text;
begin
  for guardian in
    select distinct
      e.school_id,
      trim(e.guardian_name) as guardian_name,
      regexp_replace(trim(e.guardian_phone), '[^0-9+]', '', 'g') as guardian_phone,
      min(e.access_pin) as sample_access_pin
    from public.enrollments e
    where e.role = 'student'
      and e.status in ('Active', 'Pending')
      and e.guardian_name is not null
      and btrim(e.guardian_name) <> ''
      and e.guardian_phone is not null
      and regexp_replace(trim(e.guardian_phone), '[^0-9+]', '', 'g') ~ '^\+?[0-9]{7,20}$'
    group by e.school_id, trim(e.guardian_name), regexp_replace(trim(e.guardian_phone), '[^0-9+]', '', 'g')
  loop
    normalized_phone := guardian.guardian_phone;
    normalized_surname := lower(
      regexp_replace(
        (regexp_split_to_array(
          btrim(regexp_replace(trim(guardian.guardian_name), '\s+', ' ', 'g')),
          '\s+'
        ))[array_length(
          regexp_split_to_array(
            btrim(regexp_replace(trim(guardian.guardian_name), '\s+', ' ', 'g')),
            '\s+'
          ),
          1
        )],
        '[^a-z0-9]',
        '',
        'g'
      )
    );

    if normalized_surname = '' then
      continue;
    end if;

    select pa.id
      into parent_id
    from public.parent_accounts pa
    where pa.school_id = guardian.school_id
      and pa.is_active
      and regexp_replace(pa.phone, '[^0-9+]', '', 'g') = normalized_phone
      and lower(
        regexp_replace(
          (regexp_split_to_array(
            btrim(regexp_replace(trim(pa.full_name), '\s+', ' ', 'g')),
            '\s+'
          ))[array_length(
            regexp_split_to_array(
              btrim(regexp_replace(trim(pa.full_name), '\s+', ' ', 'g')),
              '\s+'
            ),
            1
          )],
          '[^a-z0-9]',
          '',
          'g'
        )
      ) = normalized_surname
    limit 1;

    if parent_id is null
      and exists (
        select 1
        from public.parent_accounts pa
        where pa.school_id = guardian.school_id
          and pa.is_active
          and regexp_replace(pa.phone, '[^0-9+]', '', 'g') = normalized_phone
      ) then
      continue;
    end if;

    if parent_id is null then
      insert into public.parent_accounts (
        school_id, full_name, phone, password_hash, must_change_password,
        initial_password_expires_at
      ) values (
        guardian.school_id,
        guardian.guardian_name,
        normalized_phone,
        crypt(guardian.sample_access_pin, gen_salt('bf', 12)),
        true,
        now() + interval '24 hours'
      )
      returning id into parent_id;
    end if;

    insert into public.parent_student_links (
      school_id, parent_id, student_id, relationship
    )
    select guardian.school_id, parent_id, e.id, 'guardian'
    from public.enrollments e
    where e.school_id = guardian.school_id
      and e.role = 'student'
      and e.status in ('Active', 'Pending')
      and e.guardian_name is not null
      and e.guardian_phone is not null
      and regexp_replace(trim(e.guardian_phone), '[^0-9+]', '', 'g') = normalized_phone
      and lower(
        regexp_replace(
          (regexp_split_to_array(
            btrim(regexp_replace(trim(e.guardian_name), '\s+', ' ', 'g')),
            '\s+'
          ))[array_length(
            regexp_split_to_array(
              btrim(regexp_replace(trim(e.guardian_name), '\s+', ' ', 'g')),
              '\s+'
            ),
            1
          )],
          '[^a-z0-9]',
          '',
          'g'
        )
      ) = normalized_surname
    on conflict (school_id, parent_id, student_id) do nothing;
  end loop;
end;
$backfill$;
