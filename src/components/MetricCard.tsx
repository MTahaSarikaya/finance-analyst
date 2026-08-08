import { Text, View } from 'react-native';

import { appStyles } from '../styles';

type MetricCardProps = {
  label: string;
  value: string;
};

export function MetricCard({ label, value }: MetricCardProps) {
  return (
    <View style={appStyles.metric}>
      <Text style={appStyles.metricValue}>{value}</Text>
      <Text style={appStyles.metricLabel}>{label}</Text>
    </View>
  );
}
