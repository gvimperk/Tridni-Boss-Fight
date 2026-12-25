import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getDatabase, type Database } from 'firebase/database';

/** Konfigurace školního projektu Firebase Realtime Database. */
export const firebaseConfig = {
  apiKey: 'AIzaSyDOjC14lQ6ET8QIE-yjtbDYP1LZl2yLfVQ',
  authDomain: 'gvimperk.firebaseapp.com',
  databaseURL: 'https://gvimperk-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'gvimperk',
  storageBucket: 'gvimperk.firebasestorage.app',
  messagingSenderId: '59132161638',
  appId: '1:59132161638:web:4488415bb087da7df3c7a7',
};

/** Ověří, zda konfigurace obsahuje skutečné údaje (nikoli zástupné hodnoty). */
export const isFirebaseConfigured = (): boolean => {
  const vals = [firebaseConfig.apiKey, firebaseConfig.databaseURL, firebaseConfig.projectId];
  return vals.every(
    (v) =>
      typeof v === 'string' &&
      v.trim().length > 6 &&
      !v.includes('...') &&
      !v.includes('[') &&
      !v.includes('VLOŽTE')
  );
};

let cachedApp: FirebaseApp | null = null;
let cachedDb: Database | null = null;

/** Bezpečně vrátí instanci Firebase Realtime Database (nebo null při lokálním režimu). */
export const getRealtimeDb = (): Database | null => {
  if (!isFirebaseConfigured()) return null;
  try {
    if (!cachedApp) {
      const existing = getApps();
      cachedApp = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
    }
    if (!cachedDb) {
      cachedDb = getDatabase(cachedApp);
    }
    return cachedDb;
  } catch {
    return null;
  }
};
