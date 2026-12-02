-- ==============================================================================
-- Migration: 20261101000000_logic_flow_fixes.sql
-- Purpose:
--   1. B-C2: Allow manager-approved shift swaps on locked ('approved'/'pending')
--      schedule weeks via transaction-local GUC app.approved_swap_write.
--   2. B-C1 & B-H2: Prevent cross-day shift swaps from silently stealing/overwriting
--      an active shift on the opposite day, and block swaps on unconfirmed (:reg) cells.
--   3. C-C2: Allow employees to insert monthly attendance confirmations
--      (shift='XAC_NHAN_CONG', status='confirmed', date='YYYY-MM') in feedbacks RLS.
--   4. A-H2: Enforce full multi-store scope & manager hierarchy in
--      admin_reset_employee_password_flag(p_emp_id).
-- ==============================================================================

BEGIN;

-- Helper: true iff a JSONB schedule cell represents a confirmed active work shift (not blank, not OFF, not unconfirmed registration).
CREATE OR REPLACE FUNCTION public.is_confirmed_work_shift_cell(p_cell jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public,pg_temp AS $$
DECLARE code text; is_conf boolean := true;
BEGIN
  IF p_cell IS NULL OR jsonb_typeof(p_cell) = 'null' THEN
    RETURN false;
  END IF;
  IF jsonb_typeof(p_cell) = 'object' THEN
    code := btrim(coalesce(p_cell->>'shift', ''));
    IF p_cell ? 'confirmed' THEN
      is_conf := coalesce((p_cell->>'confirmed')::boolean, true);
    ELSIF p_cell ? 'isConfirmed' THEN
      is_conf := coalesce((p_cell->>'isConfirmed')::boolean, true);
    ELSIF coalesce((p_cell->>'registered')::boolean, false)
       OR coalesce((p_cell->>'isRegistered')::boolean, false)
       OR coalesce(p_cell->>'status', '') = 'registered' THEN
      is_conf := false;
    END IF;
  ELSIF jsonb_typeof(p_cell) = 'string' THEN
    code := btrim(split_part(p_cell#>>'{}', '_', 1));
    IF code ~ '(^\?|:reg$|:draft$)' THEN
      is_conf := false;
      code := regexp_replace(regexp_replace(code, '^\?', ''), ':(reg|draft)$', '');
    END IF;
  ELSE
    RETURN false;
  END IF;

  IF NOT is_conf OR code IN ('', '0') OR lower(code) = 'off' THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$$;

-- 1. B-C2: Permit schedule updates triggered inside guard_swap_transition() on approved weeks.
CREATE OR REPLACE FUNCTION public.guard_schedule_lock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE row_emp text; row_week text; row_shifts jsonb; old_shifts jsonb:='{}'; home_dept text; target text;
  swap_bypass boolean := coalesce(current_setting('app.approved_swap_write', true), '') = 'on';
BEGIN
  IF TG_OP='DELETE' THEN row_emp:=OLD.emp_id; row_week:=OLD.week_date; row_shifts:=OLD.shifts;
  ELSE row_emp:=NEW.emp_id; row_week:=NEW.week_date; row_shifts:=NEW.shifts; END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW.emp_id IS DISTINCT FROM OLD.emp_id OR NEW.week_date IS DISTINCT FROM OLD.week_date THEN
      RAISE EXCEPTION 'SCHEDULE_ID_IMMUTABLE';
    END IF;
    old_shifts:=OLD.shifts;
  END IF;
  SELECT dept INTO home_dept FROM public.employees WHERE id=row_emp;
  FOR target IN
    SELECT trim(d) FROM unnest(string_to_array(home_dept,',')) d
    UNION
    SELECT CASE WHEN jsonb_typeof(value)='object' THEN value->>'covering_store'
      WHEN jsonb_typeof(value)='string' AND value#>>'{}' LIKE '%\_%' ESCAPE '\'
        THEN split_part(value#>>'{}','_',2) END
    FROM (SELECT value FROM jsonb_each(row_shifts) UNION ALL SELECT value FROM jsonb_each(old_shifts)) cells
    ORDER BY 1
  LOOP
    IF target IS NULL OR target='' THEN CONTINUE; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('week:'||target||':'||row_week,0));
    IF NOT (swap_bypass AND TG_OP='UPDATE') AND NOT public.is_week_editable(target,row_week) THEN
      RAISE EXCEPTION 'WEEK_LOCKED';
    END IF;
  END LOOP;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

-- 2. B-C1, B-C2, B-H2: Safe cross-day swap validation + approved-week write unlock.
CREATE OR REPLACE FUNCTION public.guard_swap_transition() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE s public.shift_swaps%ROWTYPE; a jsonb; b jsonb; a_new jsonb; b_new jsonb;
  av integer; bv integer; employee_id text;
  a_vacated jsonb; b_vacated jsonb;
BEGIN
  IF NEW.from_emp_id<>OLD.from_emp_id OR NEW.to_emp_id<>OLD.to_emp_id OR NEW.week_date<>OLD.week_date
    OR NEW.store<>OLD.store OR NEW.from_day<>OLD.from_day OR NEW.to_day<>OLD.to_day
    OR NEW.from_shift<>OLD.from_shift OR NEW.to_shift<>OLD.to_shift THEN RAISE EXCEPTION 'SWAP_IMMUTABLE'; END IF;
  IF NEW.status=OLD.status THEN RETURN NEW; END IF;
  IF OLD.status IN ('approved','rejected','cancelled') THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  IF NEW.status='approved' AND NOT public.can_manage_store(OLD.store) AND current_user <> 'service_role' THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
  IF NEW.status='rejected' AND NOT public.can_manage_store(OLD.store)
    AND NOT (OLD.status='pending_partner' AND OLD.to_emp_id=public.current_emp_id()) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
  IF NEW.status='approved' AND OLD.status<>'pending_manager' THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;
  IF NEW.status='pending_manager' AND (OLD.status<>'pending_partner' OR NOT (OLD.to_emp_id=public.current_emp_id() OR public.can_manage_store(OLD.store))) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
  IF NEW.status='cancelled' AND NOT (OLD.from_emp_id=public.current_emp_id() OR public.can_manage_store(OLD.store)) THEN RAISE EXCEPTION 'PERMISSION_DENIED'; END IF;
  IF NEW.status NOT IN ('approved','rejected','cancelled','pending_manager') THEN RAISE EXCEPTION 'INVALID_TRANSITION'; END IF;

  IF NEW.status='approved' THEN
    s:=OLD;
    IF s.status<>'pending_manager' OR s.from_emp_id=s.to_emp_id THEN RAISE EXCEPTION 'INVALID_SWAP_STATUS'; END IF;
    IF s.from_day NOT IN ('T2','T3','T4','T5','T6','T7','CN') OR s.to_day NOT IN ('T2','T3','T4','T5','T6','T7','CN') THEN
      RAISE EXCEPTION 'INVALID_DAY';
    END IF;
    FOR employee_id IN SELECT unnest(ARRAY[s.from_emp_id,s.to_emp_id]) ORDER BY 1 LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(s.week_date||':'||employee_id,0));
    END LOOP;
    SELECT shifts,version INTO a,av FROM public.schedules WHERE week_date=s.week_date AND emp_id=s.from_emp_id FOR UPDATE;
    SELECT shifts,version INTO b,bv FROM public.schedules WHERE week_date=s.week_date AND emp_id=s.to_emp_id FOR UPDATE;
    IF a IS NULL OR b IS NULL THEN RAISE EXCEPTION 'SCHEDULE_NOT_FOUND'; END IF;

    -- Both swapped cells must still be confirmed active shifts matching the swap request.
    IF NOT public.is_confirmed_work_shift_cell(a->s.from_day)
       OR NOT public.is_confirmed_work_shift_cell(b->s.to_day)
       OR lower(split_part(coalesce(a->s.from_day->>'shift',a->>s.from_day,''),'_',1))<>lower(s.from_shift)
       OR lower(split_part(coalesce(b->s.to_day->>'shift',b->>s.to_day,''),'_',1))<>lower(s.to_shift) THEN
      RAISE EXCEPTION 'CONFLICT: requested shifts changed or unconfirmed' USING ERRCODE='40001';
    END IF;

    IF s.from_day = s.to_day THEN
      a_new := jsonb_set(a, ARRAY[s.from_day], coalesce(b->s.to_day, '""'::jsonb), true);
      b_new := jsonb_set(b, ARRAY[s.to_day], coalesce(a->s.from_day, '""'::jsonb), true);
    ELSE
      -- Cross-day swap requires both parties to be free (blank/OFF) on the day they receive a shift.
      IF public.is_confirmed_work_shift_cell(a->s.to_day) OR public.is_confirmed_work_shift_cell(b->s.from_day) THEN
        RAISE EXCEPTION 'CONFLICT: opposite day already has an active shift' USING ERRCODE='40001';
      END IF;
      a_vacated := CASE WHEN lower(btrim(coalesce(b->s.from_day->>'shift', b->>s.from_day, ''))) = 'off' THEN '"off"'::jsonb ELSE '""'::jsonb END;
      b_vacated := CASE WHEN lower(btrim(coalesce(a->s.to_day->>'shift', a->>s.to_day, ''))) = 'off' THEN '"off"'::jsonb ELSE '""'::jsonb END;
      a_new := jsonb_set(jsonb_set(a, ARRAY[s.from_day], a_vacated, true), ARRAY[s.to_day], coalesce(b->s.to_day, '""'::jsonb), true);
      b_new := jsonb_set(jsonb_set(b, ARRAY[s.to_day], b_vacated, true), ARRAY[s.from_day], coalesce(a->s.from_day, '""'::jsonb), true);
    END IF;

    PERFORM set_config('app.approved_swap_write', 'on', true);
    BEGIN
      PERFORM public.save_employee_schedule(s.week_date,s.from_emp_id,a_new,av);
      PERFORM public.save_employee_schedule(s.week_date,s.to_emp_id,b_new,bv);
      PERFORM set_config('app.approved_swap_write', 'off', true);
    EXCEPTION WHEN OTHERS THEN
      PERFORM set_config('app.approved_swap_write', 'off', true);
      RAISE;
    END;
    NEW.resolved_at:=now();
  END IF;
  RETURN NEW;
END;
$$;

-- 3. C-C2: Allow employees to insert monthly attendance confirmations (XAC_NHAN_CONG) as 'confirmed'.
DROP POLICY IF EXISTS stability_allow_insert ON public.feedbacks;
CREATE POLICY stability_allow_insert ON public.feedbacks FOR INSERT TO authenticated
  WITH CHECK (
    public.current_emp_id() IS NOT NULL AND (
      public.can_manage_store(dept) OR (
        emp_id = public.current_emp_id()
        AND public.dept_in_scope(dept)
        AND (
          status = 'pending'
          OR (status = 'confirmed' AND shift = 'XAC_NHAN_CONG' AND date ~ '^\d{4}-\d{2}$')
        )
      )
    )
  );

DROP POLICY IF EXISTS stability_bound_insert ON public.feedbacks;
CREATE POLICY stability_bound_insert ON public.feedbacks AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    public.current_emp_id() IS NOT NULL AND (
      public.can_manage_store(dept) OR (
        emp_id = public.current_emp_id()
        AND public.dept_in_scope(dept)
        AND (
          status = 'pending'
          OR (status = 'confirmed' AND shift = 'XAC_NHAN_CONG' AND date ~ '^\d{4}-\d{2}$')
        )
      )
    )
  );

DROP POLICY IF EXISTS stability_feedback_initial_status ON public.feedbacks;
CREATE POLICY stability_feedback_initial_status ON public.feedbacks AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    status = 'pending'
    OR (
      status = 'confirmed'
      AND shift = 'XAC_NHAN_CONG'
      AND emp_id = public.current_emp_id()
      AND date ~ '^\d{4}-\d{2}$'
    )
  );

-- 4. A-H2: Enforce full store scope & manager hierarchy on password reset flag RPC.
CREATE OR REPLACE FUNCTION public.admin_reset_employee_password_flag(p_emp_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE target_emp public.employees%ROWTYPE;
BEGIN
  SELECT * INTO target_emp FROM public.employees WHERE id=p_emp_id;
  IF target_emp.id IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_NOT_FOUND'; END IF;
  IF NOT public.is_admin() THEN
    IF public.employee_is_manager(target_emp.role, target_emp.type, target_emp.job_title)
       AND NOT public.has_role('AREA_MANAGER') THEN
      RAISE EXCEPTION 'PERMISSION_DENIED';
    END IF;
    IF nullif(trim(coalesce(target_emp.dept, '')), '') IS NULL OR EXISTS (
      SELECT 1 FROM unnest(string_to_array(target_emp.dept, ',')) d
      WHERE trim(d) <> '' AND NOT public.can_manage_store(trim(d))
    ) THEN
      RAISE EXCEPTION 'PERMISSION_DENIED';
    END IF;
  END IF;
  UPDATE public.employees SET password_changed_at=NULL WHERE id=p_emp_id;
  UPDATE public.app_profiles SET credential_set_at=NULL WHERE emp_id=p_emp_id;
END;
$$;

REVOKE ALL ON FUNCTION public.is_confirmed_work_shift_cell(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_confirmed_work_shift_cell(jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_reset_employee_password_flag(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_employee_password_flag(text) TO authenticated;

COMMIT;
