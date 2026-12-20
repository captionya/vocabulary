package com.captionya.vocab;

import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // 状态栏/系统栏区域底色：浅色用牛皮纸，深色跟随深色底，与网页底色保持统一
    private static final int PAPER_LIGHT = Color.parseColor("#E7DECA");
    private static final int PAPER_DARK = Color.parseColor("#141210");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 必须在 super.onCreate() 之前接管启动页，只显示一次系统启动页
        SplashScreen.installSplashScreen(this);
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        applySystemBarStyle();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        // Capacitor 的 SystemBars 插件会在配置变化后异步重设状态栏样式，这里排在它之后再设一次
        getWindow().getDecorView().post(this::applySystemBarStyle);
    }

    private void applySystemBarStyle() {
        View decor = getWindow().getDecorView();
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        // 状态栏与底部手势条后面都是页面本身的底色：浅色牛皮纸 / 深色底
        decor.setBackgroundColor(night ? PAPER_DARK : PAPER_LIGHT);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), decor);
        // 牛皮纸底用深色状态栏图标，深色底用浅色图标
        controller.setAppearanceLightStatusBars(!night);
        controller.setAppearanceLightNavigationBars(!night);
    }
}