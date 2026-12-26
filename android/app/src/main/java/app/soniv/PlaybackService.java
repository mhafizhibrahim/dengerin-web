package app.soniv;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * The media notification, lock screen controls and headset buttons, and what keeps the
 * process alive while music plays. The app (Rust) says what plays through
 * `MainActivity.updateMedia`; a press comes back through `MainActivity.onMediaCommand`.
 */
public class PlaybackService extends Service {
    private static final String CHANNEL = "playback";
    private static final int ID = 1;
    static final String ACTION_PREFIX = "app.soniv.";

    /** The one running, for `tell`. */
    private static volatile PlaybackService running;

    private final Handler main = new Handler(Looper.getMainLooper());
    private MediaSession session;
    private PowerManager.WakeLock wake;

    private String title = "", artist = "", album = "", artUrl = "";
    private Bitmap art;
    private boolean playing;
    private long positionMs, durationMs;

    private AudioManager audio;
    private AudioFocusRequest focus;
    private boolean focused;
    /** Paused for a call or the like, to go on after it. */
    private boolean resume;

    /** Headphones unplugged: not on through the speaker. */
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (playing) {
                MainActivity.command(Commands.PAUSE, 0);
            }
        }
    };

    /** Hands the running service what plays now; false when none is running. */
    static boolean tell(Intent intent) {
        final PlaybackService s = running;
        if (s == null) {
            return false;
        }
        s.main.post(() -> {
            if (running == s) {
                s.update(intent);
            } else {
                // Stopped before it got to this.
                s.startForegroundService(intent);
            }
        });
        return true;
    }

    private void onFocus(int change) {
        switch (change) {
            case AudioManager.AUDIOFOCUS_GAIN:
                if (resume) {
                    resume = false;
                    MainActivity.command(Commands.PLAY, 0);
                }
                break;
            case AudioManager.AUDIOFOCUS_LOSS:
                focused = false;
                resume = false;
                if (playing) {
                    MainActivity.command(Commands.PAUSE, 0);
                }
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                if (playing) {
                    resume = true;
                    MainActivity.command(Commands.PAUSE, 0);
                }
                break;
            default:
                // Something short to be heard over it: the system lowers it by itself.
                break;
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationChannel channel =
                new NotificationChannel(CHANNEL, getString(R.string.channel_playback), NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);

        session = new MediaSession(this, "soniv");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { MainActivity.command(Commands.PLAY, 0); }
            @Override public void onPause() { MainActivity.command(Commands.PAUSE, 0); }
            @Override public void onSkipToNext() { MainActivity.command(Commands.NEXT, 0); }
            @Override public void onSkipToPrevious() { MainActivity.command(Commands.PREVIOUS, 0); }
            @Override public void onStop() { MainActivity.command(Commands.STOP, 0); }
            @Override public void onSeekTo(long pos) { MainActivity.command(Commands.SEEK, pos); }
        });
        session.setActive(true);

        PowerManager power = getSystemService(PowerManager.class);
        wake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "soniv:playback");
        wake.setReferenceCounted(false);

        audio = getSystemService(AudioManager.class);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build())
                .setOnAudioFocusChangeListener(this::onFocus, main)
                .build();
        registerReceiver(noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        running = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            // Restarted by the system with nothing playing: nothing to show.
            stopSelf();
            return START_NOT_STICKY;
        }
        String action = intent.getAction();
        if (action != null && action.startsWith(ACTION_PREFIX)) {
            // A notification button.
            switch (action.substring(ACTION_PREFIX.length())) {
                case "PLAY_PAUSE": MainActivity.command(playing ? Commands.PAUSE : Commands.PLAY, 0); break;
                case "NEXT": MainActivity.command(Commands.NEXT, 0); break;
                case "PREVIOUS": MainActivity.command(Commands.PREVIOUS, 0); break;
                default: break;
            }
            // Shown again once the app says what changed; until then it stays as it is.
            refresh();
            return START_NOT_STICKY;
        }
        update(intent);
        return START_NOT_STICKY;
    }

    private void update(Intent intent) {
        title = nonNull(intent.getStringExtra("title"));
        artist = nonNull(intent.getStringExtra("artist"));
        album = nonNull(intent.getStringExtra("album"));
        playing = intent.getBooleanExtra("playing", false);
        positionMs = intent.getLongExtra("position", 0);
        durationMs = intent.getLongExtra("duration", 0);
        String url = nonNull(intent.getStringExtra("art"));
        if (!url.equals(artUrl)) {
            artUrl = url;
            art = null;
            fetchArt(url);
        }
        if (playing) {
            resume = false;
            if (!focused) {
                focused = audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
                if (!focused) {
                    // On a call: not over it.
                    MainActivity.command(Commands.PAUSE, 0);
                }
            }
        }
        refresh();
    }

    private static String nonNull(String s) {
        return s == null ? "" : s;
    }

    /** The cover, off the main thread; the notification is drawn again once it's in. */
    private void fetchArt(final String url) {
        if (!url.startsWith("https://")) {
            return;
        }
        new Thread(() -> {
            Bitmap bitmap = null;
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                try (InputStream in = c.getInputStream()) {
                    bitmap = BitmapFactory.decodeStream(in);
                }
            } catch (Exception ignored) {
                // No cover: the notification shows without one.
            }
            final Bitmap got = bitmap;
            main.post(() -> {
                if (got != null && url.equals(artUrl)) {
                    art = got;
                    refresh();
                }
            });
        }, "cover").start();
    }

    private PendingIntent button(String name, int code) {
        Intent i = new Intent(this, PlaybackService.class).setAction(ACTION_PREFIX + name);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification.Action action(int icon, int label, String name, int code) {
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), getString(label), button(name, code)).build();
    }

    private void refresh() {
        session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, album)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs)
                .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art)
                .build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, positionMs, playing ? 1f : 0f)
                .build());

        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(title)
                .setContentText(artist)
                .setSubText(album.isEmpty() ? null : album)
                .setLargeIcon(art)
                .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setOngoing(playing)
                .setShowWhen(false)
                .addAction(action(R.drawable.ic_previous, R.string.previous, "PREVIOUS", 1))
                .addAction(playing
                        ? action(R.drawable.ic_pause, R.string.pause, "PLAY_PAUSE", 2)
                        : action(R.drawable.ic_play, R.string.play, "PLAY_PAUSE", 2))
                .addAction(action(R.drawable.ic_next, R.string.next, "NEXT", 3))
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(ID, b.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(ID, b.build());
        }

        // The CPU stays up while music plays with the screen off.
        if (playing && !wake.isHeld()) {
            wake.acquire(6 * 60 * 60 * 1000L);
        } else if (!playing && wake.isHeld()) {
            wake.release();
        }
    }

    /** Swiped out of the recent apps: that stops it. */
    @Override
    public void onTaskRemoved(Intent root) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = null;
        unregisterReceiver(noisy);
        audio.abandonAudioFocusRequest(focus);
        if (wake != null && wake.isHeld()) {
            wake.release();
        }
        if (session != null) {
            session.release();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
