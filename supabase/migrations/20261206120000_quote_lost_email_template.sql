-- Gives every sales office an active "Quote lost" email template (trigger quote_lost_client), with
-- the rejection text the team already sends by hand. The app offers it right after a quote is
-- marked Lost; it goes out only if the person presses Send. Admins edit it like any other template
-- (Sales Offices → Automatic Emails). An office that already has a binding for this trigger, or an
-- active template on it, is left alone, so running this twice changes nothing.
-- The same block ends supabase/seed.sql (seed rows load after migrations); a test keeps the two equal.
insert into public."EmailTriggerBindings" (sales_office_uuid, trigger, created_at, updated_at)
select o.id, 'quote_lost_client', now(), now()
from public."SalesOffices" o
where not exists (
  select 1 from public."EmailTriggerBindings" b
  where b.sales_office_uuid = o.id and b.trigger = 'quote_lost_client'
);

insert into public."EmailTemplates" (name, subject, html_body, trigger_uuid, is_active, created_at, updated_at)
select
  'Quote Lost',
  'Your seating request with Bleacher Rentals',
  $html$<div style="padding: 32px; color: #000000; font-family: Helvetica, Arial, sans-serif; font-size: 16px; line-height: 23px; text-align: left">
  <p style="margin: 0 0 16px">Thank you for considering Bleacher Rentals for your event’s seating needs.</p>
  <p style="margin: 0 0 16px">Unfortunately, we cannot accommodate your rental request at this time, as we do not have any units available in your area for the specified timeframe.</p>
  <p style="margin: 0 0 16px">We regret any inconvenience this may cause. If your event plans change or if you have future seating needs, please don’t hesitate to reach out.</p>
  <p style="margin: 0 0 16px">If you would like a recommendation for another bleacher option in your area, please ask and we will do our best to help.<br />If you are interested in purchasing bleachers, we can send you information on that option as well.</p>
  <p style="margin: 0">We hope to work with you in the future.</p>
</div>$html$,
  b.id,
  true,
  now(),
  now()
from public."EmailTriggerBindings" b
where b.trigger = 'quote_lost_client'
  and not exists (
    select 1 from public."EmailTemplates" t
    where t.trigger_uuid = b.id and t.is_active = true and t.deleted_at is null
  );
