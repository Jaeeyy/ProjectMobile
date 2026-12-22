import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useReportStore } from '@/store/useReportStore';

export default function TabsLayout() {
  const pendingQueueCount = useReportStore((s) => s.pendingQueueCount);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#0F3D3E',
        tabBarInactiveTintColor: '#64748B',
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E2E8F0',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Peta & Daftar',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="map"
              size={size}
              color={typeof color === 'string' ? color : '#64748B'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="create"
        options={{
          title: 'Buat Laporan',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="add-circle"
              size={size}
              color={typeof color === 'string' ? color : '#64748B'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="vault"
        options={{
          title: 'Vault Lokal',
          tabBarBadge: pendingQueueCount > 0 ? pendingQueueCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: '#D97706',
            color: '#FFFFFF',
            fontSize: 10,
            fontWeight: '800',
          },
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="folder-open"
              size={size}
              color={typeof color === 'string' ? color : '#64748B'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="security"
        options={{
          title: 'Keamanan',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="shield-checkmark"
              size={size}
              color={typeof color === 'string' ? color : '#64748B'}
            />
          ),
        }}
      />
    </Tabs>
  );
}
