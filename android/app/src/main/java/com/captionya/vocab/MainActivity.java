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

    // 状态栏/系统栏区域底色兜底（网页侧还没下发主题前按系统深浅用）：
    // 浅色用牛皮纸，深色用深色底；素笺与各主题由 ThemeBarsPlugin 从网页侧实时下发
    private static final int PAPER_LIGHT = Color.parseColor("#DECFAF");
    private static final int PAPER_DARK = Color.parseColor("#141210");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 必须在 super.onCreate() 之前接管启动页，只显示一次系统启动页
        SplashScreen.installSplashScreen(this);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(ThemeBarsPlugin.class);
        registerPlugin(SpeakPlugin.class);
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

    @Override
    public void onResume() {
        super.onResume();
        // 从后台回来 / 系统主题切换后，SystemBars 插件可能重设过状态栏，这里按应用主题刷回来
        getWindow().getDecorView().post(this::applySystemBarStyle);
    }

    private void applySystemBarStyle() {
        View decor = getWindow().getDecorView();
        if (ThemeBarsPlugin.hasTheme()) {
            // 网页已按当前应用主题（浅色/深色/素笺/跟随系统）下发过配色，优先用它
            ThemeBarsPlugin.apply(this, ThemeBarsPlugin.themeColor(), ThemeBarsPlugin.themeLightIcons());
            return;
        }
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        // 状态栏与底部手势条后面都是页面本身的底色：浅色牛皮纸 / 深色底
        decor.setBackgroundColor(night ? PAPER_DARK : PAPER_LIGHT);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), decor);
        // 牛皮纸底用深色状态栏图标，深色底用浅色图标
        controller.setAppearanceLightStatusBars(!night);
        controller.setAppearanceLightNavigationBars(!night);
    }
}