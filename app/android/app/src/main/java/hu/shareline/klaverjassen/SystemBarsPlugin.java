package hu.shareline.klaverjassen;

import android.graphics.Color;
import android.view.Window;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Tints the status bar and navigation bar to match the theme's top bar, with light icons
 * (all themes are dark). Target SDK 34: the bars are not edge-to-edge yet, so the colour shows.
 * JS: Capacitor.Plugins.SystemBars.setColor({ color: "#2b2018" })
 */
@CapacitorPlugin(name = "SystemBars")
public class SystemBarsPlugin extends Plugin {

    @PluginMethod
    public void setColor(PluginCall call) {
        final String hex = call.getString("color");
        final int color;
        try {
            color = Color.parseColor(hex);
        } catch (Exception e) {
            call.reject("Bad colour: " + hex);
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                Window w = getActivity().getWindow();
                w.setStatusBarColor(color);
                w.setNavigationBarColor(color);
                WindowInsetsControllerCompat ctl = WindowCompat.getInsetsController(w, w.getDecorView());
                ctl.setAppearanceLightStatusBars(false);
                ctl.setAppearanceLightNavigationBars(false);
                call.resolve();
            } catch (Exception e) {
                call.reject("Could not set the bar colour", e);
            }
        });
    }
}
