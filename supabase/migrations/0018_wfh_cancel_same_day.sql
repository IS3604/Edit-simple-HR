-- 0018: employees can cancel an approved WFH on the same day (full refund). Leave still only before it starts.
create or replace function public.cancel_request(p_id uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare
  r        public.leave_requests;
  b        public.leave_balances;
  g        public.special_grants;
  v_today  date := public.today_local();
  v_refund numeric := 0;
  v_left   numeric;
  v_take   numeric;
  v_claw   numeric := 0;
  v_ok     boolean;
begin
  select * into r from public.leave_requests where id = p_id for update;
  if not found or (r.employee_id is distinct from public.my_employee_id() and not public.is_superadmin()) then
    raise exception 'Request not found' using errcode = 'P0001';
  end if;
  if r.status not in ('pending', 'approved') then
    raise exception 'This request is already %', r.status using errcode = 'P0001';
  end if;
  -- WFH can be cancelled on the day itself (e.g. coming to office after all); leave only before it starts.
  if r.status = 'approved' and (r.start_date < v_today or (r.start_date = v_today and r.leave_type::text <> 'wfh')) then
    raise exception '% that has already started can''t be cancelled',
      case when r.leave_type::text = 'wfh' then 'WFH' else 'Leave' end using errcode = 'P0001';
  end if;

  if r.status = 'approved' and r.leave_type::text <> 'unpaid' then
    select * into b from public.leave_balances where employee_id = r.employee_id for update;
    select coalesce(-sum(amount), 0) into v_refund from public.leave_transactions
     where request_id = r.id and kind = 'debit';
    v_ok := case r.leave_type::text
              when 'casual' then b.casual_year is null or b.casual_year = extract(year from r.start_date)::int
              when 'earned' then true
              else b.wfh_month = date_trunc('month', r.start_date)::date
            end;
    if v_refund > 0 and v_ok then
      perform public._post_txn(r.employee_id, r.leave_type, 'adjustment', v_refund, null, r.id, null,
        'Refund: approved leave cancelled', auth.uid());
      -- Revoked grants whose days were booked on leave: take them back from the refund.
      v_left := v_refund;
      for g in select * from public.special_grants
                where employee_id = r.employee_id and leave_type = r.leave_type and revoke_owed > 0
                order by revoked_at for update loop
        exit when v_left <= 0;
        select * into b from public.leave_balances where employee_id = r.employee_id;
        if not public._grant_period_open(g, b) then continue; end if;
        v_take := least(g.revoke_owed, v_left);
        perform public._post_txn(r.employee_id, r.leave_type, 'adjustment', -v_take, null, null, g.id,
          format('Revoked grant: %s day(s) taken back from the refund', trim_scale(v_take)), auth.uid());
        update public.special_grants
           set revoke_owed = revoke_owed - v_take, revoked_days = coalesce(revoked_days, 0) + v_take
         where id = g.id;
        v_left := v_left - v_take;
        v_claw := v_claw + v_take;
      end loop;
    else
      v_refund := 0;
    end if;
  end if;

  update public.leave_requests
     set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now()
   where id = p_id;

  return json_build_object('refunded', v_refund - v_claw, 'clawed_back', v_claw, 'was', r.status);
end $$;

-- ---------- Overviews ----------------------------------------------------
create or replace view public.leave_overview with (security_invoker = true) as
select
  e.id as employee_id, e.full_name, e.employee_code, e.email, e.department, e.category, e.status,
  a.casual_per_month, a.earned_per_month, a.wfh_per_month,
  b.casual,
  b.earned,
  case when b.wfh_month = date_trunc('month', public.today_local())::date then b.wfh else 0 end as wfh,
  coalesce(p.casual, 0) as pending_casual,
  coalesce(p.earned, 0) as pending_earned,
  coalesce(p.wfh, 0)    as pending_wfh,
  coalesce(p.unpaid, 0) as pending_unpaid,
  coalesce(u.month, 0)  as unpaid_month,
  coalesce(u.year, 0)   as unpaid_year
from public.employees e
join public.leave_allocations a on a.employee_id = e.id
join public.leave_balances    b on b.employee_id = e.id
left join lateral (
  select sum(days) filter (where leave_type = 'casual') as casual,
         sum(days) filter (where leave_type = 'earned') as earned,
         sum(days) filter (where leave_type = 'wfh'
                             and start_date >= date_trunc('month', public.today_local())::date) as wfh,
         sum(days) filter (where leave_type::text = 'unpaid') as unpaid
  from public.leave_requests r
  where r.employee_id = e.id and r.status = 'pending'
) p on true
left join lateral (
  select sum(days) filter (where date_trunc('month', start_date) = date_trunc('month', public.today_local())) as month,
         sum(days) filter (where extract(year from start_date) = extract(year from public.today_local())) as year
  from public.leave_requests r
  where r.employee_id = e.id and r.status = 'approved' and r.leave_type::text = 'unpaid'
) u on true;

create or replace function public.hr_overview()
returns json
language plpgsql stable security definer set search_path = public as $$
declare v_today date := public.today_local();
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return json_build_object(
    'total',          (select count(*) from employees where status = 'active'),
    'permanent_wfh',  (select count(*) from employees where status = 'active' and category = 'permanent_wfh'),
    'office',         (select count(*) from employees where status = 'active' and category <> 'permanent_wfh'),
    'hybrid',         0,
    'on_leave_today', (select count(distinct r.employee_id) from leave_requests r join employees e on e.id = r.employee_id
                        where e.status = 'active' and r.status = 'approved' and r.leave_type::text <> 'wfh'
                          and v_today between r.start_date and r.end_date),
    'wfh_today',      (select count(distinct r.employee_id) from leave_requests r join employees e on e.id = r.employee_id
                        where e.status = 'active' and r.status = 'approved' and r.leave_type = 'wfh'
                          and v_today between r.start_date and r.end_date),
    'pending_leave',  (select count(*) from leave_requests where status = 'pending' and leave_type::text <> 'wfh'),
    'pending_wfh',    (select count(*) from leave_requests where status = 'pending' and leave_type = 'wfh'),
    'pending_unpaid', (select count(*) from leave_requests where status = 'pending' and leave_type::text = 'unpaid'),
    'unpaid_month',   (select coalesce(sum(days), 0) from leave_requests
                        where status = 'approved' and leave_type::text = 'unpaid'
                          and date_trunc('month', start_date) = date_trunc('month', v_today)),
    'today',          v_today
  );
end $$;

