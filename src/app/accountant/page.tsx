"use client";
import { useState, useCallback, useEffect, useMemo } from "react";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { InfoTooltip } from "@/components/InfoTooltip";
import { CsvExportProvider, ExportCsvButton } from "@/components/csvExport/CsvExport";
import { CountBadge } from "@/components/CountBadge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Pagination } from "@/components/Pagination";
import { useLayoutContext } from "@/contexts/LayoutContexts";
import { AuditTab } from "@/features/accountantAudit/components/AuditTab";
import { CollectionsTab } from "@/features/accountantCollections/components/CollectionsTab";
import { KpiTab } from "@/features/accountantKpi/components/KpiTab";
import { RoiTab } from "@/features/accountantRoi/components/RoiTab";
import { FilterButton } from "@/features/quotesAndBookings/components/FilterButton";
import {
  FilterSidebar,
  countActiveFilters,
} from "@/features/quotesAndBookings/components/FilterSidebar";
import { AccountsReceivableTabs } from "@/features/quotesAndBookings/components/AccountsReceivableTabs";
import { ActiveFilterChips } from "@/features/quotesAndBookings/components/ActiveFilterChips";
import { NeedAttentionTab } from "@/features/quotesAndBookings/components/NeedAttentionTab";
import { useInvoiceAlerts } from "@/features/quotesAndBookings/hooks/useInvoiceAlerts";
import { useListPageState } from "@/features/quotesAndBookings/hooks/useListPageState";
import { useNeedAttentionData } from "@/features/quotesAndBookings/hooks/useNeedAttentionData";
import { useQuotesAndBookingsData } from "@/features/quotesAndBookings/hooks/useQuotesAndBookingsData";
import { useQuotesBookingsCapabilities } from "@/features/quotesAndBookings/hooks/useQuotesBookingsCapabilities";
import { useOfficeCurrencies } from "@/features/quotesAndBookings/hooks/useOfficeCurrencies";
import type { QuotesBookingsEvent } from "@/features/quotesAndBookings/types";
import { pickEventCurrency } from "@/features/quotesAndBookings/utils/eventCurrency";
import { needAttentionRows } from "@/features/quotesAndBookings/utils/needAttentionRows";
import {
  ACCOUNTANT_TABS,
  parseListTab,
  tabUsesStatusFilter,
} from "@/features/quotesAndBookings/utils/listTabs";
import { RECEIVABLES_HELP } from "@/features/quotesAndBookings/utils/receivablesHelp";
import type { PageSize } from "@/features/quotesAndBookings/utils/pagination";
import { nextSort, type SortKey } from "@/features/quotesAndBookings/utils/sortEvents";

/**
 * The Accountant page: the AR Deposits tab, taken out of /quotes-bookings, and Collections, the tab
 * it opens on. The AR tab is gone (Collections replaced it); its logic is kept, see `ACCOUNTANT_TABS`.
 * The filter sidebar, the Filter button, search, Show Deleted and the filter chips belong to the
 * receivables tabs and are not drawn on Collections, Audit, KPI or ROI, the last tab.
 * docs/specs/accountant-quotes-02-accountant-page.md
 * docs/specs/accountant-collections-09-design.md
 * docs/specs/accountant-audit-01-tab.md
 * docs/specs/accountant-kpi.md
 * docs/specs/accountant-roi-05-tab.md
 *
 * Export to CSV in the header is on every tab: the table that is open registers its own rows with
 * it (`useRegisterCsvExport`), so the file is whatever that tab shows with its filters, search and
 * sort applied. The KPI tab has no table and registers nothing, so the button is disabled there.
 */
export default function AccountantPage() {
  return (
    <CsvExportProvider>
      <AccountantPageBody />
    </CsvExportProvider>
  );
}

/** The page itself, split from the wrapper above so it sits inside the CsvExportProvider. */
function AccountantPageBody() {
  const router = useRouter();
  const { scrollRef } = useLayoutContext();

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
    activeTab,
    switchTab,
    removeFilter,
    clearAllFilters,
  } = useListPageState(ACCOUNTANT_TABS, undefined, true);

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

  // Collections, Audit, KPI and ROI are not receivables lists: the page's filter sidebar, Filter
  // button, Show Deleted, search box and filter chips are not drawn on them.
  const onCollections = activeTab === "collections";
  const onAudit = activeTab === "audit";
  const onKpi = activeTab === "kpi";
  const onRoi = activeTab === "roi";
  const hideReceivablesChrome = onCollections || onAudit || onKpi || onRoi;

  const { data, isLoading, error } = useQuotesAndBookingsData(filters, showDeleted);

  const goToPage = useCallback(
    (next: number) => {
      setPage(next);
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setPage, scrollRef],
  );

  // Money columns are per-office: a quote out of a Canadian office is shown in
  // C$, and the column totals keep the two currencies apart.
  const { currencyByOfficeId } = useOfficeCurrencies();
  const currencyOf = useCallback(
    (event: QuotesBookingsEvent) => pickEventCurrency(event.sales_office_uuid, currencyByOfficeId),
    [currencyByOfficeId],
  );

  // The red dot on the AR rows whose QuickBooks invoice needs attention; empty for all but accountants.
  const { reasonsByEvent } = useInvoiceAlerts();

  // The number on the Need attention label: the quotes in that tab, after the Filter Panel and Show
  // Deleted but not the search box. Accountants only (`seeInvoiceAlerts`).
  const can = useQuotesBookingsCapabilities();
  const { data: attentionRows } = useNeedAttentionData();
  const needAttentionCount = useMemo(
    () =>
      can.seeInvoiceAlerts && data && attentionRows
        ? needAttentionRows(data, attentionRows).length
        : 0,
    [can.seeInvoiceAlerts, data, attentionRows],
  );

  if (error) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-red-500">Error loading events: {error.message}</div>
      </div>
    );
  }

  // What every tab of the list shares: search, sort and paging are the page's state, and a row opens
  // the quote.
  const listControls = {
    searchQuery,
    sort,
    onSort: (key: SortKey) => setSort((current) => nextSort(current, key)),
    page,
    pageSize,
    onPageChange: goToPage,
    onPageSizeChange: (size: PageSize) => {
      setPageSize(size);
      setPage(1);
    },
    onRowClick: (event: QuotesBookingsEvent) => router.push(`/quotes-bookings/${event.id}`),
  };

  // -m-4 cancels the accountant layout's p-4 so the filter sidebar sits flush against the app
  // sidebar, header and window edge; the content column puts its own padding back.
  return (
    <div className="-m-4 flex items-start">
      {!hideReceivablesChrome && (
        <FilterSidebar
          filters={filters}
          isOpen={filters.isOpen}
          onToggle={toggleOpen}
          height={sidebarHeight}
          showStatus={tabUsesStatusFilter(activeTab, ACCOUNTANT_TABS)}
          onStatusesChange={setStatuses}
          onCreatedRangeChange={setCreatedRange}
          onEventRangeChange={setEventRange}
          onBookedRangeChange={setBookedRange}
          onQuoteSentRangeChange={setQuoteSentRange}
          onInGoodShuffleChange={setInGoodShuffle}
          onInQuickBooksChange={setInQuickBooks}
          onSalesOfficeChange={setSalesOfficeUuid}
          onAccountManagerChange={setAccountManagerUserUuid}
          onClear={clearFilters}
        />
      )}
      {/* min-w-0 lets this column shrink below the table's width, so the table scrolls sideways
          instead of pushing the page (and the sidebar) wider. */}
      <main className="min-w-0 flex-1 p-4">
        <PageHeader
          title="Accountant"
          action={
            <div className="flex items-center gap-2">
              {!hideReceivablesChrome && (
                <>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showDeleted}
                    onClick={() => setShowDeleted((v) => !v)}
                    className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer select-none"
                  >
                    <span>Show Deleted</span>
                    <span
                      className={`relative inline-flex h-[22px] w-[40px] shrink-0 rounded-full transition-colors duration-200 ${
                        showDeleted ? "bg-darkBlue" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transform transition-transform duration-200 mt-[2px] ${
                          showDeleted ? "translate-x-[20px]" : "translate-x-[2px]"
                        }`}
                      />
                    </span>
                  </button>
                  {!filters.isOpen && (
                    <FilterButton
                      isOpen={false}
                      onClick={toggleOpen}
                      activeCount={countActiveFilters(filters)}
                    />
                  )}
                </>
              )}
              <ExportCsvButton />
            </div>
          }
        />

        {!hideReceivablesChrome && (
          <div className="relative mt-4 mb-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, invoice #, manager, date, amount due, remaining balance, contact, company..."
              className="w-full h-[40px] pl-10 pr-4 border rounded text-sm focus:outline-none focus:ring-1 focus:ring-darkBlue"
            />
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(value) => switchTab(parseListTab(value, ACCOUNTANT_TABS))}
        >
          {/* Tabs left, applied filters right. The chips scroll sideways rather
              than wrap, and drop to their own line when the row gets narrow. */}
          <div className="flex flex-wrap items-center gap-3">
            <TabsList className="shrink-0">
              <TabsTrigger value="collections">Collections</TabsTrigger>
              <TabsTrigger value="ar_deposits">
                AR Deposits
                <InfoTooltip
                  label="About the AR Deposits tab"
                  content={RECEIVABLES_HELP.arDeposits}
                  focusable={false}
                />
              </TabsTrigger>
              <TabsTrigger value="need_attention">
                Need attention
                {needAttentionCount > 0 && (
                  <CountBadge
                    count={needAttentionCount}
                    label={`${needAttentionCount} QuickBooks invoices need your attention`}
                    tone="red"
                    testId="accountant-tab-count-need-attention"
                  />
                )}
                <InfoTooltip
                  label="About the Need attention tab"
                  content={RECEIVABLES_HELP.needAttention}
                  focusable={false}
                />
              </TabsTrigger>
              <TabsTrigger value="audit">Audit</TabsTrigger>
              <TabsTrigger value="kpi">KPI</TabsTrigger>
              <TabsTrigger value="roi">ROI</TabsTrigger>
            </TabsList>
            {!hideReceivablesChrome && (
              <ActiveFilterChips
                filters={filters}
                searchQuery={searchQuery}
                showDeleted={showDeleted}
                showStatus={tabUsesStatusFilter(activeTab, ACCOUNTANT_TABS)}
                onRemove={removeFilter}
                onClearAll={clearAllFilters}
              />
            )}
          </div>

          <TabsContent value="collections">
            <CollectionsTab />
          </TabsContent>

          <TabsContent value="audit">
            <AuditTab />
          </TabsContent>

          <TabsContent value="kpi">
            <KpiTab />
          </TabsContent>

          <TabsContent value="roi">
            <RoiTab />
          </TabsContent>

          {/* Always mounted: the payment queries and the allocation run once for both tabs. */}
          <AccountsReceivableTabs
            events={data}
            eventsLoading={isLoading}
            attention={reasonsByEvent}
            {...listControls}
            currencyOf={currencyOf}
          />
          <NeedAttentionTab events={data} eventsLoading={isLoading} {...listControls} />
        </Tabs>
      </main>
    </div>
  );
}
