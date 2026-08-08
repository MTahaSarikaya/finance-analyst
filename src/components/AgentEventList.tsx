import { Text, View } from 'react-native';

import { appStyles } from '../styles';
import type { AgentEvent } from '../types/agentAnalytics';

type AgentEventListProps = {
  events: AgentEvent[];
};

const statusLabels: Record<AgentEvent['status'], string> = {
  done: 'Done',
  running: 'Running',
  waiting: 'Approval',
};

export function AgentEventList({ events }: AgentEventListProps) {
  return (
    <View style={appStyles.list}>
      {events.map((event) => (
        <View key={event.id} style={appStyles.eventRow}>
          <View style={[appStyles.statusDot, appStyles[`status_${event.status}`]]} />
          <View style={appStyles.eventBody}>
            <View style={appStyles.eventTopline}>
              <Text style={appStyles.eventTitle}>{event.title}</Text>
              <Text style={appStyles.eventTime}>{event.timestamp}</Text>
            </View>
            <Text style={appStyles.eventDetail}>{event.detail}</Text>
            <Text style={appStyles.eventStatus}>{statusLabels[event.status]}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}
