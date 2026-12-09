alter table public.school_classes
  add column if not exists class_level_id bigint;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'school_class_level_school_fk'
      and conrelid = 'public.school_classes'::regclass
  ) then
    alter table public.school_classes
      add constraint school_class_level_school_fk
      foreign key (class_level_id, school_id)
      references public.school_class_levels (id, school_id);
  end if;
end
$$;

with named_class_levels as (
  select school_class.id, school_class.school_id,
    min(class_level.id) as class_level_id
  from public.school_classes school_class
  join public.school_class_levels class_level
    on class_level.school_id = school_class.school_id
    and regexp_replace(lower(trim(school_class.name)), '[^a-z0-9]', '', 'g')
      in (
        regexp_replace(lower(trim(class_level.name)), '[^a-z0-9]', '', 'g'),
        regexp_replace(lower(trim(coalesce(class_level.nickname, ''))), '[^a-z0-9]', '', 'g')
      )
  where school_class.class_level_id is null
  group by school_class.id, school_class.school_id
  having count(distinct class_level.id) = 1
)
update public.school_classes school_class
set class_level_id = named_class_levels.class_level_id
from named_class_levels
where school_class.id = named_class_levels.id
  and school_class.school_id = named_class_levels.school_id;

with consistent_roster_levels as (
  select roster.school_id, roster.class_id, min(student.class_level_id) as class_level_id
  from public.school_class_students roster
  join public.enrollments student
    on student.id = roster.student_id
    and student.school_id = roster.school_id
    and student.role = 'student'
  where student.class_level_id is not null
  group by roster.school_id, roster.class_id
  having count(distinct student.class_level_id) = 1
)
update public.school_classes school_class
set class_level_id = roster_level.class_level_id
from consistent_roster_levels roster_level
where school_class.id = roster_level.class_id
  and school_class.school_id = roster_level.school_id
  and school_class.class_level_id is null;

update public.enrollments student
set class_level_id = school_class.class_level_id
from public.school_classes school_class
where student.school_id = school_class.school_id
  and student.class_id = school_class.id
  and student.role = 'student'
  and student.class_level_id is null
  and school_class.class_level_id is not null;

create index if not exists school_classes_by_level_year
  on public.school_classes (school_id, academic_year_id, class_level_id);

create or replace function public.sync_enrollment_class_level_from_school_class()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  assigned_class_level_id bigint;
begin
  if new.class_id is null then
    return new;
  end if;

  select class_level_id
  into assigned_class_level_id
  from public.school_classes
  where id = new.class_id
    and school_id = new.school_id;

  if assigned_class_level_id is not null then
    new.class_level_id := assigned_class_level_id;
  end if;
  return new;
end;
$$;

drop trigger if exists enrollments_sync_class_level on public.enrollments;
create trigger enrollments_sync_class_level
before insert or update of class_id on public.enrollments
for each row
execute function public.sync_enrollment_class_level_from_school_class();

create or replace function public.sync_school_class_level_to_enrollments()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.class_level_id is distinct from old.class_level_id
    and new.class_level_id is not null then
    update public.enrollments
    set class_level_id = new.class_level_id,
        updated_at = now()
    where school_id = new.school_id
      and class_id = new.id
      and role = 'student';
  end if;
  return new;
end;
$$;

drop trigger if exists school_classes_sync_class_level on public.school_classes;
create trigger school_classes_sync_class_level
after update of class_level_id on public.school_classes
for each row
execute function public.sync_school_class_level_to_enrollments();

create or replace function public.copy_school_sss_curriculum_preset(
  target_school_id bigint,
  source_class_level_id bigint
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  source_code text;
  target_level record;
  source_subject record;
  source_pathway record;
  target_pathway_id bigint;
  copied_level_count integer := 0;
begin
  select code into source_code
  from public.school_class_levels
  where id = source_class_level_id
    and school_id = target_school_id;

  if source_code is null or left(source_code, 4) <> 'sss_' then
    raise exception 'Choose an SSS class level as the source curriculum preset.'
      using errcode = '22023';
  end if;

  for target_level in
    select id
    from public.school_class_levels
    where school_id = target_school_id
      and left(code, 4) = 'sss_'
      and id <> source_class_level_id
  loop
    update public.school_subject_options
    set is_active = false,
        is_compulsory = false
    where school_id = target_school_id
      and class_level_id = target_level.id;

    update public.school_subject_pathways
    set is_active = false,
        updated_at = now()
    where school_id = target_school_id
      and class_level_id = target_level.id;

    update public.student_subject_requests
    set is_current = false
    where school_id = target_school_id
      and class_level_id = target_level.id
      and is_current;

    for source_subject in
      select name, is_compulsory, is_active
      from public.school_subject_options
      where school_id = target_school_id
        and class_level_id = source_class_level_id
    loop
      insert into public.school_subject_options (
        school_id, class_level_id, name, is_compulsory, is_active
      )
      values (
        target_school_id, target_level.id, source_subject.name,
        source_subject.is_compulsory, source_subject.is_active
      )
      on conflict (school_id, class_level_id, name)
      do update set
        is_compulsory = excluded.is_compulsory,
        is_active = excluded.is_active;
    end loop;

    for source_pathway in
      select id, name, description, minimum_subjects,
        maximum_subjects, is_active
      from public.school_subject_pathways
      where school_id = target_school_id
        and class_level_id = source_class_level_id
    loop
      select id into target_pathway_id
      from public.school_subject_pathways
      where school_id = target_school_id
        and class_level_id = target_level.id
        and lower(name) = lower(source_pathway.name);

      if target_pathway_id is null then
        insert into public.school_subject_pathways (
          school_id, class_level_id, name, description,
          minimum_subjects, maximum_subjects, is_active
        )
        values (
          target_school_id, target_level.id, source_pathway.name,
          source_pathway.description, source_pathway.minimum_subjects,
          source_pathway.maximum_subjects, source_pathway.is_active
        )
        returning id into target_pathway_id;
      else
        update public.school_subject_pathways
        set name = source_pathway.name,
            description = source_pathway.description,
            minimum_subjects = source_pathway.minimum_subjects,
            maximum_subjects = source_pathway.maximum_subjects,
            is_active = source_pathway.is_active,
            updated_at = now()
        where id = target_pathway_id;
      end if;

      delete from public.school_subject_pathway_subjects
      where school_id = target_school_id
        and pathway_id = target_pathway_id;

      insert into public.school_subject_pathway_subjects (
        school_id, class_level_id, pathway_id, subject_id, is_compulsory
      )
      select target_school_id, target_level.id, target_pathway_id,
        target_subject.id, source_pathway_subject.is_compulsory
      from public.school_subject_pathway_subjects source_pathway_subject
      join public.school_subject_options source_subject
        on source_subject.id = source_pathway_subject.subject_id
        and source_subject.school_id = source_pathway_subject.school_id
        and source_subject.class_level_id = source_pathway_subject.class_level_id
      join public.school_subject_options target_subject
        on target_subject.school_id = target_school_id
        and target_subject.class_level_id = target_level.id
        and target_subject.name = source_subject.name
      where source_pathway_subject.school_id = target_school_id
        and source_pathway_subject.class_level_id = source_class_level_id
        and source_pathway_subject.pathway_id = source_pathway.id;

      target_pathway_id := null;
    end loop;

    copied_level_count := copied_level_count + 1;
  end loop;

  return copied_level_count;
end;
$$;

create or replace function public.promote_school_students(
  target_school_id bigint,
  source_year_id bigint,
  target_year_id bigint,
  promotion_assignments jsonb
)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  assignment jsonb;
  source_class_id bigint;
  target_class_id bigint;
  selected_student_ids bigint[];
  source_class_level_id bigint;
  target_class_level_id bigint;
  source_sort_order integer;
  next_class_level_id bigint;
  student_count integer;
  updated_count integer := 0;
  source_year_start date;
  target_year_start date;
  target_is_current boolean;
begin
  if promotion_assignments is null
    or jsonb_typeof(promotion_assignments) <> 'array'
    or jsonb_array_length(promotion_assignments) > 200 then
    raise exception 'Provide a valid promotion review with no more than 200 class mappings.'
      using errcode = '22023';
  end if;

  select starts_on
  into source_year_start
  from public.academic_years
  where id = source_year_id
    and school_id = target_school_id
    and not is_current
  for update;
  if not found then
    raise exception 'The source academic year must be a previous school year.'
      using errcode = '22023';
  end if;

  select starts_on, is_current
  into target_year_start, target_is_current
  from public.academic_years
  where id = target_year_id
    and school_id = target_school_id
  for update;
  if not found or not target_is_current or target_year_id = source_year_id
    or target_year_start <= source_year_start then
    raise exception 'Choose the current academic year as the later promotion destination.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(promotion_assignments) item
    where jsonb_typeof(item->'studentIds') is distinct from 'array'
      or (
        jsonb_typeof(item->'sourceClassId') is distinct from 'number'
        and jsonb_typeof(item->'sourceClassId') is distinct from 'string'
      )
      or (
        jsonb_typeof(item->'targetClassId') is distinct from 'number'
        and jsonb_typeof(item->'targetClassId') is distinct from 'string'
      )
  ) then
    raise exception 'Every promotion mapping must include valid class IDs and student IDs.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(promotion_assignments) item
    group by (item->>'sourceClassId')::bigint
    having count(*) > 1
  ) then
    raise exception 'Each source class can only be mapped once.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(promotion_assignments) item
    cross join lateral jsonb_array_elements_text(item->'studentIds') student_id
    group by student_id.value::bigint
    having count(*) > 1
  ) then
    raise exception 'A student can only be included once in a promotion review.'
      using errcode = '22023';
  end if;

  for assignment in
    select value from jsonb_array_elements(promotion_assignments)
  loop
    source_class_id := (assignment->>'sourceClassId')::bigint;
    target_class_id := (assignment->>'targetClassId')::bigint;
    select coalesce(array_agg(value::bigint), '{}'::bigint[])
    into selected_student_ids
    from jsonb_array_elements_text(assignment->'studentIds');

    select source_class.class_level_id, source_level.sort_order
    into source_class_level_id, source_sort_order
    from public.school_classes source_class
    join public.school_class_levels source_level
      on source_level.id = source_class.class_level_id
      and source_level.school_id = source_class.school_id
    where source_class.id = source_class_id
      and source_class.school_id = target_school_id
      and source_class.academic_year_id = source_year_id;
    if not found then
      raise exception 'A source class is missing its class level or does not belong to the source year.'
        using errcode = '22023';
    end if;

    select id into next_class_level_id
    from public.school_class_levels
    where school_id = target_school_id
      and is_active
      and sort_order > source_sort_order
    order by sort_order
    limit 1;
    if next_class_level_id is null then
      raise exception 'A final class level has no configured next level and cannot be promoted automatically.'
        using errcode = '22023';
    end if;

    select class_level_id
    into target_class_level_id
    from public.school_classes
    where id = target_class_id
      and school_id = target_school_id
      and academic_year_id = target_year_id;
    if not found
      or target_class_level_id is distinct from next_class_level_id then
      raise exception 'The destination class must be in the next class level for every mapped section.'
        using errcode = '22023';
    end if;

    select count(*) into student_count
    from unnest(selected_student_ids) selected(student_id)
    join public.school_class_students roster
      on roster.school_id = target_school_id
      and roster.class_id = source_class_id
      and roster.student_id = selected.student_id
      and roster.is_active
    join public.enrollments student
      on student.id = roster.student_id
      and student.school_id = target_school_id
      and student.role = 'student'
      and student.status = 'Active'
      and student.class_level_id = source_class_level_id;
    if student_count <> cardinality(selected_student_ids) then
      raise exception 'Every selected student must be active in the source class and class level.'
        using errcode = '22023';
    end if;

    if cardinality(selected_student_ids) = 0 then
      continue;
    end if;

    update public.school_class_students
    set is_active = false
    where school_id = target_school_id
      and class_id = source_class_id
      and student_id = any(selected_student_ids)
      and is_active;

    update public.school_class_students roster
    set is_active = false
    from public.school_classes other_class
    where roster.school_id = target_school_id
      and roster.student_id = any(selected_student_ids)
      and roster.class_id = other_class.id
      and other_class.school_id = target_school_id
      and other_class.academic_year_id = target_year_id
      and roster.class_id <> target_class_id
      and roster.is_active;

    insert into public.school_class_students (
      school_id, class_id, student_id, is_active
    )
    select target_school_id, target_class_id, selected.student_id, true
    from unnest(selected_student_ids) as selected(student_id)
    on conflict (school_id, class_id, student_id)
    do update set is_active = true;

    update public.enrollments student
    set class_id = target_class_id,
        class_level_id = target_class_level_id,
        designation = target_class.name,
        updated_at = now()
    from public.school_classes target_class
    where target_class.id = target_class_id
      and target_class.school_id = target_school_id
      and student.school_id = target_school_id
      and student.role = 'student'
      and student.id = any(selected_student_ids);
    get diagnostics student_count = row_count;
    updated_count := updated_count + student_count;

    update public.student_subject_requests
    set is_current = false
    where school_id = target_school_id
      and student_id = any(selected_student_ids)
      and is_current;
  end loop;

  return updated_count;
end;
$$;

revoke all on function public.promote_school_students(bigint, bigint, bigint, jsonb)
  from public, anon, authenticated;
grant execute on function public.promote_school_students(bigint, bigint, bigint, jsonb)
  to service_role;
revoke all on function public.copy_school_sss_curriculum_preset(bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.copy_school_sss_curriculum_preset(bigint, bigint)
  to service_role;
