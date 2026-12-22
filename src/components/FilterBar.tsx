import React, { memo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CATEGORY_LIST,
  RADIUS_OPTIONS,
  RadiusFilterKm,
  ReportCategory,
  ReportStatus,
} from '@/types/report';

const STATUS_FILTER_OPTIONS: {
  label: string;
  value: ReportStatus | 'semua';
}[] = [
  { label: 'Semua Status', value: 'semua' },
  { label: 'Dilaporkan', value: 'dilaporkan' },
  { label: 'Diproses', value: 'diproses' },
  { label: 'Selesai', value: 'selesai' },
];

export interface FilterBarProps {
  searchQuery: string;
  selectedCategory: ReportCategory | 'semua';
  radiusFilterKm: RadiusFilterKm;
  statusFilter: ReportStatus | 'semua';
  isFiltering: boolean;
  onChangeSearch: (query: string) => void;
  onSelectCategory: (category: ReportCategory | 'semua') => void;
  onSelectRadius: (radius: RadiusFilterKm) => void;
  onSelectStatus: (status: ReportStatus | 'semua') => void;
  onResetFilters: () => void;
}

function FilterBarComponent({
  searchQuery,
  selectedCategory,
  radiusFilterKm,
  statusFilter,
  isFiltering,
  onChangeSearch,
  onSelectCategory,
  onSelectRadius,
  onSelectStatus,
  onResetFilters,
}: FilterBarProps) {
  const hasActiveFilter =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'semua' ||
    radiusFilterKm !== null ||
    statusFilter !== 'semua';

  return (
    <View style={styles.container}>
      {/* Kotak Pencarian Reaktif RxJS (debounceTime + distinctUntilChanged + switchMap) */}
      <View style={styles.searchBox}>
        <Ionicons name="search" size={16} color="#64748B" />
        <TextInput
          value={searchQuery}
          onChangeText={onChangeSearch}
          placeholder="Cari jalan, banjir, PJU, atau alamat (RxJS Debounce)..."
          placeholderTextColor="#94A3B8"
          style={styles.searchInput}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel="Cari laporan warga"
        />
        {isFiltering && <ActivityIndicator size="small" color="#0F3D3E" />}
        {searchQuery.length > 0 && (
          <Pressable
            onPress={() => onChangeSearch('')}
            hitSlop={8}
            accessibilityLabel="Bersihkan kata kunci pencarian"
          >
            <Ionicons name="close-circle" size={17} color="#94A3B8" />
          </Pressable>
        )}
      </View>

      {/* Baris Filter Radius Haversine: Semua, 1 km, 3 km, 5 km (Presentasi Week 9 Slide 6) */}
      <View style={styles.radiusRow}>
        <Text style={styles.radiusLabel}>Radius:</Text>
        <View style={styles.radiusChips}>
          {RADIUS_OPTIONS.map((opt) => {
            const active = radiusFilterKm === opt.value;
            return (
              <Pressable
                key={String(opt.value)}
                onPress={() => onSelectRadius(opt.value)}
                style={[styles.radiusChip, active && styles.radiusChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    styles.radiusChipText,
                    active && styles.radiusChipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {hasActiveFilter && (
          <Pressable onPress={onResetFilters} style={styles.resetBtn}>
            <Text style={styles.resetBtnText}>Reset</Text>
          </Pressable>
        )}
      </View>

      {/* Baris Filter 6 Kategori Laporan (Presentasi Week 9 Slide 4) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryScroll}
      >
        <Pressable
          onPress={() => onSelectCategory('semua')}
          style={[
            styles.categoryChip,
            selectedCategory === 'semua' && styles.categoryChipAllActive,
          ]}
        >
          <Text
            style={[
              styles.categoryChipText,
              selectedCategory === 'semua' && styles.categoryChipTextAllActive,
            ]}
          >
            Semua Kategori
          </Text>
        </Pressable>

        { CATEGORY_LIST.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <Pressable
              key={cat.id}
              onPress={() => onSelectCategory(cat.id)}
              style={[
                styles.categoryChip,
                active && {
                  backgroundColor: cat.color,
                  borderColor: cat.color,
                },
              ]}
            >
              <View
                style={[
                  styles.colorDot,
                  { backgroundColor: active ? '#FFFFFF' : cat.color },
                ]}
              />
              <Text
                style={[
                  styles.categoryChipText,
                  active && { color: '#FFFFFF' },
                ]}
              >
                {cat.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {/* Baris Filter Status Penanganan */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.statusScroll}
      >
        {STATUS_FILTER_OPTIONS.map((opt) => {
          const active = statusFilter === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onSelectStatus(opt.value)}
              style={[styles.statusChip, active && styles.statusChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[
                  styles.statusChipText,
                  active && styles.statusChipTextActive,
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export const FilterBar = memo(FilterBarComponent);

const styles = StyleSheet.create({
  container: {
    gap: 8,
    paddingVertical: 6,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 11,
    height: 41,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  radiusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  radiusLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  radiusChips: {
    flexDirection: 'row',
    gap: 6,
    flex: 1,
  },
  radiusChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  radiusChipActive: {
    backgroundColor: '#0F3D3E',
    borderColor: '#0F3D3E',
  },
  radiusChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  radiusChipTextActive: {
    color: '#FFFFFF',
  },
  resetBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  resetBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B91C1C',
  },
  categoryScroll: {
    gap: 7,
    paddingRight: 8,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryChipAllActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  categoryChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  categoryChipTextAllActive: {
    color: '#FFFFFF',
  },
  statusScroll: {
    gap: 6,
    paddingRight: 8,
  },
  statusChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusChipActive: {
    backgroundColor: '#334155',
    borderColor: '#334155',
  },
  statusChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
  },
  statusChipTextActive: {
    color: '#FFFFFF',
  },
});
