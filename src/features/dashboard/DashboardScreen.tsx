import { useEffect, useMemo, useState } from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';

import { AgentEventList } from '../../components/AgentEventList';
import { AgentLoadList } from '../../components/AgentLoadList';
import { BarChart } from '../../components/BarChart';
import { MetricCard } from '../../components/MetricCard';
import { Panel } from '../../components/Panel';
import { APP_NAME } from '../../constants/app';
import { agentEvents, assistantMetrics, specialistAgents } from '../../data/agentAnalytics';
import { appStyles } from '../../styles';
import type { Insight } from '../../types/database';
import { StocktwitsPanel } from '../externalSources/StocktwitsPanel';
import { toAgentEvents } from '../runs/runEventAdapters';
import { getChartMetrics, loadDashboardData, type DashboardData } from './dashboardApi';

export function DashboardScreen() {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    refreshDashboard();
  }, []);

  const summary = useMemo(() => {
    const conversations = dashboardData?.conversations.length ?? 0;
    const insights = dashboardData?.insights.length ?? 0;
    const charts = dashboardData?.chartSpecs.length ?? 0;

    return { conversations, insights, charts };
  }, [dashboardData]);

  const chartMetrics = useMemo(() => {
    const persistedMetrics = getChartMetrics(dashboardData?.chartSpecs[0]);

    return persistedMetrics.length > 0 ? persistedMetrics : assistantMetrics;
  }, [dashboardData]);

  const latestEvents = useMemo(() => {
    if (dashboardData?.latestRunEvents.length) {
      return toAgentEvents(dashboardData.latestRunEvents);
    }

    return agentEvents;
  }, [dashboardData]);

  async function refreshDashboard() {
    setIsLoading(true);

    try {
      setDashboardData(await loadDashboardData());
    } catch (error) {
      Alert.alert('Dashboard failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <View style={appStyles.featureStack}>
      <View style={appStyles.header}>
        <Text style={appStyles.eyebrow}>{APP_NAME}</Text>
        <Text style={appStyles.title}>Agentic analytics cockpit</Text>
        <Text style={appStyles.subtitle}>
          Turn conversations, tasks, and decisions into live charts, timelines, topic maps, and executive summaries.
        </Text>
      </View>

      <View style={appStyles.metricsRow}>
        <MetricCard label="Threads" value={summary.conversations.toString()} />
        <MetricCard label="Insights" value={summary.insights.toString()} />
        <MetricCard label="Charts" value={summary.charts.toString()} />
      </View>

      <Panel>
        <View style={appStyles.panelHeader}>
          <View>
            <Text style={appStyles.panelTitle}>Live reasoning stream</Text>
            <Text style={appStyles.panelSubtitle}>
              {dashboardData?.latestRun ? `Latest run: ${dashboardData.latestRun.status}` : 'AG-UI style state, tool, approval, and step events'}
            </Text>
          </View>
          <TouchableOpacity style={appStyles.actionButton} onPress={refreshDashboard}>
            <Text style={appStyles.actionButtonText}>{isLoading ? 'Loading' : 'Refresh'}</Text>
          </TouchableOpacity>
        </View>
        <AgentEventList events={latestEvents} />
      </Panel>

      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>{dashboardData?.chartSpecs[0]?.title ?? 'Signal volume'}</Text>
          <Text style={appStyles.panelSubtitle}>
            {dashboardData?.chartSpecs[0] ? 'Rendered from persisted chart_specs JSON' : 'Fallback demo chart until a chat run creates chart specs'}
          </Text>
        </View>
        <BarChart data={chartMetrics} />
      </Panel>

      <StocktwitsPanel compact />

      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>Recent insights</Text>
          <Text style={appStyles.panelSubtitle}>Structured objects created by the mock extraction step</Text>
        </View>
        {dashboardData?.insights.length ? (
          <View style={appStyles.list}>
            {dashboardData.insights.slice(0, 5).map((insight) => (
              <InsightRow key={insight.id} insight={insight} />
            ))}
          </View>
        ) : (
          <Text style={appStyles.note}>Send a chat message to generate the first persisted insight.</Text>
        )}
      </Panel>

      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>Conversation memory</Text>
          <Text style={appStyles.panelSubtitle}>Stored summaries will appear here after the memory phase</Text>
        </View>
        {dashboardData?.summaries.length ? (
          <Text style={appStyles.note}>{dashboardData.summaries[0].content_text}</Text>
        ) : (
          <Text style={appStyles.note}>No summaries yet. The next phase will create session and weekly summaries.</Text>
        )}
      </Panel>

      <Panel>
        <Text style={appStyles.panelTitle}>A2A specialist agents</Text>
        <AgentLoadList agents={specialistAgents} />
      </Panel>
    </View>
  );
}

function InsightRow({ insight }: { insight: Insight }) {
  const confidence = typeof insight.confidence === 'number' ? `${Math.round(insight.confidence * 100)}%` : 'n/a';

  return (
    <View style={appStyles.insightRow}>
      <View style={appStyles.insightType}>
        <Text style={appStyles.insightTypeText}>{insight.insight_type}</Text>
      </View>
      <View style={appStyles.insightCopy}>
        <Text style={appStyles.eventTitle}>{insight.title}</Text>
        <Text style={appStyles.eventDetail}>{insight.description ?? 'No description'}</Text>
      </View>
      <Text style={appStyles.eventTime}>{confidence}</Text>
    </View>
  );
}
