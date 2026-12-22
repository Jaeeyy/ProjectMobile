import { create } from 'zustand';
import {
  CitizenCredential,
  CivicReport,
  VaultDocumentItem,
} from '@/types/report';
import {
  maskNik,
  secureIdentityService,
} from '@/services/secureIdentityService';
import { vaultService } from '@/services/vaultService';

export interface SecurityVaultState {
  credential: CitizenCredential | null;
  maskedNik: string;
  isNikRevealed: boolean;
  isHardwareEncrypted: boolean;
  isSecurityHydrated: boolean;
  vaultSandboxUri: string;
  vaultDocuments: VaultDocumentItem[];
  vaultTotalBytes: number;
  isVaultLoading: boolean;
  securityError: string | null;

  // UDF Actions
  initializeSecurityAndVault: () => Promise<void>;
  saveCitizenCredential: (input: {
    fullName: string;
    nik: string;
    phone: string;
  }) => Promise<CitizenCredential>;
  clearCitizenCredential: () => Promise<void>;
  toggleRevealNik: () => void;
  refreshVaultInventory: () => Promise<void>;
  exportReportToScopedVault: (report: CivicReport) => Promise<VaultDocumentItem>;
  deleteVaultDocumentByUri: (uri: string) => Promise<void>;
  clearSecurityError: () => void;
}

export const useSecurityStore = create<SecurityVaultState>((set, get) => ({
  credential: null,
  maskedNik: maskNik(null),
  isNikRevealed: false,
  isHardwareEncrypted: false,
  isSecurityHydrated: false,
  vaultSandboxUri: vaultService.getSandboxDirectoryUri(),
  vaultDocuments: [],
  vaultTotalBytes: 0,
  isVaultLoading: false,
  securityError: null,

  initializeSecurityAndVault: async () => {
    set(() => ({ isVaultLoading: true, securityError: null }));
    try {
      await vaultService.initializeVault();
      const [isHardwareEncrypted, loadedCredential, vaultStats] =
        await Promise.all([
          secureIdentityService.isHardwareEncryptionAvailable(),
          secureIdentityService.loadCredential(),
          vaultService.listVaultDocuments(),
        ]);

      set(() => ({
        isHardwareEncrypted,
        credential: loadedCredential,
        maskedNik: maskNik(loadedCredential?.nik),
        isSecurityHydrated: true,
        vaultSandboxUri: vaultService.getSandboxDirectoryUri(),
        vaultDocuments: vaultStats.items,
        vaultTotalBytes: vaultStats.totalBytes,
        isVaultLoading: false,
      }));
    } catch (err) {
      set(() => ({
        isSecurityHydrated: true,
        isVaultLoading: false,
        securityError:
          err instanceof Error
            ? err.message
            : 'Gagal memuat brankas keamanan perangkat.',
      }));
    }
  },

  saveCitizenCredential: async (input) => {
    set(() => ({ securityError: null }));
    try {
      const saved = await secureIdentityService.saveCredential(input);
      set(() => ({
        credential: saved,
        maskedNik: maskNik(saved.nik),
        isNikRevealed: false,
        securityError: null,
      }));
      return saved;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mengenkripsi kredensial.';
      set(() => ({ securityError: msg }));
      throw err;
    }
  },

  clearCitizenCredential: async () => {
    await secureIdentityService.clearCredential();
    set(() => ({
      credential: null,
      maskedNik: maskNik(null),
      isNikRevealed: false,
      securityError: null,
    }));
  },

  toggleRevealNik: () =>
    set((state) => ({
      isNikRevealed: !state.isNikRevealed,
    })),

  refreshVaultInventory: async () => {
    set(() => ({ isVaultLoading: true }));
    try {
      const stats = await vaultService.listVaultDocuments();
      set(() => ({
        vaultDocuments: stats.items,
        vaultTotalBytes: stats.totalBytes,
        isVaultLoading: false,
      }));
    } catch {
      set(() => ({ isVaultLoading: false }));
    }
  },

  exportReportToScopedVault: async (report) => {
    const item = await vaultService.exportReportReceipt(report);
    await get().refreshVaultInventory();
    return item;
  },

  deleteVaultDocumentByUri: async (uri) => {
    await vaultService.deleteDocument(uri);
    await get().refreshVaultInventory();
  },

  clearSecurityError: () =>
    set(() => ({
      securityError: null,
    })),
}));
