package tr.edu.aaal.toplantiayarlayici;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.res.AssetManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.BufferedOutputStream;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Gradle'siz, bagimliliksiz yerel WebView kabugu.
 * assets/www/ icindeki Vite build dosyalarini yalnizca 127.0.0.1:18472 uzerinden servis eder.
 */
public class MainActivity extends Activity {
    private static final String TAG = "AAALToplanti";
    private static final String HOST = "127.0.0.1";
    private static final int PORT = 18472;
    private static final String BASE_URL = "http://" + HOST + ":" + PORT + "/";
    private static final int FILE_CHOOSER_REQ = 1001;

    private static LocalAssetServer sServer;

    private static final int COLOR_DARK_BG = Color.parseColor("#09090B");
    private static final int COLOR_LIGHT_BG = Color.parseColor("#F5F5F7");

    private FrameLayout rootContainer;
    private WebView webView;
    private Boolean manualDarkMode = null;
    private ValueCallback<Uri[]> filePathCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applySystemBarTheme();

        try {
            ensureServerRunning(getApplicationContext().getAssets());
        } catch (IOException e) {
            Log.e(TAG, "Yerel HTTP sunucusu baslatilamadi", e);
            Toast.makeText(this, "Yerel sunucu baslatilamadi: " + e.getMessage(), Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        int bgColor = isDarkMode() ? COLOR_DARK_BG : COLOR_LIGHT_BG;
        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(bgColor);
        rootContainer.setFitsSystemWindows(true);
        rootContainer.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                v.setPadding(
                        insets.getSystemWindowInsetLeft(),
                        insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(),
                        insets.getSystemWindowInsetBottom()
                );
                return insets.consumeSystemWindowInsets();
            }
        });

        webView = new WebView(this);
        webView.setBackgroundColor(bgColor);
        rootContainer.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));
        setContentView(rootContainer);
        rootContainer.requestApplyInsets();

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.addJavascriptInterface(new AndroidBridge(), "AAALBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String host = uri.getHost();
                return !(HOST.equals(host) && uri.getPort() == PORT);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return url == null || !url.startsWith(BASE_URL);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
                if (consoleMessage != null && consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    Log.e(TAG, consoleMessage.message() + " (" + consoleMessage.sourceId() + ":" + consoleMessage.lineNumber() + ")");
                }
                return super.onConsoleMessage(consoleMessage);
            }

            @Override
            public boolean onShowFileChooser(WebView view,
                                             ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                    filePathCallback = null;
                }
                filePathCallback = callback;

                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                boolean wantsDocx = false;
                if (params != null && params.getAcceptTypes() != null) {
                    for (String t : params.getAcceptTypes()) {
                        if (t != null) {
                            String tl = t.toLowerCase(Locale.US);
                            if (tl.contains("docx") || tl.contains("wordprocessingml")) {
                                wantsDocx = true;
                                break;
                            }
                        }
                    }
                }
                String chooserTitle;
                if (wantsDocx) {
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                            "application/zip",
                            "application/octet-stream"
                    });
                    chooserTitle = "DOCX Şablonu Seç";
                } else {
                    intent.setType("application/pdf");
                    chooserTitle = "PDF Dosyası Seç";
                }
                boolean allowMultiple = params != null
                        ? params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE
                        : !wantsDocx;
                if (allowMultiple) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }

                try {
                    startActivityForResult(Intent.createChooser(intent, chooserTitle), FILE_CHOOSER_REQ);
                    return true;
                } catch (ActivityNotFoundException e) {
                    Log.e(TAG, "Dosya secici bulunamadi", e);
                    filePathCallback.onReceiveValue(null);
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Cihazda dosya seçici bulunamadı.", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });

        webView.loadUrl(BASE_URL);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQ) {
            ValueCallback<Uri[]> cb = filePathCallback;
            filePathCallback = null;
            if (cb == null) return;

            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                ClipData clip = data.getClipData();
                if (clip != null && clip.getItemCount() > 0) {
                    List<Uri> uris = new ArrayList<Uri>(clip.getItemCount());
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        Uri u = clip.getItemAt(i).getUri();
                        if (u != null) uris.add(u);
                    }
                    if (!uris.isEmpty()) {
                        results = uris.toArray(new Uri[0]);
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                } else if (data.getDataString() != null) {
                    results = new Uri[]{Uri.parse(data.getDataString())};
                }
            }
            cb.onReceiveValue(results);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemBarTheme();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private boolean isDarkMode() {
        if (manualDarkMode != null) {
            return manualDarkMode.booleanValue();
        }
        int mask = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mask == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applySystemBarTheme() {
        Window window = getWindow();
        if (window == null) return;
        boolean dark = isDarkMode();
        int barColor = dark ? COLOR_DARK_BG : COLOR_LIGHT_BG;
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        window.setStatusBarColor(barColor);
        window.setNavigationBarColor(barColor);
        View decor = window.getDecorView();
        int flags = decor.getSystemUiVisibility();
        if (dark) {
            flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
        } else {
            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
        }
        decor.setSystemUiVisibility(flags);
        if (rootContainer != null) {
            rootContainer.setBackgroundColor(barColor);
        }
        if (webView != null) {
            webView.setBackgroundColor(barColor);
        }
    }

    private static synchronized void ensureServerRunning(AssetManager assets) throws IOException {
        if (sServer != null && sServer.isRunning()) {
            sServer.setAssets(assets);
            return;
        }
        LocalAssetServer srv = new LocalAssetServer(assets, HOST, PORT);
        srv.start();
        sServer = srv;
    }

    private static String jsonEscape(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r");
    }

    /**
     * JS tarafindan uretilen PNG gorselini yerel olarak Galeriye (Pictures/AAAL Toplanti) kaydeder.
     */
    private final class AndroidBridge {
        @JavascriptInterface
        public void setSystemBarTheme(final boolean dark) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    manualDarkMode = Boolean.valueOf(dark);
                    applySystemBarTheme();
                }
            });
        }

        @JavascriptInterface
        public String saveImage(String base64Png, String rawFileName) {
            if (base64Png == null || base64Png.isEmpty()) {
                return "{\"ok\":false,\"error\":\"Bos gorsel verisi.\"}";
            }
            String safeName = (rawFileName == null || rawFileName.trim().isEmpty())
                    ? "aaal_ozet.png"
                    : rawFileName.replaceAll("[^a-zA-Z0-9._-]", "_");
            while (safeName.contains("..")) {
                safeName = safeName.replace("..", "_");
            }
            if (!safeName.toLowerCase(Locale.US).endsWith(".png")) {
                safeName = safeName + ".png";
            }

            final byte[] bytes;
            try {
                bytes = Base64.decode(base64Png, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return "{\"ok\":false,\"error\":\"Gecersiz PNG verisi.\"}";
            }

            try {
                final String location;
                if (Build.VERSION.SDK_INT >= 29) {
                    String relDir = Environment.DIRECTORY_PICTURES + "/AAAL Toplanti";
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                    values.put("relative_path", relDir);
                    values.put("is_pending", 1);

                    Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        return "{\"ok\":false,\"error\":\"Galeri kaydi olusturulamadi.\"}";
                    }
                    OutputStream out = null;
                    try {
                        out = resolver.openOutputStream(uri);
                        if (out == null) {
                            throw new IOException("Cikti akisi acilamadi");
                        }
                        out.write(bytes);
                        out.flush();
                    } catch (IOException writeErr) {
                        resolver.delete(uri, null, null);
                        throw writeErr;
                    } finally {
                        if (out != null) {
                            try {
                                out.close();
                            } catch (IOException ignored) {
                                // yoksay
                            }
                        }
                    }
                    ContentValues done = new ContentValues();
                    done.put("is_pending", 0);
                    resolver.update(uri, done, null, null);
                    location = relDir + "/" + safeName;
                } else {
                    File baseDir = getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                    if (baseDir == null) {
                        baseDir = getFilesDir();
                    }
                    File targetDir = new File(baseDir, "AAAL Toplanti");
                    if (!targetDir.exists() && !targetDir.mkdirs()) {
                        return "{\"ok\":false,\"error\":\"Klasor olusturulamadi.\"}";
                    }
                    File outFile = new File(targetDir, safeName);
                    FileOutputStream fos = new FileOutputStream(outFile);
                    try {
                        fos.write(bytes);
                        fos.flush();
                    } finally {
                        try {
                            fos.close();
                        } catch (IOException ignored) {
                            // yoksay
                        }
                    }
                    location = outFile.getAbsolutePath();
                }

                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        Toast.makeText(MainActivity.this, "Görsel kaydedildi: " + location, Toast.LENGTH_SHORT).show();
                    }
                });
                return "{\"ok\":true,\"location\":\"" + jsonEscape(location) + "\"}";
            } catch (Exception e) {
                Log.e(TAG, "Gorsel kaydedilemedi", e);
                return "{\"ok\":false,\"error\":\"" + jsonEscape(e.getMessage()) + "\"}";
            }
        }

        @JavascriptInterface
        public String saveFile(String base64Data, String rawFileName, String mimeType) {
            return persistDownload(base64Data, rawFileName, mimeType, false);
        }

        @JavascriptInterface
        public String saveAndShareFile(String base64Data, String rawFileName, String mimeType) {
            return persistDownload(base64Data, rawFileName, mimeType, true);
        }

        private String persistDownload(String base64Data, String rawFileName, String mimeType, boolean share) {
            if (base64Data == null || base64Data.isEmpty()) {
                return "{\"ok\":false,\"error\":\"Bos dosya verisi.\"}";
            }
            String safeName = (rawFileName == null || rawFileName.trim().isEmpty())
                    ? "Faaliyet_Raporu.docx"
                    : rawFileName.replaceAll("[^a-zA-Z0-9._-]", "_");
            while (safeName.contains("..")) {
                safeName = safeName.replace("..", "_");
            }
            final String finalMime = (mimeType == null || mimeType.trim().isEmpty())
                    ? "application/octet-stream"
                    : mimeType.trim();

            final byte[] bytes;
            try {
                bytes = Base64.decode(base64Data, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return "{\"ok\":false,\"error\":\"Gecersiz dosya verisi.\"}";
            }

            try {
                final String location;
                Uri shareUri = null;

                if (Build.VERSION.SDK_INT >= 29) {
                    String relDir = Environment.DIRECTORY_DOWNLOADS;
                    ContentResolver resolver = getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, finalMime);
                    values.put("relative_path", relDir);
                    values.put("is_pending", 1);

                    Uri collection = Uri.parse("content://media/external/downloads");
                    Uri uri = null;
                    try {
                        uri = resolver.insert(collection, values);
                    } catch (Exception firstErr) {
                        Log.w(TAG, "Downloads URI insert hatasi, files URI deneniyor", firstErr);
                    }
                    if (uri == null) {
                        uri = resolver.insert(MediaStore.Files.getContentUri("external"), values);
                    }
                    if (uri == null) {
                        return "{\"ok\":false,\"error\":\"Indirilenler klasorune kayit acilamadi.\"}";
                    }

                    OutputStream out = null;
                    try {
                        out = resolver.openOutputStream(uri);
                        if (out == null) {
                            throw new IOException("Cikti akisi acilamadi");
                        }
                        out.write(bytes);
                        out.flush();
                    } catch (IOException writeErr) {
                        resolver.delete(uri, null, null);
                        throw writeErr;
                    } finally {
                        if (out != null) {
                            try {
                                out.close();
                            } catch (IOException ignored) {
                                // yoksay
                            }
                        }
                    }

                    ContentValues done = new ContentValues();
                    done.put("is_pending", 0);
                    resolver.update(uri, done, null, null);
                    location = relDir + "/" + safeName;
                    shareUri = uri;
                } else {
                    File baseDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (baseDir == null) {
                        baseDir = getFilesDir();
                    }
                    if (!baseDir.exists() && !baseDir.mkdirs()) {
                        return "{\"ok\":false,\"error\":\"Klasor olusturulamadi.\"}";
                    }
                    File outFile = new File(baseDir, safeName);
                    FileOutputStream fos = new FileOutputStream(outFile);
                    try {
                        fos.write(bytes);
                        fos.flush();
                    } finally {
                        try {
                            fos.close();
                        } catch (IOException ignored) {
                            // yoksay
                        }
                    }
                    location = outFile.getAbsolutePath();
                }

                final Uri finalShareUri = shareUri;
                final boolean willShare = share && finalShareUri != null;
                final String savedLabel = safeName;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        Toast.makeText(MainActivity.this, "Belge kaydedildi: " + location, Toast.LENGTH_SHORT).show();
                        if (willShare) {
                            try {
                                Intent send = new Intent(Intent.ACTION_SEND);
                                send.setType(finalMime);
                                send.putExtra(Intent.EXTRA_STREAM, finalShareUri);
                                send.putExtra(Intent.EXTRA_TITLE, savedLabel);
                                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                startActivity(Intent.createChooser(send, "Belgeyi Paylaş / Birlikte Aç"));
                            } catch (ActivityNotFoundException e) {
                                Toast.makeText(MainActivity.this, "Paylaşım uygulaması bulunamadı.", Toast.LENGTH_SHORT).show();
                            }
                        }
                    }
                });

                return "{\"ok\":true,\"location\":\"" + jsonEscape(location) + "\",\"shared\":" + willShare + "}";
            } catch (Exception e) {
                Log.e(TAG, "Dosya kaydedilemedi", e);
                return "{\"ok\":false,\"error\":\"" + jsonEscape(e.getMessage()) + "\"}";
            }
        }
    }

    /**
     * Yalnizca 127.0.0.1 uzerinden assets/www/ icerigini servis eden hafif HTTP sunucusu.
     */
    private static final class LocalAssetServer {
        private volatile AssetManager assets;
        private final String host;
        private final int port;
        private ServerSocket serverSocket;
        private ExecutorService pool;
        private volatile boolean running;

        LocalAssetServer(AssetManager assets, String host, int port) {
            this.assets = assets;
            this.host = host;
            this.port = port;
        }

        void setAssets(AssetManager assets) {
            this.assets = assets;
        }

        boolean isRunning() {
            return running && serverSocket != null && !serverSocket.isClosed();
        }

        void start() throws IOException {
            InetAddress addr = InetAddress.getByName(host);
            serverSocket = new ServerSocket();
            serverSocket.setReuseAddress(true);
            serverSocket.bind(new java.net.InetSocketAddress(addr, port), 50);
            pool = Executors.newFixedThreadPool(8);
            running = true;

            Thread acceptThread = new Thread(new Runnable() {
                @Override
                public void run() {
                    while (running) {
                        try {
                            final Socket client = serverSocket.accept();
                            pool.execute(new Runnable() {
                                @Override
                                public void run() {
                                    handleClient(client);
                                }
                            });
                        } catch (IOException e) {
                            if (running) {
                                Log.w(TAG, "accept hatasi", e);
                            }
                        }
                    }
                }
            }, "AAAL-LocalHTTP");
            acceptThread.setDaemon(true);
            acceptThread.start();
        }

        private void handleClient(Socket socket) {
            try {
                socket.setSoTimeout(10000);
                BufferedReader reader = new BufferedReader(
                        new InputStreamReader(socket.getInputStream(), StandardCharsets.US_ASCII));
                String requestLine = reader.readLine();
                if (requestLine == null || requestLine.isEmpty()) return;

                // Kalan HTTP basliklarini tuket
                String header;
                while ((header = reader.readLine()) != null && !header.isEmpty()) {
                    // no-op
                }

                String[] parts = requestLine.split(" ");
                if (parts.length < 2) {
                    sendStatus(socket.getOutputStream(), "400 Bad Request", "Bad Request");
                    return;
                }
                String method = parts[0].toUpperCase(Locale.US);
                boolean isHead = "HEAD".equals(method);
                if (!"GET".equals(method) && !isHead) {
                    sendStatus(socket.getOutputStream(), "405 Method Not Allowed", "Method Not Allowed");
                    return;
                }

                String rawTarget = parts[1];
                int qIdx = rawTarget.indexOf('?');
                if (qIdx >= 0) rawTarget = rawTarget.substring(0, qIdx);
                int hIdx = rawTarget.indexOf('#');
                if (hIdx >= 0) rawTarget = rawTarget.substring(0, hIdx);

                String decoded = URLDecoder.decode(rawTarget, "UTF-8");
                if (decoded.contains("..") || decoded.contains("\\")) {
                    sendStatus(socket.getOutputStream(), "403 Forbidden", "Forbidden");
                    return;
                }
                while (decoded.startsWith("/")) {
                    decoded = decoded.substring(1);
                }
                if (decoded.isEmpty()) {
                    decoded = "index.html";
                }

                String assetPath = "www/" + decoded;
                byte[] body = readAsset(assetPath);
                if (body == null && !hasExtension(decoded)) {
                    decoded = "index.html";
                    body = readAsset("www/index.html");
                }
                if (body == null) {
                    sendStatus(socket.getOutputStream(), "404 Not Found", "Not Found: " + decoded);
                    return;
                }

                String mime = mimeTypeOf(decoded);
                String cache = "index.html".equals(decoded)
                        ? "no-store, no-cache, must-revalidate"
                        : "public, max-age=3600";

                OutputStream out = new BufferedOutputStream(socket.getOutputStream());
                String headers = "HTTP/1.1 200 OK\r\n"
                        + "Content-Type: " + mime + "\r\n"
                        + "Content-Length: " + body.length + "\r\n"
                        + "Cache-Control: " + cache + "\r\n"
                        + "Access-Control-Allow-Origin: http://" + host + ":" + port + "\r\n"
                        + "Connection: close\r\n\r\n";
                out.write(headers.getBytes(StandardCharsets.US_ASCII));
                if (!isHead) {
                    out.write(body);
                }
                out.flush();
            } catch (IOException e) {
                // Istemci baglantiyi erken kapattiysa sessizce gec
            } finally {
                try {
                    socket.close();
                } catch (IOException ignored) {
                    // yoksay
                }
            }
        }

        private byte[] readAsset(String path) {
            InputStream in = null;
            try {
                in = assets.open(path);
                ByteArrayOutputStream buf = new ByteArrayOutputStream(16384);
                byte[] chunk = new byte[16384];
                int n;
                while ((n = in.read(chunk)) != -1) {
                    buf.write(chunk, 0, n);
                }
                return buf.toByteArray();
            } catch (IOException e) {
                return null;
            } finally {
                if (in != null) {
                    try {
                        in.close();
                    } catch (IOException ignored) {
                        // yoksay
                    }
                }
            }
        }

        private static void sendStatus(OutputStream out, String status, String msg) throws IOException {
            byte[] data = msg.getBytes(StandardCharsets.UTF_8);
            String resp = "HTTP/1.1 " + status + "\r\n"
                    + "Content-Type: text/plain; charset=utf-8\r\n"
                    + "Content-Length: " + data.length + "\r\n"
                    + "Connection: close\r\n\r\n";
            out.write(resp.getBytes(StandardCharsets.US_ASCII));
            out.write(data);
            out.flush();
        }

        private static boolean hasExtension(String path) {
            int slash = path.lastIndexOf('/');
            int dot = path.lastIndexOf('.');
            return dot > slash;
        }

        private static String mimeTypeOf(String path) {
            String lower = path.toLowerCase(Locale.US);
            if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html; charset=utf-8";
            if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
            if (lower.endsWith(".css")) return "text/css; charset=utf-8";
            if (lower.endsWith(".svg")) return "image/svg+xml";
            if (lower.endsWith(".json") || lower.endsWith(".map")) return "application/json; charset=utf-8";
            if (lower.endsWith(".wasm")) return "application/wasm";
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
            if (lower.endsWith(".webp")) return "image/webp";
            if (lower.endsWith(".ico")) return "image/x-icon";
            if (lower.endsWith(".woff2")) return "font/woff2";
            if (lower.endsWith(".woff")) return "font/woff";
            if (lower.endsWith(".ttf")) return "font/ttf";
            if (lower.endsWith(".pdf")) return "application/pdf";
            if (lower.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            if (lower.endsWith(".txt")) return "text/plain; charset=utf-8";
            return "application/octet-stream";
        }
    }
}
