package hu.shareline.klaverjassen;

import android.content.Intent;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens Android's share sheet with a line of text (the table code and invite link), so the
 * host can send it to WhatsApp or anywhere else without leaving the app by hand.
 * JS: Capacitor.Plugins.ShareText.share({ text, title })
 */
@CapacitorPlugin(name = "ShareText")
public class ShareTextPlugin extends Plugin {

    @PluginMethod
    public void share(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.isEmpty()) { call.reject("Missing text"); return; }
        try {
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
            Intent chooser = Intent.createChooser(send, call.getString("title", "Share"));
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("Could not open the share sheet", e);
        }
    }
}
