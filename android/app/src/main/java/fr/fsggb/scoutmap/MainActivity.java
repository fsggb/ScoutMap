package fr.fsggb.scoutmap;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Notification;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.*;
import android.print.*;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.*;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/** ScoutMap pour Android : une vue web plein écran, servie par les fichiers gardés dans l'appareil (Site), et un pont (assets/pont.js). */
public class MainActivity extends Activity {
    private static final String ORIGINE = "https://fsggb.github.io", HOTE = "fsggb.github.io", DOSSIER = "/ScoutMap/";
    private static final String CANAL = "scoutmap";
    private static final int CHOIX_FICHIER = 1;

    WebView web;
    private Site site;
    private FrameLayout cadre;
    private JavaScriptReplyProxy page;                 // la page affichée, pour lui parler
    private final List<String> aDire = new ArrayList<>();
    private static final ExecutorService fond = Executors.newSingleThreadExecutor();   // partagé : une mise à jour en cours survit à la fermeture de l'écran
    private final Handler plusTard = new Handler(Looper.getMainLooper());
    private ValueCallback<Uri[]> choix;
    private int veilles = 0, compte = 100;
    private long derniereVerif = 0;
    private final Map<Integer, Runnable> demandes = new HashMap<>();
    private final Map<Integer, Uri> recus = new java.util.concurrent.ConcurrentHashMap<>();
    private final Map<Integer, Fichier> fichiers = new HashMap<>();
    private View pleinEcran; private WebChromeClient.CustomViewCallback finPleinEcran;

    private static final class Fichier { String nom, mime, lieu; Uri uri; OutputStream sortie; }

    @Override protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        site = new Site(this);
        androidx.core.content.ContextCompat.registerReceiver(this, reponseMaj, new android.content.IntentFilter(Maj.REPONSE), androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED);
        cadre = new FrameLayout(this); cadre.setBackgroundColor(0xFF000761); setContentView(cadre);
        // la page s'arrête aux barres du téléphone et au clavier
        ViewCompat.setOnApplyWindowInsetsListener(cadre, (v, w) -> {
            Insets i = pleinEcran != null ? Insets.NONE : w.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsetsCompat.CONSUMED;
        });
        NotificationChannel c = new NotificationChannel(CANAL, "Messages et appels", NotificationManager.IMPORTANCE_HIGH);
        c.enableVibration(true); getSystemService(NotificationManager.class).createNotificationChannel(c);
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        // le service hors connexion de la page passe aussi par les fichiers de l'appareil
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { return repondre(r); }
        });
        creerVue(adresse(getIntent()));
        recevoir(getIntent());
    }

    private void creerVue(String url) {
        web = new WebView(this); web.setBackgroundColor(0xFF000761);
        cadre.addView(web, new FrameLayout.LayoutParams(-1, -1));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setDatabaseEnabled(true); s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); s.setSupportMultipleWindows(true); s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100);
        s.setSupportZoom(false); s.setBuiltInZoomControls(false);
        s.setUserAgentString(s.getUserAgentString() + " ScoutMapAndroid/" + BuildConfig.VERSION_NAME);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            Set<String> chezNous = Collections.singleton(ORIGINE);
            WebViewCompat.addWebMessageListener(web, "PontAndroid", chezNous, (v, m, o, principal, reponse) -> { if (principal) message(m.getData(), reponse); });
            try (InputStream in = getAssets().open("pont.js")) { WebViewCompat.addDocumentStartJavaScript(web, Site.texte(in), chezNous); } catch (IOException e) { throw new IllegalStateException(e); }
        } else Toast.makeText(this, "Mettez à jour « Android System WebView » pour profiter de tout ScoutMap.", Toast.LENGTH_LONG).show();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return repondre(r); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return r.isForMainFrame() && dehors(r.getUrl()); }
            @Override public void onPageStarted(WebView v, String u, android.graphics.Bitmap b) { page = null; veilles = 0; ecran(); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {   // mémoire pleine : on rouvre, le travail est enregistré au fur et à mesure
                cadre.removeView(v); v.destroy(); creerVue(Site.BASE + "?source=app"); return true;
            }
        });
        web.setWebChromeClient(new Chrome());
        web.loadUrl(url);
    }

    /** Fichiers de ScoutMap : pris dans l'appareil, sans attendre le réseau. */
    private WebResourceResponse repondre(WebResourceRequest r) {
        Uri u = r.getUrl(); String p = u.getPath();
        if (!"GET".equals(r.getMethod()) || !HOTE.equals(u.getHost()) || p == null || !p.startsWith(DOSSIER)) return null;
        String chemin = p.substring(DOSSIER.length());
        if (chemin.startsWith("_recu/")) {
            try { InputStream f = getContentResolver().openInputStream(recus.get(Integer.parseInt(chemin.substring(6)))); return new WebResourceResponse("application/octet-stream", null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), f); }
            catch (Exception e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Introuvable", null, new ByteArrayInputStream(new byte[0])); }
        }
        InputStream in = site.ouvrir(chemin);
        if (in == null) return null;
        String ext = chemin.isEmpty() ? "html" : chemin.substring(chemin.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT), t;
        switch (ext) {
            case "html": t = "text/html"; break; case "js": t = "text/javascript"; break; case "css": t = "text/css"; break;
            case "json": t = "application/json"; break; case "webmanifest": t = "application/manifest+json"; break; case "md": t = "text/markdown"; break;
            case "svg": t = "image/svg+xml"; break; case "png": t = "image/png"; break; case "jpg": case "jpeg": t = "image/jpeg"; break; case "webp": t = "image/webp"; break;
            case "woff2": t = "font/woff2"; break; case "woff": t = "font/woff"; break; case "ttf": t = "font/ttf"; break; case "wasm": t = "application/wasm"; break;
            default: t = "application/octet-stream";
        }
        Map<String, String> h = new HashMap<>(); h.put("Cache-Control", "no-cache"); h.put("Access-Control-Allow-Origin", ORIGINE);
        return new WebResourceResponse(t, t.startsWith("text/") || t.contains("json") || t.contains("svg") ? "utf-8" : null, 200, "OK", h, in);
    }

    /** Un lien qui sort de ScoutMap s'ouvre dans le navigateur (ou le téléphone, le courriel…). */
    private boolean dehors(Uri u) {
        if ("https".equals(u.getScheme()) && HOTE.equals(u.getHost()) && u.getPath() != null && (u.getPath().startsWith("/ScoutMap") || u.getPath().startsWith("/ScoutHub") || u.getPath().startsWith("/intranet"))) return false;
        if ("blob".equals(u.getScheme()) || "about".equals(u.getScheme()) || "javascript".equals(u.getScheme())) return false;
        lancer(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); return true;
    }
    private void lancer(Intent i) { try { startActivity(i); } catch (ActivityNotFoundException | SecurityException e) { Toast.makeText(this, "Aucune application pour ouvrir ce lien.", Toast.LENGTH_SHORT).show(); } }

    private String adresse(Intent i) {
        Uri u = i == null ? null : i.getData();
        return u != null && "https".equals(u.getScheme()) && HOTE.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/ScoutMap") ? u.toString() : Site.BASE + "?source=app";
    }
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i); setIntent(i);
        if (i.hasExtra("tag")) { dire(json("evenement", "notifClic", "tag", i.getStringExtra("tag"))); return; }
        if (i.getData() != null && "https".equals(i.getData().getScheme())) web.loadUrl(adresse(i)); else recevoir(i);
    }

    /** Fichier GPX, KML, PDF… ouvert avec ScoutMap ou partagé vers elle. */
    private void recevoir(Intent i) {
        if (i == null) return;
        Uri u = Intent.ACTION_SEND.equals(i.getAction()) ? i.getParcelableExtra(Intent.EXTRA_STREAM) : i.getData();
        if (u == null || !"content".equals(u.getScheme())) return;
        String nom = "fichier.gpx", mime = getContentResolver().getType(u);
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) nom = c.getString(0); } catch (Exception e) { /* nom par défaut */ }
        recus.put(++compte, u);   // la page le lira à cette adresse, morceau par morceau (voir repondre)
        dire(json("evenement", "fichier", "nom", nom, "mime", mime == null ? "" : mime, "adresse", Site.BASE + "_recu/" + compte));
    }

    // ---------- Pont avec la page ----------
    static String json(Object... kv) { JSONObject j = new JSONObject(); try { for (int i = 0; i < kv.length; i += 2) j.put((String) kv[i], kv[i + 1]); } catch (org.json.JSONException e) { throw new IllegalArgumentException(e); } return j.toString(); }
    private void dire(String m) { if (isDestroyed()) return; if (page != null) page.postMessage(m); else aDire.add(m); }

    private void message(String texte, JavaScriptReplyProxy r) {
        page = r; for (String m : aDire) r.postMessage(m); aDire.clear();
        int id = 0;
        try {
            JSONObject m = new JSONObject(texte); id = m.getInt("id"); final int n = id;
            switch (m.getString("type")) {
                case "ouvrirFichier": repondre(r, n, ouvrirFichier(m.getString("nom"), m.optString("mime"))); break;
                case "morceau": { Fichier f = fichiers.get(m.getInt("fichier")); byte[] b = Base64.decode(m.getString("contenu"), Base64.DEFAULT);
                    fond.execute(() -> { try { f.sortie.write(b); runOnUiThread(() -> repondre(r, n, true)); } catch (IOException e) { runOnUiThread(() -> refuser(r, n, "mémoire du téléphone pleine ?")); } }); break; }
                case "fermerFichier": { Fichier f = fichiers.remove(m.getInt("fichier")); f.sortie.close();
                    if (Build.VERSION.SDK_INT >= 29) { ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.IS_PENDING, 0); getContentResolver().update(f.uri, v, null, null); }
                    repondre(r, n, new JSONObject(json("uri", f.uri.toString(), "mime", f.mime, "nom", f.nom, "lieu", f.lieu))); break; }
                case "partagerFichier": { Uri u = Uri.parse(m.getString("uri")); if (!"content".equals(u.getScheme())) throw new IOException("refusé");
                    Intent i = new Intent(Intent.ACTION_SEND).setType(m.getString("mime")).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri("", u));
                    lancer(Intent.createChooser(i, null)); repondre(r, n, true); break; }
                case "partager": lancer(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, m.optString("titre")).putExtra(Intent.EXTRA_TEXT, m.getString("texte")), null)); repondre(r, n, true); break;
                case "copier": getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("ScoutMap", m.getString("texte"))); repondre(r, n, true); break;
                case "veille": veilles = Math.max(0, veilles + (m.getBoolean("allume") ? 1 : -1)); ecran(); repondre(r, n, true); break;
                case "imprimer": imprimer(m, r, n); break;
                case "etatNotifs": repondre(r, n, notifsPermises() ? "granted" : "default"); break;
                case "autoriserNotifs": if (Build.VERSION.SDK_INT >= 33) demander(() -> repondre(r, n, notifsPermises() ? "granted" : "denied"), Manifest.permission.POST_NOTIFICATIONS); else repondre(r, n, notifsPermises() ? "granted" : "denied"); break;
                case "notifier": notifier(m); repondre(r, n, true); break;
                case "fermerNotif": getSystemService(NotificationManager.class).cancel(m.getString("tag"), 1); repondre(r, n, true); break;
                case "installer": if (apk != null) installer(); repondre(r, n, true); break;
                default: refuser(r, n, "demande inconnue");
            }
        } catch (Exception e) { refuser(r, id, String.valueOf(e.getMessage())); }
    }
    private void repondre(JavaScriptReplyProxy r, int id, Object v) { if (!isDestroyed()) r.postMessage(json("id", id, "valeur", v)); }
    private void refuser(JavaScriptReplyProxy r, int id, String m) { if (!isDestroyed()) r.postMessage(json("id", id, "erreur", m)); }
    private void ecran() { if (veilles > 0) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); }

    private int ouvrirFichier(String nom, String mime) throws IOException {
        Fichier f = new Fichier(); f.nom = nom.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "-"); f.mime = mime.isEmpty() ? "application/octet-stream" : mime;
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues(); v.put(MediaStore.MediaColumns.DISPLAY_NAME, f.nom); v.put(MediaStore.MediaColumns.MIME_TYPE, f.mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/ScoutMap"); v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            f.uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); if (f.uri == null) throw new IOException("dossier indisponible");
            f.sortie = getContentResolver().openOutputStream(f.uri); f.lieu = "Téléchargements › ScoutMap";
        } else {   // Android 8 et 9 : dossier de l'application, à partager ensuite
            File d = new File(getExternalFilesDir(null), "ScoutMap"); d.mkdirs(); File x = new File(d, f.nom);
            f.sortie = new FileOutputStream(x); f.uri = FileProvider.getUriForFile(this, "fr.fsggb.scoutmap.fichiers", x); f.lieu = "ScoutMap";
        }
        fichiers.put(++compte, f); return compte;
    }

    private void imprimer(JSONObject m, JavaScriptReplyProxy r, int id) {
        PrintDocumentAdapter a = web.createPrintDocumentAdapter(m.optString("titre", "ScoutMap"));
        PrintAttributes.MediaSize t;
        switch (m.optString("papier")) { case "A0": t = PrintAttributes.MediaSize.ISO_A0; break; case "A1": t = PrintAttributes.MediaSize.ISO_A1; break; case "A2": t = PrintAttributes.MediaSize.ISO_A2; break; case "A3": t = PrintAttributes.MediaSize.ISO_A3; break; case "A5": t = PrintAttributes.MediaSize.ISO_A5; break; default: t = PrintAttributes.MediaSize.ISO_A4; }
        PrintAttributes.Builder b = new PrintAttributes.Builder().setMediaSize(m.optBoolean("paysage") ? t.asLandscape() : t.asPortrait());
        if (m.optBoolean("bord")) b.setMinMargins(PrintAttributes.Margins.NO_MARGINS);
        getSystemService(PrintManager.class).print(m.optString("titre", "ScoutMap"), new PrintDocumentAdapter() {
            @Override public void onStart() { a.onStart(); }
            @Override public void onLayout(PrintAttributes o, PrintAttributes n, CancellationSignal c, LayoutResultCallback k, Bundle x) { a.onLayout(o, n, c, k, x); }
            @Override public void onWrite(PageRange[] p, ParcelFileDescriptor d, CancellationSignal c, WriteResultCallback k) { a.onWrite(p, d, c, k); }
            @Override public void onFinish() { a.onFinish(); repondre(r, id, true); }   // la fenêtre d'impression est fermée
        }, b.build());
    }

    private boolean notifsPermises() { return getSystemService(NotificationManager.class).areNotificationsEnabled(); }
    private void notifier(JSONObject m) throws Exception {
        String tag = m.getString("tag");
        PendingIntent p = PendingIntent.getActivity(this, tag.hashCode(), new Intent(this, MainActivity.class).putExtra("tag", tag).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        getSystemService(NotificationManager.class).notify(tag, 1, new Notification.Builder(this, CANAL).setSmallIcon(R.drawable.notif).setColor(0xFF000761).setContentTitle(m.getString("titre")).setContentText(m.getString("texte")).setAutoCancel(true).setContentIntent(p).build());
    }

    // ---------- Autorisations ----------
    private boolean a(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
    private void demander(Runnable apres, String... p) {
        boolean tout = true; for (String x : p) tout &= a(x);
        if (tout) { apres.run(); return; }
        int n = ++compte; demandes.put(n, apres); requestPermissions(p, n);
    }
    @Override public void onRequestPermissionsResult(int n, String[] p, int[] r) { Runnable x = demandes.remove(n); if (x != null) x.run(); }

    private final class Chrome extends WebChromeClient {
        @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback k) {
            if (!o.startsWith(ORIGINE)) { k.invoke(o, false, false); return; }
            demander(() -> k.invoke(o, a(Manifest.permission.ACCESS_COARSE_LOCATION), false), Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        @Override public void onPermissionRequest(PermissionRequest q) {
            List<String> p = new ArrayList<>(), ok = new ArrayList<>();
            if (HOTE.equals(q.getOrigin().getHost())) for (String x : q.getResources()) { if (x.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) p.add(Manifest.permission.RECORD_AUDIO); if (x.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) p.add(Manifest.permission.CAMERA); }
            if (p.isEmpty()) { q.deny(); return; }
            demander(() -> {
                for (String x : q.getResources()) if ((x.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE) && a(Manifest.permission.RECORD_AUDIO)) || (x.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE) && a(Manifest.permission.CAMERA))) ok.add(x);
                if (ok.isEmpty()) q.deny(); else q.grant(ok.toArray(new String[0]));
            }, p.toArray(new String[0]));
        }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> k, FileChooserParams f) {
            if (choix != null) choix.onReceiveValue(null);
            choix = k; boolean types = f.getAcceptTypes().length > 0; for (String t : f.getAcceptTypes()) types &= t.contains("/");
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(types && f.getAcceptTypes().length == 1 ? f.getAcceptTypes()[0] : "*/*");
            if (types && f.getAcceptTypes().length > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, f.getAcceptTypes());
            if (f.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { startActivityForResult(i, CHOIX_FICHIER); } catch (ActivityNotFoundException e) { choix = null; return false; }
            return true;
        }
        @Override public boolean onCreateWindow(WebView v, boolean dialogue, boolean geste, Message m) {   // target=_blank, window.open
            WebView t = new WebView(MainActivity.this);
            t.setWebViewClient(new WebViewClient() { @Override public boolean shouldOverrideUrlLoading(WebView x, WebResourceRequest r) { Uri u = r.getUrl(); if (!dehors(u) && "https".equals(u.getScheme())) web.loadUrl(u.toString()); x.post(x::destroy); return true; } });
            ((WebView.WebViewTransport) m.obj).setWebView(t); m.sendToTarget(); return true;
        }
        @Override public void onShowCustomView(View v, CustomViewCallback k) {
            pleinEcran = v; finPleinEcran = k; web.setVisibility(View.GONE); cadre.addView(v, new FrameLayout.LayoutParams(-1, -1));
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY); cadre.requestApplyInsets();
        }
        @Override public void onHideCustomView() {
            if (pleinEcran == null) return; cadre.removeView(pleinEcran); pleinEcran = null; web.setVisibility(View.VISIBLE);
            getWindow().getDecorView().setSystemUiVisibility(0); cadre.requestApplyInsets(); finPleinEcran.onCustomViewHidden();
        }
    }
    @Override protected void onActivityResult(int n, int r, Intent d) {
        if (n != CHOIX_FICHIER || choix == null) return;
        Uri[] l = null;
        if (r == RESULT_OK && d != null) { if (d.getClipData() != null) { l = new Uri[d.getClipData().getItemCount()]; for (int i = 0; i < l.length; i++) l[i] = d.getClipData().getItemAt(i).getUri(); } else if (d.getData() != null) l = new Uri[]{d.getData()}; }
        choix.onReceiveValue(l); choix = null;
    }

    // ---------- Vie de l'application ----------
    /** Retour : ferme ce qui est ouvert (menu, fenêtre, panneau), revient à l'accueil, puis quitte. La page répond true si elle a fermé quelque chose. */
    @Override public void onBackPressed() {
        if (pleinEcran != null) { ((WebChromeClient) new Chrome()).onHideCustomView(); return; }
        web.evaluateJavascript("!!(window.SM&&SM.navCloseTop&&SM.navCloseTop())", x -> { if (!"true".equals(x)) moveTaskToBack(true); });
    }
    @Override protected void onResume() {
        super.onResume(); web.onResume();
        if (accord) proposer();
        if (SystemClock.elapsedRealtime() - derniereVerif > 3600_000L || derniereVerif == 0) {   // au lancement, puis toutes les heures au plus
            derniereVerif = SystemClock.elapsedRealtime();
            plusTard.postDelayed(() -> fond.execute(() -> site.mettreAJour(new Site.Suite() {
                public void nouvelle() { siteNouveau = true; }
                public void application(File f) { apk = f; if (!Maj.SEULE) runOnUiThread(() -> proposer()); }
            })), 8000);
        }
    }
    @Override protected void onStart() { super.onStart(); visible = true; }

    // ---------- Mise à jour toute seule ----------
    volatile boolean siteNouveau; private volatile File apk; private boolean visible, accord;
    /** Quelques secondes après avoir quitté l'application, et seulement si rien n'est en cours (partage, appel, position suivie, saisie…). */
    private void actualiser() {
        if (visible || isDestroyed() || veilles > 0 || (apk == null && !siteNouveau)) return;
        web.evaluateJavascript("!!(window.SM&&SM.occupe&&SM.occupe())", x -> {
            if (visible || isDestroyed() || "true".equals(x)) return;
            if (apk != null && Maj.SEULE && !accord) installer();
            else if (siteNouveau) { siteNouveau = false; site.choisir(); web.loadUrl(Site.BASE + "?source=app"); }
        });
    }
    private void installer() { File f = apk; fond.execute(() -> { try { Maj.installer(this, f); } catch (Exception e) { android.util.Log.w("ScoutMap", "mise à jour impossible", e); f.delete(); } }); }
    private void proposer() { accord = false; dire(json("evenement", "application")); }
    private final android.content.BroadcastReceiver reponseMaj = new android.content.BroadcastReceiver() {
        @Override public void onReceive(android.content.Context c, Intent i) {
            int s = i.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, 1);
            if (s == android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION) {   // Android veut l'accord de la personne
                if (visible) lancer(((Intent) i.getParcelableExtra(Intent.EXTRA_INTENT)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); else accord = true;
            } else android.util.Log.i("ScoutMap", "mise à jour : " + s + " " + i.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE));
        }
    };
    // On n'arrête pas la page en arrière-plan : le partage de position et les appels en cours continuent tant qu'Android le permet.
    @Override protected void onStop() { super.onStop(); visible = false; CookieManager.getInstance().flush(); plusTard.postDelayed(this::actualiser, 15000); }
    @Override protected void onDestroy() { unregisterReceiver(reponseMaj); cadre.removeAllViews(); plusTard.removeCallbacksAndMessages(null); page = null; web.destroy(); super.onDestroy(); }
}
