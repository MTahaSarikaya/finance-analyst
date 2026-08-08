import { Text, View } from 'react-native';

import { appStyles } from '../styles';
import type { TopicNode } from '../types/agentAnalytics';

type TopicMapProps = {
  topics: TopicNode[];
};

export function TopicMap({ topics }: TopicMapProps) {
  return (
    <View style={appStyles.topicMap}>
      {topics.map((topic) => (
        <View key={topic.id} style={[appStyles.topicNode, { flexBasis: `${Math.max(topic.weight, 42)}%` }]}>
          <Text style={appStyles.topicLabel}>{topic.label}</Text>
          <Text style={appStyles.topicWeight}>{topic.weight}</Text>
        </View>
      ))}
    </View>
  );
}
