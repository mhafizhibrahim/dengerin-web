package app.soniv;

import android.annotation.SuppressLint;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * A service's own sign-in page. Once it lands on the app's site with a session, the
 * session's cookies go to the app (login_android.rs), and nothing of it is kept here.
 */
public class LoginActivity extends AppCompatActivity {
    /** What `onLogin` is told: the numbers login_android.rs reads. */
    private static final int SIGNED_IN = 1;
    private static final int CANCELLED = 2;

    private WebView web;
    private boolean told;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        final String start = getIntent().getStringExtra("start");
        final String home = getIntent().getStringExtra("home");
        final String wanted = getIntent().getStringExtra("cookie");
        if (start == null || home == null || wanted == null) {
            finish();
            return;
        }
        web = new WebView(this);
        FrameLayout root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        // Clear of the system bars and the keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        // The site turns away what says it's a web view inside an app.
        settings.setUserAgentString(settings.getUserAgentString().replace("; wv", "").replace("Version/4.0 ", ""));
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (told || !url.startsWith(home)) {
                    return;
                }
                // HttpOnly ones included. Landing here signed out has cookies too, not this one.
                String cookies = CookieManager.getInstance().getCookie(home);
                if (cookies == null) {
                    return;
                }
                for (String c : cookies.split("; ")) {
                    if (c.startsWith(wanted + "=")) {
                        tell(SIGNED_IN, cookies);
                        finish();
                        return;
                    }
                }
            }
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (web.canGoBack()) {
                    web.goBack();
                } else {
                    finish();
                }
            }
        });
        // Each sign-in starts fresh, so another account can be used.
        CookieManager.getInstance().removeAllCookies(done -> web.loadUrl(start));
    }

    private void tell(int outcome, String cookies) {
        if (!told) {
            told = true;
            MainActivity.login(outcome, cookies);
        }
    }

    @Override
    protected void onDestroy() {
        tell(CANCELLED, "");
        if (web != null) {
            web.destroy();
            CookieManager.getInstance().removeAllCookies(null);
            CookieManager.getInstance().flush();
            WebStorage.getInstance().deleteAllData();
        }
        super.onDestroy();
    }
}
