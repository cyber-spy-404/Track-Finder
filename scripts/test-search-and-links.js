const {
  searchYouTubeMulti,
  searchLavalinkTracks,
  resolveMediaTrack,
  extractYouTubeStream,
  isAllowedAudioUrl,
  calculateSearchRelevance
} = require('../web-app/server.js');

async function runVerification() {
  console.log('=== STARTING COMPREHENSIVE SEARCH & LINK PLAYBACK AUDIT ===\n');

  let passed = 0;
  let failed = 0;

  // TEST 1: SSRF Audio Proxy Allowlist
  console.log('--- TEST 1: SSRF Audio Stream Allowlist ---');
  const saavnValid = isAllowedAudioUrl('https://aac.saavncdn.com/344/55239e24a499318b746d03d33010b992_320.mp4');
  const gvideoValid = isAllowedAudioUrl('https://rr3---sn-ci5gup-pmcs.googlevideo.com/videoplayback?expire=123');
  const ssrfBlocked = !isAllowedAudioUrl('http://169.254.169.254/latest/meta-data/');
  if (saavnValid && gvideoValid && ssrfBlocked) {
    console.log('✅ PASS: Saavn CDN & Googlevideo permitted, SSRF blocked.');
    passed++;
  } else {
    console.error('❌ FAIL: SSRF allowlist error:', { saavnValid, gvideoValid, ssrfBlocked });
    failed++;
  }

  // TEST 2: Exact YouTube Video Link
  console.log('\n--- TEST 2: Exact YouTube Video Link ---');
  try {
    const ytTrack = await resolveMediaTrack('https://www.youtube.com/watch?v=W0DM5lcj6mw');
    if (ytTrack && ytTrack.title && (ytTrack.streamUrl || ytTrack.rawStreamUrl)) {
      console.log('✅ PASS: Resolved exact YouTube track:', ytTrack.title, '| Author:', ytTrack.author);
      passed++;
    } else {
      console.error('❌ FAIL: YouTube track resolve returned invalid object:', ytTrack);
      failed++;
    }
  } catch (e) {
    console.error('❌ FAIL: YouTube track resolve error:', e.message);
    failed++;
  }

  // TEST 3: Exact Spotify Track Link
  console.log('\n--- TEST 3: Exact Spotify Track Link ---');
  try {
    const spTrack = await resolveMediaTrack('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT');
    if (spTrack && spTrack.title && spTrack.title.toLowerCase().includes('never gonna give you up')) {
      console.log('✅ PASS: Resolved exact Spotify track:', spTrack.title, '| Author:', spTrack.author);
      passed++;
    } else {
      console.error('❌ FAIL: Spotify track resolve did not match expected song:', spTrack);
      failed++;
    }
  } catch (e) {
    console.error('❌ FAIL: Spotify track resolve error:', e.message);
    failed++;
  }

  // TEST 4: Search with YouTube URL in search query
  console.log('\n--- TEST 4: Search with YouTube URL as query ---');
  try {
    const urlSearchResults = await searchYouTubeMulti('https://www.youtube.com/watch?v=W0DM5lcj6mw', 5);
    if (urlSearchResults && urlSearchResults.length > 0 && urlSearchResults[0].exactMatch) {
      console.log('✅ PASS: URL query returned exact match item:', urlSearchResults[0].title);
      passed++;
    } else {
      console.error('❌ FAIL: URL search did not flag exactMatch:', urlSearchResults?.[0]);
      failed++;
    }
  } catch (e) {
    console.error('❌ FAIL: URL search error:', e.message);
    failed++;
  }

  // TEST 5: Text Search Relevance Ranking
  console.log('\n--- TEST 5: Text Search Relevance (Believer) ---');
  try {
    const searchResults = await searchYouTubeMulti('Believer Imagine Dragons', 10);
    if (searchResults && searchResults.length > 0) {
      console.log('✅ PASS: Search returned', searchResults.length, 'tracks.');
      console.log('   Top Result:', searchResults[0].title, '| Author:', searchResults[0].author, '| Source:', searchResults[0].source);
      const topTitle = searchResults[0].title.toLowerCase();
      if (topTitle.includes('believer')) {
        passed++;
      } else {
        console.error('❌ FAIL: Top result does not match query keyword:', searchResults[0].title);
        failed++;
      }
    } else {
      console.error('❌ FAIL: Search returned 0 results');
      failed++;
    }
  } catch (e) {
    console.error('❌ FAIL: Search query error:', e.message);
    failed++;
  }

  // TEST 6: Quran Surah Search
  console.log('\n--- TEST 6: Quran Surah Search (Surah Yasin) ---');
  try {
    const surahResults = await searchYouTubeMulti('Surah Yasin', 5);
    if (surahResults && surahResults.length > 0 && surahResults[0].source === 'quran') {
      console.log('✅ PASS: Quran query matched Surah 36:', surahResults[0].title);
      passed++;
    } else {
      console.error('❌ FAIL: Surah search did not match quran source:', surahResults?.[0]);
      failed++;
    }
  } catch (e) {
    console.error('❌ FAIL: Surah search error:', e.message);
    failed++;
  }

  console.log('\n================================================');
  console.log('TOTAL TESTS: ' + (passed + failed) + ' | PASSED: ' + passed + ' | FAILED: ' + failed);
  console.log('================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runVerification();
