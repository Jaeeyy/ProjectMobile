import { Platform } from 'react-native';
import {
  CivicReport,
  PhotoWatermarkMeta,
  VaultDocumentItem,
  VaultDocumentKind,
} from '@/types/report';

export interface RawVaultEntry {
  fileName: string;
  relativePath: string;
  uri: string;
  sizeBytes: number;
  createdAt: string;
}

export function normalizeNativeFileUri(uri: string): string {
  const trimmed = uri.trim();
  if (trimmed.startsWith('/')) {
    return `file://${trimmed}`;
  }
  return trimmed;
}

export interface VaultFileSystemAdapter {
  getBaseVaultUri: () => string;
  ensureStructure: () => Promise<void>;
  writeTextFile: (relativePath: string, content: string) => Promise<{ uri: string; sizeBytes: number }>;
  readTextFile: (relativePath: string) => Promise<string | null>;
  copyMediaToPhotos: (sourceUri: string, targetFileName: string) => Promise<{ uri: string; sizeBytes: number }>;
  listAllEntries: () => Promise<RawVaultEntry[]>;
  deleteByUri: (uri: string) => Promise<void>;
}

const DISASTER_SOP_CONTENT = `PANDUAN MITIGASI DARURAT KOMUNITAS — CIVICREPORT (SDG 11)
============================================================
1. Banjir & Genangan Ekstrem:
   - Matikan aliran listrik rumah jika air mulai memasuki ambang pintu.
   - Dokumentasikan tinggi genangan & titik sumbatan drainase melalui CivicReport.
   - Jauhi gardu listrik, tiang PJU bertegangan, dan arus selokan terbuka.

2. Tanah Longsor & Pergerakan Lereng:
   - Waspadai retakan tanah berbentuk tapal kuda dan rembesan air keruh mendadak.
   - Segera evakuasi warga rentan dari bawah tebing saat hujan lebat > 2 jam.

3. Kerusakan Jalan & Infrastruktur Kritis:
   - Ambil foto bukti dengan Watermark Koordinat dari tepi jalan yang aman.
   - Jangan berdiri di tengah lajur kendaraan aktif saat memotret.
`;

function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return str.length;
}

export function createMemoryVaultAdapter(
  baseUri = 'file:///scoped_sandbox/documentDirectory/civic_vault'
): VaultFileSystemAdapter {
  const files = new Map<string, { content: string; createdAt: string }>();

  const normalize = (rel: string) => rel.replace(/^\/+/, '');
  const toUri = (rel: string) => `${baseUri}/${normalize(rel)}`;

  return {
    getBaseVaultUri: () => baseUri,
    async ensureStructure() {
      // Virtual sandbox directory siap digunakan
    },
    async writeTextFile(relativePath: string, content: string) {
      const key = normalize(relativePath);
      files.set(key, {
        content,
        createdAt: files.get(key)?.createdAt ?? new Date().toISOString(),
      });
      return {
        uri: toUri(key),
        sizeBytes: utf8ByteLength(content),
      };
    },
    async readTextFile(relativePath: string) {
      const entry = files.get(normalize(relativePath));
      return entry ? entry.content : null;
    },
    async copyMediaToPhotos(sourceUri: string, targetFileName: string) {
      const key = normalize(`photos/${targetFileName}`);
      const payload = `MEDIA_REF:${sourceUri}`;
      files.set(key, {
        content: payload,
        createdAt: new Date().toISOString(),
      });
      return {
        uri: sourceUri.startsWith('data:') ? sourceUri : toUri(key),
        sizeBytes: Math.max(2048, payload.length),
      };
    },
    async listAllEntries() {
      const entries: RawVaultEntry[] = [];
      for (const [key, val] of files.entries()) {
        const parts = key.split('/');
        entries.push({
          fileName: parts[parts.length - 1] ?? key,
          relativePath: key,
          uri: toUri(key),
          sizeBytes: utf8ByteLength(val.content),
          createdAt: val.createdAt,
        });
      }
      return entries;
    },
    async deleteByUri(uri: string) {
      const prefix = `${baseUri}/`;
      if (uri.startsWith(prefix)) {
        const key = uri.slice(prefix.length);
        files.delete(key);
      }
    },
  };
}

function createNativeExpoVaultAdapter(): VaultFileSystemAdapter {
  if (Platform.OS === 'web') {
    return createMemoryVaultAdapter('file:///web_sandbox/documentDirectory/civic_vault');
  }

  try {
    // Gunakan API resmi Expo SDK 58 (Paths.document merupakan Scoped Storage documentDirectory)
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Directory, File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
    const rootDir = new Directory(Paths.document, 'civic_vault');
    const photosDir = new Directory(rootDir, 'photos');
    const exportsDir = new Directory(rootDir, 'exports');

    const resolveFile = (relativePath: string) => {
      const segments = relativePath.replace(/^\/+/, '').split('/');
      return new File(rootDir, ...segments);
    };

    return {
      getBaseVaultUri: () => rootDir.uri,
      async ensureStructure() {
        rootDir.create({ idempotent: true, intermediates: true });
        photosDir.create({ idempotent: true, intermediates: true });
        exportsDir.create({ idempotent: true, intermediates: true });
      },
      async writeTextFile(relativePath: string, content: string) {
        await this.ensureStructure();
        const file = resolveFile(relativePath);
        if (!file.exists) {
          file.create({ intermediates: true, overwrite: true });
        }
        await file.write(content);
        return {
          uri: file.uri,
          sizeBytes: file.size || content.length,
        };
      },
      async readTextFile(relativePath: string) {
        await this.ensureStructure();
        const file = resolveFile(relativePath);
        if (!file.exists) return null;
        return file.text();
      },
      async copyMediaToPhotos(sourceUri: string, targetFileName: string) {
        await this.ensureStructure();
        if (sourceUri.startsWith('data:')) {
          const metaFile = new File(photosDir, `${targetFileName}.txt`);
          if (!metaFile.exists) {
            metaFile.create({ intermediates: true, overwrite: true });
          }
          await metaFile.write(sourceUri);
          return {
            uri: sourceUri,
            sizeBytes: metaFile.size || sourceUri.length,
          };
        }

        const normalizedSourceUri = normalizeNativeFileUri(sourceUri);
        const sourceFile = new File(normalizedSourceUri);
        const targetFile = new File(photosDir, targetFileName);
        if (targetFile.exists) {
          targetFile.delete();
        }
        await sourceFile.copy(targetFile);
        return {
          uri: targetFile.uri,
          sizeBytes: targetFile.size || 0,
        };
      },
      async listAllEntries() {
        await this.ensureStructure();
        const collected: RawVaultEntry[] = [];

        const scanDir = (dir: InstanceType<typeof Directory>, prefix = '') => {
          if (!dir.exists) return;
          for (const item of dir.list()) {
            if (item instanceof Directory) {
              const nextPrefix = prefix ? `${prefix}/${item.name}` : item.name;
              scanDir(item, nextPrefix);
            } else if (item instanceof File) {
              const modifiedMs = item.lastModified ?? Date.now();
              const relativePath = prefix ? `${prefix}/${item.name}` : item.name;
              collected.push({
                fileName: item.name,
                relativePath,
                uri: item.uri,
                sizeBytes: item.size ?? 0,
                createdAt: new Date(modifiedMs).toISOString(),
              });
            }
          }
        };

        scanDir(rootDir);
        return collected;
      },
      async deleteByUri(uri: string) {
        const target = new File(normalizeNativeFileUri(uri));
        if (target.exists) {
          target.delete();
        }
      },
    };
  } catch {
    return createMemoryVaultAdapter();
  }
}

export function classifyVaultFile(fileName: string): VaultDocumentKind {
  const lower = fileName.trim().toLowerCase();
  if (lower.startsWith('sop_') || lower.includes('disaster_sop')) {
    return 'disaster_sop';
  }
  if (lower.includes('offline_queue')) {
    return 'offline_queue';
  }
  if (lower.includes('reports_cache')) {
    return 'cache_snapshot';
  }
  if (lower.startsWith('bukti_laporan_') || lower.startsWith('export_')) {
    return 'exported_report';
  }
  if (
    lower.endsWith('.meta.json') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.json')
  ) {
    return 'photo_metadata';
  }
  return 'watermarked_photo';
}

export function isRenderableVaultPhotoUri(
  uri: string,
  fileName: string
): boolean {
  const lowerUri = uri.trim().toLowerCase();
  const lowerName = fileName.trim().toLowerCase();
  if (
    lowerUri.length === 0 ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.json') ||
    lowerUri.startsWith('data:image/svg+xml') ||
    lowerUri.startsWith('file:///web_sandbox/') ||
    lowerUri.startsWith('file:///scoped_sandbox/')
  ) {
    return false;
  }
  return (
    lowerUri.startsWith('file://') ||
    lowerUri.startsWith('content://') ||
    lowerUri.startsWith('ph://') ||
    lowerUri.startsWith('assets-library://') ||
    lowerUri.startsWith('http://') ||
    lowerUri.startsWith('https://') ||
    lowerUri.startsWith('blob:') ||
    lowerUri.startsWith('data:image/')
  );
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function createVaultService(
  adapter: VaultFileSystemAdapter = createNativeExpoVaultAdapter()
) {
  const REPORTS_CACHE_FILE = 'reports_cache.json';
  const OFFLINE_QUEUE_FILE = 'offline_queue.json';
  const SOP_FILE = 'sop_mitigasi_bencana_sdg11.txt';

  return {
    getSandboxDirectoryUri(): string {
      return adapter.getBaseVaultUri();
    },

    async initializeVault(): Promise<void> {
      await adapter.ensureStructure();
      const existingSop = await adapter.readTextFile(SOP_FILE);
      if (!existingSop) {
        await adapter.writeTextFile(SOP_FILE, DISASTER_SOP_CONTENT);
      }
    },

    async saveReportsCache(reports: CivicReport[]): Promise<void> {
      await adapter.writeTextFile(
        REPORTS_CACHE_FILE,
        JSON.stringify(reports, null, 2)
      );
    },

    async loadReportsCache(): Promise<CivicReport[] | null> {
      const raw = await adapter.readTextFile(REPORTS_CACHE_FILE);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as CivicReport[]) : null;
      } catch {
        return null;
      }
    },

    async loadOfflineQueue(): Promise<CivicReport[]> {
      const raw = await adapter.readTextFile(OFFLINE_QUEUE_FILE);
      if (!raw) return [];
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as CivicReport[]) : [];
      } catch {
        return [];
      }
    },

    async enqueueOfflineReport(report: CivicReport): Promise<CivicReport[]> {
      const queue = await this.loadOfflineQueue();
      const filtered = queue.filter((item) => item.id !== report.id);
      const updated = [report, ...filtered];
      await adapter.writeTextFile(
        OFFLINE_QUEUE_FILE,
        JSON.stringify(updated, null, 2)
      );
      return updated;
    },

    async replaceOfflineQueue(reports: CivicReport[]): Promise<void> {
      await adapter.writeTextFile(
        OFFLINE_QUEUE_FILE,
        JSON.stringify(reports, null, 2)
      );
    },

    async clearOfflineQueue(): Promise<void> {
      await this.replaceOfflineQueue([]);
    },

    async saveWatermarkedPhotoToVault(
      sourceUri: string,
      reportId: string,
      watermark: PhotoWatermarkMeta
    ): Promise<{ vaultPhotoUri: string; metadataUri: string }> {
      const extMatch = sourceUri.match(/\.(png|jpg|jpeg|webp)(\?.*)?$/i);
      const ext = extMatch?.[1]?.toLowerCase() ?? 'jpg';
      const photoFileName = `wm_${reportId}_${Date.now()}.${ext}`;

      const copied = await adapter.copyMediaToPhotos(sourceUri, photoFileName);
      const metaResult = await adapter.writeTextFile(
        `photos/${photoFileName}.meta.json`,
        JSON.stringify(
          {
            reportId,
            ...watermark,
            storedVaultUri: copied.uri,
          },
          null,
          2
        )
      );

      return {
        vaultPhotoUri: copied.uri,
        metadataUri: metaResult.uri,
      };
    },

    async exportReportReceipt(report: CivicReport): Promise<VaultDocumentItem> {
      const safeId = report.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `bukti_laporan_${safeId}.json`;
      const receiptPayload = {
        schema: 'CivicReport-SDG11-ScopedVaultReceipt-v1',
        exportedAt: new Date().toISOString(),
        report,
      };
      const relativePath = `exports/${fileName}`;
      const saved = await adapter.writeTextFile(
        relativePath,
        JSON.stringify(receiptPayload, null, 2)
      );

      return {
        id: saved.uri,
        fileName,
        relativePath,
        uri: saved.uri,
        kind: 'exported_report',
        sizeBytes: saved.sizeBytes,
        createdAt: new Date().toISOString(),
        relatedReportId: report.id,
        summary: `Arsip laporan: ${report.title}`,
      };
    },

    async listVaultDocuments(): Promise<{
      items: VaultDocumentItem[];
      totalBytes: number;
    }> {
      const rawEntries = await adapter.listAllEntries();
      let totalBytes = 0;

      const items: VaultDocumentItem[] = rawEntries
        .map((entry) => {
          totalBytes += entry.sizeBytes;
          return {
            id: entry.uri,
            fileName: entry.fileName,
            relativePath: entry.relativePath,
            uri: entry.uri,
            kind: classifyVaultFile(entry.fileName),
            sizeBytes: entry.sizeBytes,
            createdAt: entry.createdAt,
          };
        })
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

      return { items, totalBytes };
    },

    async readDocumentPreviewText(relativeOrFileName: string): Promise<string | null> {
      return adapter.readTextFile(relativeOrFileName);
    },

    async deleteDocument(uri: string): Promise<void> {
      await adapter.deleteByUri(uri);
    },
  };
}

export const vaultService = createVaultService();
