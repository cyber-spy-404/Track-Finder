package com.cyberspy404.ahmmusic;

import android.Manifest;
import android.accounts.AccountManager;
import android.app.Dialog;
import android.app.DownloadManager;
import android.app.PictureInPictureParams;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.audiofx.AudioEffect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.util.Rational;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends AppCompatActivity {
    private static final int REQUEST_CODE_GOOGLE_SIGN_IN = 9001;
    private static final String PREFS_YTM = "simpmusic_ytm_prefs";
    private static final String KEY_YTM_COOKIE = "ytm_cookie";
    private static final String YTM_LOGIN_URL = "https://accounts.google.com/ServiceLogin?ltmpl=music&service=youtube&uilel=3&passive=true&continue=https%3A%2F%2Fwww.youtube.com%2Fsignin%3Faction_handle_signin%3Dtrue%26app%3Ddesktop%26hl%3Den%26next%3Dhttps%253A%252F%252Fmusic.youtube.com%252F%26feature%3D__FEATURE__&hl=en";
    private static final String YTM_USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
    private static final ExecutorService ytmExecutor = Executors.newFixedThreadPool(4);
    private static MainActivity activeInstance;
    private WebView webView;
    private Dialog ytmLoginDialog = null;
    private long lastBackPressedTime = 0;
    private Toast exitToast;
    private String pendingDeepLinkUrl = null;

    public static MainActivity getActiveInstance() {
        return activeInstance;
    }

    public static void dispatchMediaAction(String action, double value) {
        new Handler(Looper.getMainLooper()).post(() -> {
            if (activeInstance != null && activeInstance.webView != null) {
                String js = String.format(java.util.Locale.US, "if (typeof window.handleAndroidMediaAction === 'function') { window.handleAndroidMediaAction('%s', %f); }", action, value);
                activeInstance.webView.evaluateJavascript(js, null);
            }
        });
    }

    private static class BackgroundAudioWebView extends WebView {
        public BackgroundAudioWebView(Context context) {
            super(context);
        }

        @Override
        protected void onWindowVisibilityChanged(int visibility) {
            if (visibility != View.VISIBLE && MediaPlaybackService.isActivelyPlaying()) {
                super.onWindowVisibilityChanged(View.VISIBLE);
                return;
            }
            super.onWindowVisibilityChanged(visibility);
        }

        @Override
        protected void dispatchWindowVisibilityChanged(int visibility) {
            if (visibility != View.VISIBLE && MediaPlaybackService.isActivelyPlaying()) {
                super.dispatchWindowVisibilityChanged(View.VISIBLE);
                return;
            }
            super.dispatchWindowVisibilityChanged(visibility);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = this;

        // Safe status bar & navigation bar: keep clock, battery, and notch cleanly separated from web UI
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            getWindow().setStatusBarColor(Color.parseColor("#000000"));
            getWindow().setNavigationBarColor(Color.parseColor("#000000"));
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        }

        // Request Notification permission on Android 13+ (API 33+) for media playback controls
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 101);
            }
        }

        webView = new BackgroundAudioWebView(this);
        webView.setFitsSystemWindows(true);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        // Bridge for native Android music player detection & MediaSession
        webView.addJavascriptInterface(new AndroidAudioBridge(this), "AndroidAudioBridge");

        webView.setWebChromeClient(new android.webkit.WebChromeClient());
        webView.setKeepScreenOn(true);

        webView.setWebViewClient(new WebViewClient() {
            private boolean handleUrlOverride(WebView view, String url) {
                if (url == null) return false;

                // Keep local bundled assets and local loopback within the webview
                if (url.startsWith("file://") || url.startsWith("https://appassets.androidplatform.net") || url.startsWith("http://localhost") || url.startsWith("http://127.0.0.1")) {
                    return false;
                }

                // Intercept phone dialer links (Fixes ERR_UNKNOWN_URL_SCHEME for tel:)
                if (url.startsWith("tel:")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_DIAL, Uri.parse(url));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }

                // Intercept email client links
                if (url.startsWith("mailto:")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse(url));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }

                // Intercept SMS links
                if (url.startsWith("sms:") || url.startsWith("smsto:")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse(url));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }

                // Intercept custom Android intent URI schemes
                if (url.startsWith("intent:")) {
                    try {
                        Intent intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                        if (intent != null) {
                            PackageManager pm = getPackageManager();
                            if (intent.resolveActivity(pm) != null) {
                                startActivity(intent);
                                return true;
                            }
                            String fallbackUrl = intent.getStringExtra("browser_fallback_url");
                            if (fallbackUrl != null && (fallbackUrl.startsWith("http://") || fallbackUrl.startsWith("https://"))) {
                                view.loadUrl(fallbackUrl);
                                return true;
                            }
                        }
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }

                // Intercept Phone Call Links (Open dialer directly)
                if (url.startsWith("tel:")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_DIAL, Uri.parse(url));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }

                // Intercept Email Links
                if (url.startsWith("mailto:")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse(url));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }

                // Intercept Google Play market links
                if (url.startsWith("market:")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }

                // Any other non-http scheme (e.g. app schemes)
                if (!url.startsWith("http://") && !url.startsWith("https://") && !url.startsWith("javascript:") && !url.startsWith("file://")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }

                return false;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrlOverride(view, url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request != null && request.getUrl() != null) {
                    return handleUrlOverride(view, request.getUrl().toString());
                }
                return false;
            }

            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request != null && request.getUrl() != null) {
                    Uri u = request.getUrl();
                    if ("appassets.androidplatform.net".equalsIgnoreCase(u.getHost())) {
                        String path = u.getPath();
                        if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
                        if (path.startsWith("/assets/public/")) path = path.substring("/assets/public".length());
                        if (path.startsWith("/")) path = path.substring(1);
                        try {
                            InputStream is = getAssets().open("public/" + path);
                            String mime = guessMimeType(path);
                            java.util.HashMap<String, String> hdrs = new java.util.HashMap<>();
                            hdrs.put("Access-Control-Allow-Origin", "*");
                            return new android.webkit.WebResourceResponse(mime, "UTF-8", 200, "OK", hdrs, is);
                        } catch (Exception ignored) {
                            // SPA fallback or missing asset
                        }
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                // If a non-http scheme failed, ignore it so it doesn't navigate to white error screen
                if (failingUrl != null && (failingUrl.startsWith("tel:") || failingUrl.startsWith("mailto:") || failingUrl.startsWith("intent:"))) {
                    return;
                }
                if (failingUrl != null && !failingUrl.startsWith("http://") && !failingUrl.startsWith("https://") && !failingUrl.startsWith("file://")) {
                    view.loadUrl("https://appassets.androidplatform.net/index.html");
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame() && request.getUrl() != null) {
                    String failingUrl = request.getUrl().toString();
                    if (failingUrl.startsWith("tel:") || failingUrl.startsWith("mailto:") || failingUrl.startsWith("intent:")) {
                        return;
                    }
                    if (!failingUrl.startsWith("http://") && !failingUrl.startsWith("https://") && !failingUrl.startsWith("file://")) {
                        view.loadUrl("https://appassets.androidplatform.net/index.html");
                    }
                }
            }

            @Override
            public void onReceivedSslError(WebView view, android.webkit.SslErrorHandler handler, android.net.http.SslError error) {
                handler.proceed();
            }
        });

        // Loads local bundled web assets over official HTTPS WebView origin (enables embedded YouTube & CORS)
        captureDeepLink(getIntent());
        webView.loadUrl("https://appassets.androidplatform.net/index.html");

        // Handle hardware & gesture Back consistently across Android 8 - 17
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                dispatchWebBack();
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureDeepLink(intent);
        deliverPendingDeepLink();
    }

    private void captureDeepLink(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data != null && ("http".equalsIgnoreCase(data.getScheme()) || "https".equalsIgnoreCase(data.getScheme()))) {
            pendingDeepLinkUrl = data.toString();
        }
    }

    private void deliverPendingDeepLink() {
        if (pendingDeepLinkUrl == null || webView == null) return;
        final String urlToPlay = pendingDeepLinkUrl;
        pendingDeepLinkUrl = null;
        String safe = urlToPlay.replace("\\", "\\\\").replace("'", "\\'");
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "if (typeof window.handleAndroidDeepLink === 'function') { window.handleAndroidDeepLink('" + safe + "'); }",
                        null
                );
            }
        }, 450);
    }

    public class AndroidAudioBridge {
        private final Context context;

        public AndroidAudioBridge(Context context) {
            this.context = context;
        }

        @JavascriptInterface
        public void updateMediaState(String title, String artist, String album, String coverUrl, double durationSec, double positionSec, boolean isPlaying) {
            updateMediaState(title, artist, album, coverUrl, durationSec, positionSec, isPlaying, false);
        }

        @JavascriptInterface
        public void updateMediaState(String title, String artist, String album, String coverUrl, double durationSec, double positionSec, boolean isPlaying, boolean isBuffering) {
            MediaPlaybackService service = MediaPlaybackService.getInstance();
            if (service != null) {
                service.updateDirectState(title, artist, album, coverUrl, durationSec, positionSec, isPlaying, isBuffering);
                return;
            }

            Intent intent = new Intent(context, MediaPlaybackService.class);
            intent.setAction(MediaPlaybackService.ACTION_UPDATE_STATE);
            intent.putExtra(MediaPlaybackService.EXTRA_TITLE, title);
            intent.putExtra(MediaPlaybackService.EXTRA_ARTIST, artist);
            intent.putExtra(MediaPlaybackService.EXTRA_ALBUM, album);
            intent.putExtra(MediaPlaybackService.EXTRA_COVER, coverUrl);
            intent.putExtra(MediaPlaybackService.EXTRA_DURATION, durationSec);
            intent.putExtra(MediaPlaybackService.EXTRA_POSITION, positionSec);
            intent.putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying);
            intent.putExtra(MediaPlaybackService.EXTRA_IS_BUFFERING, isBuffering);

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent);
                } else {
                    context.startService(intent);
                }
            } catch (Exception e) {
                e.printStackTrace();
            }
        }

        @JavascriptInterface
        public void preloadCover(String coverUrl) {
            MediaPlaybackService service = MediaPlaybackService.getInstance();
            if (service != null && coverUrl != null && !coverUrl.isEmpty()) {
                service.preloadCover(coverUrl);
            }
        }

        @JavascriptInterface
        public void updateCoverBitmap(String coverUrl, String base64DataUrl) {
            MediaPlaybackService service = MediaPlaybackService.getInstance();
            if (service != null && base64DataUrl != null && !base64DataUrl.isEmpty()) {
                service.updateCoverBitmapBase64(coverUrl, base64DataUrl);
            }
        }

        @JavascriptInterface
        public void setBuffering(boolean isBuffering) {
            MediaPlaybackService service = MediaPlaybackService.getInstance();
            if (service != null) {
                service.setBuffering(isBuffering);
                return;
            }

            Intent intent = new Intent(context, MediaPlaybackService.class);
            intent.setAction(MediaPlaybackService.ACTION_UPDATE_STATE);
            intent.putExtra(MediaPlaybackService.EXTRA_IS_BUFFERING, isBuffering);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent);
                } else {
                    context.startService(intent);
                }
            } catch (Exception e) {
                e.printStackTrace();
            }
        }

        @JavascriptInterface
        public void setKeepAlive(boolean active) {
            MediaPlaybackService service = MediaPlaybackService.getInstance();
            if (service != null) {
                service.setKeepAliveForSession(active);
            }
        }

        @JavascriptInterface
        public void requestAudioFocus() {
            MediaPlaybackService service = MediaPlaybackService.getInstance();
            if (service != null) {
                service.requestAudioFocus();
            }
        }

        @JavascriptInterface
        public void setPlaybackSpeed(float speed) {
            MediaPlaybackService service = MediaPlaybackService.getInstance();
            if (service != null) {
                service.setPlaybackSpeed(speed);
            }
        }

        @JavascriptInterface
        public boolean openSystemEqualizer() {
            try {
                Intent eqIntent = new Intent(AudioEffect.ACTION_DISPLAY_AUDIO_EFFECT_CONTROL_PANEL);
                eqIntent.putExtra(AudioEffect.EXTRA_PACKAGE_NAME, context.getPackageName());
                eqIntent.putExtra(AudioEffect.EXTRA_CONTENT_TYPE, AudioEffect.CONTENT_TYPE_MUSIC);
                if (eqIntent.resolveActivity(context.getPackageManager()) != null) {
                    MainActivity.this.startActivityForResult(eqIntent, 4042);
                    return true;
                }
            } catch (Exception ignored) {}
            new Handler(Looper.getMainLooper()).post(() ->
                    Toast.makeText(context, "System Equalizer not found; use built-in 6-Band EQ", Toast.LENGTH_SHORT).show()
            );
            return false;
        }

        @JavascriptInterface
        public boolean enterPipMode() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    PictureInPictureParams.Builder pipBuilder = new PictureInPictureParams.Builder()
                            .setAspectRatio(new Rational(1, 1));
                    MainActivity.this.runOnUiThread(() -> MainActivity.this.enterPictureInPictureMode(pipBuilder.build()));
                    return true;
                } catch (Exception ignored) {}
            }
            return false;
        }

        @JavascriptInterface
        public boolean downloadAudioFile(String url, String title, String artist) {
            if (url == null || (!url.startsWith("http://") && !url.startsWith("https://"))) {
                return false;
            }
            try {
                String cleanName = ((title != null ? title : "Track") + " - " + (artist != null ? artist : "SimpleMusic"))
                        .replaceAll("[^a-zA-Z0-9._\\- ]", "_")
                        .trim();
                if (cleanName.isEmpty()) cleanName = "SimpleMusic_Track";
                final String finalName = cleanName;
                DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                request.setTitle(title != null ? title : "SimpleMusic Track");
                request.setDescription(artist != null ? artist : "Downloading offline audio");
                request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_MUSIC, finalName + ".mp3");
                DownloadManager dm = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    dm.enqueue(request);
                    new Handler(Looper.getMainLooper()).post(() ->
                            Toast.makeText(context, "Downloading to Music folder: " + finalName, Toast.LENGTH_SHORT).show()
                    );
                    return true;
                }
            } catch (Exception ignored) {}
            return false;
        }

        @JavascriptInterface
        public void notifyWebReady() {
            deliverPendingDeepLink();
        }

        @JavascriptInterface
        public void abandonAudioFocus() {
            MediaPlaybackService service = MediaPlaybackService.getInstance();
            if (service != null) {
                service.abandonAudioFocus();
            }
        }

        @JavascriptInterface
        public boolean isNativeAndroidApp() {
            return true;
        }

        @JavascriptInterface
        public void requestGoogleSignIn() {
            openYtMusicLogin();
        }

        @JavascriptInterface
        public void openYtMusicLogin() {
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    if (ytmLoginDialog != null && ytmLoginDialog.isShowing()) {
                        ytmLoginDialog.dismiss();
                    }

                    Dialog dialog = new Dialog(MainActivity.this, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
                    dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);

                    LinearLayout root = new LinearLayout(MainActivity.this);
                    root.setOrientation(LinearLayout.VERTICAL);
                    root.setBackgroundColor(Color.parseColor("#000000"));
                    root.setFitsSystemWindows(true);

                    LinearLayout header = new LinearLayout(MainActivity.this);
                    header.setOrientation(LinearLayout.HORIZONTAL);
                    header.setGravity(Gravity.CENTER_VERTICAL);
                    header.setBackgroundColor(Color.parseColor("#11131C"));
                    int padH = (int) (14 * getResources().getDisplayMetrics().density);
                    int padV = (int) (10 * getResources().getDisplayMetrics().density);
                    header.setPadding(padH, padV, padH, padV);

                    TextView titleTv = new TextView(MainActivity.this);
                    titleTv.setText("Sign in to YouTube Music");
                    titleTv.setTextColor(Color.parseColor("#F4F6FB"));
                    titleTv.setTextSize(16f);
                    titleTv.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

                    Button closeBtn = new Button(MainActivity.this);
                    closeBtn.setText("Close");
                    closeBtn.setTextColor(Color.parseColor("#8ECAE6"));
                    closeBtn.setBackgroundColor(Color.TRANSPARENT);
                    closeBtn.setAllCaps(false);
                    closeBtn.setOnClickListener(v -> {
                        dialog.dismiss();
                        if (webView != null) {
                            webView.evaluateJavascript("if (typeof window.handleNativeGoogleSignInCancelled === 'function') { window.handleNativeGoogleSignInCancelled(); }", null);
                        }
                    });

                    header.addView(titleTv);
                    header.addView(closeBtn);
                    root.addView(header, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

                    WebView loginWebView = new WebView(MainActivity.this);
                    WebSettings ws = loginWebView.getSettings();
                    ws.setJavaScriptEnabled(true);
                    ws.setDomStorageEnabled(true);
                    ws.setDatabaseEnabled(true);
                    ws.setSaveFormData(true);
                    ws.setSupportMultipleWindows(false);
                    ws.setUserAgentString("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36");

                    CookieManager cm = CookieManager.getInstance();
                    cm.setAcceptCookie(true);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        cm.setAcceptThirdPartyCookies(loginWebView, true);
                    }
                    cm.removeSessionCookies(null);
                    cm.flush();

                    final boolean[] completed = {false};
                    Runnable tryFinishLogin = () -> {
                        if (completed[0]) return;
                        try {
                            cm.flush();
                            String ytmCookie = cm.getCookie("https://music.youtube.com");
                            String ytCookie = cm.getCookie("https://www.youtube.com");
                            String merged = mergeCookieStrings(ytmCookie, ytCookie);
                            if (merged != null && (merged.contains("SAPISID=") || merged.contains("__Secure-3PAPISID=") || (merged.contains("SID=") && merged.contains("HSID=")))) {
                                completed[0] = true;
                                SharedPreferences prefs = MainActivity.this.getSharedPreferences(PREFS_YTM, Context.MODE_PRIVATE);
                                prefs.edit().putString(KEY_YTM_COOKIE, merged).apply();
                                new Handler(Looper.getMainLooper()).post(() -> {
                                    try {
                                        dialog.dismiss();
                                    } catch (Exception ignored) {}
                                    if (webView != null) {
                                        String safeJsonCookie = JSONObject.quote(merged);
                                        webView.evaluateJavascript("if (typeof window.handleYtMusicCookieLogin === 'function') { window.handleYtMusicCookieLogin(" + safeJsonCookie + "); }", null);
                                    }
                                });
                            }
                        } catch (Exception ignored) {}
                    };

                    loginWebView.setWebChromeClient(new WebChromeClient());
                    loginWebView.setWebViewClient(new WebViewClient() {
                        @Override
                        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                            if (request != null && request.getUrl() != null) {
                                String u = request.getUrl().toString();
                                if (u.startsWith("https://music.youtube.com")) {
                                    tryFinishLogin.run();
                                }
                            }
                            return false;
                        }

                        @Override
                        public void onPageFinished(WebView view, String url) {
                            super.onPageFinished(view, url);
                            if (url != null && (url.startsWith("https://music.youtube.com") || url.contains("youtube.com/signin"))) {
                                tryFinishLogin.run();
                                new Handler(Looper.getMainLooper()).postDelayed(tryFinishLogin, 500);
                            }
                        }
                    });

                    root.addView(loginWebView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
                    dialog.setContentView(root);
                    dialog.setOnDismissListener(d -> {
                        try {
                            loginWebView.destroy();
                        } catch (Exception ignored) {}
                        if (ytmLoginDialog == d) ytmLoginDialog = null;
                    });
                    ytmLoginDialog = dialog;
                    dialog.show();
                    loginWebView.loadUrl(YTM_LOGIN_URL);
                } catch (Exception e) {
                    e.printStackTrace();
                    if (webView != null) {
                        String safeErr = JSONObject.quote(e.getMessage() != null ? e.getMessage() : "Google login unavailable");
                        webView.evaluateJavascript("if (typeof window.handleNativeGoogleSignInError === 'function') { window.handleNativeGoogleSignInError(" + safeErr + "); }", null);
                    }
                }
            });
        }

        @JavascriptInterface
        public String getYtMusicCookie() {
            try {
                SharedPreferences prefs = MainActivity.this.getSharedPreferences(PREFS_YTM, Context.MODE_PRIVATE);
                return prefs.getString(KEY_YTM_COOKIE, "");
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void setYtMusicCookie(String cookie) {
            try {
                SharedPreferences prefs = MainActivity.this.getSharedPreferences(PREFS_YTM, Context.MODE_PRIVATE);
                prefs.edit().putString(KEY_YTM_COOKIE, cookie != null ? cookie : "").apply();
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void clearYtMusicCookie() {
            try {
                SharedPreferences prefs = MainActivity.this.getSharedPreferences(PREFS_YTM, Context.MODE_PRIVATE);
                prefs.edit().remove(KEY_YTM_COOKIE).apply();
                new Handler(Looper.getMainLooper()).post(() -> {
                    try {
                        CookieManager cm = CookieManager.getInstance();
                        cm.removeAllCookies(null);
                        cm.flush();
                    } catch (Exception ignored) {}
                });
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void ytMusicFetch(String requestId, String endpoint, String bodyJson, String explicitCookie) {
            ytmExecutor.execute(() -> {
                HttpURLConnection conn = null;
                try {
                    String activeCookie = (explicitCookie != null && !explicitCookie.trim().isEmpty())
                            ? explicitCookie.trim()
                            : getYtMusicCookie();
                    String cleanEp = endpoint != null ? endpoint.replaceAll("^/+", "") : "browse";
                    String sep = cleanEp.contains("?") ? "&" : "?";
                    URL url = new URL("https://music.youtube.com/youtubei/v1/" + cleanEp + sep + "prettyPrint=false");

                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("POST");
                    conn.setConnectTimeout(7000);
                    conn.setReadTimeout(7000);
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type", "application/json");
                    conn.setRequestProperty("Accept", "application/json");
                    conn.setRequestProperty("User-Agent", YTM_USER_AGENT);
                    conn.setRequestProperty("X-Goog-Api-Format-Version", "1");
                    conn.setRequestProperty("X-YouTube-Client-Name", "67");
                    conn.setRequestProperty("X-YouTube-Client-Version", "1.20260304.03.00");
                    conn.setRequestProperty("X-Goog-Authuser", "0");
                    conn.setRequestProperty("x-origin", "https://music.youtube.com");
                    conn.setRequestProperty("Origin", "https://music.youtube.com");
                    conn.setRequestProperty("Referer", "https://music.youtube.com/");

                    if (activeCookie != null && !activeCookie.isEmpty()) {
                        conn.setRequestProperty("Cookie", activeCookie);
                        String sapisidHash = computeSapisidHash(activeCookie);
                        if (sapisidHash != null) {
                            conn.setRequestProperty("Authorization", sapisidHash);
                        }
                    }

                    JSONObject bodyObj = (bodyJson != null && !bodyJson.trim().isEmpty())
                            ? new JSONObject(bodyJson)
                            : new JSONObject();
                    if (!bodyObj.has("context")) {
                        JSONObject clientObj = new JSONObject();
                        clientObj.put("clientName", "WEB_REMIX");
                        clientObj.put("clientVersion", "1.20260304.03.00");
                        clientObj.put("gl", "IN");
                        clientObj.put("hl", "en");
                        JSONObject ctxObj = new JSONObject();
                        ctxObj.put("client", clientObj);
                        bodyObj.put("context", ctxObj);
                    }

                    byte[] payload = bodyObj.toString().getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(payload);
                    }

                    int code = conn.getResponseCode();
                    InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
                    StringBuilder sb = new StringBuilder();
                    if (is != null) {
                        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                            String line;
                            while ((line = br.readLine()) != null) sb.append(line);
                        }
                    }

                    boolean ok = (code >= 200 && code < 300);
                    String safeId = JSONObject.quote(requestId != null ? requestId : "");
                    String safeRes = JSONObject.quote(sb.toString());
                    new Handler(Looper.getMainLooper()).post(() -> {
                        if (webView != null) {
                            webView.evaluateJavascript("if (typeof window.__onNativeYtmResponse === 'function') { window.__onNativeYtmResponse(" + safeId + ", " + ok + ", " + safeRes + "); }", null);
                        }
                    });
                } catch (Exception ex) {
                    String safeId = JSONObject.quote(requestId != null ? requestId : "");
                    String safeErr = JSONObject.quote(ex.getMessage() != null ? ex.getMessage() : "Network error");
                    new Handler(Looper.getMainLooper()).post(() -> {
                        if (webView != null) {
                            webView.evaluateJavascript("if (typeof window.__onNativeYtmResponse === 'function') { window.__onNativeYtmResponse(" + safeId + ", false, " + safeErr + "); }", null);
                        }
                    });
                } finally {
                    if (conn != null) conn.disconnect();
                }
            });
        }
    }

    private static String guessMimeType(String path) {
        String lower = path != null ? path.toLowerCase() : "";
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    private static String mergeCookieStrings(String primary, String secondary) {
        java.util.LinkedHashMap<String, String> map = new java.util.LinkedHashMap<>();
        String[] sources = new String[]{secondary, primary};
        for (String src : sources) {
            if (src == null || src.trim().isEmpty()) continue;
            for (String part : src.split(";")) {
                int idx = part.indexOf('=');
                if (idx <= 0) continue;
                String k = part.substring(0, idx).trim();
                String v = part.substring(idx + 1).trim();
                if (!k.isEmpty()) map.put(k, v);
            }
        }
        StringBuilder out = new StringBuilder();
        for (java.util.Map.Entry<String, String> entry : map.entrySet()) {
            if (out.length() > 0) out.append("; ");
            out.append(entry.getKey()).append("=").append(entry.getValue());
        }
        return out.toString();
    }

    private static String computeSapisidHash(String cookieStr) {
        try {
            String sapisid = null;
            for (String part : cookieStr.split(";")) {
                int idx = part.indexOf('=');
                if (idx <= 0) continue;
                String k = part.substring(0, idx).trim();
                String v = part.substring(idx + 1).trim();
                if ("SAPISID".equals(k) || "__Secure-3PAPISID".equals(k) || "__Secure-1PAPISID".equals(k)) {
                    sapisid = v;
                    if ("SAPISID".equals(k)) break;
                }
            }
            if (sapisid == null || sapisid.isEmpty()) return null;
            long ts = System.currentTimeMillis() / 1000L;
            String input = ts + " " + sapisid + " https://music.youtube.com";
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : digest) {
                String h = Integer.toHexString(0xff & b);
                if (h.length() == 1) hex.append('0');
                hex.append(h);
            }
            return "SAPISIDHASH " + ts + "_" + hex;
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_CODE_GOOGLE_SIGN_IN) {
            if (resultCode == RESULT_OK && data != null) {
                String accountName = data.getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
                if (accountName != null && !accountName.trim().isEmpty()) {
                    final String safeEmail = accountName.trim().replace("'", "\\'");
                    new Handler(Looper.getMainLooper()).post(() -> {
                        if (webView != null) {
                            String js = String.format("if (typeof window.handleNativeGoogleSignIn === 'function') { window.handleNativeGoogleSignIn('%s'); }", safeEmail);
                            webView.evaluateJavascript(js, null);
                        }
                    });
                    return;
                }
            }
            new Handler(Looper.getMainLooper()).post(() -> {
                if (webView != null) {
                    webView.evaluateJavascript("if (typeof window.handleNativeGoogleSignInCancelled === 'function') { window.handleNativeGoogleSignInCancelled(); }", null);
                }
            });
        }
    }

    private void dispatchWebBack() {
        if (webView != null) {
            webView.evaluateJavascript("(function(){ try { if (typeof window.handleAppBack === 'function') { return window.handleAppBack(); } } catch(e) {} return false; })()", new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    new Handler(Looper.getMainLooper()).post(() -> {
                        if ("true".equalsIgnoreCase(value)) {
                            return;
                        }

                        long currentTime = System.currentTimeMillis();
                        if (currentTime - lastBackPressedTime < 2000) {
                            if (exitToast != null) exitToast.cancel();
                            finish();
                        } else {
                            lastBackPressedTime = currentTime;
                            exitToast = Toast.makeText(MainActivity.this, "Press back again to exit", Toast.LENGTH_SHORT);
                            exitToast.show();
                        }
                    });
                }
            });
        } else {
            finish();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        dispatchWebBack();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript("if (window.BrowserPlayer && typeof window.BrowserPlayer.syncNativeState === 'function') { window.BrowserPlayer.syncNativeState(); }", null);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        // Do NOT call webView.onPause(). Background audio playback, queue transitions,
        // and media bridge updates must continue running uninterrupted when the screen is locked or app is minimized.
        if (webView != null && MediaPlaybackService.isActivelyPlaying()) {
            try {
                webView.resumeTimers();
            } catch (Exception ignored) {}
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (webView != null && MediaPlaybackService.isActivelyPlaying()) {
                    try {
                        webView.evaluateJavascript("if (window.BrowserPlayer && typeof window.BrowserPlayer.ensureBackgroundPlayback === 'function') { window.BrowserPlayer.ensureBackgroundPlayback(); }", null);
                    } catch (Exception ignored) {}
                }
            }, 180);
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (webView != null && MediaPlaybackService.isActivelyPlaying()) {
            try {
                webView.resumeTimers();
            } catch (Exception ignored) {}
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (webView != null && MediaPlaybackService.isActivelyPlaying()) {
                    try {
                        webView.evaluateJavascript("if (window.BrowserPlayer && typeof window.BrowserPlayer.ensureBackgroundPlayback === 'function') { window.BrowserPlayer.ensureBackgroundPlayback(); }", null);
                    } catch (Exception ignored) {}
                }
            }, 220);
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (activeInstance == this) {
            activeInstance = null;
        }
    }
}

