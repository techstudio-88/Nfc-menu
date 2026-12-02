-- Keep restaurant assets private; public menu delivery is mediated by scoped
-- storage policies and short-lived signed URLs from the asset route.
update storage.buckets
set public = false, file_size_limit = 26214400
where id = 'tapmenu-assets';
