package com.spottventures.onus;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.spottventures.onus.player.OnusPlayerPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OnusPlayerPlugin.class);
        super.onCreate(savedInstanceState);
        // ONUS is always dark, so the clock and battery stay light even when the phone is in light mode.
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        if (bridge != null) {
            bridge.setWebViewClient(new OnusWebViewClient(bridge));
        }
        openDeepLink(getIntent());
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
        OnusWebViewClient(Bridge bridge) {
            super(bridge);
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
