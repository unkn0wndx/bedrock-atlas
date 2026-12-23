package io.github.unkn0wndx.bedrockatlas;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins propios de la app (los de npm se registran solos). Tiene que ir antes de super.onCreate.
        registerPlugin(FolderAccessPlugin.class);
        registerPlugin(GoogleAccessPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
