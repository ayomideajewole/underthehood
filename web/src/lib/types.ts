export type FaacMonth = {
  m: string;
  statutory: number | null;
  derivation: number | null;
  external_debt: number | null;
  ispo: number | null;
  other_deductions: number | null;
  vat_gross: number | null;
  total_gross: number | null;
  total_net: number | null;
  other: number | null;
  rm: string;
};

export type StateMetrics = {
  year: number;
  faac_year: number | null;
  igr_year: number | null;
  faac_dependency: number | null;
  lga_faac_year: number | null;
  faac_12m: number | null;
  faac_net_12m: number | null;
  debt_deductions_12m: number | null;
  lga_faac_12m: number | null;
  debt_domestic: number | null;
  debt_external: number | null;
  debt_external_usd: number | null;
  debt_total: number | null;
  debt_to_revenue: number | null;
  population: number | null;
  faac_per_capita_12m: number | null;
  igr_per_capita: number | null;
  debt_per_capita: number | null;
  statutory_12m: number | null;
  derivation_12m: number | null;
  vat_12m: number | null;
  other_12m: number | null;
  vat_avg_old_law: number | null;
  vat_avg_new_law: number | null;
};

export type IgrYear = {
  year: number;
  total?: number | null;
  tax?: number | null;
  mdas?: number | null;
  paye?: number | null;
  direct_assessment?: number | null;
  road_taxes?: number | null;
  stamp_duties?: number | null;
  capital_gains_tax?: number | null;
  withholding_tax?: number | null;
  other_taxes?: number | null;
  lga_revenue?: number | null;
};

export type StateData = {
  id: string;
  name: string;
  zone: string;
  lga_count: number;
  population: number | null;
  population_range: { npc_2022: number | null; worldpop_2025: number | null };
  metrics: StateMetrics;
  faac: FaacMonth[];
  lga_faac: { m: string; net: number }[];
  igr: IgrYear[];
  debt: {
    domestic: { as_at: string; naira: number; source: string }[];
    external: { as_at: string; usd: number; naira: number | null; usd_ngn: number | null; source: string }[];
  };
  spending: {
    tracked: boolean;
    reports: { period: string; source: string | null; notes: string[]; unreadable: boolean; rows: Record<string, BirRow> }[];
    latest: SpendingLatest | null;
    /** What we found when a tracked state has no readable report. */
    note: string | null;
  };
};

export type BirRow = { approved: number | null; revised: number | null; quarter: number; ytd: number };

export type SpendingLatest = {
  period: string;
  months: number;
  source: string | null;
  notes: string[];
  personnel_ytd: number | null;
  personnel_budget: number | null;
  personnel_budget_used: number | null;
  personnel_share_of_spend: number | null;
  personnel_vs_faac: number | null;
  overhead_ytd: number | null;
  capital_ytd: number | null;
  capital_budget: number | null;
  capital_budget_used: number | null;
  total_spend_ytd: number | null;
  total_budget: number | null;
  budget_used: number | null;
  faac_ytd: number | null;
  igr_ytd: number | null;
};

export type Lga = {
  id: string;
  name: string;
  monthly: { m: string; net: number; ok: boolean }[];
  total_12m: number;
  months_reported: number;
};

export type National = {
  faac_monthly: {
    month: string;
    revenue_month: string;
    fgn: number | null;
    states: number | null;
    lgcs: number | null;
    derivation: number;
    extra_to_states: { label: string; amount: number }[];
    source: string | null;
    file: string;
  }[];
  debt_quarterly: {
    as_at: string;
    total: number;
    fgn_domestic: number;
    states_domestic: number;
    external: number;
    states_external?: number;
    usd_ngn: number | null;
    source: string;
  }[];
  igr_yearly: { year: number; total: number }[];
  revenue_mix: {
    month: string;
    revenue_month: string;
    gross: number;
    statutory: number;
    vat: number;
    other_streams: number;
    other_stream_labels: string[];
    mineral_est: number | null;
    governments: number;
    collection: number;
    extra_to_states: number;
    set_aside: number;
    set_aside_items: { label: string; amount: number }[];
    source: string | null;
  }[];
  new_vat_law_from: string;
  spending_pilot: string[];
  population: number;
  last12: string[];
};

export type QaFlag = { kind: string; month: string; state: string; message: string; source: string | null };

export type Meta = {
  generated_at: string;
  coverage: {
    faac: { from: string; to: string; months: number };
    debt_domestic_latest: string;
    debt_external_latest: string;
    fx_usd_ngn: number;
    igr_years: number[];
  };
  sources: { id: string; name: string; url: string; covers: string }[];
  qa: QaFlag[];
};

export type NewsItem = {
  id: string;
  title: string;
  summary: string;
  url: string;
  outlet: string;
  published: string;
  states: string[];
  lgas: { state: string; id: string }[];
  topics: string[];
};
