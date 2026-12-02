insert into public.subscription_plans(code,name,description,price_paise,billing_interval,limits,features,is_active)
values(
 'trial','Trial','14-day evaluation plan',0,'monthly',
 '{"maxTables":10,"maxBranches":1,"maxEmployees":5,"maxMenuItems":50}'::jsonb,
 '["digital_menu","qr_nfc","kitchen_display","guest_order_tracking","counter_pos"]'::jsonb,
 true
)
on conflict(code) do update set
 name=excluded.name,description=excluded.description,price_paise=excluded.price_paise,
 billing_interval=excluded.billing_interval,limits=excluded.limits,features=excluded.features,is_active=excluded.is_active;
