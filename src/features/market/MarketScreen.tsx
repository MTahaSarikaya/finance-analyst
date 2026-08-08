import { useMemo, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { BarChart } from '../../components/BarChart';
import { Panel } from '../../components/Panel';
import { appStyles } from '../../styles';
import { assetToMetric, marketAssets, marketComments, type MarketAsset } from './marketData';

type Period = '1m' | '3m' | '6m' | '1y';

const periods: Period[] = ['1m', '3m', '6m', '1y'];

export function MarketScreen() {
  const [period, setPeriod] = useState<Period>('3m');
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>(['NVDA', 'BTC', 'TSLA']);
  const [focusedSymbol, setFocusedSymbol] = useState<string | null>('NVDA');

  const selectedAssets = useMemo(
    () => marketAssets.filter((asset) => selectedSymbols.includes(asset.symbol)),
    [selectedSymbols],
  );

  const metrics = selectedAssets.map((asset) => assetToMetric(asset, period));
  const selectedComments = marketComments.filter((comment) => selectedSymbols.includes(comment.symbol));
  const groupedComments = groupComments(selectedComments);

  function toggleSymbol(symbol: string) {
    setSelectedSymbols((current) => {
      if (current.includes(symbol)) {
        const next = current.filter((item) => item !== symbol);
        setFocusedSymbol((focused) => focused === symbol ? (next[0] ?? null) : focused);
        return next;
      }

      const next = [...current, symbol].slice(-5);
      setFocusedSymbol(symbol);
      return next;
    });
  }

  function focusMetric(item: { label: string; value: number }) {
    setFocusedSymbol(item.label);
  }

  const focusedAsset = selectedAssets.find((asset) => asset.symbol === focusedSymbol);
  const focusedMetric = metrics.find((metric) => metric.label === focusedSymbol);

  return (
    <View style={appStyles.featureStack}>
      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>Compare stocks and crypto</Text>
          <Text style={appStyles.panelSubtitle}>Select assets, then compare 1m, 3m, 6m, or 1y change.</Text>
        </View>

        <View style={appStyles.chipRow}>
          {marketAssets.map((asset) => (
            <TouchableOpacity
              key={asset.symbol}
              style={[appStyles.conversationChip, selectedSymbols.includes(asset.symbol) && appStyles.conversationChipActive]}
              onPress={() => toggleSymbol(asset.symbol)}
            >
              <Text style={[appStyles.conversationChipText, selectedSymbols.includes(asset.symbol) && appStyles.conversationChipTextActive]}>
                {asset.symbol}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={appStyles.tabBar}>
          {periods.map((nextPeriod) => (
            <TouchableOpacity
              key={nextPeriod}
              style={[appStyles.tabButton, period === nextPeriod && appStyles.tabButtonActive]}
              onPress={() => setPeriod(nextPeriod)}
            >
              <Text style={[appStyles.tabButtonText, period === nextPeriod && appStyles.tabButtonTextActive]}>{nextPeriod.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </Panel>

      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>{period.toUpperCase()} relative change</Text>
          <Text style={appStyles.panelSubtitle}>Prototype snapshot data; live providers can replace this dataset later.</Text>
        </View>
        <BarChart data={metrics} onSelect={focusMetric} selectedLabel={focusedSymbol ?? undefined} />
        {focusedAsset && focusedMetric ? (
          <View style={appStyles.chartCallout}>
            <View style={[appStyles.chartCalloutDot, { backgroundColor: focusedMetric.value >= 0 ? '#65D6A0' : '#F48787' }]} />
            <Text style={appStyles.chartCalloutText}>{focusedAsset.name} ({focusedAsset.symbol})</Text>
            <Text style={[appStyles.chartCalloutValue, focusedMetric.value < 0 && appStyles.sourcePriceDown]}>
              {focusedMetric.value > 0 ? '+' : ''}{focusedMetric.value.toFixed(1)}%
            </Text>
          </View>
        ) : null}
        <View style={appStyles.chartAssetList}>
          {selectedAssets.map((asset) => {
            const metric = metrics.find((item) => item.label === asset.symbol);
            if (!metric) return null;
            return (
              <View key={asset.symbol} style={[appStyles.chartAssetRow, focusedSymbol === asset.symbol && appStyles.chartAssetRowActive]}>
                <TouchableOpacity style={appStyles.chartAssetSelect} onPress={() => focusMetric(metric)}>
                  <View style={[appStyles.chartCalloutDot, { backgroundColor: metric.value >= 0 ? '#65D6A0' : '#F48787' }]} />
                  <Text style={appStyles.chartAssetName}>{asset.name} ({asset.symbol})</Text>
                  <Text style={[appStyles.chartAssetValue, metric.value < 0 && appStyles.sourcePriceDown]}>
                    {metric.value > 0 ? '+' : ''}{metric.value.toFixed(1)}%
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => toggleSymbol(asset.symbol)} style={appStyles.chartRemoveButton} accessibilityLabel={`Remove ${asset.symbol}`}>
                  <Text style={appStyles.chartRemoveText}>×</Text>
                </TouchableOpacity>
              </View>
            );
          })}
          {!selectedAssets.length ? <Text style={appStyles.note}>Select an asset above to add it back to the comparison.</Text> : null}
        </View>
      </Panel>

      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>Selected asset answers</Text>
          <Text style={appStyles.panelSubtitle}>These are based on the assets you select, not only trending symbols.</Text>
        </View>
        <View style={appStyles.list}>
          {selectedAssets.map((asset) => (
            <AssetRow key={asset.symbol} asset={asset} />
          ))}
        </View>
      </Panel>

      <Panel>
        <View>
          <Text style={appStyles.panelTitle}>Comment groups</Text>
          <Text style={appStyles.panelSubtitle}>Comments are grouped by topic and can be charted when you ask in chat.</Text>
        </View>
        <BarChart data={Object.entries(groupedComments).map(([label, value]) => ({ label, value }))} />
        <View style={appStyles.list}>
          {Object.entries(groupedComments).map(([topic, count]) => (
            <Text key={topic} style={appStyles.note}>
              {topic}: {count} comments
            </Text>
          ))}
        </View>
      </Panel>
    </View>
  );
}

function AssetRow({ asset }: { asset: MarketAsset }) {
  return (
    <View style={appStyles.sourceRow}>
      <View style={appStyles.sourceCopy}>
        <Text style={appStyles.eventTitle}>
          {asset.symbol} / {asset.name}
        </Text>
        <Text style={appStyles.eventDetail}>
          {asset.type} / {asset.watchers.toLocaleString()} watchers / 1Y {asset.change1y > 0 ? '+' : ''}
          {asset.change1y.toFixed(1)}%
        </Text>
      </View>
      <Text style={[appStyles.sourcePrice, asset.change1m < 0 && appStyles.sourcePriceDown]}>${asset.price.toLocaleString()}</Text>
    </View>
  );
}

function groupComments(comments: typeof marketComments) {
  return comments.reduce<Record<string, number>>((groups, comment) => {
    groups[comment.topic] = (groups[comment.topic] ?? 0) + 1;
    return groups;
  }, {});
}
