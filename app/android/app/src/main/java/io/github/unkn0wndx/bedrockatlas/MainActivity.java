package io.github.unkn0wndx.bedrockatlas;

import android.content.res.Configuration;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins propios de la app (los de npm se registran solos). Tiene que ir antes de super.onCreate.
        registerPlugin(FolderAccessPlugin.class);
        registerPlugin(GoogleAccessPlugin.class);
        registerPlugin(CameraPhotosPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    /**
     * El tamaño de letra del sistema ya no recrea la pantalla (configChanges del manifiesto): recrearla
     * cruza dos páginas con la misma base abierta. El WebView solo lo lee al crearse, así que se le pasa aquí.
     */
    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (getBridge() == null) return;
        int zoom = Math.round(newConfig.fontScale * 100);
        if (getBridge().getWebView().getSettings().getTextZoom() != zoom) getBridge().getWebView().getSettings().setTextZoom(zoom);
    }
}
