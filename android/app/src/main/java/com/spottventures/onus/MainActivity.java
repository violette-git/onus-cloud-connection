package com.spottventures.onus;

import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.PluginHandle;
import com.spottventures.onus.box.OnusBoxPlugin;
import com.spottventures.onus.fold.HiddenScreenFix;
import com.spottventures.onus.fold.OnusFoldPlugin;
import com.spottventures.onus.links.OnusLink;
import com.spottventures.onus.links.OnusLinksPlugin;
import com.spottventures.onus.player.OnusPlayerPlugin;
import com.spottventures.onus.push.OnusPushPlugin;
import com.spottventures.onus.wake.OnusWakePlugin;
import com.spottventures.onus.share.OnusShareInPlugin;
import com.spottventures.onus.share.OnusSharePlugin;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    /** Where a share opens (SHARED_PATH in src/lib/features/new/shareIn.ts). */
    private static final String SHARED_PATH = "/songs/new?shared=1";

    private static final long BROWSER_STEPS_BACK_MS = 900;

    private boolean made = false;
    private float fontScale = 1f;
    private final HiddenScreenFix hiddenScreen = new HiddenScreenFix(this);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OnusPlayerPlugin.class);
        registerPlugin(OnusBoxPlugin.class);
        registerPlugin(OnusPushPlugin.class);
        registerPlugin(OnusFoldPlugin.class);
        registerPlugin(OnusWakePlugin.class);
        registerPlugin(OnusSharePlugin.class);
        registerPlugin(OnusShareInPlugin.class);
        registerPlugin(OnusLinksPlugin.class);
        super.onCreate(savedInstanceState);
        // ONUS is always dark. Without saying so, a phone in light mode with buttons at the bottom draws a pale strip there.
        SystemBarStyle clear = SystemBarStyle.dark(Color.TRANSPARENT);
        EdgeToEdge.enable(this, clear, clear);
        fontScale = getResources().getConfiguration().fontScale;
        hiddenScreen.start();
        if (bridge != null) {
            bridge.setWebViewClient(new OnusWebViewClient(bridge));
        }
        // Only a fresh start follows the link. When Android brings the screen back by itself, or from the recent
        // apps list, it hands over the same old link, and a sign-in link only works once. The same goes for a share.
        boolean fromHistory = (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (savedInstanceState == null && !fromHistory) follow(getIntent());
        made = true;
    }

    @Override
    public void onDestroy() {
        hiddenScreen.stop();
        super.onDestroy();
    }

    /**
     * A new text size in the phone's settings (or on a fold's other screen) no longer starts the screen over, see
     * configChanges in AndroidManifest.xml. The web view only reads that size when it is made, so it is told here.
     */
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        hiddenScreen.changed(newConfig);
        if (newConfig.fontScale == fontScale) return;
        fontScale = newConfig.fontScale;
        if (bridge != null) bridge.getWebView().getSettings().setTextZoom(Math.round(100 * fontScale));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // Capacitor also calls this while the screen is made, with the intent onCreate looks at itself.
        if (made) follow(intent);
    }

    private void follow(Intent intent) {
        if (openShare(intent)) return;
        Uri link = intent == null ? null : intent.getData();
        if (link != null && Intent.ACTION_VIEW.equals(intent.getAction()) && openWebLink(link, BROWSER_STEPS_BACK_MS)) return;
        openDeepLink(intent);
    }

    /**
     * A link to onus.social, from another app or from a page in here. Pages open in the app. The rest, signing in most
     * of all, goes to the phone's browser. False when the link is not one of ours.
     */
    private boolean openWebLink(Uri link, long wait) {
        OnusLink.To to = OnusLink.INSTANCE.read(link.getScheme(), link.getHost(), link.getEncodedPath(), link.getEncodedQuery(), link.getEncodedFragment());
        if (to == null || bridge == null) return false;
        PluginHandle handle = bridge.getPlugin("OnusLinks");
        OnusLinksPlugin links = handle != null && handle.getInstance() instanceof OnusLinksPlugin ? (OnusLinksPlugin) handle.getInstance() : null;
        if (to instanceof OnusLink.Page) {
            String path = ((OnusLink.Page) to).getPath();
            if (links == null || !links.tellPage(path)) openPath(path);
        } else if (links == null) {
            openPath("/");
        } else {
            // A browser that just sent the person here closes its tab and steps back a moment later. Handed the link at
            // once, it sometimes steps back with the new page still behind it.
            bridge.getWebView().postDelayed(() -> {
                if (!links.toBrowser(link)) openPath("/");
            }, wait);
        }
        return true;
    }

    /**
     * Something shared to ONUS from another app, a song from Suno most of all. It opens in the box for adding songs,
     * where nothing is added before the person presses Add. An open page is asked to go there by itself, so a form
     * or an upload on it is not thrown away. One that doesn't answer (it is still loading, or older) is sent there.
     */
    private boolean openShare(Intent intent) {
        if (intent == null || bridge == null) return false;
        PluginHandle handle = bridge.getPlugin("OnusShareIn");
        if (handle == null || !(handle.getInstance() instanceof OnusShareInPlugin)) return false;
        OnusShareInPlugin shareIn = (OnusShareInPlugin) handle.getInstance();
        if (!shareIn.receive(intent)) return false;
        if (!shareIn.tellPage()) openPath(SHARED_PATH);
        return true;
    }

    /**
     * onus://open/radio opens /radio on the ONUS site inside the app.
     * Only the path is used, so a deep link can never send the app to another site.
     */
    private void openDeepLink(Intent intent) {
        if (intent == null || bridge == null) return;
        Uri data = intent.getData();
        if (data == null || !"onus".equals(data.getScheme()) || !"open".equals(data.getHost())) return;
        String path = data.getEncodedPath();
        if (path == null || path.isEmpty() || !path.startsWith("/") || path.startsWith("//")) path = "/";
        String query = data.getEncodedQuery();
        openPath(path + (query != null ? "?" + query : ""));
    }

    private void openPath(String path) {
        String base = bridge.getServerUrl();
        if (base == null) return;
        if (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        String target = base + path;
        bridge.getWebView().post(() -> bridge.getWebView().loadUrl(target));
    }

    /**
     * Pages inside the app may embed the official Suno player (suno.com/embed) in an iframe.
     * Capacitor would treat that iframe's load as leaving the app and open the system browser,
     * so frames inside a page load in place. Whole-page moves still follow Capacitor's rules:
     * ONUS addresses stay in the app, every other site opens in the system browser.
     */
    static class OnusWebViewClient extends BridgeWebViewClient {
        private final Bridge owner;

        OnusWebViewClient(Bridge bridge) {
            super(bridge);
            owner = bridge;
        }

        /**
         * Lets the page reach every edge, behind the clock and the camera hole, with env(safe-area-inset-*) saying how
         * much to keep clear on each side. Without "viewport-fit=cover" Capacitor leaves empty strips there instead.
         * It is added here, before Capacitor looks for it, because index.html is shared with the website.
         */
        @Override
        public void onPageCommitVisible(WebView view, String url) {
            view.evaluateJavascript(
                "(() => { const m = [...document.querySelectorAll('meta[name=viewport]')].pop();" +
                    " if (m && !m.content.includes('viewport-fit')) m.content += ', viewport-fit=cover'; })()",
                null
            );
            super.onPageCommitVisible(view, url);
        }

        /**
         * Android can stop the part that draws the pages (often to save memory). Left alone, that closes
         * the whole app. Here the screen is made again instead, and the music, which plays in its own
         * service, never stops.
         */
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w("ONUS", "page process gone, crashed=" + detail.didCrash() + ", drawing the screen again");
            super.onRenderProcessGone(view, detail);
            owner.getActivity().recreate();
            return true;
        }

        /**
         * A web page may fetch the next page early, before the tap is finished (Cloudflare's Speed Brain asks for that).
         * When that early fetch fails, the web view reports it as if the page itself had failed, and Capacitor would
         * replace a working screen with the no-connection page. So an early fetch never counts. A page that says no
         * (403, 404) shows itself: only a broken server (500 and up) gets the no-connection page.
         */
        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
            if (request.isForMainFrame()) {
                boolean early = isEarlyFetch(request);
                Log.i("ONUS", "page answer " + errorResponse.getStatusCode() + " early=" + early + " " + request.getUrl().getPath());
                if (early || errorResponse.getStatusCode() < 500) return;
            }
            super.onReceivedHttpError(view, request, errorResponse);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && isEarlyFetch(request)) return;
            super.onReceivedError(view, request, error);
        }

        private static boolean isEarlyFetch(WebResourceRequest request) {
            Map<String, String> headers = request.getRequestHeaders();
            if (headers == null) return false;
            for (Map.Entry<String, String> h : headers.entrySet()) {
                String name = h.getKey();
                if (("Sec-Purpose".equalsIgnoreCase(name) || "Purpose".equalsIgnoreCase(name)) && String.valueOf(h.getValue()).contains("prefetch")) return true;
            }
            return false;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) {
                String scheme = request.getUrl().getScheme();
                if ("https".equals(scheme)) return false;
            }
            // Links to the website in posts, chats and buttons: a page of ONUS opens right here.
            if (request.isForMainFrame() && owner.getActivity() instanceof MainActivity && ((MainActivity) owner.getActivity()).openWebLink(request.getUrl(), 0)) return true;
            return super.shouldOverrideUrlLoading(view, request);
        }
    }
}
