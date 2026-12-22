/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  X, 
  Smartphone, 
  Code, 
  Globe, 
  Terminal, 
  Copy, 
  Check, 
  Download, 
  ExternalLink, 
  Layers, 
  FileText,
  Shield,
  FolderArchive
} from 'lucide-react';

interface ApkCompilerGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ApkCompilerGuideModal: React.FC<ApkCompilerGuideModalProps> = ({ isOpen, onClose }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const capacitorCommands = `npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "Scorpion Yeraltı" "com.scorpion.georadar" --web-dir dist
npm run build
npx cap add android
npx cap sync
npx cap open android`;

  const manifestCode = `{
  "name": "Scorpion Yeraltı Görüntüleme & Jeofizik",
  "short_name": "Scorpion GPR",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#060a12",
  "theme_color": "#00e5a3",
  "orientation": "portrait-primary",
  "icons": [
    {
      "src": "/icon-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any maskable"
    }
  ]
}`;

  const androidManifestTemplate = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.scorpion.georadar">

    <!-- Scorpion Jeofizik & Arazide Canlı Tarama İzinleri -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.HIGH_SAMPLING_RATE_SENSORS" />
    <uses-permission android:name="android.permission.BODY_SENSORS" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="Scorpion Yeraltı Görüntüleme"
        android:theme="@style/AppTheme"
        android:hardwareAccelerated="true">
        <activity
            android:name=".MainActivity"
            android:screenOrientation="portrait"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm overflow-y-auto font-data">
      <div className="relative w-full max-w-4xl bg-[#090e18] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-6">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0c1322] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-950 border border-emerald-500/80 flex items-center justify-center text-emerald-400">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="font-tech text-white font-bold text-base tracking-wide flex items-center gap-2">
                <span>ANDROİD APK OLUŞTURMA &amp; PROGRAM DERLEME REHBERİ</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-950 border border-emerald-600 text-emerald-300 font-mono">
                  RESMİ KILAVUZ
                </span>
              </div>
              <div className="text-slate-400 text-xs">
                Scorpion Yeraltı Görüntüleme yazılımını telefonunuza bağımsız Android APK olarak derleyin
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 space-y-6 max-h-[78vh] overflow-y-auto text-xs text-slate-300">
          {/* Method 1: No-code Online APK Builder Sites */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-emerald-400 font-tech font-bold text-sm tracking-wide uppercase">
              <Globe className="w-4 h-4" />
              1. Online Kodsuz APK Oluşturma Siteleri (En Hızlı Yöntem)
            </div>
            <p className="text-slate-400 leading-relaxed">
              Herhangi bir program yüklemeden bu uygulamanın yayın URL'sini doğrudan Android APK veya Google Play AAB paketine dönüştürebilirsiniz:
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Site 1 */}
              <div className="p-3.5 rounded-xl border border-slate-800 bg-[#070b13] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-tech font-bold text-white text-sm">PWABuilder</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">ÖNERİLEN</span>
                  </div>
                  <div className="text-[11px] text-slate-400">Microsoft &amp; Google ortak açık kaynaklı TWA WebAPK derleyicisi.</div>
                </div>
                <a
                  href="https://www.pwabuilder.com"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 py-1.5 px-3 rounded bg-emerald-950 hover:bg-emerald-900 border border-emerald-600 text-emerald-300 font-semibold text-center flex items-center justify-center gap-1.5"
                >
                  <span>PWABuilder'a Git</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Site 2 */}
              <div className="p-3.5 rounded-xl border border-slate-800 bg-[#070b13] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-tech font-bold text-white text-sm">WebToApp.design</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800">KOLAY</span>
                  </div>
                  <div className="text-[11px] text-slate-400">URL'yi girip doğrudan indirilebilir .APK üreten online derleme motoru.</div>
                </div>
                <a
                  href="https://www.webtoapp.design"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 py-1.5 px-3 rounded bg-cyan-950 hover:bg-cyan-900 border border-cyan-600 text-cyan-300 font-semibold text-center flex items-center justify-center gap-1.5"
                >
                  <span>WebToApp'a Git</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Site 3 */}
              <div className="p-3.5 rounded-xl border border-slate-800 bg-[#070b13] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-tech font-bold text-white text-sm">AppsGeyser</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-950 text-amber-400 border border-amber-800">ÜCRETSİZ</span>
                  </div>
                  <div className="text-[11px] text-slate-400">Web uygulamalarını QR kodla telefona yüklenen APK'ya çevirir.</div>
                </div>
                <a
                  href="https://appsgeyser.com"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 py-1.5 px-3 rounded bg-amber-950 hover:bg-amber-900 border border-amber-600 text-amber-300 font-semibold text-center flex items-center justify-center gap-1.5"
                >
                  <span>AppsGeyser'a Git</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* Method 2: Android Studio + Capacitor CLI */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-cyan-400 font-tech font-bold text-sm tracking-wide uppercase">
              <Terminal className="w-4 h-4" />
              2. Android Studio &amp; Capacitor CLI ile Profesyonel APK Derleme
            </div>
            <p className="text-slate-400 leading-relaxed">
              Telefonun dahili donanımına, manyetometresine ve GPS antenine en yüksek hızda ve internet gerektirmeden çevrimdışı erişmek için terminalde şu komutları sırasıyla çalıştırın:
            </p>

            <div className="relative rounded-xl bg-black border border-slate-800 p-3 font-mono text-emerald-400 text-xs">
              <pre className="overflow-x-auto">{capacitorCommands}</pre>
              <button
                onClick={() => handleCopy(capacitorCommands, 'capacitor')}
                className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] flex items-center gap-1.5 transition-colors"
              >
                {copiedKey === 'capacitor' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'capacitor' ? 'Kopyalandı!' : 'Komutları Kopyala'}</span>
              </button>
            </div>

            <div className="p-3 rounded-lg bg-[#070b13] border border-slate-800/80 text-[11px] text-slate-300">
              <strong className="text-white">Android Studio İçinde APK Çıkarma:</strong>
              <ol className="list-decimal list-inside space-y-1 mt-1 text-slate-400">
                <li>Android Studio açıldığında üst menüden <code>Build</code> sekmesine tıklayın.</li>
                <li><code>Build Bundle(s) / APK(s)</code> seçeneğinin üzerine gelin ve <code>Build APK(s)</code>'ye tıklayın.</li>
                <li>Derleme tamamlandığında sağ alt köşede <strong>"locate"</strong> bildirimi çıkacaktır. Tıklayarak <code>app-debug.apk</code> dosyanızı alın.</li>
              </ol>
            </div>
          </div>

          {/* Method 3: AndroidManifest.xml Ready Template */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-amber-400 font-tech font-bold text-sm tracking-wide uppercase">
              <Code className="w-4 h-4" />
              3. AndroidManifest.xml Sensör İzinleri Şablonu
            </div>
            <p className="text-slate-400 leading-relaxed">
              Android cihazda arazide manyetometre ve GPS ile 50 metre derinlik taraması yapabilmek için uygulamanın <code>AndroidManifest.xml</code> dosyasına eklenmesi gereken izinler:
            </p>

            <div className="relative rounded-xl bg-black border border-slate-800 p-3 font-mono text-cyan-300 text-[11px]">
              <pre className="overflow-x-auto">{androidManifestTemplate}</pre>
              <button
                onClick={() => handleCopy(androidManifestTemplate, 'manifest')}
                className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] flex items-center gap-1.5 transition-colors"
              >
                {copiedKey === 'manifest' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === 'manifest' ? 'Kopyalandı!' : 'XML Kopyala'}</span>
              </button>
            </div>
          </div>

          {/* Sideloading / Installation Steps on Android Phone */}
          <div className="p-4 rounded-xl border border-slate-800 bg-[#070b13] space-y-2">
            <div className="font-tech text-white font-bold text-sm flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" />
              APK Dosyasını Telefona Kopyalama ve Yükleme (Sideloading):
            </div>
            <ul className="list-disc list-inside space-y-1 text-slate-400 text-[11px]">
              <li>Oluşturduğunuz <code>.apk</code> dosyasını USB kablosu, Bluetooth, WhatsApp veya Google Drive ile Android telefonunuza gönderin.</li>
              <li>Telefonda <strong>Dosyalarım (Files)</strong> uygulamasından APK dosyasına dokunun.</li>
              <li>Eğer ilk kez yüklüyorsanız Android güvenlik uyarısı çıkacaktır: <strong>"Ayarlar -&gt; Bu kaynaktan izin ver (Bilinmeyen kaynaklar)"</strong> seçeneğini aktif edin.</li>
              <li><strong>"Yükle (Install)"</strong> butonuna basarak Scorpion Yeraltı Görüntüleme uygulamasını ana ekranınıza simge olarak kurun!</li>
            </ul>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-[#0c1322] flex items-center justify-between">
          <div className="text-[11px] text-slate-400">
            Scorpion Yeraltı Jeofizik &amp; Uydu GPR Motoru v2026.4
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors"
          >
            Anladım, Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
