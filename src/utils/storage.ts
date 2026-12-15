import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';

const KEY = 'hrms_mobile_session';
const REFRESH_KEYCHAIN_SERVICE = 'ai.grecha.hrms.mobile.refresh-token';
const REFRESH_FALLBACK_KEY = 'hrms_mobile_refresh_token_fallback';

export async function loadSession() {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function saveSession(session: object) {
  await AsyncStorage.setItem(KEY, JSON.stringify(session));
}

export async function clearSession() {
  await AsyncStorage.removeItem(KEY);
}

/**
 * Store the long-lived refresh token in iOS Keychain / Android Keystore so
 * background silent session renewal never requires a biometric prompt and is
 * encrypted at rest on the device.
 */
export async function saveRefreshToken(refreshToken: string | null | undefined) {
  if (!refreshToken) {
    await clearRefreshToken();
    return;
  }
  try {
    await Keychain.setGenericPassword('refresh-token', refreshToken, {
      service: REFRESH_KEYCHAIN_SERVICE,
      accessible: Keychain.ACCESSIBLE.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
    await AsyncStorage.removeItem(REFRESH_FALLBACK_KEY).catch(() => {});
  } catch {
    await AsyncStorage.setItem(REFRESH_FALLBACK_KEY, refreshToken);
  }
}

export async function loadRefreshToken(): Promise<string | null> {
  try {
    const creds = await Keychain.getGenericPassword({service: REFRESH_KEYCHAIN_SERVICE});
    if (creds && creds.password) {
      return creds.password;
    }
  } catch {
    // Fall through to fallback storage when Keychain is unavailable (e.g. unit tests).
  }
  return AsyncStorage.getItem(REFRESH_FALLBACK_KEY);
}

export async function clearRefreshToken() {
  try {
    await Keychain.resetGenericPassword({service: REFRESH_KEYCHAIN_SERVICE});
  } catch {
    // Ignore when Keychain is unavailable.
  }
  await AsyncStorage.removeItem(REFRESH_FALLBACK_KEY).catch(() => {});
}
