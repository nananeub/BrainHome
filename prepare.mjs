import fs from 'node:fs';
fs.mkdirSync('www',{recursive:true});
for(const f of ['index.html','app.js','study.js','icon-192.png','icon-512.png']) fs.copyFileSync('../'+f,'www/'+f);
let html=fs.readFileSync('www/index.html','utf8');
html=html.replace(/<link rel="manifest"[^>]*>/,'').replace(/<script src="\.\/firebase-config\.js[^>]*><\/script>/,'').replace(/<script type="module" src="\.\/cloud\.js"><\/script>/,'').replace(/<script>if \('serviceWorker'[\s\S]*?<\/script>/,'');
html=html.replace('</head>','<style>#v1CloudLoginBox,#v1CloudSetupBox{display:none!important}</style></head>').replace('</body>','<script src="./native.js"></script></body>');
fs.writeFileSync('www/index.html',html);
let js=fs.readFileSync('www/app.js','utf8');
js=js.replace('function googleBar(){const connected=googleReady();','function googleBar(){return `<details class="bh39-settings"><summary>Kalender-Verbindung</summary><p>Google-Kalender ist in der Android-Testversion deaktiviert.</p><button type="button" class="btn" data-bh37-ics>⇩ ICS-Export</button></details>`;}\nfunction googleBarWebUnused(){const connected=googleReady();');
fs.writeFileSync('www/app.js',js);
fs.copyFileSync('native.js','www/native.js');

fs.copyFileSync('node_modules/fflate/umd/index.js','www/fflate.js');
fs.copyFileSync('backup52.js','www/backup52.js');
html=fs.readFileSync('www/index.html','utf8').replace('</body>','<script src="./fflate.js"></script><script src="./backup52.js"></script></body>');
fs.writeFileSync('www/index.html',html);
