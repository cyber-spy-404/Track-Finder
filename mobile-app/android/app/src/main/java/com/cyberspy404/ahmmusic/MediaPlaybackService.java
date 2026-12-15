package com.cyberspy404.ahmmusic;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.util.Base64;
import android.util.Log;
import android.util.LruCache;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.media.session.MediaButtonReceiver;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "spy_sec_music_playback";
    public static final int NOTIFICATION_ID = 40401;

    public static final String ACTION_PLAY = "com.cyberspy404.ahmmusic.ACTION_PLAY";
    public static final String ACTION_PAUSE = "com.cyberspy404.ahmmusic.ACTION_PAUSE";
    public static final String ACTION_TOGGLE = "com.cyberspy404.ahmmusic.ACTION_TOGGLE";
    public static final String ACTION_NEXT = "com.cyberspy404.ahmmusic.ACTION_NEXT";
    public static final String ACTION_PREV = "com.cyberspy404.ahmmusic.ACTION_PREV";
    public static final String ACTION_SEEK = "com.cyberspy404.ahmmusic.ACTION_SEEK";
    public static final String ACTION_UPDATE_STATE = "com.cyberspy404.ahmmusic.ACTION_UPDATE_STATE";
    public static final String ACTION_STOP = "com.cyberspy404.ahmmusic.ACTION_STOP";

    public static final String EXTRA_TITLE = "extra_title";
    public static final String EXTRA_ARTIST = "extra_artist";
    public static final String EXTRA_ALBUM = "extra_album";
    public static final String EXTRA_COVER = "extra_cover";
    public static final String EXTRA_DURATION = "extra_duration";
    public static final String EXTRA_POSITION = "extra_position";
    public static final String EXTRA_IS_PLAYING = "extra_is_playing";
    public static final String EXTRA_IS_BUFFERING = "extra_is_buffering";
    public static final String EXTRA_SEEK_POS = "extra_seek_pos";

    private static MediaPlaybackService instance;
    private MediaSessionCompat mediaSession;
    private NotificationManager notificationManager;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;

    private String currentTitle = "SimpleMusic";
    private String currentArtist = "SimpleMusic";
    private String currentAlbum = "Lossless Audio";
    private String currentCover = "";
    private double currentDuration = 0.0;
    private double currentPosition = 0.0;
    private long lastPositionUpdateElapsedMs = 0L;
    private float playbackSpeed = 1.0f;
    private boolean isCurrentlyPlaying = false;
    private boolean isBuffering = false;
    private boolean keepAliveForSession = false;
    private final BroadcastReceiver becomingNoisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent != null ? intent.getAction() : null)) {
                isCurrentlyPlaying = false;
                publishPlaybackState();
                MainActivity.dispatchMediaAction("pause", 0);
            }
        }
    };

    private Bitmap cachedCoverBitmap = null;
    private final LruCache<String, Bitmap> coverCache = new LruCache<>(12);
    private String lastCoverLoaded = "";
    private String inFlightCoverUrl = "";
    private long coverLoadSequence = 0;
    private long lastCoverAttemptAt = 0L;
    private final ExecutorService imageExecutor = Executors.newFixedThreadPool(3);
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;

    public static MediaPlaybackService getInstance() {
        return instance;
    }

    public static boolean isActivelyPlaying() {
        return instance != null && (instance.isCurrentlyPlaying || instance.isBuffering || instance.keepAliveForSession);
    }

    public void setKeepAliveForSession(boolean keepAlive) {
        new Handler(Looper.getMainLooper()).post(() -> {
            this.keepAliveForSession = keepAlive;
            updatePowerAndWifiLocks();
        });
    }

    private void updatePowerAndWifiLocks() {
        boolean shouldHold = isCurrentlyPlaying || isBuffering || keepAliveForSession;
        if (shouldHold) {
            if (wakeLock != null && !wakeLock.isHeld()) {
                try { wakeLock.acquire(12 * 60 * 60 * 1000L); } catch (Exception ignored) {}
            }
            if (wifiLock != null && !wifiLock.isHeld()) {
                try { wifiLock.acquire(); } catch (Exception ignored) {}
            }
        } else {
            if (wakeLock != null && wakeLock.isHeld()) {
                try { wakeLock.release(); } catch (Exception ignored) {}
            }
            if (wifiLock != null && wifiLock.isHeld()) {
                try { wifiLock.release(); } catch (Exception ignored) {}
            }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);

        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SpySecMusic:PlaybackWakeLock");
                wakeLock.setReferenceCounted(false);
            }
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                int lockMode = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
                        ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                        : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wm.createWifiLock(lockMode, "SpySecMusic:WifiLock");
                wifiLock.setReferenceCounted(false);
            }
        } catch (Exception ignored) {}

        createNotificationChannel();
        initMediaSession();
        try {
            ContextCompat.registerReceiver(
                    this,
                    becomingNoisyReceiver,
                    new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                    ContextCompat.RECEIVER_NOT_EXPORTED
            );
        } catch (Exception ignored) {}
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "SimpleMusic Playback",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Shows active playback controls, song title, and live scrubbable progress bar");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            if (notificationManager != null) {
                notificationManager.createNotificationChannel(channel);
            }
        }
    }

    private void initMediaSession() {
        mediaSession = new MediaSessionCompat(this, "SpySecMusicSession");
        mediaSession.setFlags(
                MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS |
                MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS
        );

        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                lastPositionUpdateElapsedMs = SystemClock.elapsedRealtime();
                isCurrentlyPlaying = true;
                publishPlaybackState();
                MainActivity.dispatchMediaAction("play", 0);
            }

            @Override
            public void onPause() {
                advancePositionFromClock();
                isCurrentlyPlaying = false;
                publishPlaybackState();
                MainActivity.dispatchMediaAction("pause", 0);
            }

            @Override
            public void onSkipToNext() {
                MainActivity.dispatchMediaAction("next", 0);
            }

            @Override
            public void onSkipToPrevious() {
                MainActivity.dispatchMediaAction("prev", 0);
            }

            @Override
            public void onSeekTo(long posMs) {
                currentPosition = posMs / 1000.0;
                publishPlaybackState();
                MainActivity.dispatchMediaAction("seek", currentPosition);
            }

            @Override
            public void onStop() {
                isCurrentlyPlaying = false;
                abandonAudioFocus();
                MainActivity.dispatchMediaAction("stop", 0);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_REMOVE);
                } else {
                    stopForeground(true);
                }
                stopSelf();
            }
        });

        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_STICKY;
        }

        // Route media button actions (headset, lockscreen, bluetooth)
        MediaButtonReceiver.handleIntent(mediaSession, intent);

        String action = intent.getAction();
        if (action == null) {
            return START_STICKY;
        }

        switch (action) {
            case ACTION_PLAY:
                lastPositionUpdateElapsedMs = SystemClock.elapsedRealtime();
                isCurrentlyPlaying = true;
                publishPlaybackState();
                MainActivity.dispatchMediaAction("play", 0);
                break;
            case ACTION_PAUSE:
                advancePositionFromClock();
                isCurrentlyPlaying = false;
                publishPlaybackState();
                MainActivity.dispatchMediaAction("pause", 0);
                break;
            case ACTION_TOGGLE:
                if (isCurrentlyPlaying) {
                    advancePositionFromClock();
                } else {
                    lastPositionUpdateElapsedMs = SystemClock.elapsedRealtime();
                }
                isCurrentlyPlaying = !isCurrentlyPlaying;
                publishPlaybackState();
                MainActivity.dispatchMediaAction(isCurrentlyPlaying ? "play" : "pause", 0);
                break;
            case ACTION_NEXT:
                MainActivity.dispatchMediaAction("next", 0);
                break;
            case ACTION_PREV:
                MainActivity.dispatchMediaAction("prev", 0);
                break;
            case ACTION_SEEK:
                double seekPos = intent.getDoubleExtra(EXTRA_SEEK_POS, 0.0);
                currentPosition = seekPos;
                publishPlaybackState();
                MainActivity.dispatchMediaAction("seek", seekPos);
                break;
            case ACTION_UPDATE_STATE:
                handleUpdateState(intent);
                break;
            case ACTION_STOP:
                isCurrentlyPlaying = false;
                isBuffering = false;
                keepAliveForSession = false;
                updatePowerAndWifiLocks();
                abandonAudioFocus();
                MainActivity.dispatchMediaAction("stop", 0);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_REMOVE);
                } else {
                    stopForeground(true);
                }
                stopSelf();
                break;
        }

        return START_STICKY;
    }

    private void advancePositionFromClock() {
        if (isCurrentlyPlaying && !isBuffering && lastPositionUpdateElapsedMs > 0L) {
            double deltaSec = ((SystemClock.elapsedRealtime() - lastPositionUpdateElapsedMs) / 1000.0) * playbackSpeed;
            if (deltaSec > 0 && deltaSec < 3600) {
                currentPosition += deltaSec;
                if (currentDuration > 0 && currentPosition > currentDuration) {
                    currentPosition = currentDuration;
                }
            }
        }
        lastPositionUpdateElapsedMs = SystemClock.elapsedRealtime();
    }

    public void setBuffering(boolean buffering) {
        new Handler(Looper.getMainLooper()).post(() -> {
            this.isBuffering = buffering;
            updatePowerAndWifiLocks();
            publishPlaybackState();
        });
    }

    public void setPlaybackSpeed(float speed) {
        new Handler(Looper.getMainLooper()).post(() -> {
            if (!Float.isNaN(speed) && !Float.isInfinite(speed) && speed >= 0.25f && speed <= 3.0f) {
                this.playbackSpeed = speed;
                publishPlaybackState();
            }
        });
    }

    private static String normalizeArtworkUrl(String rawUrl) {
        if (rawUrl == null) return "";
        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty() || "null".equalsIgnoreCase(trimmed)) return "";
        if (trimmed.startsWith("http://")) {
            return "https://" + trimmed.substring("http://".length());
        }
        return trimmed;
    }

    public void updateDirectState(String title, String artist, String album, String cover, double duration, double position, boolean isPlaying) {
        updateDirectState(title, artist, album, cover, duration, position, isPlaying, false);
    }

    public void updateDirectState(String title, String artist, String album, String cover, double duration, double position, boolean isPlaying, boolean buffering) {
        new Handler(Looper.getMainLooper()).post(() -> {
            boolean titleChanged = (title != null && !title.isEmpty() && !title.equals(currentTitle));
            final String normCover = normalizeArtworkUrl(cover);
            boolean coverChanged = (!normCover.isEmpty() && !normCover.equals(currentCover));

            if (title != null && !title.isEmpty()) currentTitle = title;
            if (artist != null && !artist.isEmpty()) currentArtist = artist;
            if (album != null && !album.isEmpty()) currentAlbum = album;

            // Never overwrite positive valid duration with 0.0, NaN, or Infinity
            if (duration > 0 && !Double.isNaN(duration) && !Double.isInfinite(duration)) {
                currentDuration = duration;
            }
            if (position >= 0 && !Double.isNaN(position) && !Double.isInfinite(position)) {
                currentPosition = position;
                lastPositionUpdateElapsedMs = SystemClock.elapsedRealtime();
            }
            isCurrentlyPlaying = isPlaying;
            isBuffering = buffering;
            if (isPlaying) {
                keepAliveForSession = true;
            }
            updatePowerAndWifiLocks();

            if (currentTitle == null || currentTitle.isEmpty()) currentTitle = "Spy Sec Music";
            if (currentArtist == null || currentArtist.isEmpty()) currentArtist = "CyberSpy 404";
            if (currentAlbum == null || currentAlbum.isEmpty()) currentAlbum = "Lossless Audio";

            if (titleChanged || coverChanged) {
                currentCover = normCover;
                Bitmap hit = !normCover.isEmpty() ? coverCache.get(normCover) : null;
                cachedCoverBitmap = hit;
                lastCoverLoaded = (hit != null) ? normCover : "";
                if (hit == null && !normCover.isEmpty()) {
                    lastCoverAttemptAt = SystemClock.elapsedRealtime();
                    loadCoverBitmap(normCover);
                }
            } else if (cachedCoverBitmap == null && !normCover.isEmpty() && !normCover.equals(inFlightCoverUrl)) {
                long now = SystemClock.elapsedRealtime();
                if (now - lastCoverAttemptAt > 3500L) {
                    lastCoverAttemptAt = now;
                    loadCoverBitmap(normCover);
                }
            } else if (titleChanged && normCover.isEmpty()) {
                currentCover = "";
                cachedCoverBitmap = null;
                lastCoverLoaded = "";
            }

            publishPlaybackState();
        });
    }

    private void handleUpdateState(Intent intent) {
        String title = intent.getStringExtra(EXTRA_TITLE);
        String artist = intent.getStringExtra(EXTRA_ARTIST);
        String album = intent.getStringExtra(EXTRA_ALBUM);
        String cover = intent.getStringExtra(EXTRA_COVER);

        final String normCover = normalizeArtworkUrl(cover);
        boolean titleChanged = (title != null && !title.isEmpty() && !title.equals(currentTitle));
        boolean coverChanged = (!normCover.isEmpty() && !normCover.equals(currentCover));

        if (title != null && !title.isEmpty()) currentTitle = title;
        if (artist != null && !artist.isEmpty()) currentArtist = artist;
        if (album != null && !album.isEmpty()) currentAlbum = album;

        double duration = intent.getDoubleExtra(EXTRA_DURATION, 0.0);
        if (duration > 0 && !Double.isNaN(duration) && !Double.isInfinite(duration)) {
            currentDuration = duration;
        }
        double position = intent.getDoubleExtra(EXTRA_POSITION, 0.0);
        if (position >= 0 && !Double.isNaN(position) && !Double.isInfinite(position)) {
            currentPosition = position;
            lastPositionUpdateElapsedMs = SystemClock.elapsedRealtime();
        }
        isCurrentlyPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, false);
        isBuffering = intent.getBooleanExtra(EXTRA_IS_BUFFERING, false);
        if (isCurrentlyPlaying) {
            keepAliveForSession = true;
        }
        updatePowerAndWifiLocks();

        if (currentTitle == null || currentTitle.isEmpty()) currentTitle = "SimpleMusic";
        if (currentArtist == null || currentArtist.isEmpty()) currentArtist = "SimpleMusic";
        if (currentAlbum == null || currentAlbum.isEmpty()) currentAlbum = "Lossless Audio";

        if (titleChanged || coverChanged) {
            currentCover = normCover;
            Bitmap hit = !normCover.isEmpty() ? coverCache.get(normCover) : null;
            cachedCoverBitmap = hit;
            lastCoverLoaded = (hit != null) ? normCover : "";
            if (hit == null && !normCover.isEmpty()) {
                lastCoverAttemptAt = SystemClock.elapsedRealtime();
                loadCoverBitmap(normCover);
            }
        } else if (cachedCoverBitmap == null && !normCover.isEmpty() && !normCover.equals(inFlightCoverUrl)) {
            long now = SystemClock.elapsedRealtime();
            if (now - lastCoverAttemptAt > 3500L) {
                lastCoverAttemptAt = now;
                loadCoverBitmap(normCover);
            }
        } else if (titleChanged && normCover.isEmpty()) {
            currentCover = "";
            cachedCoverBitmap = null;
            lastCoverLoaded = "";
        }

        publishPlaybackState();
    }

    /**
     * Called from JS bridge before updateMediaState to start downloading cover early,
     * so the bitmap is ready (or nearly so) when updateMediaState arrives.
     */
    public void preloadCover(String coverUrl) {
        final String normUrl = normalizeArtworkUrl(coverUrl);
        if (normUrl.isEmpty()) return;
        if (coverCache.get(normUrl) != null) return;
        if (normUrl.equals(inFlightCoverUrl)) return;
        new Handler(Looper.getMainLooper()).post(() -> loadCoverBitmap(normUrl));
    }

    public void updateCoverBitmapBase64(String rawCoverUrl, String dataUrl) {
        if (dataUrl == null || dataUrl.isEmpty()) return;
        final String normUrl = normalizeArtworkUrl(rawCoverUrl);
        imageExecutor.execute(() -> {
            try {
                String b64 = dataUrl;
                int commaIdx = b64.indexOf(',');
                if (commaIdx >= 0) {
                    b64 = b64.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                if (bytes.length > 0) {
                    Bitmap decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                    if (decoded != null) {
                        final Bitmap bmp = scaleCoverBitmap(decoded);
                        new Handler(Looper.getMainLooper()).post(() -> {
                            if (!normUrl.isEmpty()) {
                                coverCache.put(normUrl, bmp);
                            }
                            if (normUrl.isEmpty() || normUrl.equals(normalizeArtworkUrl(currentCover))) {
                                cachedCoverBitmap = bmp;
                                lastCoverLoaded = normUrl;
                                inFlightCoverUrl = "";
                                publishPlaybackState();
                            }
                        });
                    }
                }
            } catch (Throwable t) {
                Log.w("MediaPlaybackService", "Base64 cover decode failed", t);
            }
        });
    }

    private Bitmap scaleCoverBitmap(Bitmap bmp) {
        if (bmp == null) return null;
        int w = bmp.getWidth();
        int h = bmp.getHeight();
        int maxDim = Math.max(w, h);
        if (maxDim > 720) {
            float ratio = 720f / maxDim;
            int newW = Math.max(1, Math.round(w * ratio));
            int newH = Math.max(1, Math.round(h * ratio));
            try {
                Bitmap scaled = Bitmap.createScaledBitmap(bmp, newW, newH, true);
                if (scaled != bmp) {
                    bmp.recycle();
                    return scaled;
                }
            } catch (Throwable ignored) {}
        }
        return bmp;
    }

    private void loadCoverBitmap(String coverUrl) {
        final String normUrl = normalizeArtworkUrl(coverUrl);
        if (normUrl.isEmpty()) {
            cachedCoverBitmap = null;
            lastCoverLoaded = "";
            inFlightCoverUrl = "";
            new Handler(Looper.getMainLooper()).post(this::publishPlaybackState);
            return;
        }

        Bitmap cached = coverCache.get(normUrl);
        if (cached != null) {
            cachedCoverBitmap = cached;
            lastCoverLoaded = normUrl;
            inFlightCoverUrl = "";
            new Handler(Looper.getMainLooper()).post(this::publishPlaybackState);
            return;
        }

        if (normUrl.equals(inFlightCoverUrl)) {
            return;
        }

        inFlightCoverUrl = normUrl;
        final long thisSeq = ++coverLoadSequence;

        imageExecutor.execute(() -> {
            Bitmap bmp = null;
            try {
                if (normUrl.startsWith("http://") || normUrl.startsWith("https://")) {
                    String currentUrl = normUrl;
                    int redirects = 0;
                    HttpURLConnection connection = null;

                    while (redirects < 5) {
                        URL url = new URL(currentUrl);
                        connection = (HttpURLConnection) url.openConnection();
                        connection.setDoInput(true);
                        connection.setConnectTimeout(6000);
                        connection.setReadTimeout(6000);
                        connection.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36");
                        connection.setRequestProperty("Accept", "image/webp,image/png,image/jpeg,image/*,*/*;q=0.8");
                        connection.setRequestProperty("Accept-Encoding", "identity");
                        connection.setInstanceFollowRedirects(true);
                        connection.connect();

                        int responseCode = connection.getResponseCode();
                        if (responseCode == HttpURLConnection.HTTP_MOVED_PERM ||
                            responseCode == HttpURLConnection.HTTP_MOVED_TEMP ||
                            responseCode == HttpURLConnection.HTTP_SEE_OTHER ||
                            responseCode == 307 || responseCode == 308) {
                            String location = connection.getHeaderField("Location");
                            if (location != null && !location.isEmpty()) {
                                if (location.startsWith("/")) {
                                    URL base = new URL(currentUrl);
                                    currentUrl = new URL(base, location).toString();
                                } else {
                                    currentUrl = location;
                                }
                                connection.disconnect();
                                redirects++;
                                continue;
                            }
                        }
                        break;
                    }

                    if (connection != null) {
                        try {
                            int code = connection.getResponseCode();
                            if (code >= 200 && code < 300) {
                                try (InputStream rawInput = connection.getInputStream();
                                     BufferedInputStream bis = new BufferedInputStream(rawInput);
                                     ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                                    byte[] buffer = new byte[8192];
                                    int bytesRead;
                                    while ((bytesRead = bis.read(buffer)) != -1) {
                                        baos.write(buffer, 0, bytesRead);
                                    }
                                    byte[] imageBytes = baos.toByteArray();
                                    if (imageBytes.length > 0) {
                                        bmp = BitmapFactory.decodeByteArray(imageBytes, 0, imageBytes.length);
                                    }
                                }
                            } else {
                                Log.w("MediaPlaybackService", "Cover HTTP status " + code + " for " + currentUrl);
                            }
                        } finally {
                            connection.disconnect();
                        }
                    }
                } else if (normUrl.startsWith("file:///android_asset/")) {
                    String assetPath = normUrl.replace("file:///android_asset/", "");
                    try (InputStream is = getAssets().open(assetPath)) {
                        bmp = BitmapFactory.decodeStream(is);
                    } catch (Exception e) {
                        if (assetPath.startsWith("public/")) {
                            try (InputStream is = getAssets().open(assetPath.replace("public/", ""))) {
                                bmp = BitmapFactory.decodeStream(is);
                            } catch (Exception ignored) {}
                        }
                    }
                } else {
                    try (InputStream is = getAssets().open("public/" + normUrl)) {
                        bmp = BitmapFactory.decodeStream(is);
                    } catch (Exception e) {
                        try (InputStream is = getAssets().open(normUrl)) {
                            bmp = BitmapFactory.decodeStream(is);
                        } catch (Exception ignored2) {}
                    }
                }
            } catch (Throwable t) {
                Log.w("MediaPlaybackService", "Cover download failed for " + normUrl, t);
            }

            bmp = scaleCoverBitmap(bmp);

            final Bitmap finalBmp = bmp;
            new Handler(Looper.getMainLooper()).post(() -> {
                if (normUrl.equals(inFlightCoverUrl)) {
                    inFlightCoverUrl = "";
                }
                if (finalBmp != null) {
                    coverCache.put(normUrl, finalBmp);
                }
                // Apply to active state if this is still the current request OR matches active normalized cover
                if (thisSeq == coverLoadSequence || normUrl.equals(normalizeArtworkUrl(currentCover))) {
                    cachedCoverBitmap = finalBmp;
                    lastCoverLoaded = (finalBmp != null) ? normUrl : "";
                    publishPlaybackState();
                }
            });
        });
    }

    public void publishPlaybackState() {
        if (mediaSession == null) return;

        long durationMs = (long) (currentDuration * 1000);
        long positionMs = (long) (currentPosition * 1000);

        // 1. Build & Push MediaMetadataCompat + Vivo Origin Island / Lock Screen artwork extras
        String normalizedCover = normalizeArtworkUrl(currentCover);
        MediaMetadataCompat.Builder metaBuilder = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, currentTitle + "::" + currentArtist + "::" + normalizedCover)
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, currentTitle)
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)
                .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, currentArtist)
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, currentAlbum)
                .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_DESCRIPTION, currentAlbum);

        if (durationMs > 0) {
            metaBuilder.putLong(MediaMetadataCompat.METADATA_KEY_DURATION, durationMs);
        }

        Bundle originIslandExtras = new Bundle();
        if (!normalizedCover.isEmpty()) {
            metaBuilder.putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, normalizedCover);
            metaBuilder.putString(MediaMetadataCompat.METADATA_KEY_ART_URI, normalizedCover);
            metaBuilder.putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON_URI, normalizedCover);
            if (normalizedCover.startsWith("https://")) {
                originIslandExtras.putString("com.spotify.music.extra.ART_HTTPS_URI", normalizedCover);
                originIslandExtras.putString("com.apple.android.music.extra.ART_HTTPS_URI", normalizedCover);
                originIslandExtras.putString("android.media.metadata.ALBUM_ART_URI", normalizedCover);
                originIslandExtras.putString("android.media.metadata.ART_URI", normalizedCover);
            }
        }

        // Use cachedCoverBitmap for current song only; avoid flashing launcher icon while HTTP art downloads
        Bitmap artBitmap = cachedCoverBitmap;
        if (artBitmap != null) {
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, artBitmap);
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ART, artBitmap);
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON, artBitmap);
        } else if (normalizedCover.isEmpty()) {
            try {
                Bitmap defIcon = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
                if (defIcon != null) {
                    metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, defIcon);
                    metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ART, defIcon);
                    metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON, defIcon);
                }
            } catch (Exception ignored) {}
        }

        mediaSession.setExtras(originIslandExtras);
        mediaSession.setMetadata(metaBuilder.build());

        // 2. Build & Push PlaybackStateCompat (Enables live scrubbable progress bar & playback speed)
        long actions = PlaybackStateCompat.ACTION_PLAY |
                PlaybackStateCompat.ACTION_PAUSE |
                PlaybackStateCompat.ACTION_PLAY_PAUSE |
                PlaybackStateCompat.ACTION_SKIP_TO_NEXT |
                PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS |
                PlaybackStateCompat.ACTION_SEEK_TO |
                PlaybackStateCompat.ACTION_STOP;

        int state;
        if (isBuffering) {
            state = PlaybackStateCompat.STATE_BUFFERING;
        } else if (isCurrentlyPlaying) {
            state = PlaybackStateCompat.STATE_PLAYING;
        } else {
            state = PlaybackStateCompat.STATE_PAUSED;
        }

        float speed = (isCurrentlyPlaying && !isBuffering) ? playbackSpeed : 0.0f;

        PlaybackStateCompat.Builder stateBuilder = new PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(state, positionMs, speed, SystemClock.elapsedRealtime())
                .setBufferedPosition(durationMs > 0 ? durationMs : positionMs)
                .setExtras(originIslandExtras);

        mediaSession.setPlaybackState(stateBuilder.build());

        // 3. Build MediaStyle Notification
        Notification notification = buildMediaNotification();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception ignored) {}

        if (notificationManager != null) {
            try {
                notificationManager.notify(NOTIFICATION_ID, notification);
            } catch (Exception ignored) {}
        }
    }

    private Notification buildMediaNotification() {
        Intent contentIntent = new Intent(this, MainActivity.class);
        contentIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pContent = PendingIntent.getActivity(
                this,
                0,
                contentIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );

        PendingIntent pPrev = buildActionPendingIntent(ACTION_PREV, 1);
        PendingIntent pToggle = buildActionPendingIntent(ACTION_TOGGLE, 2);
        PendingIntent pNext = buildActionPendingIntent(ACTION_NEXT, 3);
        PendingIntent pStop = buildActionPendingIntent(ACTION_STOP, 4);

        int playPauseIcon = isCurrentlyPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play;
        String playPauseTitle = isCurrentlyPlaying ? "Pause" : "Play";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist + " • " + currentAlbum)
                .setSmallIcon(R.drawable.mono)
                .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
                .setColorized(true)
                .setContentIntent(pContent)
                .setDeleteIntent(pStop)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setOngoing(isCurrentlyPlaying || isBuffering)
                .addAction(android.R.drawable.ic_media_previous, "Previous", pPrev)
                .addAction(playPauseIcon, playPauseTitle, pToggle)
                .addAction(android.R.drawable.ic_media_next, "Next", pNext)
                .setStyle(new MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2)
                        .setShowCancelButton(true)
                        .setCancelButtonIntent(pStop)
                );

        String normalizedCover = normalizeArtworkUrl(currentCover);
        if (normalizedCover.startsWith("https://")) {
            Bundle notifExtras = new Bundle();
            notifExtras.putString("com.spotify.music.extra.ART_HTTPS_URI", normalizedCover);
            notifExtras.putString("com.apple.android.music.extra.ART_HTTPS_URI", normalizedCover);
            builder.addExtras(notifExtras);
        }

        if (isBuffering) {
            // Indeterminate moving progress bar in notification bar during network buffering
            builder.setProgress(100, 0, true);
            builder.setSubText("Buffering audio...");
        } else {
            builder.setProgress(0, 0, false);
            builder.setSubText(null);
        }

        // Use current track's cover bitmap; only use launcher icon if track has no cover URL
        Bitmap notifArt = cachedCoverBitmap;
        if (notifArt != null) {
            builder.setLargeIcon(notifArt);
        } else if (normalizedCover.isEmpty()) {
            try {
                Bitmap defIcon = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
                if (defIcon != null) builder.setLargeIcon(defIcon);
            } catch (Exception ignored) {}
        }

        return builder.build();
    }

    private PendingIntent buildActionPendingIntent(String action, int requestCode) {
        Intent intent = new Intent(this, MediaPlaybackService.class);
        intent.setAction(action);
        return PendingIntent.getService(
                this,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0)
        );
    }

    public boolean requestAudioFocus() {
        if (audioManager == null) return false;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            AudioAttributes playbackAttributes = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build();

            audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(playbackAttributes)
                    .setAcceptsDelayedFocusGain(true)
                    .setOnAudioFocusChangeListener(focusChange -> {
                        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
                            MainActivity.dispatchMediaAction("pause", 0);
                        }
                    })
                    .build();

            return audioManager.requestAudioFocus(audioFocusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        } else {
            return audioManager.requestAudioFocus(
                    focusChange -> {
                        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
                            MainActivity.dispatchMediaAction("pause", 0);
                        }
                    },
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
            ) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        }
    }

    public void abandonAudioFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
            audioManager.abandonAudioFocusRequest(audioFocusRequest);
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        try {
            unregisterReceiver(becomingNoisyReceiver);
        } catch (Exception ignored) {}
        abandonAudioFocus();
        if (wakeLock != null && wakeLock.isHeld()) {
            try { wakeLock.release(); } catch (Exception ignored) {}
        }
        if (wifiLock != null && wifiLock.isHeld()) {
            try { wifiLock.release(); } catch (Exception ignored) {}
        }
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        imageExecutor.shutdown();
        instance = null;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
