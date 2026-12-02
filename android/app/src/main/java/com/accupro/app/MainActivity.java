package com.accupro.app;

import android.os.Bundle;
import android.graphics.Color;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AccuProPlugin.class);
        super.onCreate(savedInstanceState);
        // Accounting data must not appear in screenshots, screen recordings, or
        // the recent-apps thumbnail while this activity is visible.
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        // Android 12+ limits its SYSTEM splash to a centred icon. Show the user's
        // full portrait artwork briefly as a native overlay, never as an auth bypass.
        final ImageView launch = new ImageView(this);
        launch.setImageResource(R.drawable.accupro_launch);
        launch.setScaleType(ImageView.ScaleType.CENTER_CROP);
        launch.setBackgroundColor(Color.WHITE);
        launch.setClickable(true);
        addContentView(launch, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        launch.postDelayed(() -> {
            if (launch.getParent() instanceof ViewGroup) {
                ((ViewGroup) launch.getParent()).removeView(launch);
            }
        }, 1500);
    }
}
