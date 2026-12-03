-- Accountant ROI 01: accountants read repairs and their services.
-- docs/specs/accountant-roi-01-access.md (D21 of docs/specs/accountant-roi-plan.md)
alter policy maint_events_select on public."MaintenanceEvents"
  using (public.get_user_roles() && '{admin,account_manager,viewer,maintainer,accountant}'::text[]);

alter policy rbac_select on public."MaintenanceLineItems"
  using (public.get_user_roles() && '{admin,account_manager,viewer,maintainer,accountant}'::text[]);
