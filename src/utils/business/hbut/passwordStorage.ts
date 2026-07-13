import CryptoJS from 'crypto-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SECRET_KEY = 'dunzaiji2024hbut@)!&';
const STORAGE_KEY = 'autoLoginCreds';

const key = CryptoJS.enc.Hex.parse(CryptoJS.MD5(SECRET_KEY).toString());
const iv = CryptoJS.enc.Hex.parse(CryptoJS.MD5(SECRET_KEY + 'iv').toString());

export function encryptPassword(plain: string): string {
  if (!plain) return '';
  return CryptoJS.AES.encrypt(plain, key, { iv }).toString();
}

export function decryptPassword(cipher: string): string {
  if (!cipher) return '';
  try {
    const bytes = CryptoJS.AES.decrypt(cipher, key, { iv });
    const result = bytes.toString(CryptoJS.enc.Utf8);
    return result || '';
  } catch {
    return '';
  }
}

export interface AutoLoginCreds {
  enabled: boolean;
  encryptedPassword: string;
}

export async function saveAutoLoginCreds(enabled: boolean, encryptedPassword: string): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ enabled, encryptedPassword }));
  } catch {
    // ignore
  }
}

export async function getAutoLoginCreds(): Promise<AutoLoginCreds> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw) as Partial<AutoLoginCreds>;
      return {
        enabled: !!data.enabled,
        encryptedPassword: data.encryptedPassword || '',
      };
    }
  } catch {
    // ignore
  }
  return { enabled: false, encryptedPassword: '' };
}

export async function clearAutoLoginCreds(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}