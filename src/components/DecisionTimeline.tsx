import { Text, View } from 'react-native';

import { appStyles } from '../styles';
import type { DecisionMoment } from '../types/agentAnalytics';

type DecisionTimelineProps = {
  moments: DecisionMoment[];
};

export function DecisionTimeline({ moments }: DecisionTimelineProps) {
  return (
    <View style={appStyles.timeline}>
      {moments.map((moment) => (
        <View key={moment.id} style={appStyles.timelineItem}>
          <Text style={appStyles.timelineTime}>{moment.time}</Text>
          <View style={appStyles.timelineCopy}>
            <Text style={appStyles.eventTitle}>{moment.title}</Text>
            <Text style={appStyles.eventDetail}>{moment.description}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}
