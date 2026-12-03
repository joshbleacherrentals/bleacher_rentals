-- =============================================================
-- Sales office HST number (docs/specs/sales-office-hst-number.md)
--
-- The company's HST registration number, printed as "HST: 123456789RT0001" in the header of a quote
-- or invoice PDF and of the customer's page, but only when the quote is in CAD. One number per
-- sales office, typed by an admin in the office's form. Null prints nothing.
--
-- The format is the one the vendor's HST field already has (Vendors.hst_formatting): 9 digits, 2
-- uppercase letters, 4 digits. The policies of SalesOffices are not changed: admin writes.
-- =============================================================

ALTER TABLE public."SalesOffices"
  ADD COLUMN IF NOT EXISTS hst_number text;

ALTER TABLE public."SalesOffices"
  ADD CONSTRAINT SalesOffices_hst_number_check
  CHECK (hst_number IS NULL OR hst_number ~ '^\d{9}[A-Z]{2}\d{4}$');

COMMENT ON COLUMN public."SalesOffices".hst_number IS
  'HST registration number, printed as HST: ... on a quote or invoice in CAD; null prints nothing.';
