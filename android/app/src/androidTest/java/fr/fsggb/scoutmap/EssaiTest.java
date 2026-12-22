package fr.fsggb.scoutmap;

import static org.junit.Assert.*;
import android.app.UiAutomation;
import android.content.*;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.util.Log;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.*;
import java.util.concurrent.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.junit.runners.MethodSorters;

/** Essai de l'application dans un vrai Android (scripts/essai-android.sh) : premier démarrage sans réseau, puis avec. */
@RunWith(AndroidJUnit4.class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
public class EssaiTest {
    private static MainActivity app;
    private static final UiAutomation ui = InstrumentationRegistry.getInstrumentation().getUiAutomation();
    private static final Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();

    private static String shell(String c) throws IOException { try (InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(ui.executeShellCommand(c))) { return Site.texte(in); } }
    private static void reseau(boolean oui) throws Exception { shell("cmd connectivity airplane-mode " + (oui ? "disable" : "enable")); Thread.sleep(oui ? 8000 : 3000); }
    private static String js(String s) throws Exception {
        CompletableFuture<String> f = new CompletableFuture<>();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> app.web.evaluateJavascript("(function(){try{return String(" + s + ")}catch(e){return 'ERREUR '+e}})()", f::complete));
        String r = f.get(30, TimeUnit.SECONDS); return new org.json.JSONArray("[" + r + "]").getString(0);
    }
    private static void attendre(String quoi, String s, int secondes) throws Exception {
        String r = ""; for (int i = 0; i < secondes * 2; i++) { r = js(s); if ("true".equals(r)) return; Thread.sleep(500); }
        photo("echec"); fail(quoi + " : " + r);
    }
    private static void photo(String nom) throws Exception {
        Bitmap b = ui.takeScreenshot(); File d = ctx.getExternalFilesDir("essai");
        try (OutputStream o = new FileOutputStream(new File(d, nom + ".png"))) { b.compress(Bitmap.CompressFormat.PNG, 90, o); }
    }
    private static void ouvrir(Intent i) { i.setClass(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); app = (MainActivity) InstrumentationRegistry.getInstrumentation().startActivitySync(i); }

    private static final String PRETE = "!!(window.SM&&SM.map&&SM.openFiles&&SM.transfert&&window.SCOUTMAP_ANDROID&&document.readyState==='complete')";
    @Rule public org.junit.rules.TestName essai = new org.junit.rules.TestName();
    /** L'outil d'essai ferme l'application après chaque étape : on la rouvre. */
    @Before public void rouvrir() throws Exception { if (essai.getMethodName().startsWith("a_")) return; ouvrir(new Intent(Intent.ACTION_MAIN)); attendre("réouverture", PRETE, 60); }

    @Test public void a_premierDemarrageSansReseau() throws Exception {
        reseau(false); long t = SystemClock.elapsedRealtime(); ouvrir(new Intent(Intent.ACTION_MAIN));
        attendre("démarrage sans réseau", PRETE, 60);
        Log.i("ESSAI", "prête sans réseau en " + (SystemClock.elapsedRealtime() - t) + " ms, " + js("navigator.userAgent"));
        assertEquals("false", js("navigator.onLine")); Thread.sleep(3000); photo("1-sans-reseau");
    }
    @Test public void b_carteEnLigneEtRelief() throws Exception {
        reseau(true); attendre("retour du réseau", "navigator.onLine", 40);
        assertEquals("1", js("(SM.openOffline(),document.getElementById('off-pop').hidden=true,SM.closePanel(),SM.map.setView([45.3,5.77],13),1)"));
        attendre("fond de carte", "[].some.call(document.querySelectorAll('.leaflet-tile-loaded'),function(i){return i.naturalWidth>1})", 60);
        Thread.sleep(4000); photo("2-carte");
        assertEquals("webgl2", "true", js("!!document.createElement('canvas').getContext('webgl2')"));
        js("[].filter.call(document.querySelectorAll('button'),function(b){return b.textContent.trim()==='3D'&&b.offsetParent})[0].click()"); Thread.sleep(12000); photo("2b-relief");
    }
    @Test public void c_enregistrerUnFichier() throws Exception {
        js("(function(){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['x'.repeat(2000000)],{type:'text/plain'}));a.download='essai-scoutmap.txt';a.click();return 1})()");
        long taille = 0; for (int i = 0; i < 40 && taille != 2000000; i++) { Thread.sleep(500); taille = taille("essai-scoutmap.txt"); }
        assertEquals(2000000, taille); Thread.sleep(1500); photo("3-enregistre");
    }
    private static long taille(String nom) { try (Cursor c = cherche(nom)) { return c.moveToFirst() ? c.getLong(1) : 0; } }
    private static Cursor cherche(String nom) { return ctx.getContentResolver().query(MediaStore.Downloads.EXTERNAL_CONTENT_URI, new String[]{"_id", "_size"}, "_display_name=?", new String[]{nom}, "_id DESC"); }

    @Test public void d_recupererLesCartes() throws Exception {
        js("(window.F=0,caches.open('sm-tiles-v1').then(function(c){return c.put('https://data.geopf.fr/wmts?essai',new Response(new Blob([new Uint8Array(300000)],{type:'image/jpeg'})))}).then(function(){localStorage.setItem('scoutmap.offline',JSON.stringify([{id:42,name:'Camp',b:[45,5,45.1,5.1],zmin:10,zmax:12,layers:['plan'],n:1,mb:1,t:1}]));return SM.transfert.preparer()}).then(function(){F=1}),1)");
        attendre("fichier préparé", "window.F===1", 30);
        long n = 0; for (int i = 0; i < 40 && n < 300000; i++) { Thread.sleep(500); n = taille("mes-cartes.scoutmap"); } assertTrue("taille " + n, n > 300000);
        js("(window.F=0,localStorage.removeItem('scoutmap.offline'),caches.delete('sm-tiles-v1').then(function(){F=1}),1)"); attendre("mémoire vidée", "window.F===1", 10);
        Uri u; try (Cursor c = cherche("mes-cartes.scoutmap")) { assertTrue(c.moveToFirst()); u = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, c.getLong(0)); }
        ctx.startActivity(new Intent(Intent.ACTION_VIEW, u).setClass(ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION));
        attendre("cartes récupérées", "(localStorage.getItem('scoutmap.offline')||'').indexOf('Camp')>0", 30);
        js("(window.F=0,caches.match('https://data.geopf.fr/wmts?essai').then(function(r){return r.blob()}).then(function(b){F=b.size}),1)"); attendre("tuile rendue", "window.F===300000", 10);
        photo("4-recupere");
    }
    @Test public void e_position() throws Exception {
        js("(window.F='',navigator.geolocation.getCurrentPosition(function(){F='ok'},function(e){F=e.code+e.message},{timeout:20000}),1)");
        attendre("position", "window.F==='ok'||F.charAt(0)==='3'||F.charAt(0)==='2'", 30); Log.i("ESSAI", "position : " + js("window.F"));   // un téléphone simulé peut ne pas avoir de point GPS, mais pas être refusé
    }
    @Test public void f_imprimer() throws Exception {
        js("(window.F=0,window.addEventListener('afterprint',function(){F=1}),window.print(),1)"); Thread.sleep(6000); photo("5-impression");
        assertTrue("fenêtre d'impression", shell("dumpsys activity activities").contains("com.android.printspooler/"));
        ui.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK); attendre("fin d'impression signalée à la page", "window.F===1", 20);
    }
    @Test public void g_retourNeQuittePasUneFenetre() throws Exception {
        js("SM.openOffline()"); Thread.sleep(1500); photo("6-hors-connexion"); assertEquals("true", js("!document.getElementById('off-pop').hidden"));
        ui.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_BACK); attendre("fenêtre fermée par Retour", "document.getElementById('off-pop').hidden", 10);
        assertTrue(app.hasWindowFocus());
    }
    @Test public void g_videoMp4() throws Exception {
        js("(window.F='',(async function(){var c=document.createElement('canvas');c.width=640;c.height=1280;c.getContext('2d').fillRect(0,0,9,9);var im=[],d=null,e=new VideoEncoder({error:function(x){F='refus '+x},output:function(x,m){if(m&&m.decoderConfig&&!d)d=m.decoderConfig;var u=new Uint8Array(x.byteLength);x.copyTo(u);im.push({data:u,t:x.timestamp/1000,cle:x.type==='key'})}});"
            + "e.configure({codec:'avc1.42e028',width:640,height:1280,bitrate:4e6,framerate:30,avc:{format:'avc'}});for(var i=0;i<30;i++){var f=new VideoFrame(c,{timestamp:Math.round(i*1e6/30)});e.encode(f,{keyFrame:!i});f.close()}await e.flush();"
            + "var v=document.createElement('video');v.onloadeddata=function(){F='lue '+v.videoWidth+'x'+v.videoHeight+' '+v.duration};v.onerror=function(){F='illisible '+v.error.message};v.muted=true;v.preload='auto';v.src=URL.createObjectURL(new Blob(SMMp4.fichier({w:640,h:1280,images:im,duree:1000,couleurs:d.colorSpace,avcc:new Uint8Array(d.description)}),{type:'video/mp4'}))})().catch(function(x){F='echec '+x}),1)");
        for (int i = 0; i < 40 && js("window.F").isEmpty(); i++) Thread.sleep(500);
        Log.i("ESSAI", "vidéo : " + js("window.F")); assertEquals("lue 640x1280 1", js("window.F"));
    }
    /** La version embarquée pour l'essai porte une vieille date : celle du site en ligne doit être prise. */
    @Test public void h_miseAJour() throws Exception {
        Site s = new Site(ctx); String[] v = new String[1];
        s.mettreAJour(new Site.Suite() { public void nouvelle(String x) { v[0] = x; } public void reinstaller() { } });
        String d = ctx.getSharedPreferences("site", 0).getString("dossier", null); Log.i("ESSAI", "mise à jour : " + v[0] + " " + d);
        assertNotNull("mise à jour prise en ligne", d);
        Site neuf = new Site(ctx); try (InputStream in = neuf.ouvrir("version.json")) { assertTrue(Site.texte(in).contains(d)); }
        js("(window.PontAndroid.postMessage(JSON.stringify({type:'relancer',id:999999})),1)"); Thread.sleep(4000);
        attendre("redémarrage sur la nouvelle version", "!!(window.SM&&SM.openFiles)&&SM.build===" + "'" + d + "'", 40); photo("7-mise-a-jour");
    }
}
