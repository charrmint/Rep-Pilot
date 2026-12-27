-- The owner can read past RLS so the probe can check the shared catalog without a user session.
create function public.heartbeat_has_shared_exercise()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.exercises
    where user_id is null
  );
$$;

-- The publishable key calls as anon. It can execute the probe without reading table rows directly.
revoke all on function public.heartbeat_has_shared_exercise() from public, anon, authenticated, service_role;
grant execute on function public.heartbeat_has_shared_exercise() to anon;
