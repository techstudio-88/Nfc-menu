create unique index if not exists workspace_access_one_pending_per_email
on public.workspace_access_requests(lower(email)) where status='pending';
