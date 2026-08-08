import { create } from 'zustand';

export type ChartRange = '1D' | '1M' | '3M' | 'YTD' | '1Y';

type ChartState = {
  range: ChartRange;
  setRange: (range: ChartRange) => void;
};

export const useChartStore = create<ChartState>((set) => ({
  range: '3M',
  setRange: (range) => set({ range }),
}));
