-- Every active employee: 1 CL, 1 EL, 4 WFH per month (Permanent WFH: 0 WFH).
-- Also tops up THIS month if it was already credited with less. Safe to run twice.
do $$
declare
  v_month date := date_trunc('month', public.today_local())::date;
  v_cap   numeric := (select el_cap from public.app_settings where id = 1);
  r record; t text; v_want numeric; v_have numeric; v_amt numeric;
begin
  update public.leave_allocations a
     set casual_per_month = 1, earned_per_month = 1,
         wfh_per_month = case when e.category = 'permanent_wfh' then 0 else 4 end
    from public.employees e
   where e.id = a.employee_id and e.status = 'active';

  for r in select e.id, e.category from public.employees e
            where e.status = 'active' and e.joining_date <= (v_month + interval '1 month - 1 day')::date loop
    if not exists (select 1 from public.leave_transactions where employee_id = r.id
                   and kind = 'monthly_credit' and period = v_month) then
      perform public.credit_monthly(r.id, v_month);          -- not credited yet this month
      continue;
    end if;
    foreach t in array array['casual','earned','wfh'] loop   -- already credited: top up the difference
      v_want := case t when 'wfh' then case when r.category = 'permanent_wfh' then 0 else 4 end else 1 end;
      select coalesce(sum(amount), 0) into v_have from public.leave_transactions
       where employee_id = r.id and leave_type::text = t and period = v_month
         and (kind = 'monthly_credit' or (kind = 'adjustment' and note = 'Monthly allocation top-up'));
      v_amt := v_want - v_have;
      if t = 'earned' then
        v_amt := least(v_amt, greatest(0, v_cap - (select earned from public.leave_balances where employee_id = r.id)));
      end if;
      if v_amt > 0 then
        perform public._post_txn(r.id, t::public.leave_type, 'adjustment', v_amt, v_month, null, null,
                                 'Monthly allocation top-up', null);
      end if;
    end loop;
  end loop;
end $$;

select e.full_name, a.casual_per_month cl, a.earned_per_month el, a.wfh_per_month wfh,
       b.casual, b.earned, b.wfh
from public.employees e
join public.leave_allocations a on a.employee_id = e.id
join public.leave_balances b on b.employee_id = e.id
where e.status = 'active' order by e.full_name;
