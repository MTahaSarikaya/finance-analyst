import type { PropsWithChildren } from 'react';
import { View } from 'react-native';

import { appStyles } from '../styles';

export function Panel({ children }: PropsWithChildren) {
  return <View style={appStyles.panel}>{children}</View>;
}
