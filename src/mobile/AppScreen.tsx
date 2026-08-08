import type { PropsWithChildren } from 'react';
import { SafeAreaView, ScrollView } from 'react-native';

import { appStyles } from '../styles';

export function AppScreen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView style={appStyles.safeArea}>
      <ScrollView contentContainerStyle={appStyles.container}>{children}</ScrollView>
    </SafeAreaView>
  );
}
