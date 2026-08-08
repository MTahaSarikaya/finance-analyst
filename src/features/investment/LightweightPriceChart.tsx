import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AreaSeries, ColorType, createChart, LineStyle, type IChartApi, type UTCTimestamp } from 'lightweight-charts';

import type { Asset } from '../../lib/assets';
import { getIntradayPriceHistory } from '../../lib/assets';
import { useChartStore, type ChartRange } from './chartStore';
import { colors, styles } from './lightweightChartStyles';

const ranges: ChartRange[] = ['1D', '1M', '3M', 'YTD', '1Y'];

function rangeStart(range: ChartRange) {
  if (range === 'YTD') return new Date(new Date().getFullYear(), 0, 1).getTime();
  return Date.now() - ({ '1D': 2, '1M': 31, '3M': 92, '1Y': 365 }[range] ?? 92) * 86400000;
}

export function LightweightPriceChart({ asset }: { asset: Asset }) {
  const range = useChartStore((state) => state.range);
  const setRange = useChartStore((state) => state.setRange);
  const hostRef = useRef<View>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hover, setHover] = useState<{ time: string; value: number } | null>(null);
  const [intradayPoints, setIntradayPoints] = useState<Asset['priceHistory']['points']>([]);
  useEffect(() => {
    let active = true;
    if (range !== '1D') { setIntradayPoints([]); return () => { active = false; }; }
    getIntradayPriceHistory(asset.symbol).then((history) => { if (active) setIntradayPoints(history.points); }).catch(() => { if (active) setIntradayPoints([]); });
    return () => { active = false; };
  }, [asset.symbol, range]);
  const dailyPoints = useMemo(() => {
    const filtered = asset.priceHistory.points.filter((point) => new Date(point.date).getTime() >= rangeStart(range));
    return filtered.length >= 2 ? filtered : asset.priceHistory.points.slice(-2);
  }, [asset.priceHistory.points, range]);
  const selectedPoints = range === '1D' && intradayPoints.length >= 2 ? intradayPoints : dailyPoints;
  const points = selectedPoints.map((point) => ({
      time: Math.floor(new Date(point.date).getTime() / 1000) as UTCTimestamp,
      value: point.price,
    }));
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const current = values[values.length - 1] ?? asset.metrics.price;
  const ticks = Array.from({ length: 5 }, (_, index) => max - ((max - min) * index) / 4);
  const currentY = max === min ? 50 : Math.min(Math.max(((max - current) / (max - min)) * 100, 4), 88);

  useEffect(() => {
    const element = hostRef.current as unknown as HTMLElement | null;
    if (!element) return;
    const chart = createChart(element, {
      width: element.clientWidth || 900,
      height: 300,
      layout: { background: { type: ColorType.Solid, color: colors.surface }, textColor: colors.muted, fontFamily: 'Inter, system-ui, sans-serif' },
      grid: { vertLines: { color: colors.border }, horzLines: { color: colors.border, style: LineStyle.Dashed } },
      rightPriceScale: { visible: false },
      leftPriceScale: { visible: false },
      timeScale: { borderColor: colors.border, timeVisible: false, rightOffset: 2 },
      crosshair: { vertLine: { color: colors.green, width: 1, style: LineStyle.Dashed }, horzLine: { color: colors.green, width: 1, style: LineStyle.Dashed } },
    });
    const series = chart.addSeries(AreaSeries, { lineColor: colors.green, topColor: 'rgba(101, 214, 160, 0.30)', bottomColor: 'rgba(101, 214, 160, 0.02)', lineWidth: 2 });
    series.setData(points);
    chart.timeScale().fitContent();
    chart.subscribeCrosshairMove((param) => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (!param.point || !param.time) { setHover(null); return; }
      const point = param.seriesData.get(series) as { value?: number } | undefined;
      if (!point?.value) { setHover(null); return; }
      const time = typeof param.time === 'number' ? new Date(param.time * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : String(param.time);
      hoverTimerRef.current = setTimeout(() => setHover({ time, value: point.value as number }), 140);
    });
    chartRef.current = chart;
    const resize = () => chart.applyOptions({ width: element.clientWidth || 900 });
    window.addEventListener('resize', resize);
    return () => { window.removeEventListener('resize', resize); if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current); chart.remove(); chartRef.current = null; setHover(null); };
  }, [points]);

  return <View style={styles.wrapper}><View style={styles.rangeButtons}>{ranges.map((item) => <Pressable key={item} onPress={() => setRange(item)} style={[styles.rangeButton, range === item && styles.rangeButtonActive]}><Text style={[styles.rangeText, range === item && styles.rangeTextActive]}>{item}</Text></Pressable>)}</View><View style={styles.chartFrame}><View ref={hostRef} style={styles.chartHost} /><View style={[styles.axis, { pointerEvents: 'none' }]}>{ticks.map((tick) => <Text key={tick} style={styles.axisText}>{tick.toFixed(2)}</Text>)}</View><View style={[styles.currentTag, { top: `${currentY}%`, pointerEvents: 'none' }]}><Text style={styles.currentText}>{current.toFixed(2)}</Text></View>{hover ? <View style={[styles.hoverTooltip, { pointerEvents: 'none' }]}><Text style={styles.hoverTime}>{hover.time}</Text><Text style={styles.hoverPrice}>{hover.value.toFixed(2)}</Text></View> : null}</View></View>;
}
