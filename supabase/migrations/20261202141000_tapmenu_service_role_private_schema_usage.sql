-- The trusted server-side service role must be able to invoke the private bootstrap function.
-- This does not grant schema usage to anon or expose the schema through PostgREST.
grant usage on schema tapmenu_private to service_role;
