package io.github.ipaifix.chouettetv;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.webkit.WebViewAssetLoader;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "http://" + HOST + "/assets/index.html";
    private WebView web;
    private NativePlayback playback;
    private boolean foreground;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        playback = new NativePlayback(this, web, root);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);

        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                // Intercept this origin locally. HTTP IPTV media can load with mixed-content checks enabled.
                .setHttpAllowed(true)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!HOST.equals(request.getUrl().getHost())) return null;
                if ("/source".equals(request.getUrl().getPath())) return SourceRequest.open(request);
                WebResourceResponse local = loader.shouldInterceptRequest(request.getUrl());
                return local != null ? local : SourceRequest.empty(404, "Not Found");
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (request.isForMainFrame() && "https://github.com/ipaifix/chouette-tv".equals(url)) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
                    catch (ActivityNotFoundException ignored) { /* Many TV devices have no browser. */ }
                }
                return !url.equals(HOME);
            }
        });
        web.addJavascriptInterface(new TvControls(), "ChouetteNative");
        web.addJavascriptInterface(playback, "ChouettePlayback");
        web.requestFocus();
        web.loadUrl(HOME);
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        web.onResume();
        playback.setForeground(true);
        immersive();
    }

    @Override protected void onPause() {
        foreground = false;
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        playback.setForeground(false);
        web.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        playback.destroy();
        web.removeJavascriptInterface("ChouettePlayback");
        web.removeJavascriptInterface("ChouetteNative");
        setContentView(new View(this));
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        sendKey("Backspace", 10009, false, false);
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        int key = event.getKeyCode();
        // Chromium already handles arrows, physical keyboards and text input.
        switch (key) {
            case KeyEvent.KEYCODE_DPAD_CENTER: return sendKey(event, "Enter", 13);
            case KeyEvent.KEYCODE_CHANNEL_UP: return sendKey(event, "ChannelUp", 427);
            case KeyEvent.KEYCODE_CHANNEL_DOWN: return sendKey(event, "ChannelDown", 428);
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: return sendKey(event, "MediaPlayPause", 10252);
            case KeyEvent.KEYCODE_MEDIA_PLAY: return sendKey(event, "MediaPlay", 415);
            case KeyEvent.KEYCODE_MEDIA_PAUSE: return sendKey(event, "MediaPause", 19);
            case KeyEvent.KEYCODE_MEDIA_STOP: return sendKey(event, "MediaStop", 413);
            case KeyEvent.KEYCODE_MEDIA_REWIND: return sendKey(event, "MediaRewind", 412);
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: return sendKey(event, "MediaFastForward", 417);
            case KeyEvent.KEYCODE_INFO: return sendKey(event, "Info", 457);
            case KeyEvent.KEYCODE_GUIDE: return sendKey(event, "Guide", 0);
            default: return super.dispatchKeyEvent(event);
        }
    }

    private boolean sendKey(KeyEvent event, String key, int code) {
        if (event.getAction() == KeyEvent.ACTION_DOWN || event.getAction() == KeyEvent.ACTION_UP) {
            sendKey(key, code, event.getAction() == KeyEvent.ACTION_UP, event.getRepeatCount() > 0);
        }
        return true;
    }

    private void sendKey(String key, int code, boolean up, boolean repeat) {
        if (web != null) {
            web.evaluateJavascript("window.ChouetteAndroid && ChouetteAndroid.key("
                    + "'" + key + "'," + code + "," + up + "," + repeat + ")", null);
        }
    }

    public final class TvControls {
        @JavascriptInterface public void exit() {
            runOnUiThread(() -> finish());
        }

        @JavascriptInterface public void setKeyboardVisible(boolean visible) {
            runOnUiThread(() -> {
                if (web == null || !foreground) return;
                InputMethodManager keyboard = getSystemService(InputMethodManager.class);
                if (visible) {
                    // Selection via the remote is an explicit request to type.
                    if (!web.hasFocus()) web.requestFocus();
                    keyboard.showSoftInput(web, 0);
                } else {
                    keyboard.hideSoftInputFromWindow(web.getWindowToken(), 0);
                }
            });
        }

        @JavascriptInterface public void keepScreenOn(boolean enabled) {
            runOnUiThread(() -> {
                if (enabled && foreground) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }
    }
}
