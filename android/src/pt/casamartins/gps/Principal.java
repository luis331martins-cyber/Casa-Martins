package pt.casamartins.gps;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.media.AudioManager;
import android.speech.tts.TextToSpeech;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Mostra o GPS publicado no site, em ecrã inteiro. As novidades do site chegam sem instalar outra vez. */
public class Principal extends Activity {
  static final String SITIO = "luis331martins-cyber.github.io";
  static final String ENDERECO = "https://" + SITIO + "/Casa-Martins/gps/";
  static final int MINIMO = 87; // versão do Chrome/WebView de que o mapa precisa
  /* O WebView não tem voz: liga a da página à do Android. E esconde o botão "Instalar". */
  static final String PONTE = "(function(){if(!window.speechSynthesis){"
      + "window.SpeechSynthesisUtterance=function(t){this.text=t};"
      + "window.speechSynthesis={getVoices:function(){return JSON.parse(AndroidVoz.vozes())},cancel:function(){AndroidVoz.calar()},speak:function(u){AndroidVoz.falar(String(u.text),u.voice?u.voice.name:'',u.rate||1)}}}"
      + "if(document.head&&!document.getElementById('apk')){var s=document.createElement('style');s.id='apk';s.textContent='#instalar{display:none!important}';document.head.appendChild(s)}})()";

  WebView pagina;
  TextToSpeech voz;
  volatile boolean vozPronta;
  volatile String porDizer;
  volatile int nrFrase;
  final AudioManager.OnAudioFocusChangeListener foco = new AudioManager.OnAudioFocusChangeListener() { @Override public void onAudioFocusChange(int f) { } };
  final android.os.Handler relogio = new android.os.Handler(android.os.Looper.getMainLooper());
  final Runnable largar = new Runnable() { @Override public void run() { baixarMusica(false); } };
  GeolocationPermissions.Callback pedido;
  String origem;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    voz = new TextToSpeech(getApplicationContext(), new TextToSpeech.OnInitListener() {
      @Override public void onInit(int estado) { if (estado == TextToSpeech.SUCCESS) prepararVoz(); }
    });
    try { pagina = new WebView(this); }
    catch (RuntimeException e) { Toast.makeText(this, "Falta o \"Android System WebView\" neste aparelho.", Toast.LENGTH_LONG).show(); finish(); return; }
    setContentView(pagina);
    WebSettings s = pagina.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setGeolocationEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setTextZoom(100);
    pagina.addJavascriptInterface(new Voz(), "AndroidVoz");
    pagina.setWebChromeClient(new WebChromeClient() {
      @Override public void onGeolocationPermissionsShowPrompt(String o, GeolocationPermissions.Callback c) { localizacao(o, c); }
    });
    pagina.setWebViewClient(new WebViewClient() {
      @Override public void onPageStarted(WebView v, String u, android.graphics.Bitmap i) { v.evaluateJavascript(PONTE, null); }
      @Override public void onPageFinished(WebView v, String u) { v.evaluateJavascript(PONTE, null); }
      @SuppressWarnings("deprecation") // esta versão existe em todos os Androids a partir do 5
      @Override public boolean shouldOverrideUrlLoading(WebView v, String u) { return abrirFora(u); }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) aviso("Sem ligação à internet", "Liga o rádio à internet e tenta outra vez.");
      }
    });
    int versao = versaoChrome(s.getUserAgentString());
    if (versao > 0 && versao < MINIMO)
      aviso("É preciso atualizar", "Este aparelho tem o motor da internet na versão " + versao + " e o mapa precisa da " + MINIMO + ". Atualiza o \"Android System WebView\" e o Chrome na Play Store.");
    else pagina.loadUrl(ENDERECO);
  }

  static int versaoChrome(String ua) {
    Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(ua == null ? "" : ua);
    return m.find() ? Integer.parseInt(m.group(1)) : 0;
  }

  void aviso(String titulo, String texto) {
    pagina.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='font:20px sans-serif;background:#1b2420;color:#eef3ef;padding:8vh 8vw'><h1 style='font-size:28px'>"
        + titulo + "</h1><p>" + texto + "</p><p><a style='color:#7fd0a6;font-size:24px' href='" + ENDERECO + "'>Tentar outra vez</a></p>", "text/html", "utf-8", null);
  }

  /** Sítios que têm de abrir na app instalada, nunca na página deles. */
  static String app(String sitio) {
    if ("waze.com".equals(sitio)) return "com.waze";
    if ("www.google.com".equals(sitio)) return "com.google.android.apps.maps";
    if ("open.spotify.com".equals(sitio)) return "com.spotify.music";
    if ("music.apple.com".equals(sitio)) return "com.apple.android.music";
    if ("music.youtube.com".equals(sitio)) return "com.google.android.apps.youtube.music";
    return null;
  }

  /** O GPS abre aqui dentro; Waze, Google Maps e música abrem na sua app; o resto no browser. */
  boolean abrirFora(String u) {
    Uri x = Uri.parse(u);
    if ("https".equals(x.getScheme()) && SITIO.equals(x.getHost())) return false;
    if ("https".equals(x.getScheme())) {
      String app = app(x.getHost());
      try { startActivity(new Intent(Intent.ACTION_VIEW, x).addCategory(Intent.CATEGORY_BROWSABLE).setPackage(app)); }
      catch (RuntimeException e) { Toast.makeText(this, app == null ? "Não há nenhuma app para abrir isto." : "Essa app não está instalada neste aparelho.", Toast.LENGTH_LONG).show(); }
    }
    return true;
  }

  boolean temLocalizacao() {
    return android.os.Build.VERSION.SDK_INT < 23
        || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
  }
  void localizacao(String o, GeolocationPermissions.Callback c) {
    if (!SITIO.equals(Uri.parse(o).getHost())) { c.invoke(o, false, false); return; }
    if (temLocalizacao()) { c.invoke(o, true, false); return; }
    origem = o; pedido = c;
    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
  }
  @Override public void onRequestPermissionsResult(int n, String[] p, int[] r) {
    if (pedido != null) { pedido.invoke(origem, temLocalizacao(), false); pedido = null; }
  }

  /* Pede ao Android para baixar a música das outras apps enquanto se fala, e devolve-lhe o som no fim */
  @SuppressWarnings("deprecation") // funciona em todos os Androids a partir do 5
  void baixarMusica(boolean sim) {
    AudioManager a = (AudioManager) getSystemService(AUDIO_SERVICE);
    if (a == null) return;
    relogio.removeCallbacks(largar);
    if (sim) {
      a.requestAudioFocus(foco, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
      relogio.postDelayed(largar, 20000); // se o fim da frase nunca chegar, a música não fica baixa
    } else a.abandonAudioFocus(foco);
  }
  @SuppressWarnings("deprecation")
  void falarJa(String t) {
    String n = "f" + (++nrFrase);
    baixarMusica(true);
    if (voz.speak(t, TextToSpeech.QUEUE_FLUSH, null, n) != TextToSpeech.SUCCESS) baixarMusica(false);
  }
  void acabou(String n) { if (("f" + nrFrase).equals(n)) baixarMusica(false); } // a frase cortada por outra não conta

  void prepararVoz() {
    voz.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
      @Override public void onStart(String n) { }
      @Override public void onDone(String n) { acabou(n); }
      @Override public void onError(String n) { acabou(n); }
    });
    int r = voz.setLanguage(new Locale("pt", "PT"));
    if (r < 0) r = voz.setLanguage(new Locale("pt"));
    if (r < 0) { Toast.makeText(this, "Falta a voz em português: Definições, Conversão de texto em voz.", Toast.LENGTH_LONG).show(); return; }
    vozPronta = true;
    String t = porDizer; porDizer = null;
    if (t != null) falarJa(t);
  }
  class Voz {
    /* as vozes em português que funcionam sem internet: [{name, lang}] */
    @JavascriptInterface public String vozes() {
      org.json.JSONArray l = new org.json.JSONArray();
      if (vozPronta) try {
        java.util.TreeMap<String, String> m = new java.util.TreeMap<String, String>();
        for (android.speech.tts.Voice v : voz.getVoices())
          if (("pt".equals(v.getLocale().getLanguage()) || "por".equals(v.getLocale().getLanguage())) && !v.isNetworkConnectionRequired() && !v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))
            m.put(v.getName(), v.getLocale().getCountry().startsWith("BR") ? "pt-BR" : "pt-PT");
        for (java.util.Map.Entry<String, String> e : m.entrySet()) l.put(new org.json.JSONObject().put("name", e.getKey()).put("lang", e.getValue()));
      } catch (Exception e) { return "[]"; } // há motores de voz que não sabem dizer as vozes que têm
      return l.toString();
    }
    @JavascriptInterface public void falar(String t, String nome, float ritmo) {
      if (vozPronta) try {
        voz.setSpeechRate(Math.max(.5f, Math.min(2f, ritmo)));
        if (nome.length() > 0 && (voz.getVoice() == null || !nome.equals(voz.getVoice().getName())))
          for (android.speech.tts.Voice v : voz.getVoices()) if (nome.equals(v.getName())) { voz.setVoice(v); break; }
      } catch (Exception e) { /* fala com a voz que estiver */ }
      dizer(t);
    }
    @JavascriptInterface public void dizer(String t) { if (vozPronta) falarJa(t); else porDizer = t; }
    @JavascriptInterface public void calar() { porDizer = null; if (vozPronta) voz.stop(); baixarMusica(false); }
    /* para as vozes gravadas, que tocam na página */
    @JavascriptInterface public void baixar(boolean sim) { baixarMusica(sim); }
  }

  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() { moveTaskToBack(true); } // a viagem continua ao voltar
  @Override protected void onDestroy() {
    baixarMusica(false);
    if (voz != null) voz.shutdown();
    if (pagina != null) pagina.destroy();
    super.onDestroy();
  }
}
