package io.github.ipaifix.chouettetv;

import android.app.Activity;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.videolan.libvlc.LibVLC;
import org.videolan.libvlc.Media;
import org.videolan.libvlc.MediaPlayer;
import org.videolan.libvlc.interfaces.IMedia;
import org.videolan.libvlc.util.VLCVideoLayout;

import java.net.URI;
import java.util.ArrayList;
import java.util.Locale;
import java.util.regex.Pattern;

/** Android playback surface under the shared WebView. All player access runs on the UI thread. */
public final class NativePlayback {
    private static final Pattern XTREAM_HLS = Pattern.compile(".*/live/[^/]+/[^/]+/[^/]+\\.m3u8", Pattern.CASE_INSENSITIVE);
    private static final int PLANE_WIDTH = 1920;
    private static final int PLANE_HEIGHT = 1080;
    private static final int STARTUP_TIMEOUT_MS = 15_000;

    private final Activity activity;
    private final WebView web;
    private final VLCVideoLayout surface;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final AudioManager audio;
    private final AudioManager.OnAudioFocusChangeListener audioListener = this::onAudioFocusChange;
    private final AudioFocusRequest focusRequest;
    private LibVLC vlc;
    private MediaPlayer player;
    private Runnable startupTimeout;
    private String fallback;
    private String userAgent;
    private long session;
    private boolean foreground;
    private boolean wantsPlayback;
    private boolean focusHeld;
    private boolean started;
    private boolean buffering;
    private boolean destroyed;
    private int x, y, width = PLANE_WIDTH, height = PLANE_HEIGHT;
    private MediaPlayer.ScaleType scale = MediaPlayer.ScaleType.SURFACE_BEST_FIT;

    NativePlayback(Activity activity, WebView web, FrameLayout root) {
        this.activity = activity;
        this.web = web;
        surface = new VLCVideoLayout(activity);
        surface.setVisibility(View.INVISIBLE);
        surface.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        root.addView(surface, new FrameLayout.LayoutParams(-1, -1));
        web.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
            if (right - left != oldRight - oldLeft || bottom - top != oldBottom - oldTop) surface.post(this::layout);
        });
        audio = activity.getSystemService(AudioManager.class);
        focusRequest = Build.VERSION.SDK_INT >= 26 ? new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MOVIE).build())
                .setOnAudioFocusChangeListener(audioListener, handler).build() : null;
    }

    @JavascriptInterface public void start(long token, String address, String agent, boolean live) {
        activity.runOnUiThread(() -> {
            if (destroyed) return;
            closePlayer();
            session = token;
            URI uri = validHttpAddress(address);
            if (uri == null) {
                send("error", false);
                return;
            }
            fallback = live && XTREAM_HLS.matcher(uri.getRawPath()).matches()
                    ? address.replaceFirst("(?i)\\.m3u8(?=[?#]|$)", ".ts") : null;
            userAgent = agent == null || agent.indexOf('\r') >= 0 || agent.indexOf('\n') >= 0 ? "" : agent;
            wantsPlayback = true;
            open(address);
        });
    }

    private static URI validHttpAddress(String address) {
        if (address == null) return null;
        try {
            URI uri = new URI(address);
            String scheme = uri.getScheme();
            if ((!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme))
                    || uri.getHost() == null || uri.getRawUserInfo() != null) return null;
            return uri;
        } catch (java.net.URISyntaxException invalid) {
            return null;
        }
    }

    private void open(String address) {
        started = false;
        buffering = false;
        try {
            if (vlc == null) {
                ArrayList<String> options = new ArrayList<>();
                options.add("--quiet");
                vlc = new LibVLC(activity.getApplicationContext(), options);
            }
            MediaPlayer next = new MediaPlayer(vlc);
            player = next;
            next.setEventListener(event -> {
                if (player == next) onPlayerEvent(event);
            });
            Media media = new Media(vlc, Uri.parse(address));
            try {
                // The emulator's host H.264 decoder can stall before the first frame.
                media.setHWDecoderEnabled(!"ranchu".equals(Build.HARDWARE), false);
                media.addOption(":no-spdif");
                if (!userAgent.isEmpty()) media.addOption(":http-user-agent=" + userAgent);
                next.setMedia(media);
            } finally {
                media.release();
            }
            surface.setVisibility(View.VISIBLE);
            layout();
            next.attachViews(surface, null, true, true);
            next.setVideoScale(scale);
            if (foreground) beginOrResume();
        } catch (RuntimeException | LinkageError unavailable) {
            Log.w("ChouettePlayback", "Player setup failed: " + unavailable.getClass().getSimpleName());
            failed();
        }
    }

    private void beginOrResume() {
        if (player == null || !wantsPlayback) return;
        if (!requestAudioFocus()) {
            fallback = null;
            failed();
            return;
        }
        if (!started && startupTimeout == null) {
            startupTimeout = () -> {
                startupTimeout = null;
                if (!started && wantsPlayback) failed();
            };
            handler.postDelayed(startupTimeout, STARTUP_TIMEOUT_MS);
        }
        player.play();
    }

    private boolean requestAudioFocus() {
        if (focusHeld) return true;
        int result = Build.VERSION.SDK_INT >= 26 ? audio.requestAudioFocus(focusRequest)
                : audio.requestAudioFocus(audioListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        focusHeld = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        return focusHeld;
    }

    private void abandonAudioFocus() {
        if (!focusHeld) return;
        focusHeld = false;
        if (Build.VERSION.SDK_INT >= 26) audio.abandonAudioFocusRequest(focusRequest);
        else audio.abandonAudioFocus(audioListener);
    }

    private void onAudioFocusChange(int change) {
        if (player == null || !focusHeld) return;
        if (change == AudioManager.AUDIOFOCUS_GAIN) {
            player.setVolume(100);
            if (foreground && wantsPlayback) beginOrResume();
        } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            player.setVolume(25);
        } else {
            if (change == AudioManager.AUDIOFOCUS_LOSS) {
                wantsPlayback = false;
                abandonAudioFocus();
            }
            cancelStartup();
            player.pause();
        }
    }

    void setForeground(boolean visible) {
        foreground = visible;
        if (player == null) return;
        if (visible && wantsPlayback) {
            beginOrResume();
        } else if (!visible) {
            cancelStartup();
            player.pause();
            abandonAudioFocus();
        }
    }

    @JavascriptInterface public void pause(long token) {
        activity.runOnUiThread(() -> {
            if (token != session || player == null) return;
            wantsPlayback = false;
            cancelStartup();
            player.pause();
            abandonAudioFocus();
        });
    }

    @JavascriptInterface public void resume(long token) {
        activity.runOnUiThread(() -> {
            if (token != session || player == null) return;
            wantsPlayback = true;
            if (foreground) beginOrResume();
        });
    }

    @JavascriptInterface public void stop(long token) {
        activity.runOnUiThread(() -> { if (token == session) closePlayer(); });
    }

    @JavascriptInterface public void seek(long token, long milliseconds) {
        activity.runOnUiThread(() -> {
            if (token != session || player == null) return;
            if (player.isSeekable()) player.setTime(Math.max(0, milliseconds));
            send("seeked", false);
        });
    }

    @JavascriptInterface public void selectTrack(long token, String type, int track) {
        activity.runOnUiThread(() -> {
            if (token != session || player == null) return;
            if ("audio".equals(type)) player.setAudioTrack(track);
            else if ("text".equals(type)) player.setSpuTrack(track);
            send("tracks", true);
        });
    }

    @JavascriptInterface public void display(int left, int top, int w, int h, boolean fill) {
        activity.runOnUiThread(() -> {
            if (destroyed) return;
            x = left;
            y = top;
            width = Math.max(1, w);
            height = Math.max(1, h);
            scale = fill ? MediaPlayer.ScaleType.SURFACE_FILL : MediaPlayer.ScaleType.SURFACE_BEST_FIT;
            layout();
            if (player != null) player.setVideoScale(scale);
        });
    }

    private void layout() {
        if (web.getWidth() == 0 || web.getHeight() == 0) return;
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                Math.max(1, Math.round(width * (web.getWidth() / (float) PLANE_WIDTH))),
                Math.max(1, Math.round(height * (web.getHeight() / (float) PLANE_HEIGHT))));
        params.leftMargin = Math.round(x * (web.getWidth() / (float) PLANE_WIDTH));
        params.topMargin = Math.round(y * (web.getHeight() / (float) PLANE_HEIGHT));
        surface.setLayoutParams(params);
    }

    private void onPlayerEvent(MediaPlayer.Event event) {
        switch (event.type) {
            case MediaPlayer.Event.Playing:
                if (!foreground || !wantsPlayback) {
                    player.pause();
                    break;
                }
                started = true;
                buffering = false;
                cancelStartup();
                send("playing", true);
                break;
            case MediaPlayer.Event.Buffering:
                boolean waiting = event.getBuffering() < 100;
                if (buffering != waiting && wantsPlayback && foreground) {
                    buffering = waiting;
                    if (waiting) send("buffering", false);
                    else if (started && player.isPlaying()) send("playing", false);
                }
                break;
            case MediaPlayer.Event.Paused:
                send("paused", false);
                break;
            case MediaPlayer.Event.TimeChanged:
            case MediaPlayer.Event.LengthChanged:
                send("time", false);
                break;
            case MediaPlayer.Event.ESAdded:
            case MediaPlayer.Event.ESDeleted:
            case MediaPlayer.Event.ESSelected:
            case MediaPlayer.Event.Vout:
                send("tracks", true);
                break;
            case MediaPlayer.Event.EndReached:
                send("ended", false);
                closePlayer();
                break;
            case MediaPlayer.Event.EncounteredError:
                failed();
                break;
            default:
                break;
        }
    }

    private void failed() {
        String retry = !started ? fallback : null;
        closePlayer();
        if (retry != null) {
            wantsPlayback = true;
            send("buffering", false);
            open(retry);
        } else {
            send("error", false);
        }
    }

    private void cancelStartup() {
        if (startupTimeout != null) {
            handler.removeCallbacks(startupTimeout);
            startupTimeout = null;
        }
    }

    private void closePlayer() {
        wantsPlayback = false;
        fallback = null;
        cancelStartup();
        if (player != null) {
            MediaPlayer previous = player;
            player = null;
            previous.setEventListener(null);
            previous.stop();
            previous.detachViews();
            previous.release();
        }
        surface.setVisibility(View.INVISIBLE);
        abandonAudioFocus();
    }

    void destroy() {
        destroyed = true;
        closePlayer();
        if (vlc != null) {
            vlc.release();
            vlc = null;
        }
    }

    private void send(String event, boolean includeTracks) {
        if (destroyed) return;
        JSONObject snapshot = new JSONObject();
        try {
            if (player != null) {
                snapshot.put("position", Math.max(0, player.getTime()));
                snapshot.put("duration", Math.max(0, player.getLength()));
                snapshot.put("seekable", player.isSeekable());
                if (includeTracks) {
                    snapshot.put("tracks", tracks());
                    snapshot.put("audio", player.getAudioTrack());
                    snapshot.put("text", player.getSpuTrack());
                }
            }
        } catch (JSONException invalid) {
            return;
        }
        // Never send provider URLs or native exception messages to the WebView.
        web.evaluateJavascript("if(window.ChouetteAndroidPlayer)ChouetteAndroidPlayer.event("
                + session + "," + JSONObject.quote(event) + "," + snapshot + ")", null);
    }

    private JSONArray tracks() throws JSONException {
        JSONArray result = new JSONArray();
        IMedia media = player.getMedia();
        try {
            appendTracks(result, media, player.getAudioTracks(), "AUDIO", IMedia.Track.Type.Audio);
            appendTracks(result, media, player.getSpuTracks(), "TEXT", IMedia.Track.Type.Text);
            appendTracks(result, media, player.getVideoTracks(), "VIDEO", IMedia.Track.Type.Video);
        } finally {
            if (media != null) media.release();
        }
        return result;
    }

    private static void appendTracks(JSONArray result, IMedia media, MediaPlayer.TrackDescription[] descriptions,
                                     String type, int trackType) throws JSONException {
        if (descriptions == null) return;
        for (MediaPlayer.TrackDescription description : descriptions) {
            if (description.id < 0) continue;
            JSONObject extra = new JSONObject().put("name", description.name);
            for (int i = 0; media != null && i < media.getTrackCount(); i++) {
                IMedia.Track track = media.getTrack(i);
                if (track == null || track.id != description.id || track.type != trackType) continue;
                extra.put("language", track.language);
                extra.put("fourCC", fourCc(track));
                extra.put("bitrate", track.bitrate);
                if (track instanceof IMedia.AudioTrack) extra.put("channels", ((IMedia.AudioTrack) track).channels);
                if (track instanceof IMedia.VideoTrack) {
                    IMedia.VideoTrack video = (IMedia.VideoTrack) track;
                    extra.put("width", video.width).put("height", video.height);
                }
                break;
            }
            result.put(new JSONObject().put("type", type).put("index", description.id).put("extra_info", extra));
        }
    }

    private static String fourCc(IMedia.Track track) {
        String code = new String(new char[] { (char) (track.fourcc & 0xff),
                (char) ((track.fourcc >>> 8) & 0xff), (char) ((track.fourcc >>> 16) & 0xff),
                (char) ((track.fourcc >>> 24) & 0xff) }).trim();
        if (code.matches("[A-Za-z0-9]{2,4}")) return code.toUpperCase(Locale.ROOT);
        return track.codec == null ? "" : track.codec;
    }
}
