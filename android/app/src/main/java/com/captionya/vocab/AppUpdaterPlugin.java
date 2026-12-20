package com.captionya.vocab;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 应用内更新：读取本机版本号、下载新 APK（校验 SHA-256 与签名）、调起系统安装界面。
 * 只从 https 地址下载；下载到应用缓存目录后通过 FileProvider 把读权限临时授予系统安装器。
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void getVersion(PluginCall call) {
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? info.getLongVersionCode() : info.versionCode;
            JSObject ret = new JSObject();
            ret.put("versionCode", code);
            ret.put("versionName", info.versionName == null ? "" : info.versionName);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("读取应用版本失败：" + e.getMessage());
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        boolean allowed = false;
        try {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        } catch (Exception ignored) {
        }
        JSObject ret = new JSObject();
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("当前没有可用的界面");
            return;
        }
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
                JSObject ret = new JSObject();
                ret.put("opened", true);
                call.resolve(ret);
            } catch (Exception e2) {
                call.reject("打不开系统设置：" + e2.getMessage());
            }
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final String url = call.getString("url");
        final String expectedSha = call.getString("sha256", "");
        if (url == null || !url.startsWith("https://")) {
            call.reject("更新地址无效");
            return;
        }
        boolean allowed = false;
        try {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        } catch (Exception ignored) {
        }
        if (!allowed) {
            JSObject ret = new JSObject();
            ret.put("status", "needPermission");
            call.resolve(ret);
            return;
        }

        executor.execute(() -> {
            File out = null;
            HttpURLConnection conn = null;
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("无法创建缓存目录");
                out = new File(dir, "vocabulary-update.apk");
                if (out.exists() && !out.delete()) throw new Exception("无法清理旧安装包");

                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setInstanceFollowRedirects(true);
                int code = conn.getResponseCode();
                if (code != 200) throw new Exception("HTTP " + code);

                long total = conn.getContentLengthLong();
                try (InputStream in = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(out)) {
                    byte[] buf = new byte[16384];
                    int n;
                    long done = 0;
                    int lastEmit = -1;
                    while ((n = in.read(buf)) != -1) {
                        fos.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            int percent = (int) Math.min(100, done * 100 / total);
                            if (percent >= lastEmit + 5 || percent == 100) {
                                lastEmit = percent;
                                JSObject progress = new JSObject();
                                progress.put("percent", percent);
                                notifyListeners("downloadProgress", progress);
                            }
                        }
                    }
                }
                // 写完了但长度明显不对（服务端没给 Content-Length 时兜底）
                if (total > 0 && out.length() != total) throw new Exception("下载不完整");

                final String actualSha = sha256Hex(out);
                if (expectedSha != null && !expectedSha.trim().isEmpty() && !actualSha.equalsIgnoreCase(expectedSha.trim())) {
                    throw new Exception("安装包校验失败（SHA-256 不一致）");
                }
                if (!signedLikeSelf(out)) throw new Exception("安装包签名与当前应用不一致");

                File apkFile = out;
                mainHandler.post(() -> {
                    try {
                        Uri apkUri = FileProvider.getUriForFile(
                            getContext(),
                            getContext().getPackageName() + ".fileprovider",
                            apkFile
                        );
                        Intent intent = new Intent(Intent.ACTION_VIEW);
                        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        getContext().startActivity(intent);
                        JSObject ret = new JSObject();
                        ret.put("status", "installerOpened");
                        ret.put("sha256", actualSha);
                        call.resolve(ret);
                    } catch (Exception e) {
                        call.reject("调起系统安装失败：" + e.getMessage());
                    }
                });
            } catch (Exception e) {
                if (out != null && out.exists()) {
                    // ignore
                    out.delete();
                }
                mainHandler.post(() -> call.reject("下载更新失败：" + e.getMessage()));
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private static String sha256Hex(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) md.update(buf, 0, n);
        }
        byte[] digest = md.digest();
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    /** 新 APK 的签名证书必须与当前安装的应用一致，否则系统安装器也会拒绝，这里提前拦下给出明确提示 */
    private boolean signedLikeSelf(File apk) {
        try {
            PackageManager pm = getContext().getPackageManager();
            Signature[] selfSigs;
            Signature[] apkSigs;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo self = pm.getPackageInfo(getContext().getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                PackageInfo archive = pm.getPackageArchiveInfo(apk.getAbsolutePath(), PackageManager.GET_SIGNING_CERTIFICATES);
                if (archive == null || self.signingInfo == null || archive.signingInfo == null) return false;
                selfSigs = self.signingInfo.getApkContentsSigners();
                apkSigs = archive.signingInfo.getApkContentsSigners();
            } else {
                PackageInfo self = pm.getPackageInfo(getContext().getPackageName(), PackageManager.GET_SIGNATURES);
                PackageInfo archive = pm.getPackageArchiveInfo(apk.getAbsolutePath(), PackageManager.GET_SIGNATURES);
                if (archive == null) return false;
                selfSigs = self.signatures;
                apkSigs = archive.signatures;
            }
            if (selfSigs == null || apkSigs == null || selfSigs.length == 0 || selfSigs.length != apkSigs.length) return false;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            for (int i = 0; i < selfSigs.length; i++) {
                if (!MessageDigest.isEqual(md.digest(selfSigs[i].toByteArray()), md.digest(apkSigs[i].toByteArray()))) {
                    return false;
                }
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}