-- Keep the manual-client marker in protected app metadata. User metadata can
-- be edited by the account owner and must not authorize activation requests.

update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('created_by_admin', true)
 where coalesce((raw_user_meta_data ->> 'created_by_admin')::boolean, false) = true
   and coalesce((raw_app_meta_data ->> 'created_by_admin')::boolean, false) = false;
