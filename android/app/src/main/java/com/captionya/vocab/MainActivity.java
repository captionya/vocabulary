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

    private static final int BRAND_GREEN = Color.parseColor("#4A6B5D");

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
        // 状态栏后面的窗口底色：品牌绿
        decor.setBackgroundColor(BRAND_GREEN);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), decor);
        // 绿底用浅色（白色）状态栏图标
        controller.setAppearanceLightStatusBars(false);
        // 底部手势条后面是页面本身的底色（奶油底/深色底），图标颜色跟着深浅主题走
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        controller.setAppearanceLightNavigationBars(!night);
    }
}