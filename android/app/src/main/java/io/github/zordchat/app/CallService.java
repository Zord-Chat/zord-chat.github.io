package io.github.zordchat.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;

import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.graphics.drawable.IconCompat;

import com.google.androidbrowserhelper.trusted.DelegationService;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Shows the site's notifications as the app's own. A call becomes a real incoming call: it rings
 * with Zord's tune, sits on top like any phone call, and fills the screen when the phone is locked.
 */
public class CallService extends DelegationService {
    static final long RING_MS = 45_000;
    private static final String CHANNEL = "calls";
    private static final long[] BUZZ = {0, 500, 200, 500, 1200};
    private static final Pattern CALL = Pattern.compile("call-([0-9a-fA-F-]{36})");
    private static String ringing;
    private static long since;

    @Override
    public boolean onNotifyNotificationWithChannel(String tag, int id, Notification web, String channelName) {
        Matcher m = CALL.matcher(tag == null ? "" : tag);
        if (!m.find()) return super.onNotifyNotificationWithChannel(tag, id, web, channelName);
        if (!rings(web)) { // missed, or settled elsewhere
            stop(this, tag, id);
            return super.onNotifyNotificationWithChannel(tag, id, web, channelName);
        }
        if (!onAreNotificationsEnabled(channelName)) return false;
        // The site repeats a call for browsers that cannot ring; here it already does.
        if (tag.equals(ringing) && SystemClock.elapsedRealtime() - since < RING_MS) return true;
        ring(tag, id, m.group(1), web);
        return true;
    }

    @Override
    public void onCancelNotification(String tag, int id) {
        if (tag != null && tag.equals(ringing)) stop(this, tag, id);
        super.onCancelNotification(tag, id);
    }

    private void ring(String tag, int id, String call, Notification web) {
        CharSequence title = web.extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence text = web.extras.getCharSequence(Notification.EXTRA_TEXT);
        String name = title == null || title.length() == 0 ? getString(R.string.app_name) : title.toString();
        boolean video = text != null && (text.toString().contains("فيديو") || text.toString().toLowerCase().contains("video"));
        PendingIntent decline = web.actions[1].actionIntent;
        Bitmap face = picture(web.getLargeIcon());

        Intent screen = new Intent(this, CallActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                .putExtra("tag", tag).putExtra("id", id).putExtra("call", call).putExtra("name", name)
                .putExtra("text", text == null ? "" : text.toString()).putExtra("video", video).putExtra("decline", decline).putExtra("face", face);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(this, 1, screen, flags);
        PendingIntent answer = PendingIntent.getActivity(this, 2, new Intent(screen).putExtra("answer", true), flags);

        channel();
        Person.Builder who = new Person.Builder().setName(name).setImportant(true);
        if (face != null) who.setIcon(IconCompat.createWithBitmap(face));
        Notification n = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(name).setContentText(text)
                .setLargeIcon(face)
                .setColor(getColor(R.color.zord)).setColorized(true)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true).setAutoCancel(false).setTimeoutAfter(RING_MS)
                .setSound(tune(), AudioManager.STREAM_RING).setVibrate(BUZZ)
                .setContentIntent(open).setFullScreenIntent(open, true)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(who.build(), decline, answer).setIsVideo(video))
                .build();
        n.flags |= Notification.FLAG_INSISTENT; // keep ringing until it is settled
        ringing = tag;
        since = SystemClock.elapsedRealtime();
        getSystemService(NotificationManager.class).notify(tag, id, n);
    }

    /** Only a ringing call carries the site's two buttons, Answer then Decline. */
    private static boolean rings(Notification web) {
        if (web.actions == null || web.actions.length < 2) return false;
        String first = String.valueOf(web.actions[0].title);
        return first.equals("رد") || first.equals("Answer");
    }

    /** The call is settled: silence, and the full screen leaves too. */
    static void stop(Context context, String tag, int id) {
        ringing = null;
        CallActivity.close(tag);
        context.getSystemService(NotificationManager.class).cancel(tag, id);
    }

    /** By name: the phone remembers this address, and numbers change between versions. */
    private Uri tune() { return Uri.parse("android.resource://" + getPackageName() + "/raw/" + getResources().getResourceEntryName(R.raw.zord_ring)); }

    private void channel() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel c = new NotificationChannel(CHANNEL, getString(R.string.calls), NotificationManager.IMPORTANCE_HIGH);
        c.setSound(tune(), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        c.enableVibration(true);
        c.setVibrationPattern(BUZZ);
        c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        getSystemService(NotificationManager.class).createNotificationChannel(c);
    }

    private Bitmap picture(Icon icon) {
        Drawable d = icon == null ? null : icon.loadDrawable(this);
        Bitmap b = d instanceof BitmapDrawable ? ((BitmapDrawable) d).getBitmap() : null;
        // Small enough to travel with the intent.
        return b == null ? null : Bitmap.createScaledBitmap(b.copy(Bitmap.Config.ARGB_8888, false), 192, 192, true);
    }
}
