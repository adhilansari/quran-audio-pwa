/**
 * Translation & Scripture Service
 * 
 * Provides chapter-level Arabic (Uthmani) text paired with authentic
 * Malayalam translation (Cheriyamundam Abdul Hameed & Kunhi Mohammed Parappoor).
 * 
 * Features:
 * - IndexedDB permanent caching (works 100% offline once opened)
 * - Bundled JSON fallback
 * - High-speed open API fallback (api.alquran.cloud)
 */

import { Ayah, Surah } from '@/types';
import { getCachedTranslation, saveCachedTranslation } from './db';
import surahsData from '@/data/surahs.json';

/**
 * Strips prepended Bismillah from Ayah 1 of any surah other than Surah 1 (Al-Fatihah).
 * In standard Quranic scripture, Bismillah is a separate opening invocation,
 * which is presented once in the Surah Header Card, not inside verse 1.
 */
export function cleanAyahBismillah(ayahs: Ayah[], surahId: number): Ayah[] {
  if (surahId === 1 || !Array.isArray(ayahs) || ayahs.length === 0) {
    return ayahs;
  }
  const bismillahRegex = /^(\s*بِ?سْمِ[\s\S]*?(?:ٱلرَّحِيمِ|الرَّحِيمِ|الرَّحِيم|ٱلرَّحِيم|ٱلرَّحِيمِ|الرَّحِيمِ)\s*)/u;

  return ayahs.map((ayah) => {
    if (ayah.ayah === 1 && typeof ayah.arabic === 'string' && bismillahRegex.test(ayah.arabic)) {
      const cleaned = ayah.arabic.replace(bismillahRegex, '').trim();
      if (cleaned.length > 0) {
        return { ...ayah, arabic: cleaned };
      }
    }
    return ayah;
  });
}

export async function loadSurahAyahs(surahId: number): Promise<Ayah[]> {
  const surahs = surahsData as Surah[];
  const surahMeta = surahs.find(s => s.id === surahId);
  const expectedCount = surahMeta?.ayahCount || 0;

  // 1. Check IndexedDB offline cache (ensure it is complete and healthy)
  const cached = await getCachedTranslation(surahId);
  if (cached && cached.length > 0) {
    // If complete or at least matches expected ayah count, use local cache immediately
    if (expectedCount === 0 || cached.length >= expectedCount) {
      return cleanAyahBismillah(cached, surahId);
    }
    // If partial/corrupted, continue below to fetch full data
  }

  // 2. Check local bundled static translations
  try {
    const res = await fetch(`/data/translations/${surahId}.json`);
    if (res.ok) {
      const data: Ayah[] = await res.json();
      if (Array.isArray(data) && data.length > 0 && (expectedCount === 0 || data.length >= expectedCount)) {
        const cleaned = cleanAyahBismillah(data, surahId);
        await saveCachedTranslation(surahId, cleaned);
        return cleaned;
      }
    }
  } catch (e) {
    // Continue to network fetch
  }

  // 3. High-speed dynamic fetch from open Quran CDN API (with 12s timeout for large surahs)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);
    const apiUrl = `https://api.alquran.cloud/v1/surah/${surahId}/editions/quran-uthmani,ml.abdulhameed`;
    const res = await fetch(apiUrl, { cache: 'force-cache', signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const json = await res.json();
      if (json.code === 200 && Array.isArray(json.data) && json.data.length >= 2) {
        const arabicData = json.data[0].ayahs;
        const malayalamData = json.data[1].ayahs;

        const pairedAyahs: Ayah[] = arabicData.map((arItem: any, idx: number) => {
          const mlItem = malayalamData[idx] || {};
          return {
            ayah: arItem.numberInSurah,
            arabic: arItem.text,
            malayalam: mlItem.text || '',
            globalAyahNumber: arItem.number
          };
        });

        if (pairedAyahs.length > 0) {
          const cleaned = cleanAyahBismillah(pairedAyahs, surahId);
          // Persist complete translation to IndexedDB so it's instantly available offline
          await saveCachedTranslation(surahId, cleaned);
          return cleaned;
        }
      }
    }
  } catch (err) {
    console.warn(`Primary translation fetch failed for Surah ${surahId}:`, err);
  }

  // 4. Secondary fallback: Fetch editions separately if combined call failed
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const [arRes, mlRes] = await Promise.all([
      fetch(`https://api.alquran.cloud/v1/surah/${surahId}/quran-uthmani`, { signal: controller.signal }),
      fetch(`https://api.alquran.cloud/v1/surah/${surahId}/ml.abdulhameed`, { signal: controller.signal })
    ]);
    clearTimeout(timeoutId);

    if (arRes.ok && mlRes.ok) {
      const arJson = await arRes.json();
      const mlJson = await mlRes.json();

      if (arJson.data?.ayahs && mlJson.data?.ayahs) {
        const arabicData = arJson.data.ayahs;
        const malayalamData = mlJson.data.ayahs;

        const pairedAyahs: Ayah[] = arabicData.map((arItem: any, idx: number) => {
          const mlItem = malayalamData[idx] || {};
          return {
            ayah: arItem.numberInSurah,
            arabic: arItem.text,
            malayalam: mlItem.text || '',
            globalAyahNumber: arItem.number
          };
        });

        if (pairedAyahs.length > 0) {
          const cleaned = cleanAyahBismillah(pairedAyahs, surahId);
          await saveCachedTranslation(surahId, cleaned);
          return cleaned;
        }
      }
    }
  } catch (fallbackErr) {
    console.warn(`Secondary translation fetch failed for Surah ${surahId}:`, fallbackErr);
  }

  // If online attempts failed but partial cache existed, return cached data as fallback
  if (cached && cached.length > 0) {
    return cleanAyahBismillah(cached, surahId);
  }

  return [];
}

/**
 * Quietly pre-cache popular Surahs (Al-Fatihah, Al-Kahf, Yaseen, Al-Mulk, etc.)
 * during browser idle time so they are permanently available offline.
 */
export function preloadPopularSurahs(): void {
  if (typeof window === 'undefined') return;

  const runPreload = async () => {
    const popularSurahs = [1, 18, 36, 67, 112, 113, 114];
    for (const id of popularSurahs) {
      try {
        const cached = await getCachedTranslation(id);
        if (!cached || cached.length === 0) {
          await loadSurahAyahs(id);
          // Small pause between network requests
          await new Promise(r => setTimeout(r, 800));
        }
      } catch (e) {
        // Continue silently
      }
    }
  };

  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(runPreload, { timeout: 10000 });
  } else {
    setTimeout(runPreload, 3000);
  }
}
