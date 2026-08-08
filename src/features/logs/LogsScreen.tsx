import { useEffect, useState } from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';

import { AgentEventList } from '../../components/AgentEventList';
import { Panel } from '../../components/Panel';
import { appStyles } from '../../styles';
import type { AgentRun, RunEvent } from '../../types/database';
import { listRunLogs } from '../runs/runApi';
import { toAgentEvents } from '../runs/runEventAdapters';

type RunLog = AgentRun & {
  run_events: RunEvent[];
};

export function LogsScreen() {
  const [logs, setLogs] = useState<RunLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    refreshLogs();
  }, []);

  async function refreshLogs() {
    setIsLoading(true);

    try {
      setLogs(await listRunLogs());
    } catch (error) {
      Alert.alert('Logs failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <View style={appStyles.featureStack}>
      <Panel>
        <View style={appStyles.panelHeader}>
          <View>
            <Text style={appStyles.panelTitle}>Run logs</Text>
            <Text style={appStyles.panelSubtitle}>Every persisted agent run and event stream in one screen.</Text>
          </View>
          <TouchableOpacity style={appStyles.actionButton} onPress={refreshLogs}>
            <Text style={appStyles.actionButtonText}>{isLoading ? 'Loading' : 'Refresh'}</Text>
          </TouchableOpacity>
        </View>
      </Panel>

      {logs.length === 0 ? (
        <Panel>
          <Text style={appStyles.note}>No logs yet. Send a chat message to create the first agent run.</Text>
        </Panel>
      ) : null}

      {logs.map((run) => (
        <Panel key={run.id}>
          <View>
            <Text style={appStyles.panelTitle}>{run.model_name ?? 'agent run'}</Text>
            <Text style={appStyles.panelSubtitle}>
              {run.status} / {new Date(run.created_at).toLocaleString()} / {run.latency_ms ?? 0}ms
            </Text>
          </View>
          <AgentEventList events={toAgentEvents(run.run_events ?? [])} />
        </Panel>
      ))}
    </View>
  );
}
