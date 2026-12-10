-- Read and suspend members through narrow permission-checked SECURITY DEFINER functions.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=current_user AND rolbypassrls) THEN
    RAISE EXCEPTION 'migration role must have BYPASSRLS to own member administration functions'
      USING ERRCODE='42501';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION nodaltra_list_members(
  p_tenant_id text,p_location_id text,p_user_id uuid,
  p_can_manage_tenant boolean DEFAULT false,p_limit integer DEFAULT 200
)
RETURNS TABLE(membership_id uuid,user_id uuid,email text,display_name text,status text,roles text[])
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog,public
SET row_security=off
AS $$
BEGIN
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 500 THEN
    RAISE EXCEPTION 'member page size must be between 1 and 500' USING ERRCODE='22023';
  END IF;
  IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_tenant_id
     OR current_setting('app.location_id',true) IS DISTINCT FROM p_location_id
     OR current_setting('app.user_id',true) IS DISTINCT FROM p_user_id::text THEN
    RAISE EXCEPTION 'member listing scope mismatch' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.nodaltra_memberships actor
    JOIN public.nodaltra_membership_role_bindings b USING(tenant_id,membership_id)
    JOIN public.nodaltra_role_permissions rp ON rp.tenant_id=b.tenant_id AND rp.role_id=b.role_id
    WHERE actor.tenant_id=p_tenant_id AND actor.user_id=p_user_id AND actor.status='active'
      AND rp.permission_code='team.manage'
      AND (b.scope_type='tenant' OR b.scope_id=p_location_id)
  ) THEN
    RAISE EXCEPTION 'team.manage permission required' USING ERRCODE='42501';
  END IF;
  IF p_can_manage_tenant AND NOT EXISTS (
    SELECT 1 FROM public.nodaltra_memberships actor
    JOIN public.nodaltra_membership_role_bindings b USING(tenant_id,membership_id)
    JOIN public.nodaltra_role_permissions rp ON rp.tenant_id=b.tenant_id AND rp.role_id=b.role_id
    WHERE actor.tenant_id=p_tenant_id AND actor.user_id=p_user_id AND actor.status='active'
      AND rp.permission_code='platform.organization.manage'
      AND (b.scope_type='tenant' OR b.scope_id=p_location_id)
  ) THEN
    RAISE EXCEPTION 'tenant-wide member visibility requires organization permission' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
    SELECT m.membership_id,m.user_id,m.email,m.display_name,m.status,
      COALESCE(roles.role_names,'{}'::text[])
    FROM public.nodaltra_memberships m
    LEFT JOIN LATERAL (
      SELECT array_agg(DISTINCT r.name ORDER BY r.name) AS role_names
      FROM public.nodaltra_membership_role_bindings b
      JOIN public.nodaltra_roles r ON r.tenant_id=b.tenant_id AND r.role_id=b.role_id
      WHERE b.tenant_id=m.tenant_id AND b.membership_id=m.membership_id
        AND (p_can_manage_tenant OR b.scope_type='tenant' OR b.scope_id=p_location_id)
    ) roles ON true
    WHERE m.tenant_id=p_tenant_id
      AND (p_can_manage_tenant OR EXISTS (
        SELECT 1 FROM public.nodaltra_membership_role_bindings b
        WHERE b.tenant_id=m.tenant_id AND b.membership_id=m.membership_id
          AND (b.scope_type='tenant' OR b.scope_id=p_location_id)
      ))
    ORDER BY m.email NULLS LAST,m.display_name,m.membership_id
    LIMIT p_limit;
END;
$$;

CREATE OR REPLACE FUNCTION nodaltra_suspend_member(
  p_tenant_id text,p_location_id text,p_actor_user_id uuid,p_membership_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=pg_catalog,public
SET row_security=off
AS $$
DECLARE target_user uuid; target_is_owner boolean; active_owners integer;
BEGIN
  IF current_setting('app.tenant_id',true) IS DISTINCT FROM p_tenant_id
     OR current_setting('app.location_id',true) IS DISTINCT FROM p_location_id
     OR current_setting('app.user_id',true) IS DISTINCT FROM p_actor_user_id::text THEN
    RAISE EXCEPTION 'member suspension scope mismatch' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.nodaltra_memberships actor
    JOIN public.nodaltra_membership_role_bindings b USING(tenant_id,membership_id)
    JOIN public.nodaltra_role_permissions rp ON rp.tenant_id=b.tenant_id AND rp.role_id=b.role_id
    WHERE actor.tenant_id=p_tenant_id AND actor.user_id=p_actor_user_id AND actor.status='active'
      AND rp.permission_code='platform.organization.manage'
      AND (b.scope_type='tenant' OR b.scope_id=p_location_id)
  ) THEN
    RAISE EXCEPTION 'organization management permission required' USING ERRCODE='42501';
  END IF;
  SELECT user_id INTO target_user
  FROM public.nodaltra_memberships
  WHERE tenant_id=p_tenant_id AND membership_id=p_membership_id AND status='active'
  FOR UPDATE;
  IF target_user IS NULL THEN
    RAISE EXCEPTION 'member not found or already suspended' USING ERRCODE='P0002';
  END IF;
  IF target_user=p_actor_user_id THEN
    RAISE EXCEPTION 'cannot suspend the current owner session' USING ERRCODE='42501';
  END IF;
  SELECT EXISTS(
    SELECT 1 FROM public.nodaltra_membership_role_bindings b
    JOIN public.nodaltra_role_permissions rp ON rp.tenant_id=b.tenant_id AND rp.role_id=b.role_id
    WHERE b.tenant_id=p_tenant_id AND b.membership_id=p_membership_id
      AND rp.permission_code='platform.organization.manage'
  ) INTO target_is_owner;
  IF target_is_owner THEN
    SELECT count(DISTINCT m.membership_id) INTO active_owners
    FROM public.nodaltra_memberships m
    JOIN public.nodaltra_membership_role_bindings b USING(tenant_id,membership_id)
    JOIN public.nodaltra_role_permissions rp ON rp.tenant_id=b.tenant_id AND rp.role_id=b.role_id
    WHERE m.tenant_id=p_tenant_id AND m.status='active'
      AND rp.permission_code='platform.organization.manage';
    IF active_owners <= 1 THEN
      RAISE EXCEPTION 'cannot suspend the last active organization owner' USING ERRCODE='23514';
    END IF;
  END IF;
  UPDATE public.nodaltra_memberships SET status='suspended'
  WHERE tenant_id=p_tenant_id AND membership_id=p_membership_id AND status='active';
  RETURN p_membership_id;
END;
$$;

REVOKE ALL ON FUNCTION nodaltra_list_members(text,text,uuid,boolean,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION nodaltra_suspend_member(text,text,uuid,uuid) FROM PUBLIC;
