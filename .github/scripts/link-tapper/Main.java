package test.linktapper;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;

/**
 * One big button that opens --es link the way apps do. --es how:
 *   plain   hands the link to the phone, as text messages, mail and most chat apps do
 *   custom  a browser tab inside the app (Chrome Custom Tab), as X, Discord and others do
 *   inside  the app's own small browser, as Instagram, Facebook and Threads do
 */
public class Main extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        show(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        show(i);
    }

    private void show(Intent i) {
        final Uri link = Uri.parse(String.valueOf(i.getStringExtra("link")));
        final String how = String.valueOf(i.getStringExtra("how"));
        Button b = new Button(this);
        b.setText("OPEN THE LINK");
        b.setTextSize(30);
        b.setOnClickListener(v -> {
            Log.i("LinkTapper", how + " " + link);
            if (how.equals("inside")) {
                WebView w = new WebView(this);
                w.getSettings().setJavaScriptEnabled(true);
                w.setWebViewClient(new WebViewClient());
                setContentView(w);
                w.loadUrl(link.toString());
                return;
            }
            Intent open = new Intent(Intent.ACTION_VIEW, link);
            if (how.equals("custom")) {
                // What androidx.browser puts in: an empty session makes it a Custom Tab. These apps name the browser.
                Bundle none = new Bundle();
                none.putBinder("android.support.customtabs.extra.SESSION", null);
                open.putExtras(none);
                open.setPackage("com.android.chrome");
            }
            startActivity(open);
        });
        setContentView(b);
    }
}
