package com.spottventures.onus;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.spottventures.onus.player.OnusPlayerPlugin;
import com.spottventures.onus.push.OnusPushPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OnusPlayerPlugin.class);
        registerPlugin(OnusPushPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (bridge != null) {
            bridge.setWebViewClient(new OnusWebViewClient(bridge));
        }
        // Only a fresh start follows the link. When Android brings the screen back by itself, or from the recent
        // apps list, it hands over the same old link, and a sign-in link only works once.
        boolean fromHistory = (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (savedInstanceState == null && !fromHistory) openDeepLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openDeepLink(intent);
    }

    /**
     * onus://open/radio opens /radio on the ONUS site inside the app.
     * Only the path is used, so a deep link can never send the app to another site.
     */
    private void openDeepLink(Intent intent) {
        if (intent == null || bridge == null) return;
        Uri data = intent.getData();
        if (data == null || !"onus".equals(data.getScheme()) || !"open".equals(data.getHost())) return;
        String base = bridge.getServerUrl();
        if (base == null) return;
        if (base.endsWith("/")) base = base.substring(0, base.length() - 1);
        String path = data.getEncodedPath();
        if (path == null || path.isEmpty() || !path.startsWith("/") || path.startsWith("//")) path = "/";
        String query = data.getEncodedQuery();
        String target = base + path + (query != null ? "?" + query : "");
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

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) {
                String scheme = request.getUrl().getScheme();
                if ("https".equals(scheme)) return false;
            }
            return super.shouldOverrideUrlLoading(view, request);
        }
    }
}
