import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  ListRenderItemInfo,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { VaultDocumentItem, VaultDocumentKind } from '@/types/report';
import {
  formatBytes,
  isRenderableVaultPhotoUri,
  vaultService,
} from '@/services/vaultService';
import { useSecurityStore } from '@/store/useSecurityStore';
import { useReportStore } from '@/store/useReportStore';
import { useNetworkStore } from '@/store/useNetworkStore';
import { SkeletonLoader } from '@/components/SkeletonLoader';

const KIND_META: Record<
  VaultDocumentKind,
  {
    label: string;
    color: string;
    bg: string;
    icon:
      | 'camera'
      | 'code-slash'
      | 'cloud-offline'
      | 'document-text'
      | 'shield-checkmark'
      | 'layers';
  }
> = {
  watermarked_photo: {
    label: 'Foto Watermark',
    color: '#0369A1',
    bg: '#E0F2FE',
    icon: 'camera',
  },
  photo_metadata: {
    label: 'Metadata Forensik Foto',
    color: '#0284C7',
    bg: '#F0F9FF',
    icon: 'code-slash',
  },
  offline_queue: {
    label: 'Antrean Offline',
    color: '#B45309',
    bg: '#FEF3C7',
    icon: 'cloud-offline',
  },
  exported_report: {
    label: 'Arsip Bukti Laporan',
    color: '#0F3D3E',
    bg: '#E6F4F1',
    icon: 'document-text',
  },
  disaster_sop: {
    label: 'SOP Mitigasi SDG 11',
    color: '#B91C1C',
    bg: '#FEE2E2',
    icon: 'shield-checkmark',
  },
  cache_snapshot: {
    label: 'Snapshot Cache Lokal',
    color: '#6D28D9',
    bg: '#EDE9FE',
    icon: 'layers',
  },
};

interface VaultDocumentCardProps {
  item: VaultDocumentItem;
  isWide: boolean;
  onPreview: (item: VaultDocumentItem) => void;
  onDelete: (uri: string) => void;
}

const VaultDocumentCard = memo(function VaultDocumentCardComponent({
  item,
  isWide,
  onPreview,
  onDelete,
}: VaultDocumentCardProps) {
  const meta = KIND_META[item.kind];
  const isProtectedCoreFile =
    item.kind === 'cache_snapshot' ||
    item.kind === 'disaster_sop' ||
    item.kind === 'offline_queue';

  const handlePreview = useCallback(() => {
    onPreview(item);
  }, [item, onPreview]);

  const handleDelete = useCallback(() => {
    onDelete(item.uri);
  }, [item.uri, onDelete]);

  return (
    <View style={[styles.docCard, isWide && styles.docCardWide]}>
      <View style={styles.docTop}>
        <View style={[styles.iconBox, { backgroundColor: meta.bg }]}>
          <Ionicons name={meta.icon} size={18} color={meta.color} />
        </View>
        <View style={styles.docInfo}>
          <Text style={styles.docName} numberOfLines={1}>
            {item.fileName}
          </Text>
          <Text style={styles.docSub}>
            {meta.label} · {formatBytes(item.sizeBytes)}
          </Text>
        </View>
      </View>

      <Text style={styles.docUri} numberOfLines={1}>
        {item.uri}
      </Text>

      <View style={styles.docActions}>
        <Pressable
          onPress={handlePreview}
          style={styles.previewBtn}
          accessibilityRole="button"
          accessibilityLabel={`Inspeksi berkas ${item.fileName}`}
        >
          <Ionicons name="eye-outline" size={14} color="#0F3D3E" />
          <Text style={styles.previewBtnText}>Inspeksi</Text>
        </Pressable>

        {!isProtectedCoreFile && (
          <Pressable
            onPress={handleDelete}
            style={styles.deleteBtn}
            accessibilityRole="button"
            accessibilityLabel={`Hapus berkas ${item.fileName}`}
          >
            <Ionicons name="trash-outline" size={14} color="#B91C1C" />
            <Text style={styles.deleteBtnText}>Hapus</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});

export function VaultScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isWide = width > height || width >= 700;

  const vaultSandboxUri = useSecurityStore((s) => s.vaultSandboxUri);
  const vaultDocuments = useSecurityStore((s) => s.vaultDocuments);
  const vaultTotalBytes = useSecurityStore((s) => s.vaultTotalBytes);
  const isVaultLoading = useSecurityStore((s) => s.isVaultLoading);
  const refreshVaultInventory = useSecurityStore((s) => s.refreshVaultInventory);
  const deleteVaultDocumentByUri = useSecurityStore(
    (s) => s.deleteVaultDocumentByUri
  );
  const exportReportToScopedVault = useSecurityStore(
    (s) => s.exportReportToScopedVault
  );

  const reports = useReportStore((s) => s.reports);
  const pendingQueueCount = useReportStore((s) => s.pendingQueueCount);
  const flushOfflineQueue = useReportStore((s) => s.flushOfflineQueue);
  const isEffectiveOnline = useNetworkStore((s) => s.isEffectiveOnline);

  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    content: string;
    imageUri?: string;
  } | null>(null);

  useEffect(() => {
    void refreshVaultInventory();
  }, [refreshVaultInventory]);

  const handlePreviewFile = useCallback(async (item: VaultDocumentItem) => {
    if (item.kind === 'watermarked_photo') {
      const canDisplayBitmap = isRenderableVaultPhotoUri(
        item.uri,
        item.fileName
      );
      setPreviewDoc({
        title: item.fileName,
        imageUri: canDisplayBitmap ? item.uri : undefined,
        content: `Berkas foto ber-watermark di Scoped Storage:\n\nPath Relatif: ${item.relativePath}\nURI: ${item.uri}\nUkuran: ${formatBytes(
          item.sizeBytes
        )}\nWaktu: ${item.createdAt}`,
      });
      return;
    }

    const text = await vaultService.readDocumentPreviewText(item.relativePath);
    setPreviewDoc({
      title: item.fileName,
      content:
        text ??
        `Berkas media biner tersimpan aman di Scoped Storage:\n\nPath Relatif: ${item.relativePath}\nURI: ${item.uri}\nUkuran: ${formatBytes(
          item.sizeBytes
        )}\nWaktu: ${item.createdAt}`,
    });
  }, []);

  const handleExportLatestReport = useCallback(async () => {
    const target = reports[0];
    if (!target) return;
    await exportReportToScopedVault(target);
  }, [exportReportToScopedVault, reports]);

  const handleSyncQueue = useCallback(async () => {
    await flushOfflineQueue();
    await refreshVaultInventory();
  }, [flushOfflineQueue, refreshVaultInventory]);

  const handleRefreshVault = useCallback(() => {
    void refreshVaultInventory();
  }, [refreshVaultInventory]);

  const handleClosePreviewModal = useCallback(() => {
    setPreviewDoc(null);
  }, []);

  const handleDeleteDocument = useCallback(
    (uri: string) => {
      void deleteVaultDocumentByUri(uri);
    },
    [deleteVaultDocumentByUri]
  );

  const handlePreviewAsync = useCallback(
    (item: VaultDocumentItem) => {
      void handlePreviewFile(item);
    },
    [handlePreviewFile]
  );

  const keyExtractor = useCallback((item: VaultDocumentItem) => item.id, []);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<VaultDocumentItem>) => (
      <VaultDocumentCard
        item={item}
        isWide={isWide}
        onPreview={handlePreviewAsync}
        onDelete={handleDeleteDocument}
      />
    ),
    [handleDeleteDocument, handlePreviewAsync, isWide]
  );

  const listEmptyComponent = useMemo(
    () => (
      <View style={styles.emptyVaultBox}>
        <Ionicons name="folder-open-outline" size={30} color="#94A3B8" />
        <Text style={styles.emptyVaultTitle}>Belum ada dokumen di Vault</Text>
        <Text style={styles.emptyVaultDesc}>
          Arsipkan laporan warga atau lampirkan foto ber-watermark untuk
          menyimpan bukti lokal secara aman di sandbox aplikasi.
        </Text>
      </View>
    ),
    []
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Scoped Storage Document Vault</Text>
          <Text style={styles.subtitle}>
            Milestone 2 · Sandbox aplikasi (expo-file-system Paths.document)
          </Text>
        </View>
        <Pressable
          onPress={handleRefreshVault}
          style={styles.refreshBtn}
          accessibilityRole="button"
          accessibilityLabel="Segarkan isi Document Vault"
        >
          <Ionicons name="refresh" size={17} color="#0F3D3E" />
        </Pressable>
      </View>

      {/* Ringkasan Kapasitas & URI Sandbox */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryMetrics}>
          <View style={styles.metricBlock}>
            <Text style={styles.metricValue}>{vaultDocuments.length}</Text>
            <Text style={styles.metricLabel}>Berkas Sandbox</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricBlock}>
            <Text style={styles.metricValue}>
              {formatBytes(vaultTotalBytes)}
            </Text>
            <Text style={styles.metricLabel}>Ruang Terpakai</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricBlock}>
            <Text
              style={[
                styles.metricValue,
                pendingQueueCount > 0 && { color: '#B45309' },
              ]}
            >
              {pendingQueueCount}
            </Text>
            <Text style={styles.metricLabel}>Antrean Offline</Text>
          </View>
        </View>

        <Text style={styles.sandboxPath} numberOfLines={2}>
          Sandbox URI: {vaultSandboxUri}
        </Text>

        <View style={styles.quickActionRow}>
          <Pressable
            onPress={() => void handleExportLatestReport()}
            style={styles.exportActionBtn}
            accessibilityRole="button"
            accessibilityLabel="Arsipkan laporan terbaru ke JSON"
          >
            <Ionicons name="download-outline" size={15} color="#FFFFFF" />
            <Text style={styles.exportActionText}>
              Arsipkan Laporan Terbaru (.json)
            </Text>
          </Pressable>

          {pendingQueueCount > 0 && (
            <Pressable
              onPress={() => void handleSyncQueue()}
              disabled={!isEffectiveOnline}
              style={[
                styles.syncActionBtn,
                !isEffectiveOnline && { opacity: 0.5 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Sinkronkan antrean laporan offline"
            >
              <Ionicons name="cloud-upload-outline" size={15} color="#FFFFFF" />
              <Text style={styles.exportActionText}>Sinkronkan</Text>
            </Pressable>
          )}
        </View>
      </View>

      {isVaultLoading && vaultDocuments.length === 0 ? (
        <SkeletonLoader showMapPlaceholder={false} cardCount={3} />
      ) : (
        <FlatList
          key={isWide ? 'vault-grid-2' : 'vault-list-1'}
          numColumns={isWide ? 2 : 1}
          data={vaultDocuments}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          columnWrapperStyle={isWide ? styles.columnWrap : undefined}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={listEmptyComponent}
        />
      )}

      {/* Modal Inspeksi Isi Dokumen Sandbox */}
      <Modal
        visible={Boolean(previewDoc)}
        transparent
        animationType="fade"
        onRequestClose={handleClosePreviewModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {previewDoc?.title}
              </Text>
              <Pressable
                onPress={handleClosePreviewModal}
                accessibilityRole="button"
                accessibilityLabel="Tutup inspeksi dokumen"
              >
                <Ionicons name="close-circle" size={24} color="#64748B" />
              </Pressable>
            </View>
            {previewDoc?.imageUri && (
              <Image
                source={{ uri: previewDoc.imageUri }}
                style={styles.modalPreviewImage}
                resizeMode="contain"
              />
            )}
            <ScrollView style={styles.modalScroll}>
              <Text style={styles.modalCodeText}>{previewDoc?.content}</Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 11.5,
    color: '#475569',
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
    marginBottom: 10,
  },
  summaryMetrics: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  metricBlock: {
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F3D3E',
  },
  metricLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E2E8F0',
  },
  sandboxPath: {
    fontSize: 10.5,
    color: '#475569',
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: 8,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  exportActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F3D3E',
    paddingVertical: 10,
    borderRadius: 11,
  },
  syncActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#0284C7',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 11,
  },
  exportActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  columnWrap: {
    gap: 10,
  },
  listContent: {
    paddingBottom: 26,
    gap: 10,
  },
  docCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  docCardWide: {
    flex: 1,
  },
  docTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docInfo: {
    flex: 1,
  },
  docName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  docSub: {
    fontSize: 11,
    color: '#64748B',
  },
  docUri: {
    fontSize: 10,
    color: '#94A3B8',
  },
  docActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E6F4F1',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  previewBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F3D3E',
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  deleteBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B91C1C',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    padding: 18,
  },
  modalBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    maxHeight: '78%',
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  modalScroll: {
    backgroundColor: '#0F172A',
    borderRadius: 11,
    padding: 12,
  },
  modalPreviewImage: {
    width: '100%',
    height: 180,
    borderRadius: 11,
    backgroundColor: '#0F172A',
  },
  modalCodeText: {
    color: '#E2E8F0',
    fontSize: 11.5,
    lineHeight: 17,
  },
  emptyVaultBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyVaultTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  emptyVaultDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
  },
});
