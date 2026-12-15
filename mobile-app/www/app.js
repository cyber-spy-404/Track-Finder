/**
 * Spotify React Web Client — Audio & Playlist Engine
 * Inspired by francoborrelli/spotify-react-web-client
 * 
 * Features:
 * 1. Pixel-perfect Spotify Web Client layout, views, components & design system
 * 2. 3 Independent System Channels (Web Browser, Mobile App, Discord Bot, All 3)
 * 3. Default Song Announcement Channel: #music (with live switcher)
 * 4. Trending Indian Spotify Playlists (Bollywood, Punjabi, Arijit, Atif, Sufi, Indie, South)
 * 5. Sacred Quran 114 Surahs Direct Progressive Playback
 * 6. Dual Halal & Filterless Search Integration
 * 7. Persistent 3-column Player Bar + Floating Mobile Player Pill
 */

// Universal HTML Escaper to prevent XSS and runtime ReferenceErrors
function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
window.escapeHtml = escapeHtml;

// Standalone Android APK Download URL (Can be set dynamically or updated with direct link)
window.AHM_APK_DOWNLOAD_URL = "";

// Universal Built-in Cloud Server URL + Local No-Login Backend Auto-Detection
const BUILT_IN_SERVER_URL = "https://track-finder.onrender.com";
const LOCAL_BACKEND_URL = "http://127.0.0.1:3050";
window.BUILT_IN_SERVER_URL = BUILT_IN_SERVER_URL;
let detectedMobileBackendUrl = null;

// Universal API Base URL Resolver for Web Browser & Mobile Capacitor App
function getApiBaseUrl() {
  const custom = (localStorage.getItem("ahm_server_url") || "").trim();
  // Strictly validate that custom is a valid HTTP/HTTPS URL
  if (custom && (custom.startsWith("http://") || custom.startsWith("https://"))) {
    return custom.replace(/\/+$/, "");
  }
  // If invalid text was saved, purge it
  if (custom) {
    localStorage.removeItem("ahm_server_url");
  }

  // If served over HTTP/HTTPS on a real host (localhost, 127.0.0.1, LAN IP, Render, etc.), use same-origin relative path
  if (typeof window !== "undefined" && window.location?.origin) {
    const proto = window.location.protocol;
    const isCapacitorHost = window.location.origin.includes("capacitor://") ||
      window.location.hostname === "appassets.androidplatform.net" ||
      (window.location.hostname === "localhost" && !window.location.port);
    if ((proto === "http:" || proto === "https:") && !isCapacitorHost) {
      return "";
    }
    if (window.location.origin.includes("track-finder.onrender.com")) {
      return "";
    }
  }

  // In native Android file:// or appassets shell, prefer probed local backend if reachable, otherwise Render fallback
  return detectedMobileBackendUrl || BUILT_IN_SERVER_URL;
}

async function probeLocalBackendForNativeApp() {
  const custom = (localStorage.getItem("ahm_server_url") || "").trim();
  if (custom) return;
  try {
    const isFileOrCap = window.location?.protocol === "file:" || window.location?.hostname === "appassets.androidplatform.net" || window.location?.origin?.includes("capacitor://");
    if (!isFileOrCap) return;
    const res = await _nativeFetch(`${LOCAL_BACKEND_URL}/api/health`, { signal: AbortSignal.timeout(900) });
    if (res && res.ok) {
      detectedMobileBackendUrl = LOCAL_BACKEND_URL;
      console.log("✅ Native shell connected to local no-login backend:", LOCAL_BACKEND_URL);
    }
  } catch (_) {}
}
window.getApiBaseUrl = getApiBaseUrl;

function resolveApiUrl(path) {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const base = getApiBaseUrl();
  return base ? (base + (path.startsWith("/") ? path : "/" + path)) : path;
}
window.resolveApiUrl = resolveApiUrl;

// ==========================================================================
// CLIENT PLATFORM IDENTIFIER & ENVIRONMENT DETECTION
// ==========================================================================
const isMobileAppEnvironment = Boolean(
  (typeof window !== "undefined" && window.AndroidAudioBridge) ||
  (typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.()) ||
  (typeof window !== "undefined" && window.location?.protocol === "file:") ||
  (typeof window !== "undefined" && window.location?.hostname === "appassets.androidplatform.net") ||
  ((typeof window !== "undefined" && window.location?.origin && (window.location.origin.includes("capacitor") || window.location.origin.includes("localhost:"))) &&
  (typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)))
);
window.isMobileAppEnvironment = isMobileAppEnvironment;

// Dedicated active channel: "app" for mobile app, "browser" for web browser
let activeSystemChannel = isMobileAppEnvironment ? "app" : "browser";
window.activeSystemChannel = activeSystemChannel;

function isLocalChannel(channel) {
  const c = channel || activeSystemChannel;
  return c === "browser" || c === "app" || c === "all";
}
window.isLocalChannel = isLocalChannel;

function isDirectPlayableAudioUrl(url) {
  if (!url || typeof url !== "string") return false;
  const u = url.trim();
  // Server audio proxy endpoint is always directly playable by the <audio> element
  if (u.includes("/api/stream-audio") || u.includes("/api/web/stream") || u.includes("/api/mobile/stream")) {
    return true;
  }
  // Raw YouTube/Spotify webpage links cannot be fed directly to <audio src="...">
  if (u.includes("youtube.com/watch") || u.includes("youtu.be/") || u.includes("open.spotify.com/")) {
    return false;
  }
  return u.startsWith("http://") || u.startsWith("https://") || u.startsWith("blob:");
}
window.isDirectPlayableAudioUrl = isDirectPlayableAudioUrl;

function isRealCdnAudioUrl(url) {
  if (!url || typeof url !== "string") return false;
  const u = url.trim();
  if (u.includes("/api/stream-audio") || u.includes("/api/web/stream") || u.includes("/api/mobile/stream")) {
    try {
      const dec = decodeURIComponent(u);
      if (dec.includes("youtube.com/watch") || dec.includes("youtu.be/") || dec.includes("youtube.com/shorts/") || dec.includes("open.spotify.com/")) {
        return false;
      }
    } catch (_) {}
    return true;
  }
  if (u.includes("youtube.com/watch") || u.includes("youtu.be/") || u.includes("youtube.com/shorts/") || u.includes("open.spotify.com/")) {
    return false;
  }
  return u.startsWith("http://") || u.startsWith("https://") || u.startsWith("blob:");
}
window.isRealCdnAudioUrl = isRealCdnAudioUrl;

function isGenericMusicUploaderClient(name) {
  const s = (name || "").trim();
  if (!s || s.length < 2) return true;
  return /\b(vevo|topic|official|records|music|entertainment|pictures|films|studios|channel|t-?series|sony|zee|tips|yrf|saregama|shemaroo|speed|eros|lyrical|lyrics|jukebox|trending|youtube|various artists|auto-?generated)\b/i.test(s);
}

// Universal Duration Parser: Converts "MM:SS", "HH:MM:SS", numbers, or strings into milliseconds
function parseDurationMs(duration) {
  if (!duration) return 0;
  if (typeof duration === "number") {
    if (isNaN(duration) || duration <= 0) return 0;
    return duration > 1000 ? Math.round(duration) : Math.round(duration * 1000);
  }
  if (typeof duration === "string") {
    const trimmed = duration.trim();
    if (!trimmed) return 0;
    if (trimmed.includes(":")) {
      const parts = trimmed.split(":").map(p => parseFloat(p) || 0);
      if (parts.length === 2) {
        return Math.round((parts[0] * 60 + parts[1]) * 1000);
      } else if (parts.length === 3) {
        return Math.round((parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000);
      }
    }
    const parsedNum = parseFloat(trimmed);
    if (!isNaN(parsedNum) && parsedNum > 0) {
      return parsedNum > 1000 ? Math.round(parsedNum) : Math.round(parsedNum * 1000);
    }
  }
  return 0;
}
window.parseDurationMs = parseDurationMs;

// Transparently wrap window.fetch so all relative API requests hit the server cleanly without CORS preflight failures
const _nativeFetch = window.fetch;
window.fetch = function(input, init) {
  init = init || {};
  const platform = isMobileAppEnvironment ? "mobile-app" : "web-app";
  const channel = activeSystemChannel || (isMobileAppEnvironment ? "app" : "browser");

  if (typeof input === "string") {
    if (input.startsWith("/api/") || input.startsWith("api/")) {
      const resolved = resolveApiUrl(input);
      const sep = resolved.includes("?") ? "&" : "?";
      input = `${resolved}${sep}platform=${encodeURIComponent(platform)}&channel=${encodeURIComponent(channel)}`;
      if (resolved.includes("/api/ytmusic")) {
        const ytmCookie = (typeof localStorage !== "undefined" && localStorage.getItem("ahm_ytm_cookie")) || "";
        if (ytmCookie) {
          init.headers = Object.assign({}, init.headers || {}, { "X-YTM-Cookie": ytmCookie });
        }
      }
    }
  } else if (input instanceof Request && input.url) {
    if (input.url.startsWith("/api/") || input.url.startsWith("api/")) {
      const resolved = resolveApiUrl(input.url);
      const sep = resolved.includes("?") ? "&" : "?";
      input = new Request(`${resolved}${sep}platform=${encodeURIComponent(platform)}&channel=${encodeURIComponent(channel)}`, input);
    }
  }
  return _nativeFetch.call(this, input, init);
};

// 114 Surah Catalog
const SURAH_NAMES = {
  1: "Al-Fatihah", 2: "Al-Baqarah", 3: "Ali 'Imran", 4: "An-Nisa", 5: "Al-Ma'idah",
  6: "Al-An'am", 7: "Al-A'raf", 8: "Al-Anfal", 9: "At-Tawbah", 10: "Yunus",
  11: "Hud", 12: "Yusuf", 13: "Ar-Ra'd", 14: "Ibrahim", 15: "Al-Hijr",
  16: "An-Nahl", 17: "Al-Isra", 18: "Al-Kahf", 19: "Maryam", 20: "Ta-Ha",
  21: "Al-Anbiya", 22: "Al-Hajj", 23: "Al-Mu'minun", 24: "An-Nur", 25: "Al-Furqan",
  26: "Ash-Shu'ara", 27: "An-Naml", 28: "Al-Qasas", 29: "Al-'Ankabut", 30: "Ar-Rum",
  31: "Luqman", 32: "As-Sajdah", 33: "Al-Ahzab", 34: "Saba", 35: "Fatir",
  36: "Ya-Sin", 37: "As-Saffat", 38: "Sad", 39: "Az-Zumar", 40: "Ghafir",
  41: "Fussilat", 42: "Ash-Shura", 43: "Az-Zukhruf", 44: "Ad-Dukhan", 45: "Al-Jathiyah",
  46: "Al-Ahqaf", 47: "Muhammad", 48: "Al-Fath", 49: "Al-Hujurat", 50: "Qaf",
  51: "Adh-Dhariyat", 52: "At-Tur", 53: "An-Najm", 54: "Al-Qamar", 55: "Ar-Rahman",
  56: "Al-Waqi'ah", 57: "Al-Hadid", 58: "Al-Mujadila", 59: "Al-Hashr", 60: "Al-Mumtahanah",
  61: "As-Saff", 62: "Al-Jumu'ah", 63: "Al-Munafiqun", 64: "At-Taghabun", 65: "At-Talaq",
  66: "At-Tahrim", 67: "Al-Mulk", 68: "Al-Qalam", 69: "Al-Haqqah", 70: "Al-Ma'arij",
  71: "Nuh", 72: "Al-Jinn", 73: "Al-Muzzammil", 74: "Al-Muddaththir", 75: "Al-Qiyamah",
  76: "Al-Insan", 77: "Al-Mursalat", 78: "An-Naba", 79: "An-Nazi'at", 80: "'Abasa",
  81: "At-Takwir", 82: "Al-Infitar", 83: "Al-Mutaffifin", 84: "Al-Inshiqaq", 85: "Al-Buruj",
  86: "At-Tariq", 87: "Al-A'la", 88: "Al-Ghashiyah", 89: "Al-Fajr", 90: "Al-Balad",
  91: "Ash-Shams", 92: "Al-Layl", 93: "Ad-Duha", 94: "Ash-Sharh", 95: "At-Tin",
  96: "Al-'Alaq", 97: "Al-Qadr", 98: "Al-Bayyinah", 99: "Az-Zalzalah", 100: "Al-'Adiyat",
  101: "Al-Qari'ah", 102: "At-Takathur", 103: "Al-'Asr", 104: "Al-Humazah", 105: "Al-Fil",
  106: "Quraysh", 107: "Al-Ma'un", 108: "Al-Kawthar", 109: "Al-Kafirun", 110: "An-Nasr",
  111: "Al-Masad", 112: "Al-Ikhlas", 113: "Al-Falaq", 114: "An-Nas"
};

const SURAH_ALIASES = {
  1: ["fatihah", "fatiha", "fateha", "the opening", "al fatiha", "al fatihah", "surah fatiha", "surah fatihah"],
  2: ["baqarah", "baqara", "bakara", "al baqarah", "al baqara", "the cow", "surah baqarah", "surah al baqarah"],
  3: ["ali imran", "al imran", "aal e imran", "imran", "family of imran"],
  4: ["an nisa", "nisa", "al nisa", "women"],
  5: ["al maidah", "maidah", "maida", "the table spread"],
  6: ["al anam", "anam", "an am", "cattle"],
  7: ["al araf", "araf", "a'raf", "the heights"],
  8: ["al anfal", "anfal", "the spoils of war"],
  9: ["at tawbah", "tawbah", "tauba", "at taubah", "repentance"],
  10: ["yunus", "jonah"],
  11: ["hud"],
  12: ["yusuf", "joseph"],
  13: ["ar rad", "rad", "ra'd", "the thunder"],
  14: ["ibrahim", "abraham"],
  15: ["al hijr", "hijr", "the rocky tract"],
  16: ["an nahl", "nahl", "the bee"],
  17: ["al isra", "isra", "bani israil", "the night journey"],
  18: ["al kahf", "kahf", "the cave"],
  19: ["maryam", "mary"],
  20: ["ta ha", "taha"],
  21: ["al anbiya", "anbiya", "the prophets"],
  22: ["al hajj", "hajj", "the pilgrimage"],
  23: ["al muminun", "muminun", "mu'minun", "the believers"],
  24: ["an nur", "nur", "noor", "the light"],
  25: ["al furqan", "furqan", "the criterion"],
  26: ["ash shuara", "shuara", "the poets"],
  27: ["an naml", "naml", "the ant"],
  28: ["al qasas", "qasas", "the stories"],
  29: ["al ankabut", "ankabut", "the spider"],
  30: ["ar rum", "rum", "the romans"],
  31: ["luqman"],
  32: ["as sajdah", "sajdah", "sajda", "prostration"],
  33: ["al ahzab", "ahzab", "the combined forces"],
  34: ["saba", "sheba"],
  35: ["fatir", "the originator"],
  36: ["ya sin", "yasin", "yaseen", "ya seen"],
  37: ["as saffat", "saffat", "those who set the ranks"],
  38: ["sad", "saad"],
  39: ["az zumar", "zumar", "the troops"],
  40: ["ghafir", "mumin", "the forgiver"],
  41: ["fussilat", "ha mim sajdah"],
  42: ["ash shura", "shura", "consultation"],
  43: ["az zukhruf", "zukhruf", "the gold ornaments"],
  44: ["ad dukhan", "dukhan", "the smoke"],
  45: ["al jathiyah", "jathiyah", "the crouching"],
  46: ["al ahqaf", "ahqaf", "the wind curved sandhills"],
  47: ["muhammad"],
  48: ["al fath", "fath", "the victory"],
  49: ["al hujurat", "hujurat", "the rooms"],
  50: ["qaf"],
  51: ["adh dhariyat", "dhariyat", "the winnowing winds"],
  52: ["at tur", "tur", "the mount"],
  53: ["an najm", "najm", "the star"],
  54: ["al qamar", "qamar", "the moon"],
  55: ["ar rahman", "rahman", "rehman", "the beneficent", "the most merciful"],
  56: ["al waqiah", "waqiah", "waqia", "the inevitable"],
  57: ["al hadid", "hadid", "the iron"],
  58: ["al mujadila", "mujadila", "mujadilah", "the pleading woman"],
  59: ["al hashr", "hashr", "the exile"],
  60: ["al mumtahanah", "mumtahanah", "the examined one"],
  61: ["as saff", "saff", "the ranks"],
  62: ["al jumuah", "jumuah", "jumah", "friday"],
  63: ["al munafiqun", "munafiqun", "the hypocrites"],
  64: ["at taghabun", "taghabun", "mutual disillusion"],
  65: ["at talaq", "talaq", "divorce"],
  66: ["at tahrim", "tahrim", "the prohibition"],
  67: ["al mulk", "mulk", "tabarak", "the sovereignty", "dominion"],
  68: ["al qalam", "qalam", "nun", "the pen"],
  69: ["al haqqah", "haqqah", "the reality"],
  70: ["al maarij", "maarij", "the ascending stairways"],
  71: ["nuh", "noah"],
  72: ["al jinn", "jinn", "the jinn"],
  73: ["al muzzammil", "muzzammil", "muzammil", "the enshrouded one"],
  74: ["al muddaththir", "muddathir", "mudassir", "the cloaked one"],
  75: ["al qiyamah", "qiyamah", "the resurrection"],
  76: ["al insan", "insan", "dahr", "ad dahr", "man"],
  77: ["al mursalat", "mursalat", "the emissaries"],
  78: ["an naba", "naba", "amma", "the tidings"],
  79: ["an naziat", "naziat", "those who drag forth"],
  80: ["abasa", "'abasa", "he frowned"],
  81: ["at takwir", "takwir", "the overthrowing"],
  82: ["al infitar", "infitar", "the cleaving"],
  83: ["al mutaffifin", "mutaffifin", "the defrauding"],
  84: ["al inshiqaq", "inshiqaq", "the splitting open"],
  85: ["al buruj", "buruj", "burooj", "the constellations"],
  86: ["at tariq", "tariq", "the night comer"],
  87: ["al ala", "ala", "a'la", "the most high"],
  88: ["al ghashiyah", "ghashiyah", "the overwhelming"],
  89: ["al fajr", "fajr", "the dawn"],
  90: ["al balad", "balad", "the city"],
  91: ["ash shams", "shams", "the sun"],
  92: ["al layl", "layl", "lail", "the night"],
  93: ["ad duha", "duha", "the morning hours"],
  94: ["ash sharh", "sharh", "inshirah", "alam nashrah", "the relief"],
  95: ["at tin", "tin", "the fig"],
  96: ["al alaq", "alaq", "iqra", "the clot"],
  97: ["al qadr", "qadr", "the power", "night of decree"],
  98: ["al bayyinah", "bayyinah", "bayyina", "the clear proof"],
  99: ["az zalzalah", "zalzalah", "zilzal", "the earthquake"],
  100: ["al adiyat", "adiyat", "the courser"],
  101: ["al qariah", "qariah", "the calamity"],
  102: ["at takathur", "takathur", "competition in increase"],
  103: ["al asr", "asr", "the declining day", "time"],
  104: ["al humazah", "humazah", "the traducer"],
  105: ["al fil", "fil", "feel", "the elephant"],
  106: ["quraysh", "quraish"],
  107: ["al maun", "maun", "small kindnesses"],
  108: ["al kawthar", "kawthar", "kauthar", "abundance"],
  109: ["al kafirun", "kafirun", "the disbelievers"],
  110: ["an nasr", "nasr", "the divine support"],
  111: ["al masad", "masad", "lahab", "the palm fiber"],
  112: ["al ikhlas", "ikhlas", "sincerity", "monotheism"],
  113: ["al falaq", "falaq", "the daybreak"],
  114: ["an nas", "nas", "mankind"]
};

function isTranslationOrTafsir(text) {
  if (!text || typeof text !== "string") return false;
  return /(?:translation|transl|অনুবাদ|উচ্চারণ|বাংলা|bangla|bengali|tarjuma|tarjama|urdu|hindi|english|tafsir|tafseer|meaning|অর্থ|bayan|dars|waz|lecture|sheikh|mufti)/i.test(text);
}
window.isTranslationOrTafsir = isTranslationOrTafsir;

function resolveSurahInfo(text, allowTranslation = false) {
  if (!text || typeof text !== "string") return null;
  const str = text.trim();
  if (!str) return null;

  // Do not resolve to Arabic Mishary audio if user explicitly requested a translation, tafsir, or lecture
  if (!allowTranslation && isTranslationOrTafsir(str)) {
    return null;
  }

  // 1. Check for explicit number: "surah 1", "surat 02", "036 surah", "surah #114", "surah: 55", or standalone number
  const numMatch = str.match(/(?:surah|surat|soorah)\s*[:#.-]?\s*(\d{1,3})/i) ||
                   str.match(/^(\d{1,3})\s*[:.-]?\s*(?:surah|surat)/i) ||
                   str.match(/^(\d{1,3})$/);
  if (numMatch) {
    const n = parseInt(numMatch[1], 10);
    if (n >= 1 && n <= 114) {
      return { number: n, name: SURAH_NAMES[n] };
    }
  }

  // 2. Check for leading track numbering like "001 Al-Fatihah", "02. Al-Baqarah", "36 - Ya-Sin"
  const leadingNumMatch = str.match(/^0*(\d{1,3})\s*[:.-]\s*(.+)$/);
  if (leadingNumMatch) {
    const n = parseInt(leadingNumMatch[1], 10);
    if (n >= 1 && n <= 114) {
      return { number: n, name: SURAH_NAMES[n] };
    }
  }

  // 3. Normalize string for word/alias lookup
  const clean = str.toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // If text doesn't mention Surah or Quran, only match if it starts with "al " or is a very specific Surah alias
  const hasSurahKeyword = /(?:surah|surat|quran|koran|tilawat|recitation|ayat)/i.test(str);

  // Check aliases
  for (let num = 1; num <= 114; num++) {
    const aliases = SURAH_ALIASES[num] || [];
    const surahNameClean = SURAH_NAMES[num].toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    
    if (clean.includes(surahNameClean)) {
      return { number: num, name: SURAH_NAMES[num] };
    }

    for (const alias of aliases) {
      const aliasClean = alias.replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
      const regex = new RegExp(`(^|\\s)${aliasClean}(\\s|$)`, "i");
      if (regex.test(clean)) {
        const isPrefixedArabic = /^(al|an|at|as|ar|ash|az|surah|surat)\s/.test(aliasClean);
        if (!hasSurahKeyword && !isPrefixedArabic && clean !== aliasClean) {
          continue;
        }
        return { number: num, name: SURAH_NAMES[num] };
      }
    }
  }

  return null;
}
window.resolveSurahInfo = resolveSurahInfo;

function isIslamicText(text) {
  if (!text) return false;
  if (resolveSurahInfo(text, true)) return true;
  const s = String(text).toLowerCase();
  return /(?:quran|surah|surat|ayat|tilawat|tilawah|qari|mishary|alafasy|sudais|abdul\s*basit|ghamdi|muaiqly|minshawi|hussary|nasheed|anasheed|naat|hamd|bayan|waz|gojol|ghazal|kalarob|islamic)/i.test(s);
}
window.isIslamicText = isIslamicText;

function isIslamicTrack(track) {
  if (!track) return false;
  if (track.filterMode === "strict" || track.source === "quran") return true;
  if (track.streamUrl && track.streamUrl.includes("quranicaudio.com")) return true;
  return isIslamicText(track.title) || isIslamicText(track.author) || isIslamicText(track.artist) || isIslamicText(track.query);
}
window.isIslamicTrack = isIslamicTrack;

// ==========================================================================
// TRENDING INDIAN SPOTIFY PLAYLISTS DATA
// ==========================================================================
const DEFAULT_MUSIC_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.85"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>';

const SPOTIFY_INDIAN_PLAYLISTS = [
  {
    id: "top50-india",
    genre: "charts",
    badge: "Official Chart",
    name: "Top 50 - India",
    desc: "Your daily update of the most played tracks in India right now on Spotify Charts.",
    coverUrl: "covers/top50_india.jpg",
    gradient: "linear-gradient(145deg, #1C2028 0%, #101217 100%)",
    tracksCount: 10,
    tags: ["Daily Hits", "Trending #1", "All India"],
    tracks: [
      { title: "Tauba Tauba", artist: "Karan Aujla & Badshah", duration: "03:26" },
      { title: "Aaj Ki Raat", artist: "Sachin-Jigar, Madhubanti & Divya", duration: "03:48" },
      { title: "Chuttamalle", artist: "Anirudh Ravichander & Shilpa Rao", duration: "03:45" },
      { title: "Sajni", artist: "Arijit Singh & Ram Sampath", duration: "02:50" },
      { title: "Illuminati", artist: "Sushin Shyam & Dabzee", duration: "03:12" },
      { title: "Ve Kamleya", artist: "Arijit Singh & Shreya Ghoshal", duration: "04:06" },
      { title: "Husn", artist: "Anuv Jain", duration: "03:38" },
      { title: "O Sajni Re", artist: "Arijit Singh", duration: "03:25" },
      { title: "Tujhe Kitna Chahne Lage", artist: "Arijit Singh & Mithoon", duration: "04:44" },
      { title: "Apna Bana Le", artist: "Arijit Singh & Sachin-Jigar", duration: "04:21" }
    ]
  },
  {
    id: "bollywood-butter",
    genre: "bollywood",
    badge: "Bollywood #1",
    name: "Bollywood Butter",
    desc: "The ultimate Bollywood playlist packed with signature blockbusters and love anthems.",
    coverUrl: "covers/bollywood_butter.jpg",
    gradient: "linear-gradient(145deg, #222630 0%, #121419 100%)",
    tracksCount: 8,
    tags: ["Bollywood", "Love Anthems", "Romance"],
    tracks: [
      { title: "Kesariya", artist: "Arijit Singh & Pritam (Brahmastra)", duration: "04:28" },
      { title: "Tum Hi Ho", artist: "Arijit Singh & Mithoon (Aashiqui 2)", duration: "04:22" },
      { title: "Tere Vaaste", artist: "Varun Jain & Sachin-Jigar", duration: "03:09" },
      { title: "Dil Diyan Gallan", artist: "Atif Aslam & Vishal-Shekhar", duration: "04:20" },
      { title: "Raataan Lambiyan", artist: "Jubin Nautiyal & Asees Kaur", duration: "03:50" },
      { title: "Ghungroo", artist: "Arijit Singh & Shilpa Rao (War)", duration: "05:02" },
      { title: "Pee Loon", artist: "Mohit Chauhan (OUATIM)", duration: "04:47" },
      { title: "Shayad", artist: "Arijit Singh & Pritam", duration: "04:07" }
    ]
  },
  {
    id: "hot-hits-hindi",
    genre: "hothits",
    badge: "Trending Hot",
    name: "Hot Hits Hindi",
    desc: "Catch the hottest Hindi tracks setting the country on fire this week.",
    coverUrl: "covers/hot_hits_hindi.jpg",
    gradient: "linear-gradient(145deg, #1E222B 0%, #111317 100%)",
    tracksCount: 7,
    tags: ["New Releases", "Fresh Viral", "Hindi Pop"],
    tracks: [
      { title: "Naina", artist: "Crew - Diljit Dosanjh & Badshah", duration: "03:00" },
      { title: "Pehle Bhi Main", artist: "Vishal Mishra & Harshavardhan (Animal)", duration: "04:10" },
      { title: "Satranga", artist: "Arijit Singh & Shreyas Puranik", duration: "04:31" },
      { title: "Chaleya", artist: "Arijit Singh & Shilpa Rao (Jawan)", duration: "03:20" },
      { title: "Heeriye", artist: "Jasleen Royal & Arijit Singh", duration: "03:15" },
      { title: "Maan Meri Jaan", artist: "King", duration: "03:14" },
      { title: "Zihaal e Miskin", artist: "Vishal Mishra & Shreya Ghoshal", duration: "04:05" }
    ]
  },
  {
    id: "punjabi-101",
    genre: "punjabi",
    badge: "Punjabi Bangers",
    name: "Punjabi 101",
    desc: "The premier Punjabi anthem hub: Karan Aujla, Diljit Dosanjh, AP Dhillon & Shubh.",
    coverUrl: "covers/punjabi_101.jpg",
    gradient: "linear-gradient(145deg, #232732 0%, #13151B 100%)",
    tracksCount: 8,
    tags: ["Punjabi Hip-Hop", "Bhangra", "Urban Desi"],
    tracks: [
      { title: "Softly", artist: "Karan Aujla & Ikky", duration: "02:35" },
      { title: "Winning Speech", artist: "Karan Aujla & Mxrci", duration: "03:42" },
      { title: "GOAT", artist: "Diljit Dosanjh", duration: "03:43" },
      { title: "Lover", artist: "Diljit Dosanjh & Intense", duration: "03:05" },
      { title: "Cheques", artist: "Shubh", duration: "03:03" },
      { title: "Elevated", artist: "Shubh", duration: "03:20" },
      { title: "Brown Munde", artist: "AP Dhillon, Gurinder Gill & Shinda Kahlon", duration: "04:27" },
      { title: "295", artist: "Sidhu Moose Wala", duration: "04:30" }
    ]
  },
  {
    id: "arijit-singh-essentials",
    genre: "arijit",
    badge: "King of Melodies",
    name: "Arijit Singh: King of Romance",
    desc: "The definitive collection of soul-stirring masterpieces by India's voice of emotion.",
    coverUrl: "covers/arijit_singh.jpg",
    gradient: "linear-gradient(145deg, #1F232D 0%, #111318 100%)",
    tracksCount: 8,
    tags: ["Arijit Singh", "Heartfelt", "Pure Vocal"],
    tracks: [
      { title: "Channa Mereya", artist: "Arijit Singh (Ae Dil Hai Mushkil)", duration: "04:49" },
      { title: "Tum Hi Ho", artist: "Arijit Singh", duration: "04:22" },
      { title: "Agar Tum Saath Ho", artist: "Arijit Singh & Alka Yagnik", duration: "05:41" },
      { title: "Ilahi", artist: "Arijit Singh (YJHD)", duration: "03:49" },
      { title: "Hawayein", artist: "Arijit Singh & Pritam", duration: "04:50" },
      { title: "Kalank Title Track", artist: "Arijit Singh", duration: "05:11" },
      { title: "Kabira", artist: "Arijit Singh & Harshdeep Kaur", duration: "04:11" },
      { title: "Mast Magan", artist: "Arijit Singh & Chinmayi", duration: "04:40" }
    ]
  },
  {
    id: "atif-aslam-essentials",
    genre: "atif",
    badge: "Soul Anthems",
    name: "Atif Aslam: Soul Anthems",
    desc: "Unforgettable vocal classics, romantic ballads and spiritual tributes from Atif Aslam.",
    coverUrl: "covers/atif_aslam.jpg",
    gradient: "linear-gradient(145deg, #212530 0%, #12141A 100%)",
    tracksCount: 7,
    tags: ["Atif Aslam", "Sufi-Pop", "Evergreen"],
    tracks: [
      { title: "Tajdar-e-Haram", artist: "Atif Aslam (Coke Studio)", duration: "10:28" },
      { title: "Woh Lamhe", artist: "Atif Aslam (Zeher)", duration: "05:20" },
      { title: "Tera Hone Laga Hoon", artist: "Atif Aslam & Alisha Chinai", duration: "04:59" },
      { title: "Jeena Jeena", artist: "Atif Aslam (Badlapur)", duration: "03:49" },
      { title: "Pehli Nazar Mein", artist: "Atif Aslam (Race)", duration: "05:14" },
      { title: "Tu Jaane Na", artist: "Atif Aslam", duration: "05:41" },
      { title: "Aadat", artist: "Atif Aslam (Jal)", duration: "04:28" }
    ]
  },
  {
    id: "sufi-qawwali-mystics",
    genre: "sufi",
    badge: "Spiritual Ecstasy",
    name: "Sufi & Qawwali Mystics",
    desc: "Divine spiritual trance, sacred verses and timeless qawwalis.",
    coverUrl: "covers/sufi_mystics.jpg",
    gradient: "linear-gradient(145deg, #1D212A 0%, #101216 100%)",
    tracksCount: 7,
    tags: ["Sufi", "Qawwali", "Spiritual"],
    tracks: [
      { title: "Dam Mast Qalandar", artist: "Nusrat Fateh Ali Khan", duration: "08:15", query: "https://www.youtube.com/watch?v=SKZAiWSquA0", url: "https://www.youtube.com/watch?v=SKZAiWSquA0", source: "youtube" },
      { title: "Afreen Afreen", artist: "Rahat Fateh Ali Khan & Momina Mustehsan", duration: "06:45" },
      { title: "Kun Faya Kun", artist: "A.R. Rahman, Javed Ali & Mohit Chauhan", duration: "07:53" },
      { title: "Khwaja Mere Khwaja", artist: "A.R. Rahman (Jodhaa Akbar)", duration: "06:56" },
      { title: "Chap Tilak Sab Cheen Li", artist: "Rahat Fateh Ali Khan", duration: "06:12" },
      { title: "Bhar Do Jholi Meri", artist: "Adnan Sami (Bajrangi Bhaijaan)", duration: "08:19" },
      { title: "Mast Nazron Se Allah Bachaye", artist: "Nusrat Fateh Ali Khan", duration: "07:22" }
    ]
  },
  {
    id: "indie-india-chill",
    genre: "indie",
    badge: "Desi Acoustic",
    name: "Indie India Chill",
    desc: "Warm acoustic melodies, poetic lyrics, and relaxing desi indie tunes.",
    coverUrl: "https://i.scdn.co/image/ab67706f00000002656f14776fbb39aa2ae900f0",
    gradient: "linear-gradient(145deg, #20242E 0%, #111317 100%)",
    tracksCount: 6,
    tags: ["Indian Indie", "Acoustic", "Chillout"],
    tracks: [
      { title: "Baarishein", artist: "Anuv Jain", duration: "03:27" },
      { title: "Alag Aasmaan", artist: "Anuv Jain", duration: "03:52" },
      { title: "Cold/Mess", artist: "Prateek Kuhad", duration: "04:45" },
      { title: "Kasoor", artist: "Prateek Kuhad", duration: "03:16" },
      { title: "Khoj (Passing By)", artist: "When Chai Met Toast", duration: "03:40" },
      { title: "Iraaday", artist: "Ruvii & Abdul Hannan", duration: "03:18" }
    ]
  },
  {
    id: "tollywood-bangers",
    genre: "south",
    badge: "Telugu Mass Beats",
    name: "Tollywood Bangers (Telugu)",
    desc: "High-octane mass beats and viral Telugu chartbusters.",
    coverUrl: "covers/tollywood_bangers.jpg",
    gradient: "linear-gradient(145deg, #222631 0%, #12141A 100%)",
    tracksCount: 5,
    tags: ["Telugu", "Tollywood", "Mass Beats"],
    tracks: [
      { title: "Kurchi Madathapetti", artist: "Thaman S & Mahesh Babu", duration: "03:36" },
      { title: "Oo Antava Mava", artist: "Devi Sri Prasad & Indravathi (Pushpa)", duration: "03:48" },
      { title: "Naatu Naatu", artist: "M.M. Keeravaani & Rahul Sipligunj (RRR)", duration: "03:36" },
      { title: "Samajavaragamana", artist: "Sid Sriram & Thaman S", duration: "04:34" },
      { title: "Butta Bomma", artist: "Armaan Malik & Thaman S", duration: "03:18" }
    ]
  },
  {
    id: "kollywood-chartbusters",
    genre: "south",
    badge: "Tamil Hits",
    name: "Kollywood Chartbusters (Tamil)",
    desc: "Anirudh Ravichander and A.R. Rahman trending Tamil master tracks.",
    coverUrl: "covers/kollywood.jpg",
    gradient: "linear-gradient(145deg, #1E222C 0%, #101217 100%)",
    tracksCount: 5,
    tags: ["Tamil", "Kollywood", "Anirudh Hits"],
    tracks: [
      { title: "Hukum - Thalaivar Alappara", artist: "Anirudh Ravichander (Jailer)", duration: "03:27" },
      { title: "Naa Ready", artist: "Anirudh Ravichander & Thalapathy Vijay (Leo)", duration: "04:08" },
      { title: "Arabic Kuthu", artist: "Anirudh Ravichander & Jonita Gandhi", duration: "04:39" },
      { title: "Vaathi Coming", artist: "Anirudh Ravichander (Master)", duration: "03:50" },
      { title: "Enjoy Enjaami", artist: "Dhee & Arivu", duration: "04:47" }
    ]
  }
];

// Islamic Status & Spoken Kalam Items
const ISLAMIC_VIBES_ITEMS = [
  { title: "Hasbi Rabbi Jallallah", artist: "Sami Yusuf", badge: "Vocal Remake", query: "hasbi rabbi jallallah sami yusuf" },
  { title: "Maula Ya Salli Wa Sallim", artist: "Al-Afasy", badge: "Pure Nasheed", query: "maula ya salli wa sallim alafasy" },
  { title: "Qamarun Sidnan Nabi", artist: "Mustafa Atef", badge: "Islamic Kalam", query: "qamarun sidnan nabi mustafa atef" },
  { title: "Heart-Touching Waz Reminders", artist: "Mizanur Rahman Azhari", badge: "Islamic Speech", query: "emotional islamic bayan heart touching" }
];

// Global State
let currentState = null;
let currentActivePlaylist = null;
let currentFilterMode = "filterless"; // "filterless" | "strict" | "remix"
let isScrubbing = false;
let isVolumeDragging = false;
let currentTab = "queue";
let deferredInstallPrompt = null;

// Custom / Imported Spotify Playlists Store
let customPlaylists = [];
try {
  customPlaylists = JSON.parse(localStorage.getItem("imported_spotify_playlists") || "[]");
} catch(e) {}

function isSpotifyUrl(url) {
  if (!url || typeof url !== "string") return false;
  return /open\.spotify\.com\/(?:intl-[a-zA-Z]{2,5}\/)?(?:user\/[^/]+\/)?(playlist|album|track|artist|show|episode)\/([a-zA-Z0-9]+)/i.test(url) ||
         /spotify:(playlist|album|track|artist|show|episode):([a-zA-Z0-9]+)/i.test(url) ||
         /(?:spotify\.link|spotify\.app\.link)\/[a-zA-Z0-9_-]+/i.test(url);
}

function extractSpotifyUrl(text) {
  if (!text || typeof text !== "string") return null;
  const match = text.match(/https?:\/\/open\.spotify\.com\/(?:intl-[a-zA-Z]{2,5}\/)?(?:user\/[^/]+\/)?(playlist|album|track|artist|show|episode)\/[a-zA-Z0-9]+(\?[^\s]*)?/i) ||
                text.match(/spotify:(playlist|album|track|artist|show|episode):[a-zA-Z0-9]+/i) ||
                text.match(/https?:\/\/(?:spotify\.link|spotify\.app\.link)\/[a-zA-Z0-9_-]+(\?[^\s]*)?/i);
  return match ? match[0] : null;
}

function extractYouTubePlaylistId(urlOrId) {
  if (!urlOrId || typeof urlOrId !== "string") return null;
  const s = urlOrId.trim();
  // 1. URL with list= query parameter (watch?v=...&list=... or playlist?list=...)
  const listMatch = s.match(/[?&]list=([a-zA-Z0-9_-]+)/i);
  if (listMatch) return listMatch[1];
  // 2. Direct playlist URL: youtube.com/playlist?list=... or youtube.com/playlist/...
  const plMatch = s.match(/(?:youtube\.com|youtu\.be)\/playlist\/?\?list=([a-zA-Z0-9_-]+)/i);
  if (plMatch) return plMatch[1];
  // 3. Raw Playlist ID: PL..., OLAK5uy_..., RD..., UU..., LL..., FL..., TL..., CL...
  if (/^(?:PL|OLAK5uy_|RD|UU|LL|FL|TL|CL)[a-zA-Z0-9_-]{10,}$/.test(s)) {
    return s;
  }
  return null;
}

function isYouTubeUrl(url) {
  if (!url || typeof url !== "string") return false;
  const s = url.trim();
  return /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?|shorts\/|playlist\?|embed\/)|youtu\.be\/)/i.test(s) ||
         /(?:youtube\.com\/watch\?v=[a-zA-Z0-9_-]+|youtu\.be\/[a-zA-Z0-9_-]+|youtube\.com\/shorts\/[a-zA-Z0-9_-]+|youtube\.com\/playlist\?list=[a-zA-Z0-9_-]+)/i.test(s) ||
         Boolean(extractYouTubePlaylistId(s));
}

function extractYouTubeUrl(str) {
  if (!str || typeof str !== "string") return null;
  const match = str.match(/https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?[^\s]+|shorts\/[^\s]+|playlist\?[^\s]+|embed\/[^\s]+)|youtu\.be\/[^\s]+)/i);
  return match ? match[0] : null;
}
window.extractYouTubePlaylistId = extractYouTubePlaylistId;
window.isYouTubeUrl = isYouTubeUrl;
window.extractYouTubeUrl = extractYouTubeUrl;

// ==========================================================================
// SIMPMUSIC YOUTUBE MUSIC ENGINE + IN-APP GOOGLE LOGIN + HOME LIST RENDERER
// ==========================================================================
function parseSearchQueryAndFilterFrontend(rawQuery, fallbackMode = "filterless") {
  let q = String(rawQuery || "").replace(/\u00A0/g, " ").replace(/\u200B/g, "").trim();
  let mode = fallbackMode;
  if (/^#strict\b/i.test(q) || q.startsWith("#")) {
    mode = "strict";
    q = q.replace(/^#(?:strict\b)?/i, "").trim();
  } else if (/^\*vibes\b/i.test(q) || q.startsWith("*")) {
    mode = "remix";
    q = q.replace(/^\*(?:vibes\b)?/i, "").trim();
  } else if (/^~free\b/i.test(q) || q.startsWith("~")) {
    mode = "filterless";
    q = q.replace(/^~(?:free\b)?/i, "").trim();
  }
  return { query: q, mode };
}

function syncFilterChipUI(mode) {
  if (!mode) return;
  document.querySelectorAll(".filter-chip[data-mode]").forEach(c => {
    c.classList.toggle("active", c.getAttribute("data-mode") === mode);
  });
  document.querySelectorAll(".mobile-filter-chip[data-filter]").forEach(c => {
    c.classList.toggle("active", c.getAttribute("data-filter") === mode);
  });
}

const __nativeYtmPending = new Map();
let __nativeYtmSeq = 0;

window.__onNativeYtmResponse = function(requestId, ok, rawPayload) {
  const entry = __nativeYtmPending.get(requestId);
  if (!entry) return;
  __nativeYtmPending.delete(requestId);
  clearTimeout(entry.timer);
  if (!ok) {
    entry.reject(new Error(typeof rawPayload === "string" ? rawPayload : "Native YTM error"));
    return;
  }
  try {
    entry.resolve(typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload);
  } catch (e) {
    entry.reject(e);
  }
};

function nativeYtmPost(endpoint, body = {}, cookieOverride = "") {
  return new Promise((resolve, reject) => {
    if (!window.AndroidAudioBridge || typeof window.AndroidAudioBridge.ytMusicFetch !== "function") {
      return reject(new Error("Native bridge unavailable"));
    }
    const id = `ytm_${Date.now()}_${++__nativeYtmSeq}`;
    const timer = setTimeout(() => {
      __nativeYtmPending.delete(id);
      reject(new Error("Native YTM timeout"));
    }, 8500);
    __nativeYtmPending.set(id, { resolve, reject, timer });
    const cookie = cookieOverride || localStorage.getItem("ahm_ytm_cookie") || window.AndroidAudioBridge.getYtMusicCookie?.() || "";
    window.AndroidAudioBridge.ytMusicFetch(id, endpoint, JSON.stringify(body || {}), cookie);
  });
}

function ytmRunsText(obj) {
  if (!obj) return "";
  if (typeof obj === "string") return obj;
  if (typeof obj.simpleText === "string") return obj.simpleText;
  if (Array.isArray(obj.runs)) return obj.runs.map(r => r?.text || "").join("");
  return "";
}

function ytmBestThumb(r, vid = null) {
  const thumbs = r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || r?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || r?.thumbnails || [];
  if (Array.isArray(thumbs) && thumbs.length > 0) {
    let url = thumbs[thumbs.length - 1]?.url || thumbs[0]?.url || "";
    if (url.startsWith("//")) url = `https:${url}`;
    if (url.includes("lh3.googleusercontent.com") && url.includes("=w")) {
      url = url.replace(/=w\d+-h\d+[^&\s]*/i, "=w544-h544-l90-rj");
    }
    if (url) return url;
  }
  return vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : "logo.png";
}

function parseYtmShelvesClient(json) {
  const rawShelves = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node.musicShelfRenderer) rawShelves.push({ kind: "shelf", node: node.musicShelfRenderer });
    if (node.musicCarouselShelfRenderer) rawShelves.push({ kind: "carousel", node: node.musicCarouselShelfRenderer });
    if (node.gridRenderer) rawShelves.push({ kind: "grid", node: node.gridRenderer });
    if (node.musicPlaylistShelfRenderer) rawShelves.push({ kind: "playlist", node: node.musicPlaylistShelfRenderer });
    Object.keys(node).forEach(k => {
      if (!["musicShelfRenderer", "musicCarouselShelfRenderer", "gridRenderer", "musicPlaylistShelfRenderer"].includes(k)) {
        walk(node[k]);
      }
    });
  };
  walk(json);

  const shelves = [];
  for (const entry of rawShelves) {
    const n = entry.node;
    const hdr = n?.header?.musicCarouselShelfBasicHeaderRenderer || n?.header?.musicShelfRenderer || n;
    const title = ytmRunsText(hdr?.title || n?.title).trim() || "YouTube Music";
    const strapline = ytmRunsText(hdr?.strapline).trim();
    const items = [];
    for (const raw of (n.contents || n.items || [])) {
      const rl = raw?.musicResponsiveListItemRenderer;
      const tr = raw?.musicTwoRowItemRenderer;
      if (rl) {
        const c0 = rl.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
        const c1 = rl.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
        const t = c0.map(x => x.text || "").join("").trim();
        if (!t) continue;
        const vid = rl.playlistItemData?.videoId || rl.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId || null;
        const bid = rl.navigationEndpoint?.browseEndpoint?.browseId || null;
        const author = c1.map(x => x.text || "").join("").replace(/^(Song|Video)\s*•\s*/i, "").split("•")[0].trim() || "YouTube Music";
        if (vid) {
          const wUrl = `https://www.youtube.com/watch?v=${vid}`;
          items.push({ type: "song", id: `yt-${vid}`, videoId: vid, title: t, author, artist: author, duration: 210000, artworkUrl: ytmBestThumb(rl, vid), url: wUrl, proxyStreamUrl: `/api/stream-audio?url=${encodeURIComponent(wUrl)}`, source: "ytmusic" });
        } else if (bid) {
          const listId = bid.startsWith("VL") ? bid.slice(2) : bid;
          items.push({ type: "playlist", id: bid, browseId: bid, playlistId: listId, title: t, author, artworkUrl: ytmBestThumb(rl), url: `https://music.youtube.com/playlist?list=${listId}`, source: "ytmusic" });
        }
      } else if (tr) {
        const t = ytmRunsText(tr.title).trim();
        if (!t) continue;
        const nav = tr.navigationEndpoint || {};
        const vid = nav.watchEndpoint?.videoId || tr.thumbnailOverlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId || null;
        const bid = nav.browseEndpoint?.browseId || null;
        const plId = nav.watchPlaylistEndpoint?.playlistId || nav.watchEndpoint?.playlistId || (bid?.startsWith("VL") ? bid.slice(2) : bid);
        const sub = ytmRunsText(tr.subtitle).trim();
        if (vid && !bid) {
          const wUrl = `https://www.youtube.com/watch?v=${vid}`;
          items.push({ type: "song", id: `yt-${vid}`, videoId: vid, title: t, author: sub.replace(/^Song\s*•\s*/i, "") || "YouTube Music", artist: sub || "YouTube Music", duration: 210000, artworkUrl: ytmBestThumb(tr, vid), url: wUrl, proxyStreamUrl: `/api/stream-audio?url=${encodeURIComponent(wUrl)}`, source: "ytmusic" });
        } else {
          items.push({ type: "playlist", id: bid || plId || t, browseId: bid, playlistId: plId, title: t, author: sub || "YouTube Music", artworkUrl: ytmBestThumb(tr), url: plId ? `https://music.youtube.com/playlist?list=${plId}` : `https://music.youtube.com/browse/${bid}`, source: "ytmusic" });
        }
      }
    }
    if (items.length > 0) {
      shelves.push({ title, strapline, shelfType: entry.kind === "shelf" ? "quick_picks" : "cards", items });
    }
  }
  return shelves;
}

const YtmClient = {
  cookie: localStorage.getItem("ahm_ytm_cookie") || "",
  account: (() => {
    try { return JSON.parse(localStorage.getItem("ahm_ytm_account") || "null"); } catch (_) { return null; }
  })(),
  activeTab: "home",
  homeCache: null,

  restoreFromStorage() {
    const bridgeCookie = window.AndroidAudioBridge?.getYtMusicCookie?.() || "";
    if (bridgeCookie && !this.cookie) {
      this.cookie = bridgeCookie;
      localStorage.setItem("ahm_ytm_cookie", bridgeCookie);
    }
    if (this.cookie && !this.account) {
      this.fetchAccount().catch(() => {});
    }
  },

  async requestBackendOrNative(apiPath, nativeEndpoint, nativeBody, transformFn) {
    try {
      const r = await fetch(resolveApiUrl(apiPath));
      if (r.ok) {
        const data = await r.json();
        if (data && data.success) return data;
      }
    } catch (_) {}
    if (window.AndroidAudioBridge?.ytMusicFetch) {
      const rawJson = await nativeYtmPost(nativeEndpoint, nativeBody, this.cookie);
      return transformFn(rawJson);
    }
    throw new Error("YouTube Music service unavailable");
  },

  async fetchAccount() {
    try {
      const data = await this.requestBackendOrNative("/api/ytmusic/account", "account/account_menu", {}, (raw) => {
        const hdr = raw?.actions?.[0]?.openPopupAction?.popup?.multiPageMenuRenderer?.header?.activeAccountHeaderRenderer;
        if (!hdr) return { success: true, authenticated: false, account: null };
        const name = ytmRunsText(hdr.accountName).trim();
        const email = ytmRunsText(hdr.email).trim();
        const handle = ytmRunsText(hdr.channelHandle).trim();
        const thumbs = hdr.accountPhoto?.thumbnails || [];
        return {
          success: true,
          authenticated: Boolean(name || email),
          account: { authenticated: true, name: name || handle || email, email, handle, avatar: thumbs[thumbs.length - 1]?.url || "logo.png" }
        };
      });
      if (data.account) {
        this.account = data.account;
        localStorage.setItem("ahm_ytm_account", JSON.stringify(data.account));
      }
      return data;
    } catch (_) {
      return { success: false, authenticated: Boolean(this.cookie), account: this.account };
    }
  },

  async fetchHome(force = false) {
    if (!force && this.homeCache && this.homeCache.shelves?.length) return this.homeCache;
    const data = await this.requestBackendOrNative("/api/ytmusic/home", "browse", { browseId: "FEmusic_home" }, (raw) => ({
      success: true,
      shelves: parseYtmShelvesClient(raw),
      chips: []
    }));
    if (data?.shelves?.length) this.homeCache = data;
    return data;
  },

  async fetchExplore() {
    return await this.requestBackendOrNative("/api/ytmusic/explore", "browse", { browseId: "FEmusic_explore" }, (raw) => ({
      success: true,
      shelves: parseYtmShelvesClient(raw)
    }));
  },

  async fetchLiked() {
    return await this.requestBackendOrNative("/api/ytmusic/liked", "browse", { browseId: "FEmusic_liked_videos" }, (raw) => {
      const shelves = parseYtmShelvesClient(raw);
      const tracks = [];
      shelves.forEach(s => s.items.forEach(it => { if (it.videoId) tracks.push(it); }));
      return { success: true, authenticated: Boolean(this.cookie), tracks };
    });
  },

  async fetchLibrary() {
    return await this.requestBackendOrNative("/api/ytmusic/library", "browse", { browseId: "FEmusic_liked_playlists" }, (raw) => {
      const shelves = parseYtmShelvesClient(raw);
      const playlists = [];
      shelves.forEach(s => s.items.forEach(it => playlists.push(it)));
      return { success: true, authenticated: Boolean(this.cookie), shelves, playlists };
    });
  },

  async fetchPlaylist(id) {
    const cleanId = String(id || "").trim();
    const bId = cleanId.startsWith("VL") || cleanId.startsWith("MPRE") || cleanId.startsWith("FE") ? cleanId : `VL${cleanId}`;
    return await this.requestBackendOrNative(`/api/ytmusic/playlist?id=${encodeURIComponent(cleanId)}`, "browse", { browseId: bId }, (raw) => {
      const hdr = raw?.header?.musicResponsiveHeaderRenderer || raw?.header?.musicDetailHeaderRenderer || {};
      const shelves = parseYtmShelvesClient(raw);
      const tracks = [];
      shelves.forEach(s => s.items.forEach(it => { if (it.videoId) tracks.push(it); }));
      return {
        success: true,
        playlist: {
          id: bId,
          title: ytmRunsText(hdr.title) || "YouTube Music Playlist",
          name: ytmRunsText(hdr.title) || "YouTube Music Playlist",
          author: ytmRunsText(hdr.straplineTextOne || hdr.subtitle) || "YouTube Music",
          artworkUrl: ytmBestThumb(hdr) !== "logo.png" ? ytmBestThumb(hdr) : (tracks[0]?.artworkUrl || "logo.png"),
          tracks,
          trackCount: tracks.length,
          source: "ytmusic"
        }
      };
    });
  },

  async search(query, type = "songs") {
    const paramsMap = { songs: "EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D", playlists: "EgWKAQIoAWoKEAMQBBAJEAoQBQ%3D%3D" };
    return await this.requestBackendOrNative(`/api/ytmusic/search?q=${encodeURIComponent(query)}&type=${encodeURIComponent(type)}`, "search", { query, ...(paramsMap[type] ? { params: paramsMap[type] } : {}) }, (raw) => {
      const shelves = parseYtmShelvesClient(raw);
      const results = [];
      shelves.forEach(s => s.items.forEach(it => results.push(it)));
      return { success: true, results };
    });
  },

  async suggestions(query) {
    return await this.requestBackendOrNative(`/api/ytmusic/suggestions?q=${encodeURIComponent(query)}`, "music/get_search_suggestions", { input: query }, (raw) => {
      const sugs = [];
      (raw?.contents || []).forEach(sec => {
        (sec?.searchSuggestionsSectionRenderer?.contents || []).forEach(c => {
          const t = ytmRunsText(c?.searchSuggestionRenderer?.suggestion).trim();
          if (t) sugs.push(t);
        });
      });
      return { success: true, suggestions: Array.from(new Set(sugs)).slice(0, 8) };
    });
  }
};
window.YtmClient = YtmClient;

window.handleYtMusicCookieLogin = async function(cookieStr) {
  if (!cookieStr || !cookieStr.trim()) return;
  const cleanCookie = cookieStr.trim();
  YtmClient.cookie = cleanCookie;
  localStorage.setItem("ahm_ytm_cookie", cleanCookie);
  try { window.AndroidAudioBridge?.setYtMusicCookie?.(cleanCookie); } catch (_) {}

  showToast("Verifying Google YouTube Music account...");
  try {
    const res = await fetch(resolveApiUrl("/api/ytmusic/auth"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cookie: cleanCookie })
    });
    const data = await res.json();
    if (data?.success && data.account) {
      YtmClient.account = data.account;
      localStorage.setItem("ahm_ytm_account", JSON.stringify(data.account));
    }
  } catch (_) {}

  if (!YtmClient.account) {
    await YtmClient.fetchAccount();
  }

  const acc = YtmClient.account || { authenticated: true, name: "Google Listener", email: "", avatar: "logo.png" };
  YtmClient.account = acc;
  localStorage.setItem("ahm_ytm_account", JSON.stringify(acc));
  currentUser = {
    id: acc.email || "ytm_google_user",
    username: acc.handle || acc.name || "ytm_user",
    displayName: acc.name || "Google Listener",
    email: acc.email || "",
    avatar: acc.avatar || "logo.png",
    type: "google"
  };
  localStorage.setItem("ahm_cached_user", JSON.stringify(currentUser));
  if (typeof window.handleNativeGoogleSignIn === "function") {
    try { window.handleNativeGoogleSignIn(acc.email || acc.name || "ytm_user@gmail.com"); } catch (_) {}
  }
  updateUserProfileUI();
  renderYtMusicAccountCard();
  if (document.getElementById("modalUserProfile")?.style.display === "flex") openProfileModal();
  loadYtmHomeShelves(true);
  if (currentActiveView === "ytmusic") loadYtMusicViewTab(YtmClient.activeTab);
  showToast(`Signed in to YouTube Music as ${acc.name || "Google User"}`);
};

function openWebGoogleLoginModal() {
  document.getElementById("webGoogleLoginOverlay")?.remove();
  const overlay = document.createElement("div");
  overlay.id = "webGoogleLoginOverlay";
  overlay.className = "spotify-modal-backdrop";
  overlay.style.display = "flex";
  overlay.style.zIndex = "100020";
  overlay.innerHTML = `
    <div class="spotify-modal-card" style="max-width: 420px; width: 92vw; padding: 20px;">
      <div class="modal-header" style="margin-bottom: 12px;">
        <h3 class="modal-title" style="display:flex;align-items:center;gap:8px;margin:0;">
          <svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/><path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.25 0-6-2.19-6.98-5.14H1.01v3.14C3.05 21.22 7.21 24 12 24z"/><path fill="#FBBC05" d="M5.02 14.03c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.17H1.01C.37 7.45 0 8.88 0 10.35s.37 2.9 1.01 4.18l4.01-3.14z"/><path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.78 1.01 6.83l4.01 3.14C6 6.94 8.75 4.75 12 4.75z"/></svg>
          <span>Sign in with Google</span>
        </h3>
        <button type="button" id="btnCloseWebGoogleModal" class="modal-close-btn">✕</button>
      </div>
      <p style="font-size:0.82rem;color:var(--text-secondary);margin:0 0 14px;">
        Sign in with your Google Account to sync your profile, favorites &amp; playlists, or connect YouTube Music directly.
      </p>
      <button type="button" id="btnWebGoogleChooser" class="btn-google-ytm-signin" style="width:100%;justify-content:center;padding:11px 16px;font-size:0.88rem;margin-bottom:12px;">
        Continue with Google Account
      </button>
      <div style="border-top:1px solid rgba(255,255,255,0.08);padding-top:12px;margin-top:4px;">
        <div style="font-size:0.78rem;font-weight:700;color:var(--text-primary);margin-bottom:6px;">Sync YouTube Music Library (Optional)</div>
        <div style="display:flex;gap:8px;margin-bottom:8px;">
          <a href="https://accounts.google.com/ServiceLogin?ltmpl=music&service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F" target="_blank" rel="noopener" class="simpmusic-playall-pill" style="text-decoration:none;display:inline-flex;align-items:center;">1. Open YT Music ↗</a>
          <span style="font-size:0.74rem;color:var(--text-secondary);align-self:center;">2. Paste YTM cookie if syncing Likes</span>
        </div>
        <div style="display:flex;gap:6px;">
          <input type="text" id="inputWebYtmCookie" class="auth-text-input" placeholder="Paste YTM Cookie header (SAPISID=...)" style="flex:1;font-size:0.78rem;padding:8px 10px;">
          <button type="button" id="btnWebSaveYtmCookie" class="btn-save-taste" style="width:auto;padding:8px 12px;font-size:0.78rem;">Connect</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector("#btnCloseWebGoogleModal")?.addEventListener("click", close);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });

  overlay.querySelector("#btnWebGoogleChooser")?.addEventListener("click", async () => {
    try {
      const stRes = await fetch(resolveApiUrl("/api/auth/google/status")).then(r => r.json()).catch(() => ({}));
      if (stRes && stRes.configured) {
        window.location.href = resolveApiUrl("/auth/google");
        return;
      }
    } catch (_) {}

    close();
    if (window.AuthService && typeof window.AuthService.showGoogleAccountChooserModal === "function") {
      window.AuthService.showGoogleAccountChooserModal(async (res) => {
        if (res && res.success && res.user) {
          if (res.token) localStorage.setItem("ahm_session_token", res.token);
          currentUser = res.user;
          localStorage.setItem("ahm_cached_user", JSON.stringify(res.user));
          YtmClient.account = {
            authenticated: true,
            name: res.user.displayName || res.user.username,
            email: res.user.email || "",
            avatar: res.user.avatar || "logo.png"
          };
          localStorage.setItem("ahm_ytm_account", JSON.stringify(YtmClient.account));
          updateUserProfileUI();
          renderYtMusicAccountCard();
          await loadUserFavorites();
          await loadUserQueue();
          await loadDailyRecommendations(true);
          saveUserVault();
          if (document.getElementById("modalUserProfile")?.style.display === "flex") openProfileModal();
          showToast(`Signed in with Google as ${res.user.displayName || res.user.email}`);
        }
      });
    }
  });

  overlay.querySelector("#btnWebSaveYtmCookie")?.addEventListener("click", () => {
    const val = (overlay.querySelector("#inputWebYtmCookie")?.value || "").trim();
    if (!val) return showToast("Paste a valid YouTube Music cookie first");
    close();
    window.handleYtMusicCookieLogin(val);
  });
}

function triggerGoogleYtMusicLogin() {
  if (window.AndroidAudioBridge && typeof window.AndroidAudioBridge.openYtMusicLogin === "function") {
    window.AndroidAudioBridge.openYtMusicLogin();
    return;
  }
  openWebGoogleLoginModal();
}
window.triggerGoogleYtMusicLogin = triggerGoogleYtMusicLogin;

async function logoutYtMusicAccount() {
  YtmClient.cookie = "";
  YtmClient.account = null;
  YtmClient.homeCache = null;
  localStorage.removeItem("ahm_ytm_cookie");
  localStorage.removeItem("ahm_ytm_account");
  try { window.AndroidAudioBridge?.clearYtMusicCookie?.(); } catch (_) {}
  try { await fetch(resolveApiUrl("/api/ytmusic/logout"), { method: "POST" }); } catch (_) {}
  renderYtMusicAccountCard();
  if (currentActiveView === "ytmusic") loadYtMusicViewTab(YtmClient.activeTab);
  if (document.getElementById("modalUserProfile")?.style.display === "flex") openProfileModal();
  showToast("Disconnected Google YouTube Music account");
}
window.logoutYtMusicAccount = logoutYtMusicAccount;

let _quickPicksTrackList = [];
function renderHomeQuickPicks(tracks, customHeading = null) {
  const grid = document.getElementById("gridHomeQuickPicks");
  if (!grid || !Array.isArray(tracks) || tracks.length === 0) return;

  _quickPicksTrackList = tracks.slice(0, 20);
  const headingEl = document.querySelector("#sectionHomeQuickPicks .simpmusic-shelf-heading");
  if (headingEl && customHeading) headingEl.textContent = customHeading;

  grid.innerHTML = "";
  _quickPicksTrackList.forEach((t, idx) => {
    const row = document.createElement("div");
    row.className = "simpmusic-qp-row";
    const art = t.artworkUrl || t.playlistCover || "logo.png";
    const artist = t.author || t.artist || "SimpleMusic";
    row.innerHTML = `
      <img class="simpmusic-qp-art" src="${escapeHtml(art)}" alt="" loading="lazy" onerror="this.src='logo.png'">
      <div class="simpmusic-qp-info">
        <div class="simpmusic-qp-title">${escapeHtml(t.title || "Track")}</div>
        <div class="simpmusic-qp-artist">${escapeHtml(artist)}</div>
      </div>
      <button type="button" class="simpmusic-qp-more" title="Add to Queue">+</button>
    `;
    row.querySelector(".simpmusic-qp-more")?.addEventListener("click", (e) => {
      e.stopPropagation();
      dispatchEnqueue(t.videoId ? t : (t.query || `${t.title} ${artist}`));
    });
    row.addEventListener("click", () => {
      dispatchPlayNow(t.videoId ? t : (t.query || `${t.title} ${artist}`), "filterless");
      const upNext = _quickPicksTrackList.slice(idx + 1).map(x => x.videoId ? x : ({ title: x.title, author: x.author || x.artist, artworkUrl: x.artworkUrl || x.playlistCover || "logo.png", query: x.query || `${x.title} ${x.author || x.artist}` }));
      if (upNext.length > 0 && typeof BrowserPlayer !== "undefined") {
        BrowserPlayer.queue = upNext;
        if (typeof renderQueueView === "function") renderQueueView();
      }
    });
    grid.appendChild(row);
  });
}
window.renderHomeQuickPicks = renderHomeQuickPicks;

function buildSimpMusicShelfHtmlElement(shelf) {
  const sec = document.createElement("section");
  sec.className = "ytm-shelf-block";
  const strap = shelf.strapline ? `<div class="simpmusic-shelf-strapline">${escapeHtml(shelf.strapline)}</div>` : "";
  const firstSong = shelf.items?.find(x => x.videoId);
  sec.innerHTML = `
    <div class="simpmusic-shelf-head">
      <div>${strap}<h2 class="simpmusic-shelf-heading">${escapeHtml(shelf.title || "Mixes")}</h2></div>
      ${firstSong ? `<button type="button" class="simpmusic-playall-pill">Play all</button>` : ""}
    </div>
    <div class="ytm-shelf-row"></div>
  `;
  if (firstSong) {
    sec.querySelector(".simpmusic-playall-pill")?.addEventListener("click", () => {
      const songs = shelf.items.filter(x => x.videoId);
      if (songs.length === 0) return;
      dispatchPlayNow(songs[0], "filterless");
      if (typeof BrowserPlayer !== "undefined") {
        BrowserPlayer.queue = songs.slice(1);
        if (typeof renderQueueView === "function") renderQueueView();
      }
    });
  }
  const row = sec.querySelector(".ytm-shelf-row");
  (shelf.items || []).forEach(it => {
    const card = document.createElement("div");
    card.className = `ytm-shelf-card ${it.type === "artist" ? "is-artist" : ""}`;
    card.innerHTML = `
      <img src="${escapeHtml(it.artworkUrl || "logo.png")}" alt="" loading="lazy" onerror="this.src='logo.png'">
      <div class="ytm-shelf-card-title">${escapeHtml(it.title || "")}</div>
      <div class="ytm-shelf-card-sub">${escapeHtml(it.author || "YouTube Music")}</div>
    `;
    card.addEventListener("click", () => {
      if (it.videoId) {
        dispatchPlayNow(it, "filterless");
      } else {
        openYtMusicPlaylist(it);
      }
    });
    row.appendChild(card);
  });
  return sec;
}

async function openYtMusicPlaylist(plItem) {
  const id = plItem?.browseId || plItem?.playlistId || plItem?.id;
  if (!id) return;
  showToast(`Opening ${plItem.title || "Playlist"}...`);
  try {
    const data = await YtmClient.fetchPlaylist(id);
    if (data?.playlist && Array.isArray(data.playlist.tracks) && data.playlist.tracks.length > 0) {
      openPlaylist(data.playlist);
      return;
    }
  } catch (_) {}
  if (plItem.url) {
    loadAndOpenSearchPlaylist(plItem);
  }
}
window.openYtMusicPlaylist = openYtMusicPlaylist;

async function loadYtmHomeShelves(force = false) {
  const container = document.getElementById("ytmHomeDynamicShelves");
  if (!container) return;
  try {
    const data = await YtmClient.fetchHome(force);
    const shelves = data?.shelves || [];
    if (shelves.length === 0) return;

    const qpShelf = shelves.find(s => /quick\s*picks|song\s*mixes|trending/i.test(s.title) && s.items?.some(i => i.videoId));
    if (qpShelf) {
      const songsOnly = qpShelf.items.filter(i => i.videoId);
      if (songsOnly.length >= 4) {
        renderHomeQuickPicks(songsOnly, qpShelf.title || "Quick picks");
      }
    }

    container.innerHTML = "";
    shelves
      .filter(s => s !== qpShelf && s.items?.length > 0)
      .slice(0, 4)
      .forEach(shelf => container.appendChild(buildSimpMusicShelfHtmlElement(shelf)));
  } catch (_) {}
}
window.loadYtmHomeShelves = loadYtmHomeShelves;

function renderYtMusicAccountCard() {
  const card = document.getElementById("ytmAccountCard");
  if (!card) return;
  const isLoggedIn = Boolean(YtmClient.cookie || YtmClient.account?.authenticated);
  const acc = YtmClient.account || {};
  if (isLoggedIn) {
    card.innerHTML = `
      <div class="ytm-acc-left">
        <img class="ytm-acc-avatar" src="${escapeHtml(acc.avatar || "logo.png")}" onerror="this.src='logo.png'">
        <div style="min-width:0;">
          <div style="font-size:0.98rem; font-weight:800; color:var(--text-primary);">${escapeHtml(acc.name || "Google YouTube Music")}</div>
          <div style="font-size:0.78rem; color:var(--text-secondary);">${escapeHtml(acc.email || acc.handle || "Connected • Personalized YTM Sync Active")}</div>
        </div>
      </div>
      <button type="button" class="simpmusic-playall-pill" onclick="logoutYtMusicAccount()">Sign Out</button>
    `;
  } else {
    card.innerHTML = `
      <div class="ytm-acc-left">
        <div class="ytm-acc-avatar" style="display:flex;align-items:center;justify-content:center;color:var(--simpmusic-seed);font-weight:800;">▶</div>
        <div style="min-width:0;">
          <div style="font-size:0.98rem; font-weight:800; color:var(--text-primary);">YouTube Music</div>
          <div style="font-size:0.78rem; color:var(--text-secondary);">Sign in with Google for personalized Home, Liked Music &amp; Library</div>
        </div>
      </div>
      <button type="button" class="btn-google-ytm-signin" id="btnYtmGoogleSignIn" onclick="triggerGoogleYtMusicLogin()">Sign in with Google</button>
    `;
  }
}

async function loadYtMusicViewTab(tab = "home", force = false) {
  YtmClient.activeTab = tab;
  document.querySelectorAll("#ytmSubTabs [data-ytmtab]").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-ytmtab") === tab);
  });
  const content = document.getElementById("ytmRouteContent");
  if (!content) return;
  content.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-secondary);">Loading YouTube Music ${escapeHtml(tab)}...</div>`;

  try {
    if (tab === "home" || tab === "explore") {
      const data = tab === "explore" ? await YtmClient.fetchExplore() : await YtmClient.fetchHome(force);
      const shelves = data?.shelves || [];
      content.innerHTML = "";
      if (shelves.length === 0) {
        content.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-secondary);">No items loaded yet. Tap Sync YTM to retry.</div>`;
        return;
      }
      shelves.forEach(s => content.appendChild(buildSimpMusicShelfHtmlElement(s)));
    } else if (tab === "liked") {
      const data = await YtmClient.fetchLiked();
      if (!data.authenticated && (!data.tracks || data.tracks.length === 0)) {
        content.innerHTML = `<div style="padding:28px;text-align:center;color:var(--text-secondary);">Sign in with Google above to sync your YouTube Music Liked Songs.<br><br><button type="button" class="btn-google-ytm-signin" onclick="triggerGoogleYtMusicLogin()">Sign in with Google</button></div>`;
        return;
      }
      const tracks = data.tracks || [];
      content.innerHTML = "";
      tracks.forEach((t, i) => {
        const row = document.createElement("div");
        row.className = "simpmusic-qp-row";
        row.innerHTML = `
          <img class="simpmusic-qp-art" src="${escapeHtml(t.artworkUrl || "logo.png")}" onerror="this.src='logo.png'">
          <div class="simpmusic-qp-info">
            <div class="simpmusic-qp-title">${escapeHtml(t.title)}</div>
            <div class="simpmusic-qp-artist">${escapeHtml(t.author || "YouTube Music")}</div>
          </div>
        `;
        row.addEventListener("click", () => {
          dispatchPlayNow(t, "filterless");
          if (typeof BrowserPlayer !== "undefined") BrowserPlayer.queue = tracks.slice(i + 1);
        });
        content.appendChild(row);
      });
    } else if (tab === "library") {
      const data = await YtmClient.fetchLibrary();
      if (!data.authenticated && (!data.playlists || data.playlists.length === 0)) {
        content.innerHTML = `<div style="padding:28px;text-align:center;color:var(--text-secondary);">Sign in with Google above to access your YouTube Music playlists.<br><br><button type="button" class="btn-google-ytm-signin" onclick="triggerGoogleYtMusicLogin()">Sign in with Google</button></div>`;
        return;
      }
      content.innerHTML = `<div class="simpmusic-lib-playlist-grid" id="ytmLibGrid"></div>`;
      const g = content.querySelector("#ytmLibGrid");
      (data.playlists || []).forEach(pl => {
        const card = document.createElement("div");
        card.className = "simpmusic-lib-playlist-card";
        card.innerHTML = `
          <img src="${escapeHtml(pl.artworkUrl || "logo.png")}" onerror="this.src='logo.png'">
          <div class="simpmusic-lib-playlist-name">${escapeHtml(pl.title || "Playlist")}</div>
          <div class="simpmusic-lib-playlist-desc">${escapeHtml(pl.author || "YouTube Music")}</div>
        `;
        card.addEventListener("click", () => openYtMusicPlaylist(pl));
        g.appendChild(card);
      });
    }
  } catch (err) {
    content.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-secondary);">Could not load YouTube Music (${escapeHtml(err.message)})</div>`;
  }
}
window.loadYtMusicViewTab = loadYtMusicViewTab;


// Environment Detection alias
if (typeof window !== "undefined") {
  window.isMobileApp = isMobileAppEnvironment;
}

// Unified track artwork resolver supporting all streaming providers (Saavn, YouTube, Lavalink, Spotify)
function getTrackArtwork(track) {
  if (!track) return "logo.png";
  let art = track.artworkUrl ||
            track.coverUrl ||
            track.cover ||
            track.image ||
            track.thumbnail ||
            track.thumbnailUrl ||
            track.albumArt ||
            track.info?.artworkUrl ||
            track.info?.thumbnail ||
            track.info?.image;

  // Derive YouTube video thumbnail if artwork is default or missing
  if (!art || art === "logo.png" || art === "/logo.png" || art === "public/logo.png") {
    let ytId = null;
    if (typeof track.id === "string") {
      const cleanId = track.id.replace(/^yt-/, "");
      if (cleanId.length === 11 && !cleanId.startsWith("saavn") && !cleanId.startsWith("sp_")) {
        ytId = cleanId;
      }
    }
    if (!ytId && track.url) {
      const match = track.url.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) ||
                    track.url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i) ||
                    track.url.match(/\/shorts\/([a-zA-Z0-9_-]{11})/i);
      if (match && match[1]) ytId = match[1];
    }
    if (!ytId && track.query) {
      const match = track.query.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) ||
                    track.query.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
      if (match && match[1]) ytId = match[1];
    }
    if (ytId) {
      art = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
    }
  }

  return art || "logo.png";
}

const _pushedCoverBitmaps = new Set();
const _inFlightCoverBitmaps = new Set();
async function pushCoverBitmapToAndroid(rawArtUrl) {
  if (!window.AndroidAudioBridge || typeof window.AndroidAudioBridge.updateCoverBitmap !== "function") return;
  if (!rawArtUrl || typeof rawArtUrl !== "string") return;
  let normUrl = rawArtUrl.trim();
  if (!normUrl || normUrl.includes("logo.png")) return;
  if (normUrl.startsWith("http://")) normUrl = "https://" + normUrl.slice(7);
  if (!normUrl.startsWith("https://")) return;
  if (_pushedCoverBitmaps.has(normUrl) || _inFlightCoverBitmaps.has(normUrl)) return;

  _inFlightCoverBitmaps.add(normUrl);
  try {
    const res = await _nativeFetch(normUrl, { mode: "cors" });
    if (!res.ok) return;
    const blob = await res.blob();
    let bitmapOrImg = null;
    if (typeof createImageBitmap === "function") {
      bitmapOrImg = await createImageBitmap(blob);
    }
    if (bitmapOrImg) {
      const size = 256;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmapOrImg, 0, 0, size, size);
      if (typeof bitmapOrImg.close === "function") bitmapOrImg.close();
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      if (dataUrl && dataUrl.startsWith("data:image/")) {
        window.AndroidAudioBridge.updateCoverBitmap(normUrl, dataUrl);
        _pushedCoverBitmaps.add(normUrl);
        if (_pushedCoverBitmaps.size > 30) {
          const first = _pushedCoverBitmaps.values().next().value;
          _pushedCoverBitmaps.delete(first);
        }
      }
    }
  } catch (_) {
    // Fallback handled natively by MediaPlaybackService HttpURLConnection
  } finally {
    _inFlightCoverBitmaps.delete(normUrl);
  }
}
function extractYouTubeVideoId(track) {
  if (!track) return null;
  const rawSources = [
    track.url,
    track.query,
    track.uri,
    track.streamUrl,
    track.rawStreamUrl,
    track.proxyStreamUrl,
    track.proxyStreamUrl ? decodeURIComponent(track.proxyStreamUrl) : null
  ];
  for (const src of rawSources) {
    if (typeof src === "string" && src.length > 5) {
      const m = src.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) ||
                src.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i) ||
                src.match(/\/shorts\/([a-zA-Z0-9_-]{11})/i) ||
                src.match(/\/embed\/([a-zA-Z0-9_-]{11})/i);
      if (m && m[1]) return m[1];
    }
  }
  if (typeof track.id === "string") {
    const idMatch = track.id.match(/^yt-([a-zA-Z0-9_-]{11})$/i) || track.id.match(/^([a-zA-Z0-9_-]{11})$/i);
    if (idMatch && idMatch[1] && !idMatch[1].startsWith("saavn_") && !idMatch[1].startsWith("quran_")) {
      return idMatch[1];
    }
  }
  return null;
}
window.extractYouTubeVideoId = extractYouTubeVideoId;

// ==========================================================================
// RESILIENT CLIENT YOUTUBE AUDIO ENGINE (OFFICIAL EMBEDDED IFRAME BRIDGE)
// ==========================================================================
const YouTubeAudioEngine = {
  player: null,
  isReady: false,
  isPlaying: false,
  currentVideoId: null,
  progressTimer: null,
  loadTimeoutTimer: null,
  pendingPlayId: null,
  lastKnownTime: 0,
  lastBridgeSyncAt: 0,

  init() {
    if (this.player) return;
    if (!window.YT || !window.YT.Player) {
      window.onYouTubeIframeAPIReady = () => this.init();
      return;
    }
    const container = document.getElementById("ytPlayerFrame");
    if (!container) return;

    try {
      const originHeader = (window.location?.origin && window.location.origin.startsWith("http"))
        ? window.location.origin
        : undefined;
      this.player = new YT.Player("ytPlayerFrame", {
        height: "1",
        width: "1",
        host: "https://www.youtube.com",
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          playsinline: 1,
          rel: 0,
          iv_load_policy: 3,
          ...(originHeader ? { origin: originHeader } : {})
        },
        events: {
          onReady: () => {
            this.isReady = true;
            console.log("✅ [YouTubeAudioEngine] Official YouTube Embedded Player ready.");
            if (this.pendingPlayId) {
              const pid = this.pendingPlayId;
              this.pendingPlayId = null;
              this.loadAndPlay(pid);
            }
          },
          onStateChange: (e) => this.onStateChange(e),
          onError: (e) => this.onError(e)
        }
      });
    } catch (err) {
      console.warn("[YouTubeAudioEngine] Init error:", err);
    }
  },

  clearLoadTimeout() {
    if (this.loadTimeoutTimer) {
      clearTimeout(this.loadTimeoutTimer);
      this.loadTimeoutTimer = null;
    }
  },

  startLoadTimeout(videoId) {
    this.clearLoadTimeout();
    this.loadTimeoutTimer = setTimeout(() => {
      if (!this.isPlaying && this.currentVideoId === videoId && typeof BrowserPlayer !== "undefined" && BrowserPlayer.isUsingYt && !BrowserPlayer._userExplicitlyPaused) {
        console.warn("[YouTubeAudioEngine] Video stalled before playing:", videoId);
        this.onError({ data: "TIMEOUT" });
      }
    }, 12000);
  },

  loadAndPlay(videoId) {
    this.currentVideoId = videoId;
    this.lastKnownTime = 0;
    this.lastBridgeSyncAt = 0;
    if (!this.isReady || !this.player || typeof this.player.loadVideoById !== "function") {
      this.pendingPlayId = videoId;
      this.init();
      this.startLoadTimeout(videoId);
      return;
    }
    try {
      this.isPlaying = false;
      this.player.loadVideoById(videoId);
      this.player.playVideo();
      this.startLoadTimeout(videoId);
      if (typeof BrowserPlayer !== "undefined") BrowserPlayer.setBuffering(true);
    } catch (e) {
      console.warn("[YouTubeAudioEngine] loadVideoById error:", e);
    }
  },

  play() {
    if (this.player && typeof this.player.playVideo === "function") {
      try { this.player.playVideo(); } catch (_) {}
    }
  },

  pause() {
    if (this.player && typeof this.player.pauseVideo === "function") {
      try { this.player.pauseVideo(); } catch (_) {}
    }
  },

  stop() {
    this.isPlaying = false;
    this.pendingPlayId = null;
    this.lastKnownTime = 0;
    this.clearLoadTimeout();
    this.stopProgressTimer();
    if (this.player && typeof this.player.stopVideo === "function") {
      try { this.player.stopVideo(); } catch (_) {}
    }
  },

  seek(seconds) {
    if (Number.isFinite(seconds) && seconds >= 0) {
      this.lastKnownTime = seconds;
    }
    if (this.player && typeof this.player.seekTo === "function") {
      try { this.player.seekTo(seconds, true); } catch (_) {}
    }
  },

  setVolume(volPercent) {
    if (this.player && typeof this.player.setVolume === "function") {
      try { this.player.setVolume(Math.round(volPercent)); } catch (_) {}
    }
  },

  getCurrentTime() {
    if (this.player && typeof this.player.getCurrentTime === "function") {
      try {
        const t = this.player.getCurrentTime();
        if (Number.isFinite(t) && t > 0) {
          this.lastKnownTime = t;
          return t;
        }
      } catch (_) {}
    }
    return this.lastKnownTime || 0;
  },

  getDuration() {
    if (this.player && typeof this.player.getDuration === "function") {
      try { return this.player.getDuration() || 0; } catch (_) {}
    }
    return 0;
  },

  startProgressTimer() {
    this.stopProgressTimer();
    this.progressTimer = setInterval(() => {
      if (!this.isPlaying) return;
      const cur = this.getCurrentTime();
      const dur = this.getDuration() || (typeof BrowserPlayer !== "undefined" ? BrowserPlayer.getTrackDurationSec() : 0);
      if (typeof BrowserPlayer !== "undefined" && cur > 0) {
        BrowserPlayer.savedPosition = cur;
      }
      if (dur > 0 && typeof updateProgressUI === "function") {
        const pct = (cur / dur) * 100;
        updateProgressUI(cur, dur, pct);
        if ("mediaSession" in navigator && "setPositionState" in navigator.mediaSession && Number.isFinite(dur)) {
          try {
            navigator.mediaSession.setPositionState({
              duration: dur,
              playbackRate: 1.0,
              position: Math.min(Math.max(cur, 0), dur)
            });
          } catch (_) {}
        }
        if (typeof LyricsManager !== "undefined") LyricsManager.sync(cur);
      }
      const now = Date.now();
      if (typeof BrowserPlayer !== "undefined" && BrowserPlayer.currentTrack && (now - (this.lastBridgeSyncAt || 0) > 2500)) {
        this.lastBridgeSyncAt = now;
        BrowserPlayer.updateMediaSession(BrowserPlayer.currentTrack, true, false);
        BrowserPlayer.reportState();
        if (typeof savePlaybackState === "function") savePlaybackState();
      }
    }, 250);
  },

  stopProgressTimer() {
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  },

  onStateChange(event) {
    const PS = window.YT?.PlayerState;
    if (event.data === (PS?.PLAYING ?? 1)) {
      this.isPlaying = true;
      this.clearLoadTimeout();
      if (typeof BrowserPlayer !== "undefined") {
        BrowserPlayer.setBuffering(false);
        BrowserPlayer.onPlay();
        const dur = this.getDuration();
        if (dur > 0 && BrowserPlayer.currentTrack) {
          BrowserPlayer.currentTrack.duration = dur * 1000;
          BrowserPlayer.currentTrack.durationMs = dur * 1000;
        }
      }
      this.startProgressTimer();
    } else if (event.data === (PS?.PAUSED ?? 2)) {
      this.isPlaying = false;
      this.clearLoadTimeout();
      this.stopProgressTimer();
      if (typeof BrowserPlayer !== "undefined") {
        const recentHide = (Date.now() - (BrowserPlayer._lastVisibilityChangeAt || 0)) < 2500;
        if (BrowserPlayer.isUsingYt && BrowserPlayer.currentTrack && !BrowserPlayer._userExplicitlyPaused && !BrowserPlayer._isChangingTrack && (document.hidden || recentHide)) {
          console.log("[YouTubeAudioEngine] Auto-resuming unintentional background/minimize pause.");
          setTimeout(() => BrowserPlayer.ensureBackgroundPlayback(), 120);
          return;
        }
        BrowserPlayer.onPause();
      }
    } else if (event.data === (PS?.ENDED ?? 0)) {
      this.isPlaying = false;
      this.clearLoadTimeout();
      this.stopProgressTimer();
      if (typeof BrowserPlayer !== "undefined") BrowserPlayer.onEnded();
    } else if (event.data === (PS?.BUFFERING ?? 3)) {
      if (typeof BrowserPlayer !== "undefined") BrowserPlayer.setBuffering(true);
    }
  },

  onError(event) {
    console.warn("[YouTubeAudioEngine] Player error:", event.data);
    this.isPlaying = false;
    this.clearLoadTimeout();
    this.stopProgressTimer();
    if (typeof BrowserPlayer !== "undefined") {
      BrowserPlayer.onError({ target: { error: { code: 4, isYtIframe: true, ytCode: event.data, message: `YouTube error code ${event.data}` } } });
    }
  }
};
window.YouTubeAudioEngine = YouTubeAudioEngine;
if (window.YT && window.YT.Player) {
  YouTubeAudioEngine.init();
} else {
  window.onYouTubeIframeAPIReady = () => YouTubeAudioEngine.init();
}

// ==========================================================================
// BULLETPROOF DIRECT NATIVE BROWSER AUDIO ENGINE
// ==========================================================================
const BrowserPlayer = {
  audio: null,
  currentTrack: null,
  queue: [],
  history: [],
  repeatMode: "off", // "off" | "track" | "queue"
  volume: 1.0,
  isShuffle: false,
  isInitialized: false,
  isUsingYt: false,
  lastReportTime: 0,
  savedPosition: 0,
  // Spotify Infinite Radio & Autoplay State (Disabled by default to prevent unwanted station takeovers)
  autoplayRadioEnabled: localStorage.getItem("ahm_autoplay_radio") === "true",
  isRadioActive: false,
  activeRadioSeed: null,
  isFetchingRadio: false,
  isBuffering: false,
  _userExplicitlyPaused: false,

  setBuffering(buffering) {
    buffering = Boolean(buffering);
    if (this._bufferingWatchdog) {
      clearTimeout(this._bufferingWatchdog);
      this._bufferingWatchdog = null;
    }
    if (this.isBuffering === buffering) return;
    this.isBuffering = buffering;
    console.log(`[Audio Engine] Buffering state changed: ${buffering}`);

    // Safety Watchdog: Recover stalled HTML5 audio on the same track before ever skipping
    if (buffering) {
      this._bufferingWatchdog = setTimeout(() => {
        if (this.isBuffering && !this._isChangingTrack && !this.isUsingYt && this.audio?.getAttribute("src") && !this.audio.paused && this.audio.readyState < 2) {
          console.warn("[Audio Engine] Buffering watchdog triggered after 28s, attempting same-track recovery.");
          this.setBuffering(false);
          if (this.currentTrack && !this.currentTrack._stallRecovered) {
            this.currentTrack._stallRecovered = true;
            this.recoverPlayback(this.currentTrack, { reason: "stall", reqId: this._playRequestId });
          } else {
            this.handlePlaybackFailure(this.currentTrack, this._playRequestId);
          }
        }
      }, 28000);
    }

    const effectivePlaying = this.isUsingYt
      ? (!this._userExplicitlyPaused && (YouTubeAudioEngine.isPlaying || Boolean(this.currentTrack)))
      : !this.audio?.paused;
    updatePlayPauseIcons(effectivePlaying);

    // Sync with Native Android Bridge for notification bar progress bar & MediaSessionCompat
    if (window.AndroidAudioBridge && typeof window.AndroidAudioBridge.setBuffering === "function") {
      try {
        window.AndroidAudioBridge.setBuffering(buffering);
      } catch (e) {
        console.warn("[AndroidAudioBridge] setBuffering sync error:", e);
      }
    }

    this.updateMediaSession(this.currentTrack, effectivePlaying, buffering);
  },

  ensureBackgroundPlayback() {
    if (!this.currentTrack || this._userExplicitlyPaused || this._isChangingTrack) return;
    try { window.AndroidAudioBridge?.setKeepAlive?.(true); } catch (_) {}
    if (this.isUsingYt) {
      if (!YouTubeAudioEngine.isPlaying) {
        console.log("[Audio Engine] Resuming YouTube audio after minimize/visibility transition.");
        YouTubeAudioEngine.play();
        this.updateMediaSession(this.currentTrack, true, false);
      }
    } else if (this.audio && this.audio.getAttribute("src") && this.audio.paused && !this.audio.ended) {
      console.log("[Audio Engine] Resuming HTML5 audio after minimize/visibility transition.");
      this.audio.play().then(() => {
        this.updateMediaSession(this.currentTrack, true, false);
      }).catch(() => {});
    }
  },

  init() {
    if (this.isInitialized) return;
    this.audio = document.getElementById("browserAudio");
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.id = "browserAudio";
      document.body.appendChild(this.audio);
    }
    this.audio.preload = "auto";
    if (typeof EqualizerEngine !== "undefined" && EqualizerEngine.isEnabled) {
      try { this.audio.crossOrigin = "anonymous"; } catch (_) {}
    } else {
      try { this.audio.removeAttribute("crossorigin"); } catch (_) {}
    }
    this.audio.muted = false;
    this.audio.removeAttribute("muted");
    const initVol = typeof this.volume === "number" && this.volume > 0 ? Math.min(this.volume, 1.0) : 1.0;
    this.audio.volume = initVol;
    this.volume = initVol;

    // Native audio event listeners
    this.audio.addEventListener("timeupdate", () => this.onTimeUpdate());
    this.audio.addEventListener("loadedmetadata", () => this.onLoadedMetadata());
    this.audio.addEventListener("play", () => this.onPlay());
    this.audio.addEventListener("pause", () => {
      const recentHide = (Date.now() - (this._lastVisibilityChangeAt || 0)) < 2500;
      if (!this.isUsingYt && this.currentTrack && !this._userExplicitlyPaused && !this._isChangingTrack && !this.audio?.ended && (document.hidden || recentHide)) {
        console.log("[Audio Engine] Ignoring unintentional minimize pause on HTML5 audio, resuming...");
        setTimeout(() => this.ensureBackgroundPlayback(), 120);
        return;
      }
      this.onPause();
    });
    this.audio.addEventListener("ended", () => this.onEnded());
    this.audio.addEventListener("error", (e) => this.onError(e));

    // Keep track of visibility transitions so minimize/screen-lock pauses can be detected & resumed immediately
    if (!this._visibilityListenersBound && typeof document !== "undefined") {
      this._visibilityListenersBound = true;
      const onHideOrBlur = () => {
        this._lastVisibilityChangeAt = Date.now();
        if (this.currentTrack && !this._userExplicitlyPaused) {
          try { window.AndroidAudioBridge?.setKeepAlive?.(true); } catch (_) {}
          setTimeout(() => this.ensureBackgroundPlayback(), 180);
          setTimeout(() => this.ensureBackgroundPlayback(), 600);
        }
      };
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) onHideOrBlur();
      });
      window.addEventListener("pagehide", onHideOrBlur);
      window.addEventListener("blur", onHideOrBlur);
    }

    // Audio buffering and network delay event listeners
    this.audio.addEventListener("waiting", () => {
      console.log("[Audio Engine] Audio waiting / network delay detected");
      this.setBuffering(true);
    });
    this.audio.addEventListener("stalled", () => {
      console.log("[Audio Engine] Audio stalled due to network delay");
      this.setBuffering(true);
    });
    this.audio.addEventListener("loadstart", () => {
      if (this.currentTrack && !this._userExplicitlyPaused) {
        this.setBuffering(true);
      }
    });
    this.audio.addEventListener("canplay", () => {
      this.setBuffering(false);
    });
    this.audio.addEventListener("playing", () => {
      this.setBuffering(false);
    });

    // Media Session Support (System Notification Bar, Lockscreen & Hardware media keys)
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.setActionHandler("play", () => this.play());
        navigator.mediaSession.setActionHandler("pause", () => this.pause());
        navigator.mediaSession.setActionHandler("previoustrack", () => this.prev());
        navigator.mediaSession.setActionHandler("nexttrack", () => this.next());
        navigator.mediaSession.setActionHandler("seekbackward", (details) => {
          const skip = details.seekOffset || 10;
          this.seek(Math.max((this.audio?.currentTime || 0) - skip, 0));
        });
        navigator.mediaSession.setActionHandler("seekforward", (details) => {
          const skip = details.seekOffset || 10;
          this.seek((this.audio?.currentTime || 0) + skip);
        });
        navigator.mediaSession.setActionHandler("seekto", (details) => {
          if (details.seekTime !== undefined) {
            this.seek(details.seekTime);
          }
        });
        navigator.mediaSession.setActionHandler("stop", () => this.stop());
      } catch (e) {}
    }

    this.isInitialized = true;
  },

  prime() {
    this.init();
    // Warm up Web Audio context if available without altering HTML5 audio element
    try {
      if (typeof EqualizerEngine !== "undefined" && EqualizerEngine.audioCtx && EqualizerEngine.audioCtx.state === "suspended") {
        EqualizerEngine.audioCtx.resume().catch(() => {});
      }
    } catch (e) {}
  },

  updateMediaSession(track, isPlayingOverride, isBufferingOverride) {
    track = track || this.currentTrack;
    if (!track) return;
    const title = track.title || track.info?.title || "Spy Sec Music";
    const artist = track.author || track.artist || track.info?.author || "CyberSpy 404";
    const album = track.album || "Lossless Sovereign Audio";
    let art = getTrackArtwork(track);
    if (art.startsWith("/")) art = art.substring(1);
    let fullArtUrl = (art.startsWith("http://") || art.startsWith("https://")) ? art : new URL(art, window.location.href).href;
    if (fullArtUrl.includes("appassets.androidplatform.net") && art === "logo.png") {
      fullArtUrl = "file:///android_asset/public/logo.png";
    }

    const cur = this.getCurrentPositionSec();
    if (cur > 0) this.savedPosition = cur;
    let dur = typeof this.getTrackDurationSec === "function" ? this.getTrackDurationSec() : (this.audio?.duration || 0);
    if (!dur || !Number.isFinite(dur) || dur <= 0) {
      const rawDur = track.duration || track.durationMs || track.info?.duration || (track.info?.length_seconds ? track.info.length_seconds * 1000 : 0);
      const durMs = parseDurationMs(rawDur);
      dur = durMs > 0 ? durMs / 1000 : 0;
    }
    if ((!dur || dur <= 0) && this.savedDuration && Number.isFinite(this.savedDuration) && this.savedDuration > 0) {
      dur = this.savedDuration;
    }
    if (dur > 0) {
      this.savedDuration = dur;
      if (!track.duration) track.duration = dur * 1000;
    }
    const isPlaying = typeof isPlayingOverride === "boolean"
      ? isPlayingOverride
      : Boolean(this.isUsingYt ? YouTubeAudioEngine.isPlaying : (this.audio && !this.audio.paused));
    const isBuffering = typeof isBufferingOverride === "boolean"
      ? isBufferingOverride
      : Boolean(this.isBuffering);

    // 1. Standard W3C navigator.mediaSession (for Chrome, Edge, WebView)
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: title,
          artist: artist,
          album: album,
          artwork: [
            { src: fullArtUrl, sizes: "96x96" },
            { src: fullArtUrl, sizes: "128x128" },
            { src: fullArtUrl, sizes: "192x192" },
            { src: fullArtUrl, sizes: "256x256" },
            { src: fullArtUrl, sizes: "384x384" },
            { src: fullArtUrl, sizes: "512x512" }
          ]
        });
        navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";

        if (dur > 0 && Number.isFinite(dur)) {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: (isPlaying && !isBuffering) ? (this.audio?.playbackRate || 1.0) : 0,
            position: Math.min(Math.max(cur, 0), dur)
          });
        }
      } catch (err) {
        console.warn("[MediaSession] Metadata error:", err);
      }
    }

    // 2. Native Android Media Bridge (MediaSessionCompat & MediaStyle Notification on Android 10+)
    if (window.AndroidAudioBridge && typeof window.AndroidAudioBridge.updateMediaState === "function") {
      try {
        window.AndroidAudioBridge.updateMediaState(title, artist, album, fullArtUrl, dur || 0, cur, isPlaying, isBuffering);
        pushCoverBitmapToAndroid(fullArtUrl);
      } catch (err) {
        console.warn("[AndroidAudioBridge] Sync error:", err);
      }
    }
  },

  syncNativeState() {
    if (this.currentTrack) {
      const isPlaying = Boolean(this.isUsingYt ? YouTubeAudioEngine.isPlaying : (this.audio && !this.audio.paused));
      const cur = this.getCurrentPositionSec();
      const dur = this.getTrackDurationSec();
      if (dur > 0) {
        const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
        updateProgressUI(cur, dur, pct);
      }
      updatePlayPauseIcons(isPlaying);
      this.updateMediaSession(this.currentTrack, isPlaying, Boolean(this.isBuffering));
    }
  },

  async playTrack(track) {
    if (!track) return;
    this.init();
    this._userExplicitlyPaused = false;
    this._isChangingTrack = true;
    this.savedPosition = 0;
    this.savedDuration = 0;
    try { window.AndroidAudioBridge?.setKeepAlive?.(true); } catch (_) {}
    this._playRequestId = (this._playRequestId || 0) + 1;
    const currentReqId = this._playRequestId;

    // Immediately stop prior playback to avoid false ended events or audio overlap while resolving
    if (this.audio) {
      try {
        this.audio.pause();
      } catch (_) {}
    }

    // Normalize duration on track object
    if (track.duration) {
      track.duration = parseDurationMs(track.duration);
    }

    // Immediately switch currentTrack so UI and notification bar display the new song and thumbnail instantly
    track.artworkUrl = getTrackArtwork(track);
    this.currentTrack = track;
    updateUIWithTrack(track, false);

    // Pre-warm the Android image downloader ASAP so thumbnail is ready when updateMediaState arrives
    if (window.AndroidAudioBridge && typeof window.AndroidAudioBridge.preloadCover === "function") {
      const artForPreload = track.artworkUrl;
      if (artForPreload && artForPreload !== "logo.png" && (artForPreload.startsWith("http://") || artForPreload.startsWith("https://"))) {
        try { window.AndroidAudioBridge.preloadCover(artForPreload); } catch (_) {}
      }
    }

    this.updateMediaSession(track, false, true);
    this.setBuffering(true);

    if (typeof updateAllQueueBadges === "function") updateAllQueueBadges();
    if (typeof updateHeartButtonStatus === "function") updateHeartButtonStatus();

    // Spotify Infinite Radio state synchronization:
    if (track.isRadio || (this.isRadioActive && (this.queue.some(t => t.isRadio) || this.activeRadioSeed))) {
      this.isRadioActive = true;
      if (!this.activeRadioSeed) this.activeRadioSeed = track;
    } else {
      this.isRadioActive = false;
      this.activeRadioSeed = null;
    }
    if (typeof updateRadioUI === "function") updateRadioUI();

    this.isUsingYt = false;
    YouTubeAudioEngine.stop();
    track._errorRetryCount = 0;
    track._fallbackAttempted = false;
    track._proxyFlipTried = false;
    track._saavnRecoveryTried = false;
    track._ytIframeTried = false;
    track._altYtTries = 0;
    track._stallRecovered = false;
    track._triedYtIds = new Set();

    const isExplicitYt = Boolean(
      (track.url && isYouTubeUrl(track.url)) ||
      (track.query && isYouTubeUrl(track.query)) ||
      (track.uri && isYouTubeUrl(track.uri)) ||
      (track.proxyStreamUrl && isYouTubeUrl(track.proxyStreamUrl)) ||
      track.source === "youtube" ||
      track.source === "ytmusic" ||
      (typeof track.id === "string" && (track.id.startsWith("yt-") || track.id.startsWith("yt_"))) ||
      (typeof currentActivePlaylist !== "undefined" && currentActivePlaylist && (currentActivePlaylist.source === "youtube" || String(currentActivePlaylist.id).startsWith("yt") || String(currentActivePlaylist.id).startsWith("PL")))
    );

    const isTranslationTrack = isTranslationOrTafsir(track.title || "") || isTranslationOrTafsir(track.author || "") || isTranslationOrTafsir(track.artist || "") || isTranslationOrTafsir(track.query || "") || (typeof currentActivePlaylist !== "undefined" && currentActivePlaylist && isTranslationOrTafsir(currentActivePlaylist.name || currentActivePlaylist.title || ""));

    // Fast Path: Instantly resolve any plain text Surah recitation to direct high-fidelity Quran CDN (never override explicit YouTube or translation tracks)
    const surahFast = (!isExplicitYt && !isTranslationTrack) ? (resolveSurahInfo(track.title) || resolveSurahInfo(track.query) || resolveSurahInfo(track.url)) : null;
    if (surahFast) {
      const padNum = String(surahFast.number).padStart(3, "0");
      const cdnUrl = `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${padNum}.mp3`;
      track.streamUrl = cdnUrl;
      track.rawStreamUrl = cdnUrl;
      track.proxyStreamUrl = `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(cdnUrl)}`;
      track.source = "quran";
      track.filterMode = "strict";
      if (!track.title || !track.title.toLowerCase().includes("surah")) {
        track.title = `Surah ${surahFast.name} (${surahFast.number})`;
      }
      if (!track.author || !track.artist) {
        track.author = "Mishary Rashid Alafasy";
        track.artist = "Mishary Rashid Alafasy";
      }
    }

    // If YouTube / YTMusic track has NO direct CDN audio stream yet:
    // 1) Try fast studio CDN match (<2s) for non-Islamic tracks (exact artist+title verification)
    // 2) If hosted on cloud Render (no local yt-dlp), prefer YouTubeAudioEngine IFrame directly instead of waiting 15s for bot-checked yt-dlp
    const ytIdPre = extractYouTubeVideoId(track);
    if (ytIdPre) track._triedYtIds.add(ytIdPre);
    if ((isExplicitYt || ytIdPre) && !isRealCdnAudioUrl(track.streamUrl) && !isRealCdnAudioUrl(track.rawStreamUrl)) {
      if (!isIslamicTrack(track) && track.title) {
        try {
          const cleanT = (track.title || "").replace(/\u00A0/g, " ").replace(/\(.*?\)|\[.*?\]/g, "").replace(/\|.*$/, "").trim();
          const rawAuth = (track.author || track.artist || "").replace(/\u00A0/g, " ").replace(/ - Topic$/i, "").split(/[,&x/]|feat\.|ft\./i)[0].trim();
          const cleanA = isGenericMusicUploaderClient(rawAuth) ? "" : rawAuth;
          const saavnQ = (cleanA && !cleanT.toLowerCase().includes(cleanA.toLowerCase())) ? `${cleanT} ${cleanA}` : cleanT;
          const r = await fetch(resolveApiUrl(`/api/resolve-track?q=${encodeURIComponent(saavnQ)}&title=${encodeURIComponent(cleanT)}&artist=${encodeURIComponent(cleanA)}&filterMode=filterless&channel=${encodeURIComponent(activeSystemChannel)}&forceSaavn=true&set=false`), {
            signal: AbortSignal.timeout(4500)
          });
          if (this._playRequestId !== currentReqId) return;
          const d = await r.json().catch(() => null);
          const badRe = /\b(meditation|spa|lullaby|karaoke|instrumental|tribute|piano cover)\b/i;
          const dAuth = (d?.track?.author || "").toLowerCase();
          const wantAuth = cleanA.toLowerCase();
          const artistOk = !wantAuth || wantAuth.length < 3 || dAuth.includes(wantAuth) || wantAuth.split(" ").some(w => w.length >= 3 && dAuth.includes(w));
          if (d?.success && d.track?.streamUrl && isRealCdnAudioUrl(d.track.streamUrl) && !badRe.test(`${d.track.title} ${dAuth}`) && artistOk) {
            track.streamUrl = d.track.streamUrl;
            track.rawStreamUrl = d.track.streamUrl;
            track.proxyStreamUrl = `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(d.track.streamUrl)}`;
          }
        } catch (_) {}
      }

      if (this._playRequestId !== currentReqId) return;
      const base = getApiBaseUrl();
      const usingCloudRender = !base || base.includes("onrender.com");
      if (ytIdPre && !isRealCdnAudioUrl(track.streamUrl) && usingCloudRender && window.location?.protocol !== "file:") {
        track._ytIframeTried = true;
        this.isUsingYt = true;
        this.clearHtmlAudio();
        this._isChangingTrack = false;
        this._consecutiveSkipCount = 0;
        this.currentTrack = track;
        YouTubeAudioEngine.loadAndPlay(ytIdPre);
        updateUIWithTrack(track, true);
        this.updateMediaSession(track, true);
        this.reportState();
        showToast(`▶ Playing: ${track.title}`);
        return;
      }
    }

    // YouTube / YTMusic proxy URL: include title & artist hints for fast backend studio fallback if needed
    if (isExplicitYt && !isDirectPlayableAudioUrl(track.streamUrl)) {
      const ytTarget = (track.url && isYouTubeUrl(track.url)) ? track.url :
                       ((track.query && isYouTubeUrl(track.query)) ? track.query :
                       (track.id?.startsWith("yt-") ? `https://www.youtube.com/watch?v=${track.id.replace(/^yt-/, "")}` : null));
      if (ytTarget) {
        const hintT = encodeURIComponent(track.title || "");
        const hintA = encodeURIComponent(track.author || track.artist || "");
        track.proxyStreamUrl = `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(ytTarget)}&title=${hintT}&artist=${hintA}`;
      }
    }

    const hasPlayableStream = Boolean(
      (track.streamUrl && isDirectPlayableAudioUrl(track.streamUrl)) ||
      (track.proxyStreamUrl && isDirectPlayableAudioUrl(track.proxyStreamUrl)) ||
      (track.rawStreamUrl && isDirectPlayableAudioUrl(track.rawStreamUrl)) ||
      (isExplicitYt && (track.url || track.query || track.proxyStreamUrl))
    );

    // Dynamically resolve audio stream if track was enqueued without a verified playable direct URL
    if (!hasPlayableStream) {
      showToast(`Resolving audio: ${track.title}...`);
      try {
        let query = "";
        const rawYt = (track.url && isYouTubeUrl(track.url)) ? track.url.trim() :
                      ((track.query && isYouTubeUrl(track.query)) ? track.query.trim() :
                      ((track.uri && isYouTubeUrl(track.uri)) ? track.uri.trim() : null));

        if (rawYt) {
          const vMatch = rawYt.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) ||
                         rawYt.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i) ||
                         rawYt.match(/\/shorts\/([a-zA-Z0-9_-]{11})/i);
          if (vMatch && vMatch[1]) {
            query = `https://www.youtube.com/watch?v=${vMatch[1]}`;
          } else {
            const listId = extractYouTubePlaylistId(rawYt);
            if (listId) {
              query = `https://www.youtube.com/playlist?list=${listId}`;
            } else {
              query = rawYt;
            }
          }
        } else if (track.url && (track.url.startsWith("http://") || track.url.startsWith("https://")) && !track.url.includes("spotify.com") && !track.url.includes("/playlist/") && !track.url.includes(":playlist:")) {
          query = track.url;
        } else if (track.query && (track.query.startsWith("http://") || track.query.startsWith("https://")) && !track.query.includes("spotify.com") && !track.query.includes("/playlist/") && !track.query.includes(":playlist:")) {
          query = track.query;
        } else {
          const rawTitle = track.title || "";
          const rawArtist = track.author || track.artist || "";
          const cleanTitle = rawTitle.replace(/\u00A0/g, " ").replace(/\(.*?\)|\[.*?\]/g, "").trim();
          const cleanArtist = rawArtist.replace(/\u00A0/g, " ").split(/[,&x/]|feat\.|ft\./i)[0].trim();
          query = (track.query && !track.query.includes("/playlist/") && !track.query.includes("spotify.com") ? track.query : (cleanArtist ? `${cleanTitle} ${cleanArtist}` : (cleanTitle || rawTitle))).trim();
        }
        const expT = encodeURIComponent(track.title || "");
        const expA = encodeURIComponent(track.artist || track.author || "");
        const resolveUrl = resolveApiUrl(`/api/resolve-track?q=${encodeURIComponent(query)}&title=${expT}&artist=${expA}&filterMode=${encodeURIComponent(track.filterMode || currentFilterMode)}&channel=${encodeURIComponent(activeSystemChannel)}&set=true`);
        const res = await fetch(resolveUrl);
        const data = await res.json();

        // If superseded by a newer track selection while resolving, abort cleanly
        if (this._playRequestId !== currentReqId) {
          console.log(`[Audio Engine] playTrack superseded during resolve for "${track.title}"`);
          return;
        }

        if (data.dropped) {
          this._isChangingTrack = false;
          this.setBuffering(false);
          return;
        }
        if (data.isPlaylist && data.playlist && data.playlist.tracks?.length > 0) {
          const plTracks = data.playlist.tracks;
          const startIdx = Math.max(0, Math.min(data.startIndex || 0, plTracks.length - 1));
          if (!data.track && plTracks[startIdx]) {
            data.track = plTracks[startIdx];
            data.success = true;
          }

          const isSpotifyPl = Boolean(data.playlist.id?.startsWith("spotify") || data.playlist.type === "spotify" || (data.playlist.url && data.playlist.url.includes("spotify.com")));
          const remainingPlaylistTracks = [];
          const queueIndices = [];
          for (let i = startIdx + 1; i < plTracks.length; i++) queueIndices.push(i);
          for (let i = 0; i < startIdx; i++) queueIndices.push(i);

          for (const i of queueIndices) {
            const pt = plTracks[i];
            const rawT = (pt.title || `Track ${i + 1}`).replace(/\u00A0/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").trim();
            const rawA = (pt.artist || pt.author || pt.uploader || data.playlist.uploader || (isSpotifyPl ? "Spotify Artist" : "YouTube")).replace(/\u00A0/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").trim();
            const cleanT = rawT.replace(/\(.*?\)|\[.*?\]/g, "").trim();
            const cleanA = rawA.split(/[,&x/]|feat\.|ft\./i)[0].trim();
            const videoId = (!isSpotifyPl && pt.id && !pt.id.startsWith("yt_")) ? pt.id : (pt.url ? (pt.url.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) || pt.url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i) || [])[1] : null);
            const trackUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : (!isSpotifyPl && pt.url && !pt.url.includes("playlist?list=") && !pt.url.includes("spotify.com") ? pt.url.split("&list=")[0].split("?list=")[0] : null);
            const ytThumb = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
            const ptArt = (pt.artworkUrl && pt.artworkUrl !== data.playlist.coverUrl && pt.artworkUrl !== "logo.png")
              ? pt.artworkUrl
              : (ytThumb || pt.artworkUrl || data.playlist.artworkUrl || data.playlist.coverUrl || "logo.png");
            
            remainingPlaylistTracks.push({
              id: isSpotifyPl ? (pt.id || `sp-${i}-${Date.now()}`) : (videoId ? `yt-${videoId}` : `yt-${i}-${Date.now()}`),
              title: rawT,
              artist: rawA,
              author: rawA,
              duration: pt.duration || 180000,
              durationMs: pt.durationMs || (pt.duration ? pt.duration * 1000 : 180000),
              query: trackUrl || (cleanA ? `${cleanT} ${cleanA}` : `${rawT} ${rawA}`).trim(),
              url: trackUrl,
              source: isSpotifyPl ? "spotify" : "youtube",
              proxyStreamUrl: (!isSpotifyPl && trackUrl) ? `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(trackUrl)}` : null,
              artworkUrl: ptArt,
              filterMode: "filterless"
            });
          }

          if (remainingPlaylistTracks.length > 0) {
            const curQ = Array.isArray(this.queue) ? this.queue : [];
            const existingIds = new Set(curQ.map(t => t.id || t.query));
            const toAdd = remainingPlaylistTracks.filter(t => !existingIds.has(t.id) && !existingIds.has(t.query));
            if (toAdd.length > 0) {
              this.queue = [...toAdd, ...curQ.filter(t => !t.isRadio)];
              renderQueueView();
              renderSidebarLibrary("queue");
              if (typeof saveUserQueue === "function") saveUserQueue();
              showToast(`Added ${toAdd.length} ${isSpotifyPl ? "Spotify" : "YouTube"} playlist tracks to queue`);
            }
          }
        }

        if (data.success && data.track) {
          const resolvedArt = data.track.artworkUrl || data.track.image || data.track.thumbnail || data.track.info?.artworkUrl;
          const finalArt = (resolvedArt && resolvedArt !== "logo.png") ? resolvedArt : getTrackArtwork(data.track || track);
          track = {
            ...track,
            ...data.track,
            title: (data.track.title && data.track.title !== "YouTube Audio") ? data.track.title : (track.title || data.track.title),
            author: (data.track.author && data.track.author !== "Trending Music") ? data.track.author : (track.author || data.track.author),
            duration: (data.track.duration && data.track.duration > 0) ? parseDurationMs(data.track.duration) : (track.duration || 0),
            artworkUrl: finalArt
          };
          this.currentTrack = track;
          updateUIWithTrack(track, false);
          this.updateMediaSession(track, false, true);

          const resolvedYtId = extractYouTubeVideoId(track);
          if (resolvedYtId) track._triedYtIds.add(resolvedYtId);
          const hasRealAudio = Boolean(
            isRealCdnAudioUrl(track.streamUrl) ||
            isRealCdnAudioUrl(track.rawStreamUrl)
          );
          if (resolvedYtId && !hasRealAudio && window.location?.protocol !== "file:") {
            console.log(`[Audio Engine] Direct Client YouTube Player activated after resolve for: ${resolvedYtId}`);
            track._ytIframeTried = true;
            this.isUsingYt = true;
            this.clearHtmlAudio();
            this._isChangingTrack = false;
            this._consecutiveSkipCount = 0;
            YouTubeAudioEngine.loadAndPlay(resolvedYtId);
            updateUIWithTrack(track, true);
            this.updateMediaSession(track, true);
            this.reportState();
            showToast(`▶ Playing: ${track.title}`);
            return;
          }
        }
      } catch (err) {
        console.error("Auto stream resolve error:", err);
      }

      if (this._playRequestId !== currentReqId) return;

      // Secondary client-side fallback if server resolution yielded no playable stream
      if (!track.streamUrl || !isDirectPlayableAudioUrl(track.streamUrl)) {
        const surahFallback = (!isExplicitYt && track.source !== "youtube" && !isTranslationTrack) ? (resolveSurahInfo(track.title) || resolveSurahInfo(track.query)) : null;
        if (surahFallback) {
          const padNum = String(surahFallback.number).padStart(3, "0");
          const cdn = `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${padNum}.mp3`;
          track.streamUrl = cdn;
          track.rawStreamUrl = cdn;
          track.proxyStreamUrl = `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(cdn)}`;
          track.source = "quran";
          track.filterMode = "strict";
        } else if (!isIslamicTrack(track)) {
          try {
            const cleanTitle = (track.title || "").replace(/\u00A0/g, " ").replace(/\(.*?\)|\[.*?\]/g, "").trim();
            const cleanArtist = (track.author || track.artist || "").replace(/\u00A0/g, " ").split(/[,&x/]|feat\.|ft\./i)[0].trim();
            const fallbackQuery = cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle;
            const searchRes = await fetch(resolveApiUrl(`/api/search?q=${encodeURIComponent(fallbackQuery)}&type=tracks&filterMode=${encodeURIComponent(track.filterMode || currentFilterMode)}`));
            const searchData = await searchRes.json();
            if (this._playRequestId !== currentReqId) return;
            const match = (searchData.results || []).find(r => r && isDirectPlayableAudioUrl(r.streamUrl));
            if (match) {
              track.streamUrl = match.streamUrl;
              track.proxyStreamUrl = match.proxyStreamUrl || `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(match.streamUrl)}`;
              if (!track.duration && match.duration) track.duration = parseDurationMs(match.duration);
              const matchArt = match.artworkUrl || match.image || match.thumbnail;
              if (matchArt && matchArt !== "logo.png") track.artworkUrl = matchArt;
              this.currentTrack = track;
              updateUIWithTrack(track, false);
              this.updateMediaSession(track, false, true);
            }
          } catch (e) {
            console.warn("Client fallback resolve error:", e);
          }
        }
      }
    }

    if (this._playRequestId !== currentReqId) return;

    this.currentTrack = track;

    // High-Fidelity Audio Stream Pipeline:
    // Direct CDN streams (Saavn CDN / Quranic Audio) always load directly with zero proxy overhead for blazing fast playback.
    let src = null;
    if (track.streamUrl && isDirectPlayableAudioUrl(track.streamUrl)) {
      src = track.streamUrl;
    } else if (track.rawStreamUrl && isDirectPlayableAudioUrl(track.rawStreamUrl)) {
      src = track.rawStreamUrl;
    } else if (track.source === "youtube" || track.source === "ytmusic" || isExplicitYt) {
      const ytTarget = (track.url && isYouTubeUrl(track.url)) ? track.url :
                       ((track.query && isYouTubeUrl(track.query)) ? track.query :
                       ((track.id?.startsWith("yt-")) ? `https://www.youtube.com/watch?v=${track.id.replace(/^yt-/, "")}` : null));
      const hintT = encodeURIComponent(track.title || "");
      const hintA = encodeURIComponent(track.author || track.artist || "");
      src = resolveApiUrl(track.proxyStreamUrl || (ytTarget ? `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(ytTarget)}&title=${hintT}&artist=${hintA}` : null));
    } else if (track.proxyStreamUrl && isDirectPlayableAudioUrl(track.proxyStreamUrl)) {
      src = resolveApiUrl(track.proxyStreamUrl);
    } else if (track.proxyStreamUrl) {
      src = resolveApiUrl(track.proxyStreamUrl);
    } else if (track.url) {
      src = resolveApiUrl(`/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(track.url)}`);
    } else if (track.streamUrl) {
      src = resolveApiUrl(`/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(track.streamUrl)}`);
    }

    if (!src) {
      this._isChangingTrack = false;
      this.setBuffering(false);
      await this.recoverPlayback(track, { reason: "no-src", reqId: currentReqId });
      return;
    }

    // High-Fidelity Audio Stream Pipeline:
    // Apply CORS proxy only when Equalizer is actively enabled and CDN lacks CORS headers.
    this.applyHtmlAudioSrc(src);
    this.audio.currentTime = 0;
    this.audio.muted = false;
    this.audio.removeAttribute("muted");
    const safeVol = typeof this.volume === "number" && this.volume > 0 ? Math.min(this.volume, 1.0) : 1.0;
    this.audio.volume = safeVol;
    this.volume = safeVol;

    const playPromise = this.audio.play();
    if (playPromise !== undefined) {
      playPromise.then(() => {
        if (this._playRequestId !== currentReqId) return;
        this._isChangingTrack = false;
        this._consecutiveSkipCount = 0;
        this.setBuffering(false);
        if (typeof EqualizerEngine !== "undefined" && EqualizerEngine.isEnabled) {
          EqualizerEngine.resume();
        }
        this.updateMediaSession(track);
        this.reportState();
        showToast(`▶ Playing: ${track.title}`);
      }).catch(err => {
        if (this._playRequestId !== currentReqId) return;
        this._isChangingTrack = false;
        this.setBuffering(false);
        if (err.name === "AbortError") {
          return; // Aborted by subsequent track skip
        }
        console.warn("Direct browser audio play note:", err.message);
        showToast(`Tap anywhere to start audio: ${track.title}`);
        const resumeOnTap = () => {
          if (typeof EqualizerEngine !== "undefined") EqualizerEngine.resume();
          this.audio.muted = false;
          this.audio.removeAttribute("muted");
          this.setBuffering(true);
          this.audio.play().then(() => {
            this.setBuffering(false);
            showToast(`▶ Playing: ${track.title}`);
          }).catch(() => {
            this.setBuffering(false);
          });
          window.removeEventListener("pointerdown", resumeOnTap);
          window.removeEventListener("click", resumeOnTap);
        };
        window.addEventListener("pointerdown", resumeOnTap, { once: true });
        window.addEventListener("click", resumeOnTap, { once: true });
      });
    }

    sendAction("set_track", null, { targetChannel: activeSystemChannel || (isMobileAppEnvironment ? "app" : "browser"), track }).catch(() => {});
    updateUIWithTrack(track, true);
    if (typeof updateAllQueueBadges === "function") updateAllQueueBadges();
    if (typeof updateHeartButtonStatus === "function") updateHeartButtonStatus();
    if (typeof savePlaybackState === "function") savePlaybackState();
    if (typeof recordTrackTaste === "function") recordTrackTaste(track, "play");

    // Spotify Features: Synced Lyrics, 6-Band Equalizer (only when explicitly enabled), and Reactive Visualizer
    if (typeof LyricsManager !== "undefined") LyricsManager.loadLyricsForTrack(track);
    if (typeof EqualizerEngine !== "undefined" && EqualizerEngine.isEnabled) {
      EqualizerEngine.init(this.audio);
      EqualizerEngine.resume();
    }
    if (typeof ReactiveVisualizerEngine !== "undefined") ReactiveVisualizerEngine.start();

    // Seamlessly pre-resolve next track so queue transitions have zero latency
    this.prefetchNextTrack();
  },

  prefetchNextTrack() {
    if (!this.queue || this.queue.length === 0) return;
    const nextItem = this.queue[0];
    const isNextYt = Boolean(
      (nextItem.url && isYouTubeUrl(nextItem.url)) ||
      (nextItem.query && isYouTubeUrl(nextItem.query)) ||
      (nextItem.proxyStreamUrl && isYouTubeUrl(nextItem.proxyStreamUrl)) ||
      nextItem.source === "youtube" ||
      (typeof nextItem.id === "string" && (nextItem.id.startsWith("yt-") || nextItem.id.startsWith("yt_")))
    );
    const isNextTrans = isTranslationOrTafsir(nextItem.title || "") || isTranslationOrTafsir(nextItem.author || "") || isTranslationOrTafsir(nextItem.artist || "") || isTranslationOrTafsir(nextItem.query || "");
    const surahMatch = (!isNextYt && !isNextTrans) ? (resolveSurahInfo(nextItem.title) || resolveSurahInfo(nextItem.query)) : null;
    if (surahMatch) {
      const padNum = String(surahMatch.number).padStart(3, "0");
      const cdnUrl = `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${padNum}.mp3`;
      nextItem.streamUrl = cdnUrl;
      nextItem.rawStreamUrl = cdnUrl;
      nextItem.proxyStreamUrl = `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(cdnUrl)}`;
      nextItem.source = "quran";
      nextItem.filterMode = "strict";
      return;
    }
    const hasStream = Boolean(
      (nextItem.streamUrl && isDirectPlayableAudioUrl(nextItem.streamUrl)) ||
      (nextItem.proxyStreamUrl && isDirectPlayableAudioUrl(nextItem.proxyStreamUrl))
    );
    if (nextItem && !hasStream) {
      const query = (nextItem.query || nextItem.url || `${nextItem.title} ${nextItem.author || nextItem.artist || ""}`).trim();
      fetch(resolveApiUrl(`/api/resolve-track?q=${encodeURIComponent(query)}&filterMode=${encodeURIComponent(nextItem.filterMode || (isIslamicText(query) ? "strict" : currentFilterMode))}&channel=${encodeURIComponent(activeSystemChannel)}&set=false`))
        .then(r => r.json())
        .then(d => {
          if (d.success && d.track && (d.track.streamUrl || d.track.proxyStreamUrl)) {
            Object.assign(nextItem, d.track);
          }
        })
        .catch(() => {});
    }
  },

  playNow(item, filterMode = "filterless") {
    this.prime();
    if (typeof item === "string") {
      return this.playQuery(item, filterMode, true);
    }
    if (item && typeof item === "object") {
      if (!item.isRadio) {
        this.isRadioActive = false;
        this.activeRadioSeed = null;
        if (Array.isArray(this.queue)) {
          this.queue = this.queue.filter(t => !t.isRadio);
        }
      }
      if (this.currentTrack) this.history.push(this.currentTrack);
      this.playTrack(item);
      if (typeof saveUserQueue === "function") saveUserQueue();
    }
  },

  enqueue(item, filterMode = "filterless") {
    this.prime();
    if (typeof item === "string") {
      return this.playQuery(item, filterMode, false);
    }
    if (item && typeof item === "object") {
      const isCurrentlySilent = !this.isPlaying() && (!this.audio?.src || this.audio.ended || !this.currentTrack);
      if (isCurrentlySilent) {
        this.playTrack(item);
      } else {
        this.queue.push(item);
        showToast(`Queued in Browser: ${item.title}`);
        renderQueueView();
        renderSidebarLibrary("queue");
        if (typeof saveUserQueue === "function") saveUserQueue();
      }
    }
  },

  async playQuery(query, filterMode = "filterless", immediate = true) {
    this.prime();
    if (isSpotifyUrl(query)) {
      return importAndPlaySpotifyLink(query, activeSystemChannel);
    }
    if (isYouTubeUrl(query)) {
      return playYouTubeLink(query, immediate, activeSystemChannel);
    }
    const isTransQuery = isTranslationOrTafsir(query);
    const surahMatch = !isTransQuery ? resolveSurahInfo(query) : null;
    if (surahMatch) {
      const padNum = String(surahMatch.number).padStart(3, "0");
      const cdnUrl = `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${padNum}.mp3`;
      const quranTrack = {
        id: `quran-surah-${surahMatch.number}`,
        title: `Surah ${surahMatch.name} (${surahMatch.number})`,
        artist: "Mishary Rashid Alafasy",
        author: "Mishary Rashid Alafasy",
        streamUrl: cdnUrl,
        rawStreamUrl: cdnUrl,
        proxyStreamUrl: `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(cdnUrl)}`,
        source: "quran",
        filterMode: "strict",
        duration: 0,
        artworkUrl: "logo.png"
      };
      if (immediate) {
        return this.playTrack(quranTrack);
      } else {
        return this.enqueue(quranTrack, "strict");
      }
    }
    showToast(`Loading: ${query}...`);
    const isCurrentlySilent = !this.isPlaying() && (!this.audio?.src || this.audio.ended || !this.currentTrack);
    if (immediate || isCurrentlySilent) {
      this._userExplicitlyPaused = false;
      this.setBuffering(true);
    }

    try {
      const shouldSet = immediate ? "true" : "false";
      const res = await fetch(resolveApiUrl(`/api/resolve-track?q=${encodeURIComponent(query)}&filterMode=${encodeURIComponent(filterMode)}&channel=${encodeURIComponent(activeSystemChannel)}&set=${shouldSet}`));
      const data = await res.json();
      if (data.dropped) {
        if (immediate || isCurrentlySilent) this.setBuffering(false);
        return;
      }
      if (data.success && data.track) {
        if (data.isPlaylist && data.playlist && Array.isArray(data.playlist.tracks) && data.playlist.tracks.length > 1) {
          const plTracks = data.playlist.tracks;
          const startIdx = Math.max(0, Math.min(data.startIndex || 0, plTracks.length - 1));
          const remaining = [];
          const queueIndices = [];
          for (let i = startIdx + 1; i < plTracks.length; i++) queueIndices.push(i);
          for (let i = 0; i < startIdx; i++) queueIndices.push(i);

          for (const i of queueIndices) {
            const pt = plTracks[i];
            const ptId = (pt.id && !pt.id.startsWith("yt_")) ? pt.id : (pt.url ? (pt.url.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) || pt.url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i) || [])[1] : null);
            const ptUrl = ptId ? `https://www.youtube.com/watch?v=${ptId}` : (pt.url && !pt.url.includes("playlist?list=") ? pt.url.split("&list=")[0].split("?list=")[0] : null);
            const ptQuery = ptUrl || `${pt.title} ${pt.artist || pt.uploader || ""}`.trim();
            const ytThumb = ptId ? `https://i.ytimg.com/vi/${ptId}/hqdefault.jpg` : null;
            const ptDuration = pt.duration || pt.durationMs || 180000;
            remaining.push({
              id: ptId ? `yt-${ptId}` : `yt-${i}-${Date.now()}`,
              title: pt.title,
              author: pt.artist || pt.author || pt.uploader || "YouTube",
              artist: pt.artist || pt.author || pt.uploader || "YouTube",
              duration: ptDuration,
              durationMs: pt.durationMs || (ptDuration > 1000 ? ptDuration : ptDuration * 1000),
              query: ptQuery,
              url: ptUrl,
              streamUrl: pt.streamUrl || null,
              rawStreamUrl: pt.rawStreamUrl || null,
              proxyStreamUrl: pt.proxyStreamUrl || (ptUrl ? `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(ptUrl)}` : null),
              source: "youtube",
              artworkUrl: pt.artworkUrl || ytThumb || "logo.png",
              filterMode: pt.filterMode || (isIslamicText(pt.title) ? "strict" : "filterless")
            });
          }
          if (immediate || isCurrentlySilent) {
            this.queue = [...remaining];
            renderQueueView();
            renderSidebarLibrary("queue");
            if (typeof saveUserQueue === "function") saveUserQueue();
            await this.playTrack(data.track);
          } else {
            this.queue = [...(this.queue || []), data.track, ...remaining];
            showToast(`Queued ${plTracks.length} playlist tracks in Browser`);
            renderQueueView();
            renderSidebarLibrary("queue");
            if (typeof saveUserQueue === "function") saveUserQueue();
          }
          return;
        }

        if (immediate || isCurrentlySilent) {
          if (!data.track.isRadio) {
            this.isRadioActive = false;
            this.activeRadioSeed = null;
            if (Array.isArray(this.queue)) {
              this.queue = this.queue.filter(t => !t.isRadio);
            }
          }
          if (this.currentTrack) this.history.push(this.currentTrack);
          await this.playTrack(data.track);
        } else {
          this.setBuffering(false);
          this.queue.push(data.track);
          showToast(`Queued in Browser: ${data.track.title}`);
          renderQueueView();
          renderSidebarLibrary("queue");
          if (typeof saveUserQueue === "function") saveUserQueue();
        }
      } else {
        if (immediate || isCurrentlySilent) this.setBuffering(false);
        showToast(`Could not play "${query}": ${data.error || "Not found"}`);
      }
    } catch (err) {
      if (immediate || isCurrentlySilent) this.setBuffering(false);
      console.error("playQuery error:", err);
      showToast(`Connection error resolving "${query}"`);
    }
  },

  playSurah(surahNum, immediate = true) {
    this.prime();
    const padded = String(surahNum).padStart(3, "0");
    const surahName = SURAH_NAMES[surahNum] || `Surah ${surahNum}`;
    const track = {
      title: `Surah ${surahNum}: ${surahName}`,
      author: "Mishary Rashid Alafasy",
      duration: 180000,
      streamUrl: `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${padded}.mp3`,
      rawStreamUrl: `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${padded}.mp3`,
      artworkUrl: "logo.png",
      filterMode: "strict",
      proxyStreamUrl: `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}`
    };
    if (immediate || !this.isPlaying()) {
      if (this.currentTrack) this.history.push(this.currentTrack);
      this.playTrack(track);
    } else {
      this.queue.push(track);
      showToast(`Queued in Browser: ${track.title}`);
      renderQueueView();
    }
  },

  playPlaylistAtIndex(playlistOrId, startIndex = 0, preservePreviousQueue = true) {
    const playlist = (typeof resolvePlaylistObject === "function" ? resolvePlaylistObject(playlistOrId) : null) || playlistOrId;
    if (!playlist || !playlist.tracks || playlist.tracks.length === 0) return;
    currentActivePlaylist = playlist;
    this.prime();
    this._consecutiveSkipCount = 0;
    const tracks = playlist.tracks;
    const numericStart = (typeof startIndex === "number" && !isNaN(startIndex)) ? Math.floor(startIndex) : 0;
    const safeIndex = Math.max(0, Math.min(numericStart, tracks.length - 1));
    showToast(`Starting ${playlist.name || playlist.title}...`);

    this.isRadioActive = false;
    this.activeRadioSeed = null;

    // Preserve previous queue so existing user songs retain higher preference
    const previousQueue = (preservePreviousQueue && Array.isArray(this.queue) && this.queue.length > 0)
      ? this.queue.filter(t => !t.isRadio && !tracks.some(tr => tr.id && (tr.id === t.id || tr.id === t.query)))
      : [];

    if (!Array.isArray(this.history)) this.history = [];
    if (this.currentTrack && !this.history.some(h => h.id === this.currentTrack.id)) {
      this.history.push(this.currentTrack);
    }

    const sanitizePlaylistItem = (item) => {
      const rawT = (item.title || "").replace(/\u00A0/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").trim();
      const rawA = (item.artist || item.author || playlist.name || "Artist").replace(/\u00A0/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").trim();
      const primaryA = rawA.split(/[,&x/]|feat\.|ft\./i)[0].trim();
      const cleanTitle = rawT.replace(/\(.*?\)|\[.*?\]/g, "").trim();
      const rawUrl = item.url || item.uri || (typeof item.query === "string" && (item.query.startsWith("http://") || item.query.startsWith("https://")) ? item.query : null);
      const isSpotifyItem = Boolean(item.source === "spotify" || (rawUrl && rawUrl.includes("spotify.com")) || (playlist.id && String(playlist.id).startsWith("spotify")) || (playlist.type === "spotify"));
      let safeUrl = null;
      if (!isSpotifyItem && rawUrl && !rawUrl.includes("/playlist/") && !rawUrl.includes(":playlist:")) {
        const vMatch = rawUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) ||
                       rawUrl.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i) ||
                       rawUrl.match(/\/shorts\/([a-zA-Z0-9_-]{11})/i);
        safeUrl = vMatch ? `https://www.youtube.com/watch?v=${vMatch[1]}` : (isYouTubeUrl(rawUrl) ? rawUrl : null);
      }
      const isYtItem = Boolean(
        (safeUrl && isYouTubeUrl(safeUrl)) ||
        item.source === "youtube" ||
        (item.id && typeof item.id === "string" && (item.id.startsWith("yt-") || item.id.startsWith("yt_"))) ||
        (playlist.id && (String(playlist.id).startsWith("PL") || String(playlist.id).startsWith("yt"))) ||
        (playlist.source === "youtube") ||
        (rawUrl && (rawUrl.includes("youtube.com") || rawUrl.includes("youtu.be")))
      );
      const isTrans = isTranslationOrTafsir(rawT) || isTranslationOrTafsir(rawA) || isTranslationOrTafsir(playlist.name || "") || (playlist.title && isTranslationOrTafsir(playlist.title));
      const surahMatch = (!isYtItem && !isSpotifyItem && !isTrans && item.source === "quran") ? (resolveSurahInfo(rawT) || resolveSurahInfo(rawA) || resolveSurahInfo(item.query || "")) : null;
      const directSurahCdn = surahMatch ? `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${String(surahMatch.number).padStart(3, "0")}.mp3` : null;
      const query = (safeUrl && isYouTubeUrl(safeUrl)) ? safeUrl : (item.query && !item.query.includes("spotify.com") ? item.query : (primaryA ? `${cleanTitle} ${primaryA}` : `${cleanTitle} ${rawA}`)).trim();
      const durMs = item.durationMs || parseDurationMs(item.duration);
      let itemArt = item.artworkUrl || item.coverUrl || item.image || item.thumbnail;
      const vMatch = (safeUrl ? (safeUrl.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) || safeUrl.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i)) : null) ||
                     (item.id && typeof item.id === "string" ? item.id.match(/^yt-([a-zA-Z0-9_-]{11})/i) : null);
      if (vMatch && vMatch[1]) {
        const ytThumb = `https://i.ytimg.com/vi/${vMatch[1]}/hqdefault.jpg`;
        if (!itemArt || itemArt === "logo.png" || itemArt === playlist.coverUrl) {
          itemArt = ytThumb;
        }
      }
      if (!itemArt || itemArt === playlist.coverUrl) {
        itemArt = item.artworkUrl || (playlist.coverUrl && !playlist.coverUrl.includes("i.ytimg.com") ? playlist.coverUrl : (item.artworkUrl || "logo.png"));
      }
      return {
        id: item.id || (safeUrl && vMatch && vMatch[1] ? `yt-${vMatch[1]}` : `track-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
        title: surahMatch ? `Surah ${surahMatch.name} (${surahMatch.number})` : rawT,
        author: surahMatch ? "Mishary Rashid Alafasy" : rawA,
        artist: surahMatch ? "Mishary Rashid Alafasy" : rawA,
        duration: durMs,
        durationMs: durMs,
        artworkUrl: itemArt,
        query: query,
        url: safeUrl,
        streamUrl: directSurahCdn || item.streamUrl || null,
        rawStreamUrl: directSurahCdn || item.rawStreamUrl || null,
        proxyStreamUrl: directSurahCdn ? `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(directSurahCdn)}` : (item.proxyStreamUrl || (safeUrl && isYouTubeUrl(safeUrl) ? `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(safeUrl)}` : null)),
        filterMode: surahMatch ? "strict" : (item.filterMode || (isIslamicText(rawT) ? "strict" : "filterless")),
        source: surahMatch ? "quran" : (isSpotifyItem ? "spotify" : (item.source || (safeUrl && isYouTubeUrl(safeUrl) ? "youtube" : undefined)))
      };
    };

    // Push preceding songs from this playlist to history so user can navigate back
    for (let i = 0; i < safeIndex; i++) {
      this.history.push(sanitizePlaylistItem(tracks[i]));
    }

    const currentTrack = sanitizePlaylistItem(tracks[safeIndex]);

    // Subsequent songs from playlist (then wrap-around preceding songs if started mid-playlist)
    const playlistUpcoming = [];
    for (let i = safeIndex + 1; i < tracks.length; i++) {
      playlistUpcoming.push(sanitizePlaylistItem(tracks[i]));
    }
    for (let i = 0; i < safeIndex; i++) {
      playlistUpcoming.push(sanitizePlaylistItem(tracks[i]));
    }

    // Upcoming playlist tracks take immediate priority in the queue, followed by any previous queue
    this.queue = [...playlistUpcoming, ...previousQueue];

    renderQueueView();
    renderSidebarLibrary("queue");
    if (typeof saveUserQueue === "function") saveUserQueue();
    this.playTrack(currentTrack);
  },

  playPlaylist(playlist) {
    this.playPlaylistAtIndex(playlist, 0);
  },

  playPause() {
    this.init();
    if (this.isUsingYt) {
      if (YouTubeAudioEngine.isPlaying || (!this._userExplicitlyPaused && this.isBuffering)) {
        this.pause();
      } else {
        this.play();
      }
      return;
    }
    if (!this.audio) return;
    if (this.isBuffering && !this.audio.paused) {
      this.pause();
      return;
    }
    if (this.audio.paused) {
      this._userExplicitlyPaused = false;
      if ((!this.audio.src || this.audio.src === "" || this.audio.src.endsWith("#")) && this.currentTrack) {
        if (typeof resumeSavedPlayback === "function") {
          resumeSavedPlayback();
        } else {
          this.playTrack(this.currentTrack);
        }
      } else if (!this.audio.src && this.queue.length > 0) {
        this.next();
      } else if (this.audio.src) {
        this.setBuffering(true);
        this.audio.play().then(() => {
          this.setBuffering(false);
          this.onPlay();
        }).catch(e => {
          this.setBuffering(false);
          console.warn("play error:", e);
        });
      }
    } else {
      this.pause();
    }
  },

  play() {
    this.init();
    this._userExplicitlyPaused = false;
    try { window.AndroidAudioBridge?.setKeepAlive?.(true); } catch (_) {}
    if (this.isUsingYt) {
      const preservedPos = this.getCurrentPositionSec();
      if (preservedPos > 0) {
        this.savedPosition = preservedPos;
        const dur = this.getTrackDurationSec();
        if (dur > 0) updateProgressUI(preservedPos, dur, Math.min(100, (preservedPos / dur) * 100));
      }
      YouTubeAudioEngine.play();
      this.onPlay();
      return;
    }
    if (this.audio) {
      this.audio.muted = false;
      this.audio.removeAttribute("muted");
      if (this.audio.volume === 0) this.setVolume(100);
      if (typeof EqualizerEngine !== "undefined" && EqualizerEngine.isEnabled) {
        EqualizerEngine.resume();
      }

      // If audio has no source or is cleared (e.g. after background relaunch), resume saved playback
      if ((!this.audio.src || this.audio.src === "" || this.audio.src.endsWith("#")) && this.currentTrack) {
        if (typeof resumeSavedPlayback === "function") {
          resumeSavedPlayback();
          return;
        } else {
          this.playTrack(this.currentTrack);
          return;
        }
      }

      if (this.audio.paused) {
        this.setBuffering(true);
        this.audio.play().then(() => {
          this.setBuffering(false);
          this.onPlay();
        }).catch(() => {
          this.setBuffering(false);
        });
      } else {
        this.onPlay();
      }
    }
  },

  pause() {
    this._userExplicitlyPaused = true;
    try { window.AndroidAudioBridge?.setKeepAlive?.(false); } catch (_) {}
    this.setBuffering(false);
    if (this.isUsingYt) {
      YouTubeAudioEngine.pause();
      this.onPause();
      return;
    }
    if (this.audio) {
      try { this.audio.pause(); } catch (_) {}
    }
    this.onPause();
  },

  async next() {
    this.init();
    const now = Date.now();
    if (this._lastNextTimestamp && (now - this._lastNextTimestamp) < 350) {
      console.warn("[Audio Engine] Debounced rapid duplicate next() call.");
      return;
    }
    this._lastNextTimestamp = now;

    if (this.queue.length > 0) {
      if (this.currentTrack) this.history.push(this.currentTrack);
      const nextTrack = this.queue.shift();
      await this.playTrack(nextTrack);
      renderQueueView();
      if (typeof saveUserQueue === "function") saveUserQueue();

      // Seamlessly prefetch more radio tracks if running low so playback is truly infinite
      if (this.isRadioActive && this.queue.length <= 2 && !this.isFetchingRadio && this.activeRadioSeed) {
        this.prefetchInfiniteRadio();
      }
      return;
    }

    if (this.repeatMode === "queue" && this.history.length > 0) {
      this.queue = [...this.history];
      this.history = [];
      const nextTrack = this.queue.shift();
      await this.playTrack(nextTrack);
      renderQueueView();
      if (typeof saveUserQueue === "function") saveUserQueue();
      return;
    }

    // SPOTIFY INFINITE RADIO & AUTOPLAY:
    // If queue finishes, connect to a radio channel related to the last song of queue.
    // If no queue existed, connect to a radio channel related to the last song played.
    if (this.autoplayRadioEnabled) {
      const seedTrack = this.currentTrack || (this.history.length > 0 ? this.history[this.history.length - 1] : null);
      if (seedTrack) {
        const seedTitle = seedTrack.title || seedTrack.info?.title || "Music";
        showToast(`📻 Queue complete! Connecting to ${seedTitle} Radio...`);
        this.activeRadioSeed = seedTrack;
        this.isRadioActive = true;
        if (this.currentTrack) {
          this.history.push(this.currentTrack);
          this.currentTrack = null;
        }

        const radioTracks = await this.fetchRadioTracks(seedTrack, 15);
        if (radioTracks && radioTracks.length > 0) {
          const firstTrack = radioTracks[0];
          this.queue = radioTracks.slice(1);
          await this.playTrack(firstTrack);
          showToast(`📻 Now Playing ${seedTitle} Radio`);
          renderQueueView();
          if (typeof saveUserQueue === "function") saveUserQueue();
          return;
        }
      }
    }

    this.stop();
    showToast("Playback completed");
    renderQueueView();
    if (typeof saveUserQueue === "function") saveUserQueue();
  },

  async fetchRadioTracks(seedTrack, limit = 15) {
    if (!seedTrack) return [];
    this.isFetchingRadio = true;
    const title = seedTrack.title || seedTrack.info?.title || "";
    const author = seedTrack.author || seedTrack.artist || seedTrack.info?.author || "";
    const filterMode = seedTrack.filterMode || currentFilterMode || "filterless";

    // 1. Backend Spotify Radio Generator
    try {
      const url = resolveApiUrl(`/api/radio?seedTitle=${encodeURIComponent(title)}&seedArtist=${encodeURIComponent(author)}&filterMode=${encodeURIComponent(filterMode)}&limit=${limit}&channel=${encodeURIComponent(activeSystemChannel)}`);
      const res = await fetch(url);
      const data = await res.json();
      const fetchedTracks = (data && data.success && Array.isArray(data.tracks)) ? data.tracks : (Array.isArray(data?.results) ? data.results : []);
      if (fetchedTracks.length > 0) {
        this.isFetchingRadio = false;
        return fetchedTracks.map(t => ({
          ...t,
          isRadio: true,
          radioSeedTitle: title
        }));
      }
    } catch (err) {
      console.warn("fetchRadioTracks API warning, using client fallback:", err);
    }

    // 2. Client-side fallback via search API
    try {
      const cleanArtist = author.split(/[,&x/]|feat\.|ft\./i)[0].trim();
      const query = cleanArtist ? `${cleanArtist} hits` : `${title} similar`;
      const res = await fetch(resolveApiUrl(`/api/search?q=${encodeURIComponent(query)}&type=tracks&filterMode=${encodeURIComponent(currentFilterMode)}`));
      const data = await res.json();
      const rawTracks = (data && Array.isArray(data.results)) ? data.results : (Array.isArray(data?.tracks) ? data.tracks : []);
      if (rawTracks.length > 0) {
        const normSeed = title.toLowerCase().replace(/[^a-z0-9]/g, "");
        const fallbackList = rawTracks
          .filter(t => {
            const tNorm = (t.title || "").toLowerCase().replace(/[^a-z0-9]/g, "");
            return !tNorm.includes(normSeed) && !normSeed.includes(tNorm);
          })
          .map(t => ({
            ...t,
            isRadio: true,
            radioSeedTitle: title
          }));
        this.isFetchingRadio = false;
        return fallbackList;
      }
    } catch (e) {}

    // 3. Client-side direct JioSaavn public API fallback (zero dependencies, works standalone)
    try {
      const cleanArtist = author.split(/[,&x/]|feat\.|ft\./i)[0].trim();
      const q = cleanArtist || (title || "").replace(/\(.*?\)|\[.*?\]/g, "").trim();
      if (q) {
        const jioRes = await fetch(`https://www.jiosaavn.com/api.php?__call=autocomplete.get&_format=json&_marker=0&cc=in&includeMetaTags=1&query=${encodeURIComponent(q)}`);
        const jioData = await jioRes.json();
        const songs = jioData?.songs?.data || [];
        if (Array.isArray(songs) && songs.length > 0) {
          const normSeed = title.toLowerCase().replace(/[^a-z0-9]/g, "");
          const directTracks = songs
            .filter(s => {
              const st = (s.title || s.song || "").toLowerCase().replace(/[^a-z0-9]/g, "");
              return !normSeed || (!st.includes(normSeed) && !normSeed.includes(st));
            })
            .slice(0, limit)
            .map(s => {
              const rawArt = s.image || s.artworkUrl || "logo.png";
              const art500 = rawArt.replace(/150x150/g, "500x500").replace(/50x50/g, "500x500");
              const songTitle = (s.title || s.song || "").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&');
              const songArtist = (s.more_info?.primary_artists || s.music || s.description || "Artist").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&');
              return {
                id: s.id || `radio_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                title: songTitle,
                author: songArtist,
                artist: songArtist,
                duration: parseInt(s.more_info?.duration || "210", 10),
                artworkUrl: art500,
                query: `${songTitle} ${songArtist}`.trim(),
                streamUrl: s.more_info?.vlink || null,
                rawStreamUrl: s.more_info?.vlink || null,
                isRadio: true,
                radioSeedTitle: title,
                filterMode: "filterless"
              };
            });
          if (directTracks.length > 0) {
            this.isFetchingRadio = false;
            return directTracks;
          }
        }
      }
    } catch (jioErr) {}

    this.isFetchingRadio = false;
    return [];
  },

  async prefetchInfiniteRadio() {
    if (!this.activeRadioSeed || this.isFetchingRadio) return;
    this.isFetchingRadio = true;
    try {
      const baseSeed = this.queue.length > 0 ? this.queue[this.queue.length - 1] : this.activeRadioSeed;
      const moreTracks = await this.fetchRadioTracks(baseSeed, 8);
      if (moreTracks && moreTracks.length > 0) {
        const existingTitles = new Set([
          ...this.history.map(t => (t.title || "").toLowerCase()),
          ...this.queue.map(t => (t.title || "").toLowerCase()),
          (this.currentTrack?.title || "").toLowerCase()
        ]);
        const fresh = moreTracks.filter(t => !existingTitles.has((t.title || "").toLowerCase()));
        if (fresh.length > 0) {
          this.queue.push(...fresh);
          renderQueueView();
          if (typeof saveUserQueue === "function") saveUserQueue();
        }
      }
    } catch (e) {
    } finally {
      this.isFetchingRadio = false;
    }
  },

  async startRadioForTrack(track) {
    if (!track) return;
    showToast(`📻 Tuning in to ${track.title} Radio...`);
    track.isRadio = true;
    this.activeRadioSeed = track;
    this.isRadioActive = true;
    if (typeof updateRadioUI === "function") updateRadioUI();

    const radioTracks = await this.fetchRadioTracks(track, 15);
    if (radioTracks && radioTracks.length > 0) {
      if (this.currentTrack) {
        this.history.push(this.currentTrack);
      }
      const first = radioTracks[0];
      first.isRadio = true;
      this.queue = radioTracks.slice(1);
      await this.playTrack(first);
      showToast(`📻 Connected to ${track.title} Radio`);
      renderQueueView();
      if (typeof saveUserQueue === "function") saveUserQueue();
    } else {
      await this.playTrack(track);
    }
    if (typeof updateRadioUI === "function") updateRadioUI();
  },

  toggleAutoplay() {
    this.autoplayRadioEnabled = !this.autoplayRadioEnabled;
    const isEnabled = this.autoplayRadioEnabled;
    localStorage.setItem("ahm_autoplay_radio", isEnabled ? "true" : "false");
    showToast(`Spotify Autoplay Radio: ${isEnabled ? "ON (Infinite Music)" : "OFF"}`);
    
    const btnBar = document.getElementById("btnAutoplayRadio");
    const btnQueue = document.getElementById("btnToggleAutoplay");
    if (btnBar) btnBar.classList.toggle("active", isEnabled);
    if (btnQueue) {
      btnQueue.classList.toggle("active", isEnabled);
      const textSpan = btnQueue.querySelector("span:not(.radio-pulse-dot)");
      if (textSpan) textSpan.textContent = `Autoplay Radio: ${isEnabled ? "On" : "Off"}`;
    }
    if (typeof updateRadioUI === "function") updateRadioUI();
    return isEnabled;
  },

  async prev() {
    this.init();
    const now = Date.now();
    if (this._lastPrevTimestamp && (now - this._lastPrevTimestamp) < 350) {
      console.warn("[Audio Engine] Debounced rapid duplicate prev() call.");
      return;
    }
    this._lastPrevTimestamp = now;

    if (this.getCurrentPositionSec() > 5) {
      this.seek(0);
      return;
    }
    if (this.history.length > 0) {
      if (this.currentTrack) this.queue.unshift(this.currentTrack);
      const prevTrack = this.history.pop();
      await this.playTrack(prevTrack);
      renderQueueView();
      if (typeof saveUserQueue === "function") saveUserQueue();
    } else {
      this.seek(0);
    }
  },

  stop() {
    this._userExplicitlyPaused = true;
    try { window.AndroidAudioBridge?.setKeepAlive?.(false); } catch (_) {}
    this.isRadioActive = false;
    this.activeRadioSeed = null;
    this.isUsingYt = false;
    YouTubeAudioEngine.stop();
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    if (this.currentTrack) this.history.push(this.currentTrack);
    this.currentTrack = null;
    updateUIWithTrack(null, false);
    if (typeof updateRadioUI === "function") updateRadioUI();
    this.reportState();
  },

  getCurrentPositionSec() {
    if (this.isUsingYt) {
      const ytCur = YouTubeAudioEngine.getCurrentTime();
      if (Number.isFinite(ytCur) && ytCur > 0) {
        this.savedPosition = ytCur;
        return ytCur;
      }
      return this.savedPosition || 0;
    }
    const htmlCur = this.audio?.currentTime;
    if (Number.isFinite(htmlCur) && htmlCur > 0) {
      this.savedPosition = htmlCur;
      return htmlCur;
    }
    return this.savedPosition || 0;
  },

  getTrackDurationSec() {
    if (this.isUsingYt) {
      const yd = YouTubeAudioEngine.getDuration();
      if (yd > 0) return yd;
    }
    if (Number.isFinite(this.audio?.duration) && this.audio.duration > 0) {
      return this.audio.duration;
    }
    const rawDur = this.currentTrack?.duration || this.currentTrack?.durationMs || this.currentTrack?.info?.duration || (this.currentTrack?.info?.length_seconds ? this.currentTrack.info.length_seconds * 1000 : 0);
    const ms = parseDurationMs(rawDur);
    if (ms > 0) return ms / 1000;
    if (this.savedDuration && Number.isFinite(this.savedDuration) && this.savedDuration > 0) {
      return this.savedDuration;
    }
    return 0;
  },

  seek(seconds) {
    const dur = this.getTrackDurationSec();
    const target = dur > 0 ? Math.min(Math.max(seconds, 0), dur) : Math.max(seconds, 0);
    this.savedPosition = target;
    if (dur > 0) {
      updateProgressUI(target, dur, Math.min(100, (target / dur) * 100));
    }
    if (this.isUsingYt) {
      YouTubeAudioEngine.seek(target);
      this.updateMediaSession(this.currentTrack);
      this.reportState();
      return;
    }
    if (!this.audio) return;
    this.audio.currentTime = target;
    this.updateMediaSession(this.currentTrack);
    this.reportState();
  },

  setVolume(volPercent) {
    const v = Math.min(Math.max(volPercent / 100, 0), 1.0);
    this.volume = v;
    if (this.audio) this.audio.volume = v;
    YouTubeAudioEngine.setVolume(volPercent);
    updateVolumeUI(v * 100);
  },

  toggleRepeat() {
    const modes = ["off", "track", "queue"];
    const curIdx = modes.indexOf(this.repeatMode);
    const nextMode = modes[(curIdx + 1) % modes.length];
    this.repeatMode = nextMode;
    showToast(`Repeat Mode: ${nextMode.toUpperCase()}`);
    updateRepeatUI(nextMode);
    return nextMode;
  },

  toggleShuffle() {
    this.isShuffle = !this.isShuffle;
    if (this.isShuffle && this.queue.length > 1) {
      for (let i = this.queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
      }
    }
    showToast(`Shuffle: ${this.isShuffle ? "ON" : "OFF"}`);
    document.getElementById("btnShuffle")?.classList.toggle("active", this.isShuffle);
  },

  isPlaying() {
    if (this.isUsingYt) {
      return YouTubeAudioEngine.isPlaying;
    }
    return this.audio && !this.audio.paused && !this.audio.ended && this.audio.readyState > 1;
  },

  onTimeUpdate() {
    if (isScrubbing) return;
    const cur = this.getCurrentPositionSec();
    const dur = this.getTrackDurationSec();

    const pct = dur > 0 ? (cur / dur) * 100 : 0;
    updateProgressUI(cur, dur, pct);

    // Sync notification bar seek scrubber and current progress
    if ("mediaSession" in navigator && "setPositionState" in navigator.mediaSession && dur > 0 && Number.isFinite(dur)) {
      try {
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: this.audio?.playbackRate || 1.0,
          position: Math.min(Math.max(cur, 0), dur)
        });
      } catch (e) {}
    }

    // Sync time-synchronized karaoke lyrics
    if (typeof LyricsManager !== "undefined") LyricsManager.sync(cur);

    const now = Date.now();
    if (now - this.lastReportTime > 2500) {
      this.lastReportTime = now;

      // Sync Android 10+ system MediaSession seekbar & progress
      if (window.AndroidAudioBridge && typeof window.AndroidAudioBridge.updateMediaState === "function") {
        try {
          const track = this.currentTrack;
          if (track) {
            const title = track.title || "Spy Sec Music";
            const artist = track.author || track.artist || "CyberSpy 404";
            const album = track.album || "Lossless Sovereign Audio";
            let art = getTrackArtwork(track);
            if (art.startsWith("/")) art = art.substring(1);
            let fullArtUrl = (art.startsWith("http://") || art.startsWith("https://")) ? art : new URL(art, window.location.href).href;
    if (fullArtUrl.includes("appassets.androidplatform.net") && art === "logo.png") {
      fullArtUrl = "file:///android_asset/public/logo.png";
    }
            const isPlaying = Boolean(this.audio && !this.audio.paused);
            window.AndroidAudioBridge.updateMediaState(title, artist, album, fullArtUrl, dur, cur, isPlaying, Boolean(this.isBuffering));
          }
        } catch (_) {}
      }

      this.reportState();
      if (typeof savePlaybackState === "function") savePlaybackState();
    }
  },

  onLoadedMetadata() {
    const dur = this.audio?.duration || 0;
    const totalEl = document.getElementById("totalDurationLabel");
    if (totalEl && dur > 0) totalEl.textContent = formatTime(dur * 1000);
    const expTot = document.getElementById("expandedTotalDuration");
    if (expTot && dur > 0) expTot.textContent = formatTime(dur * 1000);
    this.updateMediaSession(this.currentTrack);
    const cur = this.audio?.currentTime || 0;
    const pct = dur > 0 ? (cur / dur) * 100 : 0;
    updateProgressUI(cur, dur, pct);
  },

  onPlay() {
    this.setBuffering(false);
    this._consecutiveSkipCount = 0;
    if ("mediaSession" in navigator && "playbackState" in navigator.mediaSession) {
      try { navigator.mediaSession.playbackState = "playing"; } catch (e) {}
    }
    this.updateMediaSession(this.currentTrack, true);
    // Note: Android WebView automatically manages Audio Focus for HTMLMediaElements.
    // Avoid manual AudioFocus calls through bridge that cause focus collisions and silent playback.
    updatePlayPauseIcons(true);
    const cur = this.getCurrentPositionSec();
    const dur = this.getTrackDurationSec();
    const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
    updateProgressUI(cur, dur, pct);
    if (typeof EqualizerEngine !== "undefined" && EqualizerEngine.isEnabled) EqualizerEngine.resume();
    if (typeof ReactiveVisualizerEngine !== "undefined") ReactiveVisualizerEngine.start();
    this.reportState();
  },

  onPause() {
    const cur = this.getCurrentPositionSec();
    if (cur > 0) this.savedPosition = cur;
    const dur = this.getTrackDurationSec();
    if (dur > 0) {
      const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
      updateProgressUI(cur, dur, pct);
    }
    if ("mediaSession" in navigator && "playbackState" in navigator.mediaSession) {
      try { navigator.mediaSession.playbackState = "paused"; } catch (e) {}
    }
    this.updateMediaSession(this.currentTrack, false);
    updatePlayPauseIcons(false);
    if (typeof ReactiveVisualizerEngine !== "undefined") ReactiveVisualizerEngine.stop();
    this.reportState();
    if (typeof savePlaybackState === "function") savePlaybackState();
  },

  onTrackEnd() {
    return this.onEnded();
  },

  onEnded() {
    if (!this.currentTrack) return;

    if (!this.isUsingYt) {
      if (!this.audio) return;

      // Never trigger ended if the player is actively transitioning or resolving a track
      if (this._isChangingTrack) {
        console.warn("[Audio Engine] Ignored ended event during track transition.");
        return;
      }

      const cur = this.audio.currentTime || 0;

      // Ignore ended events for dummy data URLs or empty audio
      if (!this.audio.src || this.audio.src.startsWith("data:") || this.audio.src.endsWith("#")) {
        return;
      }

    // Determine expected track duration: check finite audio.duration first, else currentTrack.duration in seconds
    const trackDurMs = parseDurationMs(this.currentTrack.duration);
    let expectedDur = 0;
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      expectedDur = this.audio.duration;
    } else if (trackDurMs > 0) {
      expectedDur = trackDurMs / 1000;
    }

    // Guard 1: Never trigger track end if playback just started (< 3 seconds)
    if (cur < 3) {
      console.warn(`[Audio Engine] False ended event ignored at ${cur.toFixed(1)}s.`);
      return;
    }

    // Guard 2: If expected duration is known and significant (> 8s), guard against premature ends
    // caused by mobile network stalls or buffer underruns.
    // Allow at most 1 resume attempt, and if audio.ended is true or near expected end (within 15s), advance to next track.
    if (expectedDur > 8 && cur < (expectedDur - 5)) {
      if (!this._prematureResumeAttempts) this._prematureResumeAttempts = 0;
      if (this._prematureResumeAttempts < 1 && (expectedDur - cur) > 15) {
        this._prematureResumeAttempts++;
        console.warn(`[Audio Engine] Premature ended event caught at ${cur.toFixed(1)}s / ${expectedDur.toFixed(1)}s. Attempting resume...`);
        this.audio.play().catch(() => {
          this._prematureResumeAttempts = 0;
          this.next();
        });
        return;
      }
    }
      this._prematureResumeAttempts = 0;
    }

    // Debounce rapid duplicate ended events
    const now = Date.now();
    if (this._lastEndedTimestamp && (now - this._lastEndedTimestamp) < 1200) {
      console.warn("[Audio Engine] Debounced rapid duplicate ended event.");
      return;
    }
    this._lastEndedTimestamp = now;

    if (typeof SleepTimerEngine !== "undefined") SleepTimerEngine.checkTrackEnd();

    // Custom lifecycle callback hook if consumer/plugin attached one
    if (typeof this.onTrackFinished === "function") {
      try { this.onTrackFinished(this.currentTrack); } catch (e) {}
    }

    // Dispatch custom DOM event for external listeners
    if (typeof window !== "undefined") {
      try {
        window.dispatchEvent(new CustomEvent("audiotrackend", { detail: { track: this.currentTrack } }));
      } catch (e) {}
    }

    if (this.repeatMode === "track") {
      if (this.isUsingYt) {
        YouTubeAudioEngine.seek(0);
        YouTubeAudioEngine.play();
      } else {
        this.audio.currentTime = 0;
        this.audio.play().catch(() => {});
      }
    } else {
      console.log(`[Audio Engine] Track finished: "${this.currentTrack.title}". Auto-advancing to next track in queue (${this.queue.length} remaining)...`);
      this.next();
    }
  },

  clearHtmlAudio() {
    if (!this.audio) return;
    try {
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    } catch (_) {}
  },

  applyHtmlAudioSrc(src) {
    if (!this.audio || !src) return;
    let finalSrc = src;
    if (typeof EqualizerEngine !== "undefined" && EqualizerEngine.isEnabled) {
      const isCorsSafe = finalSrc.startsWith("/") ||
        finalSrc.includes(window.location.host) ||
        finalSrc.includes("/api/stream-audio") ||
        finalSrc.includes("audius.co");
      if (!isCorsSafe && finalSrc.startsWith("http")) {
        finalSrc = resolveApiUrl(`/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(finalSrc)}`);
      }
      try { this.audio.crossOrigin = "anonymous"; } catch (_) {}
    } else {
      try { this.audio.removeAttribute("crossorigin"); } catch (_) {}
    }
    this.audio.src = finalSrc;
  },

  async playDirectUrl(track, url, reqId) {
    if (this._playRequestId !== reqId || this.currentTrack !== track) return false;
    this.isUsingYt = false;
    YouTubeAudioEngine.stop();
    this.applyHtmlAudioSrc(url);
    this.audio.currentTime = 0;
    try {
      await this.audio.play();
      if (this._playRequestId === reqId && this.currentTrack === track) {
        this._isChangingTrack = false;
        this._consecutiveSkipCount = 0;
        this.setBuffering(false);
        this.updateMediaSession(track, true, false);
        updateUIWithTrack(track, true);
      }
      return true;
    } catch (err) {
      if (err?.name === "AbortError") return true;
      return false;
    }
  },

  async recoverPlayback(track, { isFromYtIframe = false, reqId = this._playRequestId } = {}) {
    if (!track || this._playRequestId !== reqId || this.currentTrack !== track || this._userExplicitlyPaused) {
      return;
    }
    if (!(track._triedYtIds instanceof Set)) {
      track._triedYtIds = new Set();
      const baseVid = extractYouTubeVideoId(track);
      if (baseVid) track._triedYtIds.add(baseVid);
    }

    const isStillCurrent = () => this._playRequestId === reqId && this.currentTrack === track && !this._userExplicitlyPaused;

    // 1. Flip between /api/stream-audio proxy and direct CDN URL on HTML5 <audio> errors
    if (!isFromYtIframe && !track._proxyFlipTried) {
      const curSrc = this.audio?.getAttribute("src") || "";
      if (curSrc.includes("/api/stream-audio") && track.streamUrl && isRealCdnAudioUrl(track.streamUrl) && !track.streamUrl.includes("/api/stream-audio")) {
        track._proxyFlipTried = true;
        console.log("[Recovery 1a] Proxy failed, retrying direct CDN stream...");
        if (await this.playDirectUrl(track, track.streamUrl, reqId)) return;
      } else if (curSrc && !curSrc.includes("/api/stream-audio") && track.streamUrl && isRealCdnAudioUrl(track.streamUrl)) {
        track._proxyFlipTried = true;
        console.log("[Recovery 1b] Direct CDN failed, retrying via /api/stream-audio proxy...");
        const proxied = resolveApiUrl(`/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(track.streamUrl)}`);
        if (await this.playDirectUrl(track, proxied, reqId)) return;
      }
    }
    if (!isStillCurrent()) return;

    // 2. Quran direct CDN recovery
    const isYtTrack = Boolean(
      track.source === "youtube" ||
      track.source === "ytmusic" ||
      (track.url && isYouTubeUrl(track.url)) ||
      (track.query && isYouTubeUrl(track.query)) ||
      (track.proxyStreamUrl && isYouTubeUrl(track.proxyStreamUrl)) ||
      (typeof track.id === "string" && (track.id.startsWith("yt-") || track.id.startsWith("yt_")))
    );
    const isTransTrack = isTranslationOrTafsir(track.title || "") || isTranslationOrTafsir(track.author || "") || isTranslationOrTafsir(track.artist || "") || isTranslationOrTafsir(track.query || "");
    const surahInfo = (!isYtTrack && !isTransTrack && track.source === "quran") ? (resolveSurahInfo(track.title) || resolveSurahInfo(track.query)) : null;
    if (!track._fallbackAttempted && surahInfo) {
      track._fallbackAttempted = true;
      const padNum = String(surahInfo.number).padStart(3, "0");
      const cdn = `https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/${padNum}.mp3`;
      track.streamUrl = cdn;
      if (await this.playDirectUrl(track, cdn, reqId)) return;
    }
    if (!isStillCurrent()) return;

    // 3. Fast JioSaavn + Audius studio recovery (works for secular songs when YouTube/CDN failed)
    const cleanTitle = (track.title || "").replace(/\u00A0/g, " ").replace(/\(.*?\)|\[.*?\]/g, "").replace(/\|.*$/, "").trim();
    const rawArtist = (track.author || track.artist || "").replace(/\u00A0/g, " ").replace(/ - Topic$/i, "").split(/[,&x/]|feat\.|ft\./i)[0].trim();
    const cleanArtist = isGenericMusicUploaderClient(rawArtist) ? "" : rawArtist;
    const cleanQuery = (cleanArtist && !cleanTitle.toLowerCase().includes(cleanArtist.toLowerCase())) ? `${cleanTitle} ${cleanArtist}` : cleanTitle;

    if (!track._saavnRecoveryTried && cleanQuery && !isIslamicTrack(track)) {
      track._saavnRecoveryTried = true;
      try {
        const fallbackUrl = `/api/resolve-track?q=${encodeURIComponent(cleanQuery)}&title=${encodeURIComponent(cleanTitle)}&artist=${encodeURIComponent(cleanArtist)}&filterMode=filterless&channel=${encodeURIComponent(activeSystemChannel)}&forceSaavn=true`;
        const r = await fetch(resolveApiUrl(fallbackUrl), { signal: AbortSignal.timeout(5000) });
        const d = await r.json().catch(() => null);
        if (!isStillCurrent()) return;
        if (d?.success && d.track?.streamUrl && isRealCdnAudioUrl(d.track.streamUrl)) {
          track.streamUrl = d.track.streamUrl;
          track.rawStreamUrl = d.track.streamUrl;
          track.proxyStreamUrl = d.track.proxyStreamUrl;
          if (await this.playDirectUrl(track, d.track.streamUrl, reqId)) return;
        }
      } catch (_) {}
    }
    if (!isStillCurrent()) return;

    // 4. Primary YouTube IFrame player fallback if not yet tried on this track
    const ytId = extractYouTubeVideoId(track);
    if (!isFromYtIframe && ytId && !track._ytIframeTried && window.location?.protocol !== "file:") {
      track._ytIframeTried = true;
      track._triedYtIds.add(ytId);
      this.isUsingYt = true;
      this.clearHtmlAudio();
      YouTubeAudioEngine.loadAndPlay(ytId);
      updateUIWithTrack(track, true);
      this.updateMediaSession(track, true);
      return;
    }

    // 5. Verified-Embeddable Alternate YouTube IDs for the SAME song (beats Error 150/101 label blocks!)
    if ((track._altYtTries || 0) < 2 && cleanTitle && window.location?.protocol !== "file:") {
      track._altYtTries = (track._altYtTries || 0) + 1;
      try {
        const excludeList = [...track._triedYtIds].join(",");
        const altUrl = resolveApiUrl(`/api/ytmusic/alternate-ids?q=${encodeURIComponent(cleanQuery)}&title=${encodeURIComponent(cleanTitle)}&artist=${encodeURIComponent(cleanArtist)}&exclude=${encodeURIComponent(excludeList)}`);
        const res = await fetch(altUrl, { signal: AbortSignal.timeout(5500) });
        const data = await res.json().catch(() => null);
        if (!isStillCurrent()) return;
        const altIds = Array.isArray(data?.videoIds) ? data.videoIds : [];
        const nextVid = altIds.find(id => id && !track._triedYtIds.has(id));
        if (nextVid) {
          console.log(`[Recovery 5] Switching "${track.title}" to alternate embeddable YouTube ID: ${nextVid}`);
          track._triedYtIds.add(nextVid);
          track._ytIframeTried = true;
          this.isUsingYt = true;
          this.clearHtmlAudio();
          YouTubeAudioEngine.loadAndPlay(nextVid);
          updateUIWithTrack(track, true);
          this.updateMediaSession(track, true);
          return;
        }
      } catch (_) {}
    }
    if (!isStillCurrent()) return;

    this.handlePlaybackFailure(track, reqId);
  },

  onError(e) {
    if (this.audio?.error?.code === 1) {
      // MEDIA_ERR_ABORTED (code 1): Track was intentionally interrupted/aborted by a fast skip or new track load.
      return;
    }
    const isFromYtIframe = Boolean(e?.target?.error?.isYtIframe);
    // Guard: Ignore spurious HTML5 <audio> errors (e.g. empty src) while YouTubeAudioEngine is active
    if (!isFromYtIframe && (this.isUsingYt || !this.audio?.getAttribute("src"))) {
      return;
    }
    console.error("Browser audio error:", e);
    if (!this.currentTrack || this._userExplicitlyPaused) {
      this._isChangingTrack = false;
      this.setBuffering(false);
      return;
    }

    const track = this.currentTrack;
    track._errorRetryCount = (track._errorRetryCount || 0) + 1;
    this.recoverPlayback(track, { isFromYtIframe, reqId: this._playRequestId });
  },

  handlePlaybackFailure(track, reqId = this._playRequestId) {
    if (!track || this._playRequestId !== reqId || this.currentTrack !== track || this._userExplicitlyPaused) {
      return;
    }
    this._isChangingTrack = false;
    this.setBuffering(false);
    if (this.queue && this.queue.length > 0 && (this._consecutiveSkipCount || 0) < 3) {
      this._consecutiveSkipCount = (this._consecutiveSkipCount || 0) + 1;
      showToast(`"${track.title}" unavailable right now. Playing next...`);
      setTimeout(() => {
        if (this._playRequestId === reqId && this.currentTrack === track && !this.isPlaying() && !this._isChangingTrack && !this._userExplicitlyPaused) {
          this.next();
        }
      }, 1200);
      return;
    }
    this._consecutiveSkipCount = 0;
    showToast(`Playback unavailable for "${track.title}". Tap Play to retry or pick another song.`);
  },

  reportState() {
    if (!this.audio && !this.isUsingYt) return;
    const targetChannel = activeSystemChannel || (isMobileAppEnvironment ? "app" : "browser");
    const playingNow = this.isUsingYt
      ? Boolean(YouTubeAudioEngine.isPlaying)
      : Boolean(this.audio && !this.audio.paused && !this.audio.ended);
    fetch(resolveApiUrl("/api/action"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetChannel: targetChannel,
        channel: targetChannel,
        action: "report_state",
        position: Math.round(this.getCurrentPositionSec() * 1000),
        duration: Math.round(this.getTrackDurationSec() * 1000),
        isPlaying: playingNow,
        isPaused: !playingNow
      })
    }).catch(() => {});
  }
};
window.BrowserPlayer = BrowserPlayer;
window.AudioEngine = BrowserPlayer;
const AudioEngine = BrowserPlayer;

// ==========================================================================
// SPOTIFY FEATURE 1: TIME-SYNCED KARAOKE LYRICS (LRCLIB + MUSIXMATCH EQUIV)
// ==========================================================================
const LyricsManager = {
  activeLyrics: null,
  activeTrackKey: null,
  isFetching: false,
  userIsScrolling: false,
  scrollResumeTimeout: null,
  currentActiveLineIdx: -1,

  async loadLyricsForTrack(track, force = false) {
    if (!track) return;
    const title = track.title || track.info?.title || "";
    const artist = track.author || track.artist || track.info?.author || "";
    const dur = track.duration || track.info?.duration || 0;
    const trackKey = `${title.toLowerCase()}_${artist.toLowerCase()}`;

    if (!force && this.activeTrackKey === trackKey && this.activeLyrics) {
      this.render();
      return;
    }

    this.activeTrackKey = trackKey;
    this.isFetching = true;
    this.activeLyrics = null;
    this.currentActiveLineIdx = -1;
    this.renderLoading(title, artist, track.artworkUrl);

    try {
      const res = await fetch(`/api/lyrics?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}&duration=${dur}`);
      const data = await res.json();
      if (data.success && data.lyrics) {
        let synced = null;
        if (data.lyrics.syncedLyrics) {
          synced = this.parseLRC(data.lyrics.syncedLyrics);
        }
        this.activeLyrics = {
          synced: synced && synced.length > 0 ? synced : null,
          plain: data.lyrics.plainLyrics || null,
          isQuran: Boolean(data.lyrics.isQuran),
          instrumental: Boolean(data.lyrics.instrumental),
          title: data.lyrics.title || title,
          artist: data.lyrics.artist || artist,
          artworkUrl: track.artworkUrl || "logo.png"
        };
      }
    } catch (e) {
      console.warn("Lyrics fetch note:", e);
    } finally {
      this.isFetching = false;
      this.render();
    }
  },

  parseLRC(lrcText) {
    if (!lrcText || typeof lrcText !== "string") return [];
    const lines = lrcText.split("\n");
    const parsed = [];
    const timeRegex = /\[(\d{2}):(\d{2})\.?(\d{2,3})?\](.*)/;

    for (const raw of lines) {
      const trimmed = raw.trim();
      const match = trimmed.match(timeRegex);
      if (match) {
        const min = parseInt(match[1], 10);
        const sec = parseInt(match[2], 10);
        const msRaw = match[3] || "0";
        const ms = parseInt(msRaw.padEnd(3, "0").slice(0, 3), 10);
        const time = min * 60 + sec + ms / 1000;
        const text = match[4].trim();
        if (text) {
          parsed.push({ time, text });
        }
      }
    }
    return parsed.sort((a, b) => a.time - b.time);
  },

  renderLoading(title, artist, artworkUrl) {
    const artEl = document.getElementById("lyricsTrackArt");
    const titleEl = document.getElementById("lyricsSongTitle");
    const artistEl = document.getElementById("lyricsSongArtist");
    const statusEl = document.getElementById("lyricsStatusBadge");
    const wrap = document.getElementById("lyricsLinesWrapper");

    if (artEl) artEl.src = artworkUrl || "logo.png";
    if (titleEl) titleEl.textContent = title || "Loading...";
    if (artistEl) artistEl.textContent = artist || "";
    if (statusEl) statusEl.textContent = "⏳ Loading Lyrics...";

    if (wrap) {
      wrap.innerHTML = `
        <div class="lyrics-empty-state">
          <div class="lyrics-empty-icon" style="animation: spin 1.5s linear infinite;">🔄</div>
          <div class="lyrics-empty-title">Loading synchronized lyrics...</div>
          <div class="lyrics-empty-sub">Connecting to free open LRCLIB database</div>
        </div>
      `;
    }
  },

  render() {
    const artEl = document.getElementById("lyricsTrackArt");
    const titleEl = document.getElementById("lyricsSongTitle");
    const artistEl = document.getElementById("lyricsSongArtist");
    const statusEl = document.getElementById("lyricsStatusBadge");
    const wrap = document.getElementById("lyricsLinesWrapper");
    const prevActive = document.getElementById("expandedLyricLineActive");
    const prevNext = document.getElementById("expandedLyricLineNext");
    const prevBadge = document.getElementById("expandedLyricsBadge");
    const inlineLyric = document.getElementById("m3eInlineLyricText");

    const track = BrowserPlayer.currentTrack || { title: "No Song Playing", author: "Select a track", artworkUrl: "logo.png" };
    if (artEl) artEl.src = track.artworkUrl || "logo.png";
    if (titleEl) titleEl.textContent = track.title || "No Song Playing";
    if (artistEl) artistEl.textContent = track.author || track.artist || "";

    if (!this.activeLyrics) {
      if (statusEl) statusEl.textContent = "No Lyrics Available";
      if (wrap) {
        wrap.innerHTML = `
          <div class="lyrics-empty-state">
            <div class="lyrics-empty-icon">🎵</div>
            <div class="lyrics-empty-title">No lyrics found for this track</div>
            <div class="lyrics-empty-sub">Enjoy the pure melody! You can still search for other songs.</div>
          </div>
        `;
      }
      if (prevActive) prevActive.textContent = "Lyrics unavailable for this track";
      if (prevNext) prevNext.textContent = "";
      if (inlineLyric) inlineLyric.textContent = "";
      return;
    }

    if (this.activeLyrics.instrumental) {
      if (statusEl) statusEl.textContent = "🎻 Instrumental";
      if (wrap) {
        wrap.innerHTML = `
          <div class="lyrics-empty-state">
            <div class="lyrics-empty-icon">🎻</div>
            <div class="lyrics-empty-title">Instrumental Track</div>
            <div class="lyrics-empty-sub">This song is purely instrumental with no vocal lyrics.</div>
          </div>
        `;
      }
      if (prevActive) prevActive.textContent = "Instrumental Track";
      if (prevNext) prevNext.textContent = "";
      if (inlineLyric) inlineLyric.textContent = "Instrumental";
      return;
    }

    // Time-synced lyrics available!
    if (this.activeLyrics.synced && this.activeLyrics.synced.length > 0) {
      if (statusEl) statusEl.textContent = "🟢 Synced Karaoke";
      if (prevBadge) prevBadge.textContent = "Synced";
      if (wrap) {
        wrap.innerHTML = "";
        this.activeLyrics.synced.forEach((line, idx) => {
          const p = document.createElement("p");
          p.className = "lyric-line";
          p.id = `lyricLine_${idx}`;
          p.dataset.index = idx;
          p.dataset.time = line.time;
          p.textContent = line.text;
          p.addEventListener("click", () => {
            BrowserPlayer.seek(line.time);
            showToast(`Jumped to ${formatTime(line.time * 1000)}`);
          });
          wrap.appendChild(p);
        });
      }
      return;
    }

    // Plain text lyrics fallback
    if (this.activeLyrics.plain) {
      if (statusEl) statusEl.textContent = "📝 Plain Lyrics";
      if (prevBadge) prevBadge.textContent = "Plain";
      if (wrap) {
        wrap.innerHTML = "";
        const lines = this.activeLyrics.plain.split("\n");
        lines.forEach((line, idx) => {
          if (!line.trim()) {
            const spacer = document.createElement("div");
            spacer.style.height = "16px";
            wrap.appendChild(spacer);
            return;
          }
          const p = document.createElement("p");
          p.className = "lyric-line active";
          p.style.fontSize = "1.5rem";
          p.textContent = line.trim();
          wrap.appendChild(p);
        });
      }
      if (prevActive) prevActive.textContent = this.activeLyrics.plain.split("\n")[0] || "";
      if (prevNext) prevNext.textContent = this.activeLyrics.plain.split("\n")[1] || "";
      if (inlineLyric) inlineLyric.textContent = this.activeLyrics.plain.split("\n")[0] || "";
    }
  },

  sync(currentTimeSec) {
    if (!this.activeLyrics || !this.activeLyrics.synced || this.activeLyrics.synced.length === 0) return;
    const synced = this.activeLyrics.synced;

    let activeIdx = -1;
    for (let i = 0; i < synced.length; i++) {
      if (currentTimeSec >= synced[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }

    if (activeIdx === this.currentActiveLineIdx) return;
    this.currentActiveLineIdx = activeIdx;

    // Update lines in full view
    const allLines = document.querySelectorAll(".lyric-line[data-index]");
    allLines.forEach((el) => {
      const lineIdx = parseInt(el.dataset.index, 10);
      if (lineIdx === activeIdx) {
        el.classList.add("active");
        el.classList.remove("passed");
      } else if (lineIdx < activeIdx) {
        el.classList.add("passed");
        el.classList.remove("active");
      } else {
        el.classList.remove("active", "passed");
      }
    });

    // Auto-scroll full view container smoothly
    if (activeIdx >= 0 && !this.userIsScrolling) {
      const activeEl = document.getElementById(`lyricLine_${activeIdx}`);
      const scrollBox = document.getElementById("lyricsScrollBox");
      if (activeEl && scrollBox) {
        const boxRect = scrollBox.getBoundingClientRect();
        const lineRect = activeEl.getBoundingClientRect();
        const offset = (lineRect.top - boxRect.top) - (boxRect.height / 2) + (lineRect.height / 2);
        scrollBox.scrollBy({ top: offset, behavior: "smooth" });
      }
    }

    // Update Expanded Now Playing mini lyrics preview card & M3E inline line
    const prevActive = document.getElementById("expandedLyricLineActive");
    const prevNext = document.getElementById("expandedLyricLineNext");
    const inlineLyric = document.getElementById("m3eInlineLyricText");
    if (activeIdx >= 0 && synced[activeIdx]) {
      if (prevActive) prevActive.textContent = synced[activeIdx].text;
      if (prevNext && synced[activeIdx + 1]) prevNext.textContent = synced[activeIdx + 1].text;
      if (inlineLyric) inlineLyric.textContent = synced[activeIdx].text;
    }
  },

  renderActiveTrackHeader() {
    this.render();
  },

  initScrollListener() {
    const scrollBox = document.getElementById("lyricsScrollBox");
    if (!scrollBox) return;
    scrollBox.addEventListener("wheel", () => {
      this.userIsScrolling = true;
      clearTimeout(this.scrollResumeTimeout);
      this.scrollResumeTimeout = setTimeout(() => {
        this.userIsScrolling = false;
      }, 3500);
    }, { passive: true });
    scrollBox.addEventListener("touchmove", () => {
      this.userIsScrolling = true;
      clearTimeout(this.scrollResumeTimeout);
      this.scrollResumeTimeout = setTimeout(() => {
        this.userIsScrolling = false;
      }, 3500);
    }, { passive: true });
  }
};
window.LyricsManager = LyricsManager;

// ==========================================================================
// SPOTIFY FEATURE 2: 6-BAND GRAPHIC EQUALIZER (WEB AUDIO API DSP)
// ==========================================================================
const EqualizerEngine = {
  audioCtx: null,
  sourceNode: null,
  filters: [],
  analyser: null,
  frequencies: [60, 230, 910, 3000, 8000, 14000],
  filterTypes: ["lowshelf", "peaking", "peaking", "peaking", "peaking", "highshelf"],
  presets: {
    flat: [0, 0, 0, 0, 0, 0],
    bass_boost: [6, 4.5, 1, 0, 0, 0],
    bass_reducer: [-6, -4, 0, 0, 0, 0],
    vocal_booster: [-2, 0, 2.5, 4.5, 3, 1],
    acoustic: [3, 2, 1, 2, 3.5, 3],
    electronic: [5, 3.5, 0, 2, 4, 3.5],
    rock: [4.5, 2.5, -1, 1.5, 3.5, 4],
    hiphop: [6, 4, 1, 2, 1, 2.5],
    pop: [-1, 2, 3, 3.5, 2, 1]
  },
  currentPreset: localStorage.getItem("ahm_eq_preset") || "flat",
  isEnabled: localStorage.getItem("ahm_eq_enabled") === "true", // Default false to prevent Web Audio cross-origin CORS mute
  gains: JSON.parse(localStorage.getItem("ahm_eq_gains") || "[0,0,0,0,0,0]"),
  isInitialized: false,

  init(audioElement) {
    if (!this.isEnabled) return;
    if (this.isInitialized || !audioElement) return;
    try {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtxClass();
      }
      this.resume();

      // Create 6 Biquad Filter nodes in series
      this.filters = this.frequencies.map((freq, i) => {
        const filter = this.audioCtx.createBiquadFilter();
        filter.type = this.filterTypes[i];
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        filter.gain.value = this.isEnabled ? (this.gains[i] || 0) : 0;
        return filter;
      });

      // Create AnalyserNode for Reactive Visualizer Canvas
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.8;

      // Connect HTML5 Audio -> Filter 0 -> Filter 1 -> ... -> Filter 5 -> Analyser -> Destination
      try {
        this.sourceNode = this.audioCtx.createMediaElementSource(audioElement);
      } catch (srcErr) {
        console.warn("createMediaElementSource note:", srcErr.message);
        return;
      }
      let prevNode = this.sourceNode;
      for (const f of this.filters) {
        prevNode.connect(f);
        prevNode = f;
      }
      prevNode.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);

      this.isInitialized = true;
      console.log("🎚️ [Equalizer DSP] Native 6-Band Web Audio Graph connected successfully!");
    } catch (err) {
      console.warn("Equalizer initialization note:", err.message);
    }
  },

  resume() {
    try {
      if (this.audioCtx && this.audioCtx.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
    } catch (_) {}
  },

  setBandGain(bandIdx, gainDb) {
    gainDb = Math.min(Math.max(parseFloat(gainDb) || 0, -12), 12);
    this.gains[bandIdx] = gainDb;
    if (this.filters[bandIdx] && this.isEnabled && this.audioCtx) {
      this.filters[bandIdx].gain.setTargetAtTime(gainDb, this.audioCtx.currentTime, 0.05);
    }
    localStorage.setItem("ahm_eq_gains", JSON.stringify(this.gains));
    const lbl = document.getElementById(`eqVal${bandIdx}`);
    if (lbl) lbl.textContent = `${gainDb > 0 ? "+" : ""}${gainDb}dB`;
  },

  applyPreset(presetKey) {
    const pValues = this.presets[presetKey];
    if (!pValues) return;
    this.currentPreset = presetKey;
    localStorage.setItem("ahm_eq_preset", presetKey);
    this.gains = [...pValues];
    localStorage.setItem("ahm_eq_gains", JSON.stringify(this.gains));

    this.gains.forEach((g, idx) => {
      if (this.filters[idx] && this.isEnabled && this.audioCtx) {
        this.filters[idx].gain.setTargetAtTime(g, this.audioCtx.currentTime, 0.05);
      }
      const slider = document.getElementById(`eqBand${idx}`);
      const lbl = document.getElementById(`eqVal${idx}`);
      if (slider) slider.value = g;
      if (lbl) lbl.textContent = `${g > 0 ? "+" : ""}${g}dB`;
    });

    document.querySelectorAll(".eq-preset-chip").forEach(c => {
      c.classList.toggle("active", c.getAttribute("data-preset") === presetKey);
    });

    showToast(`Equalizer Preset: ${presetKey.replace("_", " ").toUpperCase()}`);
  },

  toggle(enable) {
    this.isEnabled = Boolean(enable);
    localStorage.setItem("ahm_eq_enabled", this.isEnabled ? "true" : "false");
    if (this.isEnabled) {
      if (!this.isInitialized && BrowserPlayer.audio) {
        this.init(BrowserPlayer.audio);
      }
      this.resume();
      this.filters.forEach((f, idx) => {
        const g = this.gains[idx] || 0;
        if (this.audioCtx) f.gain.setTargetAtTime(g, this.audioCtx.currentTime, 0.05);
      });
      showToast("Equalizer: ON (Studio DSP Active)");
    } else {
      // Flat transparent passthrough so volume is never lost
      this.filters.forEach((f) => {
        if (this.audioCtx) f.gain.setTargetAtTime(0, this.audioCtx.currentTime, 0.05);
      });
      showToast("Equalizer: OFF (Direct Flat Audio)");
    }
  }
};
window.EqualizerEngine = EqualizerEngine;

// ==========================================================================
// SPOTIFY FEATURE 3: SLEEP TIMER WITH GENTLE AUDIO ATTENUATION
// ==========================================================================
const SleepTimerEngine = {
  timerId: null,
  updateIntervalId: null,
  targetTimestamp: null,
  durationMinutes: 0,
  isFading: false,
  originalVolume: 1.0,

  start(minutes) {
    this.cancel();
    if (minutes === "track") {
      this.durationMinutes = "track";
      showToast("🌙 Sleep timer set: End of track");
      this.updateUI(true, "End of track");
      return;
    }

    const mins = parseInt(minutes, 10);
    if (!mins || mins <= 0) return;

    this.durationMinutes = mins;
    this.targetTimestamp = Date.now() + (mins * 60 * 1000);
    showToast(`🌙 Sleep timer set for ${mins} minutes`);

    this.updateIntervalId = setInterval(() => {
      const remainingMs = this.targetTimestamp - Date.now();
      if (remainingMs <= 0) {
        this.fire();
      } else {
        const remainingSec = Math.floor(remainingMs / 1000);
        const m = Math.floor(remainingSec / 60);
        const s = remainingSec % 60;
        const timeStr = `${m}:${String(s).padStart(2, "0")}`;
        this.updateUI(true, timeStr);

        // In final 15 seconds: gently fade out audio volume
        if (remainingSec <= 15 && !this.isFading && BrowserPlayer.audio) {
          this.isFading = true;
          this.originalVolume = BrowserPlayer.audio.volume;
          this.startSmoothFadeOut(15);
        }
      }
    }, 1000);

    this.updateUI(true, `${mins}:00`);
  },

  startSmoothFadeOut(seconds) {
    const steps = seconds * 4;
    let stepCount = 0;
    const fadeInterval = setInterval(() => {
      stepCount++;
      if (!BrowserPlayer.audio || stepCount >= steps) {
        clearInterval(fadeInterval);
        return;
      }
      const factor = Math.max(0, 1 - (stepCount / steps));
      BrowserPlayer.audio.volume = this.originalVolume * factor;
    }, 250);
  },

  fire() {
    this.cancel();
    if (BrowserPlayer.audio) {
      BrowserPlayer.audio.pause();
      BrowserPlayer.audio.volume = this.originalVolume;
    }
    this.isFading = false;
    showToast("🌙 Sleep timer expired. Playback paused.");
  },

  checkTrackEnd() {
    if (this.durationMinutes === "track") {
      this.cancel();
      if (BrowserPlayer.audio) BrowserPlayer.audio.pause();
      showToast("🌙 Sleep timer: Reached end of track. Playback paused.");
    }
  },

  cancel() {
    clearInterval(this.updateIntervalId);
    this.updateIntervalId = null;
    this.targetTimestamp = null;
    this.durationMinutes = 0;
    if (this.isFading && BrowserPlayer.audio) {
      BrowserPlayer.audio.volume = this.originalVolume;
    }
    this.isFading = false;
    this.updateUI(false);
  },

  updateUI(isActive, text = "") {
    const badgeBar = document.getElementById("sleepTimerBadge");
    const turnOffBtn = document.getElementById("btnTurnOffSleepTimer");
    const subtitle = document.getElementById("sleepTimerSubtitle");

    if (badgeBar) {
      badgeBar.style.display = isActive ? "inline-block" : "none";
      badgeBar.textContent = text;
    }
    if (turnOffBtn) {
      turnOffBtn.style.display = isActive ? "flex" : "none";
    }
    if (subtitle) {
      subtitle.textContent = isActive ? `Active • Stopping in ${text}` : "Automatically stop playback";
    }

    document.querySelectorAll(".sleep-timer-btn").forEach(btn => {
      const m = btn.getAttribute("data-minutes");
      btn.classList.toggle("active", isActive && String(m) === String(this.durationMinutes));
    });
  }
};
window.SleepTimerEngine = SleepTimerEngine;

// ==========================================================================
// SPOTIFY FEATURE 4: HI-FI AUDIO STREAMING QUALITY SELECTOR
// ==========================================================================
const AudioQualityManager = {
  currentQuality: localStorage.getItem("ahm_audio_quality") || "very_high",

  init() {
    this.apply(this.currentQuality, false);
  },

  set(qualityKey) {
    this.currentQuality = qualityKey;
    localStorage.setItem("ahm_audio_quality", qualityKey);
    this.apply(qualityKey, true);
  },

  apply(qualityKey, notify = true) {
    const pillText = document.getElementById("qualityPillText");
    const labels = {
      very_high: "320k Hi-Fi",
      high: "160k High",
      data_saver: "96k Saver"
    };
    if (pillText) pillText.textContent = labels[qualityKey] || "320k Hi-Fi";

    document.querySelectorAll(".quality-option-card").forEach(c => {
      c.classList.toggle("active", c.getAttribute("data-quality") === qualityKey);
    });

    if (notify) {
      const descriptions = {
        very_high: "Very High (320 kbps Extreme Hi-Fi AAC)",
        high: "High (160 kbps Crisp Audio)",
        data_saver: "Normal (96 kbps Data Saver)"
      };
      showToast(`Audio Quality: ${descriptions[qualityKey] || qualityKey}`);
    }
  }
};
window.AudioQualityManager = AudioQualityManager;

// ==========================================================================
// SPOTIFY FEATURE 5: SPOTIFY CANVAS & LIVE REACTIVE AUDIO VISUALIZER
// ==========================================================================
const ReactiveVisualizerEngine = {
  isRunning: false,
  canvas: null,
  ctx: null,
  animationId: null,

  start() {
    this.canvas = document.getElementById("expandedSpectrumCanvas");
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext("2d");
    if (!this.ctx) return;
    if (this.isRunning) return;

    this.isRunning = true;
    this.loop();
  },

  stop() {
    this.isRunning = false;
    if (this.animationId) cancelAnimationFrame(this.animationId);
    if (this.ctx && this.canvas) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  },

  loop() {
    if (!this.isRunning) return;
    this.animationId = requestAnimationFrame(() => this.loop());

    const canvas = this.canvas;
    const ctx = this.ctx;
    if (!canvas || !ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!BrowserPlayer.isPlaying()) {
      return;
    }

    let dataArray = null;
    let bufferLength = 48;
    if (EqualizerEngine.analyser && EqualizerEngine.isEnabled) {
      bufferLength = EqualizerEngine.analyser.frequencyBinCount;
      dataArray = new Uint8Array(bufferLength);
      EqualizerEngine.analyser.getByteFrequencyData(dataArray);
    }

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const radius = 105;
    const numBars = 48;
    const step = (Math.PI * 2) / numBars;
    const time = Date.now() / 250;

    ctx.save();
    for (let i = 0; i < numBars; i++) {
      let val = 0;
      if (dataArray) {
        const dataIdx = Math.floor((i / numBars) * (bufferLength / 2));
        val = dataArray[dataIdx] || 0;
      } else {
        // Procedural smooth reactive visualizer if Equalizer is off
        val = 70 + Math.sin(time + i * 0.45) * 45 + Math.cos(time * 0.8 + i * 0.3) * 35;
      }
      const barHeight = Math.max((val / 255) * 42, 4);

      const angle = i * step;
      const x1 = centerX + Math.cos(angle) * radius;
      const y1 = centerY + Math.sin(angle) * radius;
      const x2 = centerX + Math.cos(angle) * (radius + barHeight);
      const y2 = centerY + Math.sin(angle) * (radius + barHeight);

      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.35)");
      grad.addColorStop(1, "rgba(226, 232, 240, 0.95)");

      ctx.strokeStyle = grad;
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }
};
window.ReactiveVisualizerEngine = ReactiveVisualizerEngine;

// ==========================================================================
// SYSTEM CHANNELS & ROUTING (Fixed to Local Device Output)
// ==========================================================================
function switchSystemChannel(chanKey = "browser") {
  activeSystemChannel = "browser";
  if (BrowserPlayer.currentTrack) {
    updateUIWithTrack(BrowserPlayer.currentTrack, BrowserPlayer.isPlaying());
  } else if (currentState) {
    updateUI(currentState);
  }
}
window.switchSystemChannel = switchSystemChannel;

// Legacy alias
function setAudioRouting(mode) {
  switchSystemChannel("browser");
}
window.setAudioRouting = setAudioRouting;

// ==========================================================================
// VIEW SWITCHING & COMPREHENSIVE NAVIGATION HISTORY STACK
// ==========================================================================
let currentActiveView = "home";
let viewHistoryStack = ["home"];
let forwardHistoryStack = [];

function updateNavButtonsState() {
  const btnBack = document.getElementById("btnNavBack");
  const btnFwd = document.getElementById("btnNavForward");
  const canGoBack = viewHistoryStack.length > 1 || currentActiveView !== "home";
  const canGoFwd = forwardHistoryStack.length > 0;

  if (btnBack) {
    btnBack.disabled = !canGoBack;
    btnBack.classList.toggle("nav-btn-active", canGoBack);
  }
  if (btnFwd) {
    btnFwd.disabled = !canGoFwd;
    btnFwd.classList.toggle("nav-btn-active", canGoFwd);
  }
}

function switchView(viewName, addToHistory = true, isForward = false) {
  if (!viewName) viewName = "home";

  document.querySelectorAll(".stage-view").forEach(v => v.style.display = "none");
  document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
  document.querySelectorAll(".mobile-nav-item").forEach(n => n.classList.remove("active"));

  if (viewName === "home") {
    const el = document.getElementById("viewHome");
    if (el) el.style.display = "block";
    document.getElementById("navLinkHome")?.classList.add("active");
    document.getElementById("mobileNavHome")?.classList.add("active");
  } else if (viewName === "search") {
    const el = document.getElementById("viewSearch");
    if (el) el.style.display = "block";
    document.getElementById("navLinkSearch")?.classList.add("active");
    document.getElementById("mobileNavSearch")?.classList.add("active");
    const inPageInput = document.getElementById("inPageSearchInput");
    const masterInput = document.getElementById("masterSearchInput");
    if (window.innerWidth <= 900 && inPageInput) {
      inPageInput.value = masterInput?.value || "";
      setTimeout(() => inPageInput.focus(), 80);
    } else {
      masterInput?.focus();
    }
  } else if (viewName === "quran") {
    const el = document.getElementById("viewQuran");
    if (el) el.style.display = "block";
    document.getElementById("navLinkQuran")?.classList.add("active");
    renderAll114Surahs();
  } else if (viewName === "playlist") {
    const el = document.getElementById("viewPlaylist");
    if (el) el.style.display = "block";
  } else if (viewName === "queue") {
    const el = document.getElementById("viewQueue");
    if (el) el.style.display = "block";
    document.getElementById("navLinkQueue")?.classList.add("active");
    document.getElementById("mobileNavQueue")?.classList.add("active");
    renderQueueView();
  } else if (viewName === "library") {
    const el = document.getElementById("viewLibrary");
    if (el) el.style.display = "block";
    document.getElementById("mobileNavLibrary")?.classList.add("active");
    renderLibraryHubView();
  } else if (viewName === "ytmusic") {
    const el = document.getElementById("viewYtMusic");
    if (el) el.style.display = "block";
    document.getElementById("navLinkYtMusic")?.classList.add("active");
    document.getElementById("mobileNavYtMusic")?.classList.add("active");
    renderYtMusicAccountCard();
    loadYtMusicViewTab(YtmClient.activeTab || "home");
  } else if (viewName === "liked") {
    const el = document.getElementById("viewLiked");
    if (el) el.style.display = "block";
    document.getElementById("mobileNavLibrary")?.classList.add("active");
    renderLikedSongsView();
  } else if (viewName === "lyrics") {
    const el = document.getElementById("viewLyrics");
    if (el) el.style.display = "block";
    if (typeof LyricsManager !== "undefined") {
      const cur = isLocalChannel(activeSystemChannel)
        ? BrowserPlayer.currentTrack
        : (currentState?.channels?.[activeSystemChannel]?.current || currentState?.current);
      if (cur) LyricsManager.loadLyricsForTrack(cur);
      else LyricsManager.render();
    }
  }

  // Manage history stack
  if (addToHistory && currentActiveView !== viewName) {
    viewHistoryStack.push(viewName);
    if (!isForward) {
      forwardHistoryStack = [];
    }
    try {
      window.history.pushState({ view: viewName }, "", `#${viewName}`);
    } catch (e) {}
  }

  currentActiveView = viewName;
  updateNavButtonsState();

  // Reset any custom playlist ambient gradient when navigating away from playlist
  const ambientGrad = document.getElementById("stageAmbientGradient");
  if (ambientGrad && viewName !== "playlist") {
    ambientGrad.style.background = "";
  }

  // Scroll to top of main stage
  const mainStage = document.getElementById("spotifyMainStage");
  if (mainStage) mainStage.scrollTop = 0;
}
window.switchView = switchView;

function handleAppBack() {
  // 1. If expanded player is open -> close it
  const overlay = document.getElementById("expandedNowPlayingOverlay");
  if (overlay && overlay.classList.contains("active")) {
    if (typeof closeExpandedPlayer === "function") closeExpandedPlayer();
    else {
      overlay.classList.remove("active");
      overlay.setAttribute("aria-hidden", "true");
      document.body.classList.remove("modal-open");
    }
    return true;
  }

  // 2. If mobile navigation drawer is open -> close it
  const mobileDrawer = document.getElementById("mobileMenuDrawer");
  if (mobileDrawer && mobileDrawer.style.display !== "none" && getComputedStyle(mobileDrawer).display !== "none") {
    mobileDrawer.style.display = "none";
    mobileDrawer.classList.remove("active", "open");
    mobileDrawer.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    document.body.style.overflow = "";
    return true;
  }

  // 3. If any modal overlay is open -> close it cleanly
  const flexModals = [
    "modalUserProfile",
    "modalTuneTaste",
    "modalEqualizer",
    "modalSleepTimer",
    "modalAudioQuality"
  ];
  for (const modalId of flexModals) {
    const m = document.getElementById(modalId);
    if (m && m.style.display !== "none" && getComputedStyle(m).display !== "none") {
      m.style.display = "none";
      document.body.classList.remove("modal-open");
      return true;
    }
  }

  const hiddenClassModals = ["spotifyLinkModal", "youtubeLinkModal"];
  for (const modalId of hiddenClassModals) {
    const m = document.getElementById(modalId);
    if (m && !m.classList.contains("hidden") && getComputedStyle(m).display !== "none") {
      m.classList.add("hidden");
      m.style.display = "none";
      document.body.classList.remove("modal-open");
      return true;
    }
  }

  // 4. If right panel is open -> close it
  const rightPanel = document.getElementById("rightNowPlayingPanel");
  if (rightPanel && rightPanel.style.display !== "none" && getComputedStyle(rightPanel).display !== "none") {
    rightPanel.style.display = "none";
    document.getElementById("spotifyAppRoot")?.classList.remove("has-right-panel");
    return true;
  }

  // 5. If in a sub-view (playlist, search, quran, queue, liked, lyrics) -> go back to previous view
  if (viewHistoryStack.length > 1) {
    const popped = viewHistoryStack.pop();
    if (popped && popped !== currentActiveView) {
      forwardHistoryStack.push(popped);
    } else if (currentActiveView) {
      forwardHistoryStack.push(currentActiveView);
    }
    const prevView = viewHistoryStack[viewHistoryStack.length - 1] || "home";
    switchView(prevView, false);
    return true;
  } else if (currentActiveView !== "home") {
    forwardHistoryStack.push(currentActiveView);
    viewHistoryStack = ["home"];
    switchView("home", false);
    return true;
  }

  // 6. At home root with nothing open -> allow double-back exit toast in Android
  return false;
}
window.handleAppBack = handleAppBack;

function navigateAppBack() {
  handleAppBack();
}
window.navigateAppBack = navigateAppBack;

function navigateAppForward() {
  if (forwardHistoryStack.length > 0) {
    const nextView = forwardHistoryStack.pop();
    switchView(nextView, true, true);
  }
}
window.navigateAppForward = navigateAppForward;

// Listen to browser / Android popstate navigation
window.addEventListener("popstate", (e) => {
  if (e.state && e.state.view) {
    switchView(e.state.view, false);
  } else {
    handleAppBack();
  }
});

// Listen to Capacitor native Android back button event if available
if (window.Capacitor?.Plugins?.App) {
  try {
    window.Capacitor.Plugins.App.addListener("backButton", () => {
      window.handleAppBack();
    });
  } catch (e) {}
}

// ==========================================================================
// PLAYLIST VIEW & RENDERING
// ==========================================================================
// Universal Playlist Object Resolver: Handles String IDs, Reference Objects, Quick Tiles, and Full Playlists
function resolvePlaylistObject(playlistOrId) {
  if (!playlistOrId) return null;

  // 1. If string ID
  if (typeof playlistOrId === "string") {
    const id = playlistOrId.trim();
    // Check Spotify trending playlists
    let pl = (window.spotifyDailyTrending?.playlists || []).find(p => p.id === id);
    if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) return pl;

    // Check user daily mixes
    pl = (window.userDailyRecommendations?.dailyMixes || []).find(p => p.id === id);
    if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) return pl;

    // Check curated Indian playlists
    pl = SPOTIFY_INDIAN_PLAYLISTS.find(p => p.id === id);
    if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) return pl;

    // Check custom playlists
    pl = (customPlaylists || []).find(p => p.id === id);
    if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) return pl;

    // Check hero quick tiles by ID
    const tile = (window.userDailyRecommendations?.quickTiles || []).find(t => t.id === id);
    if (tile) return resolvePlaylistObject(tile);

    return pl || null;
  }

  // 2. If object
  if (typeof playlistOrId === "object") {
    // A. Direct playlistObj property (common in quick tiles)
    if (playlistOrId.playlistObj) {
      const resolved = resolvePlaylistObject(playlistOrId.playlistObj);
      if (resolved && Array.isArray(resolved.tracks) && resolved.tracks.length > 0) return resolved;
    }

    // B. Direct playlistId reference
    if (playlistOrId.playlistId) {
      const resolved = resolvePlaylistObject(playlistOrId.playlistId);
      if (resolved && Array.isArray(resolved.tracks) && resolved.tracks.length > 0) return resolved;
    }

    // C. Already has valid tracks array
    if (Array.isArray(playlistOrId.tracks) && playlistOrId.tracks.length > 0) {
      return playlistOrId;
    }

    // D. If it has an id, attempt lookup
    if (playlistOrId.id) {
      let pl = (window.spotifyDailyTrending?.playlists || []).find(p => p.id === playlistOrId.id);
      if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) return pl;

      pl = (window.userDailyRecommendations?.dailyMixes || []).find(p => p.id === playlistOrId.id);
      if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) return pl;

      pl = SPOTIFY_INDIAN_PLAYLISTS.find(p => p.id === playlistOrId.id);
      if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) return pl;

      pl = (customPlaylists || []).find(p => p.id === playlistOrId.id);
      if (pl && Array.isArray(pl.tracks) && pl.tracks.length > 0) return pl;
    }

    // E. If it's a special playlist tile (e.g., liked songs)
    if (playlistOrId.isLiked) {
      const likedList = (window.userTasteProfile?.likedSongs || []);
      return {
        id: "liked-songs",
        name: "Liked Songs",
        desc: "Your favorite saved tracks",
        badge: "Favorites",
        coverUrl: playlistOrId.coverUrl || "covers/bollywood_butter.jpg",
        isLiked: true,
        tracks: likedList.map(t => ({
          title: t.title,
          artist: t.artist || t.author || "Artist",
          duration: t.duration || "03:30",
          query: t.query || `${t.title} ${t.artist || t.author || ""}`.trim(),
          artworkUrl: t.artworkUrl || "logo.png",
          streamUrl: t.streamUrl || null
        }))
      };
    }
  }

  return playlistOrId;
}
window.resolvePlaylistObject = resolvePlaylistObject;

function openPlaylist(playlistOrId) {
  let pl = resolvePlaylistObject(playlistOrId);
  if (!pl) return;
  currentActivePlaylist = pl;

  // Set Hero Elements
  const heroCover = document.getElementById("playlistHeroCover");
  const heroTitle = document.getElementById("playlistHeroTitle");
  const heroDesc = document.getElementById("playlistHeroDesc");
  const heroAuthor = document.getElementById("playlistHeroAuthor");
  const heroCount = document.getElementById("playlistHeroTracksCount");
  const ambientGrad = document.getElementById("stageAmbientGradient");

  if (heroTitle) heroTitle.textContent = pl.name || pl.title || "Playlist";
  if (heroDesc) heroDesc.textContent = pl.desc || pl.description || "";
  if (heroAuthor) heroAuthor.textContent = pl.author || "Spotify Official";
  const songCount = pl.tracks ? pl.tracks.length : (pl.trackCount || pl.tracksCount || 0);
  if (heroCount) heroCount.textContent = `${songCount} songs • ${pl.badge || "Playlist"}`;
  if (heroCover) {
    heroCover.src = pl.coverUrl || pl.artworkUrl || "logo.png";
  }

  if (ambientGrad) {
    ambientGrad.style.background = pl.gradient || "linear-gradient(180deg, var(--bg-hover) 0%, transparent 100%)";
  }

  // Render Track rows in Songs Table
  const tableBody = document.getElementById("playlistSongsTableBody");
  if (tableBody) {
    tableBody.innerHTML = "";
    const tracksList = pl.tracks || [];
    if (tracksList.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding: 32px; color: var(--text-subdued);">No tracks available in this playlist.</td></tr>`;
    } else {
      tracksList.forEach((t, idx) => {
        const tr = document.createElement("tr");
        tr.className = "song-row";
        tr.innerHTML = `
          <td class="td-num">
            <span class="row-index">${idx + 1}</span>
            <span class="row-play-btn" title="Play Now">▶</span>
          </td>
          <td>
            <div class="song-info-cell">
              <div class="song-title-group">
                <span class="song-title">${escapeHtml(t.title)}</span>
                <span class="song-artist">${escapeHtml(t.artist || t.author || "Artist")}</span>
              </div>
            </div>
          </td>
          <td class="song-album-cell">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
              <span>${escapeHtml(pl.name || pl.title || "")}</span>
              <div style="display: flex; gap: 6px;">
                <button class="btn-play-now-mini btn-row-play-now" title="Play immediately"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> <span>Play</span></button>
                <button class="btn-queue-mini btn-row-enqueue" title="Add to queue"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg></button>
              </div>
            </div>
          </td>
          <td class="song-time-cell">${escapeHtml(t.duration ? (typeof t.duration === "number" ? formatTime(t.duration) : t.duration) : "3:30")}</td>
        `;

        const trackQuery = t.query || `${t.title} ${t.artist || t.author || ""}`.trim();
        tr.querySelector(".btn-row-play-now")?.addEventListener("click", (e) => {
          e.stopPropagation();
          if (isLocalChannel(activeSystemChannel)) {
            BrowserPlayer.playPlaylistAtIndex(pl, idx);
          } else {
            dispatchPlayNow(trackQuery, "filterless");
          }
        });
        tr.querySelector(".btn-row-enqueue")?.addEventListener("click", (e) => {
          e.stopPropagation();
          dispatchEnqueue(trackQuery, "filterless");
        });
        tr.addEventListener("click", () => {
          if (isLocalChannel(activeSystemChannel)) {
            BrowserPlayer.playPlaylistAtIndex(pl, idx);
          } else {
            dispatchPlayNow(trackQuery, "filterless");
          }
        });

        tableBody.appendChild(tr);
      });
    }
  }

  if (typeof updatePlayPauseIcons === "function") {
    updatePlayPauseIcons(BrowserPlayer.isPlaying());
  }

  switchView("playlist");
}
window.openPlaylist = openPlaylist;

// Import and Play any Spotify Link (Playlist, Album, Track)
async function importAndPlaySpotifyLink(url, target = activeSystemChannel) {
  const cleanUrl = (url || "").trim();
  if (!cleanUrl) return;

  // Auto-detect YouTube links: seamlessly route to playYouTubeLink instead of throwing error!
  if (isYouTubeUrl(cleanUrl) || extractYouTubePlaylistId(cleanUrl)) {
    return playYouTubeLink(cleanUrl, true, target);
  }

  showToast("Resolving Spotify playlist tracks from link...");

  try {
    const res = await fetch(`/api/spotify-playlist?url=${encodeURIComponent(cleanUrl)}`);
    if (!res.ok) {
      let errText = "Could not load Spotify playlist";
      try {
        const errJson = await res.json();
        errText = errJson.error || errText;
      } catch(e) {}
      showToast(errText);
      return;
    }
    const data = await res.json();
    if (!data.success || !data.playlist) {
      showToast(data.error || "Could not load Spotify playlist");
      return;
    }

    const pl = data.playlist;
    const playlistId = `spotify-${Date.now()}`;
    const customPl = {
      id: playlistId,
      genre: "spotify-imported",
      badge: "Spotify Imported",
      emblem: "",
      name: pl.title || "Imported Spotify Playlist",
      desc: pl.description || `Imported Spotify ${pl.type} • ${pl.artist}`,
      author: pl.artist || "Spotify Curated",
      gradient: "linear-gradient(145deg, #1C2028 0%, #0D0F14 100%)",
      tracksCount: pl.trackCount,
      coverUrl: pl.image,
      tags: ["Spotify", pl.type, pl.artist],
      tracks: pl.tracks.map((t, idx) => {
        const rawT = (t.title || "").replace(/\u00A0/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").trim();
        const rawA = (t.artist || pl.artist || "Artist").replace(/\u00A0/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").trim();
        const primaryA = rawA.split(/[,&x/]|feat\.|ft\./i)[0].trim();
        const cleanT = rawT.replace(/\(.*?\)|\[.*?\]/g, "").trim();
        const safeQuery = (t.query || (primaryA ? `${cleanT} ${primaryA}` : `${cleanT} ${rawA}`)).trim();
        const rawUrl = t.url || null;
        const safeUrl = (rawUrl && !rawUrl.includes("/playlist/") && !rawUrl.includes(":playlist:")) ? rawUrl : null;
        return {
          id: t.id || `sp-${idx + 1}-${Date.now()}`,
          title: rawT,
          artist: rawA,
          author: rawA,
          duration: typeof t.duration === "number" ? formatTime(t.duration) : (t.duration || "3:30"),
          durationMs: typeof t.duration === "number" ? t.duration : parseDurationMs(t.duration),
          query: safeQuery,
          url: safeUrl,
          previewUrl: t.previewUrl || null,
          artworkUrl: t.artworkUrl || pl.image || "logo.png",
          source: "spotify"
        };
      })
    };

    customPlaylists.unshift(customPl);
    try {
      localStorage.setItem("imported_spotify_playlists", JSON.stringify(customPlaylists.slice(0, 15)));
    } catch(e) {}

    renderSidebarLibrary("playlists");
    openPlaylist(customPl);

    showToast(`Loaded Spotify Playlist: ${pl.title} (${pl.trackCount} tracks)!`);

    let startIdx = 0;
    const indexMatch = cleanUrl.match(/[?&]index=(\d+)/i);
    if (indexMatch && indexMatch[1]) {
      const parsedIdx = parseInt(indexMatch[1], 10) - 1;
      if (parsedIdx >= 0 && parsedIdx < customPl.tracks.length) {
        startIdx = parsedIdx;
      }
    }
    const trackMatch = cleanUrl.match(/\/track\/([a-zA-Z0-9]+)/i) || cleanUrl.match(/spotify:track:([a-zA-Z0-9]+)/i);
    if (trackMatch && trackMatch[1]) {
      const tId = trackMatch[1];
      const matchedIdx = customPl.tracks.findIndex(t => (t.url && t.url.includes(tId)) || (t.id && t.id.includes(tId)));
      if (matchedIdx >= 0) startIdx = matchedIdx;
    }

    if (target === "browser" || target === "all") {
      BrowserPlayer.playPlaylistAtIndex(customPl, startIdx, true);
    }
    if (target === "bot" || target === "all") {
      sendAction("play_now", cleanUrl, { targetChannel: "bot", immediate: true });
    }
  } catch (err) {
    console.error("Spotify link import error:", err);
    showToast("Network error importing Spotify playlist");
  }
}
window.importAndPlaySpotifyLink = importAndPlaySpotifyLink;

// ==========================================================================
// YOUTUBE TRACK & PLAYLIST LINK STREAM RESOLVER & PLAYER
// ==========================================================================
async function playYouTubeLink(url, immediate = true, target = activeSystemChannel) {
  const cleanUrl = (url || "").trim();
  if (!cleanUrl) return;

  // Auto-detect Spotify links: seamlessly route to importAndPlaySpotifyLink!
  if (isSpotifyUrl(cleanUrl)) {
    return importAndPlaySpotifyLink(cleanUrl, target);
  }

  // If playing through bot only
  if (target === "bot") {
    sendAction(immediate ? "play_now" : "play_query", cleanUrl, { targetChannel: "bot", immediate });
    showToast("Sent YouTube link to Discord Bot!");
    return;
  }

  const isLocalPlayer = target === "browser" || target === "app" || target === "all";

  // Check if URL is or contains a YouTube playlist
  const ytPlaylistId = extractYouTubePlaylistId(cleanUrl);
  if (ytPlaylistId) {
    showToast("Fetching YouTube playlist tracks...");
    try {
      const res = await fetch(resolveApiUrl(`/api/youtube-playlist?url=${encodeURIComponent(cleanUrl)}`));
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.playlist && Array.isArray(data.playlist.tracks) && data.playlist.tracks.length > 0) {
          const pl = data.playlist;
          const playlistId = `yt-${pl.id || ytPlaylistId || Date.now()}`;
          const customPl = {
            id: playlistId,
            genre: "youtube-imported",
            badge: "YouTube Playlist",
            emblem: "",
            name: pl.title || pl.name || "YouTube Playlist",
            desc: `YouTube Playlist • ${pl.uploader || "YouTube"} • ${pl.tracks.length} tracks`,
            author: pl.uploader || "YouTube",
            gradient: "linear-gradient(135deg, #ff0000 0%, #282828 100%)",
            tracksCount: pl.tracks.length,
            coverUrl: pl.coverUrl || pl.artworkUrl || (pl.tracks[0] && pl.tracks[0].artworkUrl) || "logo.png",
            tags: ["YouTube", "Playlist"],
            tracks: pl.tracks.map((t, idx) => {
              const rawT = (t.title || `Track ${idx + 1}`).replace(/\u00A0/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").trim();
              const rawA = (t.artist || t.author || t.uploader || pl.uploader || "YouTube").replace(/\u00A0/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").trim();
              const videoId = (t.id && !t.id.startsWith("yt_")) ? t.id : (t.url ? (t.url.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) || t.url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i) || [])[1] : null);
              const trackUrl = videoId ? `https://www.youtube.com/watch?v=${videoId}` : (t.url && !t.url.includes("playlist?list=") ? t.url.split("&list=")[0].split("?list=")[0] : null);
              const trackQuery = trackUrl || `${rawT} ${rawA}`.trim();
              const durMs = t.durationMs || (typeof t.duration === "number" ? (t.duration > 1000 ? t.duration : t.duration * 1000) : parseDurationMs(t.duration));
              const ytThumb = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
              const individualArt = (t.artworkUrl && t.artworkUrl !== pl.coverUrl && t.artworkUrl !== "logo.png")
                ? t.artworkUrl
                : (ytThumb || t.artworkUrl || "logo.png");
              return {
                id: videoId ? `yt-${videoId}` : `yt-${idx}-${Date.now()}`,
                title: rawT,
                artist: rawA,
                author: rawA,
                duration: durMs,
                durationMs: durMs,
                query: trackQuery,
                url: trackUrl,
                streamUrl: t.streamUrl || null,
                rawStreamUrl: t.rawStreamUrl || null,
                proxyStreamUrl: t.proxyStreamUrl || (trackUrl ? `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(trackUrl)}` : null),
                source: "youtube",
                artworkUrl: individualArt,
                filterMode: t.filterMode || (isIslamicText(rawT) ? "strict" : "filterless")
              };
            })
          };

          if (typeof customPlaylists !== "undefined" && Array.isArray(customPlaylists)) {
            customPlaylists.unshift(customPl);
            try {
              localStorage.setItem("imported_youtube_playlists", JSON.stringify(customPlaylists.slice(0, 15)));
            } catch(e) {}
          }

          if (typeof renderSidebarLibrary === "function") renderSidebarLibrary("playlists");
          if (typeof openPlaylist === "function") openPlaylist(customPl);
          showToast(`Loaded YouTube Playlist: ${customPl.name} (${customPl.tracks.length} tracks)!`);

          if (isLocalPlayer) {
            // Check if URL has a specific video v= ID or index= to start from that index
            let startIdx = 0;
            const indexMatch = cleanUrl.match(/[?&]index=(\d+)/i);
            if (indexMatch && indexMatch[1]) {
              const parsedIdx = parseInt(indexMatch[1], 10) - 1;
              if (parsedIdx >= 0 && parsedIdx < customPl.tracks.length) {
                startIdx = parsedIdx;
              }
            }
            const vMatch = cleanUrl.match(/[?&]v=([a-zA-Z0-9_-]+)/i);
            if (vMatch && vMatch[1]) {
              const matchedIdx = customPl.tracks.findIndex(t => t.id === `yt-${vMatch[1]}` || (t.url && t.url.includes(vMatch[1])));
              if (matchedIdx >= 0) {
                startIdx = matchedIdx;
              } else {
                const videoTrack = {
                  id: `yt-${vMatch[1]}`,
                  title: "Loading Track...",
                  artist: customPl.author || "YouTube",
                  author: customPl.author || "YouTube",
                  duration: 180000,
                  durationMs: 180000,
                  query: `https://www.youtube.com/watch?v=${vMatch[1]}`,
                  url: `https://www.youtube.com/watch?v=${vMatch[1]}`,
                  source: "youtube",
                  artworkUrl: `https://i.ytimg.com/vi/${vMatch[1]}/hqdefault.jpg`,
                  filterMode: "filterless"
                };
                customPl.tracks.unshift(videoTrack);
                startIdx = 0;
              }
            }

            if (immediate) {
              BrowserPlayer.playPlaylistAtIndex(customPl, startIdx, true);
            } else {
              const previousQueue = Array.isArray(BrowserPlayer.queue) ? BrowserPlayer.queue.filter(t => !t.isRadio) : [];
              BrowserPlayer.queue = [...previousQueue, ...customPl.tracks];
              renderQueueView();
              renderSidebarLibrary("queue");
              if (typeof saveUserQueue === "function") saveUserQueue();
              showToast(`Queued ${customPl.tracks.length} YouTube tracks`);
            }
          }

          if (target === "all") {
            sendAction(immediate ? "play_now" : "play_query", cleanUrl, { targetChannel: "bot", immediate });
          }
          return;
        }
      }
    } catch (e) {
      console.warn("Direct /api/youtube-playlist resolution fallback:", e);
    }
  }

  showToast("Resolving YouTube audio stream...");

  try {
    const shouldSet = immediate ? "true" : "false";
    const res = await fetch(resolveApiUrl(`/api/resolve-track?q=${encodeURIComponent(cleanUrl)}&channel=${encodeURIComponent(target)}&set=${shouldSet}`));
    if (!res.ok) {
      let errText = "Could not resolve YouTube stream";
      try {
        const errJson = await res.json();
        errText = errJson.error || errText;
      } catch(e) {}
      showToast(errText);
      return;
    }

    const data = await res.json();
    if (!data.success || !data.track) {
      showToast(data.error || "Could not resolve YouTube audio stream");
      return;
    }

    const track = {
      id: data.track.id || `yt-${Date.now()}`,
      title: data.track.title || "YouTube Audio",
      author: data.track.author || data.track.artist || "YouTube",
      artworkUrl: data.track.artworkUrl || "logo.png",
      duration: data.track.duration || 180,
      streamUrl: data.track.streamUrl || null,
      rawStreamUrl: data.track.rawStreamUrl || data.track.streamUrl || null,
      proxyStreamUrl: data.track.proxyStreamUrl || `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(cleanUrl)}`,
      source: "youtube",
      filterMode: data.track.filterMode || (isIslamicText(data.track.title) ? "strict" : "filterless"),
      uri: cleanUrl,
      url: cleanUrl,
      isRadio: false
    };

    if (data.playlist && Array.isArray(data.playlist.tracks) && data.playlist.tracks.length > 1) {
      const plTracks = data.playlist.tracks;
      showToast(`Loaded YouTube Playlist: ${data.playlist.name || "YouTube Playlist"} (${plTracks.length} tracks)!`);
      if (isLocalPlayer) {
        const customPl = {
          id: `yt-${data.playlist.id || Date.now()}`,
          name: data.playlist.name || data.playlist.title || "YouTube Playlist",
          desc: `YouTube Playlist • ${plTracks.length} tracks`,
          author: data.playlist.uploader || "YouTube",
          gradient: "linear-gradient(135deg, #ff0000 0%, #282828 100%)",
          tracksCount: plTracks.length,
          coverUrl: data.playlist.coverUrl || track.artworkUrl || "logo.png",
          tracks: plTracks.map((pt, idx) => {
            const ptId = (pt.id && !pt.id.startsWith("yt_")) ? pt.id : (pt.url ? (pt.url.match(/[?&]v=([a-zA-Z0-9_-]{11})/i) || pt.url.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i) || [])[1] : null);
            const ptUrl = ptId ? `https://www.youtube.com/watch?v=${ptId}` : (pt.url && !pt.url.includes("playlist?list=") ? pt.url.split("&list=")[0].split("?list=")[0] : null);
            const ptQuery = ptUrl || `${pt.title} ${pt.artist || pt.uploader || ""}`.trim();
            const ytThumb = ptId ? `https://i.ytimg.com/vi/${ptId}/hqdefault.jpg` : null;
            const ptArt = (pt.artworkUrl && pt.artworkUrl !== data.playlist.coverUrl && pt.artworkUrl !== "logo.png")
              ? pt.artworkUrl
              : (ytThumb || pt.artworkUrl || "logo.png");
            const ptDuration = pt.duration || pt.durationMs || 180;
            return {
              id: ptId ? `yt-${ptId}` : `yt-${idx}-${Date.now()}`,
              title: pt.title,
              author: pt.artist || pt.uploader || "YouTube",
              artist: pt.artist || pt.uploader || "YouTube",
              duration: ptDuration,
              durationMs: pt.durationMs || (ptDuration > 1000 ? ptDuration : ptDuration * 1000),
              query: ptQuery,
              url: ptUrl,
              streamUrl: pt.streamUrl || null,
              rawStreamUrl: pt.rawStreamUrl || null,
              proxyStreamUrl: pt.proxyStreamUrl || (ptUrl ? `/api/stream-audio?channel=${encodeURIComponent(activeSystemChannel)}&url=${encodeURIComponent(ptUrl)}` : null),
              source: "youtube",
              filterMode: pt.filterMode || (isIslamicText(pt.title) ? "strict" : "filterless"),
              artworkUrl: ptArt,
              isRadio: false
            };
          })
        };

        if (immediate) {
          BrowserPlayer.playPlaylistAtIndex(customPl, data.startIndex || 0, true);
        } else {
          const previousQueue = Array.isArray(BrowserPlayer.queue) ? BrowserPlayer.queue.filter(t => !t.isRadio) : [];
          BrowserPlayer.queue = [...previousQueue, ...customPl.tracks];
          showToast(`Queued ${plTracks.length} YouTube tracks`);
          renderQueueView();
          renderSidebarLibrary("queue");
          if (typeof saveUserQueue === "function") saveUserQueue();
        }
      }
    } else {
      if (isLocalPlayer) {
        if (immediate) {
          BrowserPlayer.playNow(track);
          showToast(`Playing YouTube: ${track.title}`);
        } else {
          BrowserPlayer.enqueue(track);
          showToast(`Queued YouTube: ${track.title}`);
        }
      }
    }

    if (target === "all") {
      sendAction(immediate ? "play_now" : "play_query", cleanUrl, { targetChannel: "bot", immediate });
    }
  } catch (err) {
    console.error("YouTube playback error:", err);
    showToast("Error resolving YouTube link");
  }
}
window.playYouTubeLink = playYouTubeLink;
if (typeof BrowserPlayer !== "undefined") {
  BrowserPlayer.playYouTubeLink = playYouTubeLink;
}


// ==========================================================================
// INDIVIDUAL USER TASTE PATTERN ENGINE & DAILY RECOMMENDATIONS (WEB & MOBILE)
// ==========================================================================
let userDailyRecommendations = {
  date: "",
  mixes: [],
  quickTiles: [],
  becauseYouLove: null
};
let userTasteProfile = null;
let lastLoadedRecommendationDate = "";
window.userDailyRecommendations = userDailyRecommendations;
window.userTasteProfile = userTasteProfile;

// Record real-time listening events to calibrate user's individual taste pattern
async function recordTrackTaste(track, eventType = "play") {
  if (!track || !track.title) return;
  const token = localStorage.getItem("ahm_session_token");
  
  // Track in local memory cache for guest fallback
  try {
    const raw = localStorage.getItem("ahm_guest_taste_events");
    const arr = raw ? JSON.parse(raw) : [];
    arr.unshift({ track: { title: track.title, artist: track.artist, genre: track.genre }, eventType, time: Date.now() });
    if (arr.length > 50) arr.length = 50;
    localStorage.setItem("ahm_guest_taste_events", JSON.stringify(arr));
  } catch (e) {}

  if (!token) return;
  try {
    await fetch(resolveApiUrl("/api/user/taste/record"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ track, eventType })
    });
  } catch (e) {
    // Non-blocking background telemetry
  }
}
window.recordTrackTaste = recordTrackTaste;

// Load Today's Daily Recommendations (Refreshed everyday & tailored to individual customer)
async function loadDailyRecommendations(forceRefresh = false) {
  const syncBtn = document.getElementById("btnRefreshDailyTaste");
  if (syncBtn && forceRefresh) syncBtn.classList.add("spinning");

  try {
    const token = localStorage.getItem("ahm_session_token");
    const headers = token ? { "Authorization": `Bearer ${token}` } : {};
    const url = forceRefresh ? "/api/user/daily-recommendations?refresh=true" : "/api/user/daily-recommendations";
    const res = await fetch(url, { headers });
    const data = await res.json();

    if (data.success && data.recommendations) {
      userDailyRecommendations = data.recommendations;
      window.userDailyRecommendations = data.recommendations;
      lastLoadedRecommendationDate = data.recommendations.todayDate || data.recommendations.date || new Date().toISOString().slice(0, 10);
      if (data.tasteProfile) {
        userTasteProfile = data.tasteProfile;
        window.userTasteProfile = data.tasteProfile;
      }
      renderPersonalizedHomepage();
      if (forceRefresh) {
        showToast("Refreshed today's personalized taste mixes!");
      }
    }
  } catch (err) {
    console.warn("Could not load daily recommendations:", err);
  } finally {
    if (syncBtn) syncBtn.classList.remove("spinning");
  }
}
window.loadDailyRecommendations = loadDailyRecommendations;

// Master renderer for all personalized home sections
function renderPersonalizedHomepage() {
  renderDailyTasteBanner();
  renderHeroGrid();
  renderDailyTasteMixes();
  renderBecauseYouLove();
  updateSidebarTasteCard();
}

// 1. Personalized Daily Taste Banner
function renderDailyTasteBanner() {
  const badge = document.getElementById("tasteBannerBadge");
  const heading = document.getElementById("tasteBannerHeading");
  const sub = document.getElementById("tasteBannerSub");
  const authText = document.getElementById("btnBannerAuthText");

  const todayStr = userDailyRecommendations.todayDate || userDailyRecommendations.date || new Date().toLocaleDateString([], { month: "short", day: "numeric" });
  if (badge) {
    badge.textContent = `DAILY TASTE ENGINE • UPDATED TODAY (${todayStr})`;
  }

  const topG = (userTasteProfile?.topGenres || []).map(g => g.genre);
  const genreSummary = topG.length > 0 ? topG.slice(0, 3).join(", ") : "Bollywood, Romantic & Sufi";

  if (currentUser && currentUser.type !== "guest") {
    if (heading) heading.textContent = `Made For You, ${currentUser.displayName || currentUser.username}`;
    if (sub) sub.textContent = `Curated for ${todayStr} from your listening taste in ${genreSummary}`;
    if (authText) authText.textContent = "Preferences";
  } else {
    if (heading) heading.textContent = "Made For You • Daily Mixes";
    if (sub) sub.textContent = `Curated for ${todayStr} in ${genreSummary} • Instant Guest Sync`;
    if (authText) authText.textContent = "Preferences";
  }
}

// 2. Render 2x4 Quick Access Hero Grid (Personalized & updated everyday)
function renderHeroGrid() {
  const grid = document.getElementById("heroQuickGrid");
  if (!grid) return;
  grid.innerHTML = "";

  // Prioritize personalized tiles generated from customer's taste profile
  const tiles = (userDailyRecommendations.quickTiles && userDailyRecommendations.quickTiles.length === 8)
    ? userDailyRecommendations.quickTiles
    : [
        SPOTIFY_INDIAN_PLAYLISTS[0],
        SPOTIFY_INDIAN_PLAYLISTS[1],
        SPOTIFY_INDIAN_PLAYLISTS[2],
        SPOTIFY_INDIAN_PLAYLISTS[3],
        SPOTIFY_INDIAN_PLAYLISTS[4],
        SPOTIFY_INDIAN_PLAYLISTS[5],
        { id: "surah-55", name: "Surah Ar-Rahman", desc: "Mishary Alafasy", isSurah: 55, gradient: "linear-gradient(145deg, #1C2028 0%, #101217 100%)", emblem: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.9"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>' },
        SPOTIFY_INDIAN_PLAYLISTS[6]
      ];

  tiles.forEach(item => {
    const tile = document.createElement("div");
    tile.className = "hero-quick-card";
    const thumbContent = item.coverUrl
      ? `<img class="hero-quick-art" src="${escapeHtml(item.coverUrl)}" alt="${escapeHtml(item.name)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"><div class="hero-quick-art" style="display:none; align-items:center; justify-content:center; background: var(--bg-card-elevated); color: var(--text-primary); border: 1px solid var(--border-subtle);">${item.emblem || DEFAULT_MUSIC_ICON}</div>`
      : `<div class="hero-quick-art" style="display:flex; align-items:center; justify-content:center; background: var(--bg-card-elevated); color: var(--text-primary); border: 1px solid var(--border-subtle);">${item.emblem || DEFAULT_MUSIC_ICON}</div>`;

    tile.innerHTML = `
      ${thumbContent}
      <span class="hero-quick-title">${escapeHtml(item.name)}</span>
      <button class="hero-quick-play" title="Play ${escapeHtml(item.name)}">
        <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
      </button>
    `;

    const playBtn = tile.querySelector(".hero-quick-play");
    if (playBtn) {
      playBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (item.isSurah) {
          dispatchPlaySurah(item.isSurah);
        } else if (item.isLiked) {
          playAllLikedSongs();
        } else if (item.query) {
          dispatchPlayNow(item.query, "filterless");
        } else {
          dispatchPlayPlaylist(item);
        }
      });
    }

    tile.addEventListener("click", () => {
      if (item.isSurah) {
        dispatchPlaySurah(item.isSurah);
      } else if (item.isLiked) {
        switchView("liked");
      } else if (item.query) {
        dispatchPlayNow(item.query, "filterless");
      } else {
        openPlaylist(item);
      }
    });

    grid.appendChild(tile);
  });
}

// 3. Render Made For You • Daily Mixes Shelf
function renderDailyTasteMixes() {
  const grid = document.getElementById("gridDailyTasteMixes");
  if (!grid) return;
  grid.innerHTML = "";

  const mixes = userDailyRecommendations.dailyMixes || userDailyRecommendations.mixes || [];
  if (mixes.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1/-1; padding: 20px; text-align: center; color: var(--text-subdued);">Generating today's personalized mixes...</div>`;
    return;
  }

  const titleBadge = document.getElementById("tasteMixesDateBadge");
  const todayVal = userDailyRecommendations.todayDate || userDailyRecommendations.date;
  if (titleBadge && todayVal) {
    titleBadge.textContent = `Updated Today (${todayVal}) • Tailored to You`;
  }

  mixes.forEach(mix => {
    const card = document.createElement("div");
    card.className = "spotify-card";
    card.innerHTML = `
      <div class="card-artwork">
        <span class="daily-mix-badge">${escapeHtml(mix.badge || "DAILY MIX")}</span>
        <img src="${escapeHtml(mix.coverUrl)}" alt="${escapeHtml(mix.name)}" loading="lazy" onerror="this.src='logo.png'">
        <button class="circle-play" title="Play ${escapeHtml(mix.name)}">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <span class="card-title">${escapeHtml(mix.name)}</span>
      <span class="card-desc">${escapeHtml(mix.desc || mix.description || (mix.tracks?.length + " curated tracks"))}</span>
    `;

    const playBtn = card.querySelector(".circle-play");
    if (playBtn) {
      playBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        dispatchPlayPlaylist(mix);
      });
    }

    card.addEventListener("click", () => {
      openPlaylist(mix);
    });

    grid.appendChild(card);
  });
  setTimeout(initShelfScrollButtons, 50);
}

// 4. Render "Because You Love [Artist / Genre]" Shelf
function renderBecauseYouLove() {
  const grid = document.getElementById("gridBecauseYouLove");
  const title = document.getElementById("becauseYouLoveTitle");
  const subtitle = document.getElementById("becauseYouLoveSubtitle");
  if (!grid) return;
  grid.innerHTML = "";

  const data = userDailyRecommendations.becauseYouLove;
  if (!data || !Array.isArray(data.tracks) || data.tracks.length === 0) {
    const sec = document.getElementById("sectionBecauseYouLove");
    if (sec) sec.style.display = "none";
    return;
  }

  const sec = document.getElementById("sectionBecauseYouLove");
  if (sec) sec.style.display = "block";

  if (title) title.textContent = data.title || `Because You Love ${data.artist || "Music"}`;
  if (subtitle) subtitle.textContent = data.subtitle || `Today's fresh selection tailored to your listening pattern`;

  data.tracks.forEach(track => {
    const card = document.createElement("div");
    card.className = "spotify-card";
    const artwork = track.artworkUrl || 'logo.png';
    card.innerHTML = `
      <div class="card-artwork">
        <span class="daily-mix-badge" style="color:#fff; background:rgba(0,0,0,0.75);">TODAY</span>
        <img src="${escapeHtml(artwork)}" alt="${escapeHtml(track.title)}" loading="lazy" onerror="this.src='logo.png'">
        <button class="circle-play" title="Play ${escapeHtml(track.title)}">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <span class="card-title">${escapeHtml(track.title)}</span>
      <span class="card-desc">${escapeHtml(track.artist || "Recommended Track")}</span>
    `;

    card.addEventListener("click", (e) => {
      const isLocal = isLocalChannel(activeSystemChannel);
      if (isLocal) {
        BrowserPlayer.playNow(track);
      }
      if (activeSystemChannel === "bot" || activeSystemChannel === "all") {
        sendAction("play_now", track.url, { targetChannel: "bot", immediate: true });
      }
    });

  });
  setTimeout(initShelfScrollButtons, 50);
}

// 5. Update Sidebar Taste Widget
function updateSidebarTasteCard() {
  const userTitle = document.getElementById("sidebarTasteUserTitle");
  const affinity = document.getElementById("sidebarTasteAffinity");
  if (!userTitle || !affinity) return;

  if (currentUser) {
    userTitle.textContent = `${currentUser.displayName || currentUser.username}'s Mix`;
  } else {
    userTitle.textContent = "Daily Music Taste";
  }

  if (userTasteProfile && userTasteProfile.topGenres && userTasteProfile.topGenres.length > 0) {
    const top2 = userTasteProfile.topGenres.slice(0, 2).map(g => g.genre).join(" • ");
    affinity.textContent = `Focused on ${top2}`;
  } else {
    affinity.textContent = "Updating daily from your listening taste";
  }
}

// ==========================================================================
// DAILY SPOTIFY TRENDING PLAYLISTS & CHARTS ENGINE
// ==========================================================================
let spotifyDailyTrending = {
  playlists: [],
  topTracks: [],
  lastUpdated: 0
};
window.spotifyDailyTrending = spotifyDailyTrending;

async function loadDailySpotifyTrending(forceRefresh = false) {
  const syncBtn = document.getElementById("btnRefreshSpotifyTrending");
  if (syncBtn && forceRefresh) syncBtn.classList.add("spinning");

  try {
    const endpoint = forceRefresh ? "/api/spotify-trending/refresh" : "/api/spotify-trending";
    const res = await fetch(endpoint, { method: forceRefresh ? "POST" : "GET" });
    const data = await res.json();
    if (data.success && Array.isArray(data.playlists) && data.playlists.length > 0) {
      spotifyDailyTrending = data;
      window.spotifyDailyTrending = data;
      renderDailyTrendingSpotify();
      renderHotTracksPills();
      if (Array.isArray(data.topTracks) && data.topTracks.length > 0 && document.getElementById("gridHomeQuickPicks")?.children.length === 0) {
        renderHomeQuickPicks(data.topTracks);
      }
      renderSpotifyRadioStations();
      updateTrendingMetaBadge();
      renderSidebarLibrary("playlists");
      if (forceRefresh) {
        showToast("Latest Spotify trending playlists synced");
      }
    }
  } catch (err) {
    console.warn("Could not load daily Spotify trending:", err);
  } finally {
    if (syncBtn) syncBtn.classList.remove("spinning");
  }
}

function updateTrendingMetaBadge() {
  const badge = document.getElementById("spotifyTrendingMetaBadge");
  if (!badge) return;
  if (!spotifyDailyTrending.lastUpdated) {
    badge.textContent = "Spotify India Charts";
    return;
  }
  const dateStr = new Date(spotifyDailyTrending.lastUpdated).toLocaleDateString([], {
    month: "short",
    day: "numeric"
  });
  badge.textContent = `Updated Today (${dateStr}) • Spotify India`;
}

function renderDailyTrendingSpotify() {
  const grid = document.getElementById("gridDailyTrendingSpotify");
  if (!grid) return;
  grid.innerHTML = "";

  const playlists = spotifyDailyTrending.playlists || [];
  if (playlists.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1/-1; padding: 24px; text-align: center; color: var(--text-subdued);">
      <span>Loading daily trending playlists from Spotify...</span>
    </div>`;
    return;
  }

  playlists.forEach(pl => {
    const card = document.createElement("div");
    card.className = "spotify-card";
    card.innerHTML = `
      <div class="card-artwork">
        <span class="card-top-badge">${escapeHtml(pl.badge || "Trending")}</span>
        <img src="${escapeHtml(pl.coverUrl)}" alt="${escapeHtml(pl.name)}" loading="lazy" onerror="this.src='logo.png'">
        <button class="circle-play" title="Play ${escapeHtml(pl.name)}">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <span class="card-title">${escapeHtml(pl.name)}</span>
      <span class="card-desc">${escapeHtml(pl.description || (pl.trackCount + " songs"))}</span>
    `;

    const playBtn = card.querySelector(".circle-play");
    if (playBtn) {
      playBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        dispatchPlayPlaylist(pl);
      });
    }

    card.addEventListener("click", () => {
      openPlaylist(pl);
    });

    grid.appendChild(card);
  });
  setTimeout(initShelfScrollButtons, 50);
}

const CURATED_RADIO_STATIONS = [
  {
    id: "radio_arijit",
    name: "Arijit Singh Radio",
    seedTitle: "Kesariya",
    seedArtist: "Arijit Singh",
    coverUrl: "https://c.saavncdn.com/artists/Arijit_Singh_002_20230323062147_500x500.jpg",
    desc: "Infinite soul melodies & chartbusters with Arijit Singh & friends",
    badge: "📻 Radio"
  },
  {
    id: "radio_atif",
    name: "Atif Aslam Radio",
    seedTitle: "Dil Diyan Gallan",
    seedArtist: "Atif Aslam",
    coverUrl: "https://c.saavncdn.com/artists/Atif_Aslam_500x500.jpg",
    desc: "Soulful romantic anthems & timeless nostalgic classics",
    badge: "📻 Radio"
  },
  {
    id: "radio_shreya",
    name: "Shreya Ghoshal Radio",
    seedTitle: "Deewani Mastani",
    seedArtist: "Shreya Ghoshal",
    coverUrl: "https://c.saavncdn.com/artists/Shreya_Ghoshal_500x500.jpg",
    desc: "Golden melodies with Shreya Ghoshal, Sunidhi Chauhan & Alka Yagnik",
    badge: "📻 Radio"
  },
  {
    id: "radio_pritam",
    name: "Pritam Hitmaker Radio",
    seedTitle: "Subhanallah",
    seedArtist: "Pritam",
    coverUrl: "https://c.saavncdn.com/artists/Pritam_500x500.jpg",
    desc: "Continuous Bollywood blockbuster hits composed by Pritam",
    badge: "📻 Hitmaker"
  },
  {
    id: "radio_lofi",
    name: "Lo-Fi Chill & Focus Radio",
    seedTitle: "Coffee Lofi Chill",
    seedArtist: "Lofi Beats",
    coverUrl: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=500&q=80",
    desc: "24/7 continuous relaxing beats for focus, work, coding & late nights",
    badge: "📻 Chill"
  },
  {
    id: "radio_bollywood_romance",
    name: "Bollywood Romance Radio",
    seedTitle: "Tum Hi Ho",
    seedArtist: "Mithoon",
    coverUrl: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=500&q=80",
    desc: "Unstoppable romantic stream of Indian cinema's greatest love hits",
    badge: "📻 Romance"
  },
  {
    id: "radio_punjabi",
    name: "Punjabi Banger Radio",
    seedTitle: "Softly",
    seedArtist: "Karan Aujla",
    coverUrl: "https://c.saavncdn.com/artists/Karan_Aujla_500x500.jpg",
    desc: "High energy Punjabi hip hop, beats, and basslines",
    badge: "📻 Banger"
  },
  {
    id: "radio_global_hits",
    name: "Global Top Hits Radio",
    seedTitle: "Blinding Lights",
    seedArtist: "The Weeknd",
    coverUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=500&q=80",
    desc: "Worldwide Spotify & Billboard chart-toppers on continuous repeat",
    badge: "📻 Global"
  }
];

function renderSpotifyRadioStations() {
  const grid = document.getElementById("gridSpotifyRadioStations");
  if (!grid) return;
  grid.innerHTML = "";

  CURATED_RADIO_STATIONS.forEach(station => {
    const card = document.createElement("div");
    card.className = "spotify-card";
    card.innerHTML = `
      <div class="card-artwork">
        <span class="card-top-badge" style="background: rgba(255, 255, 255, 0.95); color: #000; font-weight: 800;">${escapeHtml(station.badge)}</span>
        <img src="${escapeHtml(station.coverUrl)}" alt="${escapeHtml(station.name)}" loading="lazy" onerror="this.src='logo.png'">
        <button class="circle-play" title="Tune in to ${escapeHtml(station.name)}">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <span class="card-title">${escapeHtml(station.name)}</span>
      <span class="card-desc">${escapeHtml(station.desc)}</span>
    `;

    card.addEventListener("click", () => {
      BrowserPlayer.startRadioForTrack({
        title: station.seedTitle,
        author: station.seedArtist,
        artworkUrl: station.coverUrl
      });
      if (typeof openExpandedPlayer === "function") {
        openExpandedPlayer();
      }
    });

    grid.appendChild(card);
  });
  setTimeout(initShelfScrollButtons, 50);
}


function renderHotTracksPills() {
  const grid = document.getElementById("gridTrendingTracksPills");
  if (!grid) return;
  grid.innerHTML = "";

  const tracks = (spotifyDailyTrending.topTracks || []).slice(0, 12);
  if (tracks.length === 0) {
    const section = document.getElementById("sectionTrendingTracksRow");
    if (section) section.style.display = "none";
    return;
  }
  const section = document.getElementById("sectionTrendingTracksRow");
  if (section) section.style.display = "block";

  tracks.forEach((t, idx) => {
    const pill = document.createElement("div");
    pill.className = "hot-track-pill";
    pill.innerHTML = `
      <span class="hot-track-rank">#${idx + 1}</span>
      <img class="hot-track-cover" src="${escapeHtml(t.artworkUrl || t.playlistCover || 'logo.png')}" alt="Cover" onerror="this.src='logo.png'">
      <div class="hot-track-info">
        <span class="hot-track-title">${escapeHtml(t.title)}</span>
        <span class="hot-track-artist">${escapeHtml(t.artist)}</span>
      </div>
      <div class="hot-track-actions">
        <span class="hot-track-duration">${escapeHtml(t.duration || '3:30')}</span>
        <button class="hot-track-play" title="Play Now">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
    `;

    pill.addEventListener("click", () => {
      dispatchPlayNow(t.query, "filterless");
    });

    grid.appendChild(pill);
  });
  setTimeout(initShelfScrollButtons, 50);
}

// Render Trending Indian Playlists Shelf
function renderPlaylistsGrid() {
  const grid = document.getElementById("gridIndianPlaylists");
  if (!grid) return;
  grid.innerHTML = "";

  SPOTIFY_INDIAN_PLAYLISTS.forEach(pl => {
    const card = document.createElement("div");
    card.className = "spotify-card";
    const artworkHtml = pl.coverUrl
      ? `<img src="${escapeHtml(pl.coverUrl)}" alt="${escapeHtml(pl.name)}" loading="lazy" style="width: 100%; height: 100%; object-fit: cover; border-radius: 6px;" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"><div style="display:none; align-items:center; justify-content:center; width:100%; height:100%; font-size:48px;">${pl.emblem}</div>`
      : `<div style="display:flex; align-items:center; justify-content:center; width:100%; height:100%; font-size:48px;">${pl.emblem}</div>`;

    card.innerHTML = `
      <div class="card-artwork" style="background: ${pl.gradient || '#282828'};">
        <span class="card-top-badge">${escapeHtml(pl.badge || "Indian Curated")}</span>
        ${artworkHtml}
        <button class="circle-play" title="Play ${escapeHtml(pl.name)}">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <span class="card-title">${escapeHtml(pl.name)}</span>
      <span class="card-desc">${escapeHtml(pl.desc)}</span>
    `;

    const playBtn = card.querySelector(".circle-play");
    if (playBtn) {
      playBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        dispatchPlayPlaylist(pl);
      });
    }

    card.addEventListener("click", () => {
      openPlaylist(pl);
    });

    grid.appendChild(card);
  });
  setTimeout(initShelfScrollButtons, 50);
}

// Render Featured Quran Recitations Shelf
function renderFeaturedQuran() {
  const grid = document.getElementById("gridFeaturedQuran");
  if (!grid) return;
  grid.innerHTML = "";

  const featured = [
    { num: 1, name: "Al-Fatihah", ayahs: 7, desc: "The Opener" },
    { num: 36, name: "Ya-Sin", ayahs: 83, desc: "Heart of the Quran" },
    { num: 55, name: "Ar-Rahman", ayahs: 78, desc: "The Most Merciful" },
    { num: 56, name: "Al-Waqi'ah", ayahs: 96, desc: "The Inevitable" },
    { num: 67, name: "Al-Mulk", ayahs: 30, desc: "The Sovereignty" },
    { num: 112, name: "Al-Ikhlas", ayahs: 4, desc: "Sincerity / Oneness" }
  ];

  featured.forEach(s => {
    const card = document.createElement("div");
    card.className = "spotify-card";
    card.innerHTML = `
      <div class="card-artwork" style="background: linear-gradient(145deg, var(--bg-card-elevated) 0%, var(--bg-surface) 100%); border: 1px solid var(--border-subtle); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-primary);"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>
        <span style="font-size: 11px; font-weight: 700; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.05em;">Surah ${s.num}</span>
        <button class="circle-play" title="Play Surah ${s.name}">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <span class="card-title">Surah ${s.name}</span>
      <span class="card-desc">${s.desc} • Mishary Alafasy</span>
    `;

    card.addEventListener("click", () => {
      dispatchPlaySurah(s.num);
    });

    grid.appendChild(card);
  });
  setTimeout(initShelfScrollButtons, 50);
}

// Render Islamic Status & Vibes Shelf
function renderIslamicVibes() {
  const grid = document.getElementById("gridIslamicVibes");
  if (!grid) return;
  grid.innerHTML = "";

  ISLAMIC_VIBES_ITEMS.forEach(item => {
    const card = document.createElement("div");
    card.className = "spotify-card";
    card.innerHTML = `
      <div class="card-artwork" style="background: linear-gradient(145deg, var(--bg-card-elevated) 0%, var(--bg-surface) 100%); border: 1px solid var(--border-subtle); display: flex; align-items: center; justify-content: center;">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-primary);"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
        <button class="circle-play" title="Play ${item.title}">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <span class="card-title">${item.title}</span>
      <span class="card-desc">${item.artist} • ${item.badge}</span>
    `;

    card.addEventListener("click", () => {
      dispatchPlayTrack(item.query, "strict");
    });

    grid.appendChild(card);
  });
  setTimeout(initShelfScrollButtons, 50);
}

// Render All 114 Surahs on Quran View
function renderAll114Surahs(filter = "") {
  const grid = document.getElementById("gridAll114Surahs");
  if (!grid) return;
  grid.innerHTML = "";

  const cleanFilter = filter.toLowerCase().trim();

  for (let i = 1; i <= 114; i++) {
    const sName = SURAH_NAMES[i] || `Surah ${i}`;
    if (cleanFilter && !sName.toLowerCase().includes(cleanFilter) && !String(i).includes(cleanFilter)) {
      continue;
    }

    const card = document.createElement("div");
    card.className = "spotify-card";
    card.innerHTML = `
      <div class="card-artwork" style="background: linear-gradient(135deg, #1f2937 0%, #111827 100%); display: flex; flex-direction: column; align-items: center; justify-content: center; border: 1px solid rgba(255, 255, 255, 0.08);">
        <span style="font-size: 22px; color: #FFFFFF; font-weight: 800;">${i}</span>
        <button class="circle-play" title="Play Surah ${i}">
          <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        </button>
      </div>
      <span class="card-title">Surah ${i}: ${sName}</span>
      <span class="card-desc">Mishary Rashid Alafasy</span>
    `;

    card.addEventListener("click", () => {
      dispatchPlaySurah(i);
    });

    grid.appendChild(card);
  }
}

// Render Sidebar Library List
function renderSidebarLibrary(filter = "all") {
  const list = document.getElementById("sidebarLibraryList");
  if (!list) return;
  list.innerHTML = "";

  if (filter === "all" || filter === "playlists") {
    // Render Daily Imported Spotify Trending Playlists
    (window.spotifyDailyTrending?.playlists || []).forEach(pl => {
      const item = document.createElement("div");
      item.className = "library-item";
      item.innerHTML = `
        <div class="item-thumb" style="display:flex; align-items:center; justify-content:center; overflow:hidden;">
          <img src="${escapeHtml(pl.coverUrl)}" style="width:100%;height:100%;border-radius:4px;object-fit:cover;" onerror="this.src='logo.png'">
        </div>
        <div class="item-info">
          <span class="item-title">${escapeHtml(pl.name)}</span>
          <span class="item-subtitle">${escapeHtml(pl.badge || "Trending")} • ${pl.trackCount} songs</span>
        </div>
      `;
      item.addEventListener("click", () => openPlaylist(pl));
      list.appendChild(item);
    });

    // Render custom imported Spotify playlists
    customPlaylists.forEach(pl => {
      const item = document.createElement("div");
      item.className = "library-item";
      item.innerHTML = `
        <div class="item-thumb">
          ${pl.coverUrl ? `<img src="${pl.coverUrl}" style="width:100%;height:100%;border-radius:4px;object-fit:cover;">` : DEFAULT_MUSIC_ICON}
        </div>
        <div class="item-info">
          <span class="item-title">${pl.name}</span>
          <span class="item-subtitle">Spotify Import • ${pl.tracksCount} songs</span>
        </div>
      `;
      item.addEventListener("click", () => openPlaylist(pl));
      list.appendChild(item);
    });

    SPOTIFY_INDIAN_PLAYLISTS.forEach(pl => {
      const item = document.createElement("div");
      item.className = "library-item";
      item.innerHTML = `
        <div class="item-thumb">
          ${pl.coverUrl ? `<img src="${pl.coverUrl}" style="width:100%;height:100%;border-radius:4px;object-fit:cover;">` : DEFAULT_MUSIC_ICON}
        </div>
        <div class="item-info">
          <span class="item-title">${pl.name}</span>
          <span class="item-subtitle">Playlist • ${pl.tracksCount} songs</span>
        </div>
      `;
      item.addEventListener("click", () => openPlaylist(pl.id));
      list.appendChild(item);
    });
  }

  if (filter === "all" || filter === "surahs") {
    [1, 36, 55, 67, 112].forEach(sNum => {
      const sName = SURAH_NAMES[sNum];
      const item = document.createElement("div");
      item.className = "library-item";
      item.innerHTML = `
        <div class="item-thumb" style="color: var(--text-primary);">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>
        </div>
        <div class="item-info">
          <span class="item-title">Surah ${sNum}: ${sName}</span>
          <span class="item-subtitle">Sacred Quran • Alafasy</span>
        </div>
      `;
      item.addEventListener("click", () => dispatchPlaySurah(sNum));
      list.appendChild(item);
    });
  }

  if (filter === "all" || filter === "queue") {
    const queueList = BrowserPlayer.queue;
    if (filter === "queue") {
      if (queueList.length === 0) {
        const emptyItem = document.createElement("div");
        emptyItem.style.padding = "16px 10px";
        emptyItem.style.color = "var(--text-tertiary)";
        emptyItem.style.fontSize = "0.82rem";
        emptyItem.style.textAlign = "center";
        emptyItem.innerHTML = `No tracks in queue.<br><span style="color:var(--text-primary);cursor:pointer;margin-top:6px;display:inline-block;text-decoration:underline;" onclick="switchView('search')">Search songs to enqueue</span>`;
        list.appendChild(emptyItem);
      } else {
        const maxSide = 50;
        queueList.slice(0, maxSide).forEach((t, i) => {
          const item = document.createElement("div");
          item.className = "library-item";
          item.innerHTML = `
            <div class="item-thumb">
              <img src="${t.artworkUrl || 'logo.png'}" style="width:100%;height:100%;border-radius:4px;object-fit:cover;">
            </div>
            <div class="item-info">
              <span class="item-title">${escapeHtml(t.title)}</span>
              <span class="item-subtitle">${escapeHtml(t.author || 'Artist')} • ${formatTime(t.duration)}</span>
            </div>
          `;
          item.addEventListener("click", () => {
            window.skipToBrowserQueueIndex(i);
          });
          list.appendChild(item);
        });
        if (queueList.length > maxSide) {
          const moreItem = document.createElement("div");
          moreItem.style.padding = "10px";
          moreItem.style.textAlign = "center";
          moreItem.style.fontSize = "0.78rem";
          moreItem.style.color = "var(--text-tertiary)";
          moreItem.textContent = `+ ${queueList.length - maxSide} more in queue`;
          list.appendChild(moreItem);
        }
      }
    }
  }
}

// Universal Queue Badges Synchronizer
function updateAllQueueBadges() {
  const isLocal = isLocalChannel(activeSystemChannel);
  const queue = isLocal ? BrowserPlayer.queue : (currentState?.channels?.bot?.queue || currentState?.queue || []);
  const count = Array.isArray(queue) ? queue.length : 0;

  const bHome = document.getElementById("homeQueueBadge");
  if (bHome) {
    bHome.textContent = count;
    bHome.style.display = count > 0 ? "inline-flex" : "none";
  }
  const bTop = document.getElementById("topQueueBadge");
  if (bTop) {
    bTop.textContent = count;
    bTop.style.display = count > 0 ? "inline-flex" : "none";
  }
  const bSide = document.getElementById("sidebarQueueBadge");
  if (bSide) {
    bSide.textContent = count;
    bSide.style.display = count > 0 ? "inline-flex" : "none";
  }
}
window.updateAllQueueBadges = updateAllQueueBadges;

// Render Queue & History View
function renderQueueView() {
  updateAllQueueBadges();
  const tbody = document.getElementById("queueTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  const isLocal = isLocalChannel(activeSystemChannel);
  const queue = isLocal ? BrowserPlayer.queue : (currentState?.channels?.bot?.queue || currentState?.queue || []);
  const history = isLocal ? BrowserPlayer.history : (currentState?.channels?.bot?.history || currentState?.history || []);

  // Update Now Playing card in Queue view
  const currentTrack = isLocal ? BrowserPlayer.currentTrack : (currentState?.channels?.bot?.current || currentState?.current);
  const nowCard = document.getElementById("queueNowPlayingCard");
  const nowArt = document.getElementById("queueNowPlayingArt");
  const nowTitle = document.getElementById("queueNowPlayingTitle");
  const nowAuthor = document.getElementById("queueNowPlayingAuthor");
  const nowTime = document.getElementById("queueNowPlayingTime");

  if (nowCard) {
    if (currentTrack) {
      nowCard.style.display = "block";
      if (nowArt) nowArt.src = currentTrack.artworkUrl || "logo.png";
      if (nowTitle) nowTitle.textContent = currentTrack.title || "Unknown Title";
      if (nowAuthor) nowAuthor.textContent = currentTrack.author || currentTrack.artist || "Unknown Artist";
      if (nowTime) nowTime.textContent = formatTime(currentTrack.duration);
    } else {
      nowCard.style.display = "none";
    }
  }

  // Update Section Header and Counter Badge
  const headerEl = document.getElementById("queueSectionHeader");
  const countBadge = document.getElementById("queueCountBadge");
  const clearBtn = document.getElementById("btnClearBrowserQueue");
  const radioBanner = document.getElementById("queueRadioStationBanner");
  const radioSub = document.getElementById("queueRadioStationSub");
  const radioTitle = document.getElementById("queueRadioStationTitle");
  const btnToggleAuto = document.getElementById("btnToggleAutoplay");

  // Sync Autoplay Toggle Button state
  if (btnToggleAuto) {
    btnToggleAuto.classList.toggle("active", BrowserPlayer.autoplayRadioEnabled);
    const txt = btnToggleAuto.querySelector("span:not(.radio-pulse-dot)");
    if (txt) txt.textContent = `Autoplay Radio: ${BrowserPlayer.autoplayRadioEnabled ? "On" : "Off"}`;
  }

  // Display Spotify Infinite Radio Banner when active
  const hasRadioTracks = currentTab === "queue" && (BrowserPlayer.isRadioActive || queue.some(t => t.isRadio));
  if (radioBanner) {
    if (hasRadioTracks) {
      radioBanner.style.display = "flex";
      if (radioTitle) {
        const seed = BrowserPlayer.activeRadioSeed || (BrowserPlayer.history.length > 0 ? BrowserPlayer.history[BrowserPlayer.history.length - 1] : null);
        radioTitle.textContent = `Playing songs related to "${seed?.title || "your music"}"`;
      }
      if (radioSub) {
        const count = queue.filter(t => t.isRadio).length;
        radioSub.textContent = `Infinite Stream • ${count} queued`;
      }
    } else {
      radioBanner.style.display = "none";
    }
  }

  const list = currentTab === "queue" ? queue : history;

  if (headerEl) {
    headerEl.textContent = currentTab === "queue" ? (hasRadioTracks ? "📻 Next in Radio Queue" : "Next in Queue") : "Recently Played";
  }
  if (countBadge) {
    countBadge.textContent = `${list.length} track${list.length === 1 ? "" : "s"}`;
  }
  if (clearBtn) {
    clearBtn.style.display = (isLocal && currentTab === "queue" && queue.length > 0) ? "inline-flex" : "none";
  }

  if (list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; color: var(--text-subdued); padding: 48px 16px;">
          <div style="display:flex; justify-content:center; margin-bottom: 12px;">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.4;">
              <line x1="8" y1="6" x2="21" y2="6"></line>
              <line x1="8" y1="12" x2="21" y2="12"></line>
              <line x1="8" y1="18" x2="21" y2="18"></line>
              <line x1="3" y1="6" x2="3.01" y2="6"></line>
              <line x1="3" y1="12" x2="3.01" y2="12"></line>
              <line x1="3" y1="18" x2="3.01" y2="18"></line>
            </svg>
          </div>
          <div style="font-size: 1rem; color: var(--text-header); font-weight: 600; margin-bottom: 4px;">
            ${currentTab === "queue" ? "Your queue is empty" : "No recently played tracks"}
          </div>
          <div style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 14px;">
            ${currentTab === "queue" ? "Autoplay is active. When songs finish, continuous radio connects automatically." : "Tracks you play will appear here."}
          </div>
          ${currentTab === "queue" ? `
            <button type="button" class="btn-play-now-pill" onclick="switchView('search')" style="margin: 0 auto; display: inline-flex; align-items: center; gap: 6px;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              <span>Browse & Add Songs</span>
            </button>
          ` : ""}
        </td>
      </tr>
    `;
    return;
  }

  const maxRender = 75;
  const visibleList = list.slice(0, maxRender);

  visibleList.forEach((t, i) => {
    const tr = document.createElement("tr");
    tr.className = "song-row";
    const title = t.title || t.info?.title || "Unknown Track";
    const author = t.author || t.artist || t.info?.author || "Artist";
    const dur = t.duration || t.info?.duration || 0;
    const art = t.artworkUrl || t.info?.artworkUrl || "logo.png";
    const isRadioTrack = Boolean(t.isRadio);

    tr.innerHTML = `
      <td class="td-num">${i + 1}</td>
      <td>
        <div class="song-info-cell">
          <img class="song-cell-art" src="${art}" alt="Track Art">
          <div class="song-title-group">
            <span class="song-title">
              ${escapeHtml(title)}
              ${isRadioTrack ? '<span class="badge-radio-tag" title="Auto-recommended continuous track">📻 Radio</span>' : ''}
            </span>
            <span class="song-artist">${escapeHtml(author)}</span>
          </div>
        </div>
      </td>
      <td class="song-album-cell">
        <div class="queue-row-actions">
          ${currentTab === "queue" ? `
            <button type="button" class="btn-queue-play" title="Play track now" aria-label="Play track now">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </button>
            ${isLocal ? `
              <button type="button" class="btn-queue-remove" title="Remove from queue" aria-label="Remove from queue">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
            ` : ""}
          ` : `
            <button type="button" class="btn-queue-play" title="Play again" aria-label="Play again">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </button>
            <button type="button" class="btn-start-track-radio" title="Start continuous radio based on this track">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/></svg>
              <span>Radio</span>
            </button>
          `}
        </div>
      </td>
      <td class="song-time-cell">${formatTime(dur)}</td>
    `;

    tr.querySelector(".btn-start-track-radio")?.addEventListener("click", (e) => {
      e.stopPropagation();
      BrowserPlayer.startRadioForTrack(t);
    });

    tr.querySelector(".btn-queue-play")?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isLocal && currentTab === "queue") {
        window.skipToBrowserQueueIndex(i);
      } else if (!isLocal && currentTab === "queue") {
        sendAction("play_queue_index", i, { targetChannel: "bot" });
      } else {
        dispatchPlayNow(t);
      }
    });

    tr.querySelector(".btn-queue-remove")?.addEventListener("click", (e) => {
      e.stopPropagation();
      window.removeFromBrowserQueue(i);
    });

    tr.addEventListener("click", () => {
      if (isLocal && currentTab === "queue") {
        window.skipToBrowserQueueIndex(i);
      } else if (!isLocal && currentTab === "queue") {
        sendAction("play_queue_index", i, { targetChannel: "bot" });
      } else {
        dispatchPlayNow(t);
      }
    });

    tbody.appendChild(tr);
  });

  if (list.length > maxRender) {
    const moreRow = document.createElement("tr");
    moreRow.innerHTML = `
      <td colspan="4" style="text-align: center; padding: 18px 12px; color: var(--text-tertiary); font-size: 0.85rem; font-weight: 500;">
        + ${list.length - maxRender} more tracks in queue (playback advances automatically)
      </td>
    `;
    tbody.appendChild(moreRow);
  }
}

window.skipToBrowserQueueIndex = function(idx) {
  if (BrowserPlayer.queue.length > idx) {
    const target = BrowserPlayer.queue.splice(idx, 1)[0];
    if (BrowserPlayer.currentTrack) BrowserPlayer.history.push(BrowserPlayer.currentTrack);
    BrowserPlayer.playTrack(target);
    renderQueueView();
    renderSidebarLibrary("queue");
    if (typeof saveUserQueue === "function") saveUserQueue();
  }
};

window.removeFromBrowserQueue = function(idx) {
  if (BrowserPlayer.queue.length > idx) {
    const removed = BrowserPlayer.queue.splice(idx, 1)[0];
    showToast(`Removed from queue: ${removed.title}`);
    renderQueueView();
    renderSidebarLibrary("queue");
    if (typeof saveUserQueue === "function") saveUserQueue();
  }
};

window.clearBrowserQueue = function() {
  BrowserPlayer.queue = [];
  try {
    localStorage.removeItem("ahm_browser_queue");
  } catch(e) {}
  showToast("Cleared browser queue");
  renderQueueView();
  renderSidebarLibrary("queue");
  if (typeof saveUserQueue === "function") saveUserQueue();
};

// Render Search Genres
function renderSearchGenres() {
  const grid = document.getElementById("gridSearchGenres");
  if (!grid) return;
  grid.innerHTML = "";

  const genres = [
    { name: "Bollywood", query: "trending bollywood songs" },
    { name: "Punjabi 101", query: "punjabi top hits" },
    { name: "Arijit Singh", query: "arijit singh best songs" },
    { name: "Atif Aslam", query: "atif aslam hits" },
    { name: "Sufi & Qawwali", query: "sufi qawwali nusrat fateh ali khan" },
    { name: "Indie India", query: "indie india anuv jain" },
    { name: "South Hits", query: "anirudh ravichander songs" },
    { name: "Holy Quran", query: "surah ar rahman mishary" }
  ];

  genres.forEach(g => {
    const card = document.createElement("div");
    card.className = "genre-card";
    card.innerHTML = `
      <div style="display: flex; flex-direction: column; justify-content: space-between; height: 100%;">
        <span class="genre-card-title">${g.name}</span>
        <span style="font-size: 0.75rem; font-weight: 600; color: var(--text-tertiary); text-transform: uppercase; letter-spacing: 0.06em;">Explore</span>
      </div>
    `;
    card.addEventListener("click", () => {
      const searchInput = document.getElementById("masterSearchInput");
      if (searchInput) {
        searchInput.value = g.name;
        handleSearch(g.query);
      }
    });
    grid.appendChild(card);
  });
}

// ==========================================================================
// CENTRAL AUDIO DISPATCHER (ROUTES TO ACTIVE SYSTEM CHANNEL)
// ==========================================================================
// ==========================================================================
// CENTRAL AUDIO DISPATCHER (ROUTES TO ACTIVE SYSTEM CHANNEL)
// ==========================================================================
function dispatchPlayTrack(queryOrTrack, filterMode = currentFilterMode, immediate = true) {
  const isObj = typeof queryOrTrack === "object" && queryOrTrack !== null;
  const rawStr = isObj ? `${queryOrTrack.title || ""} ${queryOrTrack.author || queryOrTrack.artist || ""}`.trim() : String(queryOrTrack || "").trim();
  const cleanedStr = rawStr.replace(/^(!|\/)?(playnow|play-now|play\s+now|pn|play|now)\s+/i, "").trim();

  // If a raw string is a Spotify URL, redirect to full Spotify playlist/track import & play
  if (!isObj && isSpotifyUrl(cleanedStr)) {
    return importAndPlaySpotifyLink(cleanedStr, activeSystemChannel);
  }

  // If a raw string is a YouTube URL, redirect to YouTube link play
  if (!isObj && isYouTubeUrl(cleanedStr)) {
    return playYouTubeLink(cleanedStr, immediate, activeSystemChannel);
  }

  const isLocalPlayer = activeSystemChannel === "browser" || activeSystemChannel === "app" || activeSystemChannel === "all";

  if (isLocalPlayer) {
    if (isObj) {
      if (immediate) {
        BrowserPlayer.playNow(queryOrTrack, filterMode);
      } else {
        BrowserPlayer.enqueue(queryOrTrack, filterMode);
      }
    } else {
      BrowserPlayer.playQuery(cleanedStr, filterMode, immediate);
    }
  }

  if (activeSystemChannel === "bot" || activeSystemChannel === "all") {
    sendAction(immediate ? "play_now" : "play_query", cleanedStr, { targetChannel: "bot", filterMode, immediate });
  } else if (!isLocalPlayer) {
    sendAction(immediate ? "play_now" : "play_query", cleanedStr, { targetChannel: activeSystemChannel, filterMode, immediate });
  }
}

function dispatchPlayNow(queryOrTrack, filterMode = currentFilterMode) {
  const displayTitle = (typeof queryOrTrack === "object" && queryOrTrack !== null)
    ? queryOrTrack.title
    : String(queryOrTrack || "").replace(/^(!|\/)?(playnow|play-now|play\s+now|pn|play|now)\s+/i, "").trim();
  dispatchPlayTrack(queryOrTrack, filterMode, true);
  showToast(`Playing Now: ${displayTitle}`);
}

function dispatchEnqueue(queryOrTrack, filterMode = currentFilterMode) {
  const displayTitle = (typeof queryOrTrack === "object" && queryOrTrack !== null)
    ? queryOrTrack.title
    : String(queryOrTrack || "").replace(/^(!|\/)?(playnow|play-now|play\s+now|pn|play|now)\s+/i, "").trim();
  dispatchPlayTrack(queryOrTrack, filterMode, false);
  showToast(`Queued: ${displayTitle}`);
}

window.dispatchPlayNow = dispatchPlayNow;
window.dispatchEnqueue = dispatchEnqueue;

function dispatchPlaySurah(surahNum, immediate = true) {
  const isLocalPlayer = activeSystemChannel === "browser" || activeSystemChannel === "app" || activeSystemChannel === "all";
  if (isLocalPlayer) {
    BrowserPlayer.playSurah(surahNum, immediate);
  }
  if (activeSystemChannel === "bot" || activeSystemChannel === "all") {
    sendAction(immediate ? "play_now" : "play_surah", surahNum, { targetChannel: "bot", immediate });
  } else if (!isLocalPlayer) {
    sendAction(immediate ? "play_now" : "play_surah", surahNum, { targetChannel: activeSystemChannel, immediate });
  }
}

function dispatchPlayPlaylist(playlistOrId, immediate = true) {
  const pl = (typeof resolvePlaylistObject === "function" ? resolvePlaylistObject(playlistOrId) : null) || playlistOrId;
  if (!pl || !pl.tracks || pl.tracks.length === 0) {
    console.warn("[dispatchPlayPlaylist] Could not resolve tracks for playlist:", playlistOrId);
    showToast("Playlist is loading or has no tracks");
    return;
  }

  currentActivePlaylist = pl;

  const isLocalPlayer = activeSystemChannel === "browser" || activeSystemChannel === "app" || activeSystemChannel === "all";
  if (isLocalPlayer) {
    BrowserPlayer.playPlaylist(pl);
  }
  if (activeSystemChannel === "bot" || activeSystemChannel === "all") {
    sendAction("play_playlist", null, {
      targetChannel: "bot",
      name: pl.name || pl.title || "Playlist",
      immediate,
      tracks: (pl.tracks || []).map(t => (t.url && (t.url.startsWith("http://") || t.url.startsWith("https://"))) ? t.url : (t.query || `${t.title} ${t.artist || t.author || ""}`.trim()))
    });
  } else if (!isLocalPlayer) {
    sendAction("play_playlist", null, {
      targetChannel: activeSystemChannel,
      name: pl.name || pl.title || "Playlist",
      immediate,
      tracks: (pl.tracks || []).map(t => (t.url && (t.url.startsWith("http://") || t.url.startsWith("https://"))) ? t.url : (t.query || `${t.title} ${t.artist || t.author || ""}`.trim()))
    });
  }
}

// ==========================================================================
// FAST MULTI-RESULT SEARCH ENGINE WITH ABORT CONTROLLER (Tracks & Playlists)
// ==========================================================================
let searchAbortController = null;
let searchDebounceTimer = null;

async function playSearchPlaylist(pl, immediate = true) {
  showToast(`▶ Loading: ${pl.title}...`);
  const targetUrl = pl.url || "";
  const targetId = pl.id || pl.rawId || "";
  let tracks = [];
  let playlistData = null;

  // 1. Primary: Remote API endpoint
  try {
    const res = await fetch(`/api/playlist-details?url=${encodeURIComponent(targetUrl)}&id=${encodeURIComponent(targetId)}`);
    const data = await res.json();
    if (data.success && data.playlist && data.playlist.tracks?.length) {
      playlistData = data.playlist;
      tracks = data.playlist.tracks;
    }
  } catch (err) {
    console.warn("[playSearchPlaylist] Primary resolver note:", err);
  }

  // 2. Secondary Fallback: Direct JioSaavn API query from client if remote API returned empty or errored
  if (tracks.length === 0 && (pl.source === "jiosaavn" || targetId.includes("saavn_") || targetUrl.includes("jiosaavn.com"))) {
    try {
      const rawParam = targetId.replace("saavn_pl_", "").replace("saavn_alb_", "") || targetUrl.split("/").filter(Boolean).pop();
      let d = null;
      if (pl.isAlbum || targetId.startsWith("saavn_alb_") || targetUrl.includes("/album/")) {
        const albUrl = `https://www.jiosaavn.com/api.php?__call=content.getAlbumDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0&albumid=${encodeURIComponent(rawParam)}`;
        const r = await fetch(albUrl);
        d = await r.json();
      } else {
        const plUrl = `https://www.jiosaavn.com/api.php?__call=playlist.getDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0&listid=${encodeURIComponent(rawParam)}`;
        const r = await fetch(plUrl);
        d = await r.json();
      }
      const list = (d && (d.list || d.songs)) || [];
      if (list.length > 0) {
        tracks = list.map(s => {
          const cleanTitle = (s.title || "").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
          const artistNames = s.more_info?.artistMap?.primary_artists?.map(a => a.name).join(", ") || s.subtitle || s.artist || pl.author || "Artist";
          const artwork = (s.image || "").replace("150x150", "500x500") || pl.artworkUrl || "logo.png";
          return {
            id: `saavn_${s.id}`,
            title: cleanTitle,
            artist: artistNames,
            duration: Math.round(parseFloat(s.more_info?.duration || 0) * 1000),
            artworkUrl: artwork,
            url: s.perma_url || `https://www.jiosaavn.com/song/${s.id}`,
            source: "jiosaavn"
          };
        });
        playlistData = {
          id: d.id ? `saavn_${pl.isAlbum ? 'alb' : 'pl'}_${d.id}` : pl.id,
          title: d.title || pl.title,
          description: d.header_desc || d.subtitle || pl.desc,
          author: d.artist || pl.author,
          artworkUrl: (d.image || "").replace("150x150", "500x500") || pl.artworkUrl || "logo.png"
        };
      }
    } catch (err2) {
      console.warn("[playSearchPlaylist] Direct JioSaavn fallback note:", err2);
    }
  }

  // 3. Tertiary Fallback: Search tracks by title
  if (tracks.length === 0) {
    try {
      const searchRes = await fetch(`/api/search?type=tracks&q=${encodeURIComponent(pl.title)}&filterMode=${encodeURIComponent(currentFilterMode)}`);
      const searchData = await searchRes.json();
      if (searchData.success && searchData.results?.length) {
        tracks = searchData.results;
        playlistData = { ...pl, tracks };
      }
    } catch (_) {}
  }

  if (tracks.length > 0) {
    const fullPl = {
      id: playlistData?.id || pl.id || `pl_${Date.now()}`,
      name: playlistData?.title || pl.title,
      desc: playlistData?.description || pl.desc || `Playlist by ${playlistData?.author || pl.author || 'Artist'}`,
      author: playlistData?.author || pl.author || "Artist",
      coverUrl: playlistData?.artworkUrl || pl.artworkUrl || "logo.png",
      tracksCount: tracks.length,
      badge: pl.isAlbum ? "Official Album" : "Playlist",
      tracks: tracks.map(t => ({
        id: t.id,
        title: t.title,
        artist: t.artist || t.author || "Artist",
        duration: typeof t.duration === "number" ? formatTime(t.duration) : (t.duration || "03:30"),
        query: `${t.title} ${t.artist || t.author || ""}`.trim(),
        artworkUrl: t.artworkUrl || pl.artworkUrl || "logo.png",
        streamUrl: t.streamUrl,
        rawStreamUrl: t.rawStreamUrl,
        source: t.source || "jiosaavn"
      }))
    };
    if (!customPlaylists.some(p => p.id === fullPl.id)) {
      customPlaylists.unshift(fullPl);
      renderSidebarLibrary("playlists");
    }
    dispatchPlayPlaylist(fullPl, immediate);
    showToast(`▶ Now Playing: ${fullPl.name} (${fullPl.tracks.length} tracks)`);
  } else {
    showToast(`Could not load tracks for "${pl.title}"`);
  }
}

async function loadAndOpenSearchPlaylist(pl) {
  showToast(`Loading: ${pl.title}...`);
  const targetUrl = pl.url || "";
  const targetId = pl.id || pl.rawId || "";
  let tracks = [];
  let playlistData = null;

  // 1. Primary: Remote API endpoint
  try {
    const res = await fetch(`/api/playlist-details?url=${encodeURIComponent(targetUrl)}&id=${encodeURIComponent(targetId)}`);
    const data = await res.json();
    if (data.success && data.playlist && data.playlist.tracks?.length) {
      playlistData = data.playlist;
      tracks = data.playlist.tracks;
    }
  } catch (err) {
    console.warn("[loadAndOpenSearchPlaylist] Primary resolver note:", err);
  }

  // 2. Secondary Fallback: Direct JioSaavn API query from client
  if (tracks.length === 0 && (pl.source === "jiosaavn" || targetId.includes("saavn_") || targetUrl.includes("jiosaavn.com"))) {
    try {
      const rawParam = targetId.replace("saavn_pl_", "").replace("saavn_alb_", "") || targetUrl.split("/").filter(Boolean).pop();
      let d = null;
      if (pl.isAlbum || targetId.startsWith("saavn_alb_") || targetUrl.includes("/album/")) {
        const albUrl = `https://www.jiosaavn.com/api.php?__call=content.getAlbumDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0&albumid=${encodeURIComponent(rawParam)}`;
        const r = await fetch(albUrl);
        d = await r.json();
      } else {
        const plUrl = `https://www.jiosaavn.com/api.php?__call=playlist.getDetails&_format=json&_marker=0&api_version=4&ctx=web6dot0&listid=${encodeURIComponent(rawParam)}`;
        const r = await fetch(plUrl);
        d = await r.json();
      }
      const list = (d && (d.list || d.songs)) || [];
      if (list.length > 0) {
        tracks = list.map(s => {
          const cleanTitle = (s.title || "").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'");
          const artistNames = s.more_info?.artistMap?.primary_artists?.map(a => a.name).join(", ") || s.subtitle || s.artist || pl.author || "Artist";
          const artwork = (s.image || "").replace("150x150", "500x500") || pl.artworkUrl || "logo.png";
          return {
            id: `saavn_${s.id}`,
            title: cleanTitle,
            artist: artistNames,
            duration: Math.round(parseFloat(s.more_info?.duration || 0) * 1000),
            artworkUrl: artwork,
            url: s.perma_url || `https://www.jiosaavn.com/song/${s.id}`,
            source: "jiosaavn"
          };
        });
        playlistData = {
          id: d.id ? `saavn_${pl.isAlbum ? 'alb' : 'pl'}_${d.id}` : pl.id,
          title: d.title || pl.title,
          description: d.header_desc || d.subtitle || pl.desc,
          author: d.artist || pl.author,
          artworkUrl: (d.image || "").replace("150x150", "500x500") || pl.artworkUrl || "logo.png"
        };
      }
    } catch (err2) {
      console.warn("[loadAndOpenSearchPlaylist] Direct JioSaavn fallback note:", err2);
    }
  }

  // 3. Tertiary Fallback: Search tracks by title
  if (tracks.length === 0) {
    try {
      const searchRes = await fetch(`/api/search?type=tracks&q=${encodeURIComponent(pl.title)}&filterMode=${encodeURIComponent(currentFilterMode)}`);
      const searchData = await searchRes.json();
      if (searchData.success && searchData.results?.length) {
        tracks = searchData.results;
        playlistData = { ...pl, tracks };
      }
    } catch (_) {}
  }

  if (tracks.length > 0) {
    const fullPl = {
      id: playlistData?.id || pl.id || `pl_${Date.now()}`,
      name: playlistData?.title || pl.title,
      desc: playlistData?.description || pl.desc || `Playlist by ${playlistData?.author || pl.author || 'Artist'}`,
      author: playlistData?.author || pl.author || "Artist",
      coverUrl: playlistData?.artworkUrl || pl.artworkUrl || "logo.png",
      tracksCount: tracks.length,
      badge: pl.isAlbum ? "Official Album" : "Featured Playlist",
      gradient: "linear-gradient(145deg, #1C2028 0%, #0D0F14 100%)",
      tracks: tracks.map(t => ({
        id: t.id,
        title: t.title,
        artist: t.artist || t.author || "Artist",
        duration: typeof t.duration === "number" ? formatTime(t.duration) : (t.duration || "03:30"),
        query: `${t.title} ${t.artist || t.author || ""}`.trim(),
        artworkUrl: t.artworkUrl || pl.artworkUrl || "logo.png",
        streamUrl: t.streamUrl,
        rawStreamUrl: t.rawStreamUrl,
        source: t.source || "jiosaavn"
      }))
    };
    if (!customPlaylists.some(p => p.id === fullPl.id)) {
      customPlaylists.unshift(fullPl);
      renderSidebarLibrary("playlists");
    }
    openPlaylist(fullPl);
  } else {
    showToast(`Could not load details for "${pl.title}"`);
  }
}

// --------------------------------------------------------------------------
// PROGRESSIVE SEARCH: MODULAR RENDERERS (TRACKS & PLAYLISTS STREAMED)
// --------------------------------------------------------------------------
function renderSearchResultsPlaylists(playlists, q) {
  const searchPlaylistsSec = document.getElementById("searchPlaylistsSection");
  const searchPlaylistsGrid = document.getElementById("gridSearchPlaylists");
  const searchPlaylistsBadge = document.getElementById("searchPlaylistsCountBadge");
  if (!searchPlaylistsGrid) return;

  if (Array.isArray(playlists) && playlists.length > 0) {
    if (searchPlaylistsSec) searchPlaylistsSec.style.display = "block";
    if (searchPlaylistsBadge) searchPlaylistsBadge.textContent = `${playlists.length} Playlists`;
    searchPlaylistsGrid.innerHTML = "";

    playlists.forEach(pl => {
      const card = document.createElement("div");
      card.className = "spotify-card";
      card.title = pl.title;
      card.innerHTML = `
        <div class="card-artwork">
          <img src="${pl.artworkUrl || 'logo.png'}" alt="${escapeHtml(pl.title)}" onerror="this.src='logo.png'">
          <button class="circle-play" title="Play ${escapeHtml(pl.title)}">
            <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </button>
        </div>
        <span class="card-title">${escapeHtml(pl.title)}</span>
        <span class="card-desc">${escapeHtml(pl.author || "Featured Playlist")}${pl.trackCount ? ` • ${pl.trackCount} songs` : ''}</span>
      `;

      card.querySelector(".circle-play")?.addEventListener("click", (e) => {
        e.stopPropagation();
        playSearchPlaylist(pl, true);
      });

      card.addEventListener("click", () => {
        loadAndOpenSearchPlaylist(pl);
      });

      searchPlaylistsGrid.appendChild(card);
    });
    setTimeout(initShelfScrollButtons, 50);
  } else if (searchPlaylistsSec) {
    searchPlaylistsSec.style.display = "none";
  }
}

function renderSearchResultsTracks(results, q) {
  const searchBody = document.getElementById("searchResultsBody");
  const searchFilterBadge = document.getElementById("searchResultFilterBadge");
  if (!searchBody) return;

  if (Array.isArray(results) && results.length > 0) {
    if (searchFilterBadge) {
      searchFilterBadge.textContent = `${results.length} Tracks • High Fidelity`;
    }
    searchBody.innerHTML = "";
    results.forEach((t, idx) => {
      const isFav = isTrackFavorited(t);
      const tr = document.createElement("tr");
      tr.className = "song-row";
      tr.innerHTML = `
        <td class="td-num">${idx + 1}</td>
        <td>
          <div class="song-info-cell">
            <img class="song-cell-art" src="${t.artworkUrl || 'logo.png'}" onerror="this.src='logo.png'">
            <div class="song-title-group">
              <span class="song-title">${escapeHtml(t.title)}</span>
              <span class="song-artist">${escapeHtml(t.author || t.artist || "Artist")}</span>
            </div>
          </div>
        </td>
        <td class="song-album-cell">
          <div style="display: flex; gap: 8px; align-items: center;">
            <button class="btn-play-now-pill btn-search-play-now" title="Interrupt and play immediately">Play Now</button>
            <button class="btn-enqueue-pill btn-search-enqueue" title="Add to end of queue">Enqueue</button>
            <button class="btn-search-heart ${isFav ? 'liked' : ''}" title="${isFav ? 'Remove from Liked' : 'Save to Liked Songs'}" style="background:none; border:none; cursor:pointer; padding:4px; display:inline-flex; align-items:center;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            </button>
          </div>
        </td>
        <td class="song-time-cell">${formatTime(t.duration)}</td>
      `;

      const playWithQueue = () => {
        dispatchPlayNow(t);
        const upcoming = results.slice(idx + 1);
        if (upcoming.length > 0 && typeof BrowserPlayer !== "undefined") {
          BrowserPlayer.queue = upcoming.map(item => ({
            ...item,
            isRadio: false
          }));
          if (typeof renderQueueView === "function") renderQueueView();
          if (typeof saveUserQueue === "function") saveUserQueue();
        }
      };

      tr.querySelector(".btn-search-play-now")?.addEventListener("click", (e) => {
        e.stopPropagation();
        playWithQueue();
      });

      tr.querySelector(".btn-search-enqueue")?.addEventListener("click", (e) => {
        e.stopPropagation();
        dispatchEnqueue(t);
      });

      const heartBtn = tr.querySelector(".btn-search-heart");
      heartBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleTrackFavorite(t);
        const nowFav = !isFav;
        heartBtn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="${nowFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
        heartBtn.classList.toggle('liked', nowFav);
      });

      tr.addEventListener("click", () => {
        playWithQueue();
      });

      searchBody.appendChild(tr);
    });
  } else {
    if (currentFilterMode !== "filterless") {
      searchBody.innerHTML = `
        <tr>
          <td colspan="4" style="color: var(--text-subdued); padding: 32px 16px; text-align: center;">
            <div style="display:flex; justify-content:center; margin-bottom: 10px;">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.6;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
            </div>
            <div style="font-size: 1rem; color: var(--text-header); font-weight: 600; margin-bottom: 6px;">No tracks found for "${escapeHtml(q)}" in ${currentFilterMode === "strict" ? "Strict Halal (#)" : "Islamic Vibes (*)"} mode</div>
            <div style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 14px;">This track may be filtered by Halal rules. Switch to Filterless mode to search and play all songs without restriction.</div>
            <button type="button" class="btn-play-now-pill" onclick="window.switchFilterToFilterless('${escapeHtml(q)}')" style="margin: 0 auto; display: inline-flex;">
              Switch to Filterless Mode & Search "${escapeHtml(q)}"
            </button>
          </td>
        </tr>
      `;
    } else {
      searchBody.innerHTML = `<tr><td colspan="4" style="color: var(--text-subdued); padding: 24px; text-align: center;">No tracks found for "${escapeHtml(q)}"</td></tr>`;
    }
  }
}

async function handleSearch(query) {
  const parsed = parseSearchQueryAndFilterFrontend(query, currentFilterMode);
  const q = parsed.query;
  if (parsed.mode !== currentFilterMode && /^([#*~])/.test((query || "").trim())) {
    currentFilterMode = parsed.mode;
    syncFilterChipUI(currentFilterMode);
  }
  const searchSec = document.getElementById("searchResultsSection");
  const searchBody = document.getElementById("searchResultsBody");
  const searchPlaylistsSec = document.getElementById("searchPlaylistsSection");
  const searchPlaylistsGrid = document.getElementById("gridSearchPlaylists");
  const searchPlaylistsBadge = document.getElementById("searchPlaylistsCountBadge");
  const searchFilterBadge = document.getElementById("searchResultFilterBadge");
  const browseCat = document.getElementById("browseCategoriesSection");
  const sugRow = document.getElementById("searchSuggestionsRow");

  if (!q) {
    if (searchSec) searchSec.style.display = "none";
    if (searchPlaylistsSec) searchPlaylistsSec.style.display = "none";
    if (browseCat) browseCat.style.display = "block";
    if (sugRow) { sugRow.style.display = "none"; sugRow.innerHTML = ""; }
    return;
  }

  // Cancel prior pending search request
  if (searchAbortController) {
    searchAbortController.abort();
  }
  searchAbortController = new AbortController();
  const currentSignal = searchAbortController.signal;

  if (searchSec) searchSec.style.display = "block";
  if (browseCat) browseCat.style.display = "none";

  // Provide instant feedback in both sections while parallel requests fetch
  if (searchPlaylistsSec) searchPlaylistsSec.style.display = "block";
  if (searchPlaylistsGrid) {
    searchPlaylistsGrid.innerHTML = `
      <div style="grid-column: 1 / -1; color: var(--text-subdued); padding: 18px 0; font-size: 0.9rem; display: flex; align-items: center; gap: 8px;">
        <span class="taste-pulse-dot"></span> Finding top playlists for "${escapeHtml(q)}"...
      </div>
    `;
  }
  if (searchBody) {
    searchBody.innerHTML = `<tr><td colspan="4" style="color: var(--text-subdued); padding: 24px; text-align: center;"><div style="display:inline-flex; align-items:center; gap:8px;"><span class="pulse-dot"></span> Searching for "${escapeHtml(q)}"...</div></td></tr>`;
  }

  // Live YouTube Music Autocomplete Suggestions
  YtmClient.suggestions(q).then(sData => {
    if (currentSignal.aborted || !sugRow) return;
    const sugs = sData?.suggestions || [];
    if (sugs.length === 0) {
      sugRow.style.display = "none";
      return;
    }
    sugRow.innerHTML = "";
    sugs.slice(0, 6).forEach(s => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "ytm-suggestion-chip";
      chip.textContent = s;
      chip.addEventListener("click", () => {
        const mIn = document.getElementById("masterSearchInput");
        const pIn = document.getElementById("inPageSearchInput");
        if (mIn) mIn.value = s;
        if (pIn) pIn.value = s;
        handleSearch(s);
      });
      sugRow.appendChild(chip);
    });
    sugRow.style.display = "flex";
  }).catch(() => {});

  // 1. FAST STREAM: Fetch Tracks + YouTube Music fallback
  fetch(resolveApiUrl(`/api/search?type=tracks&q=${encodeURIComponent(q)}&filterMode=${encodeURIComponent(currentFilterMode)}`), {
    signal: currentSignal
  })
    .then(r => r.json())
    .then(async data => {
      if (currentSignal.aborted || data.dropped) return;
      let results = (data.success && Array.isArray(data.results)) ? data.results : [];
      if (results.length === 0 && currentFilterMode === "filterless") {
        try {
          const ytmData = await YtmClient.search(q, "songs");
          if (ytmData?.results?.length) results = ytmData.results;
        } catch (_) {}
      }
      renderSearchResultsTracks(results, q);
    })
    .catch(async err => {
      if (err.name === "AbortError" || currentSignal.aborted) return;
      try {
        const ytmData = await YtmClient.search(q, "songs");
        if (ytmData?.results?.length) {
          renderSearchResultsTracks(ytmData.results, q);
          return;
        }
      } catch (_) {}
      if (searchBody) searchBody.innerHTML = `<tr><td colspan="4" style="color: var(--text-subdued); padding: 24px; text-align: center;">Track search error: ${escapeHtml(err.message)}</td></tr>`;
    });

  // 2. PARALLEL STREAM: Fetch Playlists + YouTube Music playlists fallback
  fetch(resolveApiUrl(`/api/search?type=playlists&q=${encodeURIComponent(q)}&filterMode=${encodeURIComponent(currentFilterMode)}`), {
    signal: currentSignal
  })
    .then(r => r.json())
    .then(async data => {
      if (currentSignal.aborted || data.dropped) return;
      let playlists = (data.success && Array.isArray(data.playlists)) ? data.playlists : [];
      if (playlists.length === 0) {
        try {
          const ytmPl = await YtmClient.search(q, "playlists");
          if (ytmPl?.results?.length) playlists = ytmPl.results;
        } catch (_) {}
      }
      renderSearchResultsPlaylists(playlists, q);
    })
    .catch(async err => {
      if (err.name === "AbortError" || currentSignal.aborted) return;
      try {
        const ytmPl = await YtmClient.search(q, "playlists");
        if (ytmPl?.results?.length) {
          renderSearchResultsPlaylists(ytmPl.results, q);
          return;
        }
      } catch (_) {}
      if (searchPlaylistsSec) searchPlaylistsSec.style.display = "none";
    });
}


window.switchFilterToFilterless = function(query) {
  currentFilterMode = "filterless";
  document.querySelectorAll(".filter-chip").forEach(c => {
    c.classList.toggle("active", c.getAttribute("data-mode") === "filterless");
  });
  showToast("Filter: Filterless (All Songs Allowed)");
  handleSearch(query);
};

// ==========================================================================
// USER AUTH, SAVED QUEUE & FAVORITE SONGS (LIKED SONGS)
// ==========================================================================
let currentUser = null;
try {
  const cachedUserStr = localStorage.getItem("ahm_cached_user");
  if (cachedUserStr) {
    currentUser = JSON.parse(cachedUserStr);
  }
} catch (e) {
  currentUser = null;
}
let userFavorites = [];
let favoriteTrackIds = new Set();

async function initUserAuth() {
  // Check URL params for OAuth redirect token
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.has("token")) {
    const t = urlParams.get("token");
    localStorage.setItem("ahm_session_token", t);
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  let token = localStorage.getItem("ahm_session_token");

  // Restore immediate UI from cache so no blank state flickers
  try {
    const cachedUser = localStorage.getItem("ahm_cached_user");
    if (cachedUser) {
      currentUser = JSON.parse(cachedUser);
      updateUserProfileUI();
    }
  } catch(e) {}

  if (!token) {
    // If no token in key but vault exists, recover sessionToken from vault
    try {
      const vRaw = localStorage.getItem("ahm_user_vault");
      if (vRaw) {
        const v = JSON.parse(vRaw);
        if (v && v.sessionToken) {
          token = v.sessionToken;
          localStorage.setItem("ahm_session_token", token);
        }
      }
    } catch(e) {}
  }

  if (!token) {
    const vaultRaw = localStorage.getItem("ahm_user_vault");
    if (vaultRaw) {
      try {
        const vault = JSON.parse(vaultRaw);
        if (vault?.sessionToken) {
          token = vault.sessionToken;
          localStorage.setItem("ahm_session_token", token);
        } else if (vault?.user?.id) {
          // Rehydrate directly if token missing but vault present
          const rRes = await fetch(resolveApiUrl("/api/user/rehydrate"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ vault })
          });
          const rData = await rRes.json();
          if (rData.success && rData.user) {
            currentUser = rData.user;
            if (rData.token) {
              token = rData.token;
              localStorage.setItem("ahm_session_token", token);
            }
            localStorage.setItem("ahm_cached_user", JSON.stringify(rData.user));
            saveUserVault();
            showToast(`Session restored: Welcome back, ${currentUser.displayName || currentUser.username}!`);
          }
        }
      } catch (e) {
        console.warn("Vault recovery error:", e);
      }
    }
  }

  await probeLocalBackendForNativeApp();

  if (!token && !currentUser) {
    try {
      const guestRes = await fetch(resolveApiUrl("/api/user/me"));
      const guestData = await guestRes.json();
      if (guestData && guestData.user) {
        currentUser = guestData.user;
      }
    } catch (_) {}
    if (!currentUser) {
      currentUser = {
        id: "local_guest_default",
        username: "guest",
        displayName: "Guest Listener",
        avatar: "logo.png",
        type: "guest"
      };
    }
    localStorage.setItem("ahm_cached_user", JSON.stringify(currentUser));
    updateUserProfileUI();
    await loadUserFavorites();
    await loadUserQueue();
    await loadDailyRecommendations(false);
    return;
  }

  if (!currentUser) {
    try {
      const headers = { "Authorization": `Bearer ${token}` };
      const res = await fetch(resolveApiUrl("/api/user/me"), { headers });
      const data = await res.json();
      if (data.authenticated && data.user) {
        currentUser = data.user;
        localStorage.setItem("ahm_cached_user", JSON.stringify(data.user));
        saveUserVault();
      } else if (data.sessionRevoked) {
        // Enforce: One sign in must be in one app!
        // Another app/device signed in with this account; close this session cleanly
        console.warn("Session revoked because user signed in on another device.");
        currentUser = null;
        localStorage.removeItem("ahm_session_token");
        localStorage.removeItem("ahm_cached_user");
        localStorage.removeItem("ahm_user_vault");
        updateUserProfileUI();
        showToast("Signed in on another device. This session has ended.");
      } else {
        // Server was redeployed or memory restarted: auto-rehydrate from local vault!
        const vaultRaw = localStorage.getItem("ahm_user_vault");
        if (vaultRaw) {
          try {
            const vault = JSON.parse(vaultRaw);
            if (vault && vault.user && vault.user.id) {
              console.log("Auto-rehydrating user session after server push/restart...");
              const rRes = await fetch(resolveApiUrl("/api/user/rehydrate"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ vault })
              });
              const rData = await rRes.json();
              if (rData.success && rData.user) {
                currentUser = rData.user;
                if (rData.token) localStorage.setItem("ahm_session_token", rData.token);
                localStorage.setItem("ahm_cached_user", JSON.stringify(rData.user));
                saveUserVault();
                showToast(`Session restored: Welcome back, ${currentUser.displayName || currentUser.username}!`);
              }
            }
          } catch(rErr) {
            console.warn("Auto-rehydrate error:", rErr);
          }
        }

        if (!currentUser) {
          currentUser = null;
          localStorage.removeItem("ahm_session_token");
          localStorage.removeItem("ahm_cached_user");
        }
      }
    } catch (e) {
      // Transient network or server reboot error: KEEP cached session so user is never abruptly logged out!
      console.warn("Could not reach auth server, keeping cached user session:", e.message);
    }
  }

  updateUserProfileUI();
  await loadUserFavorites();
  await loadUserQueue();
  if (currentUser) {
    await loadDailyRecommendations(false);
  }
}

// Resilient User Vault Persistence
function saveUserVault() {
  if (!currentUser) return;
  try {
    const vault = {
      user: currentUser,
      sessionToken: localStorage.getItem("ahm_session_token"),
      favorites: userFavorites || [],
      customPlaylists: customPlaylists || [],
      tasteProfile: userTasteProfile || currentUser.tasteProfile || null,
      updatedAt: Date.now()
    };
    localStorage.setItem("ahm_user_vault", JSON.stringify(vault));
  } catch (e) {}
}
window.saveUserVault = saveUserVault;

function updateUserProfileUI() {
  const avatarMini = document.getElementById("userAvatarMini");
  const nameMini = document.getElementById("userNameMini");
  const bannerAuthText = document.getElementById("btnBannerAuthText");

  if (currentUser) {
    if (avatarMini) {
      if (currentUser.avatar && currentUser.avatar !== "logo.png") {
        avatarMini.innerHTML = `<img src="${currentUser.avatar}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
      } else {
        avatarMini.textContent = (currentUser.displayName || currentUser.username || "G")[0].toUpperCase();
      }
    }
    if (nameMini) {
      nameMini.textContent = currentUser.type === "guest" ? "Guest Mode" : (currentUser.displayName || currentUser.username);
    }
    if (bannerAuthText) {
      bannerAuthText.textContent = "Preferences";
    }
  } else {
    if (avatarMini) avatarMini.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>';
    if (nameMini) nameMini.textContent = "Guest Mode";
    if (bannerAuthText) {
      bannerAuthText.textContent = "Preferences";
    }
  }

  // Also sync taste banner and sidebar card
  if (typeof renderDailyTasteBanner === "function") renderDailyTasteBanner();
  if (typeof updateSidebarTasteCard === "function") updateSidebarTasteCard();
}

async function handleLogout() {
  try {
    const token = localStorage.getItem("ahm_session_token");
    await fetch(resolveApiUrl("/api/user/logout"), {
      method: "POST",
      headers: token ? { "Authorization": `Bearer ${token}` } : {}
    });
  } catch(e) {}
  localStorage.removeItem("ahm_session_token");
  localStorage.removeItem("ahm_cached_user");
  localStorage.removeItem("ahm_user_vault");
  currentUser = {
    id: "local_guest_default",
    username: "guest",
    displayName: "Guest Listener",
    avatar: "logo.png",
    type: "guest"
  };
  localStorage.setItem("ahm_cached_user", JSON.stringify(currentUser));
  userFavorites = [];
  favoriteTrackIds = new Set();
  updateUserProfileUI();
  updateFavoritesCounters();
  loadUserFavorites();
  loadDailyRecommendations(false);
  closeProfileModal();
  showToast("Switched back to Guest Mode");
}
window.handleLogout = handleLogout;

async function loadUserFavorites() {
  // 1. Instant local restoration from vault
  try {
    const vRaw = localStorage.getItem("ahm_user_vault");
    if (vRaw) {
      const v = JSON.parse(vRaw);
      if (Array.isArray(v.favorites) && v.favorites.length > 0 && userFavorites.length === 0) {
        userFavorites = v.favorites;
        favoriteTrackIds = new Set(userFavorites.map(f => (f.title || "").trim().toLowerCase()));
        updateFavoritesCounters();
      }
    }
  } catch(e) {}

  try {
    const token = localStorage.getItem("ahm_session_token");
    const headers = token ? { "Authorization": `Bearer ${token}` } : {};
    const res = await fetch(resolveApiUrl("/api/user/favorites"), { headers });
    const data = await res.json();
    if (data.success && Array.isArray(data.favorites)) {
      if (data.favorites.length >= userFavorites.length) {
        userFavorites = data.favorites;
        favoriteTrackIds = new Set(data.favorites.map(f => (f.title || "").trim().toLowerCase()));
        updateFavoritesCounters();
        saveUserVault();
      }
    }
  } catch(e) {}
}

function updateFavoritesCounters() {
  const count = userFavorites.length;
  const libCount = document.getElementById("libLikedSongsCount");
  const heroCount = document.getElementById("likedHeroTracksCount");
  const hubFavCount = document.getElementById("libTileFavCount");
  if (libCount) libCount.textContent = `${count} favorite song${count === 1 ? "" : "s"}`;
  if (heroCount) heroCount.textContent = `${count} song${count === 1 ? "" : "s"}`;
  if (hubFavCount) hubFavCount.textContent = `${count} song${count === 1 ? "" : "s"}`;
  updateHeartButtonStatus();
  if (document.getElementById("viewLibrary")?.style.display === "block") {
    renderLibraryHubView();
  }
}

function isTrackFavorited(track) {
  if (!track) return false;
  const title = (track.title || "").trim().toLowerCase();
  return favoriteTrackIds.has(title);
}

async function toggleTrackFavorite(track) {
  if (!track || !track.title) return;
  const token = localStorage.getItem("ahm_session_token");
  try {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(resolveApiUrl("/api/user/favorites/toggle"), {
      method: "POST",
      headers,
      body: JSON.stringify({ track })
    });
    const data = await res.json();
    if (data.success) {
      userFavorites = data.favorites || [];
      favoriteTrackIds = new Set(userFavorites.map(f => (f.title || "").trim().toLowerCase()));
      updateFavoritesCounters();
      renderLikedSongsView();
      saveUserVault();
      if (data.isFavorite) {
        recordTrackTaste(track, "like");
      }
      showToast(data.isFavorite ? `Added to Liked Songs: ${track.title}` : `Removed from Liked Songs: ${track.title}`);
    }
  } catch (e) {
    showToast("Error updating favorite");
  }
}

async function saveUserQueue() {
  const isLocal = isLocalChannel(activeSystemChannel);
  const q = isLocal ? BrowserPlayer.queue : [];
  try {
    localStorage.setItem("ahm_browser_queue", JSON.stringify(q));
  } catch (e) {}
  if (!q) return;
  try {
    const token = localStorage.getItem("ahm_session_token");
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    await fetch(resolveApiUrl("/api/user/queue"), {
      method: "POST",
      headers,
      body: JSON.stringify({ queue: q })
    });
  } catch (e) {}
}

async function loadUserQueue() {
  // Restore from local cache for instant zero-latency loading
  try {
    const local = localStorage.getItem("ahm_browser_queue");
    if (local) {
      const parsed = JSON.parse(local);
      if (Array.isArray(parsed) && parsed.length > 0 && BrowserPlayer.queue.length === 0) {
        BrowserPlayer.queue = parsed;
        renderQueueView();
      }
    }
  } catch (e) {}

  // Sync with user account queue
  try {
    const token = localStorage.getItem("ahm_session_token");
    const headers = token ? { "Authorization": `Bearer ${token}` } : {};
    const res = await fetch(resolveApiUrl("/api/user/queue"), { headers });
    const data = await res.json();
    if (data.success && Array.isArray(data.queue) && data.queue.length > 0) {
      if (BrowserPlayer.queue.length === 0) {
        BrowserPlayer.queue = data.queue;
        renderQueueView();
      }
    }
  } catch(e) {}
}

function renderLibraryHubView() {
  const favCountEl = document.getElementById("libTileFavCount");
  const count = Array.isArray(userFavorites) ? userFavorites.length : 0;
  if (favCountEl) favCountEl.textContent = `${count} song${count === 1 ? "" : "s"}`;

  const coversBox = document.getElementById("libTileFavCovers");
  if (coversBox) {
    const imgs = coversBox.querySelectorAll("img");
    const artPool = (userFavorites || []).map(t => t.artworkUrl).filter(Boolean);
    imgs.forEach((img, idx) => {
      img.src = artPool[idx] || artPool[0] || "logo.png";
    });
  }

  const queueCountEl = document.getElementById("libTileQueueCount");
  if (queueCountEl) {
    const qLen = (typeof BrowserPlayer !== "undefined" && Array.isArray(BrowserPlayer.queue))
      ? BrowserPlayer.queue.length
      : (currentState?.channels?.[activeSystemChannel]?.queue?.length || 0);
    queueCountEl.textContent = qLen > 0 ? `${qLen} track${qLen === 1 ? "" : "s"}` : "Empty queue";
  }

  const plGrid = document.getElementById("libraryHubPlaylists");
  if (plGrid && Array.isArray(SPOTIFY_INDIAN_PLAYLISTS)) {
    plGrid.innerHTML = "";
    SPOTIFY_INDIAN_PLAYLISTS.forEach((pl) => {
      const card = document.createElement("div");
      card.className = "simpmusic-lib-playlist-card";
      const thumb = (pl.tracks && pl.tracks[0]?.artworkUrl) || pl.cover || "logo.png";
      card.innerHTML = `
        <img src="${escapeHtml(thumb)}" alt="${escapeHtml(pl.name || "Playlist")}" loading="lazy">
        <div class="simpmusic-lib-playlist-name">${escapeHtml(pl.name || "Playlist")}</div>
        <div class="simpmusic-lib-playlist-desc">${escapeHtml(pl.desc || `${(pl.tracks || []).length} songs`)}</div>
      `;
      card.addEventListener("click", () => openPlaylist(pl));
      plGrid.appendChild(card);
    });
  }
}
window.renderLibraryHubView = renderLibraryHubView;

function renderLikedSongsView() {
  const tbody = document.getElementById("likedSongsTableBody");
  if (!tbody) return;
  tbody.innerHTML = "";

  const heroAuthor = document.getElementById("likedHeroAuthor");
  if (heroAuthor) {
    heroAuthor.textContent = currentUser ? (currentUser.displayName || currentUser.username) : "Guest User";
  }

  if (userFavorites.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: var(--text-subdued); padding: 48px 0;">
          <div style="display:flex; justify-content:center; margin-bottom: 12px;">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="opacity:0.4;">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </div>
          <div style="font-size: 1.1rem; font-weight: 600; color: var(--text-header);">Songs you like will appear here</div>
          <div style="font-size: 0.9rem; color: var(--text-secondary); margin-top: 4px;">Save songs by tapping the heart icon on any search result or currently playing track.</div>
        </td>
      </tr>
    `;
    return;
  }

  userFavorites.forEach((track, idx) => {
    const tr = document.createElement("tr");
    tr.className = "song-row";
    tr.innerHTML = `
      <td class="td-num">${idx + 1}</td>
      <td>
        <div class="song-info-cell">
          <img class="song-cell-art" src="${track.artworkUrl || 'logo.png'}">
          <div class="song-title-group">
            <span class="song-title">${escapeHtml(track.title)}</span>
            <span class="song-artist">${escapeHtml(track.author)}</span>
          </div>
        </div>
      </td>
      <td class="song-artist-cell">${escapeHtml(track.author)}</td>
      <td class="song-album-cell">
        <div style="display: flex; gap: 8px; align-items: center;">
          <button class="btn-play-now-mini btn-row-play-now" title="Play immediately"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> <span>Play</span></button>
          <button class="btn-queue-mini btn-row-enqueue" title="Add to queue"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg></button>
          <button class="btn-heart-toggle active" title="Remove from favorites" style="background: none; border: none; cursor: pointer; padding: 4px; display: inline-flex; align-items: center; color: var(--emerald-primary);">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          </button>
        </div>
      </td>
      <td class="song-time-cell">${formatTime(track.duration)}</td>
    `;

    tr.querySelector(".btn-row-play-now")?.addEventListener("click", (e) => {
      e.stopPropagation();
      dispatchPlayNow(track);
    });
    tr.querySelector(".btn-row-enqueue")?.addEventListener("click", (e) => {
      e.stopPropagation();
      dispatchEnqueue(track);
    });
    tr.querySelector(".btn-heart-toggle")?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleTrackFavorite(track);
    });
    tr.addEventListener("click", () => {
      dispatchPlayNow(track);
    });

    tbody.appendChild(tr);
  });
}

function playAllLikedSongs() {
  if (!userFavorites || userFavorites.length === 0) {
    showToast("No liked songs yet. Tap the heart icon on any track to add.");
    return;
  }
  showToast(`Playing all ${userFavorites.length} Liked Songs...`);
  if (isLocalChannel(activeSystemChannel)) {
    BrowserPlayer.prime();
    const first = userFavorites[0];
    BrowserPlayer.playNow(first);
    BrowserPlayer.queue = userFavorites.slice(1);
    renderQueueView();
    saveUserQueue();
  }
  if (activeSystemChannel === "bot" || activeSystemChannel === "all") {
    sendAction("play_playlist", null, {
      targetChannel: "bot",
      name: "Liked Songs",
      immediate: true,
      tracks: userFavorites.map(f => `${f.title} ${f.author}`)
    });
  }
}

function updateHeartButtonStatus() {
  const cur = isLocalChannel(activeSystemChannel)
    ? BrowserPlayer.currentTrack
    : (currentState?.channels?.[activeSystemChannel]?.current || currentState?.current);
  const isLiked = isTrackFavorited(cur);

  const btnPlayerHeart = document.getElementById("btnPlayerHeart");
  const btnMobileHeart = document.getElementById("btnMobileHeart");
  const btnRightLike = document.getElementById("btnRightLike");
  const btnExpandedHeart = document.getElementById("btnExpandedHeart");

  const heartSvg = (filled) => `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
    </svg>`;

  if (btnPlayerHeart) {
    btnPlayerHeart.classList.toggle("liked", isLiked);
    btnPlayerHeart.innerHTML = heartSvg(isLiked);
  }
  if (btnMobileHeart) {
    btnMobileHeart.classList.toggle("liked", isLiked);
    btnMobileHeart.innerHTML = heartSvg(isLiked);
  }
  if (btnRightLike) {
    btnRightLike.classList.toggle("liked", isLiked);
    btnRightLike.innerHTML = heartSvg(isLiked);
  }
  if (btnExpandedHeart) {
    btnExpandedHeart.classList.toggle("liked", isLiked);
    btnExpandedHeart.innerHTML = heartSvg(isLiked);
  }
}

let regSelectedAvatar = "🎧";
let regSelectedGenres = new Set(["bollywood", "romantic", "sufi"]);

function openProfileModal() {
  const modal = document.getElementById("modalUserProfile");
  const body = document.getElementById("profileCardBody");
  if (!modal || !body) return;

  if (currentUser) {
    const isMember = currentUser.isServerMember;
    const isCustomer = currentUser.type === "customer";
    const tp = currentUser.tasteProfile || userTasteProfile || {};
    const topGenres = tp.topGenres || [];
    const topArtists = tp.topArtists || [];
    const listenedCount = tp.listenedCount || (tp.listenedTracks ? tp.listenedTracks.length : 0);

    let genresBarsHtml = "";
    if (topGenres.length > 0) {
      const maxScore = Math.max(...topGenres.map(g => g.score || 1), 1);
      genresBarsHtml = `
        <div style="background: var(--bg-card-elevated); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px; margin-bottom: 16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <span style="font-size:0.85rem; font-weight:700; color:var(--text-header); display:flex; align-items:center; gap:6px;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8L12 2z"/></svg>
              <span>Your Music Taste Affinity</span>
            </span>
            <span style="font-size:0.72rem; color:var(--spotify-green); font-weight:700;">DAILY ADAPTIVE</span>
          </div>
          <div class="taste-breakdown-list">
            ${topGenres.slice(0, 5).map(g => {
              const pct = Math.min(100, Math.max(15, Math.round((g.score / maxScore) * 100)));
              return `
                <div class="taste-bar-row">
                  <span class="taste-bar-label">${escapeHtml(g.genre.toUpperCase())}</span>
                  <div class="taste-bar-track">
                    <div class="taste-bar-fill" style="width: ${pct}%;"></div>
                  </div>
                  <span class="taste-bar-count">${g.score} pts</span>
                </div>
              `;
            }).join("")}
          </div>
          ${topArtists.length > 0 ? `
            <div style="margin-top: 12px; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 10px;">
              <span style="font-size: 0.74rem; font-weight: 700; color: var(--text-secondary); text-transform: uppercase;">Top Artists Listened:</span>
              <div class="taste-artist-tags-wrap">
                ${topArtists.slice(0, 5).map(a => `
                  <span class="taste-artist-tag">🎵 ${escapeHtml(a.artist)} <small style="color:var(--text-secondary)">(${a.count})</small></span>
                `).join("")}
              </div>
            </div>
          ` : ""}
          <button type="button" id="btnModalTuneTaste" class="btn-save-taste" style="margin-top: 14px; font-size: 0.82rem; padding: 9px 12px;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
            <span>Tune Music Taste & Preferred Genres</span>
          </button>
        </div>
      `;
    } else {
      genresBarsHtml = `
        <div style="background: var(--bg-card-elevated); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px; margin-bottom: 16px; text-align: center;">
          <div style="font-size: 0.85rem; font-weight: 700; color: var(--text-header); margin-bottom: 4px;">Taste Profile Initializing</div>
          <div style="font-size: 0.76rem; color: var(--text-secondary); margin-bottom: 12px;">Stream songs or like your favorite tracks to build your personalized taste pattern.</div>
          <button type="button" id="btnModalTuneTaste" class="btn-save-taste" style="font-size: 0.82rem; padding: 8px 12px;">
            <span>Tune Preferences Now</span>
          </button>
        </div>
      `;
    }

    body.innerHTML = `
      <div style="display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; margin-bottom: 18px;">
        <div style="width: 76px; height: 76px; border-radius: 50%; overflow: hidden; background: var(--bg-card-elevated); border: 3px solid ${isCustomer ? 'var(--spotify-green)' : (isMember ? 'var(--emerald-primary)' : 'var(--discord-blurple)')}; display: flex; align-items: center; justify-content: center; font-size: 32px; color: var(--text-header); box-shadow: 0 4px 16px rgba(0,0,0,0.3);">
          ${currentUser.avatar && currentUser.avatar.length > 2 && currentUser.avatar !== "logo.png" ? `<img src="${currentUser.avatar}" style="width:100%;height:100%;object-fit:cover;">` : (currentUser.avatar || (currentUser.displayName || currentUser.username)[0].toUpperCase())}
        </div>
        <div>
          <h2 style="font-size: 1.35rem; font-weight: 800; color: var(--text-header); margin: 0;">${escapeHtml(currentUser.displayName || currentUser.username)}</h2>
          ${currentUser.email ? `<div style="font-size: 0.8rem; color: var(--text-secondary); margin-top: 3px;">✉️ ${escapeHtml(currentUser.email)}</div>` : ""}
          <div style="display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 6px;">
            <span style="font-size: 0.75rem; font-weight: 700; padding: 2px 8px; border-radius: 12px; background: rgba(255, 255, 255, 0.08); color: var(--text-primary); border: 1px solid rgba(255, 255, 255, 0.12);">
              ${isCustomer ? "✨ Personalized Account" : (currentUser.type === "discord" ? "Discord Member" : "Local Account")}
            </span>
          </div>
        </div>
      </div>

      <!-- Quick Listening Stats -->
      <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 16px;">
        <div class="taste-profile-stat">
          <div class="taste-profile-stat-val">${userFavorites.length}</div>
          <div class="taste-profile-stat-label">Liked Songs</div>
        </div>
        <div class="taste-profile-stat">
          <div class="taste-profile-stat-val">${BrowserPlayer.queue.length}</div>
          <div class="taste-profile-stat-label">Queue</div>
        </div>
        <div class="taste-profile-stat">
          <div class="taste-profile-stat-val">${listenedCount}</div>
          <div class="taste-profile-stat-label">Played</div>
        </div>
      </div>

      <!-- Taste Profile Pattern breakdown -->
      ${genresBarsHtml}

      <!-- Theme Selection Preference (Separate Dark / Light) -->
      <div style="background: var(--bg-card-elevated); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">
        <div>
          <div style="font-size: 0.86rem; font-weight: 700; color: var(--text-primary);">Interface Theme</div>
          <div style="font-size: 0.74rem; color: var(--text-secondary);">Separate Dark & Light Mode</div>
        </div>
        <div class="theme-switch-group" role="group" aria-label="Theme Selection">
          <button type="button" class="theme-choice-btn ${document.documentElement.getAttribute('data-theme') !== 'light' ? 'active' : ''}" data-set-theme="dark">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
            <span>Dark</span>
          </button>
          <button type="button" class="theme-choice-btn ${document.documentElement.getAttribute('data-theme') === 'light' ? 'active' : ''}" data-set-theme="light">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>
            <span>Light</span>
          </button>
        </div>
      </div>

      <!-- Continue Last Played Preference -->
      <div style="background: var(--bg-card-elevated); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">
        <div>
          <div style="font-size: 0.86rem; font-weight: 700; color: var(--text-primary);">Continue Last Played Music</div>
          <div style="font-size: 0.74rem; color: var(--text-secondary);">Resume last track on next app launch</div>
        </div>
        <label style="position: relative; display: inline-block; width: 44px; height: 24px; cursor: pointer; margin: 0;">
          <input type="checkbox" id="chkResumeOnLaunch" ${localStorage.getItem("ahm_resume_last_played") !== "false" ? "checked" : ""} style="opacity: 0; width: 0; height: 0; position: absolute;">
          <span style="position: absolute; cursor: pointer; inset: 0; background-color: ${localStorage.getItem("ahm_resume_last_played") !== "false" ? "var(--spotify-green)" : "rgba(255,255,255,0.2)"}; border-radius: 24px; transition: .2s;">
            <span style="position: absolute; content: ''; height: 18px; width: 18px; left: ${localStorage.getItem("ahm_resume_last_played") !== "false" ? "23px" : "3px"}; bottom: 3px; background-color: white; border-radius: 50%; transition: .2s;"></span>
          </span>
        </label>
      </div>

      <!-- YouTube Music & Google Sign-In Section -->
      <div style="background: var(--bg-card-elevated); border: 1px solid var(--border-medium); border-radius: 14px; padding: 12px 14px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px;">
        <div style="min-width:0;">
          <div style="font-size: 0.86rem; font-weight: 800; color: var(--text-primary);">Google &amp; YouTube Music</div>
          <div style="font-size: 0.74rem; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            ${(YtmClient.cookie || YtmClient.account?.authenticated) ? `Signed in as ${escapeHtml(YtmClient.account?.name || YtmClient.account?.email || "Google User")}` : "Sign in for YTM Liked Songs & Library"}
          </div>
        </div>
        ${(YtmClient.cookie || YtmClient.account?.authenticated)
          ? `<button type="button" id="btnProfileYtmDisconnect" class="btn-eq-reset" style="padding: 7px 12px; font-size: 0.76rem; white-space: nowrap;">Disconnect</button>`
          : `<button type="button" id="btnProfileYtmGoogleLogin" class="btn-google-ytm-signin" style="padding: 7px 14px; font-size: 0.76rem;">Google Login</button>`}
      </div>

      <!-- Backend Server Endpoint (Localhost or Custom URL, No Login Required) -->
      <div style="background: var(--bg-card-elevated); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 12px 14px; margin-bottom: 14px;">
        <div style="font-size: 0.86rem; font-weight: 700; color: var(--text-primary); margin-bottom: 4px;">Backend Server URL</div>
        <div style="font-size: 0.72rem; color: var(--text-secondary); margin-bottom: 8px;">Active: <code>${escapeHtml(getApiBaseUrl() || window.location.origin)}</code> (No login required)</div>
        <div style="display: flex; gap: 6px;">
          <input type="url" id="inputBackendServerUrl" class="auth-text-input" value="${escapeHtml(localStorage.getItem("ahm_server_url") || "")}" placeholder="http://127.0.0.1:3050" style="flex: 1; font-size: 0.8rem; padding: 8px 10px;">
          <button type="button" id="btnSaveBackendServerUrl" class="btn-save-taste" style="width: auto; padding: 8px 12px; font-size: 0.78rem;">Save</button>
          <button type="button" id="btnResetBackendServerUrl" class="btn-eq-reset" style="padding: 8px 10px; font-size: 0.78rem;">Auto</button>
        </div>
      </div>

      ${currentUser.type !== "guest" && currentUser.id !== "local_guest_default" ? `
      <div style="margin-top: 14px;">
        <button id="modalBtnLogout" class="btn-modal-logout" type="button" title="Switch back to Guest Mode">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
            <polyline points="16 17 21 12 16 7"></polyline>
            <line x1="21" y1="12" x2="9" y2="12"></line>
          </svg>
          <span>Return to Guest Mode</span>
        </button>
      </div>` : ""}
    `;

    document.getElementById("btnModalTuneTaste")?.addEventListener("click", () => {
      closeProfileModal();
      openTuneTasteModal();
    });

    document.getElementById("modalBtnLogout")?.addEventListener("click", handleLogout);
    document.getElementById("btnProfileYtmGoogleLogin")?.addEventListener("click", triggerGoogleYtMusicLogin);
    document.getElementById("btnProfileYtmDisconnect")?.addEventListener("click", logoutYtMusicAccount);

    document.getElementById("btnSaveBackendServerUrl")?.addEventListener("click", () => {
      const val = (document.getElementById("inputBackendServerUrl")?.value || "").trim();
      if (val && (val.startsWith("http://") || val.startsWith("https://"))) {
        localStorage.setItem("ahm_server_url", val.replace(/\/+$/, ""));
        showToast("Backend URL saved! Refreshing data...");
        initUserAuth();
        loadDailyRecommendations(false);
        openProfileModal();
      } else {
        showToast("Enter a valid http:// or https:// backend URL");
      }
    });

    document.getElementById("btnResetBackendServerUrl")?.addEventListener("click", () => {
      localStorage.removeItem("ahm_server_url");
      showToast("Backend URL reset to automatic detection");
      probeLocalBackendForNativeApp().then(() => {
        initUserAuth();
        openProfileModal();
      });
    });

    document.getElementById("chkResumeOnLaunch")?.addEventListener("change", (e) => {
      localStorage.setItem("ahm_resume_last_played", e.target.checked ? "true" : "false");
      showToast(e.target.checked ? "Enabled: Continue music on launch" : "Disabled: Start fresh on launch");
      openProfileModal();
    });

  } else {
    // Log In / Create Account with Email & Password (Default) & Discord Tab
    body.innerHTML = `
      <div style="text-align: center; margin-bottom: 14px;">
        <div style="display:flex; justify-content:center; margin-bottom: 8px;">
          <div style="width:44px; height:44px; border-radius:12px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); display:flex; align-items:center; justify-content:center; color:var(--text-primary);">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
          </div>
        </div>
        <h2 style="font-size: 1.25rem; font-weight: 800; color: var(--text-header); margin: 0 0 4px 0;">Sign In to Spy Sec Music</h2>
        <p style="font-size: 0.8rem; color: var(--text-secondary); margin: 0;">
          Log in with your email and password to sync your taste pattern and customized daily mixes.
        </p>
      </div>

      <!-- Main Navigation Tabs: Email Account vs Discord -->
      <div class="auth-tabs-row" style="margin-bottom: 12px;">
        <button type="button" class="auth-tab-btn active" id="tabBtnCustomer">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
          <span>Email & Password</span>
        </button>
        <button type="button" class="auth-tab-btn" id="tabBtnDiscord">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>
          <span>Discord Member</span>
        </button>
      </div>

      <!-- TAB 1 CONTENT: EMAIL & PASSWORD AUTH (SIGN IN OR CREATE ACCOUNT) -->
      <div id="tabContentCustomer" class="auth-form-card">
        <!-- Sub-Toggle: Sign In vs Create Account -->
        <div class="auth-switch-toggle">
          <button type="button" class="auth-switch-btn active" id="btnSwitchSignIn">Sign In</button>
          <button type="button" class="auth-switch-btn" id="btnSwitchCreate">Create Account</button>
        </div>

        <!-- FORM 1A: SIGN IN FORM (CYBER LOGIN COMPONENT MOUNT POINT) -->
        <div id="formSignInContainer" style="display: flex; flex-direction: column;">
          <!-- Dynamically populated by CyberLoginComponent -->
        </div>

        <!-- FORM 1B: CREATE ACCOUNT FORM -->
        <div id="formCreateContainer" style="display: none; flex-direction: column; gap: 10px;">
          <div>
            <label class="auth-field-label">
              <span>Email Address *</span>
            </label>
            <input type="email" id="inputRegEmail" class="auth-text-input input-green" placeholder="you@example.com" autocomplete="email">
          </div>
          <div>
            <label class="auth-field-label">
              <span>Password (at least 6 characters) *</span>
            </label>
            <div class="cyber-input-wrap">
              <input type="password" id="inputRegPassword" class="auth-text-input" placeholder="Create a secure password..." autocomplete="new-password" style="padding-right: 42px;">
              <button type="button" id="btnToggleRegPass" class="cyber-eye-toggle" aria-label="Toggle password visibility" title="Toggle password visibility">
                <svg id="iconRegEyeOpen" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
                <svg id="iconRegEyeSlash" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display: none;">
                  <path d="m9.88 9.88a3 3 0 1 0 4.24 4.24"></path>
                  <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path>
                  <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path>
                  <line x1="2" y1="2" x2="22" y2="22"></line>
                </svg>
              </button>
            </div>
          </div>
          <div>
            <label class="auth-field-label">
              <span>Your Name / Display Name (Optional)</span>
            </label>
            <input type="text" id="inputRegDisplayName" class="auth-text-input" placeholder="e.g. Aswad, MusicLover...">
          </div>

          <!-- Avatar Selector -->
          <div>
            <label class="auth-field-label">
              <span>Pick Your Avatar</span>
            </label>
            <div class="avatar-pick-grid" id="regAvatarPicker">
              <button type="button" class="avatar-pick-item selected" data-avatar="🎧" title="Audiophile">🎧</button>
              <button type="button" class="avatar-pick-item" data-avatar="🌙" title="Sufi Soul">🌙</button>
              <button type="button" class="avatar-pick-item" data-avatar="⚡" title="Beatmaker">⚡</button>
              <button type="button" class="avatar-pick-item" data-avatar="🎵" title="Melodic">🎵</button>
              <button type="button" class="avatar-pick-item" data-avatar="🌟" title="Superfan">🌟</button>
              <button type="button" class="avatar-pick-item" data-avatar="🎙️" title="Vocalist">🎙️</button>
            </div>
          </div>

          <!-- Preferred Starting Genres Multi-Select -->
          <div>
            <label class="auth-field-label">
              <span>What music genres do you love? (Used for today's mix)</span>
            </label>
            <div class="genre-pick-grid" id="regGenrePicker">
              <button type="button" class="genre-pick-chip selected" data-genre="bollywood">Bollywood</button>
              <button type="button" class="genre-pick-chip selected" data-genre="romantic">Romantic</button>
              <button type="button" class="genre-pick-chip selected" data-genre="sufi">Sufi & Qawwali</button>
              <button type="button" class="genre-pick-chip" data-genre="punjabi">Punjabi</button>
              <button type="button" class="genre-pick-chip" data-genre="indie">Indie</button>
              <button type="button" class="genre-pick-chip" data-genre="lofi">Lo-Fi</button>
              <button type="button" class="genre-pick-chip" data-genre="quran">Quran & Tilawat</button>
            </div>
          </div>

          <div id="authRegError" class="auth-error-notice" style="display:none;"></div>
          <button type="button" id="btnExecuteRegister" class="btn-save-taste" style="margin-top: 4px;">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><line x1="20" y1="8" x2="20" y2="14"></line><line x1="23" y1="11" x2="17" y2="11"></line></svg>
            <span>Create Account & Save My Taste</span>
          </button>
          <div style="text-align: center; margin-top: 6px;">
            <span style="font-size: 0.78rem; color: var(--text-secondary);">Already have an account? </span>
            <button type="button" id="btnLinkToSignIn" style="background: none; border: none; color: var(--spotify-green); font-size: 0.78rem; font-weight: 700; cursor: pointer; text-decoration: underline; padding: 0;">Sign in</button>
          </div>
        </div>
      </div>

      <!-- TAB 2 CONTENT: DISCORD MEMBER VERIFICATION -->
      <div id="tabContentDiscord" class="auth-form-card" style="display: none;">
        <div>
          <label class="auth-field-label">
            <span>Discord User ID or Username</span>
          </label>
          <div style="font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 8px;">
            Directly verifies your membership in the Spy Sec Music server with instant bot permissions.
          </div>
          <input type="text" id="modalInputDiscordQuery" class="auth-text-input" placeholder="e.g. thruxun, painfuego, or 18-digit Discord ID...">
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px;">
          <span style="font-size: 0.72rem; font-weight: 700; color: var(--text-secondary); text-transform: uppercase;">Quick Select Member:</span>
          <div class="server-members-scroll" id="serverMembersChipsList">
            <span style="font-size: 0.75rem; color: var(--text-subdued);">Loading members...</span>
          </div>
        </div>

        <div id="modalDiscordAuthErr" class="auth-error-notice" style="display:none;"></div>

        <button type="button" id="modalBtnDiscordSubmit" class="auth-submit-btn btn-discord">
          <span>Verify & Log In (Full Access)</span>
        </button>
      </div>
    `;

    // 1. Tab switching: Email Account vs Discord
    const tabCustomer = document.getElementById("tabBtnCustomer");
    const tabDiscord = document.getElementById("tabBtnDiscord");
    const contentCustomer = document.getElementById("tabContentCustomer");
    const contentDiscord = document.getElementById("tabContentDiscord");

    tabCustomer?.addEventListener("click", () => {
      tabCustomer.classList.add("active");
      tabDiscord.classList.remove("active");
      if (contentCustomer) contentCustomer.style.display = "flex";
      if (contentDiscord) contentDiscord.style.display = "none";
      document.getElementById("inputSignInEmail")?.focus();
    });

    tabDiscord?.addEventListener("click", () => {
      tabDiscord.classList.add("active");
      tabCustomer.classList.remove("active");
      if (contentCustomer) contentCustomer.style.display = "none";
      if (contentDiscord) contentDiscord.style.display = "flex";
      document.getElementById("modalInputDiscordQuery")?.focus();
    });

    // 2. Sub-Toggle: Sign In vs Create Account
    const btnSwitchSignIn = document.getElementById("btnSwitchSignIn");
    const btnSwitchCreate = document.getElementById("btnSwitchCreate");
    const formSignIn = document.getElementById("formSignInContainer");
    const formCreate = document.getElementById("formCreateContainer");

    const switchToSignIn = () => {
      btnSwitchSignIn?.classList.add("active");
      btnSwitchCreate?.classList.remove("active");
      if (formSignIn) formSignIn.style.display = "flex";
      if (formCreate) formCreate.style.display = "none";
      document.getElementById("inputSignInEmail")?.focus();
    };

    const switchToCreate = () => {
      btnSwitchCreate?.classList.add("active");
      btnSwitchSignIn?.classList.remove("active");
      if (formSignIn) formSignIn.style.display = "none";
      if (formCreate) formCreate.style.display = "flex";
      document.getElementById("inputRegEmail")?.focus();
    };

    btnSwitchSignIn?.addEventListener("click", switchToSignIn);
    btnSwitchCreate?.addEventListener("click", switchToCreate);
    document.getElementById("btnLinkToCreate")?.addEventListener("click", switchToCreate);
    document.getElementById("btnLinkToSignIn")?.addEventListener("click", switchToSignIn);

    // 3. Avatar Picker Handler
    document.querySelectorAll("#regAvatarPicker .avatar-pick-item").forEach(item => {
      item.addEventListener("click", () => {
        document.querySelectorAll("#regAvatarPicker .avatar-pick-item").forEach(i => i.classList.remove("selected"));
        item.classList.add("selected");
        regSelectedAvatar = item.getAttribute("data-avatar") || "🎧";
      });
    });

    // 4. Starting Genre Multi-Select Handler
    document.querySelectorAll("#regGenrePicker .genre-pick-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const g = chip.getAttribute("data-genre");
        if (regSelectedGenres.has(g)) {
          regSelectedGenres.delete(g);
          chip.classList.remove("selected");
        } else {
          regSelectedGenres.add(g);
          chip.classList.add("selected");
        }
      });
    });

    // 5. Mount Professional Cyber Login Component
    if (formSignIn) {
      if (typeof CyberLoginComponent !== "undefined") {
        new CyberLoginComponent({
          container: formSignIn,
          onSuccess: async (user, token) => {
            try {
              if (token) {
                localStorage.setItem("ahm_session_token", token);
                localStorage.setItem("auth_token", token);
                if (window.AuthService) {
                  await AuthService.Storage.setItem(AuthService.Storage.TOKEN_KEY, token);
                }
              }
              currentUser = user;
              localStorage.setItem("ahm_cached_user", JSON.stringify(user));
              updateUserProfileUI();
              await loadUserFavorites();
              await loadUserQueue();
              await loadDailyRecommendations(true);
              saveUserVault();
              closeProfileModal();
              showToast(`Welcome back, ${user.displayName || user.email}! Terminal authenticated.`);
            } catch (postErr) {
              console.error("Post-login UI setup error:", postErr);
              closeProfileModal();
              showToast("Welcome back! Logged in successfully.");
            }
          },
          onSwitchToRegister: () => {
            switchToCreate();
          },
          onToast: (msg) => showToast(msg)
        });
      }
    }

    // Password Eye Toggle for Registration Form
    const btnToggleRegPass = document.getElementById("btnToggleRegPass");
    const inputRegPassword = document.getElementById("inputRegPassword");
    let isRegPassVisible = false;
    if (btnToggleRegPass && inputRegPassword) {
      btnToggleRegPass.addEventListener("click", () => {
        isRegPassVisible = !isRegPassVisible;
        inputRegPassword.type = isRegPassVisible ? "text" : "password";
        const eyeOpen = document.getElementById("iconRegEyeOpen");
        const eyeSlash = document.getElementById("iconRegEyeSlash");
        if (eyeOpen) eyeOpen.style.display = isRegPassVisible ? "none" : "block";
        if (eyeSlash) eyeSlash.style.display = isRegPassVisible ? "block" : "none";
      });
    }

    // 6. Registration Action (Email & Password)
    const executeCustomerRegister = async () => {
      const eInp = document.getElementById("inputRegEmail");
      const pInp = document.getElementById("inputRegPassword");
      const dInp = document.getElementById("inputRegDisplayName");
      const err = document.getElementById("authRegError");

      const email = eInp ? eInp.value.trim() : "";
      const password = pInp ? pInp.value : "";
      const displayName = dInp ? dInp.value.trim() : "";

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!email || !emailRegex.test(email)) {
        if (err) {
          err.textContent = "Please enter a valid email address (e.g. you@example.com).";
          err.style.display = "block";
        }
        return;
      }

      if (!password || password.length < 6) {
        if (err) {
          err.textContent = "Password must be at least 6 characters long.";
          err.style.display = "block";
        }
        return;
      }
      if (err) err.style.display = "none";

      const regBtn = document.getElementById("btnExecuteRegister");
      const origBtnHtml = regBtn ? regBtn.innerHTML : "";
      if (regBtn) {
        regBtn.disabled = true;
        regBtn.innerHTML = `
          <svg class="cyber-spinner" viewBox="0 0 24 24" fill="none" style="width: 16px; height: 16px; stroke: currentColor; animation: cyberSpin 0.65s linear infinite;">
            <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5" stroke-dasharray="42" stroke-dashoffset="14" stroke-linecap="round"></circle>
          </svg>
          <span>Creating Account...</span>
        `;
      }

      let res, data;
      try {
        res = await fetch(resolveApiUrl("/api/user/register"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password,
            displayName,
            avatar: regSelectedAvatar,
            preferredGenres: Array.from(regSelectedGenres)
          })
        });
        data = await res.json();
      } catch (e) {
        console.error("Registration request error:", e);
        if (regBtn) {
          regBtn.disabled = false;
          regBtn.innerHTML = origBtnHtml;
        }
        if (err) {
          err.textContent = "Network error communicating with server. Please verify the server is running.";
          err.style.display = "block";
        }
        return;
      }

      if (regBtn) {
        regBtn.disabled = false;
        regBtn.innerHTML = origBtnHtml;
      }

      if (data && data.success && data.user) {
        try {
          if (data.token) localStorage.setItem("ahm_session_token", data.token);
          currentUser = data.user;
          localStorage.setItem("ahm_cached_user", JSON.stringify(data.user));
          updateUserProfileUI();
          await loadUserFavorites();
          await loadUserQueue();
          await loadDailyRecommendations(true);
          saveUserVault();
          closeProfileModal();
          showToast(`Account created! Welcome, ${data.user.displayName || data.user.email}! Today's taste mix is ready.`);
        } catch (postErr) {
          console.error("Post-register UI setup error:", postErr);
          closeProfileModal();
          showToast("Account created successfully!");
        }
      } else {
        if (err) {
          err.textContent = (data && data.error) ? data.error : "Registration failed. Try a different email.";
          err.style.display = "block";
        }
      }
    };

    document.getElementById("btnExecuteRegister")?.addEventListener("click", executeCustomerRegister);
    document.getElementById("inputRegPassword")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") executeCustomerRegister();
    });
    document.getElementById("inputRegEmail")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") document.getElementById("inputRegPassword")?.focus();
    });

    // 7. Populate Discord Server Member Chips
    (async () => {
      try {
        const res = await fetch(resolveApiUrl("/api/auth/server-members"));
        const data = await res.json();
        const chipsContainer = document.getElementById("serverMembersChipsList");
        if (chipsContainer && data.success && Array.isArray(data.members) && data.members.length > 0) {
          chipsContainer.innerHTML = "";
          data.members.slice(0, 14).forEach(m => {
            const chip = document.createElement("button");
            chip.type = "button";
            chip.className = "server-member-chip";
            chip.innerHTML = `
              <img src="${m.avatar || 'logo.png'}">
              <span>${escapeHtml(m.displayName || m.username)}</span>
            `;
            chip.addEventListener("click", () => {
              const inp = document.getElementById("modalInputDiscordQuery");
              if (inp) {
                inp.value = m.id || m.username;
                executeDiscordAuth(m.id || m.username);
              }
            });
            chipsContainer.appendChild(chip);
          });
        }
      } catch(e) {}
    })();

    // 8. Discord Member Submit
    const executeDiscordAuth = async (queryVal) => {
      const inp = document.getElementById("modalInputDiscordQuery");
      const err = document.getElementById("modalDiscordAuthErr");
      const btn = document.getElementById("modalBtnDiscordSubmit");
      const q = queryVal || (inp ? inp.value.trim() : "");
      if (!q) {
        if (err) {
          err.textContent = "Please enter a Discord User ID or Username";
          err.style.display = "block";
        }
        return;
      }
      if (err) err.style.display = "none";
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Verifying membership...";
      }

      try {
        const res = await fetch(resolveApiUrl("/api/auth/discord-verify"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: q })
        });
        const data = await res.json();
        if (data.success && data.isServerMember) {
          if (data.token) localStorage.setItem("ahm_session_token", data.token);
          currentUser = data.user;
          localStorage.setItem("ahm_cached_user", JSON.stringify(data.user));
          updateUserProfileUI();
          await loadUserFavorites();
          await loadUserQueue();
          await loadDailyRecommendations(true);
          saveUserVault();
          closeProfileModal();
          showToast(`Welcome, ${data.user.displayName}! Verified server member.`);
        } else {
          if (err) {
            err.textContent = data.error || "User was not found in Discord server.";
            err.style.display = "block";
          }
        }
      } catch (e) {
        if (err) {
          err.textContent = "Network error communicating with server.";
          err.style.display = "block";
        }
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Verify & Log In (Full Access)";
        }
      }
    };

    document.getElementById("modalBtnDiscordSubmit")?.addEventListener("click", () => executeDiscordAuth());
    document.getElementById("modalInputDiscordQuery")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") executeDiscordAuth();
    });
  }

  // Mobile Server Link & Legal Information Section
  const serverBox = document.createElement("div");
  serverBox.style.cssText = "margin-top: 18px; border-top: 1px solid var(--border-subtle); padding-top: 14px;";
  serverBox.innerHTML = `
    <div style="background: var(--bg-card-elevated); border: 1px solid var(--border-subtle); border-radius: 10px; padding: 14px; margin-bottom: 12px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
        <span style="font-size: 0.84rem; font-weight: 700; color: var(--text-header); display: flex; align-items: center; gap: 8px;">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12.55a11 11 0 0 1 14.08 0"></path><path d="M1.42 9a16 16 0 0 1 21.16 0"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg>
          <span>Server Connection (Built-in Cloud)</span>
        </span>
        <span id="mobileServerStatusBadge" style="font-size: 0.72rem; font-weight: 700; padding: 3px 9px; border-radius: 12px; background: var(--emerald-soft); color: var(--emerald);">
          ● Connected
        </span>
      </div>
      <p style="font-size: 0.76rem; color: var(--text-secondary); margin: 0 0 10px 0; line-height: 1.45;">
        Built-in Server: <strong style="color: var(--emerald); font-family: monospace;">https://track-finder.onrender.com</strong>
        <br><span style="color: var(--text-subdued); font-size: 0.72rem;">Live streaming audio, queue sync, search, and playlists are pre-wired. No setup required.</span>
      </p>
      <div style="display: flex; gap: 8px; margin-bottom: 8px;">
        <input type="text" id="inputMobileServerUrl" placeholder="https://track-finder.onrender.com" value="${escapeHtml(localStorage.getItem('ahm_server_url') || '')}" style="flex: 1; background: var(--bg-surface); border: 1px solid var(--border-medium); color: var(--text-primary); padding: 7px 10px; border-radius: 6px; font-size: 0.78rem;">
        <button id="btnSaveMobileServerUrl" type="button" style="background: var(--text-primary); color: var(--bg-canvas); border: none; padding: 7px 12px; border-radius: 6px; font-weight: 700; font-size: 0.78rem; cursor: pointer; white-space: nowrap;">Save & Test</button>
      </div>
      <div style="display: flex; gap: 8px; align-items: center;">
        <button id="btnUseBuiltInServer" type="button" style="background: var(--bg-surface); border: 1px solid var(--border-medium); color: var(--text-primary); padding: 5px 10px; border-radius: 6px; font-size: 0.72rem; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px;">
          <span>⚡ Reset to Built-in Server</span>
        </button>
      </div>
    </div>

    <!-- Legal Links -->
    <div style="display: flex; justify-content: center; gap: 14px; font-size: 0.74rem; color: var(--text-subdued);">
      <a href="/terms-of-service" target="_blank" style="color: var(--text-subdued); text-decoration: none;">Terms of Service</a>
      <span style="color: var(--border-medium);">•</span>
      <a href="/privacy-policy" target="_blank" style="color: var(--text-subdued); text-decoration: none;">Privacy Policy</a>
    </div>
  `;
  body.appendChild(serverBox);

  async function testServerConnection() {
    const badge = document.getElementById("mobileServerStatusBadge");
    if (badge) {
      badge.textContent = "Testing...";
      badge.style.color = "var(--text-secondary)";
      badge.style.background = "var(--bg-surface)";
    }
    try {
      const res = await fetch(resolveApiUrl("/api/state"));
      if (res.ok) {
        if (badge) {
          badge.textContent = "● Connected";
          badge.style.color = "var(--emerald)";
          badge.style.background = "var(--emerald-soft)";
        }
      } else {
        if (badge) {
          badge.textContent = "▲ Error";
          badge.style.color = "var(--text-secondary)";
        }
      }
    } catch (err) {
      if (badge) {
        badge.textContent = "✕ Offline";
        badge.style.color = "var(--danger)";
        badge.style.background = "rgba(239, 68, 68, 0.15)";
      }
    }
  }

  document.getElementById("btnUseBuiltInServer")?.addEventListener("click", () => {
    localStorage.removeItem("ahm_server_url");
    const input = document.getElementById("inputMobileServerUrl");
    if (input) input.value = "";
    showToast("Connected to built-in server: https://track-finder.onrender.com");
    testServerConnection();
  });

  document.getElementById("btnSaveMobileServerUrl")?.addEventListener("click", async () => {
    const val = (document.getElementById("inputMobileServerUrl")?.value || "").trim();
    if (val) {
      if (!val.startsWith("http://") && !val.startsWith("https://")) {
        showToast("Invalid URL! Must start with http:// or https:// (e.g. https://track-finder.onrender.com). Do not paste terminal commands here.");
        const badge = document.getElementById("mobileServerStatusBadge");
        if (badge) {
          badge.textContent = "✕ Invalid URL";
          badge.style.color = "var(--danger)";
        }
        return;
      }
      localStorage.setItem("ahm_server_url", val.replace(/\/+$/, ""));
      showToast(`Server address saved: ${val}`);
    } else {
      localStorage.removeItem("ahm_server_url");
      showToast("Reverted to built-in server: https://track-finder.onrender.com");
    }
    await testServerConnection();
  });

  modal.style.display = "flex";
}

// ==========================================================================
// TUNE MUSIC TASTE MODAL (CUSTOMIZE GENRES & FAVORITE ARTISTS)
// ==========================================================================
let tuneTasteSelectedGenres = new Set();

function openTuneTasteModal() {
  const modal = document.getElementById("modalTuneTaste");
  const body = document.getElementById("tuneTasteModalBody");
  if (!modal || !body) return;

  // Initialize selected genres from cached storage, user taste profile or defaults
  let cachedPrefs = null;
  try {
    const raw = localStorage.getItem("ahm_user_taste_preferences");
    if (raw) cachedPrefs = JSON.parse(raw);
  } catch(e) {}
  const userPrefs = (Array.isArray(cachedPrefs?.preferredGenres) && cachedPrefs.preferredGenres.length > 0)
    ? cachedPrefs.preferredGenres
    : ((currentUser?.tasteProfile?.preferredGenres) || (userTasteProfile?.preferredGenres) || ["bollywood", "romantic", "sufi"]);
  tuneTasteSelectedGenres = new Set(userPrefs);

  const curArtists = cachedPrefs?.favoriteArtists?.join(", ") || (currentUser?.tasteProfile?.topArtists || userTasteProfile?.topArtists || []).map(a => a.artist || a.key || a).join(", ");

  body.innerHTML = `
    <div style="margin-bottom: 16px;">
      <div style="font-size: 0.88rem; font-weight: 700; color: var(--text-primary); margin-bottom: 4px;">Choose Your Preferred Genres</div>
      <div style="font-size: 0.78rem; color: var(--text-secondary); margin-bottom: 12px;">
        Tap genres to include in your daily rotation. The engine recalibrates your homepage mixes immediately.
      </div>

      <div class="genre-pick-grid" id="tuneGenreChips">
        <button type="button" class="genre-pick-chip ${tuneTasteSelectedGenres.has('bollywood') ? 'selected' : ''}" data-genre="bollywood">Bollywood</button>
        <button type="button" class="genre-pick-chip ${tuneTasteSelectedGenres.has('romantic') ? 'selected' : ''}" data-genre="romantic">Romantic & Chill</button>
        <button type="button" class="genre-pick-chip ${tuneTasteSelectedGenres.has('sufi') ? 'selected' : ''}" data-genre="sufi">Sufi & Qawwali</button>
        <button type="button" class="genre-pick-chip ${tuneTasteSelectedGenres.has('punjabi') ? 'selected' : ''}" data-genre="punjabi">Punjabi Hits</button>
        <button type="button" class="genre-pick-chip ${tuneTasteSelectedGenres.has('indie') ? 'selected' : ''}" data-genre="indie">Indian Indie</button>
        <button type="button" class="genre-pick-chip ${tuneTasteSelectedGenres.has('lofi') ? 'selected' : ''}" data-genre="lofi">Lo-Fi Beats</button>
        <button type="button" class="genre-pick-chip ${tuneTasteSelectedGenres.has('quran') ? 'selected' : ''}" data-genre="quran">Quran & Tilawat</button>
        <button type="button" class="genre-pick-chip ${tuneTasteSelectedGenres.has('islamic') ? 'selected' : ''}" data-genre="islamic">Islamic Vocal</button>
      </div>
    </div>

    <div style="margin-bottom: 16px;">
      <label class="auth-field-label">
        <span>Favorite Artists (Optional, Comma Separated)</span>
      </label>
      <input type="text" id="tuneInputArtists" class="auth-text-input" placeholder="e.g. Arijit Singh, Atif Aslam, Pritam..." value="${escapeHtml(curArtists)}">
    </div>

    <div class="taste-info-banner">
      💡 <strong>Everyday Rotation</strong>: Your selected preferences weight your Daily Mix 1, Daily Discovery, and 2x4 Quick Access grid. Changes update immediately!
    </div>

    <button type="button" id="btnSaveTasteCalibration" class="btn-save-taste">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
      <span>Save Preferences & Update Homepage Tracks</span>
    </button>
  `;

  // Genre chip click handler
  document.querySelectorAll("#tuneGenreChips .genre-pick-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const g = chip.getAttribute("data-genre");
      if (tuneTasteSelectedGenres.has(g)) {
        tuneTasteSelectedGenres.delete(g);
        chip.classList.remove("selected");
      } else {
        tuneTasteSelectedGenres.add(g);
        chip.classList.add("selected");
      }
    });
  });

  // Save Taste Calibration
  document.getElementById("btnSaveTasteCalibration")?.addEventListener("click", async () => {
    const artistsVal = (document.getElementById("tuneInputArtists")?.value || "").trim();
    const artistsArr = artistsVal.split(",").map(a => a.trim()).filter(Boolean);
    const genresArr = Array.from(tuneTasteSelectedGenres);
    const token = localStorage.getItem("ahm_session_token");

    // Persist immediately in localStorage so client is always updated
    try {
      localStorage.setItem("ahm_user_taste_preferences", JSON.stringify({
        preferredGenres: genresArr,
        favoriteArtists: artistsArr
      }));
      if (userTasteProfile) {
        userTasteProfile.preferredGenres = genresArr;
      }
    } catch(e) {}

    closeTuneTasteModal();

    try {
      const res = await fetch(resolveApiUrl("/api/user/taste/calibrate"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          preferredGenres: genresArr,
          favoriteArtists: artistsArr
        })
      });
      const data = await res.json();
      if (data && data.success && data.recommendations) {
        userDailyRecommendations = data.recommendations;
        window.userDailyRecommendations = data.recommendations;
        if (data.tasteProfile) {
          userTasteProfile = data.tasteProfile;
          window.userTasteProfile = data.tasteProfile;
        }
        renderPersonalizedHomepage();
      } else {
        await loadDailyRecommendations(true);
      }
      showToast("Taste updated! Today's homepage mixes recalculated.");
    } catch (e) {
      await loadDailyRecommendations(true);
      showToast("Taste saved! Homepage mixes refreshed.");
    }
  });

  modal.style.display = "flex";
}

function closeTuneTasteModal() {
  const modal = document.getElementById("modalTuneTaste");
  if (modal) modal.style.display = "none";
}

function closeProfileModal() {
  const modal = document.getElementById("modalUserProfile");
  if (modal) modal.style.display = "none";
}

// ==========================================================================
// UI UPDATE ENGINES (PLAYER BAR, RIGHT PANEL, MOBILE PILL)
// ==========================================================================
function updateUIWithTrack(track, isPlaying = false) {
  const playerArt = document.getElementById("playerTrackImg");
  const playerTitle = document.getElementById("playerTrackTitle");
  const playerArtist = document.getElementById("playerTrackArtist");

  const rightArt = document.getElementById("rightTrackArt");
  const rightTitle = document.getElementById("rightTrackTitle");
  const rightArtist = document.getElementById("rightTrackAuthor");

  const mobileImg = document.getElementById("mobilePlayerImg");
  const mobileTitle = document.getElementById("mobilePlayerTitle");
  const mobileArtist = document.getElementById("mobilePlayerArtist");

  const expImg = document.getElementById("expandedTrackImg");
  const expTitle = document.getElementById("expandedTrackTitle");
  const expArtist = document.getElementById("expandedTrackArtist");
  const expBackdrop = document.getElementById("expandedBackdrop");

  if (track) {
    const title = track.title || track.info?.title || "Unknown Track";
    const author = track.author || track.info?.author || "Artist";
    const art = getTrackArtwork(track);

    if (playerArt) {
      if (playerArt.getAttribute("src") !== art) playerArt.src = art;
    }
    if (playerTitle) playerTitle.textContent = title;
    if (playerArtist) playerArtist.textContent = author;

    if (rightArt) {
      if (rightArt.getAttribute("src") !== art) rightArt.src = art;
    }
    if (rightTitle) rightTitle.textContent = title;
    if (rightArtist) rightArtist.textContent = author;

    if (mobileImg) {
      if (mobileImg.getAttribute("src") !== art) mobileImg.src = art;
    }
    if (mobileTitle) mobileTitle.textContent = title;
    if (mobileArtist) mobileArtist.textContent = author;

    if (expImg) {
      if (expImg.getAttribute("src") !== art) expImg.src = art;
    }
    if (expTitle) expTitle.textContent = title;
    if (expArtist) expArtist.textContent = author;
    if (expBackdrop) expBackdrop.style.backgroundImage = `url("${art}")`;

    // Dynamic browser tab title
    try {
      const cleanTitle = (title || "").replace(/\s+/g, " ").trim();
      const cleanAuthor = (author || "").replace(/\s+/g, " ").trim();
      document.title = `${isPlaying ? "▶ " : "⏸ "}${cleanTitle} • ${cleanAuthor} | SimpleMusic`;
    } catch (_) {}
  } else {
    if (playerTitle) playerTitle.textContent = "Web Browser Ready";
    if (playerArtist) playerArtist.textContent = "Select a song or playlist";
    if (playerArt) playerArt.src = "logo.png";

    if (rightTitle) rightTitle.textContent = "Ready to Play";
    if (rightArtist) rightArtist.textContent = "Select a song or playlist";
    if (rightArt) rightArt.src = "logo.png";

    if (mobileTitle) mobileTitle.textContent = "SimpleMusic Ready";
    if (mobileArtist) mobileArtist.textContent = "Select a song";
    if (mobileImg) mobileImg.src = "logo.png";

    if (expTitle) expTitle.textContent = "SimpleMusic Ready";
    if (expArtist) expArtist.textContent = "Select a song or playlist";
    if (expImg) expImg.src = "logo.png";
    if (expBackdrop) expBackdrop.style.backgroundImage = `url("logo.png")`;

    try {
      document.title = "SimpleMusic — Stream Music & Synced Lyrics Without Login";
    } catch (_) {}
  }

  if (typeof updateRadioUI === "function") updateRadioUI();
  updatePlayPauseIcons(isPlaying);
}

function updateRadioUI() {
  const isRadio = Boolean(BrowserPlayer.isRadioActive);
  const isAutoplay = Boolean(BrowserPlayer.autoplayRadioEnabled);
  const seed = BrowserPlayer.activeRadioSeed;
  const current = BrowserPlayer.currentTrack;

  // 1. Expanded Header: Subhead indicator & Station Name
  const expSubhead = document.getElementById("expandedSubhead");
  const expSourceName = document.getElementById("expandedSourceName");
  if (expSubhead) {
    if (isRadio) {
      expSubhead.innerHTML = '<span class="radio-pulse-dot"></span> PLAYING FROM RADIO';
      expSubhead.style.color = "var(--emerald, #FFFFFF)";
    } else {
      expSubhead.textContent = "PLAYING FROM";
      expSubhead.style.color = "";
    }
  }
  if (expSourceName) {
    if (isRadio && seed) {
      const seedName = seed.title || seed.info?.title || "Artist";
      expSourceName.textContent = `${seedName} Radio`;
    } else if (!isRadio) {
      expSourceName.textContent = "Spy Sec Music Hub";
    }
  }

  // 2. Expanded Header Antenna / Radio Action Button
  const btnExpRadio = document.getElementById("btnExpandedRadio");
  if (btnExpRadio) {
    btnExpRadio.classList.toggle("active", isRadio);
    if (isRadio) {
      btnExpRadio.setAttribute("title", `Playing ${seed?.title || "Song"} Radio (Tap to change)`);
    } else {
      btnExpRadio.setAttribute("title", "Go to Song Radio (Spotify Infinite Radio)");
    }
  }

  // 3. Expanded Radio Quick-Launch Pill
  const btnExpRadioPill = document.getElementById("btnExpandedRadioPill");
  const expRadioPillText = document.getElementById("expandedRadioPillText");
  if (btnExpRadioPill) {
    btnExpRadioPill.classList.toggle("active", isRadio);
  }
  if (expRadioPillText) {
    if (isRadio && seed) {
      const shortName = seed.title ? (seed.title.length > 20 ? seed.title.substring(0, 18) + "…" : seed.title) : "Live";
      expRadioPillText.textContent = `🟢 Radio: ${shortName}`;
    } else if (current && current.title) {
      const shortTitle = current.title.length > 16 ? current.title.substring(0, 15) + "…" : current.title;
      expRadioPillText.textContent = `Start ${shortTitle} Radio`;
    } else {
      expRadioPillText.textContent = "Start Spotify Radio";
    }
  }

  // 4. Expanded Radio Autoplay Toggle Button & Status Text
  const btnExpAutoplay = document.getElementById("btnExpandedRadioAutoplay");
  const expAutoplayStatusText = document.getElementById("expandedAutoplayStatusText");
  if (btnExpAutoplay) {
    btnExpAutoplay.classList.toggle("active", isAutoplay);
  }
  if (expAutoplayStatusText) {
    expAutoplayStatusText.textContent = isAutoplay ? "Autoplay Radio: ON" : "Autoplay Radio: OFF";
  }

  // 5. Also sync bottom bar / queue view radio buttons if present
  const btnQueueAutoplay = document.getElementById("btnToggleAutoplay");
  if (btnQueueAutoplay) {
    btnQueueAutoplay.classList.toggle("active", isAutoplay);
    const span = btnQueueAutoplay.querySelector("span:not(.radio-pulse-dot)");
    if (span) span.textContent = `Autoplay Radio: ${isAutoplay ? "On" : "Off"}`;
  }
}
window.updateRadioUI = updateRadioUI;

function updatePlayPauseIcons(isPlaying) {
  const svg = document.getElementById("mainPlayPauseSvg");
  const mobileBtn = document.getElementById("btnMobilePlayPause");
  const expSvg = document.getElementById("expandedPlayPauseSvg");
  const expOverlay = document.getElementById("expandedNowPlayingOverlay");
  const visualizer = document.getElementById("rightVisualizerBars");

  // Vinyl Discs & Soundwave Equalizers
  const vinylDiscs = document.querySelectorAll(".vivo-vinyl-disc");
  const equalizers = document.querySelectorAll(".vivo-equalizer");

  // Play button wrappers
  const mainBtn = document.getElementById("btnMainPlayPause");
  const expBtn = document.getElementById("btnExpandedPlayPause");

  const isBuffering = Boolean(BrowserPlayer.isBuffering);

  // Toggle buffering animation classes on all play buttons
  [mainBtn, mobileBtn, expBtn].forEach(el => {
    if (el) el.classList.toggle("is-buffering", isBuffering);
  });

  const spinnerPaths = '<circle class="spinner-track" cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.6" opacity="0.25"/><circle class="spinner-head" cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="59" stroke-dashoffset="40"/>';
  const pausePaths = '<path d="M2.7 1a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7H2.7zm8 0a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-2.6z"/>';
  const playPaths = '<path d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z"/>';

  if (isBuffering) {
    if (svg) {
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.classList.add("buffering-spinner-svg");
      svg.innerHTML = spinnerPaths;
    }
    if (mobileBtn) {
      mobileBtn.innerHTML = `<svg class="buffering-spinner-svg" viewBox="0 0 24 24" width="16" height="16">${spinnerPaths}</svg>`;
    }
    if (expSvg) {
      expSvg.setAttribute("viewBox", "0 0 24 24");
      expSvg.classList.add("buffering-spinner-svg");
      expSvg.innerHTML = spinnerPaths;
    }

    if (expOverlay) expOverlay.classList.remove("playing");
    if (visualizer) visualizer.classList.remove("playing");
    equalizers.forEach(eq => eq.classList.remove("playing"));

    // Pause vinyl disc rotation while waiting for audio network chunks
    vinylDiscs.forEach(d => {
      d.classList.remove("vivo-vinyl-spinning");
      d.classList.add("vivo-vinyl-paused");
    });
  } else if (isPlaying) {
    if (svg) {
      svg.setAttribute("viewBox", "0 0 16 16");
      svg.classList.remove("buffering-spinner-svg");
      svg.innerHTML = pausePaths;
    }
    if (mobileBtn) {
      mobileBtn.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14">${pausePaths}</svg>`;
    }
    if (expSvg) {
      expSvg.setAttribute("viewBox", "0 0 16 16");
      expSvg.classList.remove("buffering-spinner-svg");
      expSvg.innerHTML = pausePaths;
    }
    if (expOverlay) expOverlay.classList.add("playing");
    if (visualizer) visualizer.classList.add("playing");

    // Spin vinyl discs smoothly
    vinylDiscs.forEach(d => {
      d.classList.remove("vivo-vinyl-paused");
      d.classList.add("vivo-vinyl-spinning");
    });
    // Animate soundwave equalizer bars
    equalizers.forEach(eq => eq.classList.add("playing"));
  } else {
    if (svg) {
      svg.setAttribute("viewBox", "0 0 16 16");
      svg.classList.remove("buffering-spinner-svg");
      svg.innerHTML = playPaths;
    }
    if (mobileBtn) {
      mobileBtn.innerHTML = `<svg viewBox="0 0 16 16" width="14" height="14">${playPaths}</svg>`;
    }
    if (expSvg) {
      expSvg.setAttribute("viewBox", "0 0 16 16");
      expSvg.classList.remove("buffering-spinner-svg");
      expSvg.innerHTML = playPaths;
    }
    if (expOverlay) expOverlay.classList.remove("playing");
    if (visualizer) visualizer.classList.remove("playing");

    // Pause vinyl disc rotation in place
    vinylDiscs.forEach(d => {
      d.classList.remove("vivo-vinyl-spinning");
      d.classList.add("vivo-vinyl-paused");
    });
    // Pause equalizer animation
    equalizers.forEach(eq => eq.classList.remove("playing"));
  }

  // Synchronize Playlist View Hero Play Button
  const heroPlayBtn = document.getElementById("btnPlaylistHeroPlay");
  if (heroPlayBtn) {
    const isHeroActive = Boolean(
      currentActivePlaylist &&
      BrowserPlayer.currentTrack &&
      (currentActivePlaylist.tracks || []).some(t => (t.title || "").toLowerCase() === (BrowserPlayer.currentTrack.title || "").toLowerCase())
    );

    if (isBuffering && isHeroActive) {
      heroPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" class="buffering-spinner-svg" style="width:26px;height:26px;">${spinnerPaths}</svg>`;
    } else if (isPlaying && isHeroActive) {
      heroPlayBtn.innerHTML = `<svg viewBox="0 0 16 16" style="width:22px;height:22px;"><path d="M2.7 1a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7H2.7zm8 0a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-2.6z"/></svg>`;
    } else {
      heroPlayBtn.innerHTML = `<svg viewBox="0 0 24 24" style="width:24px;height:24px;"><path d="M8 5v14l11-7z"/></svg>`;
    }
  }
}

function updateProgressUI(curSec, durSec, pct) {
  const curLabel = document.getElementById("currentTimeLabel");
  const totLabel = document.getElementById("totalDurationLabel");
  const fill = document.getElementById("playbackProgressFill");
  const microFill = document.getElementById("mobileMicroFill");

  const expCurLabel = document.getElementById("expandedCurrentTime");
  const expTotLabel = document.getElementById("expandedTotalDuration");
  const expFill = document.getElementById("expandedProgressFill");

  const timeStr = formatTime(curSec * 1000);
  const durStr = durSec > 0 ? formatTime(durSec * 1000) : "0:00";

  if (curLabel) curLabel.textContent = timeStr;
  if (totLabel && durSec > 0) totLabel.textContent = durStr;
  if (fill) fill.style.width = `${pct}%`;
  if (microFill) microFill.style.width = `${pct}%`;

  if (expCurLabel) expCurLabel.textContent = timeStr;
  if (expTotLabel && durSec > 0) expTotLabel.textContent = durStr;
  if (expFill) expFill.style.width = `${pct}%`;
}

function updateVolumeUI(percent) {
  const fill = document.getElementById("volumeFill");
  const expFill = document.getElementById("expandedVolFill");
  if (fill) fill.style.width = `${percent}%`;
  if (expFill) expFill.style.width = `${percent}%`;
}

function updateRepeatUI(mode) {
  const btn = document.getElementById("btnRepeat");
  if (!btn) return;
  btn.classList.toggle("active", mode !== "off");
  if (mode === "track") {
    btn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M0 4.75A3.75 3.75 0 0 1 3.75 1h.75v1.5h-.75A2.25 2.25 0 0 0 1.5 4.75v5A2.25 2.25 0 0 0 3.75 12H5v1.5H3.75A3.75 3.75 0 0 1 0 9.75v-5ZM12.25 2.5a2.25 2.25 0 0 1 2.25 2.25v5A2.25 2.25 0 0 1 12.25 12H9.81l1.018-1.018a.75.75 0 0 0-1.06-1.06L6.939 12.75l2.829 2.828a.75.75 0 1 0 1.06-1.06L9.811 13.5h2.439A3.75 3.75 0 0 0 16 9.75v-5A3.75 3.75 0 0 0 12.25 1h-.75v1.5h.75Z"/>
        <path d="m8 1.85.77.694H6.095V1.488c.697-.051 1.2-.18 1.507-.385.316-.205.51-.51.583-.913h1.32V8H8V1.85Z"/>
      </svg>
    `;
  } else {
    btn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M0 4.75A3.75 3.75 0 0 1 3.75 1h8.5A3.75 3.75 0 0 1 16 4.75v5a3.75 3.75 0 0 1-3.75 3.75H9.81l1.018 1.018a.75.75 0 1 1-1.06 1.06L6.939 12.75l2.829-2.828a.75.75 0 1 1 1.06 1.06L9.811 12h2.439a2.25 2.25 0 0 0 2.25-2.25v-5a2.25 2.25 0 0 0-2.25-2.25h-8.5A2.25 2.25 0 0 0 1.5 4.75v5A2.25 2.25 0 0 0 3.75 12H5v1.5H3.75A3.75 3.75 0 0 1 0 9.75v-5z"/>
      </svg>
    `;
  }
}

// Master UI Update from Polled State
function updateUI(state) {
  if (!state) return;
  const channels = state.channels || {};

  // Micro indicators on system channel tabs
  if (channels.browser) {
    const tab = document.getElementById("sysTabBrowser");
    const isP = BrowserPlayer.isPlaying() || channels.browser.isPlaying;
    tab?.classList.toggle("playing", Boolean(isP));
  }
  if (channels.app) {
    const tab = document.getElementById("sysTabApp");
    tab?.classList.toggle("playing", Boolean(channels.app.isPlaying));
  }
  if (channels.bot) {
    const tab = document.getElementById("sysTabBot");
    tab?.classList.toggle("playing", Boolean(channels.bot.isPlaying));
  }

  // Populate Announcement Channel Select Options (Grouped by Server)
  const announceSelect = document.getElementById("announcementChannelSelect");
  if (announceSelect && (Array.isArray(state.servers) || Array.isArray(state.availableTextChannels))) {
    const versionKey = `${state.channelsVersion || 0}_${state.announcementChannelId || ''}`;
    if (announceSelect.dataset.version !== versionKey && document.activeElement !== announceSelect) {
      announceSelect.dataset.version = versionKey;
      const activeVal = state.announcementChannelId || announceSelect.value || "1559799364732452915";
      announceSelect.innerHTML = "";

      if (Array.isArray(state.servers) && state.servers.length > 0) {
        state.servers.forEach(srv => {
          const group = document.createElement("optgroup");
          group.label = `Server: ${srv.guildName} (${srv.channels.length} channels)`;
          srv.channels.forEach(ch => {
            const opt = document.createElement("option");
            opt.value = ch.id;
            opt.textContent = `#${ch.name}${ch.category ? ` • ${ch.category}` : ''}`;
            if (ch.id === activeVal || (ch.name === "music" && !activeVal)) {
              opt.selected = true;
            }
            group.appendChild(opt);
          });
          announceSelect.appendChild(group);
        });
      } else if (Array.isArray(state.availableTextChannels)) {
        state.availableTextChannels.forEach(ch => {
          const opt = document.createElement("option");
          opt.value = ch.id;
          opt.textContent = `${ch.guildName ? `[${ch.guildName}] ` : ''}#${ch.name}`;
          if (ch.id === activeVal || ch.name === "music") opt.selected = true;
          announceSelect.appendChild(opt);
        });
      }

      if (activeVal) {
        announceSelect.value = activeVal;
      }
    } else if (state.announcementChannelId && document.activeElement !== announceSelect && announceSelect.value !== state.announcementChannelId) {
      announceSelect.value = state.announcementChannelId;
    }
  }

  // Dedicated local channel playback: Web uses 'browser', Mobile App uses 'app'
  const localChan = isMobileAppEnvironment ? "app" : "browser";
  if (activeSystemChannel === localChan || activeSystemChannel === "browser" || activeSystemChannel === "app") {
    updateUIWithTrack(BrowserPlayer.currentTrack, BrowserPlayer.isPlaying());
    return;
  }

  // Active channel is Discord Bot or Mobile App
  const activeChan = channels[activeSystemChannel] || channels.bot || state;
  const track = activeChan.current;
  const isPlaying = Boolean(activeChan.isPlaying && !activeChan.isPaused);
  updateUIWithTrack(track, isPlaying);

  if (!isScrubbing && track) {
    const cur = (activeChan.position || 0) / 1000;
    const dur = (track.duration || track.info?.duration || 0) / 1000;
    const pct = dur > 0 ? (cur / dur) * 100 : 0;
    updateProgressUI(cur, dur, pct);
  }
}

// Interactive API Dispatcher
async function sendAction(action, value = null, extra = {}) {
  try {
    const targetChannel = extra.targetChannel || activeSystemChannel;
    const token = localStorage.getItem("ahm_session_token") || "";
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(resolveApiUrl("/api/action"), {
      method: "POST",
      headers,
      body: JSON.stringify({ targetChannel, action, value, ...extra })
    });
    const data = await res.json();
    if (res.status === 403 || data.requireDiscordAuth) {
      showToast("Discord server member verification required to control bot");
      openProfileModal();
      return data;
    }
    fetchState();
    return data;
  } catch (err) {
    console.error("Action error:", err);
  }
}

// Polling State Fetcher (Dedicated to local platform: 'app' for Mobile, 'browser' for Web)
async function fetchState() {
  try {
    const platform = isMobileAppEnvironment ? "app" : "browser";
    const token = localStorage.getItem("ahm_session_token") || "";
    const headers = token ? { "Authorization": `Bearer ${token}` } : {};
    const res = await fetch(`/api/state?channel=${platform}`, { headers });
    if (!res.ok) return;
    const state = await res.json();
    currentState = state;

    // Enforce: One sign in must be in one app!
    // Check if session was revoked because user signed in on another device
    if (token && state.sessionRevoked) {
      console.warn("Session revoked because user signed in on another device.");
      currentUser = null;
      localStorage.removeItem("ahm_session_token");
      localStorage.removeItem("ahm_cached_user");
      localStorage.removeItem("ahm_user_vault");
      updateUserProfileUI();
      showToast("Signed in on another device. This session has ended.");
      return;
    }

    if (state.currentUser) {
      currentUser = state.currentUser;
      updateUserProfileUI();
    }
    updateUI(state);

    // Midnight rollover detection: update total homepage track recommendations every day
    const todayDateStr = new Date().toISOString().slice(0, 10);
    if (lastLoadedRecommendationDate && lastLoadedRecommendationDate !== todayDateStr) {
      lastLoadedRecommendationDate = todayDateStr;
      loadDailyRecommendations(false);
    }
  } catch (err) {}
}

// Time Formatter
function formatTime(ms) {
  if (!ms || isNaN(ms)) return "0:00";
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// Toast Notifier (Success, Error & Info with Emil Kowalski Micro-Motion)
function showToast(msg, type = null) {
  const toast = document.getElementById("toastNotification");
  if (!toast) return;

  // Auto-detect type if not explicitly supplied
  if (!type) {
    const lower = String(msg).toLowerCase();
    if (lower.includes("error") || lower.includes("failed") || lower.includes("could not") || lower.includes("invalid") || lower.includes("unavailable") || lower.includes("network error") || lower.includes("ended")) {
      type = "error";
    } else if (lower.includes("success") || lower.includes("loaded") || lower.includes("saved") || lower.includes("connected") || lower.includes("cleared") || lower.includes("added") || lower.includes("restored") || lower.includes("created") || lower.includes("playing")) {
      type = "success";
    } else {
      type = "info";
    }
  }

  toast.className = `toast-notification toast-${type}`;
  
  let iconHtml = "";
  if (type === "success") {
    iconHtml = `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,0.15);color:#FFFFFF;font-size:11px;font-weight:900;flex-shrink:0;">✓</span>`;
  } else if (type === "error") {
    iconHtml = `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:rgba(239,68,68,0.22);color:#EF4444;font-size:11px;font-weight:900;flex-shrink:0;">⚠</span>`;
  } else {
    iconHtml = `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,0.12);color:#FFFFFF;font-size:11px;font-weight:700;flex-shrink:0;">ℹ</span>`;
  }

  toast.innerHTML = `${iconHtml}<span>${typeof escapeHtml === "function" ? escapeHtml(msg) : msg}</span>`;
  toast.classList.remove("hidden");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.classList.add("hidden");
  }, type === "error" ? 3400 : 2600);
}

// Theme Manager (Dedicated Separate Dark & Light Mode Support)
function initTheme() {
  const savedTheme = localStorage.getItem("spysec_theme") || "dark";
  applyTheme(savedTheme, false);

  // Dedicated Separate Buttons: Dark & Light
  const btnDark = document.getElementById("btnThemeDark");
  const btnLight = document.getElementById("btnThemeLight");

  if (btnDark) {
    btnDark.addEventListener("click", () => {
      applyTheme("dark", true);
    });
  }
  if (btnLight) {
    btnLight.addEventListener("click", () => {
      applyTheme("light", true);
    });
  }

  // Support click delegation for any [data-set-theme] element (e.g. settings modal, mobile nav)
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-set-theme]");
    if (trigger && trigger.dataset.setTheme) {
      applyTheme(trigger.dataset.setTheme, true);
    }
  });

  // Legacy single toggle button fallback
  const btnToggle = document.getElementById("btnThemeToggle");
  if (btnToggle) {
    btnToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "dark";
      const next = current === "dark" ? "light" : "dark";
      applyTheme(next, true);
    });
  }
}

function applyTheme(theme, showNotice = false) {
  const effectiveTheme = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", effectiveTheme);
  localStorage.setItem("spysec_theme", effectiveTheme);

  // Update Separate Segmented Buttons state
  const btnDark = document.getElementById("btnThemeDark");
  const btnLight = document.getElementById("btnThemeLight");
  if (btnDark) {
    const isDark = effectiveTheme === "dark";
    btnDark.classList.toggle("active", isDark);
    btnDark.setAttribute("aria-pressed", isDark ? "true" : "false");
  }
  if (btnLight) {
    const isLight = effectiveTheme === "light";
    btnLight.classList.toggle("active", isLight);
    btnLight.setAttribute("aria-pressed", isLight ? "true" : "false");
  }

  // Update any other theme selectors in modals or settings
  document.querySelectorAll("[data-set-theme]").forEach(el => {
    const active = el.getAttribute("data-set-theme") === effectiveTheme;
    el.classList.toggle("active", active);
    el.setAttribute("aria-pressed", active ? "true" : "false");
  });

  // Fallback icon states if single toggle exists
  const sunIcon = document.querySelector("#btnThemeToggle .theme-icon-sun");
  const moonIcon = document.querySelector("#btnThemeToggle .theme-icon-moon");
  const label = document.getElementById("themeToggleText");
  if (effectiveTheme === "light") {
    if (sunIcon) sunIcon.style.display = "block";
    if (moonIcon) moonIcon.style.display = "none";
    if (label) label.textContent = "Light";
  } else {
    if (sunIcon) sunIcon.style.display = "none";
    if (moonIcon) moonIcon.style.display = "block";
    if (label) label.textContent = "Dark";
  }

  if (showNotice) {
    showToast(`Switched to ${effectiveTheme === "dark" ? "Dark" : "Light"} Mode`);
  }
}
window.applyTheme = applyTheme;

// ==========================================================================
// EXPANDED NOW PLAYING PLAYER (Full-Screen Visualizer, Vinyl & Controls)
// ==========================================================================
function openExpandedPlayer() {
  const overlay = document.getElementById("expandedNowPlayingOverlay");
  if (!overlay) return;

  // Sync current track metadata & art immediately
  const cur = isLocalChannel(activeSystemChannel)
    ? BrowserPlayer.currentTrack
    : (currentState?.channels?.[activeSystemChannel]?.current || currentState?.current);

  if (cur) {
    updateUIWithTrack(cur, isLocalChannel(activeSystemChannel) ? BrowserPlayer.isPlaying() : currentState?.playing);
  } else {
    updateUIWithTrack(null, false);
  }
  if (typeof updateRadioUI === "function") updateRadioUI();

  // Update repeat / shuffle / heart indicators on expanded controls
  if (typeof updateHeartButtonStatus === "function") updateHeartButtonStatus();

  const isShuffle = isLocalChannel(activeSystemChannel) ? BrowserPlayer.shuffle : false;
  const repeatMode = isLocalChannel(activeSystemChannel) ? BrowserPlayer.repeat : "off";
  document.getElementById("btnExpandedShuffle")?.classList.toggle("active", Boolean(isShuffle));
  document.getElementById("btnExpandedRepeat")?.classList.toggle("active", repeatMode !== "off");

  const routeLabel = document.getElementById("expandedRoutingText");
  if (routeLabel) {
    const routeNames = { browser: "Web Browser", app: "Mobile App", bot: "Discord Bot", all: "All Output" };
    routeLabel.textContent = routeNames[activeSystemChannel] || "Web Browser";
  }

  overlay.classList.add("active");
  overlay.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");

  // Push state to browser history so mobile hardware back or web back closes this overlay first
  try {
    if (window.location.hash !== "#now-playing") {
      window.history.pushState({ modal: "expanded-player" }, "", "#now-playing");
    }
  } catch (e) {}
}
window.openExpandedPlayer = openExpandedPlayer;

function closeExpandedPlayer() {
  const overlay = document.getElementById("expandedNowPlayingOverlay");
  if (!overlay || !overlay.classList.contains("active")) return;

  overlay.classList.remove("active");
  overlay.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");

  // Clean up URL hash if it was set to #now-playing
  try {
    if (window.location.hash === "#now-playing") {
      window.history.replaceState({ view: currentActiveView }, "", `#${currentActiveView}`);
    }
  } catch (e) {}
}
window.closeExpandedPlayer = closeExpandedPlayer;

function toggleExpandedPlayer() {
  const overlay = document.getElementById("expandedNowPlayingOverlay");
  if (overlay && overlay.classList.contains("active")) {
    closeExpandedPlayer();
  } else {
    openExpandedPlayer();
  }
}
window.toggleExpandedPlayer = toggleExpandedPlayer;

// ==========================================================================
// LAST PLAYED MUSIC PERSISTENCE & RESUME ENGINE
// ==========================================================================
function savePlaybackState() {
  try {
    const isEnabled = localStorage.getItem("ahm_resume_last_played") !== "false";
    if (!isEnabled) return;

    const cur = isLocalChannel(activeSystemChannel)
      ? BrowserPlayer.currentTrack
      : (currentState?.channels?.[activeSystemChannel]?.current || currentState?.current);

    if (!cur || !cur.title) return;

    let pos = 0;
    let dur = 0;
    if (isLocalChannel(activeSystemChannel)) {
      pos = typeof BrowserPlayer.getCurrentPositionSec === "function"
        ? BrowserPlayer.getCurrentPositionSec()
        : (BrowserPlayer.savedPosition || 0);
      dur = typeof BrowserPlayer.getTrackDurationSec === "function"
        ? BrowserPlayer.getTrackDurationSec()
        : (BrowserPlayer.audio?.duration || 0);
      if (!dur || !Number.isFinite(dur) || dur <= 0) {
        const rawDur = cur.duration || cur.durationMs || (cur.info?.duration ? cur.info.duration : 0);
        const durMs = parseDurationMs(rawDur);
        dur = durMs > 0 ? durMs / 1000 : (BrowserPlayer.savedDuration || 0);
      }
    } else {
      pos = (currentState?.position || 0) / 1000;
      dur = (currentState?.duration || 0) / 1000;
    }

    pos = Number.isFinite(pos) && pos >= 0 ? Math.floor(pos) : 0;
    dur = Number.isFinite(dur) && dur > 0 ? Math.floor(dur) : 0;

    const stateToSave = {
      track: cur,
      position: pos,
      duration: dur,
      channel: activeSystemChannel,
      queue: (BrowserPlayer.queue || []).slice(0, 30),
      savedAt: Date.now()
    };

    localStorage.setItem("ahm_last_played_state", JSON.stringify(stateToSave));
  } catch (err) {
    console.warn("Could not save playback state:", err);
  }
}
window.savePlaybackState = savePlaybackState;

function restorePlaybackState() {
  try {
    const isEnabled = localStorage.getItem("ahm_resume_last_played") !== "false";
    if (!isEnabled) return;

    const raw = localStorage.getItem("ahm_last_played_state");
    if (!raw) return;

    const data = JSON.parse(raw);
    if (!data || !data.track || !data.track.title) return;

    const track = data.track;
    const pos = Number.isFinite(data.position) ? data.position : 0;
    let dur = Number.isFinite(data.duration) ? data.duration : 0;
    if (dur <= 0 && track.duration) {
      dur = Math.floor(parseDurationMs(track.duration) / 1000);
    }

    if (dur > 0) {
      track.duration = dur * 1000;
      BrowserPlayer.savedDuration = dur;
    }

    // Stage in BrowserPlayer so it's ready on first tap / play
    BrowserPlayer.currentTrack = track;
    BrowserPlayer.savedPosition = pos;
    if (data.queue && Array.isArray(data.queue) && data.queue.length > 0) {
      BrowserPlayer.queue = data.queue;
    }

    // Populate UI elements across the player
    updateUIWithTrack(track, false);
    if (dur > 0) {
      const pct = Math.min(100, Math.max(0, (pos / dur) * 100));
      updateProgressUI(pos, dur, pct);
    }

    // Populate and show the Continue Listening hero card
    const card = document.getElementById("resumeTrackCard");
    const titleEl = document.getElementById("resumeTrackTitle");
    const artistEl = document.getElementById("resumeTrackArtist");
    const coverEl = document.getElementById("resumeTrackCover");

    if (card && titleEl && artistEl) {
      titleEl.textContent = track.title;
      const formattedPos = formatTime(pos * 1000);
      const formattedDur = dur > 0 ? formatTime(dur * 1000) : "0:00";
      artistEl.textContent = `${track.author || track.artist || "Artist"} • Resume from ${formattedPos} / ${formattedDur}`;
      if (coverEl) {
        coverEl.src = getTrackArtwork(track);
      }
      card.style.display = "flex";
      card.classList.add("visible");
    }

    // Immediately inform Android MediaSession so notification displays the staged track with its known duration
    if (typeof BrowserPlayer.updateMediaSession === "function") {
      BrowserPlayer.updateMediaSession(track, false, false);
    }
  } catch (err) {
    console.warn("Could not restore playback state:", err);
  }
}
window.restorePlaybackState = restorePlaybackState;

function resumeSavedPlayback() {
  const card = document.getElementById("resumeTrackCard");
  if (card) {
    card.style.display = "none";
    card.classList.remove("visible");
  }

  if (!BrowserPlayer.currentTrack) {
    showToast("No previous track found to resume");
    return;
  }

  const track = BrowserPlayer.currentTrack;
  const seekPos = BrowserPlayer.savedPosition || 0;
  const savedDur = BrowserPlayer.savedDuration || (track.duration ? parseDurationMs(track.duration) / 1000 : 0);

  if (savedDur > 0) {
    BrowserPlayer.savedDuration = savedDur;
    if (!track.duration) track.duration = savedDur * 1000;
  }

  showToast(`Resuming "${track.title}"...`);

  // Stage native notification with active duration before network stream begins
  BrowserPlayer.updateMediaSession(track, true, true);

  // If track has a direct audio stream URL or proxy
  let src = track.proxyStreamUrl || track.streamUrl || track.rawStreamUrl;
  if (src && !src.includes("googlevideo.com")) {
    BrowserPlayer.init();
    if (src && !src.startsWith("http://") && !src.startsWith("https://")) {
      src = resolveApiUrl(src);
    }
    BrowserPlayer.audio.src = src;
    BrowserPlayer.audio.currentTime = seekPos;
    const p = BrowserPlayer.audio.play();
    if (p !== undefined) {
      p.then(() => {
        BrowserPlayer.updateMediaSession(track, true, false);
        BrowserPlayer.reportState();
        updatePlayPauseIcons(true);
      }).catch(err => {
        console.warn("Resume play error:", err.message);
        showToast("Tap play button to resume playback");
      });
    }
  } else {
    // Resolve via query and seek to saved position
    const q = track.title + (track.author ? " " + track.author : "");
    BrowserPlayer.playQuery(q, track.filterMode || "filterless", true).then(() => {
      if (seekPos > 0 && BrowserPlayer.audio) {
        setTimeout(() => {
          BrowserPlayer.seek(seekPos);
        }, 600);
      }
    });
  }
}
window.resumeSavedPlayback = resumeSavedPlayback;

// ==========================================================================
// EVENT LISTENERS & SETUP
// ==========================================================================
function initEventListeners() {
  // Brand Logo clicks go to Home
  document.getElementById("brandLogoHome")?.addEventListener("click", () => switchView("home"));

  // Topbar Navigation Arrows (with custom App view history handling)
  document.getElementById("btnNavBack")?.addEventListener("click", () => {
    window.navigateAppBack();
  });
  document.getElementById("btnNavForward")?.addEventListener("click", () => {
    window.navigateAppForward();
  });

  // In-view Back Buttons (for search, playlist, liked, quran, queue)
  document.querySelectorAll(".view-back-nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      window.navigateAppBack();
    });
  });

  // Search input
  const searchInput = document.getElementById("masterSearchInput");
  const clearBtn = document.getElementById("btnSearchClear");

  // Spotify Link Import Modal Listeners
  const modalOverlay = document.getElementById("spotifyLinkModal");
  const modalInput = document.getElementById("spotifyModalInput");
  const btnOpenModal = document.getElementById("btnOpenSpotifyModal");
  const btnCloseModal = document.getElementById("btnCloseSpotifyModal");
  const btnPlayBrowser = document.getElementById("btnPlaySpotifyInBrowser");
  const btnPlayBot = document.getElementById("btnPlaySpotifyOnBot");

  const openSpotifyModal = () => {
    if (!modalOverlay) return;
    modalOverlay.classList.remove("hidden");
    if (modalInput) {
      modalInput.value = "";
      modalInput.focus();
    }
  };

  const closeSpotifyModal = () => {
    if (modalOverlay) modalOverlay.classList.add("hidden");
  };

  btnOpenModal?.addEventListener("click", openSpotifyModal);
  btnCloseModal?.addEventListener("click", closeSpotifyModal);
  modalOverlay?.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeSpotifyModal();
  });

  document.querySelectorAll(".btn-modal-sample").forEach(btn => {
    btn.addEventListener("click", () => {
      const sample = btn.getAttribute("data-sample");
      if (btn.classList.contains("btn-yt-sample")) {
        const ytIn = document.getElementById("youtubeModalInput");
        if (ytIn && sample) ytIn.value = sample;
      } else {
        if (modalInput && sample) modalInput.value = sample;
      }
    });
  });

  btnPlayBrowser?.addEventListener("click", () => {
    const url = modalInput?.value?.trim();
    if (!url) return showToast("Please paste a link");
    closeSpotifyModal();
    if (isYouTubeUrl(url) || extractYouTubePlaylistId(url)) {
      playYouTubeLink(url, true, "browser");
    } else {
      importAndPlaySpotifyLink(url, "browser");
    }
  });

  btnPlayBot?.addEventListener("click", () => {
    const url = modalInput?.value?.trim();
    if (!url) return showToast("Please paste a link");
    closeSpotifyModal();
    if (isYouTubeUrl(url) || extractYouTubePlaylistId(url)) {
      playYouTubeLink(url, true, "bot");
    } else {
      importAndPlaySpotifyLink(url, "bot");
    }
  });

  modalInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const url = modalInput.value.trim();
      if (url) {
        closeSpotifyModal();
        if (isYouTubeUrl(url) || extractYouTubePlaylistId(url)) {
          playYouTubeLink(url, true, activeSystemChannel);
        } else {
          importAndPlaySpotifyLink(url, activeSystemChannel);
        }
      }
    }
  });

  // YouTube Link Import Modal Listeners
  const ytModalOverlay = document.getElementById("youtubeLinkModal");
  const ytModalInput = document.getElementById("youtubeModalInput");
  const btnOpenYTModal = document.getElementById("btnOpenYouTubeModal");
  const btnQueueAddYT = document.getElementById("btnQueueAddYouTube");
  const btnCloseYTModal = document.getElementById("btnCloseYouTubeModal");
  const btnPlayYTNow = document.getElementById("btnPlayYouTubeNow");
  const btnEnqueueYT = document.getElementById("btnEnqueueYouTube");
  const btnPasteClipboardYT = document.getElementById("btnPasteClipboardYT");

  const openYTModal = () => {
    if (!ytModalOverlay) return;
    ytModalOverlay.classList.remove("hidden");
    ytModalOverlay.style.display = "flex";
    if (ytModalInput) {
      ytModalInput.value = "";
      ytModalInput.focus();
    }
  };

  const closeYTModal = () => {
    if (ytModalOverlay) {
      ytModalOverlay.classList.add("hidden");
      ytModalOverlay.style.display = "none";
    }
  };

  btnOpenYTModal?.addEventListener("click", openYTModal);
  btnQueueAddYT?.addEventListener("click", openYTModal);
  btnCloseYTModal?.addEventListener("click", closeYTModal);
  ytModalOverlay?.addEventListener("click", (e) => {
    if (e.target === ytModalOverlay) closeYTModal();
  });

  btnPasteClipboardYT?.addEventListener("click", async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && ytModalInput) {
          ytModalInput.value = text.trim();
          showToast("Pasted YouTube link from clipboard!");
        }
      } else {
        showToast("Clipboard access not available, paste manually");
      }
    } catch (e) {
      showToast("Clipboard permission denied");
    }
  });

  btnPlayYTNow?.addEventListener("click", () => {
    const url = ytModalInput?.value?.trim();
    if (!url) return showToast("Please paste a link");
    closeYTModal();
    if (isSpotifyUrl(url)) {
      importAndPlaySpotifyLink(url, activeSystemChannel);
    } else {
      playYouTubeLink(url, true, activeSystemChannel);
    }
  });

  btnEnqueueYT?.addEventListener("click", () => {
    const url = ytModalInput?.value?.trim();
    if (!url) return showToast("Please paste a link");
    closeYTModal();
    if (isSpotifyUrl(url)) {
      importAndPlaySpotifyLink(url, activeSystemChannel);
    } else {
      playYouTubeLink(url, false, activeSystemChannel);
    }
  });

  ytModalInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const url = ytModalInput.value.trim();
      if (url) {
        closeYTModal();
        if (isSpotifyUrl(url)) {
          importAndPlaySpotifyLink(url, activeSystemChannel);
        } else {
          playYouTubeLink(url, true, activeSystemChannel);
        }
      }
    }
  });

  // ==========================================================================
  // GLASS AI BUTTON & MATRIX INTERFACE (Rule: glass-ui-design.md)
  // ==========================================================================
  const btnGlassAi = document.getElementById("btnGlassAi");
  const glassAiModal = document.getElementById("glassAiModal");
  const btnCloseGlassAi = document.getElementById("btnCloseGlassAiModal");
  const glassAiInput = document.getElementById("glassAiInput");
  const btnGlassAiPaste = document.getElementById("btnGlassAiPaste");
  const btnGlassAiPlay = document.getElementById("btnGlassAiGenerateNow");
  const btnGlassAiQueue = document.getElementById("btnGlassAiQueueFlow");
  const glassAiCanvas = document.getElementById("glassAiParticleCanvas");

  // Particle Burst on Activation (Embedded HTML5 Canvas Particle System)
  const triggerGlassParticleBurst = () => {
    if (!glassAiCanvas) return;
    const ctx = glassAiCanvas.getContext("2d");
    if (!ctx) return;
    const width = glassAiCanvas.width = 130;
    const height = glassAiCanvas.height = 36;
    const particles = [];
    const colors = ["#38bdf8", "#60a5fa", "#93c5fd", "#ffffff", "#3b82f6"];

    for (let i = 0; i < 28; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 2.8;
      particles.push({
        x: width * 0.2, // origin around galaxy orb
        y: height * 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 0.8 + Math.random() * 1.8,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 1,
        life: 0,
        maxLife: 25 + Math.random() * 20
      });
    }

    let animFrame = null;
    const render = () => {
      ctx.clearRect(0, 0, width, height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.life++;
        p.alpha = Math.max(0, 1 - (p.life / p.maxLife));
        if (p.alpha > 0) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      if (alive) {
        animFrame = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
        cancelAnimationFrame(animFrame);
      }
    };
    render();
  };

  // 3D Tilt on Pointer Hover
  if (btnGlassAi) {
    btnGlassAi.addEventListener("mousemove", (e) => {
      const rect = btnGlassAi.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      const tiltX = (y / (rect.height / 2)) * -6;
      const tiltY = (x / (rect.width / 2)) * 6;
      btnGlassAi.style.transform = `perspective(400px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(1.03)`;
    });
    btnGlassAi.addEventListener("mouseleave", () => {
      btnGlassAi.style.transform = "";
    });
  }

  const openGlassAiModal = () => {
    triggerGlassParticleBurst();
    if (!glassAiModal) return;
    glassAiModal.classList.remove("hidden");
    glassAiModal.style.display = "flex";
    if (glassAiInput) {
      glassAiInput.value = "";
      glassAiInput.focus();
    }
  };

  const closeGlassAiModal = () => {
    if (glassAiModal) {
      glassAiModal.classList.add("hidden");
      glassAiModal.style.display = "none";
    }
  };

  btnGlassAi?.addEventListener("click", openGlassAiModal);
  btnCloseGlassAi?.addEventListener("click", closeGlassAiModal);
  glassAiModal?.addEventListener("click", (e) => {
    if (e.target === glassAiModal) closeGlassAiModal();
  });

  btnGlassAiPaste?.addEventListener("click", async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && glassAiInput) {
          glassAiInput.value = text.trim();
          showToast("Pasted into Glass AI Matrix");
        }
      }
    } catch (_) {
      showToast("Clipboard access restricted");
    }
  });

  // Preset quick selections
  document.querySelectorAll(".btn-glass-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prompt = btn.getAttribute("data-ai-prompt");
      if (prompt && glassAiInput) {
        glassAiInput.value = prompt;
        btnGlassAiPlay?.click();
      }
    });
  });

  const executeGlassAiAction = (immediate = true) => {
    const rawVal = glassAiInput?.value?.trim();
    if (!rawVal) return showToast("Please enter a prompt or playlist link");
    closeGlassAiModal();

    if (isSpotifyUrl(rawVal)) {
      showToast(immediate ? "Glass AI: Streaming Spotify Playlist..." : "Glass AI: Enqueuing Spotify Playlist...");
      return importAndPlaySpotifyLink(rawVal, activeSystemChannel);
    }
    if (isYouTubeUrl(rawVal)) {
      showToast(immediate ? "Glass AI: Streaming YouTube Playlist..." : "Glass AI: Enqueuing YouTube Playlist...");
      return playYouTubeLink(rawVal, immediate, activeSystemChannel);
    }

    // Natural Language Prompt or AI Mood Flow
    showToast(`Glass AI: Generating neural flow for "${rawVal}"...`);
    const aiTrack = {
      id: `ai-${Date.now()}`,
      title: rawVal,
      artist: "Glass AI GPT 6 Sol",
      author: "Glass AI GPT 6 Sol",
      duration: 180000,
      query: rawVal,
      artworkUrl: "logo.png",
      filterMode: currentFilterMode || "filterless",
      source: "ai"
    };

    if (immediate) {
      BrowserPlayer.playTrack(aiTrack);
    } else {
      BrowserPlayer.enqueue(aiTrack);
      showToast(`Added "${rawVal}" to flow queue`);
    }
  };

  btnGlassAiPlay?.addEventListener("click", () => executeGlassAiAction(true));
  btnGlassAiQueue?.addEventListener("click", () => executeGlassAiAction(false));
  glassAiInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") executeGlassAiAction(true);
  });

  searchInput?.addEventListener("input", (e) => {
    const val = e.target.value.trim();
    clearBtn?.classList.toggle("visible", val.length > 0);

    // If user typed/pasted a Spotify URL, offer instant import
    if (isSpotifyUrl(val)) {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        if (searchInput) searchInput.value = "";
        clearBtn?.classList.remove("visible");
        importAndPlaySpotifyLink(val, activeSystemChannel);
      }, 400);
      return;
    }

    // If user typed/pasted a YouTube URL, offer instant play
    if (isYouTubeUrl(val)) {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        if (searchInput) searchInput.value = "";
        clearBtn?.classList.remove("visible");
        playYouTubeLink(val, true, activeSystemChannel);
      }, 400);
      return;
    }

    if (!val) {
      clearTimeout(searchDebounceTimer);
      handleSearch("");
      return;
    }

    switchView("search");
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => handleSearch(val), 250);
  });

  // Dedicated In-Page / Mobile Search Bar Listeners
  const inPageSearch = document.getElementById("inPageSearchInput");
  const inPageClear = document.getElementById("btnInPageSearchClear");

  inPageSearch?.addEventListener("input", (e) => {
    const val = e.target.value.trim();
    if (inPageClear) inPageClear.style.display = val.length > 0 ? "inline-block" : "none";
    if (searchInput) searchInput.value = e.target.value;
    clearBtn?.classList.toggle("visible", val.length > 0);

    if (isSpotifyUrl(val)) {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        if (inPageSearch) inPageSearch.value = "";
        if (inPageClear) inPageClear.style.display = "none";
        importAndPlaySpotifyLink(val, activeSystemChannel);
      }, 400);
      return;
    }

    if (isYouTubeUrl(val)) {
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        if (inPageSearch) inPageSearch.value = "";
        if (inPageClear) inPageClear.style.display = "none";
        playYouTubeLink(val, true, activeSystemChannel);
      }, 400);
      return;
    }

    if (!val) {
      clearTimeout(searchDebounceTimer);
      handleSearch("");
      return;
    }

    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => handleSearch(val), 250);
  });

  inPageClear?.addEventListener("click", () => {
    if (inPageSearch) inPageSearch.value = "";
    if (inPageClear) inPageClear.style.display = "none";
    if (searchInput) searchInput.value = "";
    clearBtn?.classList.remove("visible");
    handleSearch("");
  });

  inPageSearch?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const val = (inPageSearch.value || "").trim();
      if (!val) return;
      clearTimeout(searchDebounceTimer);
      if (isSpotifyUrl(val)) {
        inPageSearch.value = "";
        if (inPageClear) inPageClear.style.display = "none";
        importAndPlaySpotifyLink(val, activeSystemChannel);
      } else if (isYouTubeUrl(val)) {
        inPageSearch.value = "";
        if (inPageClear) inPageClear.style.display = "none";
        playYouTubeLink(val, true, activeSystemChannel);
      } else {
        handleSearch(val);
        inPageSearch.blur();
      }
    }
  });

  // Mobile Filter Chips
  document.querySelectorAll(".mobile-filter-chip[data-filter]").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".mobile-filter-chip[data-filter]").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      const mode = chip.getAttribute("data-filter");
      currentFilterMode = mode;
      document.querySelectorAll(".filter-chip[data-mode]").forEach(dc => {
        if (dc.getAttribute("data-mode") === mode) dc.classList.add("active");
        else dc.classList.remove("active");
      });
      const q = inPageSearch?.value || searchInput?.value || "";
      if (q) handleSearch(q);
    });
  });

  searchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const val = (searchInput.value || "").trim();
      if (!val) return;
      clearTimeout(searchDebounceTimer);
      if (isSpotifyUrl(val)) {
        searchInput.value = "";
        clearBtn?.classList.remove("visible");
        importAndPlaySpotifyLink(val, activeSystemChannel);
      } else if (isYouTubeUrl(val)) {
        searchInput.value = "";
        clearBtn?.classList.remove("visible");
        playYouTubeLink(val, true, activeSystemChannel);
      } else {
        switchView("search");
        handleSearch(val);
      }
    }
  });

  clearBtn?.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    clearBtn.classList.remove("visible");
    handleSearch("");
  });

  // Announcement Channel Selector
  const announceSelect = document.getElementById("announcementChannelSelect");
  announceSelect?.addEventListener("change", async (e) => {
    const chId = e.target.value;
    const selectedOpt = e.target.options[e.target.selectedIndex];
    const chName = selectedOpt?.text || `#${chId}`;
    const optGroup = selectedOpt?.closest("optgroup");
    const srvLabel = optGroup ? optGroup.label.replace(/^Server:\s*/, "") : "Discord Server";
    showToast(`Setting announcements to ${chName}...`);
    const res = await sendAction("set_announcement_channel", chId);
    if (res?.message) {
      showToast(res.message);
    } else {
      showToast(`Announcement channel set to ${chName} (${srvLabel})`);
    }
  });

  // Filter Mode Chips
  document.querySelectorAll(".filter-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".filter-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      currentFilterMode = chip.getAttribute("data-mode") || "filterless";
      showToast(`Filter: ${chip.textContent.trim()}`);
    });
  });

  // Sidebar Nav Links
  document.getElementById("navLinkHome")?.addEventListener("click", (e) => {
    e.preventDefault();
    switchView("home");
  });
  document.getElementById("navLinkSearch")?.addEventListener("click", (e) => {
    e.preventDefault();
    switchView("search");
  });
  document.getElementById("navLinkQuran")?.addEventListener("click", (e) => {
    e.preventDefault();
    switchView("quran");
  });
  document.getElementById("navLinkYtMusic")?.addEventListener("click", (e) => {
    e.preventDefault();
    switchView("ytmusic");
  });

  // Sidebar Library Filter Pills
  document.querySelectorAll(".lib-pill[data-lib]").forEach(pill => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".lib-pill[data-lib]").forEach(p => p.classList.remove("active"));
      pill.classList.add("active");
      const mode = pill.getAttribute("data-lib");
      renderSidebarLibrary(mode);
      if (mode === "queue") {
        switchView("queue");
      }
    });
  });

  // Shelf See All buttons
  document.getElementById("btnSeeAllTrending")?.addEventListener("click", () => {
    switchView("home");
    const el = document.getElementById("sectionDailyTrendingSpotify");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("btnRefreshSpotifyTrending")?.addEventListener("click", () => {
    loadDailySpotifyTrending(true);
  });
  document.getElementById("btnSeeAllPlaylists")?.addEventListener("click", () => switchView("search"));
  document.getElementById("btnSeeAllQuran")?.addEventListener("click", () => switchView("quran"));

  // Quran Filter Input
  document.getElementById("quranFilterInput")?.addEventListener("input", (e) => {
    renderAll114Surahs(e.target.value);
  });

  // Queue View Tabs & Clear Queue
  document.getElementById("tabQueueBtn")?.addEventListener("click", () => {
    currentTab = "queue";
    document.getElementById("tabQueueBtn")?.classList.add("active");
    document.getElementById("tabHistoryBtn")?.classList.remove("active");
    renderQueueView();
  });
  document.getElementById("tabHistoryBtn")?.addEventListener("click", () => {
    currentTab = "history";
    document.getElementById("tabHistoryBtn")?.classList.add("active");
    document.getElementById("tabQueueBtn")?.classList.remove("active");
    renderQueueView();
  });
  document.getElementById("btnClearBrowserQueue")?.addEventListener("click", () => {
    if (typeof window.clearBrowserQueue === "function") {
      window.clearBrowserQueue();
    }
  });

  // Main Play / Pause Controls (Unified across Desktop, Mobile Pill & Vivo OriginOS Capsule)
  const handlePlayPause = () => {
    const isLocal = activeSystemChannel === "browser" || activeSystemChannel === "app" || activeSystemChannel === "all";
    if (isLocal) {
      BrowserPlayer.playPause();
    }
    if (activeSystemChannel === "bot" || activeSystemChannel === "all") {
      sendAction("play_pause", null, { targetChannel: "bot" });
    }
  };

  const handleNextTrack = () => {
    if (activeSystemChannel === "browser" || activeSystemChannel === "app" || activeSystemChannel === "all") BrowserPlayer.next();
    if (activeSystemChannel === "bot") sendAction("next");
  };

  const handlePrevTrack = () => {
    if (activeSystemChannel === "browser" || activeSystemChannel === "app" || activeSystemChannel === "all") BrowserPlayer.prev();
    if (activeSystemChannel === "bot") sendAction("prev");
  };

  document.getElementById("btnMainPlayPause")?.addEventListener("click", handlePlayPause);
  document.getElementById("btnMobilePlayPause")?.addEventListener("click", handlePlayPause);
  document.getElementById("btnPlaylistHeroPlay")?.addEventListener("click", () => {
    if (!currentActivePlaylist) return;
    const pl = (typeof resolvePlaylistObject === "function" ? resolvePlaylistObject(currentActivePlaylist) : null) || currentActivePlaylist;
    if (!pl || !pl.tracks || pl.tracks.length === 0) return;

    const isPlaying = BrowserPlayer.isPlaying();
    const curTitle = (BrowserPlayer.currentTrack?.title || "").toLowerCase();
    const isCurrentInPlaylist = curTitle && pl.tracks.some(t => (t.title || "").toLowerCase() === curTitle);

    // If currently playing a track from this playlist, pause it
    if (isPlaying && isCurrentInPlaylist) {
      BrowserPlayer.pause();
      return;
    }

    // If paused with a valid, actively loaded track from this playlist, resume playback
    const hasResumeableAudio = isCurrentInPlaylist &&
      BrowserPlayer.audio &&
      BrowserPlayer.audio.src &&
      !BrowserPlayer.audio.error &&
      BrowserPlayer.audio.currentTime > 0;

    if (hasResumeableAudio) {
      BrowserPlayer.playPause();
    } else {
      // Otherwise start or restart the playlist cleanly
      dispatchPlayPlaylist(pl);
    }
  });

  // Next & Previous (Desktop, Mobile Pill)
  document.getElementById("btnNextTrack")?.addEventListener("click", handleNextTrack);
  document.getElementById("btnMobileNext")?.addEventListener("click", handleNextTrack);

  document.getElementById("btnPrevTrack")?.addEventListener("click", handlePrevTrack);
  document.getElementById("btnMobilePrev")?.addEventListener("click", handlePrevTrack);

  // Native Android Media Action Dispatcher (Headset, Bluetooth, Lockscreen & Quick Settings Notification)
  window.handleAndroidMediaAction = function(action, value) {
    console.log("[Android System Media Action]:", action, value);
    if (action === "play") {
      BrowserPlayer.play();
    } else if (action === "pause") {
      BrowserPlayer.pause();
    } else if (action === "next") {
      handleNextTrack();
    } else if (action === "prev") {
      handlePrevTrack();
    } else if (action === "seek") {
      BrowserPlayer.seek(Number(value) || 0);
    } else if (action === "stop") {
      BrowserPlayer.pause();
    }
  };

  // Native Android Deep Link Handler (YouTube / Spotify links opened into SimpleMusic)
  window.handleAndroidDeepLink = function(url) {
    if (!url || typeof url !== "string") return;
    if (typeof isYouTubeUrl === "function" && isYouTubeUrl(url)) {
      if (typeof playYouTubeLink === "function") playYouTubeLink(url, true, activeSystemChannel);
    } else if (url.includes("spotify.com") || url.includes("spotify.link")) {
      if (typeof importAndPlaySpotifyLink === "function") importAndPlaySpotifyLink(url, activeSystemChannel);
    }
  };

  // Playback Speed & Preserve Pitch Controls (SimpMusic Parity)
  const applyPlaybackSpeed = (speedVal, preservePitch) => {
    const s = Math.min(Math.max(parseFloat(speedVal) || 1.0, 0.5), 2.5);
    const keepPitch = preservePitch !== false;
    localStorage.setItem("ahm_playback_speed", String(s));
    localStorage.setItem("ahm_preserve_pitch", keepPitch ? "true" : "false");
    if (BrowserPlayer && BrowserPlayer.audio) {
      BrowserPlayer.audio.playbackRate = s;
      if ("preservesPitch" in BrowserPlayer.audio) BrowserPlayer.audio.preservesPitch = keepPitch;
      if ("mozPreservesPitch" in BrowserPlayer.audio) BrowserPlayer.audio.mozPreservesPitch = keepPitch;
      if ("webkitPreservesPitch" in BrowserPlayer.audio) BrowserPlayer.audio.webkitPreservesPitch = keepPitch;
    }
    try { window.AndroidAudioBridge?.setPlaybackSpeed?.(s); } catch (_) {}
    document.querySelectorAll(".speed-chip").forEach(chip => {
      chip.classList.toggle("active", Math.abs(parseFloat(chip.getAttribute("data-speed")) - s) < 0.01);
    });
  };

  const savedSpeed = parseFloat(localStorage.getItem("ahm_playback_speed") || "1");
  const savedPitch = localStorage.getItem("ahm_preserve_pitch") !== "false";
  const pitchChk = document.getElementById("chkPreservePitch");
  if (pitchChk) pitchChk.checked = savedPitch;
  applyPlaybackSpeed(savedSpeed, savedPitch);

  document.querySelectorAll(".speed-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const s = parseFloat(chip.getAttribute("data-speed") || "1");
      const kp = document.getElementById("chkPreservePitch")?.checked !== false;
      applyPlaybackSpeed(s, kp);
      showToast(`Playback speed: ${s}x`);
    });
  });

  pitchChk?.addEventListener("change", (e) => {
    const s = parseFloat(localStorage.getItem("ahm_playback_speed") || "1");
    applyPlaybackSpeed(s, e.target.checked);
  });

  // Android System Equalizer, Offline Download & Picture-in-Picture Buttons
  const sysEqBtn = document.getElementById("btnOpenSystemEq");
  if (sysEqBtn && typeof window.AndroidAudioBridge?.openSystemEqualizer === "function") {
    sysEqBtn.style.display = "inline-flex";
    sysEqBtn.addEventListener("click", () => window.AndroidAudioBridge.openSystemEqualizer());
  }

  document.getElementById("btnExpandedPip")?.addEventListener("click", () => {
    if (typeof window.AndroidAudioBridge?.enterPipMode === "function") {
      window.AndroidAudioBridge.enterPipMode();
    } else {
      showToast("Picture-in-Picture is supported in the Android app");
    }
  });

  document.getElementById("btnExpandedDownload")?.addEventListener("click", () => {
    const cur = BrowserPlayer?.currentTrack;
    if (!cur) return showToast("Play a track first to download");
    const rawUrl = BrowserPlayer?.audio?.src || cur.streamUrl || cur.rawStreamUrl || "";
    const resolvedUrl = rawUrl.startsWith("/") ? resolveApiUrl(rawUrl) : rawUrl;
    if (!resolvedUrl || !resolvedUrl.startsWith("http")) {
      return showToast("No direct audio stream URL ready yet");
    }
    const title = cur.title || "Track";
    const artist = cur.author || cur.artist || "SimpleMusic";
    if (typeof window.AndroidAudioBridge?.downloadAudioFile === "function") {
      window.AndroidAudioBridge.downloadAudioFile(resolvedUrl, title, artist);
    } else {
      const a = document.createElement("a");
      a.href = resolvedUrl;
      a.download = `${title} - ${artist}.mp3`;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast(`Downloading ${title}...`);
    }
  });

  // Shuffle & Repeat
  document.getElementById("btnShuffle")?.addEventListener("click", () => {
    if (activeSystemChannel === "browser" || activeSystemChannel === "app" || activeSystemChannel === "all") BrowserPlayer.toggleShuffle();
    else showToast("Shuffle applied");
  });
  document.getElementById("btnRepeat")?.addEventListener("click", () => {
    if (activeSystemChannel === "browser" || activeSystemChannel === "app" || activeSystemChannel === "all") {
      BrowserPlayer.toggleRepeat();
    } else {
      sendAction("loop");
    }
  });

  // Spotify Infinite Radio & Autoplay Toggles
  const handleToggleAutoplay = () => {
    BrowserPlayer.toggleAutoplay();
  };
  document.getElementById("btnAutoplayRadio")?.addEventListener("click", handleToggleAutoplay);
  document.getElementById("btnToggleAutoplay")?.addEventListener("click", handleToggleAutoplay);

  // Scrubber / Progress Bar Click & Drag
  const progressTrack = document.getElementById("playbackProgressTrack");
  if (progressTrack) {
    const handleSeek = (e) => {
      const rect = progressTrack.getBoundingClientRect();
      const frac = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      if (isLocalChannel(activeSystemChannel)) {
        const dur = BrowserPlayer.audio?.duration || 0;
        BrowserPlayer.seek(frac * dur);
      } else {
        const dur = (currentState?.duration || 0) / 1000;
        sendAction("seek", Math.round(frac * dur * 1000));
      }
    };

    progressTrack.addEventListener("click", handleSeek);
  }

  // Volume Slider Click
  const volumeTrack = document.getElementById("volumeTrack");
  if (volumeTrack) {
    volumeTrack.addEventListener("click", (e) => {
      const rect = volumeTrack.getBoundingClientRect();
      const frac = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      BrowserPlayer.setVolume(Math.round(frac * 100));
    });
  }

  // Volume Mute Button
  document.getElementById("btnVolumeMute")?.addEventListener("click", () => {
    if (BrowserPlayer.volume > 0) {
      BrowserPlayer.setVolume(0);
    } else {
      BrowserPlayer.setVolume(100);
    }
  });

  // Heart / Like Buttons (Toggles Liked Songs for currently playing track)
  const toggleCurrentSongLike = () => {
    const cur = isLocalChannel(activeSystemChannel)
      ? BrowserPlayer.currentTrack
      : (currentState?.channels?.[activeSystemChannel]?.current || currentState?.current);
    if (cur) {
      toggleTrackFavorite(cur);
    } else {
      showToast("Play a song first to add it to Liked Songs");
    }
  };
  document.getElementById("btnPlayerHeart")?.addEventListener("click", toggleCurrentSongLike);
  document.getElementById("btnMobileHeart")?.addEventListener("click", toggleCurrentSongLike);
  document.getElementById("btnPlaylistHeroLike")?.addEventListener("click", toggleCurrentSongLike);
  document.getElementById("btnRightLike")?.addEventListener("click", toggleCurrentSongLike);

  // User Profile Modal Listeners
  document.getElementById("btnUserProfile")?.addEventListener("click", openProfileModal);
  document.getElementById("btnCloseProfileModal")?.addEventListener("click", closeProfileModal);
  document.getElementById("modalUserProfile")?.addEventListener("click", (e) => {
    if (e.target.id === "modalUserProfile") closeProfileModal();
  });

  // Tune Taste Modal & Taste Action Listeners
  document.getElementById("btnBannerTuneTaste")?.addEventListener("click", openTuneTasteModal);
  document.getElementById("btnBannerAuthTrigger")?.addEventListener("click", openProfileModal);
  document.getElementById("btnTuneTastePrefs")?.addEventListener("click", openTuneTasteModal);
  document.getElementById("btnSidebarTuneTaste")?.addEventListener("click", openTuneTasteModal);
  document.getElementById("btnRefreshDailyTaste")?.addEventListener("click", () => loadDailyRecommendations(true));
  document.getElementById("btnCloseTuneTasteModal")?.addEventListener("click", closeTuneTasteModal);
  document.getElementById("modalTuneTaste")?.addEventListener("click", (e) => {
    if (e.target.id === "modalTuneTaste") closeTuneTasteModal();
  });

  // Liked Songs Library Navigation & Play All
  document.getElementById("libLikedSongs")?.addEventListener("click", () => switchView("liked"));
  document.getElementById("btnPlayAllLiked")?.addEventListener("click", playAllLikedSongs);

  // Right Panel Toggle
  const rightPanel = document.getElementById("rightNowPlayingPanel");
  const rootApp = document.getElementById("spotifyAppRoot");
  const toggleRight = () => {
    if (!rightPanel) return;
    const isOpen = rightPanel.style.display !== "none";
    rightPanel.style.display = isOpen ? "none" : "flex";
    rootApp?.classList.toggle("has-right-panel", !isOpen);
  };
  document.getElementById("btnToggleRightView")?.addEventListener("click", toggleRight);
  document.getElementById("btnCloseRightPanel")?.addEventListener("click", toggleRight);
  document.getElementById("playerThumbClick")?.addEventListener("click", () => {
    if (window.innerWidth <= 900) {
      openExpandedPlayer();
    } else {
      toggleRight();
    }
  });
  document.getElementById("mobilePlayerMetaClick")?.addEventListener("click", () => {
    openExpandedPlayer();
  });
  document.getElementById("mobilePlayerPill")?.addEventListener("click", (e) => {
    if (e.target.closest("#btnMobilePlayPause") || e.target.closest("#btnMobilePrev") || e.target.closest("#btnMobileNext") || e.target.closest("#btnMobileQueue") || e.target.closest("#btnMobileHeart") || e.target.closest("#btnMobileExpandHint")) return;
    openExpandedPlayer();
  });
  document.getElementById("btnExpandPlayer")?.addEventListener("click", () => {
    openExpandedPlayer();
  });
  document.getElementById("btnMobileExpandHint")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openExpandedPlayer();
  });
  document.getElementById("btnCollapseExpanded")?.addEventListener("click", () => {
    closeExpandedPlayer();
  });

  // Queue View Toggles (Desktop, Top Header, Homepage, Mobile Player Pill, Mobile Nav)
  document.getElementById("btnToggleQueueView")?.addEventListener("click", () => switchView("queue"));
  document.getElementById("btnHomeQueue")?.addEventListener("click", () => switchView("queue"));
  document.getElementById("navLinkQueue")?.addEventListener("click", () => switchView("queue"));
  document.getElementById("btnTopQueue")?.addEventListener("click", () => switchView("queue"));
  document.getElementById("btnMobileQueue")?.addEventListener("click", () => switchView("queue"));

  // Mobile Bottom Navigation (4 tabs)
  document.getElementById("mobileNavHome")?.addEventListener("click", () => switchView("home"));
  document.getElementById("mobileNavYtMusic")?.addEventListener("click", () => switchView("ytmusic"));
  document.getElementById("mobileNavSearch")?.addEventListener("click", () => switchView("search"));
  document.getElementById("mobileNavQueue")?.addEventListener("click", () => switchView("queue"));
  document.getElementById("mobileNavLibrary")?.addEventListener("click", () => {
    switchView("library");
  });

  document.querySelectorAll("#ytmSubTabs [data-ytmtab]").forEach(btn => {
    btn.addEventListener("click", () => loadYtMusicViewTab(btn.getAttribute("data-ytmtab") || "home"));
  });
  document.getElementById("btnYtmRefreshView")?.addEventListener("click", () => {
    renderYtMusicAccountCard();
    loadYtMusicViewTab(YtmClient.activeTab || "home", true);
  });
  document.getElementById("btnHomeQuickPicksPlayAll")?.addEventListener("click", () => {
    if (_quickPicksTrackList.length === 0) return;
    const first = _quickPicksTrackList[0];
    dispatchPlayNow(first.videoId ? first : (first.query || `${first.title} ${first.author || first.artist}`), "filterless");
    if (typeof BrowserPlayer !== "undefined") {
      BrowserPlayer.queue = _quickPicksTrackList.slice(1);
      if (typeof renderQueueView === "function") renderQueueView();
    }
  });

  // Spotify Feature 1: Time-Synced Karaoke Lyrics Listeners
  const handleOpenLyrics = () => {
    switchView("lyrics");
  };
  document.getElementById("btnLyricsToggle")?.addEventListener("click", handleOpenLyrics);
  document.getElementById("btnExpandedLyricsToggle")?.addEventListener("click", () => {
    closeExpandedPlayer();
    handleOpenLyrics();
  });
  document.getElementById("btnOpenFullLyricsFromExpanded")?.addEventListener("click", () => {
    closeExpandedPlayer();
    handleOpenLyrics();
  });
  document.getElementById("btnCloseLyricsView")?.addEventListener("click", () => {
    window.navigateAppBack();
  });
  if (typeof LyricsManager !== "undefined") LyricsManager.initScrollListener();

  // Spotify Feature 2: 6-Band Graphic Equalizer Listeners & Modal
  const openEqualizerModal = () => {
    const m = document.getElementById("modalEqualizer");
    if (m) m.style.display = "flex";
    EqualizerEngine.gains.forEach((g, idx) => {
      const s = document.getElementById(`eqBand${idx}`);
      const l = document.getElementById(`eqVal${idx}`);
      if (s) s.value = g;
      if (l) l.textContent = `${g > 0 ? "+" : ""}${g}dB`;
    });
    const chk = document.getElementById("chkEqualizerEnabled");
    if (chk) chk.checked = EqualizerEngine.isEnabled;
    document.querySelectorAll(".eq-preset-chip").forEach(c => {
      c.classList.toggle("active", c.getAttribute("data-preset") === EqualizerEngine.currentPreset);
    });
  };
  const closeEqualizerModal = () => {
    const m = document.getElementById("modalEqualizer");
    if (m) m.style.display = "none";
  };
  document.getElementById("btnEqualizerToggle")?.addEventListener("click", openEqualizerModal);
  document.getElementById("btnExpandedEqualizer")?.addEventListener("click", openEqualizerModal);
  document.getElementById("btnCloseEqualizerModal")?.addEventListener("click", closeEqualizerModal);
  document.getElementById("modalEqualizer")?.addEventListener("click", (e) => {
    if (!e.target.closest(".spotify-modal-card")) closeEqualizerModal();
  });
  document.getElementById("chkEqualizerEnabled")?.addEventListener("change", (e) => {
    EqualizerEngine.toggle(e.target.checked);
  });
  for (let b = 0; b < 6; b++) {
    document.getElementById(`eqBand${b}`)?.addEventListener("input", (e) => {
      EqualizerEngine.setBandGain(b, e.target.value);
    });
  }
  document.querySelectorAll(".eq-preset-chip").forEach(c => {
    c.addEventListener("click", () => {
      EqualizerEngine.applyPreset(c.getAttribute("data-preset"));
    });
  });
  document.getElementById("btnResetEq")?.addEventListener("click", () => {
    EqualizerEngine.applyPreset("flat");
  });

  // Spotify Feature 3: Sleep Timer Listeners & Modal
  const openSleepTimerModal = () => {
    const m = document.getElementById("modalSleepTimer");
    if (m) m.style.display = "flex";
  };
  const closeSleepTimerModal = () => {
    const m = document.getElementById("modalSleepTimer");
    if (m) m.style.display = "none";
  };
  document.getElementById("btnSleepTimerToggle")?.addEventListener("click", openSleepTimerModal);
  document.getElementById("btnExpandedSleepTimerToggle")?.addEventListener("click", openSleepTimerModal);
  document.getElementById("btnCloseSleepTimerModal")?.addEventListener("click", closeSleepTimerModal);
  document.getElementById("modalSleepTimer")?.addEventListener("click", (e) => {
    if (!e.target.closest(".spotify-modal-card")) closeSleepTimerModal();
  });
  document.querySelectorAll(".sleep-timer-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const mins = btn.getAttribute("data-minutes");
      if (mins === "0") {
        SleepTimerEngine.cancel();
        showToast("🌙 Sleep timer turned off");
      } else {
        SleepTimerEngine.start(mins);
      }
      closeSleepTimerModal();
    });
  });

  // Spotify Feature 4: Audio Streaming Quality Listeners & Modal
  const openAudioQualityModal = () => {
    const m = document.getElementById("modalAudioQuality");
    if (m) m.style.display = "flex";
  };
  const closeAudioQualityModal = () => {
    const m = document.getElementById("modalAudioQuality");
    if (m) m.style.display = "none";
  };
  document.getElementById("btnAudioQualityToggle")?.addEventListener("click", openAudioQualityModal);
  document.getElementById("btnCloseAudioQualityModal")?.addEventListener("click", closeAudioQualityModal);
  document.getElementById("modalAudioQuality")?.addEventListener("click", (e) => {
    if (!e.target.closest(".spotify-modal-card")) closeAudioQualityModal();
  });
  document.querySelectorAll(".quality-option-card").forEach(c => {
    c.addEventListener("click", () => {
      const q = c.getAttribute("data-quality");
      AudioQualityManager.set(q);
      closeAudioQualityModal();
    });
  });
  if (typeof AudioQualityManager !== "undefined") AudioQualityManager.init();

  // Proactive Audio Unlock on first user touch / pointer gesture anywhere
  const proactiveUnlock = () => {
    BrowserPlayer.prime();
    window.removeEventListener("pointerdown", proactiveUnlock);
    window.removeEventListener("touchstart", proactiveUnlock);
  };
  window.addEventListener("pointerdown", proactiveUnlock, { passive: true });
  window.addEventListener("touchstart", proactiveUnlock, { passive: true });

  // Mobile / Android APK Install Button Handler
  const installBtn = document.getElementById("btnInstallPwa");
  if (installBtn) {
    // If running inside Capacitor native Android app, hide the download button
    const isNativeApp = Boolean(
      window.Capacitor?.isNativePlatform?.() ||
      window.location?.protocol === "file:" ||
      (window.location?.origin && window.location.origin.includes("capacitor"))
    );
    if (isNativeApp) {
      installBtn.style.display = "none";
    } else {
      installBtn.style.display = "inline-flex";
    }

    installBtn.addEventListener("click", async (e) => {
      e.preventDefault();

      // Check if APK download link is set locally, in window object, or in localStorage
      let apkUrl = (window.AHM_APK_DOWNLOAD_URL || localStorage.getItem("ahm_apk_url") || "").trim();

      // Check with backend if not set locally
      if (!apkUrl) {
        try {
          const res = await fetch(resolveApiUrl("/api/apk-link"));
          if (res.ok) {
            const data = await res.json();
            if (data?.url) {
              apkUrl = data.url.trim();
              window.AHM_APK_DOWNLOAD_URL = apkUrl;
            }
          }
        } catch (err) {
          // Ignore network errors
        }
      }

      if (apkUrl && apkUrl !== "#" && apkUrl !== "PLACEHOLDER_APK_LINK") {
        if (typeof showToast === "function") {
          showToast("Starting Spy Sec Music Android APK download...");
        }
        const tempLink = document.createElement("a");
        tempLink.href = apkUrl;
        tempLink.setAttribute("download", "SpySec-Music.apk");
        tempLink.target = "_blank";
        tempLink.rel = "noopener noreferrer";
        document.body.appendChild(tempLink);
        tempLink.click();
        document.body.removeChild(tempLink);
        return;
      }

      // If PWA installation is supported as fallback
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === "accepted") {
          if (typeof showToast === "function") showToast("App installed to home screen");
        }
        deferredInstallPrompt = null;
        return;
      }

      // If APK link hasn't been configured yet
      if (typeof showToast === "function") {
        showToast("Android APK link is being configured. Please check back shortly.");
      }
    });
  }

  // PWA Install Prompt Listener
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });

  // Expanded Player Controls
  document.getElementById("btnExpandedPlayPause")?.addEventListener("click", handlePlayPause);
  document.getElementById("btnExpandedPrev")?.addEventListener("click", () => {
    if (isLocalChannel(activeSystemChannel)) BrowserPlayer.prev();
    else sendAction("prev");
  });
  document.getElementById("btnExpandedNext")?.addEventListener("click", () => {
    if (isLocalChannel(activeSystemChannel)) BrowserPlayer.next();
    else sendAction("next");
  });
  document.getElementById("btnExpandedShuffle")?.addEventListener("click", () => {
    if (isLocalChannel(activeSystemChannel)) {
      BrowserPlayer.toggleShuffle();
      document.getElementById("btnExpandedShuffle")?.classList.toggle("active", BrowserPlayer.shuffle);
    } else {
      showToast("Shuffle applied");
    }
  });
  document.getElementById("btnExpandedRepeat")?.addEventListener("click", () => {
    if (isLocalChannel(activeSystemChannel)) {
      BrowserPlayer.toggleRepeat();
      document.getElementById("btnExpandedRepeat")?.classList.toggle("active", BrowserPlayer.repeat !== "off");
    } else {
      sendAction("loop");
    }
  });
  document.getElementById("btnExpandedHeart")?.addEventListener("click", toggleCurrentSongLike);

  // Spotify Infinite Radio quick-actions inside Expanded Player
  const handleLaunchRadio = () => {
    const track = BrowserPlayer.currentTrack || BrowserPlayer.activeRadioSeed || (BrowserPlayer.history.length > 0 ? BrowserPlayer.history[BrowserPlayer.history.length - 1] : null);
    if (track) {
      BrowserPlayer.startRadioForTrack(track);
    } else {
      const defaultStation = CURATED_RADIO_STATIONS[0];
      BrowserPlayer.startRadioForTrack({
        title: defaultStation.seedTitle,
        author: defaultStation.seedArtist,
        artworkUrl: defaultStation.coverUrl
      });
    }
  };

  document.getElementById("btnExpandedRadio")?.addEventListener("click", handleLaunchRadio);
  document.getElementById("btnExpandedRadioPill")?.addEventListener("click", handleLaunchRadio);

  document.getElementById("btnExpandedRadioAutoplay")?.addEventListener("click", () => {
    BrowserPlayer.toggleAutoplay();
  });

  document.getElementById("seeAllSpotifyRadio")?.addEventListener("click", (e) => {
    e.preventDefault();
    closeExpandedPlayer();
    switchView("home");
    const el = document.getElementById("sectionSpotifyRadioStations");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("btnExpandedQueueToggle")?.addEventListener("click", () => {
    closeExpandedPlayer();
    switchView("queue");
  });

  // Expanded Scrubber Click & Drag
  const expProgressTrack = document.getElementById("expandedProgressTrack");
  if (expProgressTrack) {
    const handleExpSeek = (e) => {
      const rect = expProgressTrack.getBoundingClientRect();
      const frac = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      if (isLocalChannel(activeSystemChannel)) {
        const dur = BrowserPlayer.audio?.duration || 0;
        BrowserPlayer.seek(frac * dur);
      } else {
        const dur = (currentState?.duration || 0) / 1000;
        sendAction("seek", Math.round(frac * dur * 1000));
      }
    };
    expProgressTrack.addEventListener("click", handleExpSeek);
  }

  // Expanded Volume Track & Mute
  const expVolTrack = document.getElementById("expandedVolTrack");
  if (expVolTrack) {
    expVolTrack.addEventListener("click", (e) => {
      const rect = expVolTrack.getBoundingClientRect();
      const frac = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      BrowserPlayer.setVolume(Math.round(frac * 100));
    });
  }
  document.getElementById("btnExpandedVolMute")?.addEventListener("click", () => {
    if (BrowserPlayer.volume > 0) {
      BrowserPlayer.setVolume(0);
    } else {
      BrowserPlayer.setVolume(100);
    }
  });

  // Continue Listening Banner / Resume Card Listeners
  document.getElementById("btnResumePlay")?.addEventListener("click", (e) => {
    e.stopPropagation();
    resumeSavedPlayback();
  });
  document.getElementById("btnResumeDismiss")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const card = document.getElementById("resumeTrackCard");
    if (card) {
      card.style.display = "none";
      card.classList.remove("visible");
    }
  });
  document.getElementById("resumeCardClick")?.addEventListener("click", () => {
    resumeSavedPlayback();
  });

  // Emil Kowalski Smooth Swipe-Down gesture on Expanded Player (with spring feel)
  const expandedOverlay = document.getElementById("expandedNowPlayingOverlay");
  if (expandedOverlay) {
    let touchStartY = 0;
    let touchDiffY = 0;
    expandedOverlay.addEventListener("touchstart", (e) => {
      if (e.touches && e.touches[0]) {
        touchStartY = e.touches[0].clientY;
        touchDiffY = 0;
      }
    }, { passive: true });

    expandedOverlay.addEventListener("touchmove", (e) => {
      if (!touchStartY || !e.touches || !e.touches[0]) return;
      touchDiffY = e.touches[0].clientY - touchStartY;
      if (touchDiffY > 20 && expandedOverlay.scrollTop <= 5) {
        expandedOverlay.style.transform = `translateY(${Math.min(touchDiffY * 0.45, 120)}px)`;
      }
    }, { passive: true });

    expandedOverlay.addEventListener("touchend", () => {
      if (touchDiffY > 80 && expandedOverlay.scrollTop <= 10) {
        expandedOverlay.style.transform = "";
        closeExpandedPlayer();
      } else {
        expandedOverlay.style.transform = "";
      }
      touchStartY = 0;
      touchDiffY = 0;
    });
  }

  // Escape key collapses modals, expanded player, or mobile drawer
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const eqModal = document.getElementById("modalEqualizer");
      if (eqModal && eqModal.style.display !== "none") {
        eqModal.style.display = "none";
        e.preventDefault();
        return;
      }
      const sleepModal = document.getElementById("modalSleepTimer");
      if (sleepModal && sleepModal.style.display !== "none") {
        sleepModal.style.display = "none";
        e.preventDefault();
        return;
      }
      const qualityModal = document.getElementById("modalAudioQuality");
      if (qualityModal && qualityModal.style.display !== "none") {
        qualityModal.style.display = "none";
        e.preventDefault();
        return;
      }
      const exp = document.getElementById("expandedNowPlayingOverlay");
      if (exp && exp.classList.contains("active")) {
        closeExpandedPlayer();
        e.preventDefault();
        return;
      }
      const mobileDrawer = document.getElementById("mobileMenuDrawer");
      if (mobileDrawer && mobileDrawer.style.display !== "none") {
        mobileDrawer.style.display = "none";
        document.body.style.overflow = "";
        e.preventDefault();
        return;
      }
    }
  });

  // Mobile Navigation Drawer open & close handlers
  const mobileDrawer = document.getElementById("mobileMenuDrawer");
  const openMobileDrawer = () => {
    if (!mobileDrawer) return;
    mobileDrawer.style.display = "flex";
    mobileDrawer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  };
  const closeMobileDrawer = () => {
    if (!mobileDrawer) return;
    mobileDrawer.style.display = "none";
    mobileDrawer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  };

  document.getElementById("btnMobileMenuToggle")?.addEventListener("click", openMobileDrawer);
  document.getElementById("mobileNavMenu")?.addEventListener("click", openMobileDrawer);
  document.getElementById("btnCloseMobileDrawer")?.addEventListener("click", closeMobileDrawer);
  document.getElementById("mobileDrawerScrim")?.addEventListener("click", closeMobileDrawer);

  // Drawer Navigation Links
  document.querySelectorAll("[data-drawer-view]").forEach(btn => {
    btn.addEventListener("click", () => {
      const view = btn.getAttribute("data-drawer-view");
      if (view) {
        switchView(view);
        closeMobileDrawer();
        document.getElementById("spotifyMainStage")?.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  });

  // Drawer Tool Buttons
  document.getElementById("btnDrawerOpenEq")?.addEventListener("click", () => {
    closeMobileDrawer();
    openEqualizerModal();
  });
  document.getElementById("btnDrawerOpenSleep")?.addEventListener("click", () => {
    closeMobileDrawer();
    openSleepTimerModal();
  });
  document.getElementById("btnDrawerOpenQuality")?.addEventListener("click", () => {
    closeMobileDrawer();
    openAudioQualityModal();
  });
  document.getElementById("btnDrawerOpenTaste")?.addEventListener("click", () => {
    closeMobileDrawer();
    openTuneTasteModal();
  });
  document.getElementById("btnDrawerAuthAction")?.addEventListener("click", () => {
    closeMobileDrawer();
    openUserProfileModal();
  });

  // Brand Logo Clicks -> Smooth Navigate to Home & Scroll to Top
  const routeHomeAndScrollTop = () => {
    switchView("home");
    const stage = document.getElementById("spotifyMainStage");
    if (stage) stage.scrollTo({ top: 0, behavior: "smooth" });
  };
  document.getElementById("brandLogoHome")?.addEventListener("click", routeHomeAndScrollTop);
  document.getElementById("drawerBrandLogo")?.addEventListener("click", () => {
    closeMobileDrawer();
    routeHomeAndScrollTop();
  });

  // Wire previously unreferenced buttons
  document.getElementById("btnToggleLibrary")?.addEventListener("click", () => {
    if (window.innerWidth <= 900) {
      openMobileDrawer();
    } else {
      switchView("liked");
    }
  });
  document.getElementById("btnLibSearch")?.addEventListener("click", () => {
    const sInput = document.getElementById("masterSearchInput");
    if (sInput) {
      sInput.focus();
      sInput.select();
    }
    switchView("search");
  });
  document.getElementById("btnLibAdd")?.addEventListener("click", () => {
    openSpotifyModal();
  });

  // Dynamic Copyright Year
  const currentYear = new Date().getFullYear();
  document.querySelectorAll(".dyn-year").forEach(el => el.textContent = currentYear);
}

// Greeting calculation
function updateGreeting() {
  const title = document.getElementById("stageGreetingTitle");
  if (!title) return;
  const hour = new Date().getHours();
  if (hour < 12) title.textContent = "Good morning";
  else if (hour < 18) title.textContent = "Good afternoon";
  else title.textContent = "Good evening";
}

// Service Worker Registration for PWA capability
function registerPwaServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    });
  }
}

// Audio unlock on user touch/click
function unlockAudio() {
  BrowserPlayer.prime();
}
window.addEventListener("click", unlockAudio, { once: true });
window.addEventListener("keydown", unlockAudio, { once: true });
window.addEventListener("touchstart", unlockAudio, { once: true });

// Universal scroll engine: ensures mouse wheel anywhere on the viewport smoothly scrolls the main stage
window.addEventListener("wheel", (e) => {
  const stage = document.getElementById("spotifyMainStage");
  if (!stage) return;
  // Let independent scrollable components scroll naturally
  if (e.target && e.target.closest && e.target.closest(".library-list, .spotify-modal-card, .spotify-link-modal-card, select, input, textarea")) {
    return;
  }
  stage.scrollTop += e.deltaY;
}, { passive: true });

// Hash Route Controller (Supports direct links like #quran, #search, #home, #queue, #liked, #nowplaying, #radio)
function handleHashRoute() {
  const hash = (window.location.hash || "").replace(/^#/, "").toLowerCase();
  if (hash === "nowplaying" || hash === "now-playing") {
    if (typeof openExpandedPlayer === "function") openExpandedPlayer();
    return;
  }
  if (hash === "radio") {
    if (typeof switchView === "function") switchView("home");
    const radioSec = document.getElementById("sectionSpotifyRadioStations");
    if (radioSec) radioSec.scrollIntoView({ behavior: "smooth" });
    return;
  }
  if (["home", "search", "quran", "queue", "liked", "library", "ytmusic"].includes(hash)) {
    if (typeof switchView === "function") switchView(hash);
  }
}
window.addEventListener("hashchange", handleHashRoute);

// Horizontal Shelf Scroll Buttons Engine (Right-to-Left / Left-to-Right Carousel Navigation)
function initShelfScrollButtons() {
  document.querySelectorAll(".shelf-scroll-btn").forEach(btn => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = "true";

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const targetId = btn.getAttribute("data-target");
      if (!targetId) return;
      const shelf = document.getElementById(targetId);
      if (!shelf) return;

      const isNext = btn.classList.contains("btn-shelf-next");
      const scrollStep = Math.max(shelf.clientWidth * 0.75, 220);
      shelf.scrollBy({
        left: isNext ? scrollStep : -scrollStep,
        behavior: "smooth"
      });
    });
  });

  const updateShelfButtons = (shelf) => {
    const prevBtn = document.querySelector(`.btn-shelf-prev[data-target="${shelf.id}"]`);
    const nextBtn = document.querySelector(`.btn-shelf-next[data-target="${shelf.id}"]`);
    if (prevBtn) {
      prevBtn.classList.toggle("disabled", shelf.scrollLeft <= 5);
    }
    if (nextBtn) {
      const atEnd = shelf.scrollLeft + shelf.clientWidth >= shelf.scrollWidth - 5;
      nextBtn.classList.toggle("disabled", atEnd);
    }
  };

  const shelfContainers = document.querySelectorAll(".shelf-section .spotify-card-grid, .trending-tracks-pill-grid, #gridSearchPlaylists");
  shelfContainers.forEach(shelf => {
    if (!shelf.dataset.scrollBound) {
      shelf.dataset.scrollBound = "true";
      shelf.addEventListener("scroll", () => updateShelfButtons(shelf), { passive: true });
    }
    setTimeout(() => updateShelfButtons(shelf), 400);
  });
}
window.initShelfScrollButtons = initShelfScrollButtons;

// ==========================================================================
// DYNAMIC MOUSE MOVING HOVER EFFECTS (SPOTLIGHT & 3D KINETIC TILT)
// ==========================================================================
function initMouseHoverEffects() {
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    return; // Touch devices don't need mouse hover tracking
  }

  const mainStage = document.getElementById("spotifyMainStage");
  if (!mainStage) return;

  // 1. Ambient Stage Cursor Follower Glow
  let ambientGlow = document.getElementById("stageCursorAmbientGlow");
  if (!ambientGlow) {
    ambientGlow = document.createElement("div");
    ambientGlow.id = "stageCursorAmbientGlow";
    ambientGlow.className = "stage-cursor-ambient-glow";
    mainStage.appendChild(ambientGlow);
  }

  let mouseX = -1000;
  let mouseY = -1000;
  let currentX = -1000;
  let currentY = -1000;
  let isMoving = false;
  let animId = null;

  function renderAmbient() {
    currentX += (mouseX - currentX) * 0.12;
    currentY += (mouseY - currentY) * 0.12;
    ambientGlow.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;

    if (Math.abs(mouseX - currentX) > 0.5 || Math.abs(mouseY - currentY) > 0.5) {
      animId = requestAnimationFrame(renderAmbient);
    } else {
      isMoving = false;
    }
  }

  mainStage.addEventListener("pointermove", (e) => {
    const rect = mainStage.getBoundingClientRect();
    mouseX = e.clientX - rect.left + mainStage.scrollLeft;
    mouseY = e.clientY - rect.top + mainStage.scrollTop;
    ambientGlow.style.opacity = "1";

    if (!isMoving) {
      isMoving = true;
      animId = requestAnimationFrame(renderAmbient);
    }
  }, { passive: true });

  mainStage.addEventListener("pointerleave", () => {
    ambientGlow.style.opacity = "0";
  });

  // 2. Interactive Card Mouse Movement (Spotlight + Subtle 3D Tilt)
  const trackedCards = new WeakSet();

  function attachCardHover(card) {
    if (trackedCards.has(card)) return;
    trackedCards.add(card);

    let rafId = null;

    card.addEventListener("pointerenter", () => {
      card.style.setProperty("--spotlight-opacity", "1");
      card.style.transition = "transform 0.12s ease-out, box-shadow 0.15s ease-out, border-color 0.2s ease-out";
    });

    card.addEventListener("pointermove", (e) => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const percentX = (x / rect.width) * 100;
        const percentY = (y / rect.height) * 100;

        card.style.setProperty("--mouse-x", `${percentX.toFixed(1)}%`);
        card.style.setProperty("--mouse-y", `${percentY.toFixed(1)}%`);

        // Subtle 3D perspective tilt (max 4.5deg)
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const rotateX = ((y - centerY) / centerY) * -4.5;
        const rotateY = ((x - centerX) / centerX) * 4.5;

        // Dynamic shadow shift away from light source
        const shadowX = -rotateY * 1.5;
        const shadowY = rotateX * 1.5 + 8;

        card.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px) scale(1.015)`;
        card.style.boxShadow = `${shadowX.toFixed(1)}px ${shadowY.toFixed(1)}px 28px rgba(0, 0, 0, 0.55), 0 0 16px rgba(255, 255, 255, 0.05)`;
      });
    }, { passive: true });

    card.addEventListener("pointerleave", () => {
      if (rafId) cancelAnimationFrame(rafId);
      card.style.setProperty("--spotlight-opacity", "0");
      card.style.transition = "transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.4s ease-out, border-color 0.2s ease-out";
      card.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px) scale(1)";
      card.style.boxShadow = "";
    });
  }

  function bindAllCards() {
    const cards = document.querySelectorAll(".spotify-card, .hero-quick-card, .hot-track-pill, .genre-card, .surah-card");
    cards.forEach(attachCardHover);
  }

  bindAllCards();

  // Watch for dynamically added cards (when shelves or playlists render)
  const observer = new MutationObserver(() => {
    bindAllCards();
  });
  observer.observe(mainStage, { childList: true, subtree: true });
}
window.initMouseHoverEffects = initMouseHoverEffects;

// ==========================================================================
// TACTILE MOUSE CLICK EFFECT ENGINE (Emil Kowalski Physics Ripple & Sparks)
// ==========================================================================
function initMouseClickEffect() {
  let container = document.getElementById("clickEffectContainer");
  if (!container) {
    container = document.createElement("div");
    container.id = "clickEffectContainer";
    container.className = "click-effect-container";
    document.body.appendChild(container);
  }

  // Use pointerdown for instant zero-lag tactile feedback
  window.addEventListener("pointerdown", (e) => {
    // Only trigger for primary button (left click or touch)
    if (e.button !== undefined && e.button !== 0) return;

    // Throttle container count to avoid DOM buildup
    if (container.children.length > 8) {
      container.removeChild(container.firstElementChild);
    }

    const ripple = document.createElement("div");
    ripple.className = "click-ripple";
    ripple.style.left = `${e.clientX}px`;
    ripple.style.top = `${e.clientY}px`;

    const ring = document.createElement("div");
    ring.className = "click-ripple-ring";
    ripple.appendChild(ring);

    const core = document.createElement("div");
    core.className = "click-ripple-core";
    ripple.appendChild(core);

    // Spawn 4 compact micro-sparks with tighter radius
    const sparkCount = 4;
    for (let i = 0; i < sparkCount; i++) {
      const angle = (i * (360 / sparkCount) + (Math.random() * 20 - 10)) * (Math.PI / 180);
      const distance = 6 + Math.random() * 5;
      const tx = Math.cos(angle) * distance;
      const ty = Math.sin(angle) * distance;

      const spark = document.createElement("div");
      spark.className = "click-spark";
      spark.style.setProperty("--tx", `${tx.toFixed(1)}px`);
      spark.style.setProperty("--ty", `${ty.toFixed(1)}px`);
      ripple.appendChild(spark);
    }

    container.appendChild(ripple);

    // Auto cleanup
    setTimeout(() => {
      ripple.remove();
    }, 450);
  }, { passive: true });
}
window.initMouseClickEffect = initMouseClickEffect;

// Initialization on DOM ready
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  BrowserPlayer.init();
  restorePlaybackState();
  updateGreeting();
  updateUserProfileUI();
  loadDailySpotifyTrending(false);
  loadDailyRecommendations(false);
  renderHeroGrid();
  renderPlaylistsGrid();
  renderFeaturedQuran();
  renderIslamicVibes();
  renderSearchGenres();
  renderSidebarLibrary("all");
  renderSpotifyRadioStations();
  updateRadioUI();
  initEventListeners();
  initShelfScrollButtons();
  initMouseHoverEffects();
  initMouseClickEffect();
  initUserAuth();
  YtmClient.restoreFromStorage();
  loadYtmHomeShelves(false);
  registerPwaServiceWorker();
  handleHashRoute();

  // SimpMusic Quick Mood Chip Handlers
  document.querySelectorAll(".simpmusic-mood-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".simpmusic-mood-chip").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
      const mood = chip.getAttribute("data-mood") || "all";
      if (mood === "quran") {
        switchView("quran");
      } else if (mood === "charts") {
        document.getElementById("sectionDailyTrendingSpotify")?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (mood === "bollywood" || mood === "punjabi" || mood === "sufi") {
        const qMap = { bollywood: "Top Bollywood Hits", punjabi: "Top Punjabi Hits", sufi: "Sufi Nusrat Chill" };
        const masterIn = document.getElementById("masterSearchInput");
        const pageIn = document.getElementById("inPageSearchInput");
        if (masterIn) masterIn.value = qMap[mood];
        if (pageIn) pageIn.value = qMap[mood];
        switchView("search");
        if (typeof handleSearch === "function") handleSearch(qMap[mood]);
      } else {
        document.getElementById("viewHome")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  });

  // Global user-gesture audio unlocker for Web Audio API & Media Elements
  const unlockGlobalAudio = () => {
    if (typeof EqualizerEngine !== "undefined" && EqualizerEngine.audioCtx && EqualizerEngine.audioCtx.state === "suspended") {
      EqualizerEngine.audioCtx.resume().catch(() => {});
    }
    if (BrowserPlayer && BrowserPlayer.audio) {
      BrowserPlayer.audio.muted = false;
      BrowserPlayer.audio.removeAttribute("muted");
      if (BrowserPlayer.audio.volume === 0) BrowserPlayer.setVolume(100);
    }
  };
  window.addEventListener("pointerdown", unlockGlobalAudio, { passive: true });
  window.addEventListener("keydown", unlockGlobalAudio, { passive: true });
  window.addEventListener("click", unlockGlobalAudio, { passive: true });

  fetchState();
  setInterval(fetchState, 1200);
  try { window.AndroidAudioBridge?.notifyWebReady?.(); } catch (_) {}
});


