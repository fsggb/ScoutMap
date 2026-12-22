package fr.fsggb.scoutmap;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONObject;

/**
 * Les fichiers de ScoutMap gardés dans l'appareil : ceux livrés avec l'application, puis ceux des mises à jour téléchargées.
 * Une mise à jour est rangée à côté, vérifiée, et ne sert qu'au lancement suivant (ou dès que l'application passe en arrière-plan).
 */
final class Site {
    static final String BASE = "https://fsggb.github.io/ScoutMap/";
    private final Context ctx;
    private final SharedPreferences prefs;
    private volatile File dossier;   // null : fichiers livrés avec l'application
    private volatile long date;

    Site(Context c) { ctx = c.getApplicationContext(); prefs = ctx.getSharedPreferences("site", Context.MODE_PRIVATE); choisir(); }

    private File racine() { return new File(ctx.getFilesDir(), "site"); }

    /** Prend la version la plus récente présente dans l'appareil et efface les autres. */
    synchronized void choisir() {
        dossier = null; date = 0;
        try (InputStream in = ctx.getAssets().open("site/version.json")) { date = new JSONObject(texte(in)).getLong("date"); } catch (Exception e) { Log.w("ScoutMap", "version livrée illisible", e); }
        String nom = prefs.getString("dossier", null);
        if (nom != null) {
            File d = new File(racine(), nom);
            try (InputStream in = new FileInputStream(new File(d, "version.json"))) {
                long t = new JSONObject(texte(in)).getLong("date");
                if (t > date && new File(d, "index.html").isFile()) { dossier = d; date = t; }
            } catch (Exception e) { Log.w("ScoutMap", "mise à jour illisible : on garde la version livrée"); }
        }
        File[] l = racine().listFiles();
        if (l != null) for (File f : l) if (!f.equals(dossier)) effacer(f);
    }

    /** Ouvre un fichier du site (chemin relatif) ; null s'il n'est pas dans l'appareil. */
    InputStream ouvrir(String chemin) {
        if (chemin.isEmpty()) chemin = "index.html";
        if (chemin.contains("..") || chemin.startsWith("/") || chemin.startsWith("appli/")) return null;
        try { return dossier != null ? new FileInputStream(new File(dossier, chemin)) : ctx.getAssets().open("site/" + chemin); }
        catch (IOException e) { return null; }
    }

    interface Suite { void nouvelle(); void application(File apk); }

    /** Regarde s'il existe une version plus récente et la prépare. À appeler hors du fil d'affichage. */
    void mettreAJour(Suite suite) {
        File zip = new File(ctx.getCacheDir(), "site.zip"), tmp = new File(racine(), "encours");
        try {
            JSONObject j; try (InputStream in = lire(BASE + "appli/site.json?t=" + System.currentTimeMillis())) { j = new JSONObject(texte(in)); }
            int noyau = j.optInt("noyau", 0);
            if (noyau > BuildConfig.NOYAU) {   // la partie Android a changé : on prépare l'application complète
                File apk = new File(ctx.getCacheDir(), "maj-" + noyau + ".apk"), part = new File(ctx.getCacheDir(), "maj.part");
                if (!apk.isFile()) {
                    try (InputStream in = lire(BASE + "ScoutMap.apk?v=" + noyau); OutputStream out = new FileOutputStream(part)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n); }
                    android.content.pm.PackageInfo i = ctx.getPackageManager().getPackageArchiveInfo(part.getPath(), 0);
                    if (i == null || !ctx.getPackageName().equals(i.packageName) || i.versionCode < BuildConfig.VERSION_CODE || !part.renameTo(apk)) { part.delete(); throw new IOException("application incomplète"); }
                }
                suite.application(apk);
            }
            String build = j.getString("build");
            if (!build.matches("[0-9a-f]{6,40}") || j.getLong("date") <= date || build.equals(prefs.getString("dossier", ""))) return;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = lire(BASE + "appli/site.zip?v=" + build); OutputStream out = new FileOutputStream(zip)) {
                byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) { md.update(b, 0, n); out.write(b, 0, n); }
            }
            StringBuilder h = new StringBuilder(); for (byte x : md.digest()) h.append(String.format("%02x", x));
            if (!h.toString().equals(j.getString("sha256"))) throw new IOException("fichier incomplet");
            effacer(tmp); extraire(zip, tmp);
            if (!new File(tmp, "index.html").isFile() || !new File(tmp, "version.json").isFile()) throw new IOException("contenu incomplet");
            File d = new File(racine(), build); effacer(d);
            if (!tmp.renameTo(d)) throw new IOException("rangement impossible");
            prefs.edit().putString("dossier", build).commit();
            suite.nouvelle();
        } catch (Exception e) { Log.i("ScoutMap", "pas de mise à jour : " + e); effacer(tmp); }
        finally { zip.delete(); }
    }

    private static InputStream lire(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setUseCaches(false);
        if (c.getResponseCode() != 200) { c.disconnect(); throw new IOException("HTTP " + c.getResponseCode()); }
        return c.getInputStream();
    }

    static void extraire(File zip, File vers) throws IOException {
        String base = vers.getCanonicalPath() + File.separator;
        try (ZipInputStream z = new ZipInputStream(new BufferedInputStream(new FileInputStream(zip)))) {
            ZipEntry e; byte[] b = new byte[65536];
            while ((e = z.getNextEntry()) != null) {
                File f = new File(vers, e.getName());
                if (!(f.getCanonicalPath() + File.separator).startsWith(base)) throw new IOException("chemin refusé");
                if (e.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs();
                try (OutputStream o = new FileOutputStream(f)) { int n; while ((n = z.read(b)) > 0) o.write(b, 0, n); }
            }
        }
    }

    static String texte(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        return new String(o.toByteArray(), StandardCharsets.UTF_8);
    }

    private static void effacer(File f) { File[] l = f.listFiles(); if (l != null) for (File x : l) effacer(x); f.delete(); }
}
