const crypto = require("crypto");
const https = require("https");

const ytmKeepAliveAgent = new https.Agent({ keepAlive: true, maxSockets: 16 });

const YTM_ORIGIN = "https://music.youtube.com";
const YTM_API_BASE = "https://music.youtube.com/youtubei/v1";

const WEB_REMIX_CLIENT = {
  clientName: "WEB_REMIX",
  clientVersion: "1.20260304.03.00",
  xClientName: "67",
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"
};

const SEARCH_PARAMS = {
  songs: "EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D",
  videos: "EgWKAQIQAWoKEAMQBBAJEAoQBQ%3D%3D",
  albums: "EgWKAQIYAWoKEAMQBBAJEAoQBQ%3D%3D",
  playlists: "EgWKAQIoAWoKEAMQBBAJEAoQBQ%3D%3D",
  community_playlists: "EgeKAQQoAEAB",
  artists: "EgWKAQIgAWoKEAMQBBAJEAoQBQ%3D%3D"
};

function parseCookieMap(cookieStr) {
  const map = {};
  if (!cookieStr || typeof cookieStr !== "string") return map;
  for (const part of cookieStr.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) map[key] = val;
  }
  return map;
}

function createSapisidHash(cookieStr) {
  const map = parseCookieMap(cookieStr);
  const sapisid = map["SAPISID"] || map["__Secure-3PAPISID"] || map["__Secure-1PAPISID"];
  if (!sapisid) return null;
  const ts = Math.floor(Date.now() / 1000);
  const hash = crypto
    .createHash("sha1")
    .update(`${ts} ${sapisid} ${YTM_ORIGIN}`)
    .digest("hex");
  return `SAPISIDHASH ${ts}_${hash}`;
}

function makeYtmContext(opts = {}) {
  const gl = opts.gl || process.env.YTM_GL || "IN";
  const hl = opts.hl || process.env.YTM_HL || "en";
  return {
    client: {
      clientName: WEB_REMIX_CLIENT.clientName,
      clientVersion: WEB_REMIX_CLIENT.clientVersion,
      gl,
      hl,
      ...(opts.visitorData ? { visitorData: opts.visitorData } : {})
    },
    user: {
      lockedSafetyMode: false
    }
  };
}

async function ytmInnerTubePost(endpoint, payload = {}, opts = {}) {
  const cookie = opts.cookie || "";
  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json",
    "User-Agent": WEB_REMIX_CLIENT.userAgent,
    "X-Goog-Api-Format-Version": "1",
    "X-YouTube-Client-Name": WEB_REMIX_CLIENT.xClientName,
    "X-YouTube-Client-Version": WEB_REMIX_CLIENT.clientVersion,
    "X-Goog-Authuser": String(opts.authUser ?? 0),
    "x-origin": YTM_ORIGIN,
    "Origin": YTM_ORIGIN,
    "Referer": `${YTM_ORIGIN}/`
  };
  if (opts.visitorData) {
    headers["X-Goog-Visitor-Id"] = opts.visitorData;
  }
  if (cookie) {
    headers["Cookie"] = cookie;
    const auth = createSapisidHash(cookie);
    if (auth) headers["Authorization"] = auth;
  }

  const cleanEndpoint = String(endpoint || "").replace(/^\/+/, "");
  const sep = cleanEndpoint.includes("?") ? "&" : "?";
  const url = `${YTM_API_BASE}/${cleanEndpoint}${sep}prettyPrint=false`;

  const timeoutMs = opts.timeoutMs || 6500;
  const bodyStr = JSON.stringify({
    context: makeYtmContext(opts),
    ...payload
  });
  headers["Content-Length"] = Buffer.byteLength(bodyStr);

  return await new Promise((resolve, reject) => {
    const reqOpts = {
      method: "POST",
      headers,
      agent: ytmKeepAliveAgent,
      family: 4,
      timeout: timeoutMs
    };
    const req = https.request(url, reqOpts, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        if (res.statusCode < 200 || res.statusCode >= 300) {
          return reject(new Error(`YTM API ${cleanEndpoint} HTTP ${res.statusCode}`));
        }
        try {
          resolve(JSON.parse(raw));
        } catch (err) {
          reject(new Error(`YTM API ${cleanEndpoint} invalid JSON`));
        }
      });
    });
    req.on("timeout", () => {
      req.destroy(new Error(`YTM API ${cleanEndpoint} timeout`));
    });
    req.on("error", (err) => reject(err));
    if (opts.signal) {
      if (opts.signal.aborted) {
        req.destroy(new Error("Aborted"));
        return;
      }
      opts.signal.addEventListener("abort", () => req.destroy(new Error("Aborted")), { once: true });
    }
    req.write(bodyStr);
    req.end();
  });
}

function runsText(runsObj) {
  if (!runsObj) return "";
  if (typeof runsObj === "string") return runsObj;
  if (typeof runsObj.simpleText === "string") return runsObj.simpleText;
  if (Array.isArray(runsObj.runs)) {
    return runsObj.runs.map(r => r?.text || "").join("");
  }
  return "";
}

function bestThumbnail(renderer, fallbackVideoId = null) {
  const thumbs =
    renderer?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    renderer?.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails ||
    renderer?.thumbnails ||
    [];
  if (Array.isArray(thumbs) && thumbs.length > 0) {
    let url = thumbs[thumbs.length - 1]?.url || thumbs[0]?.url || "";
    if (url.startsWith("//")) url = `https:${url}`;
    if (url.includes("lh3.googleusercontent.com") && url.includes("=w")) {
      url = url.replace(/=w\d+-h\d+[^&\s]*/i, "=w544-h544-l90-rj");
    }
    if (url) return url;
  }
  if (fallbackVideoId) {
    return `https://i.ytimg.com/vi/${fallbackVideoId}/hqdefault.jpg`;
  }
  return "logo.png";
}

function parseDurationTextToMs(txt) {
  if (!txt || typeof txt !== "string") return 0;
  const match = txt.trim().match(/^(\d+:)?\d+:\d+$/);
  if (!match) return 0;
  const parts = txt.trim().split(":").map(Number);
  if (parts.some(isNaN)) return 0;
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000;
  if (parts.length === 3) return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  return 0;
}

function parseResponsiveListItem(item) {
  const r = item?.musicResponsiveListItemRenderer || item;
  if (!r || !Array.isArray(r.flexColumns)) return null;

  const col0Runs = r.flexColumns[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const col1Runs = r.flexColumns[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];
  const col2Runs = r.flexColumns[2]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [];

  const title = col0Runs.map(x => x.text || "").join("").trim();
  if (!title) return null;

  const videoId =
    r.playlistItemData?.videoId ||
    col0Runs.find(x => x?.navigationEndpoint?.watchEndpoint?.videoId)?.navigationEndpoint?.watchEndpoint?.videoId ||
    r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ||
    r.navigationEndpoint?.watchEndpoint?.videoId ||
    null;

  const browseId =
    r.navigationEndpoint?.browseEndpoint?.browseId ||
    col0Runs.find(x => x?.navigationEndpoint?.browseEndpoint?.browseId)?.navigationEndpoint?.browseEndpoint?.browseId ||
    null;

  // Separate artists & duration from col1 / col2 runs
  const allMetaRuns = [...col1Runs, ...col2Runs].filter(x => x?.text && x.text !== " • " && x.text !== "•");
  let durationMs = 0;
  const artistCandidates = [];

  for (const run of col1Runs) {
    const t = (run.text || "").trim();
    if (!t || t === "•" || t === "·" || t === "&" || t === ",") continue;
    const dMs = parseDurationTextToMs(t);
    if (dMs > 0) {
      durationMs = dMs;
      continue;
    }
    const pageType = run.navigationEndpoint?.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || "";
    if (pageType === "MUSIC_PAGE_TYPE_ALBUM") continue;
    if (/^(Song|Video|Single|EP|Album|Playlist|Artist|Podcast|\d[\d.,]*[KMB]?\s*(views|plays|songs|tracks))$/i.test(t)) {
      continue;
    }
    if (pageType === "MUSIC_PAGE_TYPE_ARTIST" || (artistCandidates.length === 0 && !pageType)) {
      artistCandidates.push(t);
    }
  }
  if (!durationMs) {
    for (const run of allMetaRuns) {
      const dMs = parseDurationTextToMs(run.text || "");
      if (dMs > 0) {
        durationMs = dMs;
        break;
      }
    }
  }

  const author = artistCandidates.length > 0
    ? artistCandidates.join(", ")
    : runsText(r.flexColumns[1]?.musicResponsiveListItemFlexColumnRenderer?.text)
        .replace(/^(Song|Video)\s*•\s*/i, "")
        .split("•")[0]
        .trim() || "YouTube Music";

  if (videoId) {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    return {
      type: "song",
      id: `yt-${videoId}`,
      videoId,
      title,
      author,
      artist: author,
      duration: durationMs || 210000,
      artworkUrl: bestThumbnail(r, videoId),
      url: watchUrl,
      proxyStreamUrl: `/api/stream-audio?url=${encodeURIComponent(watchUrl)}`,
      source: "ytmusic"
    };
  }

  if (browseId) {
    const isPlaylist = browseId.startsWith("VL") || browseId.startsWith("MPRE") || browseId.startsWith("OLAK") || browseId.startsWith("PL");
    const listId = browseId.startsWith("VL") ? browseId.slice(2) : browseId;
    return {
      type: isPlaylist ? "playlist" : "item",
      id: browseId,
      browseId,
      playlistId: listId,
      title,
      author,
      artworkUrl: bestThumbnail(r, null),
      url: isPlaylist ? `https://music.youtube.com/playlist?list=${listId}` : `https://music.youtube.com/browse/${browseId}`,
      source: "ytmusic"
    };
  }

  return null;
}

function parseTwoRowItem(item) {
  const r = item?.musicTwoRowItemRenderer || item;
  if (!r) return null;
  const title = runsText(r.title).trim();
  if (!title) return null;

  const nav = r.navigationEndpoint || {};
  const videoId =
    nav.watchEndpoint?.videoId ||
    r.thumbnailOverlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint?.videoId ||
    null;
  const browseId = nav.browseEndpoint?.browseId || null;
  const playlistId =
    nav.watchPlaylistEndpoint?.playlistId ||
    nav.watchEndpoint?.playlistId ||
    (browseId && browseId.startsWith("VL") ? browseId.slice(2) : browseId);

  const subtitle = runsText(r.subtitle).trim();
  const artworkUrl = bestThumbnail(r, videoId);
  const pageType = nav.browseEndpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType || "";

  if (videoId && (!browseId || pageType === "MUSIC_PAGE_TYPE_UNKNOWN")) {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    return {
      type: "song",
      id: `yt-${videoId}`,
      videoId,
      title,
      author: subtitle.replace(/^Song\s*•\s*/i, "").trim() || "YouTube Music",
      artist: subtitle.replace(/^Song\s*•\s*/i, "").trim() || "YouTube Music",
      duration: 210000,
      artworkUrl,
      url: watchUrl,
      proxyStreamUrl: `/api/stream-audio?url=${encodeURIComponent(watchUrl)}`,
      source: "ytmusic"
    };
  }

  return {
    type: pageType.includes("ARTIST") ? "artist" : "playlist",
    id: browseId || playlistId || `ytm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    browseId,
    playlistId,
    title,
    author: subtitle || "YouTube Music",
    artworkUrl,
    url: playlistId && (String(playlistId).startsWith("PL") || String(playlistId).startsWith("RD") || String(playlistId).startsWith("OL") || browseId?.startsWith("VL"))
      ? `https://music.youtube.com/playlist?list=${playlistId}`
      : `https://music.youtube.com/browse/${browseId || playlistId}`,
    source: "ytmusic"
  };
}

function collectSectionListRenderers(obj, out = []) {
  if (!obj || typeof obj !== "object") return out;
  if (Array.isArray(obj)) {
    for (const v of obj) collectSectionListRenderers(v, out);
    return out;
  }
  if (obj.musicShelfRenderer) out.push({ kind: "shelf", node: obj.musicShelfRenderer });
  if (obj.musicCarouselShelfRenderer) out.push({ kind: "carousel", node: obj.musicCarouselShelfRenderer });
  if (obj.gridRenderer) out.push({ kind: "grid", node: obj.gridRenderer });
  if (obj.musicPlaylistShelfRenderer) out.push({ kind: "playlistShelf", node: obj.musicPlaylistShelfRenderer });
  for (const key of Object.keys(obj)) {
    if (key === "musicShelfRenderer" || key === "musicCarouselShelfRenderer" || key === "gridRenderer" || key === "musicPlaylistShelfRenderer") continue;
    collectSectionListRenderers(obj[key], out);
  }
  return out;
}

function parseShelvesFromBrowseOrSearch(json) {
  const rawShelves = collectSectionListRenderers(json, []);
  const shelves = [];
  for (const entry of rawShelves) {
    const node = entry.node;
    const header =
      node?.header?.musicCarouselShelfBasicHeaderRenderer ||
      node?.header?.musicShelfRenderer ||
      node;
    const title = runsText(header?.title || node?.title).trim() || "YouTube Music";
    const strapline = runsText(header?.strapline).trim();
    const rawItems = node.contents || node.items || [];
    const items = [];
    for (const raw of rawItems) {
      let parsed = null;
      if (raw?.musicResponsiveListItemRenderer) parsed = parseResponsiveListItem(raw);
      else if (raw?.musicTwoRowItemRenderer) parsed = parseTwoRowItem(raw);
      if (parsed) items.push(parsed);
    }
    if (items.length > 0) {
      const allSongs = items.every(it => Boolean(it.videoId));
      shelves.push({
        title,
        strapline,
        shelfType: (entry.kind === "shelf" || (allSongs && /quick\s*picks|songs/i.test(title))) ? "quick_picks" : (allSongs ? "songs" : "cards"),
        items
      });
    }
  }
  return shelves;
}

async function searchYtm(query, filter = "songs", limit = 20, opts = {}) {
  const cleanQ = String(query || "").trim();
  if (!cleanQ) return [];
  const params = SEARCH_PARAMS[filter] || undefined;
  const payload = { query: cleanQ, ...(params ? { params } : {}) };
  const json = await ytmInnerTubePost("search", payload, opts);
  const shelves = parseShelvesFromBrowseOrSearch(json);
  const items = [];
  const seen = new Set();
  for (const shelf of shelves) {
    for (const it of shelf.items) {
      const key = it.videoId || it.browseId || it.title;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(it);
      if (items.length >= limit) return items;
    }
  }
  return items;
}

async function getYtmSuggestions(query, opts = {}) {
  const cleanQ = String(query || "").trim();
  if (!cleanQ) return [];
  const json = await ytmInnerTubePost("music/get_search_suggestions", { input: cleanQ }, { ...opts, timeoutMs: 3000 });
  const contents = json?.contents || [];
  const suggestions = [];
  for (const sec of contents) {
    const items = sec?.searchSuggestionsSectionRenderer?.contents || [];
    for (const c of items) {
      const sug = c?.searchSuggestionRenderer;
      if (sug) {
        const text = runsText(sug.suggestion).trim();
        if (text) suggestions.push(text);
      }
    }
  }
  return Array.from(new Set(suggestions)).slice(0, 8);
}

async function getYtmHome(opts = {}) {
  const json = await ytmInnerTubePost("browse", { browseId: "FEmusic_home" }, opts);
  const shelves = parseShelvesFromBrowseOrSearch(json);
  const contToken =
    json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.continuations?.[0]?.nextContinuationData?.continuation ||
    null;
  if (contToken && shelves.length < 4) {
    try {
      const contJson = await ytmInnerTubePost(`browse?continuation=${encodeURIComponent(contToken)}&ctoken=${encodeURIComponent(contToken)}`, {}, { ...opts, timeoutMs: 4500 });
      shelves.push(...parseShelvesFromBrowseOrSearch(contJson));
    } catch (_) {}
  }
  const chipRuns = json?.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.header?.chipCloudRenderer?.chips || [];
  const chips = chipRuns.map(c => ({
    label: runsText(c?.chipCloudChipRenderer?.text).trim(),
    params: c?.chipCloudChipRenderer?.navigationEndpoint?.browseEndpoint?.params || ""
  })).filter(c => c.label);
  return { shelves, chips };
}

async function getYtmExplore(opts = {}) {
  const json = await ytmInnerTubePost("browse", { browseId: "FEmusic_explore" }, opts);
  const shelves = parseShelvesFromBrowseOrSearch(json);
  return { shelves };
}

async function getYtmLiked(opts = {}) {
  const json = await ytmInnerTubePost("browse", { browseId: "FEmusic_liked_videos" }, opts);
  const shelves = parseShelvesFromBrowseOrSearch(json);
  const tracks = [];
  for (const s of shelves) {
    for (const it of s.items) {
      if (it.videoId) tracks.push(it);
    }
  }
  return { tracks, shelves };
}

async function getYtmLibrary(opts = {}) {
  const [landingJson, likedPlJson] = await Promise.allSettled([
    ytmInnerTubePost("browse", { browseId: "FEmusic_library_landing" }, opts),
    ytmInnerTubePost("browse", { browseId: "FEmusic_liked_playlists" }, opts)
  ]);
  const shelves = [];
  const playlists = [];
  if (landingJson.status === "fulfilled") {
    shelves.push(...parseShelvesFromBrowseOrSearch(landingJson.value));
  }
  if (likedPlJson.status === "fulfilled") {
    const plShelves = parseShelvesFromBrowseOrSearch(likedPlJson.value);
    for (const s of plShelves) {
      for (const it of s.items) {
        playlists.push(it);
      }
    }
  }
  return { shelves, playlists };
}

async function getYtmPlaylist(idOrBrowseId, opts = {}) {
  let browseId = String(idOrBrowseId || "").trim();
  if (!browseId) return null;
  if (browseId.includes("list=")) {
    const m = browseId.match(/[?&]list=([a-zA-Z0-9_-]+)/i);
    if (m && m[1]) browseId = m[1];
  }
  if (!browseId.startsWith("VL") && !browseId.startsWith("MPRE") && !browseId.startsWith("FE") && !browseId.startsWith("UC")) {
    browseId = `VL${browseId}`;
  }
  const json = await ytmInnerTubePost("browse", { browseId }, opts);
  const headerRenderer =
    json?.header?.musicResponsiveHeaderRenderer ||
    json?.header?.musicDetailHeaderRenderer ||
    json?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.musicResponsiveHeaderRenderer ||
    {};

  const title = runsText(headerRenderer.title).trim() || "YouTube Music Playlist";
  const author = runsText(headerRenderer.straplineTextOne || headerRenderer.subtitle).trim() || "YouTube Music";
  const description = runsText(headerRenderer.description?.musicDescriptionShelfRenderer?.description || headerRenderer.description).trim() || "";
  const artworkUrl = bestThumbnail(headerRenderer, null);

  const shelves = parseShelvesFromBrowseOrSearch(json);
  const tracks = [];
  for (const s of shelves) {
    for (const it of s.items) {
      if (it.videoId) tracks.push(it);
    }
  }

  return {
    id: browseId,
    title,
    name: title,
    author,
    description,
    artworkUrl: artworkUrl === "logo.png" ? (tracks[0]?.artworkUrl || "logo.png") : artworkUrl,
    tracks,
    trackCount: tracks.length,
    source: "ytmusic"
  };
}

async function getYtmNextUp(videoId, playlistId = null, opts = {}) {
  const payload = {
    videoId,
    playlistId: playlistId || `RDAMVM${videoId}`,
    isAudioOnly: true
  };
  const json = await ytmInnerTubePost("next", payload, opts);
  const tabs = json?.contents?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || [];
  const queueContents =
    tabs[0]?.tabRenderer?.content?.musicQueueRenderer?.content?.playlistPanelRenderer?.contents || [];
  const tracks = [];
  for (const item of queueContents) {
    const pv = item?.playlistPanelVideoRenderer;
    if (!pv || !pv.videoId) continue;
    const vid = pv.videoId;
    const watchUrl = `https://www.youtube.com/watch?v=${vid}`;
    tracks.push({
      id: `yt-${vid}`,
      videoId: vid,
      title: runsText(pv.title).trim() || "Track",
      author: runsText(pv.longBylineText || pv.shortBylineText).split("•")[0].trim() || "YouTube Music",
      artist: runsText(pv.longBylineText || pv.shortBylineText).split("•")[0].trim() || "YouTube Music",
      duration: parseDurationTextToMs(runsText(pv.lengthText)) || 210000,
      artworkUrl: bestThumbnail(pv, vid),
      url: watchUrl,
      proxyStreamUrl: `/api/stream-audio?url=${encodeURIComponent(watchUrl)}`,
      source: "ytmusic"
    });
  }
  return { tracks };
}

async function getYtmAccountInfo(cookie) {
  if (!cookie) return null;
  const json = await ytmInnerTubePost("account/account_menu", {}, { cookie, timeoutMs: 5000 });
  const header = json?.actions?.[0]?.openPopupAction?.popup?.multiPageMenuRenderer?.header?.activeAccountHeaderRenderer;
  if (!header) return null;
  const name = runsText(header.accountName).trim();
  const email = runsText(header.email).trim();
  const handle = runsText(header.channelHandle).trim();
  const thumbs = header.accountPhoto?.thumbnails || [];
  const avatar = thumbs[thumbs.length - 1]?.url || "logo.png";
  if (!name && !email) return null;
  return {
    authenticated: true,
    name: name || handle || email || "YouTube Music User",
    email,
    handle,
    avatar
  };
}

async function rateYtmTrack(videoId, status = "LIKE", opts = {}) {
  if (!videoId || !opts.cookie) {
    throw new Error("Google YouTube Music login required to sync likes");
  }
  const ep = status === "DISLIKE" ? "like/dislike" : status === "INDIFFERENT" ? "like/removelike" : "like/like";
  return await ytmInnerTubePost(ep, { target: { videoId } }, opts);
}

function parseSearchQueryAndFilter(rawQuery, explicitFilterMode = "filterless") {
  let q = String(rawQuery || "").replace(/\u00A0/g, " ").replace(/\u200B/g, "").trim();
  let filterMode = explicitFilterMode || "filterless";

  if (/^#strict\b/i.test(q) || /^#\s*/.test(q) && q.startsWith("#")) {
    filterMode = "strict";
    q = q.replace(/^#(?:strict\b)?/i, "").trim();
  } else if (/^\*vibes\b/i.test(q) || q.startsWith("*")) {
    filterMode = "remix";
    q = q.replace(/^\*(?:vibes\b)?/i, "").trim();
  } else if (/^~free\b/i.test(q) || q.startsWith("~")) {
    filterMode = "filterless";
    q = q.replace(/^~(?:free\b)?/i, "").trim();
  }

  return { query: q, filterMode };
}

function scoreTrackSearchRelevance(query, title, author, source) {
  const qNorm = (query || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const tNorm = (title || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const aNorm = (author || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  const qWords = qNorm.split(" ").filter(w => w.length >= 2);
  if (qWords.length === 0) return 10;

  let score = 0;
  if (tNorm === qNorm) score += 105;
  else if (tNorm.startsWith(qNorm) || tNorm.includes(` ${qNorm} `)) score += 82;
  else if (tNorm.includes(qNorm)) score += 62;

  const matchedTitle = qWords.filter(w => tNorm.includes(w)).length;
  const matchedAuthor = qWords.filter(w => aNorm.includes(w)).length;
  score += (matchedTitle / qWords.length) * 54;
  score += (matchedAuthor / qWords.length) * 38;

  if (source === "ytmusic") score += 20;
  else if (source === "jiosaavn") score += 12;
  else if (source === "youtube") score += 8;

  // Demote cover/instrumental/spa/lullaby knockoffs unless explicitly asked
  const penalties = [
    ["instrumental", 42],
    ["piano", 32],
    ["meditation", 55],
    ["spa", 55],
    ["lullaby", 45],
    ["tribute", 40],
    ["cover", 28],
    ["karaoke", 35],
    ["ringtone", 50],
    ["8d audio", 35],
    ["slowed", 20],
    ["sped up", 20],
    ["reverb", 16],
    ["reaction", 65],
    ["loop", 42],
    ["1 hour", 45]
  ];
  const combinedText = `${tNorm} ${aNorm}`;
  for (const [kw, pts] of penalties) {
    if (!qNorm.includes(kw) && combinedText.includes(kw)) {
      score -= pts;
    }
  }
  return score;
}

function sendJson(res, status, data) {
  if (res.headersSent) return;
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  if (req.method !== "POST" && req.method !== "PUT") return {};
  return await new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => {
      if (raw.length < 262144) raw += c;
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(raw || "{}"));
      } catch (_) {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

async function handleYtmHttpRequest({ req, res, pathname, parsedUrl, getSessionUser, getGuestUser, userStore, GUEST_USER_ID }) {
  if (!pathname.startsWith("/api/ytmusic")) return false;

  const sessionUser = getSessionUser ? getSessionUser(req) : null;
  const userId = sessionUser ? sessionUser.id : (GUEST_USER_ID || "local_guest_default");
  if (!sessionUser && getGuestUser) getGuestUser();

  const headerCookie = (req.headers["x-ytm-cookie"] || "").trim();
  const storedAuth = userStore?.getYtmAuth ? userStore.getYtmAuth(userId) : null;
  const activeCookie = headerCookie || storedAuth?.cookie || "";

  try {
    if (pathname === "/api/ytmusic/auth" && req.method === "POST") {
      const body = await readJsonBody(req);
      const cookie = String(body.cookie || headerCookie || "").trim();
      const email = String(body.email || "").trim();
      const name = String(body.name || "").trim();
      if (!cookie && !email) {
        sendJson(res, 400, { success: false, error: "Missing Google / YouTube Music cookie or account" });
        return true;
      }

      let account = null;
      if (cookie) {
        try {
          account = await getYtmAccountInfo(cookie);
        } catch (_) {}
        if (!account) {
          const hasSapisid = Boolean(createSapisidHash(cookie));
          if (!hasSapisid && !email) {
            sendJson(res, 401, { success: false, error: "Cookie is missing SAPISID session token. Please sign in again." });
            return true;
          }
          account = {
            authenticated: true,
            name: name || email || "YouTube Music Account",
            email,
            handle: "",
            avatar: "logo.png"
          };
        }
      } else {
        account = {
          authenticated: true,
          name: name || email.split("@")[0],
          email,
          handle: "",
          avatar: "logo.png"
        };
      }

      if (userStore?.setYtmAuth) {
        userStore.setYtmAuth(userId, cookie, account);
      }
      sendJson(res, 200, { success: true, authenticated: true, account, hasCookie: Boolean(cookie) });
      return true;
    }

    if (pathname === "/api/ytmusic/logout" && req.method === "POST") {
      if (userStore?.setYtmAuth) {
        userStore.setYtmAuth(userId, "", null);
      }
      sendJson(res, 200, { success: true, authenticated: false });
      return true;
    }

    if (pathname === "/api/ytmusic/account") {
      let account = storedAuth?.account || null;
      if (activeCookie && !account) {
        try {
          account = await getYtmAccountInfo(activeCookie);
          if (account && userStore?.setYtmAuth) {
            userStore.setYtmAuth(userId, activeCookie, account);
          }
        } catch (_) {}
      }
      sendJson(res, 200, {
        success: true,
        authenticated: Boolean(activeCookie || account?.authenticated),
        hasCookie: Boolean(activeCookie),
        account
      });
      return true;
    }

    if (pathname === "/api/ytmusic/home") {
      const [homeData, exploreData] = await Promise.all([
        getYtmHome({ cookie: activeCookie }).catch(() => ({ shelves: [], chips: [] })),
        getYtmExplore({ cookie: activeCookie }).catch(() => ({ shelves: [] }))
      ]);
      const combinedShelves = [...(homeData.shelves || [])];
      for (const es of (exploreData.shelves || [])) {
        if (!combinedShelves.some(h => h.title === es.title)) {
          combinedShelves.push(es);
        }
      }
      sendJson(res, 200, {
        success: true,
        authenticated: Boolean(activeCookie),
        chips: homeData.chips || [],
        shelves: combinedShelves
      });
      return true;
    }

    if (pathname === "/api/ytmusic/explore") {
      const data = await getYtmExplore({ cookie: activeCookie });
      sendJson(res, 200, { success: true, shelves: data.shelves || [] });
      return true;
    }

    if (pathname === "/api/ytmusic/search") {
      const rawQ = parsedUrl.searchParams.get("q") || "";
      const { query: cleanQ } = parseSearchQueryAndFilter(rawQ);
      const type = (parsedUrl.searchParams.get("type") || "songs").toLowerCase();
      if (!cleanQ) {
        sendJson(res, 400, { success: false, error: "Missing search query" });
        return true;
      }
      if (type === "all") {
        const [songs, playlists, albums] = await Promise.all([
          searchYtm(cleanQ, "songs", 15, { cookie: activeCookie }).catch(() => []),
          searchYtm(cleanQ, "playlists", 6, { cookie: activeCookie }).catch(() => []),
          searchYtm(cleanQ, "albums", 4, { cookie: activeCookie }).catch(() => [])
        ]);
        sendJson(res, 200, { success: true, query: cleanQ, results: songs, playlists: [...playlists, ...albums] });
        return true;
      }
      const results = await searchYtm(cleanQ, type, 20, { cookie: activeCookie });
      sendJson(res, 200, { success: true, query: cleanQ, type, results });
      return true;
    }

    if (pathname === "/api/ytmusic/suggestions") {
      const rawQ = parsedUrl.searchParams.get("q") || "";
      const { query: cleanQ } = parseSearchQueryAndFilter(rawQ);
      const suggestions = cleanQ ? await getYtmSuggestions(cleanQ, { cookie: activeCookie }).catch(() => []) : [];
      sendJson(res, 200, { success: true, query: cleanQ, suggestions });
      return true;
    }

    if (pathname === "/api/ytmusic/library") {
      if (!activeCookie) {
        sendJson(res, 200, { success: true, authenticated: false, shelves: [], playlists: [] });
        return true;
      }
      const data = await getYtmLibrary({ cookie: activeCookie });
      sendJson(res, 200, { success: true, authenticated: true, shelves: data.shelves || [], playlists: data.playlists || [] });
      return true;
    }

    if (pathname === "/api/ytmusic/liked") {
      if (!activeCookie) {
        sendJson(res, 200, { success: true, authenticated: false, tracks: [] });
        return true;
      }
      const data = await getYtmLiked({ cookie: activeCookie });
      sendJson(res, 200, { success: true, authenticated: true, tracks: data.tracks || [] });
      return true;
    }

    if (pathname === "/api/ytmusic/playlist") {
      const id = parsedUrl.searchParams.get("id") || parsedUrl.searchParams.get("browseId") || parsedUrl.searchParams.get("url") || "";
      if (!id) {
        sendJson(res, 400, { success: false, error: "Missing playlist id" });
        return true;
      }
      const playlist = await getYtmPlaylist(id, { cookie: activeCookie });
      sendJson(res, playlist ? 200 : 404, playlist ? { success: true, playlist } : { success: false, error: "Playlist not found" });
      return true;
    }

    if (pathname === "/api/ytmusic/next") {
      const videoId = parsedUrl.searchParams.get("videoId") || "";
      const playlistId = parsedUrl.searchParams.get("playlistId") || null;
      if (!videoId) {
        sendJson(res, 400, { success: false, error: "Missing videoId" });
        return true;
      }
      const data = await getYtmNextUp(videoId, playlistId, { cookie: activeCookie });
      sendJson(res, 200, { success: true, tracks: data.tracks || [] });
      return true;
    }

    if (pathname === "/api/ytmusic/like" && req.method === "POST") {
      const body = await readJsonBody(req);
      const videoId = body.videoId || "";
      const status = body.status || "LIKE";
      await rateYtmTrack(videoId, status, { cookie: activeCookie });
      sendJson(res, 200, { success: true, videoId, status });
      return true;
    }

    if (pathname === "/api/ytmusic/alternate-ids") {
      const rawQ = (parsedUrl.searchParams.get("q") || "").trim();
      const title = (parsedUrl.searchParams.get("title") || "").trim();
      const artist = (parsedUrl.searchParams.get("artist") || "").trim();
      const excludeRaw = (parsedUrl.searchParams.get("exclude") || "").trim();
      const excludeIds = new Set(excludeRaw.split(",").map(s => s.trim()).filter(Boolean));
      const candidates = await findAlternateEmbeddableYouTubeIds({
        query: rawQ || [title, artist].filter(Boolean).join(" "),
        title,
        artist,
        excludeIds,
        cookie: activeCookie
      });
      sendJson(res, 200, {
        success: true,
        videoIds: candidates.map(c => c.id),
        candidates
      });
      return true;
    }
  } catch (err) {
    sendJson(res, 500, { success: false, error: err.message });
    return true;
  }

  return false;
}

const GENERIC_UPLOADER_RE = /\b(vevo|topic|official|records|music|entertainment|pictures|films|studios|channel|t-?series|sony|zee|tips|yrf|saregama|shemaroo|speed|eros|lyrical|lyrics|jukebox|trending|youtube|various artists|auto-?generated)\b/i;

function isGenericMusicUploader(name) {
  const s = (name || "").trim();
  if (!s || s.length < 2) return true;
  return GENERIC_UPLOADER_RE.test(s);
}

async function searchAudiusTracks(query, limit = 5, signal = null) {
  const cleanQ = (query || "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleanQ || signal?.aborted) return [];
  try {
    const url = `https://discoveryprovider.audius.co/v1/tracks/search?query=${encodeURIComponent(cleanQ)}&limit=${Math.min(limit, 8)}`;
    const timeoutSig = AbortSignal.timeout(3000);
    const fetchSig = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;
    const res = await fetch(url, { signal: fetchSig });
    if (!res.ok) return [];
    const json = await res.json().catch(() => null);
    const rows = Array.isArray(json?.data) ? json.data : [];
    return rows
      .filter(r => r && r.id && r.title && r.is_streamable !== false && (!r.duration || r.duration >= 45))
      .map(r => {
        const streamUrl = `https://discoveryprovider.audius.co/v1/tracks/${r.id}/stream`;
        const art = r.artwork?.["480x480"] || r.artwork?.["150x150"] || "logo.png";
        return {
          id: `audius_${r.id}`,
          title: String(r.title || "").trim(),
          author: String(r.user?.name || r.user?.handle || "Audius Artist").trim(),
          duration: Math.round((r.duration || 0) * 1000),
          artworkUrl: art,
          streamUrl,
          rawStreamUrl: streamUrl,
          source: "audius"
        };
      });
  } catch (_) {
    return [];
  }
}

async function checkYouTubeVideoEmbeddable(videoId, signal = null) {
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId) || signal?.aborted) return false;
  try {
    const timeoutSig = AbortSignal.timeout(2500);
    const fetchSig = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;
    const res = await fetch(`https://www.youtube.com/embed/${encodeURIComponent(videoId)}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
      },
      signal: fetchSig
    });
    if (!res.ok) return false;
    const html = await res.text();
    return !/"status":"ERROR"|"status":"UNPLAYABLE"|"status":"LOGIN_REQUIRED"|Video unavailable|Playback on other websites has been disabled|PRIVATE_VIDEO/i.test(html);
  } catch (_) {
    return false;
  }
}

async function findAlternateEmbeddableYouTubeIds({ query = "", title = "", artist = "", excludeIds = new Set(), cookie = null, signal = null } = {}) {
  const cleanTitle = (title || query || "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\|.*$/, "").replace(/\s+/g, " ").trim();
  const cleanArtist = isGenericMusicUploader(artist) ? "" : (artist || "").split(/[,&x/]|feat\.|ft\./i)[0].trim();
  const baseQuery = (cleanArtist && !cleanTitle.toLowerCase().includes(cleanArtist.toLowerCase()))
    ? `${cleanTitle} ${cleanArtist}`.trim()
    : cleanTitle;
  if (!baseQuery) return [];

  const [songs, videos, lyricVideos] = await Promise.all([
    searchYtm(baseQuery, "songs", 6, { cookie, signal }).catch(() => []),
    searchYtm(baseQuery, "videos", 6, { cookie, signal }).catch(() => []),
    searchYtm(`${baseQuery} audio`, "videos", 4, { cookie, signal }).catch(() => [])
  ]);

  const targetWords = cleanTitle.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
  const badRe = /\b(reaction|review|interview|tutorial|karaoke|instrumental|8d audio|slowed|reverb|teaser|trailer)\b/i;
  const normalizedExclude = new Set(
    [...(excludeIds instanceof Set ? excludeIds : [])].map(s => String(s || "").replace(/^yt-/i, "").trim()).filter(Boolean)
  );
  const seen = new Set(normalizedExclude);
  const rawPool = [];

  for (const cand of [...(songs || []), ...(videos || []), ...(lyricVideos || [])]) {
    if (!cand || !cand.id) continue;
    const vid = String(cand.id).replace(/^yt-/i, "").trim();
    if (seen.has(vid) || !/^[a-zA-Z0-9_-]{11}$/.test(vid)) continue;
    const candText = `${cand.title || ""} ${cand.author || ""}`.toLowerCase();
    if (!badRe.test(baseQuery) && badRe.test(candText)) continue;
    if (targetWords.length > 0 && !targetWords.some(w => candText.includes(w))) continue;
    seen.add(vid);
    rawPool.push({ ...cand, vid });
    if (rawPool.length >= 6) break;
  }

  if (rawPool.length === 0) return [];
  const checks = await Promise.all(rawPool.map(async (cand) => ({
    cand,
    ok: await checkYouTubeVideoEmbeddable(cand.vid, signal)
  })));
  return checks.filter(x => x.ok).map(x => ({
    id: x.cand.vid,
    title: x.cand.title,
    author: x.cand.author,
    artworkUrl: x.cand.artworkUrl,
    duration: x.cand.duration || 0
  }));
}

async function handleGoogleOAuthRoutes({ req, res, pathname, parsedUrl, userStore, port = 3050 }) {
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();

  if (pathname === "/api/auth/google/status") {
    sendJson(res, 200, {
      success: true,
      configured: Boolean(clientId && clientSecret)
    });
    return true;
  }

  if (pathname === "/auth/google") {
    const proto = req.headers["x-forwarded-proto"] || "http";
    const host = req.headers.host || `localhost:${port}`;
    const origin = `${proto}://${host}`;
    if (!clientId || !clientSecret) {
      res.writeHead(302, { "Location": "/?google_auth=picker" });
      res.end();
      return true;
    }
    const redirectUri = `${origin}/auth/google/callback`;
    const state = crypto.randomBytes(16).toString("hex");
    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth` +
      `?client_id=${encodeURIComponent(clientId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code` +
      `&scope=${encodeURIComponent("openid email profile")}` +
      `&access_type=offline` +
      `&prompt=select_account` +
      `&state=${encodeURIComponent(state)}`;
    res.writeHead(302, {
      "Location": authUrl,
      "Set-Cookie": `ahm_google_state=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600`
    });
    res.end();
    return true;
  }

  if (pathname === "/auth/google/callback") {
    const code = parsedUrl.searchParams.get("code");
    const state = parsedUrl.searchParams.get("state");
    const cookieHeader = req.headers["cookie"] || "";
    const stateMatch = cookieHeader.match(/ahm_google_state=([^;]+)/);
    const expectedState = stateMatch ? stateMatch[1] : null;
    if (!code || !state || !expectedState || state !== expectedState || !clientId || !clientSecret) {
      res.writeHead(302, { "Location": "/?google_auth=failed" });
      res.end();
      return true;
    }
    const proto = req.headers["x-forwarded-proto"] || "http";
    const host = req.headers.host || `localhost:${port}`;
    const redirectUri = `${proto}://${host}/auth/google/callback`;
    try {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          grant_type: "authorization_code",
          redirect_uri: redirectUri
        })
      });
      const tokenData = await tokenRes.json();
      if (tokenData.access_token) {
        const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${tokenData.access_token}` }
        });
        const gUser = await userRes.json();
        if (gUser && gUser.email) {
          const result = userStore.oauthLoginCustomer({
            provider: "google",
            email: gUser.email,
            name: gUser.name || gUser.email.split("@")[0],
            avatar: gUser.picture || "logo.png",
            providerId: gUser.id || `google_${gUser.email}`
          });
          if (result && result.success && result.token) {
            res.writeHead(302, {
              "Location": `/?token=${encodeURIComponent(result.token)}`,
              "Set-Cookie": `ahm_auth_token=${encodeURIComponent(result.token)}; Path=/; Max-Age=2592000; SameSite=Lax`
            });
            res.end();
            return true;
          }
        }
      }
    } catch (_) {}
    res.writeHead(302, { "Location": "/?google_auth=failed" });
    res.end();
    return true;
  }

  return false;
}

module.exports = {
  createSapisidHash,
  parseCookieMap,
  ytmInnerTubePost,
  parseShelvesFromBrowseOrSearch,
  searchYtm,
  getYtmSuggestions,
  getYtmHome,
  getYtmExplore,
  getYtmLiked,
  getYtmLibrary,
  getYtmPlaylist,
  getYtmNextUp,
  getYtmAccountInfo,
  rateYtmTrack,
  parseSearchQueryAndFilter,
  scoreTrackSearchRelevance,
  handleYtmHttpRequest,
  handleGoogleOAuthRoutes,
  isGenericMusicUploader,
  searchAudiusTracks,
  checkYouTubeVideoEmbeddable,
  findAlternateEmbeddableYouTubeIds
};
