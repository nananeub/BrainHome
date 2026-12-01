import fs from 'node:fs';
import {build} from 'esbuild';
fs.mkdirSync('www',{recursive:true});
for(const f of ['index.html','app.js','study.js','icon-192.png','icon-512.png','firebase-config.js']) fs.copyFileSync('../'+f,'www/'+f);
let html=fs.readFileSync('www/index.html','utf8');
html=html.replace(/<link rel="manifest"[^>]*>/,'').replace(/<script src="\.\/firebase-config\.js[^>]*><\/script>/,'').replace(/<script type="module" src="\.\/cloud\.js"><\/script>/,'').replace(/<script>if \('serviceWorker'[\s\S]*?<\/script>/,'');
html=html.replace(/<style>\s*#v1CloudLoginBox,#v1CloudSetupBox\{display:none!important\}\s*<\/style>/g,'').replace('</head>','</head>').replace('</body>','<script src="./native.js"></script></body>');
fs.writeFileSync('www/index.html',html);
let js=fs.readFileSync('www/app.js','utf8');
const oldConnect="try{if(!window.google?.accounts?.oauth2){await loadGIS();";
if(!js.includes(oldConnect)) throw new Error('Calendar connect hook missing');
js=js.replace(oldConnect,`try{const response=await window.Capacitor.Plugins.CalendarAuth.authorize();accessToken=response.access_token;tokenExpiry=Date.now()+3450000;fetchedMonth='';googleFailures=0;googleRetryAfter=0;googleError='';googleStatus='Verbunden';render();await loadGoogleMonth(true);return;if(!window.google?.accounts?.oauth2){await loadGIS();`);
js=js.replace("let clientId='';try{clientId=localStorage.getItem(CLIENT_KEY)||''}catch{}", "let clientId='android-native';");
js=js.replace('<button type="button" class="mini" data-bh38-change-client>⚙ Client-ID</button>','');
js=js.replace("if(button.hasAttribute('data-bh38-disconnect-google')){", "if(button.hasAttribute('data-bh38-disconnect-google')){");

fs.writeFileSync('www/app.js',js);
fs.copyFileSync('native.js','www/native.js');

fs.copyFileSync('node_modules/fflate/umd/index.js','www/fflate.js');
fs.copyFileSync('backup52.js','www/backup52.js');
html=fs.readFileSync('www/index.html','utf8').replace('</body>','<script src="./fflate.js"></script><script src="./backup52.js"></script></body>');
fs.writeFileSync('www/index.html',html);

await build({entryPoints:['cloud53.js'],bundle:true,format:'esm',target:'es2022',outfile:'www/cloud53.js'});
html=fs.readFileSync('www/index.html','utf8').replace('</body>','<script src="./firebase-config.js"></script><script type="module" src="./cloud53.js" onerror="document.getElementById(\'v1CloudState\').textContent=\'Cloud-Modul konnte nicht geladen werden\'"></script></body>');
fs.writeFileSync('www/index.html',html);

html=fs.readFileSync("www/index.html","utf8");
html=html.replace(/(<strong id="v1CloudState">)[^<]*/, "$1Cloud wird geladen …").replace(/(<h2[^>]*>[^<]*Private Cloud-Sicherung)/, "$1 · 5.4");
fs.writeFileSync("www/index.html",html);

if (!html.includes("Private Cloud-Sicherung · 5.4") || !html.includes("./cloud53.js")) throw new Error("Cloud UI missing from Android build");
