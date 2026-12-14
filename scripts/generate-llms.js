import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.resolve(rootDir, 'public');

const surahs = JSON.parse(
  fs.readFileSync(path.resolve(rootDir, 'src/data/surahs.json'), 'utf-8')
);

const baseUrl = 'https://mlquran.infivva.com';
const today = new Date().toISOString().split('T')[0];

const popularSurahIds = [1, 2, 18, 36, 55, 56, 67, 78, 112, 113, 114];
const popularSurahs = popularSurahIds
  .map(id => surahs.find(s => s.id === id))
  .filter(Boolean);

const llmsTxt = `# Quran Malayalam Audio App (ഖുർആൻ മലയാളം ഓഡിയോ ആപ്പ്)

> Audio-first, offline-capable Progressive Web App (PWA) for listening to the Holy Quran with Malayalam audio translation and reading all 114 Surahs with authentic Arabic Uthmani script and Malayalam meaning. Free, lightweight, and 100% ad-free.

- **Official URL:** ${baseUrl}/
- **Languages:** Malayalam (മലയാളം), Arabic (العربية), English
- **Arabic Recitation:** Mishary Rashid Alafasy / Sheikh Abdul Basit
- **Malayalam Translation:** Cheriyamundam Abdul Hameed Madani & Kunhi Mohammed Parappoor
- **Developer:** Adhil Ansari (https://adhilansari.vercel.app/)
- **Sitemap:** ${baseUrl}/sitemap.xml
- **Complete 114 Surahs AI Index:** ${baseUrl}/llms-full.txt

## Key Features
- **Audio-First Experience:** Tap any Surah to immediately play Arabic recitation with Malayalam audio translation in a dedicated full-screen audio player with background notification controls (Lockscreen / MediaSession API), playback speed (0.75x - 2x), repeat modes, and sleep timer.
- **Complete Offline Support:** Download individual Surahs or the full 114-Surah Quran (~1.31 GB) to play and read completely offline via IndexedDB and CacheStorage with persistent storage protection.
- **Verse-by-Verse Reader:** Clean Arabic + Malayalam reading mode with font scaling, 7 curated reading themes (including Night Eye & AMOLED Midnight), draggable assistive quick-ball, auto-scroll, bookmarks, and WhatsApp/social Ayah image sharing.
- **Installable Native-Style PWA:** Works seamlessly on Android Chrome, iOS Safari (Add to Home Screen), Windows, and macOS with zero ads or tracking.

## Popular Surahs (Direct Links)
${popularSurahs
  .map(
    s =>
      `- [Surah ${s.number}. ${s.englishName} (${s.malayalamName} / ${s.nameArabic})](${baseUrl}/?surah=${s.id}): "${s.malayalamMeaning}" (${s.englishMeaning}) • ${s.ayahCount} Ayahs • ${s.revelationType}`
  )
  .join('\n')}

## Full Directory
- [Complete 114 Surahs Catalog & Meanings](${baseUrl}/llms-full.txt): Full metadata, Malayalam meanings, English meanings, verse counts, and links for all 114 chapters of the Holy Quran.
- [XML Sitemap](${baseUrl}/sitemap.xml): Crawlable URLs for homepage and all 114 Surahs.
`;

const llmsFullTxt = `# Quran Malayalam Audio - Complete 114 Surahs Index (${baseUrl})

Last Updated: ${today}
Official Website: ${baseUrl}/
XML Sitemap: ${baseUrl}/sitemap.xml
Malayalam Translation: Cheriyamundam Abdul Hameed Madani & Kunhi Mohammed Parappoor

This file provides structured, complete chapter metadata for AI search engines (ChatGPT Search, Perplexity, Claude, Gemini) and indexers covering all 114 Surahs of the Holy Quran with Malayalam audio and text translation.

## All 114 Surahs

${surahs
  .map(
    s =>
      `### ${s.number}. ${s.englishName} — ${s.malayalamName} (${s.nameArabic})
- **URL:** ${baseUrl}/?surah=${s.id}
- **Malayalam Meaning:** ${s.malayalamMeaning}
- **English Meaning:** ${s.englishMeaning}
- **Revelation Type:** ${s.revelationType} (${s.revelationType === 'Meccan' ? 'മക്കീ' : 'മദനീ'})
- **Ayah Count:** ${s.ayahCount}
- **Audio File Size:** ${(s.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB`
  )
  .join('\n\n')}
`;

fs.writeFileSync(path.resolve(publicDir, 'llms.txt'), llmsTxt, 'utf-8');
fs.writeFileSync(path.resolve(publicDir, 'llms-full.txt'), llmsFullTxt, 'utf-8');
console.log(`Generated llms.txt and llms-full.txt for ${surahs.length} Surahs at ${baseUrl}`);
