import { Text, View } from 'react-native';

import { Panel } from '../../components/Panel';
import { appStyles } from '../../styles';
import { stocktwitsTrendingSymbols } from './stocktwitsData';

type StocktwitsPanelProps = {
  compact?: boolean;
};

export function StocktwitsPanel({ compact = false }: StocktwitsPanelProps) {
  const symbols = compact ? stocktwitsTrendingSymbols.slice(0, 3) : stocktwitsTrendingSymbols;

  return (
    <Panel>
      <View>
        <Text style={appStyles.panelTitle}>Stocktwits signal source</Text>
        <Text style={appStyles.panelSubtitle}>Market conversation data is staged for the future MCP/tool-proxy layer.</Text>
      </View>

      <View style={appStyles.list}>
        {symbols.map((symbol) => (
          <View key={symbol.symbol} style={appStyles.sourceRow}>
            <View style={appStyles.sourceRank}>
              <Text style={appStyles.sourceRankText}>{symbol.rank}</Text>
            </View>
            <View style={appStyles.sourceCopy}>
              <Text style={appStyles.eventTitle}>
                {symbol.symbol} / {symbol.title}
              </Text>
              <Text style={appStyles.eventDetail}>
                {symbol.watchers.toLocaleString()} watchers / {symbol.change > 0 ? '+' : ''}
                {symbol.change.toFixed(2)}%
              </Text>
            </View>
            <Text style={[appStyles.sourcePrice, symbol.change < 0 && appStyles.sourcePriceDown]}>${symbol.price.toFixed(2)}</Text>
          </View>
        ))}
      </View>
    </Panel>
  );
}
