package app.soniv;

import android.Manifest;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.provider.OpenableColumns;
import android.util.Log;
import android.view.Display;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.Toast;

import androidx.core.graphics.Insets;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.google.androidgamesdk.GameActivity;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/** The window the Rust app draws in, and what it asks of Android (see src/android.rs). */
public class MainActivity extends GameActivity {
    static {
        System.loadLibrary("soniv_android");
    }

    private static final String TAG = "soniv";
    private static final int PICK = 2;

    /** The status bar, gesture bar, cutout and keyboard, in pixels (see `android_insets` in main.rs). */
    private static native void setInsets(int top, int left, int right, int bottom, int keyboard);

    /** A media button was pressed (see `Commands`); `souvlaki`'s Android backend takes it. */
    private static native void onMediaCommand(int command, long argument);

    /** How the sign-in page went (login_android.rs). */
    private static native void onLogin(int outcome, String cookies);

    /** The files picked, as copies the app can read, one path a line; none if canceled. */
    private static native void onPicked(String paths);

    /** The application, for the media notification's service: Rust reaches `updateMedia` through it. */
    private static Context appContext;
    private static MainActivity current;

    static void command(int command, long argument) {
        onMediaCommand(command, argument);
    }

    static void login(int outcome, String cookies) {
        onLogin(outcome, cookies);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // The system killed the process and is bringing the activity back: start as at launch.
        super.onCreate(null);
        appContext = getApplicationContext();
        current = this;
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        // A phone on its side has no room for the player; a tablet does.
        if (getResources().getConfiguration().smallestScreenWidthDp < 600) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        }
        // Many phones hold an app to 60 Hz unless it asks for more.
        Display.Mode best = getWindowManager().getDefaultDisplay().getMode();
        for (Display.Mode m : getWindowManager().getDefaultDisplay().getSupportedModes()) {
            if (m.getPhysicalWidth() == best.getPhysicalWidth() && m.getPhysicalHeight() == best.getPhysicalHeight()
                    && m.getRefreshRate() > best.getRefreshRate()) {
                best = m;
            }
        }
        WindowManager.LayoutParams window = getWindow().getAttributes();
        window.preferredDisplayModeId = best.getModeId();
        getWindow().setAttributes(window);
        // The media notification needs this from Android 13 on.
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
    }

    @Override
    protected void onDestroy() {
        // The Rust side runs once in a process and doesn't come back from this, and super
        // would wait for it for good. It saved its state as it was hidden.
        stopMedia();
        Process.killProcess(Process.myPid());
        super.onDestroy();
    }

    private static void onUi(java.util.function.Consumer<MainActivity> what) {
        final MainActivity a = current;
        if (a != null) {
            a.runOnUiThread(() -> what.accept(a));
        }
    }

    /** Called from Rust: Back with nothing left to go back to. The music plays on. */
    public static void background() {
        onUi(a -> a.moveTaskToBack(true));
    }

    /** Called from Rust: whether the page under the system bars is light, for their icons. */
    public static void setLightBars(boolean light) {
        onUi(a -> {
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(a.getWindow(), a.getWindow().getDecorView());
            c.setAppearanceLightStatusBars(light);
            c.setAppearanceLightNavigationBars(light);
        });
    }

    /** Called from Rust: a link, in the browser. */
    public static void openUrl(String url) {
        onUi(a -> {
            try {
                a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (RuntimeException e) {
                Log.w(TAG, "nothing opens a link here", e);
            }
        });
    }

    /**
     * Called from Rust: puts the downloaded update in this app's place. Android takes only one
     * signed with the same key, and asks first unless this app also installed the last one.
     */
    public static void installUpdate(String path) {
        final Context c = appContext;
        new Thread(() -> {
            try {
                PackageInstaller installer = c.getPackageManager().getPackageInstaller();
                // One not confirmed before.
                for (PackageInstaller.SessionInfo old : installer.getMySessions()) {
                    installer.abandonSession(old.getSessionId());
                }
                PackageInstaller.SessionParams params =
                        new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                params.setAppPackageName(c.getPackageName());
                if (Build.VERSION.SDK_INT >= 31) {
                    params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
                }
                int id = installer.createSession(params);
                try (PackageInstaller.Session session = installer.openSession(id)) {
                    File apk = new File(path);
                    try (InputStream in = new FileInputStream(apk);
                         OutputStream out = session.openWrite("update", 0, apk.length())) {
                        byte[] buffer = new byte[1 << 16];
                        for (int n; (n = in.read(buffer)) > 0; ) {
                            out.write(buffer, 0, n);
                        }
                        session.fsync(out);
                    }
                    // The system fills in how it went.
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT
                            | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    session.commit(PendingIntent.getBroadcast(c, id, new Intent(c, UpdateReceiver.class), flags).getIntentSender());
                }
            } catch (Exception e) {
                Log.w(TAG, "couldn't install the update", e);
                onUi(a -> Toast.makeText(a, R.string.update_failed, Toast.LENGTH_LONG).show());
            }
        }, "update").start();
    }

    /** Called from Rust: start again, for settings that are read at launch. */
    public static void restart() {
        onUi(a -> {
            a.startActivity(Intent.makeRestartActivityTask(a.getComponentName()));
            Process.killProcess(Process.myPid());
        });
    }

    /** Called from Rust: a sign-in page, until it lands on `home` with `cookie` set. */
    public static void signIn(String start, String home, String cookie) {
        onUi(a -> a.startActivity(new Intent(a, LoginActivity.class)
                .putExtra("start", start).putExtra("home", home).putExtra("cookie", cookie)));
    }

    /** Called from Rust: the system's file picker. `onPicked` always follows. */
    public static void pick(String mime, boolean several) {
        onUi(a -> {
            try {
                a.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(mime)
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, several), PICK);
            } catch (RuntimeException e) {
                Log.w(TAG, "no file picker", e);
                onPicked("");
            }
        });
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK) {
            return;
        }
        final List<Uri> uris = new ArrayList<>();
        if (result == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    uris.add(clip.getItemAt(i).getUri());
                }
            } else if (data.getData() != null) {
                uris.add(data.getData());
            }
        }
        // Songs can be big: off the main thread.
        new Thread(() -> {
            StringBuilder paths = new StringBuilder();
            File dir = new File(getCacheDir(), "picked");
            File[] old = dir.listFiles();
            if (old != null) {
                for (File f : old) {
                    f.delete();
                }
            }
            dir.mkdirs();
            for (Uri uri : uris) {
                File copy = copy(uri, dir);
                if (copy != null) {
                    paths.append(copy.getPath()).append('\n');
                }
            }
            onPicked(paths.toString());
        }, "picked").start();
    }

    private File copy(Uri uri, File dir) {
        String name = null;
        try (Cursor c = getContentResolver().query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                name = c.getString(0);
            }
        } catch (RuntimeException e) {
            Log.w(TAG, "a picked file has no name", e);
        }
        // Another app chose the name: only its last part, and nothing that ends a line.
        name = name == null ? "file" : new File(name.replaceAll("[\\r\\n]", " ")).getName();
        if (name.isEmpty() || name.equals(".") || name.equals("..")) {
            name = "file";
        }
        File to = new File(dir, name);
        for (int n = 2; to.exists(); n++) {
            to = new File(dir, n + " " + name);
        }
        try (InputStream in = getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(to)) {
            byte[] buffer = new byte[1 << 16];
            for (int n; (n = in.read(buffer)) > 0; ) {
                out.write(buffer, 0, n);
            }
            return to;
        } catch (Exception e) {
            Log.w(TAG, "couldn't read a picked file", e);
            to.delete();
            return null;
        }
    }

    /** Called from Rust: what plays now, for the notification and the lock screen. */
    public static void updateMedia(String title, String artist, String album, String art, boolean playing,
                                   long positionMs, long durationMs) {
        if (appContext == null) {
            return;
        }
        Intent i = new Intent(appContext, PlaybackService.class)
                .putExtra("title", title)
                .putExtra("artist", artist)
                .putExtra("album", album)
                .putExtra("art", art)
                .putExtra("playing", playing)
                .putExtra("position", positionMs)
                .putExtra("duration", durationMs);
        // Running already, it's told directly: Android 12 on, the background can't start one.
        if (!PlaybackService.tell(i)) {
            appContext.startForegroundService(i);
        }
    }

    /** Called from Rust: nothing plays any more. */
    public static void stopMedia() {
        if (appContext != null) {
            appContext.stopService(new Intent(appContext, PlaybackService.class));
        }
    }

    private void sendBars(WindowInsetsCompat insets) {
        Insets bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        int keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
        setInsets(bars.top, bars.left, bars.right, bars.bottom, keyboard);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // Also read from the window itself, should the listener below not be reached.
        WindowInsets root = getWindow().getDecorView().getRootWindowInsets();
        if (root != null) {
            sendBars(WindowInsetsCompat.toWindowInsetsCompat(root));
        }
    }

    @Override
    public WindowInsetsCompat onApplyWindowInsets(View v, WindowInsetsCompat insets) {
        sendBars(insets);
        return super.onApplyWindowInsets(v, insets);
    }
}
