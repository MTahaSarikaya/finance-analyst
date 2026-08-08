import { supabase } from '../../lib/supabase';
import type { AgentRun, ChartSpec, Conversation, Insight, RunEvent, Summary } from '../../types/database';
import type { MetricPoint } from '../../types/metrics';

export type DashboardData = {
  chartSpecs: ChartSpec[];
  conversations: Conversation[];
  insights: Insight[];
  latestRun: AgentRun | null;
  latestRunEvents: RunEvent[];
  summaries: Summary[];
};

export async function loadDashboardData(): Promise<DashboardData> {
  const [conversations, insights, chartSpecs, summaries, latestRun] = await Promise.all([
    listConversations(),
    listInsights(),
    listChartSpecs(),
    listSummaries(),
    getLatestRun(),
  ]);

  const latestRunEvents = latestRun ? await listRunEvents(latestRun.id) : [];

  return {
    chartSpecs,
    conversations,
    insights,
    latestRun,
    latestRunEvents,
    summaries,
  };
}

export function getChartMetrics(chartSpec: ChartSpec | undefined): MetricPoint[] {
  const labels = chartSpec?.spec_json.labels;
  const values = chartSpec?.spec_json.values;

  if (!Array.isArray(labels) || !Array.isArray(values)) {
    return [];
  }

  return labels
    .map((label, index) => ({
      label: typeof label === 'string' ? label : `Item ${index + 1}`,
      value: typeof values[index] === 'number' ? values[index] : 0,
    }))
    .filter((point) => point.value >= 0);
}

async function listConversations() {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .neq('status', 'deleted')
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .limit(10);

  if (error) {
    throw error;
  }

  return (data ?? []) as Conversation[];
}

async function listInsights() {
  const { data, error } = await supabase.from('insights').select('*').order('created_at', { ascending: false }).limit(20);

  if (error) {
    throw error;
  }

  return (data ?? []) as Insight[];
}

async function listChartSpecs() {
  const { data, error } = await supabase.from('chart_specs').select('*').order('created_at', { ascending: false }).limit(10);

  if (error) {
    throw error;
  }

  return (data ?? []) as ChartSpec[];
}

async function listSummaries() {
  const { data, error } = await supabase.from('summaries').select('*').order('created_at', { ascending: false }).limit(5);

  if (error) {
    throw error;
  }

  return (data ?? []) as Summary[];
}

async function getLatestRun() {
  const { data, error } = await supabase.from('agent_runs').select('*').order('created_at', { ascending: false }).limit(1).maybeSingle();

  if (error) {
    throw error;
  }

  return (data ?? null) as AgentRun | null;
}

async function listRunEvents(runId: string) {
  const { data, error } = await supabase.from('run_events').select('*').eq('run_id', runId).order('sequence_no', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []) as RunEvent[];
}
