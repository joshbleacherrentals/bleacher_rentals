-- Signed events, one row per event, for the nightly backup's "signed_events" Google Sheet.
-- Signed = event_status booked ('Quote Signed') or unsigned_changes (signed, then edited and
-- waiting for a new signature); deleted events are left out. Money follows the AR rule in
-- src/features/analyticsMcp/dataDictionary.ts: total = live line items + tax (else
-- contract_revenue_cents), paid = succeeded, non-deleted payments in the event's currency
-- (refunds are negative rows). Dates are cast to text so they stay plain YYYY-MM-DD in the sheet.
-- The column order of the sheet is the order of the quoted aliases below. Amounts are in dollars of the event's own currency; never add CAD
-- and USD rows together. Dates and times are America/Toronto.
with lines as (
  select
    event_uuid,
    sum(value_cents * coalesce(quantity, 1)) as lines_cents,
    max(currency::text) as currency
  from "EventLineItems"
  where deleted = false
  group by event_uuid
),
totals as (
  select
    e.id,
    coalesce(l.currency, 'USD') as currency,
    l.lines_cents,
    case
      when l.lines_cents is null then null
      else coalesce(e.tax_amount_cents, round(l.lines_cents * coalesce(e.tax_percent, 0) / 100.0))
    end as tax_cents,
    case
      when l.lines_cents is null then e.contract_revenue_cents
      else l.lines_cents
        + coalesce(e.tax_amount_cents, round(l.lines_cents * coalesce(e.tax_percent, 0) / 100.0))
    end as total_cents
  from "Events" e
  left join lines l on l.event_uuid = e.id
),
paid as (
  select p.event_uuid, sum(p.amount_cents) as paid_cents
  from "PaymentHistory" p
  join totals t on t.id = p.event_uuid
  where p.deleted_at is null and p.status = 'succeeded' and p.currency::text = t.currency
  group by p.event_uuid
),
bleachers as (
  select
    be.event_uuid,
    count(*) as bleacher_count,
    string_agg(b.bleacher_number::text, ', ' order by b.bleacher_number) as bleacher_numbers
  from "BleacherEvents" be
  join "Bleachers" b on b.id = be.bleacher_uuid
  group by be.event_uuid
),
first_signature as (
  select distinct on (event_uuid) event_uuid, signer_name, signed_at
  from "ContractSignatures"
  where signed_at is not null
  order by event_uuid, signed_at asc
),
latest_signature as (
  select distinct on (event_uuid) event_uuid, status
  from "ContractSignatures"
  order by event_uuid, coalesce(signed_at, created_at) desc
)
select
  e.event_name as "Event",
  case e.event_status
    when 'booked' then 'Signed'
    when 'unsigned_changes' then 'Signed, changes awaiting signature'
  end as "Status",
  et.name as "Event type",
  e.event_start::text as "Event start",
  e.event_end::text as "Event end",
  coalesce(e.setup_start, e.event_start)::text as "Delivery date",
  coalesce(e.teardown_end, e.event_end)::text as "Pickup date",
  e.total_seats as "Total seats",
  (e.booked_at at time zone 'America/Toronto')::date::text as "Signed on",
  (e.quote_sent_at at time zone 'America/Toronto')::date::text as "Quote first sent on",
  e.invoice_number as "Invoice number",
  e.po_number as "PO number",
  co.company_name as "Company",
  nullif(trim(concat_ws(' ', c.first_name, c.last_name)), '') as "Contact",
  c.email as "Contact email",
  c.phone as "Contact phone",
  nullif(trim(concat_ws(' ', fc.first_name, fc.last_name)), '') as "Finance contact",
  fc.email as "Finance contact email",
  v.name as "Venue",
  a.street as "Street",
  a.city as "City",
  a.state_province as "Province/State",
  a.zip_postal as "Postal code",
  a.country as "Country",
  nullif(trim(concat_ws(' ', u.first_name, u.last_name)), '') as "Account manager",
  so.name as "Sales office",
  t.currency as "Currency",
  round(t.lines_cents / 100.0, 2) as "Line items before tax",
  round(t.tax_cents / 100.0, 2) as "Tax",
  round(t.total_cents / 100.0, 2) as "Contract total",
  round(coalesce(p.paid_cents, 0) / 100.0, 2) as "Amount paid",
  round(greatest(coalesce(t.total_cents, 0) - coalesce(p.paid_cents, 0), 0) / 100.0, 2)
    as "Balance due",
  case when e.is_qbo then 'Yes' else 'No' end as "In QuickBooks",
  e.qbo_invoice_id as "QuickBooks invoice ID",
  coalesce(bl.bleacher_count, 0) as "Bleachers",
  bl.bleacher_numbers as "Bleacher numbers",
  fs.signer_name as "Signer",
  to_char(fs.signed_at at time zone 'America/Toronto', 'YYYY-MM-DD HH24:MI') as "First signed at",
  ls.status as "Latest signature status",
  e.id as "Event ID"
from "Events" e
join totals t on t.id = e.id
left join paid p on p.event_uuid = e.id
left join bleachers bl on bl.event_uuid = e.id
left join first_signature fs on fs.event_uuid = e.id
left join latest_signature ls on ls.event_uuid = e.id
left join "EventTypes" et on et.id = e.event_type_uuid
left join "Contacts" c on c.id = e.contact_uuid
left join "Companies" co on co.id = c.company_uuid
left join "Contacts" fc on fc.id = e.finance_contact_uuid
left join "Venues" v on v.id = e.venue_uuid
left join "Addresses" a on a.id = e.address_uuid
left join "Users" u on u.id = e.created_by_user_uuid
left join "SalesOffices" so on so.id = e.sales_office_uuid
where e.deleted = false
  and e.event_status in ('booked', 'unsigned_changes')
order by e.event_start desc, e.event_name
