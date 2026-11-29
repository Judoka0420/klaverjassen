package hu.shareline.klaverjassen;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // Asks the page first (window.kjBack in index.html): it closes the topmost menu or dialog,
    // or asks "Leave this table?" during a match, and returns true when it handled the press.
    // Only when the page returns false (the welcome screen) does the app go to the background.
    private static final String ASK_PAGE =
            "(function(){try{return !!(window.kjBack&&window.kjBack());}catch(e){return false;}})()";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(UpdaterPlugin.class);   // self-update helper (see UpdaterPlugin.java)
        registerPlugin(ShareTextPlugin.class); // share sheet for the table code
        registerPlugin(SystemBarsPlugin.class); // status and navigation bar colour per theme
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) { moveTaskToBack(true); return; }
                wv.evaluateJavascript(ASK_PAGE, handled -> {
                    if (!"true".equals(handled)) moveTaskToBack(true);
                });
            }
        });
    }
}
