# ElQuraan ElKareem

A mobile-first, right-to-left web app for reading and studying the Quran. The interface is in Arabic and uses a calm green-and-cream palette.

## Features

- **Pages and tabs** — the app has six pages: «القرآن الكريم»، «تفاسير»، «البحث»، «متفرقات»، «الأذان» and «الإعدادات». The «القرآن الكريم» page holds two tabs: «القراءة» and «الاستماع». The «تفاسير» page holds three tabs: «تفسير الميزان»، «التفسير الميسر» and «تفسير الجلالين». The «البحث» page holds two tabs: «البحث» and «الكلمات». The «الأذان» page holds three tabs: «مواقيت الصلاة»، «أوقات السنة» and «الإعدادات». One tab shows at a time, and the tab bar stays at the top while you scroll.
- **Read** — all 114 surahs in Uthmani script, with surah name, number, ayah numbers, and a surah picker with previous/next buttons. Each surah is split into its pages in the Madani mushaf. Each page shows its surah name, juz, hizb and quarter, and page number, with previous/next page buttons below. Verses flow together without dividers. Al-Fatiha includes the Basmalah as ayah 1; At-Tawbah has no Basmalah line. Three extra pages use the same reader style and Quran font: «أسماء الله الحسنى» comes before Al-Fatiha, and «دعاء ختم القرآن» and «معاني الرموز المستخدمة في نص القرآن» come after An-Nas. The surah picker lists these pages by name without a number, and previous/next moves through them. Search covers the 114 surahs only and does not include these pages.
- **Share an ayah** — each ayah has a share button. On phones it opens the system share sheet with the ayah text, surah name and ayah number. Where the browser has no share sheet, the same text is copied to the clipboard and a short message confirms it.
- **Settings** — the «الإعدادات» tab holds font size and reading mode, separate from the reading page.
- **Night reading mode** — in the «الإعدادات» tab, the «ليلي» and «نهاري» buttons switch the whole app between the light palette and a dark green and cream palette for reading in the dark. The choice is saved on the device and is applied before the first paint.
- **Font size** — in the «الإعدادات» tab, أ− and أ+ buttons change the Quran text size in five steps: صغير، عادي، كبير، أكبر، الأكبر. The choice is saved on the device and applies to the reader text only.
- **Bookmarks and resume** — tap the bookmark icon beside any ayah to save it. Saved ayahs appear in a collapsible list above the reader, in mushaf order. The app remembers the last ayah you read and returns to it when you open it again on the same device.
- **Listen** — ayah-by-ayah recitation by Mishary Rashid Alafasy (Hafs). Play, pause, seek, previous/next ayah, automatic advance within the surah, and highlighting of the current ayah. A small player stays available when you switch to another section.
- **Search** — find any Arabic word or part of a word, or several words together. Results are grouped under each surah name once, with the ayah number beside every ayah. Tap an ayah to open it in the reader. Pages never split one surah. The summary gives the number of occurrences, ayahs, and surahs for the word. It adds «دون إحصاء البسملة» only when the searched word is one of the words of the basmalah. The «إحصاء» button opens the word statistics (with the default exact mode and no type filter).
- **Search options** — in the «الإعدادات» tab, the «خيارات البحث» card sets the search match mode. Just before «قواعد الصرف الإضافية», the «أنواع الكلمات» card sets the word types, and the «استبعاد من البحث» card has five checkboxes that leave words of a rule group out of search results, counts and highlights: أحرف الجمع (sound plurals), أحرف التأنيث (feminine), أحرف المثنى (dual), الضمائر المنفصلة (detached pronouns), and الضمائر المتصلة (attached pronouns). All are off by default. Word statistics keep the default matcher. «مطابقة تامة» (the default) uses the word forms from the morphology rules; «احتواء» matches any part of a word. The seven type switches are: جمع المذكر السالم، جمع المؤنث السالم، جمع التكسير، المثنى، المؤنث، الضمائر المنفصلة، الضمائر المتصلة. Selected types restrict the matched words. With no query and at least one selected type, the search tab lists all ayahs that hold a word of those types and highlights those words. The search-rules box in the search tab has a «خيارات البحث» button that opens this card. The choices are saved on the device and apply to search at once; word statistics keep the default matcher.
- **Word statistics** — total word count, unique word count, a ranked table of the most frequent words, and a detail card for any selected word: count, normalized form, top surahs, and every surah/ayah where it appears. Select words from the table or from search results. The «إحصاء» button in search and the «أكثر الكلمات تكرارًا» table use the same matching rule as search, so the count, ayah count and surah count agree with the search summary; for example, «من» counts «ومن»، «منهم» and «منا» with «من» (3,878 times), and «الرحمن» counts the forms «الرحمن»، «للرحمن» and «بالرحمن» together (57 times in 56 ayahs). The card lists the counted forms. Its «تصدير PDF» button exports the card as an Islamic-style PDF report with the word, counts, forms, top surahs and every occurrence. The frequency table groups each word with its attached forms and shows the same count as search; a written form that is only an attached shape of a shorter word is folded into that word.
- **Tafsir** — the «تفاسير» page (after «القرآن الكريم») holds three tabs: «تفسير الميزان»، «التفسير الميسر» and «تفسير الجلالين». Each tafsir tab shows its title above the book card and starts with an introduction page about its author or institution, then shows the full book surah by surah in a stacked accordion, with a jump list for the introduction and the surahs. The tafsir books are downloaded on first use from the GitHub books repo and saved on the device for offline use. Each surah file downloads when its accordion opens, and the «تنزيل الكتاب كاملاً» button downloads the whole book. «آية اليوم» opens as a popup when the app starts. It shows once a day after the user reads it; if the user does not read it, it shows again at each start until the next day, when it shows the next day's ayah.
- **Miscellaneous** — the «متفرقات» tab has five sections as tabs: «السير الشريفة»، «أحكام التجويد»، «الفقه»، «مفاتيح الجنان» and «نهج البلاغة». The «مفاتيح الجنان» tab shows the book of Shaykh Abbas al-Qummi as an index page with its chapters (headers) and titles (subheaders) linked to 900 book pages. Above the book, a separate sticky section holds the search box and the jump-to-page box and stays under the tab bar while you scroll. At the top of each page, a sticky bar holds the index button, the page counter, the save, share and font buttons, and the previous/next page buttons under them. The bar stays under the sticky search and jump section while you scroll. Each page shows its chapter header and subheader and the page text. The book text is downloaded on first tab open from the GitHub books repo and saved on the phone or browser for offline use. The «نهج البلاغة» tab shows the book of al-Sharif al-Radi (edition by Dr. Subhi al-Salih) as an index page with five chapters (المقدمة، الخطب، الرسائل، الحكم والمواعظ، فصل في غريب كلامه) and their entries linked to 560 book pages, with the same page reader, sticky page bar and sticky search and jump section. The book text is downloaded on first tab open from the GitHub books repo and saved on the phone or browser for offline use. The tafsir source list in the ayah modal has eight books: التفسير الميسّر، تفسير الجلالين، الجامع لأحكام القرآن — القرطبي، الميزان في تفسير القرآن — الطباطبائي، مجمع البيان — الطبرسي، التبيان — الطوسي، تفسير البرهان — البحراني and تفسير الصافي — الفيض الكاشاني. The English translation in the modal (`en-sahih`، `en-pickthall`، `en-yusufali`) is downloaded from the books repo too, and the surah file is saved for offline use after the first open. «السير الشريفة» shows the biography of Prophet Muhammad ﷺ, then «الأئمة الاثنا عشر» with a short biography of each Imam and the four deputies, then the traits of the Prophet ﷺ and his sources. The tajweed section shows the detailed rules first, then the comprehensive review table as one table. The «الفقه» section shows the acts of worship per the fatwas of Sayyid Ali Khamenei in six numbered chapters (purity, wudu and tayammum, prayer, doubts in prayer, fasting and i'tikaf, khums and zakat), then a comparison table of points of difference with Sayyid Ali al-Sistani, a conclusion and a closing dua. All book tabs use the colors of the «التفسير الميسّر» tab. One section shows at a time, and the tab bar stays at the top while you scroll. In all three sections, every top-level header and subheader is a stacked accordion: only one top-level section is open at a time, subheaders open inside it, and the open section header stays under the tab bar as a nested toolbar while you scroll. The first top-level section of each tab starts open.
- **Prayer times** — the «الأذان» page (also at `/prayer-times`) opens on the «مواقيت الصلاة» tab and shows the daily prayer schedule for the chosen location (default: Borj El Brajneh, Beirut — latitude 33.85, longitude 35.50, UTC+2, elevation 0 m). All times are computed on the device with spherical astronomy and the Equation of Time, with no network or API. The header shows the city, active calculation method, DST state, and a live countdown to the next prayer; that prayer is highlighted in the list. The date switcher moves between days and has a date picker and a «اليوم» button. Each row shows the final time, the base calculated time, the applied margin badge (for example «+2m»), and a high-latitude fallback tag when it is used. «تصدير أوقات السنة (CSV)» saves the whole year as a UTF-8 file with a byte order mark (BOM), using the active method and margins: a normal download on the web, and the system share sheet on Android. «أوقات السنة» is a third tab on the «الأذان» page: it shows the whole year's table in an Islamic green-and-gold layout with the Amiri Quran and Scheherazade fonts, grouped by month, with year navigation. «تصدير أوقات السنة (PDF)» builds the same year table as a PDF with that layout and saves it the same way. The «الإعدادات» tab of the «الأذان» page (also at `/prayer-times/settings`) lets you change the calculation method (Umm Al-Qura, MWL, Egyptian, Jafari), the Asr factor (standard or Hanafi), the high-latitude fallback (AngleBased, OneSeventh, None), the location (GPS update or manual latitude/longitude/elevation), the DST mode (device time zone, automatic Lebanon rule, or manual switch and offset), the caution margin for each prayer in minutes (negative allowed), the clock format, Latin or Arabic-Indic digits, the countdown switch, and the local reminder switches for each prayer. Settings live in one shared store (`@capacitor/preferences` on Android, `localStorage` on the web); a change shows in the preview at once with no reload and survives restarts. «PrayerMethods.json» can be exported and imported on both platforms. On Android, local reminders use the per-prayer switches and margins and are scheduled again on app resume and after time zone or DST changes. The prayer module is on its own «الأذان» page in the top and bottom bars, not in the «الإعدادات» page.
- **Install and offline use** — the app has a web manifest and icons, so phones can add it to the home screen. After the first visit, a service worker saves the app files on the device. The app then opens from the home screen and works with no network: reading, search, statistics, the miscellaneous sections, bookmarks, font size and night mode. Tafsir, Mafatih and Nahj need an internet connection once to download each book or surah; after that they open offline. Audio still needs an internet connection.
- **Install button** — on phones, the header has a «تثبيت التطبيق» button. On Android, the button appears when the browser offers its install prompt, and a tap opens that prompt. On iPhone, a tap shows a short note with the steps to add the app from the share menu. The button is hidden when the app already runs from the home screen.

## Run locally

Requires Node.js 20 or newer (tested on Node 24).

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

Other scripts:

```bash
npm run build          # typecheck + production build into dist/
npm run preview        # serve the production build on port 3000
npm run cap:sync       # build, then copy the web app into the Android project
npm run apk:debug      # build a debug APK (needs JDK 21 and Android SDK 37)
npm run cap:open       # open the Android project in Android Studio
npm run fetch-data     # re-fetch and re-validate the bundled Quran data
npm run fetch-mushaf-meta # re-fetch mushaf page, juz and quarter metadata
```

The install and offline features work in the production build (`npm run build` then `npm run preview`), not in `npm run dev`.

## Android app (APK)

The `android/` folder is a Capacitor 9 Android project that wraps the built web app from `dist/`. The app id is `com.qurankareem.app` and the app name is «ElQuraan ElKareem». It uses the same icon and splash screen artwork as the website.

Build requirements: JDK 21 and an Android SDK with platform 37 and build-tools 37.0.0. Set `JAVA_HOME` and `ANDROID_HOME` first.

```bash
npm run apk:debug
# APK file: android/app/build/outputs/apk/debug/app-debug.apk
```

To build a release APK, open the project in Android Studio with `npm run cap:open`, then use Build → Generate Signed App Bundle / APK. After any change to the web code, run `npm run cap:sync` before building so the APK gets the new files.

- Android icons: `android/app/src/main/res/mipmap-*/` (rounded-square launcher icon, circular round icon, adaptive foreground on the deep-green background).
- Splash screens: `android/app/src/main/res/drawable*/splash.png` (cream background with the icon).
- Capacitor config: `capacitor.config.ts`.
- Prayer times permissions in `AndroidManifest.xml`: `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION` for the GPS update, `POST_NOTIFICATIONS` for Android 13+ reminders, and `SCHEDULE_EXACT_ALARM` for on-time reminders (the local-notifications plugin falls back to inexact alarms when the user does not grant it). The local-notifications plugin also merges `RECEIVE_BOOT_COMPLETED` and `WAKE_LOCK` so scheduled reminders survive a restart.
- Android navigation: old `/prayer-times` and `/prayer-times/settings` links open the «الأذان» page on the matching tab. The hardware back button on `/prayer-times/settings` returns to `/prayer-times`, on `/prayer-times` it returns to the «القرآن الكريم» page, and on the main app it exits. Incoming links for the app hosts stay inside the app and open the matching route; other links open in the system browser.

## Offline books (GitHub)

The tafsir (8 Arabic books and 3 English translations), Mafatih and Nahj books are not in the APK or the site bundle. The app and the site download each file on first use from the public GitHub repo `Morshedov-AF/ElQuraanElKareem`, branch `main`, folder `books/`:

`https://raw.githubusercontent.com/Morshedov-AF/ElQuraanElKareem/main/books/...`

If raw GitHub fails, the app tries jsDelivr for the same repo. A downloaded file is checked (gzip unpack and JSON parse) before it is saved. On Android the file is saved with Capacitor Filesystem under app data (`books/...`). In the browser it is saved in Cache Storage (`sakina-books-v1`). The app reads memory first, then the saved copy, then GitHub. When there is no saved copy and no network, it shows «هذا الكتاب يحتاج إلى اتصال بالإنترنت للتنزيل أول مرة.» with a retry button.

The `books-repo/` folder in this project holds the exact files to upload. It is ignored by this repo's git. Push it to the GitHub books repo as described in `books-repo/README.md`.

To rebuild the book data, run `npm run fetch-tafsir` (all books and indexes go to `books-repo/books/tafsir`) and `python3 scripts/fetch-nahj.py`.

## Cloud sync (optional)

Cloud sync uses Supabase. It is off by default. To enable it:

1. Create a Supabase project and run `supabase/migrations/001_user_data.sql` in its SQL editor.
2. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Restart the dev server (or rebuild for production).

Full steps: see `SUPABASE_SETUP.md`.

## Data and verification

The app is fully static and needs no API key at runtime. The text and audio URLs are bundled in `src/data/quran.json`.

- **Source:** Quran.com API v4 (`chapters?language=ar`, `quran/verses/uthmani`, `quran/verses/imlaei`), fetched once by `scripts/fetch-quran.mjs`.
- **Reading text:** Uthmani script (`text_uthmani`).
- **Search and statistics text:** Imla'i script (`text_imlaei`). Using the Imla'i edition means standard spellings such as «الصلاة» and «الكتاب» match directly; the search normalization is then applied on top.
- **Verification:** `npm run fetch-data` fails if there are not exactly **114 surahs** and **6236 ayahs**, if verse keys do not line up between the two editions, or if any surah has a missing ayah. The generated file records `meta.totalSurahs = 114` and `meta.totalAyahs = 6236`.
- **Counts with the current normalization:** **77,797** total words, **14,616** unique normalized words. Pause marks are not counted. The Basmalah header before surahs is not counted as words (it is only an ayah inside Al-Fatiha), and the Imla'i edition treats forms such as «يا أيها» as two words. The app displays these totals directly from the bundled text.
- **Audio:** primary URL per ayah is `https://everyayah.com/data/Alafasy_128kbps/SSSAAA.mp3` (for example `001001.mp3`). Each ayah also has a fallback URL on `https://cdn.islamic.network/quran/audio/128/ar.alafasy/{ayahId}.mp3`. Both hosts returned HTTP 200/206 during development, and the fallback was tested in the browser by blocking the primary host.
- **Mushaf metadata:** `scripts/fetch-mushaf-meta.mjs` fetches the Madani mushaf page (1–604), juz (1–30) and hizb quarter (1–240) for every ayah from AlQuran Cloud (`quran-uthmani` edition) and writes `src/data/mushaf-meta.json`. It fails if the 6236 ayahs are not in order or any value is out of range.
- **Fonts:** Amiri Quran (Quran text) and IBM Plex Sans Arabic (interface), self-hosted in `src/assets/fonts/`.

## Search and counting rules

The same normalization is used for search, word counts, and the displayed “normalized form”:

- Remove tashkeel, Quranic marks, tatweel, and hidden direction marks.
- Unify alef forms: أ إ آ ٱ ← ا.
- Unify ta marbuta: ة ← ه.
- Unify ya forms: ى ئ ← ي; unify ؤ ← و; remove standalone hamza ء.
- Keep Arabic letters only; pause marks are dropped. Words attached to prefixes such as «والله» or «بالله» count as separate words in statistics.
- Search, word statistics, and highlights use the morphology tables from `src/data/morphology-rules.json` and `src/data/morphology-exceptions.json`. A word matches a query term only when the word or one of its forms, after active prefixes and suffixes are removed (with exceptions applied), equals the term or one of its forms. There is no plain substring match: «من» matches «ومن»، «فمن»، «منهم» و«منا», but not «الرحمن», because «الرح» is not a prefix and «من» is not a suffix rule.
- `src/data/morphology-extra.json` holds rules that the two workbook tables do not list yet: verb prefixes (ي، ت، أ، ن: «يعلم» ← «علم»), «واو الجماعة» (قالوا ← قال), first-person suffixes «ي» (ربي ← رب) and «ني» (ترحمني ← رحم، not رحمن), and fused pronoun forms («منا» ← «من»، «عنا» ← «عن»). These rows still need to be added to the workbook. In the «الإعدادات» tab, the «قواعد الصرف الإضافية» card has one switch for each extra rule and fusion. It shows the counts for «من»، «قال»، «علم» and «يد» under the current set, and with each rule on and off. Search and statistics use the switched set at once, and the choice is saved on the device.
- Active prefixes and suffixes are stripped (for example «كتاب» matches «كتابهم» and «مؤمن» matches «مؤمنات»), and broken-plural patterns map plurals to their roots (for example «قلب» matches «قلوب»). An attached pronoun can also be the query word itself: «هم» matches «منهم» and «عليهم». For example, «الرحمن» matches «الرحمن»، «بالرحمن» و«للرحمن»: 57 times in 56 ayahs across 18 surahs, without the basmalah headers.
- Exceptions block false matches such as «جهنم» with «هم», «رسول» with the plural pattern «فعول», «قرآن» with the dual suffix «ان», and give the lemma of «مساكين» as «مسكين».
- In the «خيارات البحث» card of the «الإعدادات» tab, «مطابقة تامة» keeps the default morphology matcher above, and «احتواء» matches the normalized query as any part of a normalized word (for example «رحم» finds «الرحمن»). The «استبعاد من البحث» checkboxes drop words of the chosen rule groups from the matched words, so they do not appear in results, counts or highlights.
- Word types are classified from the written vocalized text in `quran.json` (`simple`). Feminine uses the written ة or ى. Sound masculine plural, sound feminine plural and dual use the suffix rules with the written letters and, for «ين», the vowel before the ya: fatha for dual and kasra for sound masculine plural. Broken plural compares the vocalized word with the pattern weights of `morphology-rules.json` (for example `PAT_BRK_FUUL` for «قلوب») after cutting prefixes and pronoun suffixes, with the exception rows applied. Attached pronouns use the pronoun suffix rules with the written letters. Detached pronouns use the fixed list of detached pronoun words, with conjunction prefixes such as «وهو». The classifier is a rule-based aid: some words can belong to more than one type or fall outside the listed patterns.

For example, «الصلاة» becomes «الصلاه», «موسى» becomes «موسي», and «أولئك» becomes «اوليك».

## Project structure

```text
scripts/fetch-quran.mjs     Fetch, validate, and bundle the Quran data
scripts/fetch-mushaf-meta.mjs Fetch mushaf page, juz and quarter metadata
scripts/fetch-tafsir.mjs     Fetch tafsir and translation books into books-repo/
scripts/fetch-nahj.py       Fetch the Nahj book into books-repo/
books-repo/                 Book files to push to the public GitHub books repo
src/data/quran.json         Generated Quran text + audio URLs (114 surahs, 6236 ayahs)
src/data/mushaf-meta.json   Page, juz and hizb quarter per ayah (6236 rows)
src/data/reader-pages.ts    Extra reading pages: divine names, symbol guide, page order
src/data/khatm-dua.json     Text of the Quran-completion dua
src/lib/arabic.ts           Arabic normalization and number/time formatting
src/lib/mushaf.ts           Splits a surah into mushaf pages and labels juz/quarter
src/lib/corpus.ts           Word index, search, and statistics built from the bundled text
src/lib/remoteBooks.ts      Download books from GitHub and save them for offline use
src/lib/storage.ts          Bookmarks, last reading position, and reader font size saved on the device
src/hooks/useAudioPlayer.ts Audio playback, fallback, auto-advance
src/sections/               Read, Listen, Search, Stats, Misc, Prayer, Settings sections
src/pages/                  Prayer times and prayer settings views
src/components/             Icons, the shared surah picker and the inner section tabs
src/styles.css              Mobile-first RTL design
src/assets/fonts/           Self-hosted WOFF2 fonts
public/manifest.webmanifest Web app manifest (name, colors, display, icons)
public/icons/               App icons (rounded square default, circular mobile, maskable, Apple touch icon)
capacitor.config.ts         Capacitor app id, name and web folder
android/                    Capacitor Android project (APK)
```

The build writes `dist/sw.js`, the service worker. Its list of saved files and its cache name come from the hashed files in each build, so a new build replaces the old saved copy.

## Notes

- After the first visit in a production build, the app shell, fonts, text, search and statistics all work offline. Audio needs an internet connection and is not saved by the service worker.
- When the book files on GitHub change, set a new `version` value in `books/version.json` and push. On the next start, the app sees the new version and removes the old saved books, so it downloads fresh copies when a book opens again. Users can also press «تحديث الكتب المحملة» in the «التنزيل» tab of «الإعدادات» to remove their saved books at once.
- To install on a phone, open the site in the phone browser and choose «Add to Home Screen» or «Install app». On Android, the browser may show an install prompt by itself.
- Bookmarks, the last reading position, reader font size, and night mode are stored in the browser's local storage on this device only. They are not synced to an account.
- The install button is hidden on wide screens; desktop browsers show their own install control.
- The navigation uses a bottom bar on phones and a tab bar in the header on wide screens.
- If `npm run fetch-data` is run again, it replaces `src/data/quran.json` with the latest data from the same endpoints and repeats all count checks.
