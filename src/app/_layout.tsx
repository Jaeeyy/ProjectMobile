import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { useReportStore } from '@/store/useReportStore';
import { useSecurityStore } from '@/store/useSecurityStore';

function AppBootstrapShell() {
  const hydrateReportsFromVault = useReportStore(
    (s) => s.hydrateReportsFromVault
  );
  const initializeSecurityAndVault = useSecurityStore(
    (s) => s.initializeSecurityAndVault
  );

  useRealtimeSync();

  useEffect(() => {
    void hydrateReportsFromVault();
    void initializeSecurityAndVault();
  }, [hydrateReportsFromVault, initializeSecurityAndVault]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: '#0F3D3E' },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '800' },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="report/[id]"
          options={{
            title: 'Detail Laporan Warga',
            headerBackTitle: 'Peta',
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppBootstrapShell />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
