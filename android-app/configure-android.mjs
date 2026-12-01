import fs from 'node:fs';
const base='android/app/src/main/';
for(const f of ['MainActivity.java','CalendarAuthPlugin.java','CalendarAuthActivity.java','SaveExportPlugin.java'])fs.copyFileSync(f,base+'java/de/brainhome/personal/'+f);
const manifest=base+'AndroidManifest.xml';let xml=fs.readFileSync(manifest,'utf8');if(!xml.includes('</application>'))throw Error('Manifest missing application');xml=xml.replace('</application>','<activity android:name=".CalendarAuthActivity" android:exported="false" /></application>');fs.writeFileSync(manifest,xml);
const gradle='android/app/build.gradle';fs.appendFileSync(gradle,'\ndependencies { implementation "com.google.android.gms:play-services-auth:21.3.0" }\n');

let g=fs.readFileSync(gradle,"utf8");g=g.replace(/versionCode\s+\d+/,"versionCode 55").replace(/versionName\s+["'][^"']+["']/,'versionName "5.5"');if(!g.includes("versionCode 55"))throw Error("Version code missing");fs.writeFileSync(gradle,g);
