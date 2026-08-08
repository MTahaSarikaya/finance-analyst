import { Text, View } from 'react-native';

import { appStyles } from '../styles';
import type { SpecialistAgent } from '../types/agentAnalytics';

type AgentLoadListProps = {
  agents: SpecialistAgent[];
};

export function AgentLoadList({ agents }: AgentLoadListProps) {
  return (
    <View style={appStyles.list}>
      {agents.map((agent) => (
        <View key={agent.id} style={appStyles.agentRow}>
          <View style={appStyles.agentCopy}>
            <Text style={appStyles.eventTitle}>{agent.name}</Text>
            <Text style={appStyles.eventDetail}>{agent.role}</Text>
          </View>
          <View style={appStyles.loadTrack}>
            <View style={[appStyles.loadFill, { width: `${agent.load}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}
