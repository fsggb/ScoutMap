package fr.fsggb.scoutmap;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.File;
import org.junit.Test;
import org.junit.runner.RunWith;

/** L'application se remplace elle-même, sans aucune question. Android l'arrête alors : c'est scripts/essai-android.sh qui constate le résultat. */
@RunWith(AndroidJUnit4.class)
public class MajEssai {
    @Test public void remplacer() throws Exception {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        androidx.core.content.ContextCompat.registerReceiver(c, new android.content.BroadcastReceiver() {
            @Override public void onReceive(Context x, android.content.Intent i) { android.util.Log.i("ESSAI", "réponse d'Android : " + i.getIntExtra("android.content.pm.extra.STATUS", -99) + " " + i.getStringExtra("android.content.pm.extra.STATUS_MESSAGE")); }
        }, new android.content.IntentFilter(Maj.REPONSE), androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED);
        Maj.installer(c, new File(c.getPackageCodePath())); Thread.sleep(25000);
    }
}
