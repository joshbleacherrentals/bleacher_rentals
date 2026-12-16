"use client";
import { useState, useMemo, useCallback, useEffect } from "react";
import { Search, ArrowLeft, Inbox } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { DataTable, Column, CellText, CellSecondary, CellBadge } from "@/components/DataTable";
import { StatusQuickToggle } from "@/features/quotesAndBookings/components/StatusQuickToggle";
import { SHOW_INBOUND_LEADS_EVENT } from "@/features/quotesAndBookings/utils/inboundLeadsHref";
import { ListOptionsMenu } from "@/features/quotesAndBookings/components/ListOptionsMenu";
import { useInboundLeadsRule } from "@/features/quotesAndBookings/hooks/useInboundLeadsRule";
import { useInboundLeads } from "@/features/quotesAndBookings/hooks/useInboundLeads";
import { useInvoiceAlerts } from "@/features/quotesAndBookings/hooks/useInvoiceAlerts";
import { TemplatePill } from "@/features/quotesAndBookings/components/TemplatePill";
import {
  FilterSidebar,
  countActiveFilters,
} from "@/features/quotesAndBookings/components/FilterSidebar";
import { useListPageState } from "@/features/quotesAndBookings/hooks/useListPageState";
import { useQuotesBookingsCapabilities } from "@/features/quotesAndBookings/hooks/useQuotesBookingsCapabilities";
import { useQuotesAndBookingsData } from "@/features/quotesAndBookings/hooks/useQuotesAndBookingsData";

import type { QuotesBookingsEvent } from "@/features/quotesAndBookings/types";
import { searchEvents } from "@/features/quotesAndBookings/utils/searchEvents";
import { sortEvents, nextSort, type SortKey } from "@/features/quotesAndBookings/utils/sortEvents";
import { eventSubtotalCents, eventTaxCents } from "@/features/quotesAndBookings/utils/eventAmounts";
import {
  pickEventCurrency,
  sumByCurrency,
  formatTotalsLabel,
} from "@/features/quotesAndBookings/utils/eventCurrency";
import { formatMoney } from "@/features/quotesAndBookings/utils/formatMoney";
import { useOfficeCurrencies } from "@/features/quotesAndBookings/hooks/useOfficeCurrencies";
import {
  EventNameCell,
  accountManagerName,
  formatListDate,
} from "@/features/quotesAndBookings/components/eventListCells";
import { ActiveFilterChips } from "@/features/quotesAndBookings/components/ActiveFilterChips";
import { QUOTES_BOOKINGS_TABS } from "@/features/quotesAndBookings/utils/listTabs";
import {
  isScorecardTemplate,
  filtersForTemplate,
  SCORECARD_TEMPLATES,
} from "@/features/quotesAndBookings/utils/scorecardTemplates";
import { useRouter, useSearchParams } from "next/navigation";
import { Pagination } from "@/components/Pagination";
import { useLayoutContext } from "@/contexts/LayoutContexts";
import { clampPage, getTotalPages, slicePage } from "@/features/quotesAndBookings/utils/pagination";
import { buildEventsCsv, eventStatusLabel } from "@/features/quotesAndBookings/utils/eventsCsv";
import { bookedAtIfBooked } from "@/features/quotesAndBookings/utils/bookedAt";
import { csvFilename, downloadCsv } from "@/lib/csv";

function getStatusVariant(status: string | null): "success" | "warning" | "error" | "default" {
  switch (status?.toLowerCase()) {
    case "booked":
      return "success";
    case "quoted":
      return "warning";
    case "lost":
      return "error";
    default:
      return "default";
  }
}

export default function QuotesBookingsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { scrollRef } = useLayoutContext();
  // On the list only `createQuote` is read.
  const can = useQuotesBookingsCapabilities();
  // The red dot on the rows whose QuickBooks invoice needs attention; empty for all but accountants.
  const { reasonsByEvent } = useInvoiceAlerts();

  const templateParam = searchParams.get("template");
  const timeRangeParam = searchParams.get("timeRange") as
    | "weekly"
    | "quarterly"
    | "annually"
    | null;

  const accountManagerParam = searchParams.get("accountManager");
  const periodStartParam = searchParams.get("periodStart");
  const activeTemplate = isScorecardTemplate(templateParam) ? templateParam : null;

  const initialOverrides = useMemo(() => {
    if (!activeTemplate || !timeRangeParam) return undefined;
    return filtersForTemplate(
      activeTemplate,
      timeRangeParam,
      "this",
      accountManagerParam,
      periodStartParam,
    );
  }, [activeTemplate, timeRangeParam, accountManagerParam, periodStartParam]);

  const {
    filters,
    toggleOpen,
    setStatuses,
    setCreatedRange,
    setEventRange,
    setBookedRange,
    setQuoteSentRange,
    setAccountManagerUserUuid,
    setInGoodShuffle,
    setInQuickBooks,
    setSalesOfficeUuid,
    setInbound,
    setZoneUuids,
    clearFilters,
    showDeleted,
    setShowDeleted,
    searchQuery,
    setSearchQuery,
    page,
    setPage,
    pageSize,
    setPageSize,
    sort,
    setSort,
    removeFilter,
    clearAllFilters,
    leadsTemplate,
    showInboundLeads,
    hideInboundLeads,
  } = useListPageState(QUOTES_BOOKINGS_TABS, initialOverrides);

  // The sidebar is pinned inside the scrolling layout and fills the visible height, so its
  // contents scroll rather than the whole page.
  const [sidebarHeight, setSidebarHeight] = useState<number | undefined>(undefined);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setSidebarHeight(Math.max(240, el.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scrollRef]);

  // The My Inbound Leads template is a live rule (utils/inboundLeadsTemplate.ts) for this person.
  const { user: leadsUser, ready: leadsReady } = useInboundLeadsRule();
  const { count: inboundLeadsCount } = useInboundLeads();

  // The header's "New Leads" reminder asks an open list to show the template (a closed one is opened
  // with the template in its URL).
  useEffect(() => {
    window.addEventListener(SHOW_INBOUND_LEADS_EVENT, showInboundLeads);
    return () => window.removeEventListener(SHOW_INBOUND_LEADS_EVENT, showInboundLeads);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The rule is applied once the zones it needs are known; until then the list is loading.
  const waitingForRule = leadsTemplate && !leadsReady;
  const {
    data,
    isLoading: dataLoading,
    error,
  } = useQuotesAndBookingsData(
    filters,
    showDeleted,
    leadsTemplate && leadsReady ? leadsUser : null,
  );
  const isLoading = dataLoading || waitingForRule;

  const searchedData = useMemo(() => {
    if (!data) return undefined;
    return sortEvents(searchEvents(data, searchQuery), sort);
  }, [data, searchQuery, sort]);

  // The whole filtered list is already in memory (PowerSync), so a page is a
  // slice of it. The totals in the column headers stay whole-list on purpose.
  const totalItems = searchedData?.length ?? 0;
  const currentPage = clampPage(page, getTotalPages(totalItems, pageSize));
  const pageData = useMemo(
    () => (searchedData ? slicePage(searchedData, currentPage, pageSize) : searchedData),
    [searchedData, currentPage, pageSize],
  );

  const goToPage = useCallback(
    (next: number) => {
      setPage(next);
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    },
    [scrollRef],
  );

  // Money columns are per-office: a quote out of a Canadian office is shown in
  // C$, and the column totals keep the two currencies apart.
  const { currencyByOfficeId } = useOfficeCurrencies();
  const currencyOf = useCallback(
    (event: QuotesBookingsEvent) => pickEventCurrency(event.sales_office_uuid, currencyByOfficeId),
    [currencyByOfficeId],
  );

  // The export is the whole list as filtered, searched and sorted — every page of it, not just the
  // one on screen.
  const exportCsv = useCallback(() => {
    if (!searchedData || searchedData.length === 0) return;
    downloadCsv(csvFilename("quotes-bookings"), buildEventsCsv(searchedData, currencyOf));
  }, [searchedData, currencyOf]);

  const periodLabel =
    timeRangeParam === "quarterly"
      ? "this quarter"
      : timeRangeParam === "annually"
        ? "this year"
        : "this week";

  const columns: Column<QuotesBookingsEvent>[] = [
    {
      key: "event_name",
      header: `Event Name (${searchedData?.length ?? 0})`,
      sortKey: "event_name",
      render: (event) => <EventNameCell event={event} attention={reasonsByEvent.get(event.id)} />,
    },
    {
      key: "status",
      header: "Status",
      sortKey: "status",
      render: (event) => (
        <CellBadge variant={event.deleted === 1 ? "error" : getStatusVariant(event.event_status)}>
          {eventStatusLabel(event)}
        </CellBadge>
      ),
    },
    {
      key: "account_manager",
      header: "Account Manager",
      sortKey: "account_manager",
      render: (event) => <CellText>{accountManagerName(event)}</CellText>,
    },
    {
      key: "start_date",
      header: "Start Date",
      sortKey: "start_date",
      render: (event) => <CellSecondary>{formatListDate(event.event_start)}</CellSecondary>,
    },
    {
      key: "end_date",
      header: "Booked",
      sortKey: "booked_at",
      render: (event) => {
        const bookedAt = bookedAtIfBooked(event);
        return <CellSecondary>{bookedAt ? formatListDate(bookedAt) : "—"}</CellSecondary>;
      },
    },
    {
      key: "created_at",
      header: "Created At",
      sortKey: "created_at",
      render: (event) => <CellSecondary>{formatListDate(event.created_at)}</CellSecondary>,
    },
    {
      key: "subtotal",
      header: formatTotalsLabel(
        "Subtotal",
        sumByCurrency(searchedData, eventSubtotalCents, currencyOf),
      ),
      align: "right",
      sortKey: "subtotal",
      render: (event) => (
        <CellText bold>{formatMoney(eventSubtotalCents(event), currencyOf(event))}</CellText>
      ),
    },
    {
      key: "tax",
      header: formatTotalsLabel("Tax", sumByCurrency(searchedData, eventTaxCents, currencyOf)),
      align: "right",
      sortKey: "tax",
      render: (event) => (
        <CellText bold>{formatMoney(eventTaxCents(event), currencyOf(event))}</CellText>
      ),
    },
  ];

  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-red-500">Error loading events: {error.message}</div>
      </div>
    );
  }

  // The quotes-bookings layout has no padding, so the filter sidebar already sits flush against the
  // app sidebar, header and window edge; the content column puts its own padding back. (This used
  // to be `p-4 -m-4` to cancel a layout padding that is gone, which made the page 32px wider than
  // its container and let it scroll sideways.)
  return (
    <div className="flex items-start">
      <FilterSidebar
        filters={filters}
        isOpen={filters.isOpen}
        onToggle={toggleOpen}
        height={sidebarHeight}
        showStatus
        onStatusesChange={setStatuses}
        onCreatedRangeChange={setCreatedRange}
        onEventRangeChange={setEventRange}
        onBookedRangeChange={setBookedRange}
        onQuoteSentRangeChange={setQuoteSentRange}
        onInGoodShuffleChange={setInGoodShuffle}
        onInQuickBooksChange={setInQuickBooks}
        onSalesOfficeChange={setSalesOfficeUuid}
        onInboundChange={setInbound}
        onZonesChange={setZoneUuids}
        onAccountManagerChange={setAccountManagerUserUuid}
        onClear={clearFilters}
      />
      {/* min-w-0 lets this column shrink below the table's width, so the table scrolls sideways
          instead of pushing the page (and the sidebar) wider. */}
      <main className="min-w-0 flex-1 p-4">
        <PageHeader
          title="Quotes & Bookings"
          subtitle="View all events — click a column header to sort"
          action={
            <div className="flex items-center gap-2">
              <StatusQuickToggle statuses={filters.statuses} onStatusesChange={setStatuses} />
              {can.createQuote && (
                <PrimaryButton
                  // Prefilling lives on /quotes-bookings/new itself, so typing the URL or refreshing
                  // gets the same starting point as this button.
                  onClick={() => router.push("/quotes-bookings/new")}
                >
                  + Create Quote
                </PrimaryButton>
              )}
              <ListOptionsMenu
                showDeleted={showDeleted}
                onShowDeletedChange={setShowDeleted}
                filtersOpen={filters.isOpen}
                activeFilterCount={countActiveFilters(filters)}
                onToggleFilters={toggleOpen}
                onExportCsv={exportCsv}
                exportDisabled={isLoading || totalItems === 0}
              />
            </div>
          }
        />

        {activeTemplate && (
          <div className="mt-4 rounded-md bg-indigo-50 border border-indigo-200 px-4 py-3 text-sm text-indigo-800">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-semibold">
                  Scorecard: {SCORECARD_TEMPLATES[activeTemplate].label}
                </span>
                <span className="text-indigo-600 ml-1">({periodLabel})</span>
              </div>
              <button
                onClick={() =>
                  router.push("/scorecard" + (timeRangeParam ? `?timeRange=${timeRangeParam}` : ""))
                }
                className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 transition"
              >
                <ArrowLeft className="h-3 w-3" />
                Back to Scorecard
              </button>
            </div>
            <p className="mt-1 text-indigo-700">
              {SCORECARD_TEMPLATES[activeTemplate].description}
            </p>
          </div>
        )}

        {/* The search box, with the saved views (templates) to its right. */}
        <div className="mt-4 mb-4 flex items-center gap-3">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, invoice #, manager, date, amount, address, contact, company..."
              className="w-full h-[40px] pl-10 pr-4 border rounded text-sm focus:outline-none focus:ring-1 focus:ring-darkBlue"
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <TemplatePill
              label="Inbound Leads"
              icon={<Inbox className="h-3.5 w-3.5" />}
              active={leadsTemplate}
              count={inboundLeadsCount}
              onClick={leadsTemplate ? hideInboundLeads : showInboundLeads}
            />
          </div>
        </div>

        {/* The applied filters. The chips scroll sideways rather than wrap; the row is empty (and
            hidden) when nothing is applied. */}
        <div className="mb-3 flex flex-wrap items-center gap-3 empty:hidden">
          <ActiveFilterChips
            filters={filters}
            searchQuery={searchQuery}
            showDeleted={showDeleted}
            leadsTemplate={leadsTemplate}
            showStatus
            onRemove={removeFilter}
            onClearAll={clearAllFilters}
          />
        </div>

        <DataTable
          columns={columns}
          data={pageData ?? null}
          keyExtractor={(event) => event.id}
          emptyMessage="No events found"
          isLoading={isLoading}
          loadingMessage="Loading events..."
          getRowHref={(event) => `/quotes-bookings/${event.id}`}
          sort={sort}
          onSort={(key) => setSort((current) => nextSort(current, key as SortKey))}
        />

        {!isLoading && totalItems > 0 && (
          <Pagination
            page={currentPage}
            pageSize={pageSize}
            totalItems={totalItems}
            onPageChange={goToPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </main>
    </div>
  );
}
