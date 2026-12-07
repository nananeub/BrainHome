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

// 5.6: remove gift reminders from home, retain all records.
function change(from,to){if(!js.includes(from))throw Error('5.6 hook missing: '+from.slice(0,80));js=js.replace(from,to);}
change("const urgentGifts=allNodesOfKind('gift').filter(n=>!n.done&&normalizePriority(n.priority)==='sofort');", "const urgentGifts=[];");
change("   cell('🎁 Geschenke',birthdays.map(giftRow).join(''),'gifts'),", "");
change('Häkchen = Geschenk noch offen und auf der Startseite anzeigen.','Geschenke bleiben in Beziehungen.');
change(' auf Startseite anzeigen',' als offen markieren');
change('const checked=!!n.giftPinned&&!n.done;', 'const checked=!n.done;');
change('gift.giftPinned=!gift.giftPinned;\n   if(gift.giftPinned)gift.done=false;', 'gift.done=!gift.done;gift.giftPinned=false;');
change('delete target.privateSection;', "if(['Aktivitäten','Bastelideen','Erziehung'].includes(name))target.privateSection=true;else delete target.privateSection;");
change("const panels=div.querySelectorAll('details[data-panel=\"gifts\"],details[data-panel=\"songs\"]');", `const panels=[...div.querySelectorAll('details[data-panel="gifts"],details[data-panel="songs"]')];
   for(const n of data.nodes.filter(n=>n.parent===rel.id&&isCategory(n)&&['Aktivitäten','Bastelideen','Erziehung'].includes(n.name))){
     const key='custom:'+n.id;
     const holder=document.createElement('div');
     holder.innerHTML=foldPanel(key,esc(n.name),'<div class="custom-panel-actions"><button class="btn primary" data-action="add" data-id="'+esc(n.id)+'">＋ Eintrag</button><button class="btn" data-action="edit" data-id="'+esc(n.id)+'">✎ Bearbeiten</button></div><div class="custom-panel-items outline-tree">'+orderedTreeKids(n.id).map(c=>BH09_customOutline(c,0)).join('')+'</div>');
     panels.push(holder.firstElementChild);
   }`);
change("if(data.tab==='tree' && data.active===foundationRoot()?.id)ensureFoundationFolders();", `if(data.tab==='tree' && data.active===foundationRoot()?.id)ensureFoundationFolders();
 const relation=rootRelationship();if(relation)for(const n of data.nodes)if(n.parent===relation.id&&isCategory(n)&&['Aktivitäten','Bastelideen','Erziehung'].includes(n.name))n.privateSection=true;`);
// Imports may contain older categories; classify them at render time without moving IDs.
change('const rel=rootRelationship();\n if(rel && n?.parent===rel.id', "const rel=rootRelationship();\n if(rel && n?.parent===rel.id && isCategory(n) && ['Aktivitäten','Bastelideen','Erziehung'].includes(n.name))return true;\n if(rel && n?.parent===rel.id");
// Do not remove a user-created root named Interessen on later launches.
change("removeOldInterestRoot();", "if(!data.householdSettings?.some(s=>s?.id==='knowledge-wheel-v1'))removeOldInterestRoot();");
// 5.7: always start on the dashboard, not the last tab.
js=js.replace(/function restoreRoute\(\)\{[\s\S]*?\n\}/,"function restoreRoute(){data.tab='home';}");
js=js.replace(/function routeRestore\(\) \{[\s\S]*?\n\}/,"function routeRestore(){data.tab='home';}");
change("try{const saved=JSON.parse(localStorage.getItem('brainhome-v25-last-route')||'null');if(saved?.tab==='calendar'){data.tab='calendar'}}catch{}", "data.tab='home';");
fs.writeFileSync('www/app.js',js);
fs.copyFileSync('native.js','www/native.js');
let study=fs.readFileSync('www/study.js','utf8');
const anchor='const oldRender=render;';
if(!study.includes(anchor))throw Error('Topic wheel integration hook missing');
study=study.replace("if(!b)return;e.preventDefault();e.stopImmediatePropagation();const act=b.dataset.kbAction,id=b.dataset.id;", "if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(Date.now()<suppressUntil&&b.matches('.kb28-root-main,.kb28-folder-main'))return;const act=b.dataset.kbAction,id=b.dataset.id;");
study=study.replace("save();render()}}}clearHold()},true);","save();render()}}else editFolder(d.id)}clearHold()},true);");
const rootCreate="order:subs(parent).length,createdAt:new Date().toISOString(),color})";
if(!study.includes(rootCreate))throw Error('Root creation hook missing');
study=study.replace(rootCreate,"order:subs(parent).length,createdAt:new Date().toISOString(),color,...(!parent&&wheelMode==='hobbies'?{wheelGroup:'hobbies'}:{})})");
study=study.replace("x.name==='Ablage'","x.name==='Ablage'&&(x.wheelGroup==='hobbies')===(n.wheelGroup==='hobbies')");
study=study.replace("order:subs(null).length};nodes().push(archive)","order:subs(null).length,...(n.wheelGroup==='hobbies'?{wheelGroup:'hobbies'}:{})};nodes().push(archive)");
study=study.replace("child.parent=parent;child.order=baseOrder+index;","child.parent=parent;child.order=baseOrder+index;if(parent===null&&n.wheelGroup==='hobbies')child.wheelGroup='hobbies';");
study=study.replace(anchor,()=>fs.readFileSync('topics56.js','utf8')+'\n'+anchor);
study=study.replace("← Uni</button>", "← Medizin und Wissenschaft</button>").replace("AKTIVES ERINNERN · UNI","AKTIVES ERINNERN").replace("Zurück zu Uni","Zurück zu Medizin und Wissenschaft");
fs.writeFileSync('www/study.js',study);

fs.copyFileSync('node_modules/fflate/umd/index.js','www/fflate.js');
fs.copyFileSync('backup52.js','www/backup52.js');
html=fs.readFileSync('www/index.html','utf8').replace('</body>','<script src="./fflate.js"></script><script src="./backup52.js"></script></body>');
fs.writeFileSync('www/index.html',html);

await build({entryPoints:['cloud53.js'],bundle:true,format:'esm',target:'es2022',outfile:'www/cloud53.js'});
html=fs.readFileSync('www/index.html','utf8').replace('</body>','<script src="./firebase-config.js"></script><script type="module" src="./cloud53.js" onerror="document.getElementById(\'v1CloudState\').textContent=\'Cloud-Modul konnte nicht geladen werden\'"></script></body>');
fs.writeFileSync('www/index.html',html);

html=fs.readFileSync("www/index.html","utf8");
html=html.replace(/(<strong id="v1CloudState">)[^<]*/, "$1Cloud wird geladen …").replace(/(<h2[^>]*>[^<]*Private Cloud-Sicherung)/, "$1 · 5.7");
fs.writeFileSync("www/index.html",html);

if (!html.includes("Private Cloud-Sicherung · 5.7") || !html.includes("./cloud53.js")) throw new Error("Cloud UI missing from Android build");
