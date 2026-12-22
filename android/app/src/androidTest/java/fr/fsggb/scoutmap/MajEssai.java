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
        Maj.installer(c, new File(c.getPackageCodePath())); Thread.sleep(40000);
    }
}
