export const colors = { surface: '#121720', border: '#283140', text: '#F5F7FA', muted: '#8D98AA', green: '#65D6A0' };

export const styles = {
  wrapper: { width: '100%' as const },
  rangeButtons: { flexDirection: 'row' as const, justifyContent: 'flex-end' as const, gap: 6, marginBottom: 10 },
  rangeButton: { borderWidth: 1, borderColor: colors.border, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 6 },
  rangeButtonActive: { borderColor: colors.green, backgroundColor: '#182A25' },
  rangeText: { color: colors.muted, fontSize: 11, fontWeight: '800' as const },
  rangeTextActive: { color: colors.green },
  chartFrame: { width: '100%' as const, height: 300, position: 'relative' as const, overflow: 'hidden' as const },
  chartHost: { width: '100%' as const, height: 300 },
  axis: { position: 'absolute' as const, left: 8, top: 8, bottom: 30, justifyContent: 'space-between' as const },
  axisText: { color: colors.text, fontSize: 11, fontWeight: '700' as const, backgroundColor: 'rgba(18, 23, 32, 0.82)', paddingHorizontal: 4 },
  currentTag: { position: 'absolute' as const, right: 8, top: 8, backgroundColor: '#1B332A', borderRadius: 5, paddingHorizontal: 7, paddingVertical: 4 },
  currentText: { color: colors.green, fontSize: 12, fontWeight: '900' as const },
  hoverTooltip: { position: 'absolute' as const, left: 16, top: 14, backgroundColor: '#0B0E13', borderWidth: 1, borderColor: colors.green, borderRadius: 6, paddingHorizontal: 9, paddingVertical: 6 },
  hoverTime: { color: colors.muted, fontSize: 10 },
  hoverPrice: { color: colors.text, fontSize: 14, fontWeight: '900' as const, marginTop: 2 },
};
