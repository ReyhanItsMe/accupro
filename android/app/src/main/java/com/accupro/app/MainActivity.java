package com.accupro.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AccuProPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
