import { StyleSheet, Text, TouchableOpacity, View, type DimensionValue } from 'react-native';

import { colors, radii, spacing } from '../theme';
import type { MetricPoint } from '../types/metrics';

type BarChartProps = {
  data: MetricPoint[];
  onSelect?: (item: MetricPoint) => void;
  selectedLabel?: string;
};

export function BarChart({ data, onSelect, selectedLabel }: BarChartProps) {
  const maxValue = Math.max(...data.map((item) => Math.abs(item.value)), 1);

  return (
    <View style={styles.chart} accessibilityLabel="Monthly metric bar chart">
      {data.map((item) => {
        const height = `${Math.max((Math.abs(item.value) / maxValue) * 100, 8)}%` as DimensionValue;

        return (
          <TouchableOpacity
            key={item.label}
            style={[styles.barGroup, selectedLabel === item.label && styles.barGroupSelected]}
            onPress={() => onSelect?.(item)}
            disabled={!onSelect}
            accessibilityRole={onSelect ? 'button' : undefined}
            accessibilityLabel={`${item.label} ${item.value}%`}
          >
            <View style={styles.barTrack}>
              <View style={[styles.bar, item.value < 0 && styles.barNegative, { height }]} />
            </View>
            <Text style={styles.value}>{item.value}</Text>
            <Text style={styles.label}>{item.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: {
    height: 220,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  barGroup: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
  barTrack: {
    width: '100%',
    maxWidth: 36,
    height: 150,
    justifyContent: 'flex-end',
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  bar: {
    width: '100%',
    borderTopLeftRadius: radii.sm,
    borderTopRightRadius: radii.sm,
    backgroundColor: colors.primary,
  },
  barNegative: {
    backgroundColor: colors.danger,
  },
  value: {
    minHeight: 18,
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
