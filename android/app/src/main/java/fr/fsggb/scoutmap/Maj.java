package fr.fsggb.scoutmap;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Remplace l'application par une version plus récente. Depuis Android 12, une application qui se met à jour elle-même n'a rien à demander ;
 * avant, Android affiche sa fenêtre « Mettre à jour ». Android refuse de lui-même tout fichier qui n'a pas la même signature.
 */
final class Maj {
    static final String REPONSE = "fr.fsggb.scoutmap.MAJ";
    static final boolean SEULE = Build.VERSION.SDK_INT >= 31;

    static void installer(Context c, File apk) throws IOException {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo s : pi.getMySessions()) try { pi.abandonSession(s.getSessionId()); } catch (SecurityException e) { /* déjà close */ }
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName()); p.setSize(apk.length());
        if (SEULE) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int n = pi.createSession(p);
        try (PackageInstaller.Session s = pi.openSession(n)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("scoutmap", 0, apk.length())) {
                byte[] b = new byte[65536]; int k; while ((k = in.read(b)) > 0) out.write(b, 0, k); s.fsync(out);
            }
            s.commit(PendingIntent.getBroadcast(c, n, new Intent(REPONSE).setPackage(c.getPackageName()), PendingIntent.FLAG_UPDATE_CURRENT | (SEULE ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
        }
    }
}
