package com.captionya.vocab;

import android.app.Activity;
import android.graphics.Color;
import android.view.View;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 状态栏 / 导航栏配色跟随应用内主题（跟随系统 / 浅色 / 深色 / 素笺）。
 * 网页侧 applyTheme() 每次切主题（以及系统深浅变化时）都会调用 set({ color, lightIcons })，
 * 原生侧把结果记在静态字段里，配置变化（旋转、系统深浅切换）后 MainActivity 会用它重新刷一遍，
 * 避免 Capacitor SystemBars 插件按系统 night 模式把状态栏刷回不对应的配色。
 */
@CapacitorPlugin(name = "ThemeBars")
public class ThemeBarsPlugin extends Plugin {

    private static volatile Integer lastColor = null;
    private static volatile Boolean lastLightIcons = null;

    @PluginMethod
    public void set(PluginCall call) {
        String color = call.getString("color", "");
        boolean lightIcons = Boolean.TRUE.equals(call.getBoolean("lightIcons", false));
        int parsed;
        try {
            parsed = Color.parseColor(color);
        } catch (Exception e) {
            call.reject("颜色格式无效：" + color);
            return;
        }
        lastColor = parsed;
        lastLightIcons = lightIcons;
        final Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> apply(activity, parsed, lightIcons));
        }
        call.resolve();
    }

    /** 把状态栏/导航栏底色与图标深浅应用到当前窗口 */
    static void apply(Activity activity, int color, boolean lightIcons) {
        View decor = activity.getWindow().getDecorView();
        decor.setBackgroundColor(color);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(activity.getWindow(), decor);
        // lightIcons=true 表示底色是深色，图标要用浅色（appearanceLight=false）
        controller.setAppearanceLightStatusBars(!lightIcons);
        controller.setAppearanceLightNavigationBars(!lightIcons);
    }

    /** 网页侧是否已经下发过主题配色 */
    static boolean hasTheme() {
        return lastColor != null && lastLightIcons != null;
    }

    static int themeColor() {
        return lastColor == null ? 0 : lastColor;
    }

    static boolean themeLightIcons() {
        return lastLightIcons != null && lastLightIcons;
    }
}