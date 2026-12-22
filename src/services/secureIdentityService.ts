import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { CitizenCredential } from '@/types/report';

export const SECURE_KEYS = {
  CITIZEN_NIK: 'civicreport.citizen_nik.v1',
  CITIZEN_NAME: 'civicreport.citizen_name.v1',
  CITIZEN_PHONE: 'civicreport.citizen_phone.v1',
  CITIZEN_TOKEN: 'civicreport.auth_token.v1',
  CITIZEN_VERIFIED_AT: 'civicreport.verified_at.v1',
} as const;

export interface SecureKeyValueDriver {
  isHardwareBacked: () => Promise<boolean>;
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  deleteItem: (key: string) => Promise<void>;
}

const memoryFallbackStore = new Map<string, string>();

const defaultExpoSecureStoreDriver: SecureKeyValueDriver = {
  async isHardwareBacked(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    try {
      return await SecureStore.isAvailableAsync();
    } catch {
      return false;
    }
  },
  async getItem(key: string): Promise<string | null> {
    if (await this.isHardwareBacked()) {
      return SecureStore.getItemAsync(key, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    }
    return memoryFallbackStore.get(key) ?? null;
  },
  async setItem(key: string, value: string): Promise<void> {
    if (await this.isHardwareBacked()) {
      await SecureStore.setItemAsync(key, value, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
      return;
    }
    memoryFallbackStore.set(key, value);
  },
  async deleteItem(key: string): Promise<void> {
    if (await this.isHardwareBacked()) {
      await SecureStore.deleteItemAsync(key);
      return;
    }
    memoryFallbackStore.delete(key);
  },
};

/**
 * Validasi NIK KTP Indonesia: wajib tepat 16 digit angka.
 */
export function isValidNik(nik: string): boolean {
  return /^\d{16}$/.test(nik.trim());
}

/**
 * Menyamarkan NIK agar tidak terekspos penuh di layar publik / watermark foto
 * (contoh: 3273012345670001 -> 3273********0001).
 */
export function maskNik(nik: string | null | undefined): string {
  if (!nik) return 'Anonim Terlindungi';
  const cleaned = nik.trim();
  if (cleaned.length < 8) return '****';
  return `${cleaned.slice(0, 4)}********${cleaned.slice(-4)}`;
}

/**
 * Membuat token sesi pelapor terverifikasi (disimpan terenkripsi di expo-secure-store).
 */
export function generateCitizenSessionToken(nik: string): string {
  const timestampHex = Date.now().toString(16);
  const randomSegment = Math.random().toString(36).slice(2, 12);
  const suffix = nik.trim().slice(-4);
  return `cvr_${timestampHex}_${randomSegment}_${suffix}`;
}

export function createSecureIdentityService(
  driver: SecureKeyValueDriver = defaultExpoSecureStoreDriver
) {
  return {
    async isHardwareEncryptionAvailable(): Promise<boolean> {
      return driver.isHardwareBacked();
    },

    async saveCredential(input: {
      fullName: string;
      nik: string;
      phone: string;
    }): Promise<CitizenCredential> {
      const fullName = input.fullName.trim();
      const nik = input.nik.trim();
      const phone = input.phone.trim();

      if (fullName.length < 3) {
        throw new Error('Nama lengkap pelapor minimal 3 karakter.');
      }
      if (!isValidNik(nik)) {
        throw new Error('NIK wajib terdiri dari tepat 16 digit angka.');
      }
      if (!/^[0-9+\-\s]{8,16}$/.test(phone)) {
        throw new Error('Nomor telepon tidak valid (8-16 digit).');
      }

      const authToken = generateCitizenSessionToken(nik);
      const verifiedAt = new Date().toISOString();

      await Promise.all([
        driver.setItem(SECURE_KEYS.CITIZEN_NAME, fullName),
        driver.setItem(SECURE_KEYS.CITIZEN_NIK, nik),
        driver.setItem(SECURE_KEYS.CITIZEN_PHONE, phone),
        driver.setItem(SECURE_KEYS.CITIZEN_TOKEN, authToken),
        driver.setItem(SECURE_KEYS.CITIZEN_VERIFIED_AT, verifiedAt),
      ]);

      return {
        fullName,
        nik,
        phone,
        authToken,
        verifiedAt,
      };
    },

    async loadCredential(): Promise<CitizenCredential | null> {
      const [fullName, nik, phone, authToken, verifiedAt] = await Promise.all([
        driver.getItem(SECURE_KEYS.CITIZEN_NAME),
        driver.getItem(SECURE_KEYS.CITIZEN_NIK),
        driver.getItem(SECURE_KEYS.CITIZEN_PHONE),
        driver.getItem(SECURE_KEYS.CITIZEN_TOKEN),
        driver.getItem(SECURE_KEYS.CITIZEN_VERIFIED_AT),
      ]);

      if (!fullName || !nik || !authToken) {
        return null;
      }

      return {
        fullName,
        nik,
        phone: phone ?? '-',
        authToken,
        verifiedAt: verifiedAt ?? new Date().toISOString(),
      };
    },

    async clearCredential(): Promise<void> {
      await Promise.all([
        driver.deleteItem(SECURE_KEYS.CITIZEN_NAME),
        driver.deleteItem(SECURE_KEYS.CITIZEN_NIK),
        driver.deleteItem(SECURE_KEYS.CITIZEN_PHONE),
        driver.deleteItem(SECURE_KEYS.CITIZEN_TOKEN),
        driver.deleteItem(SECURE_KEYS.CITIZEN_VERIFIED_AT),
      ]);
    },
  };
}

export const secureIdentityService = createSecureIdentityService();
