package io.github.ipaifix.chouettetv;

import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Streaming GET for user-configured IPTV data and hls.js requests inside the local WebView. */
final class SourceRequest {
    private static final int TIMEOUT_MS = 60_000;
    private static final int MAX_REDIRECTS = 8;
    private static final Pattern CHARSET = Pattern.compile(
            "charset\\s*=\\s*[\"']?([A-Za-z0-9._-]+)", Pattern.CASE_INSENSITIVE);

    private SourceRequest() {}

    static WebResourceResponse open(WebResourceRequest request) {
        if (request.isForMainFrame() || !"GET".equals(request.getMethod())
                || !"1".equals(header(request, "X-Chouette-Request"))) {
            return empty(403, "Forbidden");
        }
        HttpURLConnection connection = null;
        try {
            String address = request.getUrl().getQueryParameter("url");
            if (address == null) return empty(400, "Invalid source");
            URL url = new URL(address);
            String range = header(request, "Range");
            for (int redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
                String protocol = url.getProtocol().toLowerCase(Locale.ROOT);
                if ((!protocol.equals("http") && !protocol.equals("https"))
                        || url.getHost().isEmpty() || url.getUserInfo() != null
                        || url.getHost().equalsIgnoreCase("appassets.androidplatform.net")) {
                    return empty(400, "Invalid source");
                }
                connection = (HttpURLConnection) url.openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setUseCaches(false);
                connection.setConnectTimeout(TIMEOUT_MS);
                connection.setReadTimeout(TIMEOUT_MS);
                if (range != null) connection.setRequestProperty("Range", range);
                int status = connection.getResponseCode();
                if (status >= 200 && status < 300) {
                    WebResourceResponse response = success(connection, status, url);
                    connection = null; // The response now owns and closes it.
                    return response;
                }
                String location = connection.getHeaderField("Location");
                if ((status == 301 || status == 302 || status == 303 || status == 307 || status == 308)
                        && location != null && redirect < MAX_REDIRECTS) {
                    URL next = new URL(url, location);
                    if (protocol.equals("https") && next.getProtocol().equalsIgnoreCase("http")) {
                        return empty(502, "Insecure redirect");
                    }
                    url = next;
                    connection.disconnect();
                    connection = null;
                } else {
                    return status >= 400 && status <= 599 ? empty(status, "Source error")
                            : empty(502, "Invalid redirect or response");
                }
            }
        } catch (java.net.SocketTimeoutException timeout) {
            return empty(504, "Source timeout");
        } catch (Exception failure) {
            // Provider URLs can contain credentials. Never write URLs or exceptions to logcat.
            return empty(502, "Source unavailable");
        } finally {
            if (connection != null) connection.disconnect();
        }
        return empty(502, "Too many redirects");
    }

    private static String header(WebResourceRequest request, String name) {
        for (Map.Entry<String, String> entry : request.getRequestHeaders().entrySet()) {
            if (name.equalsIgnoreCase(entry.getKey())) return entry.getValue();
        }
        return null;
    }

    private static Map<String, String> responseHeaders() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        return headers;
    }

    private static WebResourceResponse success(HttpURLConnection connection, int status, URL url)
            throws IOException {
        Map<String, String> headers = responseHeaders();
        headers.put("X-Chouette-Source", url.toExternalForm());
        for (String name : new String[] {"Content-Length", "Content-Range", "Accept-Ranges"}) {
            String value = connection.getHeaderField(name);
            if (value != null) headers.put(name, value);
        }
        InputStream stream = new FilterInputStream(connection.getInputStream()) {
            @Override public void close() throws IOException {
                try { super.close(); }
                finally { connection.disconnect(); }
            }
        };
        String contentType = connection.getContentType();
        Matcher charset = CHARSET.matcher(contentType == null ? "" : contentType);
        String encoding = charset.find() ? charset.group(1) : null;
        return new WebResourceResponse("application/octet-stream", encoding, status, "OK", headers, stream);
    }

    static WebResourceResponse empty(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason,
                responseHeaders(), new ByteArrayInputStream(new byte[0]));
    }
}
