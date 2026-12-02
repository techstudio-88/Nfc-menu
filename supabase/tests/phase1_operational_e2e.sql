-- Greenfield operational backend integration test.
-- Run in the Supabase SQL editor. All fixture data is rolled back.
begin;
do $$
declare
 u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); u3 uuid:=gen_random_uuid();
 u4 uuid:=gen_random_uuid(); u5 uuid:=gen_random_uuid(); u6 uuid:=gen_random_uuid();
 r1 uuid; r2 uuid; b1 uuid; t1 uuid; s1 uuid; c1 uuid; i1 uuid; trial_id uuid;
 result jsonb; again jsonb; tracking jsonb; assistance jsonb; assistance_again jsonb; ctx jsonb; action_result jsonb;
 token text; n integer;
begin
 select id into trial_id from public.subscription_plans where code='trial' and is_active;
 if trial_id is null then raise exception 'Active Trial plan is required'; end if;
 insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
 values
 (u1,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-owner-one@tapmenu.invalid','x',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"QA Owner"}'::jsonb,now(),now()),
 (u2,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-owner-two@tapmenu.invalid','x',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"QA Owner 2"}'::jsonb,now(),now()),
 (u3,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-kitchen@tapmenu.invalid','x',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"QA Kitchen"}'::jsonb,now(),now()),
 (u4,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-waiter@tapmenu.invalid','x',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"QA Waiter"}'::jsonb,now(),now()),
 (u5,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-cashier@tapmenu.invalid','x',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"QA Cashier"}'::jsonb,now(),now()),
 (u6,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','qa-disabled@tapmenu.invalid','x',now(),'{"provider":"email","providers":["email"]}'::jsonb,'{"display_name":"QA Disabled"}'::jsonb,now(),now());
 insert into public.restaurants(name,slug,status,primary_owner_user_id,plan_id)
 values('QA Restaurant One','qa-restaurant-one','active',u1,trial_id) returning id into r1;
 insert into public.restaurants(name,slug,status,primary_owner_user_id,plan_id)
 values('QA Restaurant Two','qa-restaurant-two','active',u2,trial_id) returning id into r2;
 insert into public.restaurant_members(restaurant_id,user_id,role)
 values(r1,u1,'owner'),(r2,u2,'owner'),(r1,u3,'kitchen'),(r1,u4,'waiter'),(r1,u5,'cashier'),(r1,u6,'waiter');
 insert into public.employees(restaurant_id,user_id,name,title)
 values(r1,u3,'QA Kitchen','kitchen'),(r1,u4,'QA Waiter','waiter'),(r1,u5,'QA Cashier','cashier'),(r1,u6,'QA Disabled','waiter');
 update public.profiles set disabled_at=now() where id=u6;
 insert into tapmenu_private.platform_admins(user_id,note) values(u6,'disabled-user regression fixture');
 if has_column_privilege('authenticated','public.restaurants','status','UPDATE')
   or has_column_privilege('authenticated','public.restaurants','plan_id','UPDATE')
   or has_column_privilege('authenticated','public.profiles','disabled_at','UPDATE')
   or has_column_privilege('authenticated','public.restaurant_members','role','UPDATE')
   or has_column_privilege('authenticated','public.employees','active','UPDATE')
   then raise exception 'A privileged column remains writable by authenticated users'; end if;
 if not has_column_privilege('authenticated','public.employees','on_duty','UPDATE')
   or not has_column_privilege('authenticated','public.restaurants','name','UPDATE')
   then raise exception 'A required safe column grant is missing'; end if;
 insert into public.subscriptions(restaurant_id,plan_id,status,current_period_end)
 values(r1,trial_id,'trialing',now()+interval '14 days'),(r2,trial_id,'trialing',now()+interval '14 days');
 insert into public.restaurant_settings(restaurant_id,currency,timezone,tax_rate_bps,service_charge_bps,fee_paise,payment_methods)
 values(r1,'INR','Asia/Kolkata',500,200,100,'{"cash":true,"upi":true,"card":false}'::jsonb),
       (r2,'INR','Asia/Kolkata',0,0,0,'{"cash":true,"upi":true,"card":false}'::jsonb);
 insert into public.branches(restaurant_id,name) values(r1,'Main') returning id into b1;
 begin
  insert into public.branches(restaurant_id,name) values(r1,'Second branch');
  raise exception 'Plan quota was not enforced by the database trigger';
 exception when others then
  if sqlerrm='Plan quota was not enforced by the database trigger' then raise; end if;
 end;
 insert into public.tables(restaurant_id,branch_id,code,label,seats) values(r1,b1,'T-01','Table 1',4) returning id into t1;
 insert into public.kitchen_stations(restaurant_id,name) values(r1,'Kitchen') returning id into s1;
 insert into public.menu_categories(restaurant_id,name,station_id) values(r1,'Food',s1) returning id into c1;
 insert into public.menu_items(restaurant_id,category_id,name,base_price_paise,station_id,available) values(r1,c1,'QA Dish',10000,s1,true) returning id into i1;
 insert into public.coupons(restaurant_id,code,kind,value,min_subtotal_paise,max_uses,active) values(r1,'TEST10','percent',1000,0,1,true);

 execute 'set local role anon';
 result:=public.place_guest_order('qa-restaurant-one','qa-order-key-0001',
  jsonb_build_array(jsonb_build_object('menu_item_id',i1,'quantity',2,'option_ids','[]'::jsonb)),
  'cash','T-01','en','QA guest order','TEST10');
 if result->>'status'<>'placed' then raise exception 'Guest order not placed: %',result; end if;
 if (result->>'subtotal_paise')::int<>20000 or (result->>'discount_paise')::int<>2000 or (result->>'total_paise')::int<>19360 then raise exception 'Unexpected coupon totals: %',result; end if;
 token:=result->>'public_token';
 again:=public.place_guest_order('qa-restaurant-one','qa-order-key-0001',
  jsonb_build_array(jsonb_build_object('menu_item_id',i1,'quantity',2,'option_ids','[]'::jsonb)),
  'cash','T-01','en','QA guest order','TEST10');
 if again->>'status'<>'existing' or again->>'order_id'<>result->>'order_id' then raise exception 'Idempotency failed: %',again; end if;
 tracking:=public.get_guest_order_status(token);
 if tracking is null or tracking->'order' is null then raise exception 'Guest tracking RPC failed'; end if;
 assistance:=public.create_public_assistance('qa-restaurant-one','T-01','','water','QA assistance');
 if not coalesce((assistance->>'ok')::boolean,false) then raise exception 'Assistance RPC failed: %',assistance; end if;
 assistance_again:=public.create_public_assistance('qa-restaurant-one','T-01','','water','Repeated QA assistance');
 if not coalesce((assistance_again->>'duplicate')::boolean,false)
   or assistance_again->>'id'<>assistance->>'id' then raise exception 'Assistance retry was not idempotent: %',assistance_again; end if;
 begin
  perform public.place_guest_order('qa-restaurant-one','qa-order-key-0002',
   jsonb_build_array(jsonb_build_object('menu_item_id',i1,'quantity',1,'option_ids','[]'::jsonb)),
   'cash','INVALID','en','invalid table',null);
  raise exception 'Invalid table was accepted';
 exception when others then if sqlerrm='Invalid table was accepted' then raise; end if; end;
 begin
  perform public.place_guest_order('qa-restaurant-one','qa-order-key-0003',
   jsonb_build_array(jsonb_build_object('menu_item_id',i1,'quantity',1,'option_ids','[]'::jsonb)),
   'card','T-01','en','disabled payment',null);
  raise exception 'Disabled payment was accepted';
 exception when others then if sqlerrm='Disabled payment was accepted' then raise; end if; end;
 execute 'reset role';

 -- A suspended restaurant is inaccessible even to its former active owner.
 update public.restaurants set status='suspended' where id=r2;
 -- Cross-tenant owner cannot read or transition another restaurant's order.
 perform set_config('request.jwt.claim.sub',u2::text,true);
 execute 'set local role authenticated';
 select count(*) into n from public.restaurants where id=r1;
 if n<>0 then raise exception 'Cross-tenant restaurant read leaked'; end if;
 select count(*) into n from public.restaurants where id=r2;
 if n<>0 then raise exception 'Suspended restaurant remained visible'; end if;
 begin
  insert into public.branches(restaurant_id,name) values(r2,'Suspended branch');
  raise exception 'Suspended restaurant accepted a write';
 exception when insufficient_privilege then null; end;
 begin
  perform public.staff_change_order_status((result->>'order_id')::uuid,'accepted','cross tenant');
  raise exception 'Cross-tenant order transition was accepted';
 exception when others then if sqlerrm='Cross-tenant order transition was accepted' then raise; end if; end;

 -- Waiter can only toggle their own duty flag, not employee identity or kitchen state.
 perform set_config('request.jwt.claim.sub',u4::text,true);
 update public.employees set on_duty=false where restaurant_id=r1 and user_id=u4;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Waiter could not update own duty status'; end if;
 update public.employees set on_duty=false where restaurant_id=r1 and user_id=u3;
 get diagnostics n=row_count;
 if n<>0 then raise exception 'Waiter changed another employee duty status'; end if;
 begin
  update public.employees set active=false where restaurant_id=r1 and user_id=u4;
  raise exception 'Waiter was able to change employee active state';
 exception when insufficient_privilege then null;
 end;
 begin
  update public.kitchen_order_items set status='ready' where order_id=(result->>'order_id')::uuid and station_id=s1;
  raise exception 'Waiter was able to update kitchen queue directly';
 exception when insufficient_privilege then null;
 end;
 begin
  perform public.staff_set_order_priority((result->>'order_id')::uuid,true);
  raise exception 'Waiter was able to set order priority';
 exception when others then if sqlerrm='Waiter was able to set order priority' then raise; end if; end;

 -- Kitchen role can operate its station and set order priority only through RPCs.
 perform set_config('request.jwt.claim.sub',u3::text,true);
 action_result:=public.staff_change_kitchen_status((result->>'order_id')::uuid,s1,'preparing');
 if not coalesce((action_result->>'ok')::boolean,false) then raise exception 'Kitchen status RPC failed'; end if;
 action_result:=public.staff_set_order_priority((result->>'order_id')::uuid,true);
 if not coalesce((action_result->>'ok')::boolean,false) then raise exception 'Kitchen priority action failed'; end if;

 -- Cashier can mark a payment paid; waiter cannot.
 perform set_config('request.jwt.claim.sub',u4::text,true);
 begin
  perform public.staff_mark_order_paid((result->>'order_id')::uuid);
  raise exception 'Waiter was able to mark payment paid';
 exception when others then if sqlerrm='Waiter was able to mark payment paid' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',u5::text,true);
 action_result:=public.staff_mark_order_paid((result->>'order_id')::uuid);
 if not coalesce((action_result->>'ok')::boolean,false) then raise exception 'Cashier payment action failed'; end if;

 -- AI summary persistence is tenant-scoped and available only to active staff.
 perform set_config('request.jwt.claim.sub',u2::text,true);
 begin
  perform public.staff_save_order_summary((result->>'order_id')::uuid,'cross tenant summary');
  raise exception 'Cross-tenant summary write was accepted';
 exception when others then if sqlerrm='Cross-tenant summary write was accepted' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',u4::text,true);
 action_result:=public.staff_save_order_summary((result->>'order_id')::uuid,'QA preparation summary');
 if not coalesce((action_result->>'ok')::boolean,false) then raise exception 'Staff summary RPC failed'; end if;

 -- Disabled users lose RLS membership access even if an old membership remains.
 perform set_config('request.jwt.claim.sub',u6::text,true);
 select count(*) into n from public.restaurants where id=r1;
 if n<>0 then raise exception 'Disabled user retained tenant access'; end if;
 if tapmenu_private.is_platform_admin() then raise exception 'Disabled platform admin retained privileges'; end if;

 -- Active owner still resolves tenant context and can update only safe settings fields.
 perform set_config('request.jwt.claim.sub',u1::text,true);
 ctx:=public.get_my_tapmenu_context();
 if ctx->>'user_id'<>u1::text then raise exception 'Tenant context failed: %',ctx; end if;
 update public.restaurants set tagline='QA tagline' where id=r1;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Owner could not update safe restaurant branding'; end if;
 update public.restaurant_settings set tax_rate_bps=600 where restaurant_id=r1;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Owner could not update allowed restaurant settings'; end if;
 begin
  update public.restaurants set status='suspended' where id=r1;
  raise exception 'Owner was able to change restaurant status';
 exception when insufficient_privilege then null; end;
 select used_count into n from public.coupons where restaurant_id=r1 and code='TEST10';
 if n<>1 then raise exception 'Coupon use count should be one, got %',n; end if;

 -- Expiry removes owner workspace access and public menu publication.
 execute 'reset role';
 update public.subscriptions set current_period_end=now()-interval '1 minute' where restaurant_id=r1;
 if tapmenu_private.restaurant_subscription_active(r1) then
   raise exception 'Expired subscription still passes the active-subscription guard';
 end if;
 execute 'set local role authenticated';
 perform set_config('request.jwt.claim.sub',u1::text,true);
 ctx:=public.get_my_tapmenu_context();
 if jsonb_array_length(coalesce(ctx->'memberships','[]'::jsonb))<>0 then
   raise exception 'Expired owner retained a restaurant membership context';
 end if;
 if public.get_public_menu('qa-restaurant-one') is not null then
   raise exception 'Expired restaurant public menu remained published';
 end if;
end $$;
rollback;
