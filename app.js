/* BrainHome 1.0 — local-first UX, safe backups, undo and inbox. */
(() => {
'use strict';
const V1_UNDO_KEY='brainhome-v10-undo';
const V1_PAYLOAD_FIELDS=['nodes','songs','shopping','routines','routineGroups','finances','privateOrder','trash','completionLog','knowledgeNodes','knowledgeDocuments','taskEvents','vouchers','trainingTypes','trainingLog','mealSchedule','sportGoals','cleanRooms','cleanHistory','householdSettings','calendarPreparations'];
const v1NewId=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():('id-'+Date.now()+'-'+Math.random().toString(36).slice(2));
const v1CleanObject=o=>{const result={version:10};for(const key of V1_PAYLOAD_FIELDS)result[key]=Array.isArray(o?.[key])?JSON.parse(JSON.stringify(o[key])):[];result.taxAllowance=Number.isFinite(o?.taxAllowance)?o.taxAllowance:null;return result};
const v1Json=o=>JSON.stringify(v1CleanObject(o));
const v1Html=s=>esc(s);
let v1Undo=[],v1Redo=[],v1Last=v1Json(data),v1SuppressHistory=false,v1ActiveSearch='';
try {const saved=JSON.parse(localStorage.getItem(V1_UNDO_KEY)||'{}');if(Array.isArray(saved.undo))v1Undo=saved.undo.slice(-18);if(Array.isArray(saved.redo))v1Redo=saved.redo.slice(-18)}catch{}
function v1SaveUndo(){
  try{
    v1Undo=v1Undo.slice(-18);v1Redo=v1Redo.slice(-18);
    let serialized=JSON.stringify({undo:v1Undo,redo:v1Redo});
    // Reserve localStorage capacity for the *real* BrainHome data, not history.
    while(serialized.length>650000&&(v1Undo.length||v1Redo.length)){
      if(v1Undo.length)v1Undo.shift();else v1Redo.shift();
      serialized=JSON.stringify({undo:v1Undo,redo:v1Redo});
    }
    localStorage.setItem(V1_UNDO_KEY,serialized);
  }catch{try{localStorage.removeItem(V1_UNDO_KEY)}catch{}}
}
function v1RemovalBatch(prev,next){
 const removed=[];
 for(const field of ['nodes','shopping','routines','routineGroups','finances']){
   const ids=new Set((next[field]||[]).map(v=>v.id));for(const record of prev[field]||[])if(!ids.has(record.id))removed.push({field,record});
 }
 // Songs have no IDs: retain any disappeared occurrences.
 const remaining=[...(next.songs||[])];for(const song of prev.songs||[]){const i=remaining.indexOf(song);if(i<0)removed.push({field:'songs',record:song});else remaining.splice(i,1)}
 return removed;
}
const v1OldSave=save;
save=function(){
 const next=v1Json(data),before=v1Last;
 if(next!==before){
   const prevObj=JSON.parse(before),nextObj=JSON.parse(next);
   if(!v1SuppressHistory){
     v1Undo.push(before);v1Undo=v1Undo.slice(-18);v1Redo=[];
     // The undo/redo arrows retain recent changes; no additional trash is created.
   }
   v1Last=next;v1SaveUndo();
   queueMicrotask(()=>window.BHCloud?.markDirty?.());
 }
 v1OldSave();
 // Verify the actual persistent copy. Otherwise a full browser store can make
 // newly entered ideas appear saved until the next restart.
 try{
   if(localStorage.getItem('brainhome-v02')!==JSON.stringify(data))throw new Error('Lokaler Speicher hat den neuen Stand nicht übernommen.');
   document.getElementById('bh33SaveWarning')?.remove();
 }catch(err){
   let box=document.getElementById('bh33SaveWarning');
   if(!box){
     box=document.createElement('div');box.id='bh33SaveWarning';
     box.style.cssText='position:fixed;top:8px;left:8px;right:8px;z-index:2147483000;background:#fff0dc;border:2px solid #bb6139;color:#5e3021;border-radius:12px;padding:13px 16px;box-shadow:0 6px 35px #0003;font:600 13px/1.5 system-ui,sans-serif';
     box.innerHTML='<span>⚠ Speichern fehlgeschlagen! Bitte die App nicht schließen. Sichere jetzt alle Daten als JSON.</span> <button type="button" style="padding:7px 9px;border-radius:8px;background:#fff;border:1px solid #a35f42;color:#653824">Jetzt Rettungs-Backup herunterladen</button>';
     box.querySelector('button').onclick=()=>window.BH10?.exportBackup?.();document.body.append(box);
   }
   console.error('BrainHome: dauerhafte Speicherung fehlgeschlagen',err);
 }
};
function v1UndoAction(){if(!v1Undo.length){notice('Nichts rückgängig zu machen');return}v1Redo.push(v1Last);const snap=JSON.parse(v1Undo.pop());v1Apply(snap,{history:false,cloud:true});notice('Rückgängig gemacht')}
function v1RedoAction(){if(!v1Redo.length){notice('Nichts zum Wiederholen');return}v1Undo.push(v1Last);const snap=JSON.parse(v1Redo.pop());v1Apply(snap,{history:false,cloud:true});notice('Wiederholt')}
function v1Apply(payload,{history=true,cloud=true}={}){
 if(!Array.isArray(payload?.nodes)||!payload.nodes.every(n=>typeof n?.id==='string'&&typeof n?.name==='string'&&(typeof n.parent==='string'||n.parent===null)))throw Error('Ungültige Einträge im Backup.');
 const oldTab=data.tab,oldActive=data.active;
 if(history){v1Undo.push(v1Last);v1Undo=v1Undo.slice(-18);v1Redo=[]}
 const cleaned=v1CleanObject(payload);
 // Old backups did not contain this scalar; keep a current local setting instead of erasing it.
 if(!Object.prototype.hasOwnProperty.call(payload,'taxAllowance'))cleaned.taxAllowance=Number.isFinite(data.taxAllowance)?data.taxAllowance:null;
 data={...data,...cleaned,tab:oldTab==='trash'||oldTab==='search'?'home':oldTab,active:oldActive};
 if(data.active&&!data.nodes.some(n=>n.id===data.active))data.active=null;
 for(const root of data.nodes.filter(n=>n.parent===null))if(!root.kind)root.kind='category';
 v1Last=v1Json(data);v1SaveUndo();v1OldSave();render();
 if(cloud)window.BHCloud?.markDirty?.();
}
function v1IsMeaningfulLocal(){
 if((data.knowledgeNodes||[]).length)return true;
 if((data.shopping||[]).length||(data.routines||[]).length||(data.finances||[]).length||(data.vouchers||[]).length||(data.songs||[]).length||(data.routineGroups||[]).length||(data.trainingTypes||[]).length||(data.trainingLog||[]).length||(data.mealSchedule||[]).length)return true;
 return (data.nodes||[]).some(n=>n.userCreated||n.privateSection||(n.parent!==null&&!(['Essen','Geschenke'].includes(n.name)&&n.kind==='category'&&n.parent===privateRoot()?.id)));
}
function v1RestoreTrash(id){const batch=(data.trash||[]).find(t=>t.id===id);if(!batch)return;
 for(const {field,record} of batch.items){if(field==='songs'){data.songs.push(record);continue}if(!Array.isArray(data[field]))data[field]=[];if(data[field].some(r=>r.id===record.id))continue;data[field].push({...record})}
 // Orphaned node paths can be restored to the inbox without discarding them.
 for(const {field,record} of batch.items){if(field!=='nodes')continue;const n=get(record.id);if(n&&n.parent!=='inbox'&&n.parent!==null&&!get(n.parent))n.parent='inbox'}
 data.trash=data.trash.filter(t=>t.id!==id);save();render();notice('Aus Papierkorb wiederhergestellt');
}
function v1Download(){const content={...v1CleanObject(data),exportedAt:new Date().toISOString()};const blob=new Blob([JSON.stringify(content,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='BrainHome-Backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
$('exportBtn').onclick=v1Download;
$('importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const parsed=JSON.parse(await f.text());if(!Array.isArray(parsed.nodes))throw Error('Keine gültige BrainHome-Datei.');if(!confirm('Dieses Backup ersetzt die aktuellen Einträge. Bitte zuerst dein aktuelles Backup herunterladen. Fortfahren?'))return;v1Apply(parsed);$('backupDialog').close();notice('Backup erfolgreich geladen')}catch(err){alert('Import fehlgeschlagen: '+err.message)}finally{e.target.value=''}};

function v1InitHeader(){
 const header=document.querySelector('body > header');const oldBackup=$('backupBtn');const toolbar=document.createElement('div');toolbar.className='v1-head-actions';
 toolbar.innerHTML='<button class="v1-icon-btn" id="v1SearchBtn" title="Alle Einträge durchsuchen" aria-label="Suche">⌕</button><button class="v1-icon-btn" id="v1UndoBtn" title="Rückgängig" aria-label="Rückgängig">↶</button><button class="v1-icon-btn" id="v1RedoBtn" title="Wiederholen" aria-label="Wiederholen">↷</button><button class="btn v1-cloud-btn" id="v1CloudBtn" title="Cloud-Sicherung">☁ <span id="v1CloudDot">Offline</span></button>';
 oldBackup.parentNode.insertBefore(toolbar,oldBackup);toolbar.append(oldBackup);oldBackup.textContent='⇧ Backup';
 const nav=document.querySelector('nav.tabs'),home=document.createElement('button');home.dataset.tab='home';home.textContent='Startseite';nav.prepend(home);
 const oldInbox=nav.querySelector('[data-tab="inbox"]');if(oldInbox)oldInbox.textContent='Inbox';
 home.addEventListener('click',()=>setTab('home'));
 $('v1SearchBtn').onclick=()=>{setTab('search');document.getElementById('v1SearchInput')?.focus()};
 $('v1UndoBtn').onclick=v1UndoAction;$('v1RedoBtn').onclick=v1RedoAction;
 $('v1CloudBtn').onclick=()=>{const dlg=$('v1CloudDialog');if(!dlg)return;window.BHCloud?.refreshUI?.();dlg.showModal()};
}
function v1Date(d){if(!d)return'';const local=new Date(d+'T12:00:00');return isNaN(local)?d:local.toLocaleDateString('de-DE',{day:'2-digit',month:'short',year:'numeric'})}
function v1Home(){
 const now=localDay(),limit=new Date(now+'T12:00:00');limit.setDate(limit.getDate()+7);const in7=localDay(limit);
 // 'Sofort' for special entries is strictly opt-in; it does not follow from birthday proximity.
 const urgent=data.nodes.filter(n=>(isTask(n)||isPantry(n)&&n.pantryGroup==='In Zubereitung'&&n.prepTask===true)&&!n.done&&normalizePriority(n.priority)==='sofort').slice(0,8);
 const urgentRoutines=(data.routines||[]).filter(r=>(r.asTask===true||(r.asTask==null&&r.priority==='sofort'))&&normalizePriority(r.priority)==='sofort'&&routineDue(r));
 const urgentGifts=allNodesOfKind('gift').filter(n=>!n.done&&normalizePriority(n.priority)==='sofort');
 const due=data.nodes.filter(n=>isTask(n)&&!n.done&&normalizePriority(n.priority)!=='warten'&&n.due&&n.due<=in7).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,8);
 // Only explicitly selected, unfinished gifts appear here; birthdays outside 28 days are allowed.
 const birthdays=allNodesOfKind('gift').filter(n=>n.giftPinned===true&&!n.done&&normalizePriority(n.priority)!=='sofort').sort((a,b)=>(nextBirthdayDays(a)??999)-(nextBirthdayDays(b)??999));
 const routines=(data.routines||[]).filter(r=>routineDue(r)&&!urgentRoutines.includes(r));
 const collapsedKey='brainhome-v23-home-collapsed';
 let collapsed={sofort:true,gifts:true,routines:true};
 try{collapsed={...collapsed,...JSON.parse(localStorage.getItem(collapsedKey)||'{}')}}catch{}
 const cell=(name,body,key='')=>!body?'':key?`<details class="v1-dash-card bh23-fold" data-bh23-fold="${key}" ${collapsed[key]?'':'open'}><summary>${name}<span class="bh23-fold-count">${key==='sofort'?urgent.length+urgentRoutines.length+urgentGifts.length:key==='routines'?routines.length:birthdays.length}</span></summary><div class="bh23-fold-body">${body}</div></details>`:`<section class="v1-dash-card"><h3>${name}</h3>${body}</section>`;
 const taskLink=(n,extra='')=>`<button class="v1-dash-row" data-action="v1-node" data-id="${v1Html(n.id)}"><span>${v1Html(n.name)}<small>${v1Html(rootName(n))}${extra?' · '+v1Html(extra):''}</small></span><span aria-hidden="true">↗</span></button>`;
 const giftRow=n=>`<button class="v1-dash-row" data-action="v1-gift-open" data-id="${v1Html(n.id)}"><span>${v1Html(n.name)}<small>${n.birthday?'Geburtstag in '+nextBirthdayDays(n)+' Tagen':'Geschenk noch offen'}</small></span><span aria-hidden="true">↗</span></button>`;
 const routineRow=r=>`<div class="v1-dash-row"><span>${v1Html(r.name)}<small>Alle ${Number(r.every)||1} ${r.unit==='weeks'?'Woche(n)':r.unit==='months'?'Monat(e)':'Tag(e)'}</small></span><button class="mini" data-action="routine-done" data-id="${v1Html(r.id)}">✓ Gemacht</button></div>`;
 const routineBody=routines.map(routineRow).join('');
 const urgentBody=[...urgent.map(n=>taskLink(n)),...urgentRoutines.map(routineRow),...urgentGifts.map(giftRow)].slice(0,8).join('');
 const cards=[
   cell('🔴 Sofort',urgentBody,'sofort'),
   cell('📅 Anstehende Termine',due.map(n=>taskLink(n,v1Date(n.due))).join('')),
   cell('🎁 Geschenke',birthdays.map(giftRow).join(''),'gifts'),
   cell('🌱 Routinen',routineBody,'routines')
 ].filter(Boolean).join('');
 return `<div class="v1-home-title"><h2>Startseite</h2></div>
 <form class="v1-capture" id="v1CaptureForm"><label for="v1CaptureInput">Inbox</label><div class="v1-capture-row"><input id="v1CaptureInput" required maxlength="250" placeholder="Gedanken oder Eintrag festhalten" autocomplete="off"><button type="submit" class="btn primary">＋ Merken</button></div></form>
 ${cards?`<div class="v1-dash-grid">${cards}</div>`:''}
 <div class="v1-home-areas"><div class="v1-title-row"><h3>Lebensbereiche</h3><button class="v1-small-plus" data-action="main-add" title="Neuen Lebensbereich anlegen" aria-label="Neuen Lebensbereich anlegen">＋</button></div><div class="project-grid">${data.nodes.filter(n=>n.parent===null).map(n=>`<button class="project" data-action="project" data-id="${v1Html(n.id)}"><strong>${v1Html(n.emoji||'🌿')} ${v1Html(n.name)}</strong><small>${n.lifeArea||/^(Sport\s*(und|&|\+)\s*Essen|Lebenshaltung)$/i.test(n.name)?"Sport · Essen · Rituale":descendants(n.id).map(get).filter(x=>x&&isTask(x)&&!x.done).length+" offene Aufgaben"}</small></button>`).join('')}</div></div>`;
}
// Keep the two noisy home sections collapsed across refreshes and devices on this browser.
document.addEventListener('toggle',event=>{
 const details=event.target.closest?.('[data-bh23-fold]');if(!details)return;
 const key=details.dataset.bh23Fold;let state={};
 try{state=JSON.parse(localStorage.getItem('brainhome-v23-home-collapsed')||'{}')}catch{}
 state[key]=!details.open;
 localStorage.setItem('brainhome-v23-home-collapsed',JSON.stringify(state));
},true);
function v1SearchHTML(){return `<div class="v1-title-row"><h2>⌕ Alles durchsuchen</h2><button class="btn" data-action="v1-home">← Startseite</button></div><label class="v1-search-label" for="v1SearchInput">Suche in Aufgaben, Notizen, Kategorien, Routinen und Listen</label><input id="v1SearchInput" type="search" value="${v1Html(v1ActiveSearch)}" autocomplete="off" placeholder="Zum Beispiel Stadtführung, Leipzig, Finanzen …"><div id="v1SearchResults">${v1SearchResults()}</div>`}
function v1SearchResults(){const q=v1ActiveSearch.trim().toLocaleLowerCase('de');if(!q)return'<p class="hint">Tippe etwas ein, um deine Einträge zu finden.</p>';
 const entries=[];for(const n of data.nodes){const content=[n.name,n.notes,n.due,path(n)].join(' ').toLocaleLowerCase('de');if(content.includes(q))entries.push({label:n.name,detail:(n.parent==='inbox'?'Inbox':path(n)),action:'v1-node',id:n.id})}
 for(const [field,label,act] of [['shopping','Einkauf','shopping-edit'],['routines','Routine','routine-edit'],['finances','Finanzen','finance-edit']])for(const n of data[field]||[])if([n.name,n.notes||''].join(' ').toLocaleLowerCase('de').includes(q))entries.push({label:n.name,detail:label,action:act,id:n.id});
 for(const n of data.routineGroups||[])if(n.name.toLocaleLowerCase('de').includes(q))entries.push({label:n.name,detail:'Routinen-Untergruppe',action:'v1-panel',id:'routines'});
 for(const song of data.songs||[])if(song.toLocaleLowerCase('de').includes(q))entries.push({label:song,detail:'Lagerfeuer-Lieder',action:'v1-panel',id:'songs'});
 return `<p class="hint">${entries.length} Treffer${entries.length>100?' · die ersten 100 werden angezeigt':''}</p><div class="tasks">${entries.slice(0,100).map(n=>`<button class="v1-result" data-action="${n.action}" data-id="${v1Html(n.id)}"><strong>${v1Html(n.label)}</strong><small>${v1Html(n.detail)}</small></button>`).join('')||'<p class="hint">Keine passenden Einträge gefunden.</p>'}</div>`;
}
function v1TrashHTML(){const trash=data.trash||[];return `<div class="v1-title-row"><h2>♲ Papierkorb</h2><button class="btn" data-action="v1-home">← Startseite</button></div><p class="hint">Gelöschte Einträge lassen sich hier bis zu 30 Tage lang wiederherstellen. Einträge, die vor diesem Update gelöscht wurden, können nicht nachträglich gerettet werden.</p>${trash.length?trash.map(t=>`<div class="task"><div class="detail"><strong>${v1Html(t.label)}</strong><small>${t.items.length} Eintrag/Einträge · gelöscht am ${v1Date(t.deletedAt?.slice(0,10))}</small></div><button class="btn" data-action="v1-restore" data-id="${v1Html(t.id)}">↶ Wiederherstellen</button></div>`).join(''):'<div class="panel hint">Der Papierkorb ist leer.</div>'}`}
function v1AddFolderUI(){const app=$('app');if(data.tab==='projects'){
 const add=app.querySelector('.project-add');add?.remove();const h=app.querySelector('h2');if(h){const bar=document.createElement('div');bar.className='v1-title-row';h.parentNode.insertBefore(bar,h);bar.append(h);bar.insertAdjacentHTML('beforeend','<button class="v1-small-plus" data-action="main-add" aria-label="Hauptprojekt hinzufügen" title="Neues Hauptprojekt">＋</button>')}
 }
 if(data.tab==='tree'){
   app.querySelectorAll('.topline > [data-action="add"],.topline > .project-edit,.topline > [data-action="main-delete"]').forEach(el=>el.remove());
   const heading=app.querySelector('.topline h2');if(heading){heading.id='v1ProjectTitle';heading.setAttribute('title','Lange drücken oder rechtsklicken, um den Namen zu ändern');heading.setAttribute('tabindex','0');heading.setAttribute('role','button');heading.setAttribute('aria-label','Projektname – lange drücken zum Bearbeiten');}
 }
 if(data.tab==='inbox'){
   app.querySelector('h2')?.replaceChildren('Inbox');
 }
}
function v1PathIds(value){if(value==='inbox'||!value)return[];const chain=[];let cur=get(value),guard=0;while(cur&&guard++<50){chain.unshift(cur.id);cur=cur.parent?get(cur.parent):null}return chain}
let v1CurrentParent='inbox';
function v1UsableParent(n){if(!n)return false;const self=editId?get(editId):null;if(self&&(n.id===editId||descendants(editId).includes(n.id)))return false;return !['pantry','gift'].includes(kindOf(n))&&!isSpecialTreeNode(n)||!!n.privateSection}
function v1SetDestination(id){v1CurrentParent=id||'inbox';$('parent').value=v1CurrentParent;v1DrawPath()}
function v1DrawPath(){const div=$('v1PathPicker');if(!div)return;
 const chain=v1PathIds(v1CurrentParent),current=get(v1CurrentParent);
 const siblings=data.nodes.filter(n=>n.parent===(current?.id??null)&&v1UsableParent(n));
 const nav=`<button type="button" class="v1-breadcrumb" data-v1-path="inbox">Alle</button>${chain.map(id=>`<span>›</span><button type="button" class="v1-breadcrumb" data-v1-path="${v1Html(id)}">${v1Html(get(id)?.name||'…')}</button>`).join('')}`;
 const entries=(current?'<button type="button" class="v1-path-choice" data-v1-select="'+v1Html(current.id)+'">✓ Hier ablegen <small>'+v1Html(path(current))+'</small></button>':'<button type="button" class="v1-path-choice" data-v1-select="inbox">✓ In Inbox ablegen</button>')+siblings.map(n=>`<button type="button" class="v1-path-choice" data-v1-path="${v1Html(n.id)}">${v1Html(n.emoji||'▸')} ${v1Html(n.name)} <span>›</span></button>`).join('');
 div.innerHTML='<div class="v1-breadcrumbs">'+nav+'</div><p class="hint">Gewählter Ort: <strong>'+v1Html(current?path(current):'Inbox')+'</strong></p><div class="v1-path-level">'+entries+'</div>';
}
const v1OriginalEditor=openEditor;
openEditor=function(id,parent){v1OriginalEditor(id,parent);const select=$('parent');v1CurrentParent=select.value||'inbox';v1DrawPath()};
function v1InitPathPicker(){const field=$('parentField');field.querySelector('label').textContent='Speichern unter · Pfad auswählen';const div=document.createElement('div');div.id='v1PathPicker';field.append(div);const sel=$('parent');sel.setAttribute('aria-hidden','true');sel.tabIndex=-1;sel.style.display='none';}
function v1Render(){
 document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===data.tab||(data.tab==='tree'&&b.dataset.tab==='projects')));
 if(data.tab==='home'){$('app').innerHTML=v1Home();return}
 if(data.tab==='search'){$('app').innerHTML=v1SearchHTML();return}
 if(data.tab==='trash'){data.tab='home';$('app').innerHTML=v1Home();return}
 v1PreviousRender();v1AddFolderUI();
}
const v1PreviousRender=render;render=v1Render;
function v1InitEvents(){
 $('app').addEventListener('submit',e=>{if(e.target.id!=='v1CaptureForm')return;e.preventDefault();const name=$('v1CaptureInput').value.trim();if(!name)return;data.nodes.push({id:v1NewId(),parent:'inbox',name,kind:'list',checkable:false,done:false,priority:'',due:'',notes:'',collapsed:false});save();render();notice('In der Inbox gespeichert')});
 $('app').addEventListener('input',e=>{if(e.target.id==='v1SearchInput'){v1ActiveSearch=e.target.value;$('v1SearchResults').innerHTML=v1SearchResults()}});
 document.addEventListener('click',e=>{const pathBtn=e.target.closest('[data-v1-path]'),selectBtn=e.target.closest('[data-v1-select]');if(pathBtn){e.preventDefault();v1SetDestination(pathBtn.dataset.v1Path);return}if(selectBtn){e.preventDefault();v1SetDestination(selectBtn.dataset.v1Select);return}},true);
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;
   if(!['v1-home','v1-search','v1-node','v1-panel','v1-restore','v1-gift-open'].includes(a))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(a==='v1-home'){setTab('home');return}
   if(a==='v1-search'){setTab('search');document.getElementById('v1SearchInput')?.focus();return}
   if(a==='v1-restore'){v1RestoreTrash(id);return}
   if(a==='v1-gift-open'){panels.gifts=true;localStorage.setItem(PANEL_KEY,JSON.stringify(panels));const priv=privateRoot();if(priv)openProject(priv.id);requestAnimationFrame(()=>document.querySelector('[data-panel="gifts"]')?.scrollIntoView({behavior:'smooth',block:'start'}));return}
   if(a==='v1-panel'){panels[id]=true;localStorage.setItem(PANEL_KEY,JSON.stringify(panels));const priv=privateRoot();if(priv)openProject(priv.id);requestAnimationFrame(()=>document.querySelector(`[data-panel="${id}"]`)?.scrollIntoView({behavior:'smooth'}));return}
   const n=get(id);if(!n)return;if(n.parent==='inbox'){setTab('inbox')}else{const root=rootOf(n);if(root)openProject(root.id)}openEditor(id);
 },true);
 // Long press only applies to the main project title, not to draggable tree nodes.
 let pressTimer=null,pressOrigin=null,blockClickUntil=0;
 const cancel=()=>{if(pressTimer)clearTimeout(pressTimer);pressTimer=null;pressOrigin=null};
 $('app').addEventListener('pointerdown',e=>{const heading=e.target.closest('#v1ProjectTitle');if(!heading||e.button!==0)return;cancel();pressOrigin={x:e.clientX,y:e.clientY};pressTimer=setTimeout(()=>{pressTimer=null;blockClickUntil=Date.now()+700;editMainProject()},560)});
 window.addEventListener('pointermove',e=>{if(pressOrigin&&Math.hypot(pressOrigin.x-e.clientX,pressOrigin.y-e.clientY)>12)cancel()});
 window.addEventListener('pointerup',cancel);window.addEventListener('pointercancel',cancel);
 $('app').addEventListener('contextmenu',e=>{if(e.target.closest('#v1ProjectTitle')){e.preventDefault();cancel();editMainProject()}});
 $('app').addEventListener('keydown',e=>{if(e.target.id==='v1ProjectTitle'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();editMainProject()}});
 $('app').addEventListener('click',e=>{if(e.target.closest('#v1ProjectTitle')&&Date.now()<blockClickUntil){e.preventDefault();e.stopPropagation()}},true);
}
function v1CloudUX(){const dlg=$('v1CloudDialog');dlg.querySelector('[data-v1-close]').onclick=()=>dlg.close();$('v1CloudOfflineNote').textContent='Auch ohne Cloud bleiben deine Einträge lokal verfügbar. Lade zur Sicherheit regelmäßig ein JSON-Backup herunter.';}
window.BH10={setDestination:id=>v1SetDestination(id),exportData:()=>v1CleanObject(data),applyData:payload=>v1Apply(payload,{history:true,cloud:false}),hasLocalData:v1IsMeaningfulLocal,exportBackup:v1Download,showNotice:notice,updateCloudStatus:(text,status='offline')=>{const node=$('v1CloudDot');if(node)node.textContent=text;const badge=$('v1CloudBtn');if(badge)badge.dataset.cloud=status;},undo:v1UndoAction};
if(!Array.isArray(data.trash))data.trash=[];
// The special Privat area keeps working even if the user renames its visible title.
const v1Private=data.nodes.find(n=>n.parent===null&&(n.privateArea||n.name==='Privat'||data.nodes.some(c=>c.parent===n.id&&c.name==='Essen')&&data.nodes.some(c=>c.parent===n.id&&c.name==='Geschenke')));
if(v1Private&&!v1Private.privateArea){v1Private.privateArea=true;v1Last=v1Json(data)}
privateRoot=function(){return data.nodes.find(n=>n.parent===null&&(n.privateArea||n.name==='Privat'))};
isSpecialTreeNode=function(n){
 if(!n)return false;
 if(n.privateSection||isPantry(n)||isGift(n))return true;
 const root=privateRoot();return !!(root&&n.parent===root.id&&isCategory(n)&&['Essen','Geschenke','Essen & Einkauf'].includes(n.name));
};
v1InitHeader();v1InitPathPicker();v1InitEvents();v1CloudUX();
data.tab='home';v1OldSave();render();
})();


/* --- next BrainHome module --- */

/* BrainHome 1.1 — quiet overview, independent branches, remembered choices.
   No schema migration. The existing Firebase setup and node identifiers are unchanged. */
(() => {
'use strict';
const PREF_KEY='brainhome-v11-last-choices';
const prefs=(()=>{try{return JSON.parse(localStorage.getItem(PREF_KEY)||'{}')}catch{return{}}})();
function remember(section,fields){prefs[section]={...fields};try{localStorage.setItem(PREF_KEY,JSON.stringify(prefs))}catch{}}
window.BH11Prefs={
 get routine(){return prefs.routine||{}},
 get finance(){return prefs.finance||{}},
 rememberRoutine:r=>remember('routine',r),
 rememberFinance:f=>remember('finance',f)
};
const oldEditor=openEditor;
openEditor=function(id,parent){
 oldEditor(id,parent);
 if(id)return;
 const p=prefs.entry||{};
 // A specific '+' in a branch always wins over the previously selected destination.
 if((!parent||parent==='inbox')&&p.parent&&p.parent!=='inbox'&&get(p.parent)){
   $('parent').value=p.parent;
   $('parent').value=p.parent;
   window.BH10?.setDestination?.(p.parent);
 }
 if(!['pantry','gift'].includes($('kind').value)){
   const kind=['task','category','list'].includes(p.kind)?p.kind:'task';
   $('kind').value=kind;
   $('priority').value=['','sofort','wichtig','spaeter'].includes(p.priority)?p.priority:'';
   $('checkable').checked=p.checkable!==false;
   updateEditorFields();
 }
};
$('editForm').addEventListener('submit',()=>{
 // This runs in the capture phase, before BrainHome persists the entry.
 if(editId)return;
 if(!['pantry','gift'].includes($('kind').value)){
   remember('entry',{kind:$('kind').value,priority:$('priority').value,checkable:$('checkable').checked,parent:$('parent').value});
 }
},true);

// Each sibling is independent. Completed nodes always follow their pending siblings.
// When a completed parent still contains active children, keep the branch available.
const bh11ChildrenIndex=new Map();
const bh11Index=()=>{bh11ChildrenIndex.clear();for(const node of data.nodes){if(!bh11ChildrenIndex.has(node.parent))bh11ChildrenIndex.set(node.parent,[]);bh11ChildrenIndex.get(node.parent).push(node)}};
function bh11HasVisibleDescendant(node,visited=new Set()){
 if(visited.has(node.id))return false;
 visited.add(node.id);
 for(const child of bh11ChildrenIndex.get(node.id)||[]){
   if(isSpecialTreeNode(child))continue;
   if(!isTask(child)||!child.done)return true;
   if(bh11HasVisibleDescendant(child,visited))return true;
 }
 return false;
}
function bh11Visible(n){return !isSpecialTreeNode(n)&&(showDone||!isTask(n)||!n.done||bh11HasVisibleDescendant(n))}
orderedTreeKids=function(id){
 const nodes=(bh11ChildrenIndex.get(id)||[]).filter(bh11Visible);
 const rank=n=>({sofort:0,wichtig:1,spaeter:2,warten:3,'':4})[normalizePriority(n.priority)]??4;
 return nodes.sort((a,b)=>Number(isTask(a)&&a.done)-Number(isTask(b)&&b.done)||(isTask(a)&&isTask(b)?rank(a)-rank(b):0));
};
const e=s=>esc(s);
function bh11Row(n){
 const children=orderedTreeKids(n.id),completed=isTask(n)&&n.done;
 const isGroup=isCategory(n),title=isGroup?'Kategorie':isTask(n)?(completed?'Erledigt':(priorityLabel[normalizePriority(n.priority)]||'')):'';
 return `<div class="bh11-row outline-row" data-kind="${e(kindOf(n))}" data-done="${completed?'yes':'no'}" data-node-id="${e(n.id)}">
  <span class="bh11-name">${isGroup?'▸ ':isTask(n)?(completed?'✓ ':'□ '):'• '}${e(n.name)}</span>
  ${title?`<span class="bh11-kind">${e(title)}</span>`:''}
  <span class="bh11-actions"><button class="mini" data-action="add" data-id="${e(n.id)}" title="Unterpunkt hinzufügen" aria-label="Unterpunkt hinzufügen">＋</button><button class="mini" data-action="edit" data-id="${e(n.id)}" title="Bearbeiten" aria-label="Bearbeiten">✎</button>${isTask(n)?`<button class="mini" data-action="done" data-id="${e(n.id)}" title="${completed?'Wieder öffnen':'Abhaken'}">${completed?'↺':'✓'}</button>`:''}${children.length?`<button class="mini" data-action="toggle" data-id="${e(n.id)}" title="Auf-/zuklappen">${n.collapsed?'▸':'▾'}</button>`:''}</span>
 </div>`;
}
const BH11_LIMIT=10;
function bh11PreviewChildren(id,state,seen=new Set(),depth=0){
 if(depth>32||seen.has(id))return'';
 seen=new Set(seen);seen.add(id);
 const children=orderedTreeKids(id);let result='';
 for(const child of children){
   // Count actionable AND plain list entries; keep categories as structural landmarks.
   if(!isCategory(child)){
     if(state.count>=BH11_LIMIT){state.hidden=true;continue}
     state.count++;
   }
   const inner=child.collapsed?'':bh11PreviewChildren(child.id,state,seen,depth+1);
   result+=`<div class="bh11-mini-node">${bh11Row(child)}${inner?`<div class="bh11-subnodes">${inner}</div>`:''}</div>`;
 }
 return result;
}
function bh11PreviewHTML(root){
 bh11Index();
 const top=orderedTreeKids(root.id);
 const sections=top.map(n=>{
   const state={count:isCategory(n)?0:1,hidden:false};
   const inner=n.collapsed?'':bh11PreviewChildren(n.id,state,new Set([root.id]),1);
   return `<section class="bh11-branch">${bh11Row(n)}${inner?`<div class="bh11-subnodes">${inner}</div>`:''}${state.hidden?'<div class="bh11-empty">Weitere Einträge im großen Baum ansehen …</div>':''}</section>`;
 }).join('');
 return `<div class="bh11-preview-wrap"><div class="bh11-preview-title">Äste im Überblick <button class="mini" data-action="add" data-id="${e(root.id)}" aria-label="Eintrag auf oberster Ebene hinzufügen" title="Eintrag auf oberster Ebene hinzufügen">＋</button></div><div class="bh11-preview-tree">${sections||'<p class="bh11-empty">Noch keine Einträge.</p>'}</div></div>`;
}
function bh11FullChildren(id,seen=new Set(),depth=0){
 if(depth>55||seen.has(id))return'';
 seen=new Set(seen);seen.add(id);
 return orderedTreeKids(id).map(n=>{
   const inner=n.collapsed?'':bh11FullChildren(n.id,seen,depth+1);
   return `<div class="bh11-full-node">${bh11Row(n)}${inner?`<div class="bh11-subnodes">${inner}</div>`:''}</div>`;
 }).join('');
}
function bh11DrawFull({resetScroll=false}={}){
 const dialog=$('bh11TreeDialog'),root=get(data.active);
 if(!dialog?.open||!root)return;
 bh11Index();
 const scroller=$('bh11TreeScroll'),x=scroller.scrollLeft,y=scroller.scrollTop;
 $('bh11TreeTitle').textContent=root.name;
 $('bh11TreeToggleDone').textContent=showDone?'✓ Erledigte sichtbar':'Erledigte zeigen';
 $('bh11TreeCount').textContent=(data.nodes.filter(n=>rootOf(n)?.id===root.id&&n.id!==root.id&&bh11Visible(n)).length)+' Einträge';
 const children=bh11FullChildren(root.id);
 $('bh11TreeContent').innerHTML=`<div class="bh11-branch">${bh11Row(root)}${children?`<div class="bh11-subnodes">${children}</div>`:''}</div>`;
 if(!resetScroll){scroller.scrollLeft=x;scroller.scrollTop=y}else{scroller.scrollTop=0;scroller.scrollLeft=0}
}
const oldTreeNode=nodeHTML,oldOutline=outlineHTML;
nodeHTML=function(n,depth){if(data.tab==='tree'&&n.id===data.active&&depth===0)return bh11PreviewHTML(n);return oldTreeNode(n,depth)};
outlineHTML=function(n,depth=0){if(data.tab==='tree'&&n.id===data.active&&depth===0)return bh11PreviewHTML(n);return oldOutline(n,depth)};
// The preview has no SVG branches; avoid the costly connector measurements altogether.
drawConnectors=function(){};
const oldRender=render;
render=function(){
 const modal=$('bh11TreeDialog'),open=modal?.open;
 bh11Index();oldRender();
 if(data.tab==='tree'){
   const app=$('app');
   app.querySelector('.zoom-toolbar')?.remove();
   app.querySelector('.bh09-tree-more')?.remove();
   const tree=app.querySelector('.tree-scroll');if(tree){tree.style.minHeight='0';tree.style.padding='0';tree.style.background='transparent';const content=tree.querySelector('.tree');if(content){content.style.display='block';content.style.minWidth='0';content.style.zoom='1';}}
   // The modal displays the entire subtree, even if the preview is short.
   const overview=app.querySelector('.bh11-preview-wrap');
   if(overview){const more=document.createElement('button');more.type='button';more.className='bh11-more';more.dataset.action='bh11-open-tree';more.textContent='⤢ Gesamten Baum ansehen';overview.after(more)}
   app.querySelectorAll('p.hint').forEach(h=>{if(/Tiefe erhöhen|lange gedrückt halten und verschieben|Einträge ohne Häkchen/i.test(h.textContent))h.remove()});
 }
 if(open){if(data.tab==='tree')bh11DrawFull();else modal.close()}
};
$('bh11TreeClose').onclick=()=>$('bh11TreeDialog').close();
$('bh11TreeToggleDone').onclick=()=>{showDone=!showDone;render()};
// If a task is checked in the full-screen dialog, the document listener will save;
// render() refreshes the full tree while preserving the scroll position.
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action="bh11-open-tree"]');if(!button)return;
 event.preventDefault();event.stopImmediatePropagation();
 const modal=$('bh11TreeDialog');modal.showModal();bh11DrawFull({resetScroll:true});
},true);

// Gift checkbox now means 'show this unfinished gift on the dashboard'.
// The separate button is the actual completed/not-completed state.
const prevSpecials=specialsHTML;
specialsHTML=function(){
 const html=prevSpecials(),host=document.createElement('div');host.innerHTML=html;
 const section=host.querySelector('[data-panel="gifts"] .private-panel-content');
 if(section){
   const giftRows=allNodesOfKind('gift').slice().sort((a,b)=>(nextBirthdayDays(a)??999)-(nextBirthdayDays(b)??999)).map(n=>{
     const checked=!!n.giftPinned&&!n.done;
     return `<div class="shopping-item bh11-gift-choice"><input type="checkbox" id="bh11-gift-${e(n.id)}" data-action="bh11-gift-pin" data-id="${e(n.id)}" ${checked?'checked':''} aria-label="${e(n.name)} auf Startseite anzeigen"><label for="bh11-gift-${e(n.id)}"><strong>${e(n.name)}</strong><small> ${n.birthday?'· '+e(n.birthday.slice(5).split('-').reverse().join('.')):''} ${nextBirthdayDays(n)!==null?'· in '+nextBirthdayDays(n)+' Tagen':''}</small></label><button class="mini bh11-gift-done" data-action="bh11-gift-done" data-id="${e(n.id)}" title="Geschenkstatus ändern">${n.done?'↺ Wieder offen':'✓ Geschenk fertig'}</button><button class="mini" data-action="edit" data-id="${e(n.id)}" title="Bearbeiten">✎</button></div>`;
   }).join('');
   section.innerHTML=`<div class="topline"><p class="hint">Häkchen = Geschenk noch offen und auf der Startseite anzeigen.</p><button class="btn" data-action="special-add" data-kind="gift">＋ Person</button></div>${giftRows||'<p class="hint">Noch keine Geburtstage.</p>'}`;
 }
 return host.innerHTML;
};
document.addEventListener('click',event=>{
 const target=event.target.closest('[data-action]');if(!target)return;
 const action=target.dataset.action;
 if(!['bh11-gift-pin','bh11-gift-done'].includes(action))return;
 event.preventDefault();event.stopImmediatePropagation();
 const gift=get(target.dataset.id);if(!gift||!isGift(gift))return;
 if(action==='bh11-gift-pin'){
   gift.giftPinned=!gift.giftPinned;
   if(gift.giftPinned)gift.done=false;
 }else{
   gift.done=!gift.done;
   gift.giftPinned=!gift.done; // reopening an unfinished gift adds it to the home reminders
 }
 save();render();
},true);

// Remove the remaining promotional tagline (helps keep the app quiet).
document.querySelector('body>header small')?.remove();
render();
})();


/* --- next BrainHome module --- */

/* BrainHome v1.2: Inbox as a disposable capture list.
   Checking an Inbox item removes only the captured item; it never marks a
   completed task and never adds it to the completion history. Undo remains. */
(() => {
  'use strict';
  const previousRender = render;
  function inboxRows() {
    const captured = data.nodes.filter(node => node.parent === 'inbox');
    if (!captured.length) return '<p class="panel muted">Deine Inbox ist leer.</p>';
    return captured.map(node => `<div class="task bh12-inbox-item">
      <input type="checkbox" data-action="bh12-inbox-discard" data-id="${esc(node.id)}"
             aria-label="${esc(node.name)} aus der Inbox entfernen" title="Aus Inbox entfernen, nicht als erledigt speichern">
      <div class="detail"><strong>${esc(node.name)}</strong>${node.notes ? `<small>${esc(node.notes)}</small>` : ''}</div>
      <button class="btn" data-action="edit" data-id="${esc(node.id)}" title="In den Baum einsortieren oder bearbeiten">✎</button>
    </div>`).join('');
  }
  render = function() {
    previousRender();
    if (data.tab !== 'inbox') return;
    const host = $('app'), list = host.querySelector('.tasks');
    if (!list) return;
    list.innerHTML = inboxRows();
    const sub = host.querySelector('.topline .muted');
    if (sub) sub.textContent = 'Einträge zuerst im Baum einsortieren. Danach hier abhaken und verwerfen.';
  };
  document.addEventListener('click', event => {
    const control = event.target.closest('[data-action="bh12-inbox-discard"]');
    if (!control) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const node = get(control.dataset.id);
    if (!node || node.parent !== 'inbox') return;
    // Never orphan subnodes by deleting a parent without the user's knowledge.
    if (descendants(node.id).length) {
      notice('Dieser Inbox-Eintrag hat Unterpunkte. Bitte zuerst einsortieren.');
      render();
      return;
    }
    data.nodes = data.nodes.filter(n => n.id !== node.id);
    save(); // preserves one-step undo; does not produce a completed task
    render();
    notice('Aus Inbox entfernt · ↶ macht es rückgängig');
  }, true);
  render();
})();


/* --- next BrainHome module --- */

/* BrainHome 1.3 — compact mobile UI, real branch tree, gentle history chart.
   No changes to the existing data format, cloud keys or Firebase configuration. */
(() => {
'use strict';
const H = s => esc(s);
const ROUTE_KEY='brainhome-v13-last-view', SORT_KEY='brainhome-v13-task-sort';
let sortMode='priority',areaFilter='all',period='week',periodOffset=0;
const graphPosition=new Map();
let bhRouteReady=false;
window.BHRoute={remember:()=>rememberRoute(),restore:()=>restoreRoute(),activate:()=>{restoreRoute();bhRouteReady=true;}};
try { const p=JSON.parse(localStorage.getItem(SORT_KEY)||'{}');sortMode=p.mode==='area'?'area':'priority';areaFilter=typeof p.area==='string'?p.area:'all'; }catch{}
const saveSort=()=>{try{localStorage.setItem(SORT_KEY,JSON.stringify({mode:sortMode,area:areaFilter}))}catch{}};
// The old v1.0 startup always sent you to the dashboard; keep view+project for refresh.
// The route is UI-only, and does not trigger a cloud upload.
function rememberRoute(){
 if(!bhRouteReady)return;
 if(!['home','projects','tree','inbox','all','history','calendar','search','knowledge'].includes(data.tab))return;
 try{localStorage.setItem(ROUTE_KEY,JSON.stringify({tab:data.tab,active:data.tab==='tree'?data.active:null}))}catch{}
}
function restoreRoute(){
 try{const last=JSON.parse(localStorage.getItem(ROUTE_KEY)||'null');if(!last||!['home','projects','tree','inbox','all','history','calendar','search','knowledge'].includes(last.tab))return;
  if(last.tab==='tree'){
   if(!get(last.active)||get(last.active).parent!==null)return;
   data.active=last.active;
  }
  data.tab=last.tab;
 }catch{}
}
// Restore the default visual tree ONCE for people who unknowingly ended up with the folder mode.
try{if(!localStorage.getItem('brainhome-v13-view-initialized')){viewMode='visual';localStorage.setItem(V04_PREF,'visual');localStorage.setItem('brainhome-v13-view-initialized','1')}}catch{}

function topHeading(title,action,parent,tooltip){return `<div class="bh13-heading"><h2>${title}</h2><button type="button" class="bh13-icon-add" data-action="${H(action)}" ${parent?`data-id="${H(parent)}"`:''} title="${H(tooltip)}" aria-label="${H(tooltip)}">＋</button></div>`}
function inboxHTML(){
 const rows=data.nodes.filter(n=>n.parent==='inbox');
 const rowHTML=rows.map(n=>`<div class="task bh12-inbox-item"><input type="checkbox" data-action="bh12-inbox-discard" data-id="${H(n.id)}" aria-label="${H(n.name)} aus Inbox entfernen"><div class="detail"><strong>${H(n.name)}</strong>${n.notes?`<small>${H(n.notes)}</small>`:''}</div><button type="button" class="mini" data-action="edit" data-id="${H(n.id)}" title="Bearbeiten oder einsortieren">✎</button></div>`).join('');
 return topHeading('Inbox','add','inbox','Neuen Eintrag hinzufügen')+`<div class="tasks bh13-compact-tasks">${rowHTML||'<button type="button" class="bh13-empty-add" data-action="add" data-id="inbox">＋ Deine Inbox ist leer · etwas hinzufügen</button>'}</div>`;
}
const bh15PriorityRank=n=>({sofort:0,wichtig:1,spaeter:2,'':3})[normalizePriority(n.priority)]??3;
function bh15TaskRows(nodes){return nodes.map(n=>{
 const pri=normalizePriority(n.priority),area=n.__bhRoutine?'Privat':rootName(n),label=priorityLabel[pri]||'';
 if(n.__bhRoutine)return `<div class="task bh15-task-item bh17-routine-task" data-priority="${H(pri)}" data-area="${H(area)}"><input type="checkbox" data-action="routine-done" data-id="${H(n.id)}" aria-label="${H(n.name)} erledigen"><button type="button" class="bh15-task-jump" data-action="bh17-routine-open" data-id="${H(n.id)}" title="Bei Routinen öffnen"><strong>${H(n.name)}</strong><small>${label?`<span class="tag ${H(pri)}">${H(label)}</span>`:''}<span>↻ Routine</span></small></button><button type="button" class="btn" data-action="routine-edit" data-id="${H(n.id)}" title="Routine bearbeiten" aria-label="${H(n.name)} bearbeiten">✎</button></div>`;
 return `<div class="task bh15-task-item" data-priority="${H(pri)}" data-area="${H(area)}"><input type="checkbox" data-action="done" data-id="${H(n.id)}" aria-label="${H(n.name)} abhaken"><button type="button" class="bh15-task-jump" data-action="bh15-task-jump" data-id="${H(n.id)}" title="Im Baum öffnen"><strong>${H(n.name)}</strong><small>${label?`<span class="tag ${H(pri)}">${H(label)}</span>`:''}${n.due?`<span>📅 ${H(n.due)}</span>`:''}</small></button><button type="button" class="btn" data-action="edit" data-id="${H(n.id)}" title="Bearbeiten" aria-label="${H(n.name)} bearbeiten">✎</button></div>`
 }).join('')}
function taskOverviewHTML(){
 const areas=data.nodes.filter(n=>n.parent===null);
 if(areaFilter!=='all'&&!areas.some(n=>n.id===areaFilter))areaFilter='all';
 let tasks=[...data.nodes.filter(n=>(isTask(n)&&n.parent!=='inbox'||isPantry(n)&&n.pantryGroup==='In Zubereitung'&&n.prepTask===true)&&!n.done),...(data.routines||[]).filter(r=>(r.asTask===true||(r.asTask==null&&r.priority==='sofort'))&&routineDue(r)).map(r=>({...r,__bhRoutine:true}))].filter(n=>normalizePriority(n.priority)!=='warten');
 let html='';
 if(sortMode==='priority'){
  const rank={sofort:0,wichtig:1,spaeter:2,'':3};
  tasks.sort((a,b)=>(rank[normalizePriority(a.priority)]??3)-(rank[normalizePriority(b.priority)]??3));
  html=bh15TaskRows(tasks);
 }else{
  if(areaFilter!=='all')tasks=tasks.filter(n=>n.__bhRoutine?privateRoot()?.id===areaFilter:rootOf(n)?.id===areaFilter);
  html=areas.filter(area=>areaFilter==='all'||areaFilter===area.id).map(area=>{
    const scoped=tasks.filter(n=>n.__bhRoutine?privateRoot()?.id===area.id:rootOf(n)?.id===area.id);
    return scoped.length?`<h3 class="bh13-area-heading">${H(area.emoji||'🌿')} ${H(area.name)} · ${scoped.length}</h3>${bh15TaskRows(scoped.sort((a,b)=>bh15PriorityRank(a)-bh15PriorityRank(b)))}`:'';
  }).join('');
 }
 const areaSelect=sortMode==='area'?`<select id="bh13-area-filter" class="bh13-area-filter" aria-label="Lebensbereich auswählen"><option value="all">Alle Lebensbereiche</option>${areas.map(a=>`<option value="${H(a.id)}" ${a.id===areaFilter?'selected':''}>${H(a.emoji||'🌿')} ${H(a.name)}</option>`).join('')}</select>`:'';
 return topHeading('Aufgaben','add','inbox','Neue Aufgabe hinzufügen')+
 `<div class="bh13-sort-panel" role="group" aria-label="Aufgaben sortieren"><button type="button" class="bh13-chip" data-bh13-sort="priority" aria-pressed="${sortMode==='priority'}">Priorität</button><button type="button" class="bh13-chip" data-bh13-sort="area" aria-pressed="${sortMode==='area'}">Lebensbereich</button>${areaSelect}</div>`+
 `<div class="tasks bh13-compact-tasks bh15-compact-tasks">${html||'<p class="bh13-history-empty">Keine offenen Aufgaben.</p>'}</div>`;
}

// A real top-down branching diagram, using CSS connectors rather than expensive SVG measurements.
// Each direct branch is included. Preview limits only actionable/list entries IN THAT branch.
function shownKids(id){return orderedTreeKids(id)}
function graphNode(n){
 const kind=kindOf(n),done=isTask(n)&&!!n.done;
 const pri=isTask(n)?normalizePriority(n.priority):'';
 let status=kind==='category'?'Kategorie':done?'Erledigt':priorityLabel[pri]||'';
 const children=shownKids(n.id);
 return `<div class="bh13-node node" data-node-id="${H(n.id)}" data-kind="${H(kind)}" data-done="${done?'yes':'no'}" data-area="${H(rootName(n))}" data-priority="${H(pri)}">
  <span class="bh13-name">${H(n.emoji&&n.parent===null?n.emoji+' ':'')}${H(n.name)}</span>${status?`<span class="bh13-status">${H(status)}</span>`:''}
  <div class="bh13-actions"><button type="button" class="mini" data-action="add" data-id="${H(n.id)}" aria-label="Unterpunkt hinzufügen" title="Unterpunkt hinzufügen">＋</button><button type="button" class="mini" data-action="edit" data-id="${H(n.id)}" aria-label="Bearbeiten" title="Bearbeiten">✎</button>${isTask(n)?`<button type="button" class="mini" data-action="done" data-id="${H(n.id)}" title="${done?'Wieder öffnen':'Erledigen'}">${done?'↺':'✓'}</button>`:''}${children.length?`<button type="button" class="mini" data-action="toggle" data-id="${H(n.id)}" title="Zweig ein-/ausklappen">${n.collapsed?'▸':'▾'}</button>`:''}</div>
 </div>`;
}
function branchHTML(n,remaining,seen=new Set(),depth=0){
 if(depth>32||seen.has(n.id))return'';
 const nextSeen=new Set(seen);nextSeen.add(n.id);
 const kids=(!n.collapsed?shownKids(n.id):[]);
 let parts=[],hidden=false;
 for(const child of kids){
  if(depth===0){ // the root's first-level branches always show, even past the ten-item budget
   const own={used:isCategory(child)?0:1};
   parts.push(branchHTML(child,own,nextSeen,depth+1));
  }else if(!remaining){parts.push(branchHTML(child,null,nextSeen,depth+1))}
  else if(!isCategory(child)&&remaining.used>=10){hidden=true;}
  else{
   if(!isCategory(child))remaining.used++;
   parts.push(branchHTML(child,remaining,nextSeen,depth+1));
  }
 }
 const note=hidden?'<div class="bh13-branch-limit">Weitere Einträge im großen Baum</div>':'';
 return `<div class="bh13-branch">${graphNode(n)}${parts.length?`<div class="bh13-kids">${parts.join('')}</div>`:''}${note}</div>`;
}
function graphHTML(root,full=false){
 const kids=(!root.collapsed?shownKids(root.id):[]);
 const pieces=kids.map(child=>branchHTML(child,full?null:{used:isCategory(child)?0:1},new Set([root.id]),1)).join('');
 return `<div class="bh13-branch">${graphNode(root)}${pieces?`<div class="bh13-kids">${pieces}</div>`:''}</div>`;
}
function drawGraphPreview(){
 if(data.tab!=='tree'||viewMode!=='visual')return;
 const root=get(data.active),app=$('app');if(!root)return;
 const scroller=app.querySelector('.tree-scroll'),tree=scroller?.querySelector('.tree');if(!tree)return;
 scroller.classList.add('bh13-graph-scroll');tree.classList.add('bh13-tree');
 tree.innerHTML=graphHTML(root,false);window.BH15?.applyZoom?.('preview');
 const prior=app.querySelector('.bh11-more');if(prior)prior.remove();
 const buttons=document.createElement('div');buttons.className='bh13-graph-controls';
 const count=shownKids(root.id).length;
 buttons.innerHTML=`<span>${count} ${count===1?'Ast':'Äste'} · seitlich wischen</span><button class="bh11-more" data-action="bh13-open-tree">⤢ Gesamten Baum ansehen</button>`;
 scroller.after(buttons);
 const previous=graphPosition.get(root.id);
 if(previous){scroller.scrollLeft=previous.x;scroller.scrollTop=previous.y}
 else{scroller.scrollLeft=Math.max(0,(scroller.scrollWidth-scroller.clientWidth)/2);scroller.scrollTop=0}
 // Avoid a costly line-layout pass from older code: the CSS is now the connector.
}
function drawFullGraph(resetScroll=false){
 const dlg=$('bh11TreeDialog'),root=get(data.active);if(!dlg?.open||!root)return;
 const s=$('bh11TreeScroll'),pos={x:s.scrollLeft,y:s.scrollTop};
 $('bh11TreeTitle').textContent=root.name;
 $('bh11TreeToggleDone').textContent=showDone?'✓ Erledigte sichtbar':'Erledigte zeigen';
 $('bh11TreeCount').textContent=data.nodes.filter(n=>rootOf(n)?.id===root.id&&n.id!==root.id).length+' Einträge';
 s.classList.add('bh13-full-scroll');
 const tree=$('bh11TreeContent');tree.classList.add('bh13-full-tree');tree.innerHTML=graphHTML(root,true);window.BH15?.applyZoom?.('full');
 if(resetScroll){s.scrollTop=0;s.scrollLeft=Math.max(0,(s.scrollWidth-s.clientWidth)/2)}
 else{s.scrollLeft=pos.x;s.scrollTop=pos.y}
}
// Weekly / monthly / yearly completion counts. Unknown dates remain in the list, not assigned fictitious days.
function dateKey(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function dlocal(iso){const d=new Date(iso);return Number.isFinite(d.getTime())?d:null}
function chartDataset(){
 const now=new Date();now.setHours(12,0,0,0);
 let base,start,ends=[],label='',current=[];
 if(period==='week'){
  start=new Date(now);start.setDate(start.getDate()-((start.getDay()+6)%7)+7*periodOffset);
  for(let i=0;i<7;i++){const d=new Date(start);d.setDate(start.getDate()+i);ends.push(d)}
  const until=ends[6];label=`${start.toLocaleDateString('de-DE',{day:'numeric',month:'short'})} – ${until.toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'})}`;
 }else if(period==='month'){
  start=new Date(now.getFullYear(),now.getMonth()+periodOffset,1,12);
  const count=new Date(start.getFullYear(),start.getMonth()+1,0).getDate();
  for(let i=1;i<=count;i++)ends.push(new Date(start.getFullYear(),start.getMonth(),i,12));
  label=start.toLocaleDateString('de-DE',{month:'long',year:'numeric'});
 }else{
  start=new Date(now.getFullYear()+periodOffset,0,1,12);
  for(let i=0;i<12;i++)ends.push(new Date(start.getFullYear(),i,1,12));
  label=String(start.getFullYear());
 }
 const counts=new Map();for(const n of data.nodes){if(!isTask(n)||!n.done||!n.completedAt)continue;const parsed=dlocal(n.completedAt);if(!parsed)continue;const key=period==='year'?`${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,'0')}`:dateKey(parsed);
  counts.set(key,(counts.get(key)||0)+1)}
 for(const event of data.completionLog||[]){
  if(!['routine','gift','prep'].includes(event.kind)||!event.at)continue;
  const date=dlocal(event.at);if(!date)continue;
  const key=period==='year'?`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`:dateKey(date);
  counts.set(key,(counts.get(key)||0)+1);
 }
 current=ends.map(d=>{const key=period==='year'?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`:dateKey(d);const short=period==='week'?d.toLocaleDateString('de-DE',{weekday:'short'}).replace('.',''):period==='month'?String(d.getDate()):d.toLocaleDateString('de-DE',{month:'short'}).replace('.','');
  return {label:short,count:counts.get(key)||0,key};});
 return {label,points:current};
}
function chartHTML(){
 const {label,points}=chartDataset(),max=Math.max(1,...points.map(p=>p.count)),sum=points.reduce((s,x)=>s+x.count,0);
 const variants=[['week','Woche'],['month','Monat'],['year','Jahr']].map(([value,name])=>`<button data-bh13-period="${value}" aria-pressed="${period===value}">${name}</button>`).join('');
 const bars=points.map(p=>`<div class="bh13-bar-slot" title="${H(p.key)}: ${p.count} erledigt"><span class="bh13-bar-num">${p.count||''}</span><div class="bh13-bar" style="height:${Math.max(2,Math.round(p.count/max*73))}px"></div><span class="bh13-bar-label">${H(p.label)}</span></div>`).join('');
 return `<section class="bh13-chart"><div class="bh13-chart-head"><strong style="font-size:12px">Erledigte Aufgaben</strong><div class="bh13-periods">${variants}</div></div><div class="bh13-chart-nav"><button data-bh13-nav="-1" title="Vorheriger Zeitraum">‹</button><span>${H(label)}</span><button data-bh13-nav="1" title="Nächster Zeitraum">›</button></div><div class="bh13-chart-scroller"><div class="bh13-bars ${period}">${bars}</div></div><p class="bh13-chart-total">${sum} ${sum===1?'Aufgabe':'Aufgaben'} in diesem Zeitraum</p></section>`;
}
function compactHistory(){
 const normal=data.nodes.filter(n=>isTask(n)&&n.done).map(n=>({kind:'task',name:n.name,at:n.completedAt||'',id:n.id,record:n}));
 const specials=(data.completionLog||[]).filter(ev=>['routine','gift','prep'].includes(ev.kind)&&ev.at).map(ev=>({kind:ev.kind,name:ev.name,at:ev.at,id:ev.sourceId}));
 const done=[...normal,...specials].sort((a,b)=>(b.at||'').localeCompare(a.at||''));
 const groups=new Map();for(const item of done){const day=item.at&&dlocal(item.at)?dateKey(dlocal(item.at)):'unknown';if(!groups.has(day))groups.set(day,[]);groups.get(day).push(item)}
 const labels={routine:'Routine',gift:'Geschenk',prep:'Zubereitung'};
 const content=[...groups].map(([day,items])=>`<section class="bh13-history-day"><h3>${day==='unknown'?'Ohne Datum':new Date(day+'T12:00:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</h3>${items.map(item=>item.kind==='task'?`<div class="task" data-area="${H(rootName(item.record))}"><span class="history-check">✓</span><div class="detail"><strong>${H(item.name)}</strong><small>${H(path(item.record))}</small></div><button type="button" class="mini" data-action="done" data-id="${H(item.id)}" title="Wieder öffnen">↺</button></div>`:`<div class="task bh16-history-special"><button type="button" class="bh16-history-link" data-action="bh16-open-completion" data-kind="${H(item.kind)}" data-id="${H(item.id)}" aria-label="${H(item.name)} anzeigen"><span class="history-check">✓</span><span>${H(item.name)}</span><span class="bh16-history-kind">${labels[item.kind]}</span></button></div>`).join('')}</section>`).join('');
 return `<section class="bh13-history"><h2>Erledigt</h2>${chartHTML()}${content||'<div class="bh13-history-empty">Noch keine erledigten Einträge.</div>'}</section>`;
}

// Bridge the old rendering pipeline. Each desired page is replaced only AFTER the legacy
// components have initialized, avoiding changes to the stored data and cloud contracts.
const oldRender=render;
render=function(){
 const oldScroller=$('app')?.querySelector('.bh13-graph-scroll');
 if(oldScroller&&data.active)graphPosition.set(data.active,{x:oldScroller.scrollLeft,y:oldScroller.scrollTop});
 oldRender();
 const host=$('app');
 if(data.tab==='inbox')host.innerHTML=inboxHTML();
 else if(data.tab==='all')host.innerHTML=taskOverviewHTML();
 else if(data.tab==='history')host.innerHTML=compactHistory();
 else if(data.tab==='tree'){
  // Clear the old 1.1 folder-based preview in visual mode only.
  drawGraphPreview();
  const bar=host.querySelector('.private-organize');if(bar){
    bar.querySelector('p.hint')?.remove();
    const header=bar.querySelector('h3'),add=bar.querySelector('[data-action="private-add"]');
    if(header&&add){add.className='bh13-icon-add';add.textContent='＋';add.title='Neue Privat-Kategorie';add.setAttribute('aria-label','Neue Privat-Kategorie');header.after(add)}
  }
  host.querySelectorAll('p.hint').forEach(el=>{if(/Kategorien sind dauerhaft|Aufgaben können jederzeit in Kategorien/i.test(el.textContent))el.remove()});
  // Preserve the large-modal presentation after checking/toggling a node.
  if($('bh11TreeDialog')?.open)drawFullGraph();
 }
 rememberRoute();
};
// Intercept our standalone interactions before the original delegated handlers.
document.addEventListener('click',event=>{
 const sortBtn=event.target.closest('[data-bh13-sort]');if(sortBtn){event.preventDefault();sortMode=sortBtn.dataset.bh13Sort;saveSort();render();return}
 const periodBtn=event.target.closest('[data-bh13-period]');if(periodBtn){event.preventDefault();period=periodBtn.dataset.bh13Period;periodOffset=0;render();return}
 const navBtn=event.target.closest('[data-bh13-nav]');if(navBtn){event.preventDefault();periodOffset+=Number(navBtn.dataset.bh13Nav);render();return}
 const open=event.target.closest('[data-action="bh13-open-tree"]');if(open){event.preventDefault();event.stopImmediatePropagation();$('bh11TreeDialog').showModal();drawFullGraph(true);return}
},true);
$('app').addEventListener('change',event=>{if(event.target.id==='bh13-area-filter'){areaFilter=event.target.value;saveSort();render()}});
// Handle full-screen toggle ourselves; the legacy toggle otherwise redraws the folder list.
$('bh11TreeToggleDone').onclick=()=>{showDone=!showDone;render()};

// Long press on a routine opens a small action menu; remove tiny delete crosses.
const menu=document.createElement('dialog');menu.id='bh13RoutineMenu';menu.className='bh13-menu';
menu.innerHTML='<h3 id="bh13RoutineMenuTitle">Routine</h3><button data-bh13-routine="edit">✎ Bearbeiten</button><button data-bh13-routine="move">↗ Verschieben</button><button data-bh13-routine="delete" class="danger">× Löschen</button><button data-bh13-routine="close">Abbrechen</button>';
document.body.append(menu);
let routineTarget=null;
function openRoutineMenu(kind,id){routineTarget={kind,id};const record=kind==='routine'?data.routines.find(r=>r.id===id):data.routineGroups.find(g=>g.id===id);if(!record)return;menu.querySelector('h3').textContent=record.name;menu.querySelector('[data-bh13-routine="move"]').hidden=kind!=='routine';menu.showModal()}
function delegatedOldAction(action,id){const temp=document.createElement('button');temp.dataset.action=action;temp.dataset.id=id;temp.style.display='none';document.body.append(temp);try{temp.click()}finally{temp.remove()}}
menu.addEventListener('click',event=>{
 const control=event.target.closest('[data-bh13-routine]');if(!control||!routineTarget)return;
 const command=control.dataset.bh13Routine,{kind,id}=routineTarget;
 if(command==='close'){menu.close();return}
 menu.close();
 if(command==='edit'){delegatedOldAction(kind==='routine'?'routine-edit':'routine-group-rename',id)}
 if(command==='move'){delegatedOldAction('routine-move',id)}
 if(command==='delete'){
  if(kind==='routine'){if(!confirm('Routine löschen?'))return;data.routines=data.routines.filter(r=>r.id!==id)}
  else {const r=data.routineGroups.find(g=>g.id===id);if(!r)return;delegatedOldAction('routine-group-delete',id);return}
  save();render();notice('Gelöscht · ↶ stellt die Routine wieder her');
 }
});
let hold=null,suppressClicksUntil=0;
function cancelHold(){if(hold?.timer)clearTimeout(hold.timer);hold=null}
function startHold(event){
 if(event.type==='pointerdown'&&event.pointerType==='touch')return; // touch uses touchstart below
 if(event.type==='pointerdown'&&event.button!==0)return;
 if(event.target.closest('button,input,select,textarea,a'))return;
 const row=null; /* Routine long press handled by v1.4 */
 const group=event.target.closest('.routine-subgroup > summary');
 if(!row&&!group)return;
 let id,kind;if(row){id=row.querySelector('[data-action="routine-edit"]')?.dataset.id;kind='routine'}else{id=group.querySelector('[data-action="routine-group-rename"]')?.dataset.id;kind='group'}
 if(!id)return;
 const p=event.touches?.[0]||event;
 cancelHold();hold={id,kind,x:p.clientX,y:p.clientY,timer:setTimeout(()=>{const item=hold;if(!item)return;hold=null;suppressClicksUntil=Date.now()+700;openRoutineMenu(item.kind,item.id)},530)};
}
$('app').addEventListener('pointerdown',startHold);
$('app').addEventListener('touchstart',startHold,{passive:true});
const moved=e=>{const p=e.touches?.[0]||e;if(hold&&p&&Math.hypot(p.clientX-hold.x,p.clientY-hold.y)>14)cancelHold()};
window.addEventListener('pointermove',moved);window.addEventListener('touchmove',moved,{passive:true});
window.addEventListener('pointerup',cancelHold);window.addEventListener('touchend',cancelHold);window.addEventListener('pointercancel',cancelHold);window.addEventListener('touchcancel',cancelHold);
$('app').addEventListener('contextmenu',event=>{const row=null; /* Routine long press handled by v1.4 */if(!row)return;const id=row.querySelector('[data-action="routine-edit"]')?.dataset.id;if(!id)return;event.preventDefault();cancelHold();openRoutineMenu('routine',id)});
document.addEventListener('click',event=>{if(Date.now()<suppressClicksUntil&&event.target.closest('.routine-record,.routine-subgroup>summary')){event.preventDefault();event.stopImmediatePropagation()}},true);

// Load last UI location after all legacy startup scripts have finished.
window.BH13={enabled:true};
// Final route restoration runs after all modules, including knowledge, initialize.
})();


/* --- next BrainHome module --- */

/* BrainHome 1.4 — gesture-based routines and compact navigation.
   UI-only changes except explicitly requested routine grouping. */
(() => {
'use strict';
const app = document.getElementById('app');
const html = s => esc(s);
const lastRender = render;

function refineProjectUI(){
 const head=app.querySelector('.topline');
 const back=head?.querySelector('[data-action="back"]');
 if(back){back.textContent='←';back.classList.add('bh14-back');back.title='Zurück zu den Lebensbereichen';back.setAttribute('aria-label','Zurück zu den Lebensbereichen')}
 const title=head?.querySelector('#v1ProjectTitle');
 if(title)title.classList.add('bh14-project-title');
 const toolbar=app.querySelector('.toolbar');
 if(toolbar){
  toolbar.querySelector('.view-switch')?.remove();
  const oldSwitcher=toolbar.querySelector('[data-action="bh14-view-toggle"]');
  oldSwitcher?.remove();
  const switcher=document.createElement('button');
  switcher.type='button';switcher.className='btn bh14-view-toggle';
  switcher.dataset.action='bh14-view-toggle';
  switcher.textContent=viewMode==='visual'?'🌳 Verzweigter Baum':'☷ Ordnerbaum';
  switcher.title=viewMode==='visual'?'Zur Ordneransicht wechseln':'Zum verzweigten Baum wechseln';
  switcher.setAttribute('aria-label',switcher.title);
  toolbar.prepend(switcher);
  const done=toolbar.querySelector('[data-action="showdone"]');
  if(done){done.classList.add('bh14-done-toggle');done.textContent=showDone?'✓ Erledigte sichtbar':'Erledigte anzeigen';}
  toolbar.classList.add('bh14-tree-toolbar');
 }
}
function refineRoutines(){
 const panel=app.querySelector('.private-panel[data-panel="routines"]');
 if(!panel)return;
 panel.querySelectorAll('.routine-record [data-action="routine-move"]').forEach(b=>b.remove());
 panel.querySelectorAll('.routine-record').forEach(row=>{
  const id=row.querySelector('[data-action="routine-edit"]')?.dataset.id;
  if(id){row.dataset.bh14DragRoutine=id;row.classList.add('bh14-routine-draggable');row.setAttribute('title','Lange drücken und auf eine Untergruppe ziehen');}
 });
 // No visible “Ohne Gruppe” drop box: ungrouped routines appear directly below groups.
 for(const group of panel.querySelectorAll('.routine-subgroup')){
  const id=group.querySelector(':scope > summary [data-action="routine-group-rename"]')?.dataset.id;
  if(!id)continue;
  const summary=group.querySelector(':scope > summary');
  if(summary){summary.dataset.bh14DropGroup=id;summary.title='Hierhin Routine ziehen';}
  const body=group.querySelector(':scope > .routine-subgroup-body');
  if(body)body.dataset.bh14DropGroup=id;
 }
}
function refineHistory(){
 for(const row of app.querySelectorAll('.bh13-history-day .task')){
  const doneButton=row.querySelector('[data-action="done"]');
  const id=doneButton?.dataset.id;
  const label=row.querySelector('.detail strong')?.textContent;
  if(!id||!label)continue;
  row.classList.add('bh14-history-item');
  const details=row.querySelector('.detail'),check=row.querySelector('.history-check');
  details?.remove();check?.remove();
  const jump=document.createElement('button');
  jump.type='button';jump.className='bh14-history-jump';jump.dataset.action='bh14-jump';jump.dataset.id=id;
  jump.setAttribute('aria-label',label+' im Baum öffnen');
  jump.innerHTML='<span class="bh14-history-tick" aria-hidden="true">✓</span><span class="bh14-history-name">'+html(label)+'</span><span class="bh14-history-arrow" aria-hidden="true">↗</span>';
  row.prepend(jump);
  doneButton?.setAttribute('aria-label','Aufgabe wieder öffnen');
 }
}
function refineProjects(){
 for(const item of app.querySelectorAll('p.hint')){
  if(/Inbox ist dein Eingang|Inbox ist dein schneller Eingang|ungeordnete Gedanken/i.test(item.textContent||''))item.remove();
 }
}
render=function(){
 lastRender();
 if(data.tab==='projects')refineProjects();
 if(data.tab==='tree'){refineProjectUI();refineRoutines();}
 if(data.tab==='history')refineHistory();
};

function jumpToCompleted(id){
 const entry=get(id),root=entry&&rootOf(entry);
 if(!entry||!root||root.parent!==null){notice('Der Eintrag ist nicht mehr im Baum.');return;}
 // Completed entries are otherwise invisible in the preview.
 showDone=true;
 viewMode='visual';
 try{localStorage.setItem(V04_PREF,'visual')}catch{}
 let cursor=entry,depth=0;
 while(cursor&&depth++<60){cursor.collapsed=false;cursor=cursor.parent?get(cursor.parent):null}
 openProject(root.id);
 const opener=app.querySelector('[data-action="bh13-open-tree"]');
 if(opener)opener.click();
 const focus=()=>{
  const dlg=document.getElementById('bh11TreeDialog');
  const node=[...dlg?.querySelectorAll('.bh13-node[data-node-id]')||[]].find(el=>el.dataset.nodeId===id);
  if(!node)return;
  node.classList.add('bh14-target-node');
  const scroll=document.getElementById('bh11TreeScroll');
  if(scroll){
   const n=node.getBoundingClientRect(),s=scroll.getBoundingClientRect();
   scroll.scrollLeft+=n.left-s.left-(s.width-n.width)/2;
   scroll.scrollTop+=n.top-s.top-Math.min(120,s.height/4);
  }
 };
 requestAnimationFrame(()=>requestAnimationFrame(focus));
}

document.addEventListener('click',event=>{
 const button=event.target.closest('[data-action]');if(!button)return;
 if(button.dataset.action==='bh14-view-toggle'){
  event.preventDefault();event.stopImmediatePropagation();
  viewMode=viewMode==='visual'?'outline':'visual';
  localStorage.setItem(V04_PREF,viewMode);
  render();return;
 }
 if(button.dataset.action==='bh14-jump'){
  event.preventDefault();event.stopImmediatePropagation();
  jumpToCompleted(button.dataset.id);return;
 }
},true);

// Drag by long-press. Touch uses touch events so Android can scroll normally before a hold
// and scroll is prevented only after dragging actually begins.
const HOLD_MS=480, MOVE_LIMIT=12;
let pending=null,drag=null,ghost=null,target=null,suppressUntil=0;
let pressMenu=null;
function routineIdFrom(row){return row?.dataset.bh14DragRoutine||null}
function position(e){return e.touches?.[0]||e.changedTouches?.[0]||e}
function clearPending(){if(pending?.timer)clearTimeout(pending.timer);pending=null}
function cleanTargets(){for(const el of document.querySelectorAll('.bh14-drop-active'))el.classList.remove('bh14-drop-active');target=null}
function cleanupDrag(){ghost?.remove();ghost=null;drag=null;cleanTargets();document.body.classList.remove('bh14-dragging')}
function startHold(e,isTouch){
 if(!isTouch&&e.button!==0)return;
 const row=e.target.closest('.routine-record[data-bh14-drag-routine]');
 if(!row||e.target.closest('button,input,select,textarea,a,summary'))return;
 const p=position(e),id=routineIdFrom(row);
 if(!id)return;
 // Prevent v1.3's old long-press menu from pre-empting our drag.
 e.stopImmediatePropagation();
 if(pending||drag)return;
 const item={id,row,isTouch,x:p.clientX,y:p.clientY,lastX:p.clientX,lastY:p.clientY,timer:0};
 item.timer=setTimeout(()=>activateDrag(item),HOLD_MS);pending=item;
}
function activateDrag(item){
 if(pending!==item)return;
 pending=null;drag={...item,moved:false};
 const record=(data.routines||[]).find(r=>r.id===item.id);
 if(!record){cleanupDrag();return}
 ghost=document.createElement('div');ghost.className='bh14-drag-ghost';ghost.textContent='↳ '+record.name;
 document.body.append(ghost);document.body.classList.add('bh14-dragging');
 moveGhost(item.lastX,item.lastY);
 if(navigator.vibrate)try{navigator.vibrate(18)}catch{}
}
function moveGhost(x,y){if(ghost){ghost.style.left=x+'px';ghost.style.top=y+'px'}}
function getDestination(x,y){
 const el=document.elementFromPoint(x,y);
 if(!el)return null;
 // The smallest nested group wins, even if the cursor is over its routine row.
 const group=el.closest('.routine-subgroup');
 const groupHeader=el.closest('[data-bh14-drop-group]');
 if(groupHeader){ // body or summary can also contain nested groups
  if(group){
   const nested=group.querySelector(':scope > summary [data-action="routine-group-rename"]')?.dataset.id;
   if(nested)return {id:nested,el:group.querySelector(':scope > summary')};
  }
  return {id:groupHeader.dataset.bh14DropGroup,el:groupHeader};
 }
 if(group){
  const id=group.querySelector(':scope > summary [data-action="routine-group-rename"]')?.dataset.id;
  if(id)return {id,el:group.querySelector(':scope > summary')};
 }
 const ungrouped=el.closest('.bh14-ungrouped');
 if(ungrouped)return {id:'',el:ungrouped};
 // Un-grouped routine rows are valid drop targets too.
 const row=el.closest('.routine-record[data-bh14-drag-routine]');
 if(row){const other=(data.routines||[]).find(r=>r.id===row.dataset.bh14DragRoutine);if(other)return {id:other.groupId||'',el:row}}
 // Drag onto blank routines panel space to remove grouping.
 const content=el.closest('.private-panel[data-panel="routines"] .private-panel-content');
 if(content)return {id:'',el:content};
 return null;
}
function updateDropTarget(x,y){
 const result=getDestination(x,y);
 if(target?.el!==result?.el){cleanTargets();if(result){target=result;result.el?.classList.add('bh14-drop-active')}}
 if(drag){drag.lastX=x;drag.lastY=y;drag.moved=drag.moved||Math.hypot(x-drag.x,y-drag.y)>MOVE_LIMIT}
 moveGhost(x,y);
 if(y<85)window.scrollBy(0,-14);
 else if(y>window.innerHeight-85)window.scrollBy(0,14);
}
function moveHold(e,isTouch){
 const p=position(e);if(!p)return;
 if(pending&&pending.isTouch===isTouch){
  pending.lastX=p.clientX;pending.lastY=p.clientY;
  if(Math.hypot(p.clientX-pending.x,p.clientY-pending.y)>MOVE_LIMIT)clearPending();
 }
 if(drag&&drag.isTouch===isTouch){
  if(e.cancelable)e.preventDefault();
  updateDropTarget(p.clientX,p.clientY);
 }
}
function routineMenu(id){
 if(!pressMenu){
  pressMenu=document.createElement('dialog');pressMenu.id='bh14RoutineActions';pressMenu.className='bh13-menu';
  pressMenu.innerHTML='<h3 id="bh14RoutineTitle"></h3><button type="button" data-bh14-menu="edit">✎ Bearbeiten</button><button type="button" data-bh14-menu="delete" class="danger">× Löschen</button><button type="button" data-bh14-menu="close">Abbrechen</button>';
  document.body.append(pressMenu);
  pressMenu.addEventListener('click',e=>{
   const b=e.target.closest('[data-bh14-menu]');if(!b)return;
   const action=b.dataset.bh14Menu,rid=pressMenu.dataset.routineId;
   pressMenu.close();if(action==='close')return;
   if(action==='edit'){
    const button=app.querySelector(`[data-action="routine-edit"][data-id="${CSS.escape(rid)}"]`);button?.click();return;
   }
   if(action==='delete'){
    if(!confirm('Routine löschen?'))return;
    data.routines=data.routines.filter(r=>r.id!==rid);save();render();notice('Gelöscht · ↶ macht es rückgängig');
   }
  });
 }
 pressMenu.dataset.routineId=id;
 pressMenu.querySelector('h3').textContent=(data.routines||[]).find(r=>r.id===id)?.name||'Routine';
 pressMenu.showModal();
}
function endHold(e,isTouch){
 if(pending?.isTouch===isTouch)clearPending();
 if(!drag||drag.isTouch!==isTouch)return;
 const ended=drag;let finalTarget=target;
 const p=position(e);if(p&&Number.isFinite(p.clientX))finalTarget=getDestination(p.clientX,p.clientY)||target;
 suppressUntil=Date.now()+700;
 cleanupDrag();
 if(!ended.moved){routineMenu(ended.id);return}
 if(!finalTarget){notice('Auf eine Untergruppe ziehen, um zu verschieben');return}
 const routine=data.routines.find(r=>r.id===ended.id);
 if(!routine)return;
 if((routine.groupId||'')===finalTarget.id){notice('Routine ist schon in dieser Gruppe');return}
 routine.groupId=finalTarget.id;
 save();render();notice('Routine verschoben · ↶ macht es rückgängig');
}
app.addEventListener('touchstart',e=>startHold(e,true),{capture:true,passive:true});
app.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')startHold(e,false)},true);
window.addEventListener('touchmove',e=>moveHold(e,true),{passive:false,capture:true});
window.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')moveHold(e,false)},true);
window.addEventListener('touchend',e=>endHold(e,true),true);
window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch')endHold(e,false)},true);
window.addEventListener('touchcancel',()=>{clearPending();cleanupDrag()},true);
window.addEventListener('pointercancel',()=>{clearPending();cleanupDrag()},true);
app.addEventListener('click',e=>{if(Date.now()<suppressUntil&&e.target.closest('.routine-record')){e.preventDefault();e.stopImmediatePropagation()}},true);
app.addEventListener('contextmenu',e=>{if(!e.target.closest('.routine-record'))return;e.preventDefault();e.stopImmediatePropagation();},true);

window.BH14={version:'1.4'};
render();
})();


/* --- next BrainHome module --- */

/* BrainHome 1.5 – touch zoom, neat task navigation, drag-to-order private sections.
   No changes to storage format, keys, authentication or cloud protocols. */
(() => {
'use strict';
const app=document.getElementById('app');

// Two-finger pinch to zoom on both the tree preview and its large dialog.
// CSS 'zoom' changes layout dimensions (and scrollWidth), unlike transforms that
// leave a big invisible hitbox and poorly aligned connectors.
const zoomPerTree=new Map();
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const key=mode=>String(data.active||'')+'|'+mode;
function treeFor(mode){return mode==='full'?document.getElementById('bh11TreeContent'):app.querySelector('.bh13-graph-scroll .bh13-tree')}
function scrollFor(mode){return mode==='full'?document.getElementById('bh11TreeScroll'):app.querySelector('.bh13-graph-scroll')}
function applyZoom(mode){
 const tree=treeFor(mode);if(!tree)return;
 const z=zoomPerTree.get(key(mode))||1;
 tree.style.setProperty('zoom',String(z),'important');
}
function setZoom(mode,z){
 z=clamp(z,.35,2.5);zoomPerTree.set(key(mode),z);applyZoom(mode);
}
function dist(a,b){return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)}
function middle(a,b){return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2}}
let gesture=null;
window.addEventListener('touchstart',e=>{
 if(e.touches.length!==2)return;
 const target=e.target.closest?.('.bh13-graph-scroll,.bh13-full-scroll');if(!target)return;
 const mode=target.classList.contains('bh13-full-scroll')?'full':'preview';
 const scroll=scrollFor(mode),tree=treeFor(mode);if(!scroll||!tree)return;
 const a=e.touches[0],b=e.touches[1],d=dist(a,b);if(d<1)return;
 const m=middle(a,b),r=scroll.getBoundingClientRect(),z=zoomPerTree.get(key(mode))||1;
 gesture={mode,scroll,root:data.active,initialDist:d,startZoom:z,
   anchorX:(scroll.scrollLeft+m.x-r.left)/z,anchorY:(scroll.scrollTop+m.y-r.top)/z};
},{capture:true,passive:true});
window.addEventListener('touchmove',e=>{
 if(!gesture||e.touches.length!==2)return;
 if(data.active!==gesture.root){gesture=null;return}
 if(e.cancelable)e.preventDefault();
 const [a,b]=e.touches,z=clamp(gesture.startZoom*dist(a,b)/gesture.initialDist,.35,2.5);
 const m=middle(a,b),r=gesture.scroll.getBoundingClientRect();
 setZoom(gesture.mode,z);
 gesture.scroll.scrollLeft=gesture.anchorX*z-(m.x-r.left);
 gesture.scroll.scrollTop=gesture.anchorY*z-(m.y-r.top);
},{capture:true,passive:false});
window.addEventListener('touchend',e=>{if(e.touches.length<2)gesture=null},{capture:true});
window.addEventListener('touchcancel',()=>{gesture=null},{capture:true});

// The task overview is intentionally free of long location paths.
// Tapping a task opens its full tree and scrolls the right node into view.
function goToTask(id){
 const n=get(id),root=n&&rootOf(n);
 if(!n||!root||root.parent!==null){notice('Dieser Eintrag ist nicht mehr im Baum');return}
 let cur=n,guard=0;
 while(cur&&guard++<60){cur.collapsed=false;cur=cur.parent?get(cur.parent):null}
 // Private custom categories intentionally live in their foldable Privat panels,
 // outside the global tree. Open the actual panel rather than a tree that hides it.
 let section=n,steps=0;
 while(section&&!section.privateSection&&steps++<50)section=section.parent?get(section.parent):null;
 if(section?.privateSection){
  const panelKey='custom:'+section.id;
  panels[panelKey]=true;
  try{localStorage.setItem(PANEL_KEY,JSON.stringify(panels))}catch{}
  openProject(root.id);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const panel=[...app.querySelectorAll('.private-panel[data-panel]')].find(el=>el.dataset.panel===panelKey);
   if(!panel)return;
   panel.open=true;
   const item=panel.querySelector('[data-action="edit"][data-id="'+CSS.escape(id)+'"]');
   const target=item?.closest('.outline-row')||panel.querySelector('summary');
   if(target){target.classList.add('bh14-target-node');target.scrollIntoView({block:'center',behavior:'instant'})}
  }));
  return;
 }
 viewMode='visual';try{localStorage.setItem(V04_PREF,'visual')}catch{}
 if(n.done)showDone=true;
 openProject(root.id);
 const btn=app.querySelector('[data-action="bh13-open-tree"]');
 if(btn)btn.click();
 const position=()=>{
  const dlg=document.getElementById('bh11TreeDialog');if(!dlg?.open)return;
  const el=[...dlg.querySelectorAll('.bh13-node[data-node-id]')].find(x=>x.dataset.nodeId===id);
  const scroller=document.getElementById('bh11TreeScroll');if(!el||!scroller)return;
  el.classList.add('bh14-target-node');
  const r=el.getBoundingClientRect(),s=scroller.getBoundingClientRect();
  scroller.scrollLeft+=r.left-s.left-(s.width-r.width)/2;
  scroller.scrollTop+=r.top-s.top-Math.min(100,s.height/4);
 };
 requestAnimationFrame(()=>requestAnimationFrame(position));
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-action="bh15-task-jump"]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();goToTask(b.dataset.id);
},true);

// Private-panel sorting without any arrow buttons: hold the panel title, drag
// it onto another section heading, and release. The routine drag handler lives
// in a separate subtree and does not conflict with this one.
let hold=null,drag=null,ghost=null,drop=null,blockClickUntil=0;
const HOLD=480,THRESHOLD=12;
function clearHold(){if(hold?.timer)clearTimeout(hold.timer);hold=null}
function clearDrop(){if(drop?.classList)drop.classList.remove('bh15-sort-target');drop=null}
function clearDrag(){
 drag?.summary?.classList.remove('bh15-sort-source');drag=null;
 ghost?.remove();ghost=null;clearDrop();
}
function sourceSummary(el){
 const summary=el.closest?.('.private-panel > summary');
 if(!summary||!summary.closest('.specials'))return null;
 if(el.closest('button,input,a'))return null;
 return summary;
}
function begin(e,touch){
 if(!touch&&e.button!==0)return;
 const summary=sourceSummary(e.target);if(!summary)return;
 if(hold||drag)return;
 const p=touch?e.touches?.[0]:e;if(!p)return;
 const panel=summary.parentElement,key=panel.dataset.panel;if(!key)return;
 const next={summary,key,x:p.clientX,y:p.clientY,isTouch:touch,timer:0};
 next.timer=setTimeout(()=>{
  if(hold!==next)return;hold=null;drag={...next,moved:false};
  ghost=document.createElement('div');ghost.className='bh15-sort-ghost';
  ghost.textContent=summary.querySelector('.panel-title')?.textContent||'Kategorie';
  document.body.append(ghost);summary.classList.add('bh15-sort-source');
  positionGhost(next.x,next.y);
 },HOLD);hold=next;
}
function positionGhost(x,y){if(ghost){ghost.style.left=x+'px';ghost.style.top=y+'px'}}
function destAt(x,y){
 const el=document.elementFromPoint(x,y),summary=el?.closest?.('.private-panel > summary');
 return summary&&summary.closest('.specials')?summary:null;
}
function move(e,touch){
 const p=touch?e.touches?.[0]:e;if(!p)return;
 if(hold&&hold.isTouch===touch&&Math.hypot(hold.x-p.clientX,hold.y-p.clientY)>THRESHOLD)clearHold();
 if(!drag||drag.isTouch!==touch)return;
 if(e.cancelable)e.preventDefault();
 drag.moved ||= Math.hypot(drag.x-p.clientX,drag.y-p.clientY)>THRESHOLD;
 const d=destAt(p.clientX,p.clientY);
 if(d!==drop){clearDrop();drop=d;if(drop&&drop!==drag.summary)drop.classList.add('bh15-sort-target')}
 positionGhost(p.clientX,p.clientY);
 if(p.clientY<80)window.scrollBy(0,-12);
 else if(p.clientY>window.innerHeight-70)window.scrollBy(0,12);
}
function finish(e,touch){
 if(hold?.isTouch===touch)clearHold();
 if(!drag||drag.isTouch!==touch)return;
 const origin=drag,point=touch?(e.changedTouches?.[0]||null):e;
 const d=point?destAt(point.clientX,point.clientY):drop;
 blockClickUntil=Date.now()+750;clearDrag();
 if(!origin.moved||!d||d===origin.summary)return;
 const targetKey=d.parentElement.dataset.panel;
 const order=Array.isArray(data.privateOrder)?data.privateOrder.slice():[];
 const from=order.indexOf(origin.key),to=order.indexOf(targetKey);
 if(from<0||to<0||from===to)return;
 order.splice(from,1);
 order.splice(to,0,origin.key);
 data.privateOrder=order;
 save();render();notice('Kategorie verschoben · ↶ macht es rückgängig');
}
app.addEventListener('touchstart',e=>begin(e,true),{capture:true,passive:true});
app.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')begin(e,false)},true);
window.addEventListener('touchmove',e=>move(e,true),{passive:false,capture:true});
window.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')move(e,false)},true);
window.addEventListener('touchend',e=>finish(e,true),true);
window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch')finish(e,false)},true);
window.addEventListener('touchcancel',()=>{clearHold();clearDrag()},true);
window.addEventListener('pointercancel',()=>{clearHold();clearDrag()},true);
app.addEventListener('click',e=>{
 if(Date.now()<blockClickUntil&&e.target.closest('.private-panel>summary')){
  e.preventDefault();e.stopImmediatePropagation();
 }
},true);
app.addEventListener('contextmenu',e=>{
 if(sourceSummary(e.target)){e.preventDefault();e.stopImmediatePropagation()}
},true);

window.BH15={applyZoom,setZoom,goToTask};
render();
})();


/* --- next BrainHome module --- */

/* BrainHome 1.6 — optional meal-preparation tasks, repeated completion events.
   Existing node IDs, pretty trees, cloud configuration and local storage key remain unchanged. */
(() => {
'use strict';
const app=document.getElementById('app');
if(!Array.isArray(data.completionLog))data.completionLog=[];

// In Zubereitung is still a food item, but an optional task flag makes it
// visible in Alle Aufgaben without duplicating it inside the project tree.
const editBase=openEditor;
const fieldsBase=updateEditorFields;
function updatePrepVisibility(){
 const isPrep=$('kind').value==='pantry'&&$('pantryGroup').value==='In Zubereitung';
 $('bh16PrepTaskField').hidden=!isPrep;
 $('bh16PrepPriorityField').hidden=!isPrep||!$('bh16PrepAsTask').checked;
}
updateEditorFields=function(){fieldsBase();$('priorityField').hidden=!['task','gift'].includes($('kind').value);updatePrepVisibility()};
openEditor=function(id,parent){
 editBase(id,parent);
 const n=id?get(id):null;
 $('bh16PrepAsTask').checked=!!n?.prepTask;
 $('bh16PrepPriority').value=n?.prepTask?normalizePriority(n.priority):'';
 $('priorityField').hidden=!['task','gift'].includes($('kind').value);
 updatePrepVisibility();
};
$('pantryGroup').addEventListener('change',updatePrepVisibility);
$('bh16PrepAsTask').addEventListener('change',updatePrepVisibility);
$('kind').addEventListener('change',()=>queueMicrotask(updatePrepVisibility));

// Birthdays use the same optional priority field as ordinary tasks.
// No separate urgent toggle is displayed in the gift list.
function recordCompletion(kind,source){
 data.completionLog.push({id:uid(),kind,sourceId:source.id,name:source.name,at:new Date().toISOString()});
}
// Keep the original setDone (including the existing save / undo mechanism).
const oldSetDone=setDone;
setDone=function(id,newValue){
 const n=get(id);if(!n)return;
 if(!!n.done!==!!newValue){
  const kind=isGift(n)?'gift':isPantry(n)&&n.pantryGroup==='In Zubereitung'&&n.prepTask?'prep':null;
  if(kind&&newValue)recordCompletion(kind,n);
 }
 oldSetDone(id,newValue);
};

// Capture at window level, before older document-level event handlers. This
// prevents the original routine button from both saving and recording twice.
window.addEventListener('click',event=>{
 const b=event.target.closest?.('[data-action]');if(!b)return;
 const action=b.dataset.action;
 if(action==='routine-done'){
  event.preventDefault();event.stopImmediatePropagation();
  const r=(data.routines||[]).find(x=>x.id===b.dataset.id);
  if(!r||!routineDue(r))return;
  recordCompletion('routine',r);
  r.lastDone=localDay();
  // Sofort is a one-time decision for the current occurrence only.
  if(normalizePriority(r.priority)==='sofort')r.priority='';
  save();render();
  return;
 }
 if(action==='bh11-gift-done'){
  event.preventDefault();event.stopImmediatePropagation();
  const gift=get(b.dataset.id);if(!gift||!isGift(gift))return;
  if(!gift.done)recordCompletion('gift',gift);
  gift.done=!gift.done;
  gift.giftPinned=!gift.done;
  save();render();
  return;
 }
 if(action==='bh16-open-completion'){
  event.preventDefault();event.stopImmediatePropagation();
  const key=({routine:'routines',gift:'gifts',prep:'food'})[b.dataset.kind];
  const priv=privateRoot();if(!key||!priv)return;
  panels[key]=true;
  try{localStorage.setItem(PANEL_KEY,JSON.stringify(panels))}catch{}
  openProject(priv.id);
  requestAnimationFrame(()=>{
   const panel=app.querySelector(`.private-panel[data-panel="${key}"]`);
   if(panel){panel.open=true;panel.scrollIntoView({behavior:'smooth',block:'start'})}
  });
 }
},true);

window.BH16={recordCompletion};
})();


/* --- next BrainHome module --- */

/* BrainHome 1.7 — A routine may optionally be a recurring task.
   Existing routine IDs, recurrence dates, completionLog entries and cloud format are preserved.
   As before, only due routines appear as open tasks. No separate routine urgent toggle. */
(() => {
'use strict';
const app=document.getElementById('app');
const H=s=>esc(s);
const routineIsTask=r=>r.asTask===true||(r.asTask==null&&normalizePriority(r.priority)==='sofort');

// Keep visual design of the routines panel, but show the task status unobtrusively.
const previousRoutineRow=bh09RoutineRow;
bh09RoutineRow=function(r,active){
 const html=previousRoutineRow(r,active);
 if(!routineIsTask(r))return html;
 const pri=normalizePriority(r.priority);
 const badge=` <span class="bh17-task-badge ${H(pri)}">${H(priorityLabel[pri]||'Aufgabe')}</span>`;
 return html.replace('</strong>',badge+'</strong>');
};

const css=document.createElement('style');
css.textContent=`
#bh17RoutineDialog{border:0;padding:0;border-radius:17px;width:min(92vw,410px);max-height:88dvh;box-shadow:0 16px 46px #263d3159;color:#284c38;background:#fff}
#bh17RoutineDialog::backdrop{background:#13281c8c}
#bh17RoutineDialog .bh17-form{padding:21px;display:grid;gap:14px;margin:0}
#bh17RoutineDialog h2{font-size:20px;margin:0 0 2px}
#bh17RoutineDialog .bh17-field{display:grid;gap:5px}
#bh17RoutineDialog label{font-size:12px;font-weight:650;color:#3b5945}
#bh17RoutineDialog input:not([type="checkbox"]),#bh17RoutineDialog select{font:inherit;padding:9px 10px;border:1px solid #cadaca;background:#fff;border-radius:9px;width:100%;box-sizing:border-box}
#bh17RoutineDialog .bh17-frequency{display:grid;grid-template-columns:85px 1fr;gap:9px}
#bh17RoutineDialog .bh17-checkbox{display:flex;align-items:center;gap:9px;font-size:13px;cursor:pointer}
#bh17RoutineDialog .bh17-checkbox input{height:18px;width:18px;accent-color:#315b47}
#bh17RoutineDialog .bh17-actions{display:flex;justify-content:end;gap:8px;margin-top:5px}
#bh17RoutineDialog .bh17-help{font-size:11px;color:#64756a;line-height:1.5}
#app .bh17-task-badge{font-size:10px;display:inline-block;margin-left:5px;padding:2px 6px;border-radius:8px;background:#eaf2e9;color:#44644d;font-weight:550;white-space:nowrap}
#app .bh17-task-badge.sofort{background:#fbe0dd;color:#b33b38}
#app .bh17-task-badge.wichtig{background:#ffebc9;color:#82580d}
#app .bh17-routine-task .bh15-task-jump small{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
`;
document.head.append(css);

const dlg=document.createElement('dialog');
dlg.id='bh17RoutineDialog';
dlg.innerHTML=`<form id="bh17RoutineForm" class="bh17-form">
 <h2 id="bh17RoutineTitle">Routine</h2>
 <div class="bh17-field"><label for="bh17Name">Name</label><input id="bh17Name" maxlength="250" required autocomplete="off"></div>
 <div class="bh17-field"><label for="bh17Every">Wiederholen</label><div class="bh17-frequency"><input id="bh17Every" type="number" min="1" max="10000" step="1" required><select id="bh17Unit"><option value="days">Tage</option><option value="weeks">Wochen</option><option value="months">Monate</option></select></div></div>
 <div class="bh17-field"><label for="bh17Group">Untergruppe</label><select id="bh17Group"><option value="">Direkt unter Routinen</option></select></div>
 <label class="bh17-checkbox" for="bh17Task"><input id="bh17Task" type="checkbox">Auch als Aufgabe führen</label>
 <div id="bh17PriorityContainer" class="bh17-field" hidden><label for="bh17Priority">Priorität der Aufgabe</label><select id="bh17Priority"><option value="">Keine Priorität</option><option value="sofort">Sofort</option><option value="wichtig">Wichtig</option><option value="spaeter">Später</option><option value="warten">Warten</option></select><div class="bh17-help">Ist die Routine fällig, steht sie in „Alle Aufgaben“. Mit „Sofort“ zusätzlich auf der Startseite. Nach dem Abhaken erscheint sie wieder, sobald ihr Intervall abgelaufen ist.</div></div>
 <div class="bh17-actions"><button type="button" class="btn" id="bh17Cancel">Abbrechen</button><button type="submit" class="btn primary">Speichern</button></div>
</form>`;
document.body.append(dlg);
const field=id=>document.getElementById(id);
let editingId=null;
field('bh17Cancel').addEventListener('click',()=>dlg.close());
function drawPriority(){field('bh17PriorityContainer').hidden=!field('bh17Task').checked;}
field('bh17Task').addEventListener('change',drawPriority);

function groupOptions(){
 const groups=Array.isArray(data.routineGroups)?data.routineGroups:[];
 const used=new Set();let out='';
 const add=(parent,depth)=>{
  for(const g of groups.filter(g=>(g.parentId||'')===parent)){
   if(used.has(g.id))continue;used.add(g.id);
   out+=`<option value="${H(g.id)}">${'　'.repeat(Math.min(depth,12))}${H(g.name)}</option>`;
   add(g.id,depth+1);
  }
 };
 add('',0); // Show imported or orphan groups without losing them.
 for(const g of groups)if(!used.has(g.id))out+=`<option value="${H(g.id)}">${H(g.name)}</option>`;
 return '<option value="">Direkt unter Routinen</option>'+out;
}
function startEditor(id,groupId){
 const r=id?(data.routines||[]).find(x=>x.id===id):null;
 if(id&&!r)return;
 editingId=r?.id||null;
 const pref=window.BH11Prefs?.routine||{};
 field('bh17RoutineTitle').textContent=r?'Routine bearbeiten':'Neue Routine';
 field('bh17Name').value=r?.name||'';
 field('bh17Every').value=Math.max(1,Number(r?.every||pref.every||1));
 field('bh17Unit').value=r?.unit||pref.unit||'days';
 field('bh17Group').innerHTML=groupOptions();
 const selected=r?.groupId??groupId??pref.groupId??'';
 field('bh17Group').value=selected;
 if(field('bh17Group').value!==selected)field('bh17Group').value='';
 field('bh17Task').checked=r?routineIsTask(r):false;
 field('bh17Priority').value=r&&routineIsTask(r)?normalizePriority(r.priority):'';
 drawPriority();
 dlg.showModal();field('bh17Name').focus();
}
field('bh17RoutineForm').addEventListener('submit',e=>{
 e.preventDefault();
 const name=field('bh17Name').value.trim(),every=Number(field('bh17Every').value);
 if(!name||!Number.isInteger(every)||every<1||every>10000)return;
 const unit=field('bh17Unit').value,groupId=field('bh17Group').value;
 const asTask=field('bh17Task').checked,priority=asTask?field('bh17Priority').value:'';
 const fields={name,every,unit,groupId,asTask,priority};
 const old=editingId?(data.routines||[]).find(r=>r.id===editingId):null;
 if(old)Object.assign(old,fields);
 else data.routines.push({id:uid(),...fields,lastDone:null});
 window.BH11Prefs?.rememberRoutine?.({every,unit,groupId});
 save();dlg.close();render();notice('Routine gespeichert');
});

// Intercept previous plain-text prompts without changing older event handlers or
// the existing long-press-to-drag gestures.
window.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-action]');if(!b)return;
 const a=b.dataset.action;
 if(a==='routine-add'||a==='routine-edit'){
  e.preventDefault();e.stopImmediatePropagation();
  startEditor(a==='routine-edit'?b.dataset.id:null,b.dataset.groupId||'');
  return;
 }
 if(a==='bh17-routine-open'){
  e.preventDefault();e.stopImmediatePropagation();
  const r=(data.routines||[]).find(r=>r.id===b.dataset.id),priv=privateRoot();
  if(!r||!priv)return;
  panels.routines=true;
  try{localStorage.setItem(PANEL_KEY,JSON.stringify(panels))}catch{}
  openProject(priv.id);
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const panel=app.querySelector('.private-panel[data-panel="routines"]');if(!panel)return;
   panel.open=true;
   const row=[...panel.querySelectorAll('.routine-record')].find(row=>row.querySelector('[data-action="routine-edit"]')?.dataset.id===r.id);
   if(row){row.scrollIntoView({behavior:'smooth',block:'center'});row.classList.add('bh14-target-node')}
   else panel.scrollIntoView({behavior:'smooth',block:'start'});
  }));
 }
},true);

window.BH17={routineIsTask,startEditor};
render();
})();


/* --- next BrainHome module --- */

/* BrainHome 1.8 — manually reset routines while preserving all earlier completed checks.
   Existing cloud format, local storage and tree rendering are unchanged. */
(() => {
'use strict';
const previousRoutineRow=bh09RoutineRow;
bh09RoutineRow=function(r,active){
  const html=previousRoutineRow(r,active);
  if(active)return html;
  const button=`<button type="button" class="mini bh18-routine-reset" data-action="bh18-routine-reset" data-id="${esc(r.id)}" title="Diese Routine jetzt wieder fällig machen">↺ Wieder öffnen</button>`;
  return html.replace(/<\/div>$/,button+'</div>');
};
window.addEventListener('click',event=>{
  const control=event.target.closest?.('[data-action="bh18-routine-reset"]');
  if(!control)return;
  event.preventDefault();event.stopImmediatePropagation();
  const r=(data.routines||[]).find(x=>x.id===control.dataset.id);
  if(!r||routineDue(r))return;
  r.lastDone=null;
  save();render();notice('Routine wieder offen · ↶ macht es rückgängig');
},true);
})();


/* --- next BrainHome module --- */

/* BrainHome 1.9 — Wissensbaum MVP. All records are included in existing export, undo and cloud payload. */
(() => {
'use strict';
const initialNames=['Uni','Weisheiten','Leipzig','Studienstiftung'];
const newid=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():'knowledge-'+Date.now()+'-'+Math.random().toString(36).slice(2);
if(!Array.isArray(data.knowledgeNodes))data.knowledgeNodes=[];
const nodes=()=>data.knowledgeNodes;
const find=id=>nodes().find(n=>n.id===id);
const children=id=>nodes().filter(n=>n.parent===id).sort((a,b)=>(a.order??0)-(b.order??0));
const isUni=n=>{let current=n;const visited=new Set();while(current&&!visited.has(current.id)){visited.add(current.id);if(current.parent===null)return current.name==='Uni';current=find(current.parent)}return false};
function removeOldInterestRoot(){const root=nodes().find(n=>n.parent===null&&n.name==='Interessen');if(!root)return;const roots=children(null).filter(n=>n.id!==root.id);const kids=children(root.id);for(const n of kids){n.parent=null;n.order=roots.length++}data.knowledgeNodes=nodes().filter(n=>n.id!==root.id);save()}

let active=null,editing=null;
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const safe=s=>esc(s||'');
const nav=document.querySelector('nav.tabs');
const tab=document.createElement('button');tab.dataset.tab='knowledge';tab.textContent='Wissensbaum';
const projectTab=nav.querySelector('[data-tab="projects"]');
if(projectTab)projectTab.replaceWith(tab);else nav.append(tab);
// The original navigation binds onclick before this extension loads.
tab.addEventListener('click',e=>{e.stopImmediatePropagation();setTab('knowledge')},true);
const dialog=document.createElement('dialog');dialog.id='bh19Editor';dialog.innerHTML=`<form class="modal" id="bh19Form"><h2 id="bh19Heading">Wissenseintrag</h2><div class="field"><label for="bh19Title">Titel</label><input id="bh19Title" required maxlength="250"></div><div class="field"><label for="bh19Body">Notizen / Zusammenfassung</label><textarea id="bh19Body" rows="11" placeholder="Stichpunkte, Zusammenfassungen, Erkenntnisse …"></textarea></div><div class="field"><label><input type="checkbox" id="bh19Review"> Für tägliche Uni-Wiederholung vormerken</label></div><footer><button type="button" class="btn" id="bh19Cancel">Abbrechen</button><button type="button" class="btn" id="bh19Delete">Löschen</button><button class="btn primary" type="submit">Speichern</button></footer></form>`;
document.body.append(dialog);
const form=dialog.querySelector('form'),title=dialog.querySelector('#bh19Title'),body=dialog.querySelector('#bh19Body'),review=dialog.querySelector('#bh19Review');
dialog.querySelector('#bh19Cancel').onclick=()=>dialog.close();
function edit(id,parent=null){editing=id||null;active=parent;const n=id?find(id):null;title.value=n?.name||'';body.value=n?.body||'';review.checked=!!n?.review;dialog.querySelector('#bh19Heading').textContent=n?'Wissenseintrag bearbeiten':'Wissenseintrag erstellen';dialog.querySelector('#bh19Delete').hidden=!n;review.closest('.field').hidden=!(n?isUni(n):(parent?isUni(find(parent)):false));dialog.showModal();title.focus()}
form.addEventListener('submit',e=>{e.preventDefault();const name=title.value.trim();if(!name)return;if(editing){const n=find(editing);if(!n)return;n.name=name;n.body=body.value;n.review=isUni(n)&&review.checked;n.updatedAt=new Date().toISOString()}else nodes().push({id:newid(),parent:active,name,body:body.value,review:!!(active&&isUni(find(active)))&&review.checked,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),order:nodes().length});save();dialog.close();render()});
dialog.querySelector('#bh19Delete').onclick=()=>{if(!editing)return;const count=(id)=>children(id).reduce((sum,n)=>sum+1+count(n.id),0);if(!confirm(`Diesen Eintrag und ${count(editing)} Unterpunkte löschen?`))return;const ids=new Set([editing]);for(const n of nodes()){let p=n.parent;while(p){if(ids.has(p)){ids.add(n.id);break}p=find(p)?.parent}}data.knowledgeNodes=nodes().filter(n=>!ids.has(n.id));save();dialog.close();render()};
function row(n,depth=0){const kids=children(n.id);const expanded=!n.collapsed;return `<div class="bh19-branch" data-k-branch="${safe(n.id)}" style="margin-left:${Math.min(depth,12)*18}px"><div class="bh19-line" data-k-line="${safe(n.id)}"><button class="bh19-toggle" data-k-toggle="${safe(n.id)}" title="Aufklappen">${kids.length?(expanded?'▾':'▸'):'•'}</button><button class="bh19-name" data-k-edit="${safe(n.id)}" title="Kurz tippen: bearbeiten · lange halten und ziehen: verschieben">${safe(n.name)}</button><button class="mini" data-k-add="${safe(n.id)}" title="Unterpunkt hinzufügen">＋</button></div>${n.body?`<div class="bh19-excerpt">${safe(n.body).slice(0,110)}${n.body.length>110?'…':''}</div>`:''}${expanded?kids.map(x=>row(x,depth+1)).join(''):''}</div>`}
function renderKnowledge(){const app=document.getElementById('app');const roots=children(null);const due=nodes().filter(n=>isUni(n)&&n.review&&n.body&&(!n.reviewedAt||n.reviewedAt.slice(0,10)<today()));const candidate=due.length?due[Math.abs([...today()].reduce((v,c)=>v*31+c.charCodeAt(0),7))%due.length]:null;app.innerHTML=`<section class="bh19-page"><div class="topline"><div><h2>🌱 Dein Wissensbaum</h2><p class="muted">Wissen sammeln, vertiefen und wiederfinden</p></div><button class="btn primary" data-k-add="">＋ Bereich</button></div><div class="bh19-actions"><button class="btn" id="bh19Full">⛶ Baum groß öffnen</button><span class="muted">${nodes().length} Einträge</span></div>${candidate?`<div class="bh19-review"><strong>🎓 Heutige Wiederholung</strong><p>${safe(candidate.name)}</p><button class="btn" data-k-edit="${safe(candidate.id)}">Zusammenfassung öffnen</button><button class="btn" data-k-reviewed="${safe(candidate.id)}">Heute wiederholt ✓</button></div>`:''}<div class="bh19-tree" id="bh19Tree">${roots.map(x=>row(x)).join('')}</div></section>`;
app.querySelector('#bh19Full').onclick=()=>{const d=document.getElementById('bh19FullDialog');d.querySelector('.bh19-zoomcontent').innerHTML=roots.map(x=>row(x)).join('');d.showModal()};}
const fullscreen=document.createElement('dialog');fullscreen.id='bh19FullDialog';fullscreen.innerHTML='<div class="bh19-fullhead"><strong>🌱 Wissensbaum</strong><button class="btn" id="bh19CloseFull">✕ Schließen</button></div><div class="bh19-zoomtools"><button class="btn" id="bh19ZoomOut">−</button><span id="bh19ZoomLabel">100%</span><button class="btn" id="bh19ZoomIn">＋</button><button class="btn" id="bh19ZoomReset">Zurücksetzen</button></div><div class="bh19-canvas" tabindex="0"><div class="bh19-zoomcontent"></div></div>';document.body.append(fullscreen);fullscreen.querySelector('#bh19CloseFull').onclick=()=>fullscreen.close();
let zoom=1;
function setZoom(value){zoom=Math.max(.55,Math.min(2.2,value));const content=fullscreen.querySelector('.bh19-zoomcontent');content.style.zoom=String(zoom);fullscreen.querySelector('#bh19ZoomLabel').textContent=Math.round(zoom*100)+'%'}
fullscreen.querySelector('#bh19ZoomOut').onclick=()=>setZoom(zoom-.15);
fullscreen.querySelector('#bh19ZoomIn').onclick=()=>setZoom(zoom+.15);
fullscreen.querySelector('#bh19ZoomReset').onclick=()=>setZoom(1);

const style=document.createElement('style');style.textContent=`.bh19-page{max-width:1050px;margin:auto}.bh19-actions{display:flex;align-items:center;gap:12px;margin:14px 0}.bh19-tree,.bh19-canvas{background:var(--card,#fff);border:1px solid #a1b9a166;border-radius:16px;padding:16px;overflow:auto}.bh19-branch{min-width:240px}.bh19-line{display:flex;align-items:center;gap:8px;padding:6px 0}.bh19-toggle{border:0;background:transparent;cursor:pointer;color:inherit;width:25px}.bh19-name{border:0;background:transparent;color:inherit;text-align:left;font:inherit;font-weight:600;cursor:pointer;flex:1}.bh19-name:hover{text-decoration:underline}.bh19-excerpt{margin:0 0 8px 34px;white-space:pre-wrap;color:#718578;font-size:.83rem;max-width:700px}.bh19-review{border-radius:12px;background:#dce9df30;padding:16px;margin:14px 0}.bh19-review button{margin-right:8px}#bh19FullDialog{width:95vw;max-width:none;height:90vh;max-height:none;border:0;border-radius:16px;padding:15px}#bh19FullDialog[open]{display:flex;flex-direction:column}.bh19-fullhead{display:flex;align-items:center;justify-content:space-between;padding:8px}.bh19-canvas{flex:1;overflow:auto;touch-action:pan-x pan-y}#bh19Body{min-height:240px}.bh19-zoomtools{display:flex;gap:8px;align-items:center;padding:6px 8px}.bh19-zoomcontent{width:max-content;min-width:100%;transform-origin:top left}`;document.head.append(style);
const previousRender=render;render=function(...args){if(data.tab==='knowledge'){window.BHRoute?.remember?.();document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab==='knowledge'));renderKnowledge();return}return previousRender(...args)};
document.addEventListener('click',e=>{const b=e.target.closest('[data-k-add],[data-k-edit],[data-k-toggle],[data-k-reviewed]');if(!b)return;if(Date.now()<suppressEditUntil&&b.hasAttribute('data-k-edit')){e.preventDefault();e.stopImmediatePropagation();return}e.preventDefault();e.stopImmediatePropagation();if(b.hasAttribute('data-k-add'))edit(null,b.dataset.kAdd||null);else if(b.hasAttribute('data-k-edit'))edit(b.dataset.kEdit);else if(b.hasAttribute('data-k-toggle')){const n=find(b.dataset.kToggle);if(n){n.collapsed=!n.collapsed;save();render();if(fullscreen.open)fullscreen.querySelector('.bh19-zoomcontent').innerHTML=children(null).map(x=>row(x)).join('')}}else if(b.hasAttribute('data-k-reviewed')){const n=find(b.dataset.kReviewed);if(n){n.reviewedAt=new Date().toISOString();save();render()}}},true);
// Long-press reorder within the same parent, compatible with touch and mouse.
let drag=null,dragTimer=null,suppressEditUntil=0;
function clearDrag(){clearTimeout(dragTimer);dragTimer=null;document.querySelectorAll('.bh19-dragging,.bh19-drop-target').forEach(e=>e.classList.remove('bh19-dragging','bh19-drop-target'));drag=null}
function dropTarget(x,y){const line=document.elementFromPoint(x,y)?.closest('[data-k-line]');if(!line||!drag)return null;const target=find(line.dataset.kLine),source=find(drag.id);return target&&source&&target.id!==source.id&&target.parent===source.parent?line:null}
document.addEventListener('pointerdown',e=>{const name=e.target.closest('.bh19-name');if(!name||e.button!==0)return;const id=name.dataset.kEdit;drag={id,x:e.clientX,y:e.clientY,active:false,target:null};dragTimer=setTimeout(()=>{if(!drag||drag.id!==id)return;drag.active=true;name.closest('.bh19-line')?.classList.add('bh19-dragging');navigator.vibrate?.(25)},480)},true);
document.addEventListener('pointermove',e=>{if(!drag)return;if(!drag.active){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>12)clearDrag();return}e.preventDefault();document.querySelectorAll('.bh19-drop-target').forEach(el=>el.classList.remove('bh19-drop-target'));const line=dropTarget(e.clientX,e.clientY);drag.target=line?.dataset.kLine||null;line?.classList.add('bh19-drop-target')},{capture:true,passive:false});
document.addEventListener('pointerup',e=>{if(!drag)return;const d=drag;if(d.active){suppressEditUntil=Date.now()+700;const target=dropTarget(e.clientX,e.clientY);const to=target?.dataset.kLine||d.target;if(to){const source=find(d.id),dest=find(to);if(source&&dest&&source.parent===dest.parent){const list=children(source.parent).filter(n=>n.id!==source.id);const idx=list.findIndex(n=>n.id===to);list.splice(idx,0,source);list.forEach((n,i)=>n.order=i);save();render();if(fullscreen.open)fullscreen.querySelector('.bh19-zoomcontent').innerHTML=children(null).map(n=>row(n)).join('')}}e.preventDefault()}clearDrag()},true);
document.addEventListener('pointercancel',clearDrag,true);
document.addEventListener('click',e=>{if(Date.now()<suppressEditUntil&&e.target.closest('[data-k-edit]')){e.preventDefault();e.stopImmediatePropagation()}},true);
const dragStyle=document.createElement('style');dragStyle.textContent='.bh19-name{touch-action:none;user-select:none;-webkit-user-select:none}.bh19-line.bh19-dragging{opacity:.55;outline:2px dashed #6b937a;border-radius:8px}.bh19-line.bh19-drop-target{background:#b3d6ba66;outline:2px solid #5b8969;border-radius:8px}';document.head.append(dragStyle);
// Seed only when there is no knowledge tree, without touching existing task nodes.
removeOldInterestRoot();
// Knowledge roots are created on the first visit, not during cloud initialization. This avoids making a fresh device look populated before remote restore.
// Existing trees can have custom order; default Uni first for the initial migration only.
if(!localStorage.getItem('brainhome-v19-order-migrated')){const roots=children(null),uni=roots.find(n=>n.name==='Uni');if(uni){const reordered=[uni,...roots.filter(n=>n.id!==uni.id)];reordered.forEach((n,i)=>n.order=i);save()}localStorage.setItem('brainhome-v19-order-migrated','1')}
})();
// Non-destructive one-time tidy-up: rename only the top-level Promotion area.
if(!localStorage.getItem('brainhome-v23-labor-rename')){
 const old=data.nodes.find(n=>n.parent===null&&n.name==='Promotion');
 if(old&&!data.nodes.some(n=>n.parent===null&&n.name==='Labor')){old.name='Labor';save()}
 localStorage.setItem('brainhome-v23-labor-rename','1');
}
// Restore the last page only after the knowledge module has registered its view.
window.BHRoute?.activate?.();
render();




/* BrainHome 2.5 — navigation, true list relocation, task event statistics and notes.
   Kept in app.js (no extra application files). Existing Firebase and node IDs stay intact. */
(() => {
'use strict';
const ACTIVE_ROUTE = 'brainhome-v25-active-route';
const STATS_OPEN = 'brainhome-v25-stats-visible';
const rootRelationship = () => data.nodes.find(n => n.parent===null && /^Beziehung(en)?$/i.test(n.name));
const oldPrivateRoot = () => privateRoot();
const stamp = () => new Date().toISOString();
const isTaskRecord = n => !!n && isTask(n);
const visibleRoute = () => ({tab:data.tab, active:data.tab==='tree'?data.active:null});

// One authoritative route key, restored before the initial 2.5 render. No changes
// to this navigation record are transmitted to Firebase or saved in task history.
function routeSave() {
 const route=visibleRoute();
 if (!['home','projects','tree','inbox','all','history','calendar','search','knowledge'].includes(route.tab)) return;
 try {localStorage.setItem(ACTIVE_ROUTE,JSON.stringify(route));localStorage.setItem('brainhome-v13-last-view',JSON.stringify(route));}catch(e){console.warn('Navigation',e)}
}
function routeRestore() {
 try {
  const route=JSON.parse(localStorage.getItem(ACTIVE_ROUTE)||localStorage.getItem('brainhome-v13-last-view')||'null');
  if(!route || !['home','projects','tree','inbox','all','history','calendar','search','knowledge'].includes(route.tab))return;
  if(route.tab==='tree'){
   const root=get(route.active);
   if(!root || root.parent!==null)return;
   data.active=root.id;
  }
  data.tab=route.tab;
 } catch(e){console.warn('Navigation wiederherstellen',e)}
}
routeRestore();

// Split the *real* gift and song panels by owner. No duplicate lists or cloned
// records; all editing, checkboxes, history and undo use the original arrays.
function moveActualPanels() {
 if(data.tab!=='tree')return;
 const root=get(data.active),rel=rootRelationship(),priv=oldPrivateRoot();
 if(!root)return;
 const target=document.querySelector('#app');
 if(rel && root.id===rel.id){
   const div=document.createElement('div');div.innerHTML=specialsHTML();
   const panels=div.querySelectorAll('details[data-panel="gifts"],details[data-panel="songs"]');
   if(!panels.length)return;
   const section=document.createElement('section');section.className='bh25-relationship-lists';
   section.innerHTML='<h3>Listen zu Beziehungen</h3>';
   const wrap=document.createElement('div');wrap.className='specials';
   for(const panel of panels)wrap.append(panel);
   section.append(wrap);target.append(section);
 }
 if(priv && root.id===priv.id){
   target.querySelectorAll('details[data-panel="gifts"],details[data-panel="songs"]').forEach(panel=>panel.remove());
 }
}
function ensureCategory(root,name) {
 let existing=data.nodes.find(n=>n.parent===root.id&&n.name===name&&isCategory(n));
 if(existing)return existing;
 existing={id:uid(),parent:root.id,name,kind:'category',checkable:false,done:false,priority:'',due:'',notes:'',collapsed:false,userCreated:true,createdAt:stamp()};
 data.nodes.push(existing);return existing;
}
// Idempotent migration. Preserve every existing subnode, note and task ID.
function migrateRelationshipLists() {
 const rel=rootRelationship();if(!rel)return;
 const before=JSON.stringify(data.nodes);
 const priv=oldPrivateRoot();
 const names=['Aktivitäten','Bastelideen','Erziehung','Geschenke','Lagerfeuerlieder'];
 for(const name of names){
  let candidates=data.nodes.filter(n=>n.name===name && isCategory(n) && (n.parent===rel.id || n.parent===priv?.id || n.privateSection===true));
  let target=candidates.find(n=>n.parent===rel.id) || candidates.find(n=>!n.privateSection) || candidates[0];
  if(!target)target=ensureCategory(rel,name);
  target.parent=rel.id;
  // Previous v2.4 placeholders must not keep the wrong "Privat" notice.
  if(target.notes==='Bestehende Speziallisten bleiben weiterhin unter Privat erreichbar.')target.notes='';
  delete target.privateSection;
  if(name==='Geschenke'||name==='Lagerfeuerlieder')target.collapsed=true;
  for(const duplicate of candidates){
   if(duplicate.id===target.id)continue;
   // Never throw away a meaningful user entry merely because names match.
   for(const child of data.nodes.filter(n=>n.parent===duplicate.id))child.parent=target.id;
   if(duplicate.notes?.trim() && duplicate.notes!=='Bestehende Speziallisten bleiben weiterhin unter Privat erreichbar.') {
     target.notes=[target.notes,duplicate.notes].filter(Boolean).join('\n\n');
   }
   data.nodes=data.nodes.filter(n=>n.id!==duplicate.id);
  }
 }
 const giftCategory=data.nodes.find(n=>n.parent===rel.id&&n.name==='Geschenke'&&isCategory(n));
 if(giftCategory)for(const gift of data.nodes.filter(isGift))gift.parent=giftCategory.id;
 if(before!==JSON.stringify(data.nodes))save();
}
migrateRelationshipLists();
// Gift and song panels have been moved to Relationships. Hide only their
// empty tree placeholders; any user-created task children keep them visible.
const oldSpecialNode = isSpecialTreeNode;
isSpecialTreeNode=function(n){
 const rel=rootRelationship();
 if(rel && n?.parent===rel.id && isCategory(n) && ['Geschenke','Lagerfeuerlieder'].includes(n.name)){
  const meaningful=!!n.notes?.trim() || data.nodes.some(x=>x.parent===n.id && !isGift(x));
  if(!meaningful)return true;
 }
 return oldSpecialNode(n);
};

// Task timeline: true creation and completion timestamps, not total inventory.
if(!Array.isArray(data.taskEvents))data.taskEvents=[];
let known=new Map((data.nodes||[]).map(n=>[n.id,{task:isTaskRecord(n),done:!!n.done}]));
const originalSave=save;
save=function(...args){
 if(!Array.isArray(data.taskEvents))data.taskEvents=[];
 // New gifts created through the legacy editor also belong to Relationships.
 const rel=rootRelationship();
 const giftBucket=rel&&data.nodes.find(n=>n.parent===rel.id&&n.name==='Geschenke'&&isCategory(n));
 if(giftBucket)for(const n of data.nodes)if(isGift(n)&&n.parent!==giftBucket.id)n.parent=giftBucket.id;
 const updated=new Map();
 let change=false;
 for(const n of data.nodes){
  const task=isTaskRecord(n),prior=known.get(n.id),done=!!n.done;
  if(task&&(!prior||!prior.task)){
    // Prior unknown historical tasks stay undated; conversions and new tasks
    // get a real creation date at the moment we observe the transition.
    if(!n.createdAt)n.createdAt=stamp();
    data.taskEvents.push({id:uid(),type:'created',taskId:n.id,name:n.name,at:n.createdAt,source:n.parent==='inbox'?'inbox':'tree'});change=true;
  }
  if(task && prior && prior.task && !prior.done && done){
    data.taskEvents.push({id:uid(),type:'completed',taskId:n.id,name:n.name,at:n.completedAt||stamp()});change=true;
  }
  if(task && (!prior || !prior.task) && done){
    data.taskEvents.push({id:uid(),type:'completed',taskId:n.id,name:n.name,at:n.completedAt||stamp()});change=true;
  }
  updated.set(n.id,{task,done});
 }
 known=updated;
 return originalSave(...args);
};
function resetKnown(){known=new Map((data.nodes||[]).map(n=>[n.id,{task:isTaskRecord(n),done:!!n.done}]));}
// Ensure undo/redo and cloud replacement do not generate fictional events.
const prevApply=window.BH10?.applyData;
if(prevApply){window.BH10.applyData=function(payload){const route=visibleRoute();const result=prevApply(payload);resetKnown();
 if(route.tab==='tree'&&get(route.active)) {data.tab='tree';data.active=route.active;}
 else if(['home','projects','inbox','all','history','calendar','search','knowledge'].includes(route.tab))data.tab=route.tab;
 routeSave();render();return result;};}

// Completion without an assignment: discard Inbox capture. A capture explicitly
// converted into a task is genuinely completed and appears in timeline+history.
window.addEventListener('click',event=>{
 const control=event.target.closest?.('[data-action="bh12-inbox-discard"]');
 if(!control)return;
 const n=get(control.dataset.id);if(!n||n.parent!=='inbox')return;
 event.preventDefault();event.stopImmediatePropagation();
 if(isTaskRecord(n)){
   setDone(n.id,true); // Existing completion path and new timeline are preserved.
   notice('Aufgabe erledigt und in der Statistik erfasst');
 }else{
   if(descendants(n.id).length){notice('Bitte zuerst die Unterpunkte einsortieren.');return;}
   data.nodes=data.nodes.filter(item=>item.id!==n.id);save();render();notice('Inbox-Eintrag entfernt');
 }
},true);
// Legacy Inbox and overview draw their own markup; keep checkbox behavior
// dynamic so tasks get a proper accessible description.
function adjustInbox() {
 if(data.tab!=='inbox')return;
 const host=document.getElementById('app');
 for(const checkbox of host.querySelectorAll('[data-action="bh12-inbox-discard"]')){
  const item=get(checkbox.dataset.id);if(!item)continue;
  if(item.done){checkbox.closest('.bh12-inbox-item')?.remove();continue;}
  const task=isTaskRecord(item);
  checkbox.title=task?'Als Aufgabe erledigen und für Statistik zählen':'Notiz aus Inbox entfernen';
  checkbox.setAttribute('aria-label',checkbox.title);
  if(task){const row=checkbox.closest('.bh12-inbox-item');const title=row?.querySelector('strong');if(title&&!row.querySelector('.bh25-task-chip'))title.insertAdjacentHTML('afterend',' <small class="bh25-task-chip">Aufgabe</small>');}
 }
}

// Notes live on the original root node, synced by the existing cloud export.
const dlg=document.createElement('dialog');dlg.className='bh25-notes-dialog';dlg.innerHTML=`<form class="modal" id="bh25NotesForm"><h2 id="bh25NotesHeading">Lager</h2><label class="field">Lager<textarea id="bh25NotesBody" rows="12" placeholder="Gedanken, Ideen, Zusammenfassungen …"></textarea></label><footer><button type="button" id="bh25NotesCancel" class="btn">Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer></form>`;
document.body.append(dlg);
let notesRoot=null;
dlg.querySelector('#bh25NotesCancel').onclick=()=>dlg.close();
dlg.querySelector('form').addEventListener('submit',e=>{e.preventDefault();const root=get(notesRoot);if(root){root.notes=dlg.querySelector('#bh25NotesBody').value;save();render();notice('Bereichsnotizen gespeichert')}dlg.close()});
function addNotesButton() {
 if(data.tab!=='tree')return;
 const root=get(data.active),bar=document.querySelector('#app .topline');if(!root||!bar)return;
 if(bar.querySelector('[data-bh25-notes]'))return;
 const button=document.createElement('button');button.type='button';button.className='btn bh25-notes-button';button.dataset.bh25Notes=root.id;
 button.textContent='📦 Lager'+(root.notes?.trim()?' ✓':'');button.title='Lager für '+root.name;bar.append(button);
}
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-bh25-notes]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();const root=get(b.dataset.bh25Notes);if(!root)return;
 notesRoot=root.id;dlg.querySelector('#bh25NotesHeading').textContent='📝 '+root.name+' · Lager';dlg.querySelector('#bh25NotesBody').value=root.notes||'';dlg.showModal();},true);
// Gift and songs quick links must now navigate to their actual visible owner.
window.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-action]');if(!b)return;
 const action=b.dataset.action;
 if(action==='v1-gift-open' || (action==='v1-panel'&&['gifts','songs'].includes(b.dataset.id))){
  const rel=rootRelationship();if(!rel)return;
  e.preventDefault();e.stopImmediatePropagation();
  const panel=action==='v1-gift-open'?'gifts':b.dataset.id;
  panels[panel]=true;localStorage.setItem(PANEL_KEY,JSON.stringify(panels));openProject(rel.id);
  requestAnimationFrame(()=>document.querySelector(`[data-panel="${panel}"]`)?.scrollIntoView({block:'start',behavior:'smooth'}));
 }
},true);

// The statistical report is hidden by default. It is shown only inside Erledigt
// and includes real time-based incoming/completed counts.
// The completed series is always visible; the incoming series is opt-in.
let statsShowIncoming=false;
let statsPeriod='week',statsOffset=0;
const dayKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function isoWeek(date){
 const d=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()));
 d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7));
 const year=d.getUTCFullYear(),first=new Date(Date.UTC(year,0,1));
 return {number:Math.ceil((((d-first)/86400000)+1)/7),year};
}
function statsSlots(){
 const today=new Date();today.setHours(12,0,0,0);
 let slots=[],title='';
 if(statsPeriod==='week'){
  const start=new Date(today);start.setDate(today.getDate()-((today.getDay()+6)%7)+7*statsOffset);
  for(let i=0;i<7;i++){const d=new Date(start);d.setDate(start.getDate()+i);slots.push({key:dayKey(d),label:['Mo','Di','Mi','Do','Fr','Sa','So'][i]});}
  const kw=isoWeek(start);title=`KW ${kw.number} · ${kw.year}`;
 }else if(statsPeriod==='month'){
  const start=new Date(today.getFullYear(),today.getMonth()+statsOffset,1,12);
  const days=new Date(start.getFullYear(),start.getMonth()+1,0).getDate();
  for(let i=1;i<=days;i++){const d=new Date(start.getFullYear(),start.getMonth(),i,12);slots.push({key:dayKey(d),label:String(i)});}
  title=start.toLocaleDateString('de-DE',{month:'long',year:'numeric'});
 }else{
  const year=today.getFullYear()+statsOffset;
  for(let month=0;month<12;month++){const d=new Date(year,month,1,12);slots.push({key:year+'-'+String(month+1).padStart(2,'0'),label:d.toLocaleDateString('de-DE',{month:'short'}).replace('.','')});}
  title=String(year);
 }
 const totals=new Map(slots.map(item=>[item.key,{incoming:0,outgoing:0}]));
 const keyFor=raw=>{const d=new Date(raw);if(!Number.isFinite(d.getTime()))return null;return statsPeriod==='year'?`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`:dayKey(d)};
 const registered=new Set();
 for(const event of data.taskEvents||[]){
  if(!event?.at||!['created','completed'].includes(event.type))continue;
  if(event.type==='completed')registered.add(event.taskId);
  const slot=totals.get(keyFor(event.at));if(slot)slot[event.type==='created'?'incoming':'outgoing']++;
 }
 for(const node of data.nodes){
  if(!isTaskRecord(node)||!node.done||!node.completedAt||registered.has(node.id))continue;
  const slot=totals.get(keyFor(node.completedAt));if(slot)slot.outgoing++;
 }
 for(const event of data.completionLog||[]){
  if(!event?.at||!['routine','gift','prep'].includes(event.kind))continue;
  const slot=totals.get(keyFor(event.at));if(slot)slot.outgoing++;
 }
 const all=slots.map(slot=>({...slot,...totals.get(slot.key)}));
 return {all,title,incoming:all.reduce((sum,s)=>sum+s.incoming,0),outgoing:all.reduce((sum,s)=>sum+s.outgoing,0)};
}
function reportHTML(){
 const {all,title,incoming,outgoing}=statsSlots();
 const max=Math.max(1,...all.map(x=>statsShowIncoming?Math.max(x.incoming,x.outgoing):x.outgoing));
 const bars=all.map(s=>{
  const inBar=statsShowIncoming?`<span class="bh26-bar bh26-in" style="height:${s.incoming?Math.max(3,Math.round(s.incoming/max*78)):2}px" aria-hidden="true"></span>`:'';
  const doneBar=`<span class="bh26-bar bh26-done" style="height:${s.outgoing?Math.max(3,Math.round(s.outgoing/max*78)):2}px" aria-hidden="true"></span>`;
  const number=statsShowIncoming?`${s.incoming||''}${s.incoming||s.outgoing?' / ':''}${s.outgoing||''}`:(s.outgoing||'');
  return `<div class="bh26-slot" title="${esc(s.key)}: ${s.outgoing} erledigt${statsShowIncoming?', '+s.incoming+' hinzugefügt':''}"><span class="bh26-value">${esc(number)}</span><div class="bh26-pair">${inBar}${doneBar}</div><span class="bh26-label">${esc(s.label)}</span></div>`;
 }).join('');
 const periodButtons=[['week','Woche'],['month','Monat'],['year','Jahr']].map(([id,label])=>`<button type="button" data-bh25-period="${id}" aria-pressed="${statsPeriod===id}" class="bh26-period">${label}</button>`).join('');
 return `<section class="bh26-report"  aria-label="Aufgabenstatistik">
 <div class="bh26-top"><strong>Erledigte Aufgaben</strong><div class="bh26-periods" role="group" aria-label="Zeitraum">${periodButtons}</div></div>
 <div class="bh26-nav"><button type="button" data-bh25-shift="-1" aria-label="Vorheriger Zeitraum">‹</button><span>${esc(title)}</span><button type="button" data-bh25-shift="1" aria-label="Nächster Zeitraum">›</button></div>
 <div class="bh26-scroller"><div class="bh26-bars bh26-${statsPeriod}">${bars}</div></div>
 <div class="bh26-bottom"><span class="bh26-done-total">✓ ${outgoing} erledigt</span>${statsShowIncoming?`<span class="bh26-in-total">＋ ${incoming} hinzugefügt</span>`:''}<button class="bh26-in-toggle" type="button" data-bh25-stats-toggle aria-pressed="${statsShowIncoming}">${statsShowIncoming?'✓ Hinzugefügte sichtbar':'＋ Hinzugefügte anzeigen'}</button></div>
 </section>`;
}
function adjustHistory(){
 if(data.tab!=='history')return;
 const history=document.querySelector('#app .bh13-history');if(!history)return;
 history.querySelector('.bh13-chart')?.remove();history.querySelector('.bh24-flow')?.remove();
 const headline=history.querySelector('h2');if(!headline)return;
 headline.insertAdjacentHTML('afterend',reportHTML());
 // Reopened tasks continue to have their former completion events.
 const done=new Set(data.nodes.filter(n=>isTaskRecord(n)&&n.done).map(n=>n.id));
 const old=(data.taskEvents||[]).filter(e=>e.type==='completed'&&!done.has(e.taskId));
 if(old.length){const section=document.createElement('section');section.className='bh25-past-completions';section.innerHTML='<h3>Frühere Abschlüsse (erneut geöffnet)</h3>'+old.slice().reverse().map(e=>`<div class="task"><span class="history-check">✓</span><div class="detail"><strong>${esc(e.name)}</strong><small>${esc(e.at.slice(0,10))}</small></div></div>`).join('');history.append(section)}
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-bh25-stats-toggle],[data-bh25-period],[data-bh25-shift]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(b.hasAttribute('data-bh25-stats-toggle'))statsShowIncoming=!statsShowIncoming;
 if(b.hasAttribute('data-bh25-period')){statsPeriod=b.dataset.bh25Period;statsOffset=0}
 if(b.hasAttribute('data-bh25-shift'))statsOffset+=Number(b.dataset.bh25Shift);
 render();
},true);


// Studienstiftung: nested projects and dated events, stored as existing nodes.
// Appointments are non-checkable entries, so a calendar event does not distort
// the completion statistic. Every entry retains its ordinary node ID and notes.
const foundationRoot=()=>data.nodes.find(n=>n.parent===null && /^Studienstiftung(?: des deutschen Volkes)?$/i.test(n.name));
// v2.7: folders from 2.6 are internal storage containers, NEVER visible tree branches.
const foundationTreeSpecial=isSpecialTreeNode;
isSpecialTreeNode=function(n){
 const root=foundationRoot();
 if(root && rootOf(n)?.id===root.id){
  if(n.appointment)return true;
  if(n.parent===root.id && isCategory(n) && ['Projekte','Termine'].includes(n.name))return true;
 }
 return foundationTreeSpecial(n);
};
function foundationFolder(name){
 const root=foundationRoot();if(!root)return null;
 return data.nodes.find(n=>n.parent===root.id && isCategory(n) && n.name===name)||null;
}
function ensureFoundationFolders(){
 const root=foundationRoot();if(!root)return;
 let changed=false;
 for(const name of ['Projekte','Termine']){
  if(foundationFolder(name))continue;
  data.nodes.push({id:uid(),parent:root.id,name,kind:'category',checkable:false,done:false,priority:'',due:'',notes:'',collapsed:false,userCreated:true});changed=true;
 }
 if(changed)save();
}
const foundationDialog=document.createElement('dialog');
foundationDialog.className='bh26-appointment-dialog';
foundationDialog.innerHTML=`<form class="modal" id="bh26AppointmentForm"><h2 id="bh26AppointmentTitle">Termin eintragen</h2>
<div class="field"><label for="bh26AppointmentName">Termin</label><input id="bh26AppointmentName" maxlength="250" required autocomplete="off"></div>
<div class="field"><label for="bh26AppointmentDate">Datum</label><input type="date" id="bh26AppointmentDate" required></div>
<div class="field"><label for="bh26AppointmentTime">Uhrzeit (optional)</label><input type="time" id="bh26AppointmentTime"></div>
<div class="field"><label for="bh26AppointmentParent">Zuordnung</label><select id="bh26AppointmentParent"></select></div>
<div class="field"><label for="bh26AppointmentNotes">Lager (optional)</label><textarea id="bh26AppointmentNotes" rows="3"></textarea></div>
<footer><button type="button" class="btn" data-bh26-appointment-cancel>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer></form>`;
document.body.append(foundationDialog);
let editingAppointment=null;
const fld=id=>foundationDialog.querySelector('#'+id);
function foundationBranches(){
 const root=foundationRoot();if(!root)return[];
 const results=[],pending=[root],seen=new Set();
 while(pending.length){const parent=pending.shift();if(seen.has(parent.id))continue;seen.add(parent.id);
  for(const child of kids(parent.id))if(isCategory(child)){
   results.push(child);pending.push(child);
  }
 }
 return results;
}
function openFoundationAppointment(id=null){
 ensureFoundationFolders();const entry=id?get(id):null;
 editingAppointment=entry?.id||null;
 const container=foundationFolder('Projekte'),dates=foundationFolder('Termine');
 const choices=foundationBranches().filter(n=>n.id===dates?.id || n.id===container?.id || (container && (n.parent===container.id || descendants(container.id).includes(n.id))) || n.id===entry?.parent);
 fld('bh26AppointmentParent').replaceChildren(...choices.map(n=>new Option(path(n),n.id)));
 fld('bh26AppointmentParent').value=entry?.parent||foundationFolder('Termine')?.id||foundationRoot()?.id;
 fld('bh26AppointmentName').value=entry?.name||'';
 fld('bh26AppointmentDate').value=entry?.due||'';
 fld('bh26AppointmentTime').value=entry?.appointmentTime||'';
 fld('bh26AppointmentNotes').value=entry?.notes||'';
 fld('bh26AppointmentTitle').textContent=entry?'Termin bearbeiten':'Termin eintragen';
 foundationDialog.showModal();fld('bh26AppointmentName').focus();
}
foundationDialog.querySelector('[data-bh26-appointment-cancel]').onclick=()=>foundationDialog.close();
foundationDialog.querySelector('form').addEventListener('submit',e=>{
 e.preventDefault();const root=foundationRoot();if(!root)return;
 const name=fld('bh26AppointmentName').value.trim(),due=fld('bh26AppointmentDate').value;
 const parent=fld('bh26AppointmentParent').value;
 if(!name||!due||!foundationBranches().some(n=>n.id===parent))return;
 const fields={name,due,parent,notes:fld('bh26AppointmentNotes').value,appointment:true,appointmentTime:fld('bh26AppointmentTime').value,kind:'list',checkable:false,done:false,priority:''};
 if(editingAppointment){const n=get(editingAppointment);if(n)Object.assign(n,fields)}
 else data.nodes.push({id:uid(),collapsed:false,...fields});
 save();foundationDialog.close();render();notice('Termin gespeichert');
});
function foundationPanelRows(parentId,depth=0,seen=new Set()){
 if(depth>10||seen.has(parentId))return '';
 const visited=new Set(seen);visited.add(parentId);
 return kids(parentId).filter(n=>!n.appointment).map(n=>{
  const children=foundationPanelRows(n.id,depth+1,visited);
  return `<div class="bh27-project-row" style="--depth:${depth}">
   <div class="bh27-project-line"><span class="bh27-project-title">${isCategory(n)?'▣ ':isTask(n)?'□ ':'• '}${esc(n.name)}</span>
   ${n.due?`<small>📅 ${esc(n.due)}</small>`:''}<button type="button" class="mini" data-bh27-project-edit="${esc(n.id)}" aria-label="Projekt bearbeiten">✎</button>
   <button type="button" class="mini" data-bh27-project-sub="${esc(n.id)}" aria-label="Unterprojekt hinzufügen">＋</button></div>
   ${n.notes?.trim()?`<small class="bh27-project-note">${esc(n.notes)}</small>`:''}${children}
  </div>`;
 }).join('');
}
function foundationPanel(){
 const root=foundationRoot();if(!root)return '';
 const projects=foundationFolder('Projekte'),appointments=data.nodes.filter(n=>n.appointment && n.due && rootOf(n)?.id===root.id && !n.archived)
 .sort((a,b)=>(a.due+'T'+(a.appointmentTime||'00:00')).localeCompare(b.due+'T'+(b.appointmentTime||'00:00')));
 return `<section class="bh27-foundation-panel" aria-label="Studienstiftung Notizen und Projekte">
  <section class="bh27-foundation-notes"><h3>📦 Lager</h3><textarea id="bh27FoundationNotes" rows="5" placeholder="Deine Gedanken zur Studienstiftung …">${esc(root.notes||'')}</textarea><button class="btn" type="button" data-bh27-save-notes>Lager speichern</button></section>
  <section class="bh27-foundation-projects"><div class="bh27-foundation-heading"><h3>▣ Projekte</h3><button class="btn" type="button" data-bh27-add-project="${esc(projects?.id||'')}">＋ Projekt</button></div>
   ${projects?foundationPanelRows(projects.id):''}${projects&&!kids(projects.id).length?'<p class="muted">Hier kannst du eigene Projekte anlegen.</p>':''}</section>
  <section class="bh27-foundation-appointments"><div class="bh27-foundation-heading"><h3>📅 Termine</h3><button class="btn" type="button" data-bh27-add-appointment>＋ Termin</button></div>
   ${appointments.map(n=>`<button type="button" class="bh27-appointment-row" data-bh27-edit-appointment="${esc(n.id)}"><time>${esc(new Date(n.due+'T12:00:00').toLocaleDateString('de-DE',{day:'2-digit',month:'short',year:'numeric'}))}${n.appointmentTime?' · '+esc(n.appointmentTime):''}</time><span>${esc(n.name)}</span><span>✎</span></button>`).join('')||'<p class="muted">Noch keine Termine eingetragen.</p>'}</section>
 </section>`;
}
function addFoundationUI(){
 const root=foundationRoot();if(!root||data.tab!=='tree'||data.active!==root.id)return;
 ensureFoundationFolders();
 const host=document.querySelector('#app');if(!host)return;
 host.querySelectorAll('[data-bh26-add-project],[data-bh26-add-date],.bh26-foundation-dates,.bh27-foundation-panel').forEach(n=>n.remove());
 host.querySelector('[data-bh25-notes]')?.remove();
 host.insertAdjacentHTML('beforeend',foundationPanel());
}
// Existing v2.6 projects and appointments retain their node IDs, descendants, dates,
// notes, cloud history and backup representation. Only their VIEW changes.
const foundationProjectDialog=document.createElement('dialog');
foundationProjectDialog.className='bh27-project-dialog';
foundationProjectDialog.innerHTML=`<form class="modal" id="bh27ProjectForm"><h2 id="bh27ProjectHeading">Projekt anlegen</h2><label class="field">Projektname<input id="bh27ProjectName" maxlength="250" required></label><label class="field">Unterprojekt von<select id="bh27ProjectParent"></select></label><label class="field">Lager<textarea id="bh27ProjectNotes" rows="4"></textarea></label><footer><button type="button" class="btn" data-bh27-project-cancel>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer></form>`;
document.body.append(foundationProjectDialog);
let editingFoundationProject=null;
function openFoundationProject(id=null,parentId=null){
 ensureFoundationFolders();const current=id?get(id):null,container=foundationFolder('Projekte');if(!container)return;
 editingFoundationProject=current?.id||null;
 const categories=[container];const visit=(parent,seen=new Set())=>{if(seen.has(parent.id))return;seen.add(parent.id);for(const n of kids(parent.id))if(isCategory(n)){categories.push(n);visit(n,seen)}};visit(container);
 const select=foundationProjectDialog.querySelector('#bh27ProjectParent');
 select.replaceChildren(...categories.filter(n=>!current||n.id!==current.id&&!descendants(current.id).includes(n.id)).map(n=>new Option(n.id===container.id?'Projekte':path(n).replace(/^.*?Projekte › /,''),n.id)));
 select.value=current?.parent||parentId||container.id;
 foundationProjectDialog.querySelector('#bh27ProjectHeading').textContent=current?'Projekt bearbeiten':'Projekt anlegen';
 foundationProjectDialog.querySelector('#bh27ProjectName').value=current?.name||'';
 foundationProjectDialog.querySelector('#bh27ProjectNotes').value=current?.notes||'';
 foundationProjectDialog.showModal();
}
foundationProjectDialog.querySelector('[data-bh27-project-cancel]').onclick=()=>foundationProjectDialog.close();
foundationProjectDialog.querySelector('form').addEventListener('submit',e=>{
 e.preventDefault();const container=foundationFolder('Projekte'),name=foundationProjectDialog.querySelector('#bh27ProjectName').value.trim(),parent=foundationProjectDialog.querySelector('#bh27ProjectParent').value;
 if(!container||!name||!get(parent))return;
 const fields={name,parent,notes:foundationProjectDialog.querySelector('#bh27ProjectNotes').value,kind:'category',checkable:false,done:false,priority:''};
 if(editingFoundationProject){const n=get(editingFoundationProject);if(n)Object.assign(n,fields)}
 else data.nodes.push({id:uid(),collapsed:false,userCreated:true,...fields});
 save();foundationProjectDialog.close();render();notice('Projekt gespeichert');
});

document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-bh27-add-project],[data-bh27-project-sub],[data-bh27-project-edit],[data-bh27-add-appointment],[data-bh27-edit-appointment],[data-bh27-save-notes]');
 if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(b.hasAttribute('data-bh27-add-project'))openFoundationProject(null,b.dataset.bh27AddProject);
 if(b.hasAttribute('data-bh27-project-sub'))openFoundationProject(null,b.dataset.bh27ProjectSub);
 if(b.hasAttribute('data-bh27-project-edit'))openFoundationProject(b.dataset.bh27ProjectEdit);
 if(b.hasAttribute('data-bh27-add-appointment'))openFoundationAppointment();
 if(b.hasAttribute('data-bh27-edit-appointment'))openFoundationAppointment(b.dataset.bh27EditAppointment);
 if(b.hasAttribute('data-bh27-save-notes')){const root=foundationRoot();if(root){root.notes=document.getElementById('bh27FoundationNotes')?.value||'';save();render();notice('Notizen gespeichert')}}
},true);
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-bh26-add-project],[data-bh26-add-date],[data-bh26-edit-date]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(b.hasAttribute('data-bh26-add-date')){openFoundationAppointment();return;}
 if(b.hasAttribute('data-bh26-edit-date')){openFoundationAppointment(b.dataset.bh26EditDate);return;}
 const folder=foundationFolder('Projekte');if(!folder)return;
 openEditor(null,folder.id);
 $('kind').value='category';$('priority').value='';$('checkable').checked=false;updateEditorFields();
},true);
// Keep the correct page even after legacy render wrappers and cloud replacement.
const beforeRender=render;
render=function(...args){
 // Initialize the new folders only when Studienstiftung is actually opened.
 // Doing it at application boot could make a fresh device look nonempty before Cloud restore.
 if(data.tab==='tree' && data.active===foundationRoot()?.id)ensureFoundationFolders();
 const result=beforeRender(...args);
 adjustInbox();addNotesButton();moveActualPanels();adjustHistory();addFoundationUI();
 resetKnown();
 if(!document.querySelector('#bh19FullDialog')?.open)routeSave();
 return result;
};
const priorSetTab=setTab;setTab=function(t){const result=priorSetTab(t);routeSave();return result;};
const priorOpen=openProject;openProject=function(id){const result=priorOpen(id);routeSave();return result;};
// Extra restoration before the first useful render and on pageshow (bfcache).
routeRestore();render();
window.addEventListener('pageshow',e=>{if(e.persisted){routeRestore();render()}});
window.BH25={getRoute:visibleRoute,statsSlots,rerender:()=>render()};
const style=document.createElement('style');style.textContent=`
.bh25-relationship-lists{margin-top:18px}.bh25-relationship-lists h3{margin:0 0 10px}
.bh25-notes-button{margin:8px 0}.bh25-task-chip{display:inline-block;color:#397c56;font-size:.72rem;border:1px solid #b8d0bc;border-radius:10px;padding:1px 6px}.bh25-notes-dialog{max-width:min(94vw,640px)}.bh25-notes-dialog textarea{min-height:220px;width:100%}.bh25-past-completions{margin-top:22px}
.bh26-report{background:#fafdf9;border:1px solid #dbe7db;border-radius:13px;padding:12px 11px;margin:6px 0 15px;color:#355c43}
.bh26-top,.bh26-bottom{display:flex;align-items:center;justify-content:space-between;gap:9px;flex-wrap:wrap}
.bh26-top strong{font-size:12px}.bh26-periods{display:flex;gap:4px}
.bh26-period{border:1px solid #d9e6d7;background:#f4f8f2;color:#456950;font-size:11px;padding:6px 10px;border-radius:8px;min-height:30px}
.bh26-period[aria-pressed="true"]{background:#315b42;color:#fff;border-color:#315b42;box-shadow:0 0 0 1px #315b42}
.bh26-nav{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 0 4px;font-size:12px;color:#496a55;font-weight:600}
.bh26-nav button{background:transparent;border:0;color:#54775e;padding:5px 10px;font-size:19px;min-width:34px}
.bh26-scroller{overflow-x:auto;scrollbar-width:thin;touch-action:pan-x}
.bh26-bars{display:flex;align-items:flex-end;width:100%;height:122px;gap:3px;padding:5px 0 1px;border-bottom:1px solid #dbe7db}
.bh26-bars.bh26-month{min-width:430px}
.bh26-slot{min-width:0;flex:1;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:3px}
.bh26-value{height:11px;font-size:9px;color:#355c43;line-height:11px;white-space:nowrap}
.bh26-pair{height:79px;display:flex;align-items:flex-end;justify-content:center;gap:2px;width:100%}
.bh26-bar{display:block;min-width:3px;width:min(38%,22px);border-radius:4px 4px 1px 1px}
.bh26-bar.bh26-done{background:#689977}.bh26-bar.bh26-in{background:#202620}
.bh26-label{height:13px;font-size:9px;line-height:13px;color:#72917b;white-space:nowrap}
.bh26-bottom{padding-top:10px;justify-content:flex-start;font-size:11px}
.bh26-done-total{font-weight:650;color:#397c56}.bh26-in-total{font-weight:600;color:#202620}
.bh26-in-toggle{margin-left:auto;font-size:11px;background:#f0f6ef;color:#3d674b;border:1px solid #d3e3d4;border-radius:8px;padding:6px 9px;min-height:30px}
.bh26-in-toggle[aria-pressed="true"]{background:#e3efe5;border-color:#90b398}
.bh26-color{display:flex;align-items:center;gap:5px;font-size:10px;color:#687e6c}
.bh26-color input{width:26px;height:23px;padding:0;border:0;background:transparent}
.bh26-foundation-actions{display:flex;gap:6px;flex-wrap:wrap;margin:7px 0}
.bh26-foundation-actions .btn{font-size:12px;padding:7px 9px}
.bh26-foundation-dates{background:#f6f0fb;border:1px solid #dacbe9;border-radius:12px;margin:9px 0 13px;padding:10px}
.bh26-foundation-dates h3{font-size:12px;font-weight:680;margin:0 0 6px;color:#69548f}
.bh26-foundation-date{width:100%;border:0;border-top:1px solid #e5d9ee;background:transparent;display:flex;align-items:center;gap:10px;text-align:left;padding:7px 1px;font-size:12px;color:#514165}
.bh26-foundation-date time{white-space:nowrap;min-width:106px;color:#796394;font-size:11px}
.bh26-foundation-date span:nth-child(2){flex:1}.bh26-foundation-date:hover{background:#ede3f5}
@media(max-width:460px){.bh26-foundation-date{flex-wrap:wrap;gap:3px 8px}.bh26-foundation-date time{min-width:0}.bh26-foundation-actions{width:100%}}

.bh27-foundation-panel{display:grid;gap:14px;margin-top:22px}
.bh27-foundation-panel>section{padding:14px;border:1px solid #dbe7da;border-radius:13px;background:#f9fcf8}
.bh27-foundation-panel h3{margin:0;font-size:15px;color:#345d42}
.bh27-foundation-notes textarea{display:block;width:100%;min-height:105px;margin:12px 0 9px;border:1px solid #c9d9c9;border-radius:9px;background:#fff;padding:11px;font:inherit;color:inherit;resize:vertical}
.bh27-foundation-heading{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:9px}
.bh27-project-row{margin:4px 0 4px calc(var(--depth)*13px);border-left:2px solid #dce9de;padding-left:9px}
.bh27-project-line{display:flex;align-items:center;gap:7px;flex-wrap:wrap;padding:5px 0}
.bh27-project-title{flex:1;font-weight:600;min-width:120px}.bh27-project-line small,.bh27-project-note{color:#65816b}
.bh27-project-note{display:block;white-space:pre-wrap;margin:0 0 8px 0}
.bh27-appointment-row{display:flex;gap:9px;width:100%;align-items:center;text-align:left;border:0;border-top:1px solid #dce9de;background:transparent;color:inherit;padding:9px 2px;font:inherit}
.bh27-appointment-row time{font-size:11px;color:#6b816f;white-space:nowrap}.bh27-appointment-row span:nth-child(2){flex:1}
.bh27-vouchers{border-top:1px solid #cfdecf;margin-top:13px;padding-top:13px}.bh27-vouchers h4{margin:0}
.bh27-voucher-row{display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid #e0e9df}
.bh27-voucher-row .bh27-voucher-info{flex:1}.bh27-voucher-row small{display:block;color:#6b826f}
.bh27-voucher-row.is-used{opacity:.6}.bh27-voucher-row.is-used strong{text-decoration:line-through}
.bh27-voucher-dialog{max-width:min(94vw,540px)}.bh27-voucher-dialog input,.bh27-voucher-dialog textarea{width:100%}
.bh27-drag-ghost{position:fixed;z-index:99999;pointer-events:none;transform:translate(12px,14px);background:#e3f0e6;border:1px solid #658e70;padding:8px 13px;border-radius:9px;box-shadow:0 5px 22px #203e2960;max-width:230px;color:#264f31;font-size:13px}
.bh27-drop-node{outline:3px solid #55996a!important;background:#dceddf!important;border-radius:10px}
.bh27-drag-source{opacity:.4}.bh27-dragging{user-select:none}
`;document.head.append(style);
})();

/* BrainHome 2.7 — vouchers and long-press tree moves. Cloud integration uses existing payload. */
(() => {
'use strict';
// Vouchers are stored independently from monthly recurring payments.
const vouchers=()=>Array.isArray(data.vouchers)?data.vouchers:(data.vouchers=[]);
const previousFinanceHTML=financesHTML;
financesHTML=function(){
 const original=previousFinanceHTML();
 const items=vouchers().slice().sort((a,b)=>Number(!!a.redeemed)-Number(!!b.redeemed)||(a.expires||'9999').localeCompare(b.expires||'9999'));
 const rows=items.map(v=>`<div class="bh27-voucher-row ${v.redeemed?'is-used':''}">
  <input type="checkbox" data-bh27-voucher-toggle="${esc(v.id)}" ${v.redeemed?'checked':''} aria-label="${esc(v.name)} eingelöst">
  <span class="bh27-voucher-info"><strong>${esc(v.name)}</strong><small>${v.value!==''&&v.value!=null?euro(Number(v.value))+' · ':''}${v.expires?'Gültig bis '+esc(v.expires)+' · ':''}${v.redeemed?'Eingelöst':'Offen'}${v.code?' · Code: '+esc(v.code):''}${v.notes?' · '+esc(v.notes):''}</small></span>
  <button type="button" class="mini" data-bh27-voucher-edit="${esc(v.id)}" aria-label="Gutschein bearbeiten">✎</button>
  <button type="button" class="mini" data-bh27-voucher-delete="${esc(v.id)}" aria-label="Gutschein löschen">×</button>
 </div>`).join('');
 return original+`<section class="bh27-vouchers"><div class="topline"><h4>🎟️ Offene Gutscheine (${items.filter(v=>!v.redeemed).length})</h4><button type="button" class="btn" data-bh27-voucher-add>＋ Gutschein</button></div>${rows||'<p class="hint">Hier kannst du Gutscheine sammeln, die du noch einlösen möchtest.</p>'}</section>`;
};
const voucherDialog=document.createElement('dialog');voucherDialog.className='bh27-voucher-dialog';
voucherDialog.innerHTML=`<form class="modal" id="bh27VoucherForm"><h2>🎟️ Gutschein</h2>
<label class="field">Gutschein / Geschäft<input id="bh27VoucherName" maxlength="200" required></label>
<label class="field">Wert in Euro (optional)<input id="bh27VoucherValue" type="number" min="0" step="0.01"></label>
<label class="field">Gültig bis (optional)<input id="bh27VoucherExpires" type="date"></label>
<label class="field">Code (optional)<input id="bh27VoucherCode" maxlength="300"></label>
<label class="field">Lager<textarea id="bh27VoucherNotes" rows="3"></textarea></label>
<footer><button type="button" class="btn" data-bh27-voucher-cancel>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer></form>`;
document.body.append(voucherDialog);
let editingVoucher=null;
const vf=id=>voucherDialog.querySelector('#bh27Voucher'+id);
function openVoucher(id=null){
 const voucher=id?vouchers().find(v=>v.id===id):null;
 editingVoucher=voucher?.id||null;
 vf('Name').value=voucher?.name||'';vf('Value').value=voucher?.value??'';vf('Expires').value=voucher?.expires||'';
 vf('Code').value=voucher?.code||'';vf('Notes').value=voucher?.notes||'';
 voucherDialog.showModal();vf('Name').focus();
}
voucherDialog.querySelector('[data-bh27-voucher-cancel]').onclick=()=>voucherDialog.close();
voucherDialog.querySelector('form').addEventListener('submit',e=>{
 e.preventDefault();const name=vf('Name').value.trim();if(!name)return;
 const fields={name,value:vf('Value').value===''?'':Number(vf('Value').value),expires:vf('Expires').value,code:vf('Code').value.trim(),notes:vf('Notes').value};
 const voucher=editingVoucher?vouchers().find(v=>v.id===editingVoucher):null;
 if(voucher)Object.assign(voucher,fields);else vouchers().push({id:uid(),...fields,redeemed:false});
 save();voucherDialog.close();render();notice('Gutschein gespeichert');
});
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-bh27-voucher-add],[data-bh27-voucher-edit],[data-bh27-voucher-delete]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(b.hasAttribute('data-bh27-voucher-add'))openVoucher();
 else if(b.hasAttribute('data-bh27-voucher-edit'))openVoucher(b.dataset.bh27VoucherEdit);
 else if(b.hasAttribute('data-bh27-voucher-delete')){
  if(!confirm('Diesen Gutschein löschen?'))return;
  data.vouchers=vouchers().filter(v=>v.id!==b.dataset.bh27VoucherDelete);save();render();
 }
},true);
document.addEventListener('change',e=>{
 const b=e.target.closest?.('[data-bh27-voucher-toggle]');if(!b)return;
 const voucher=vouchers().find(v=>v.id===b.dataset.bh27VoucherToggle);
 if(voucher){voucher.redeemed=b.checked;save();render();}
},true);

// Manual ordering beats automatic priority *only* within a group explicitly reordered.
// Other branches retain their existing automatic priority sorting.
const previousOrderedTreeKids=orderedTreeKids;
orderedTreeKids=function(id){
 const result=previousOrderedTreeKids(id);
 if(result.length && result.every(n=>Number.isFinite(n.bh27Order)))return result.sort((a,b)=>a.bh27Order-b.bh27Order);
 return result;
};

const HOLD_MS=520,MOVE_THRESHOLD=13;
let hold=null,active=null,ghost=null,destination=null,ignoreClickUntil=0;
function candidate(node){
 const row=node?.closest?.('.bh13-node[data-node-id],.bh11-row[data-node-id],.outline-row');
 if(!row)return null;
 if(!row.closest('#app,#bh11TreeDialog'))return null;
 const id=row.dataset.nodeId||row.querySelector('[data-action="edit"][data-id]')?.dataset.id;
 const record=id&&get(id);
 if(!record||record.parent===null||isPantry(record)||isGift(record)||record.appointment||record.privateSection)return null;
 return {row,record};
}
function dragHandle(el){
 return !!el?.closest?.('.bh13-name,.outline-name,.bh11-name,.name') && !el.closest('button,input,textarea,select,a,summary,.bh27-foundation-panel');
}
function clearHold(){if(hold?.timer)clearTimeout(hold.timer);hold=null}
function clearDestination(){destination?.row?.classList.remove('bh27-drop-node');destination=null}
function cleanDrag(){active?.row?.classList.remove('bh27-drag-source');ghost?.remove();ghost=null;active=null;clearDestination();document.body.classList.remove('bh27-dragging')}
function at(x,y){const el=document.elementFromPoint(x,y);return candidate(el)}
function sameRoot(a,b){return rootOf(a)?.id===rootOf(b)?.id}
function valid(source,target){return source&&target&&source.id!==target.id&&sameRoot(source,target)&&!descendants(source.id).includes(target.id)}
function start(e,touch){
 if(!touch&&(e.button!==0||e.pointerType==='touch'))return;
 if(!dragHandle(e.target))return;
 const item=candidate(e.target),p=touch?e.touches?.[0]:e;
 if(!item||!p||hold||active)return;
 const next={...item,touch,x:p.clientX,y:p.clientY,lastX:p.clientX,lastY:p.clientY,timer:0};
 next.timer=setTimeout(()=>{
  if(hold!==next)return;hold=null;
  if(!get(next.record.id))return;
  active={...next,moved:false};active.row.classList.add('bh27-drag-source');
  ghost=document.createElement('div');ghost.className='bh27-drag-ghost';ghost.textContent=next.record.name;
  ghost.style.left=next.lastX+'px';ghost.style.top=next.lastY+'px';document.body.append(ghost);
  document.body.classList.add('bh27-dragging');
  try{navigator.vibrate?.(22)}catch{}
 },HOLD_MS);
 hold=next;
}
function moving(e,touch){
 const p=touch?e.touches?.[0]:e;if(!p)return;
 if(hold&&hold.touch===touch){
  hold.lastX=p.clientX;hold.lastY=p.clientY;
  if(Math.hypot(hold.x-p.clientX,hold.y-p.clientY)>MOVE_THRESHOLD)clearHold();
 }
 if(!active||active.touch!==touch)return;
 if(e.cancelable)e.preventDefault();
 active.moved ||= Math.hypot(active.x-p.clientX,active.y-p.clientY)>MOVE_THRESHOLD;
 ghost.style.left=p.clientX+'px';ghost.style.top=p.clientY+'px';
 const hit=at(p.clientX,p.clientY);
 const next=hit&&valid(active.record,hit.record)?hit:null;
 if(destination?.row!==next?.row){clearDestination();destination=next;next?.row.classList.add('bh27-drop-node')}
 if(p.clientY<75)window.scrollBy(0,-9);
 else if(p.clientY>window.innerHeight-75)window.scrollBy(0,9);
}
function finish(e,touch){
 if(hold?.touch===touch)clearHold();
 if(!active||active.touch!==touch)return;
 const item=active,p=touch?e.changedTouches?.[0]:e;
 const hit=p?at(p.clientX,p.clientY):destination;
 ignoreClickUntil=Date.now()+750;
 cleanDrag();
 if(!item.moved||!hit||!valid(item.record,hit.record))return;
 const source=get(item.record.id),target=get(hit.record.id);if(!source||!target)return;
 // A drop on a category places the task IN that category. Reordering two
 // sibling categories instead reorders them at their current level.
 const asSibling=!isCategory(target)||(isCategory(source)&&isCategory(target)&&source.parent===target.parent);
 const newParent=asSibling?target.parent:target.id;
 if(newParent===source.id||descendants(source.id).includes(newParent))return;
 const siblings=orderedTreeKids(newParent).filter(n=>n.id!==source.id);
 if(asSibling){const i=siblings.findIndex(n=>n.id===target.id);siblings.splice(i<0?siblings.length:i,0,source)}
 else {siblings.push(source);target.collapsed=false}
 source.parent=newParent;
 // Include any hidden siblings in the new manual ordering without deleting them.
 siblings.forEach((n,index)=>{n.bh27Order=index});
 save();render();notice('Eintrag verschoben · ↶ macht es rückgängig');
}
// Touch and mouse are handled separately to prevent Android synthetic mouse events.
document.addEventListener('touchstart',e=>start(e,true),{capture:true,passive:true});
document.addEventListener('pointerdown',e=>start(e,false),true);
window.addEventListener('touchmove',e=>moving(e,true),{capture:true,passive:false});
window.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')moving(e,false)},true);
window.addEventListener('touchend',e=>finish(e,true),true);
window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch')finish(e,false)},true);
window.addEventListener('touchcancel',()=>{clearHold();cleanDrag()},true);
window.addEventListener('pointercancel',()=>{clearHold();cleanDrag()},true);
document.addEventListener('click',e=>{
 if(Date.now()<ignoreClickUntil&&e.target.closest('.bh13-node,.outline-row,.bh11-row')){e.preventDefault();e.stopImmediatePropagation()}
},true);
document.addEventListener('contextmenu',e=>{
 if(dragHandle(e.target)&&candidate(e.target))e.preventDefault();
},true);
})();


/* BrainHome 2.9 – Categories are branches; tasks are lightweight list rows.
 * Task steps are included in the existing nodes payload and taskEvents timeline.
 * No new Firebase collections or storage keys required.
 */
(() => {
'use strict';
const app=document.getElementById('app');
const modal=document.getElementById('bh11TreeDialog');
const safe=s=>esc(s);
const newID=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():`step-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const isPlain=n=>n && !isCategory(n) && !isSpecialTreeNode(n) && !n.appointment;
const categoryOf=n=>{
 let current=n,seen=new Set();
 while(current&&current.parent!==null&&current.parent!=='inbox'&&!seen.has(current.id)){
  seen.add(current.id);current=get(current.parent);
  if(current&&isCategory(current))return current;
 }
 return null;
};
function hiddenAncestor(n){
 let p=n,seen=new Set();
 while(p&&p.parent&&p.parent!=='inbox'&&!seen.has(p.id)){
  seen.add(p.id);p=get(p.parent);
  if(p&&isSpecialTreeNode(p))return true;
 }
 return false;
}
function normalizeTasks(){
 let changed=false;
 for(const n of data.nodes){
  if(!n||n.parent===null||n.parent==='inbox'||isSpecialTreeNode(n)||hiddenAncestor(n)||n.appointment)continue;
  const parent=get(n.parent);
  if(!parent||isCategory(parent))continue;
  const category=categoryOf(n);
  if(!category||category.id===n.id)continue;
  n.parent=category.id;
  changed=true;
 }
 if(changed)save();
 return changed;
}
// Existing nested tasks are kept as individual records, not converted/deleted.
// Run once for each restored snapshot as well, preserving the same IDs and completion history.
const oldApply=window.BH10?.applyData;
if(oldApply)window.BH10.applyData=function(...args){const result=oldApply(...args);normalizeTasks();render();return result};

let quickId=null,openTaskId=null;
const priorityRank=n=>({sofort:0,wichtig:1,spaeter:2,warten:3,'':4})[normalizePriority(n.priority)]??4;
function scoped(root){
 const cats=new Map(),tasks=new Map(),indexes=new Map(data.nodes.map((n,i)=>[n.id,i]));
 function append(map,id,n){if(!map.has(id))map.set(id,[]);map.get(id).push(n)}
 for(const n of data.nodes){
  if(n.id===root.id||rootOf(n)?.id!==root.id||isSpecialTreeNode(n)||hiddenAncestor(n)||n.appointment)continue;
  const category=categoryOf(n)||root;
  if(n.id===category.id)continue;
  if(isCategory(n))append(cats,category.id,n);
  else if(isPlain(n))append(tasks,category.id,n);
 }
 const sort=(a,b)=>{
  if(Number.isFinite(a.bh27Order)&&Number.isFinite(b.bh27Order))return a.bh27Order-b.bh27Order;
  return (indexes.get(a.id)||0)-(indexes.get(b.id)||0);
 };
 for(const list of cats.values())list.sort(sort);
 for(const list of tasks.values())list.sort((a,b)=>Number(!!a.done)-Number(!!b.done)||priorityRank(a)-priorityRank(b)||sort(a,b));
 return {cats,tasks};
}
function taskHTML(n){
 const steps=Array.isArray(n.steps)?n.steps:[],done=steps.filter(s=>s.done).length;
 const chip=steps.length?`<span class="bh29-step-count">${done}/${steps.length}</span>`:'';
 const pri=normalizePriority(n.priority);
 return `<div class="bh29-task" data-area="${safe(rootName(n))}" data-bh29-task="${safe(n.id)}" data-priority="${safe(pri)}" data-done="${!!n.done}">
  ${isTask(n)?`<button class="bh29-check" type="button" data-action="done" data-id="${safe(n.id)}" aria-label="${safe(n.name)} ${n.done?'wieder öffnen':'erledigen'}">${n.done?'↺':'✓'}</button>`:'<span class="bh29-bullet">·</span>'}
  <button type="button" class="bh29-task-name" data-bh29-open-task="${safe(n.id)}" title="Aufgabe und Schritte öffnen">${safe(n.name)}</button>
  ${chip}${pri&&pri!=='spaeter'?`<span class="bh29-priority" data-priority="${safe(pri)}">${safe(priorityLabel[pri]||pri)}</span>`:''}
  <button class="bh29-row-action" type="button" data-action="edit" data-id="${safe(n.id)}" aria-label="Aufgabe bearbeiten">✎</button>
 </div>`;
}
function categoryHTML(n,lists,seen=new Set(),depth=0){
 if(depth>30||seen.has(n.id))return '';
 const path=new Set(seen);path.add(n.id);
 const cats=lists.cats.get(n.id)||[],tasks=lists.tasks.get(n.id)||[];
 const open=!n.collapsed;
 const quick=quickId===n.id?`<form class="bh29-quick" data-bh29-quick-form="${safe(n.id)}"><input aria-label="Neue Aufgabe" maxlength="250" placeholder="Aufgabe eingeben …" required><button type="submit">＋</button><button type="button" data-bh29-cancel>✕</button></form>`:'';
 const area=rootName(n);
 return `<section class="bh29-category bh30-branch ${depth===0?'bh29-root bh30-root':''}" data-bh29-category="${safe(n.id)}" data-area="${safe(area)}">
  <div class="bh29-category-top bh30-category-node" data-area="${safe(area)}">
   <button class="bh29-fold" type="button" data-action="toggle" data-id="${safe(n.id)}" aria-label="Kategorie ${open?'einklappen':'aufklappen'}">${open?'⌄':'›'}</button>
   <button class="bh29-category-title" type="button" data-bh29-quick-toggle="${safe(n.id)}" title="Aufgabe direkt in diese Kategorie eintragen">${depth===0?safe((n.emoji||'🌿')+' '):''}${safe(n.name)}</button>
   <span class="bh29-category-count">${tasks.filter(x=>!x.done).length||''}</span>
   <button class="bh29-row-action" type="button" data-bh29-quick-toggle="${safe(n.id)}" title="Aufgabe hinzufügen" aria-label="Aufgabe hinzufügen">＋</button>
   <button class="bh29-row-action" type="button" data-bh29-new-category="${safe(n.id)}" title="Unterkategorie hinzufügen" aria-label="Unterkategorie hinzufügen">▣</button>
   <button class="bh29-row-action" type="button" data-action="edit" data-id="${safe(n.id)}" title="Kategorie bearbeiten" aria-label="Kategorie bearbeiten">✎</button>
  </div>
  ${open?`<div class="bh30-task-deck">${quick}<div class="bh29-task-list">${tasks.filter(x=>showDone||!isTask(x)||!x.done).map(taskHTML).join('')}</div></div>${cats.length?`<div class="bh30-children">${cats.map(c=>categoryHTML(c,lists,path,depth+1)).join('')}</div>`:''}`:''}
 </section>`;
}
function treeHTML(root){return `<div class="bh29-outline bh30-visual-tree" data-bh29-outline>${categoryHTML(root,scoped(root))}</div>`}
function repaint(){
 if(data.tab!=='tree')return;
 const root=get(data.active);if(!root)return;
 const scroller=app.querySelector('.bh13-graph-scroll'),tree=scroller?.querySelector('.bh13-tree');
 if(tree){
  const x=scroller.scrollLeft,y=scroller.scrollTop;
  tree.innerHTML=treeHTML(root);tree.classList.add('bh29-tree','bh30-tree');
  scroller.classList.add('bh29-scroller');
  scroller.scrollLeft=x;scroller.scrollTop=y;
  window.BH15?.applyZoom?.('preview');
 }
 const controls=app.querySelector('.bh13-graph-controls span');if(controls)controls.textContent='Kategorien verzweigen · Aufgaben nach Priorität sortiert';
 const toolbar=app.querySelector('.toolbar');if(toolbar){
  const view=toolbar.querySelector('[data-action="view"]');if(view)view.textContent='Verzweigter Baum';
  toolbar.querySelectorAll('[data-action="less"],[data-action="deeper"]').forEach(b=>b.remove());
  toolbar.querySelectorAll('.muted').forEach(el=>{if(/Ebenen/.test(el.textContent))el.remove()});
 }
 if(modal?.open){
  const full=document.getElementById('bh11TreeContent');
  const scroll=document.getElementById('bh11TreeScroll');
  if(full&&scroll){const x=scroll.scrollLeft,y=scroll.scrollTop;full.classList.add('bh29-full','bh30-full');full.innerHTML=treeHTML(root);scroll.scrollLeft=x;scroll.scrollTop=y;window.BH15?.applyZoom?.('full')}
 }
}
const prevRender=render;
render=function(...args){prevRender(...args);repaint();if(openTaskId&&stepsDialog.open)drawSteps()};
// When someone enters a category in the existing editor, keep the parent selector
// clean: only categories (plus Inbox) are legal destinations for a task.
const prevEditor=openEditor;
openEditor=function(id,parent){
 const proposed=parent&&get(parent),normalized=proposed&&!isCategory(proposed)?categoryOf(proposed):proposed;
 prevEditor(id,normalized?.id||parent);
 const n=id?get(id):null;
 const select=document.getElementById('parent');
 const selected=(n?.parent&&isCategory(get(n.parent))?n.parent:categoryOf(n)?.id)||normalized?.id||(parent==='inbox'?'inbox':null);
 const opts=[`<option value="inbox">Inbox · Eingang</option>`];
 for(const category of data.nodes.filter(x=>isCategory(x)&&x.id!==id&&!descendants(id||'').includes(x.id)&&((x.privateSection===true)||(!isSpecialTreeNode(x)&&!hiddenAncestor(x)))))opts.push(`<option value="${safe(category.id)}">${safe(path(category))}</option>`);
 select.innerHTML=opts.join('');
 select.value=selected||'inbox';
 if(!id&&normalized?.id){document.getElementById('kind').value='task';document.getElementById('checkable').checked=true;updateEditorFields()}
 document.querySelector('label[for="parent"]').textContent='Kategorie';
};
// The old drag handler is limited to legacy tree elements. We keep the same
// simple long-press affordance for task rows, with category-only reparenting.
const HOLD_MS=480;
let hold=null,drag=null,suppressUntil=0;
function clearHold(){if(hold?.timer)clearTimeout(hold.timer);hold=null}
function dragAt(x,y){
 const element=document.elementFromPoint(x,y);
 const task=element?.closest?.('.bh29-task'),cat=element?.closest?.('.bh29-category-top');
 return task?{id:task.dataset.bh29Task,isTask:true,el:task}:cat?{id:cat.parentElement.dataset.bh29Category,isTask:false,el:cat}:null;
}
function started(e,touch){
 const origin=e.target.closest?.('.bh29-task-name,.bh29-category-title');if(!origin)return;
 const p=touch?e.touches[0]:e;
 if(!touch&&(e.button!==0||e.pointerType==='touch'))return;
 if(!p||drag)return;
 const isCat=origin.hasAttribute('data-bh29-quick-toggle');
 const id=isCat?origin.dataset.bh29QuickToggle:origin.dataset.bh29OpenTask;
 if(isCat&&get(id)?.parent===null)return;
 const state={id,isCat,touch,x:p.clientX,y:p.clientY,px:p.clientX,py:p.clientY};
 state.timer=setTimeout(()=>{
  if(hold!==state)return;hold=null;
  drag={...state,moved:false};
  drag.ghost=document.createElement('div');drag.ghost.className='bh29-ghost';drag.ghost.textContent=get(id)?.name||'Aufgabe';document.body.append(drag.ghost);
  drag.ghost.style.left=state.px+'px';drag.ghost.style.top=state.py+'px';
  document.body.classList.add('bh29-dragging');
  navigator.vibrate?.(18);
 },HOLD_MS);
 hold=state;
}
function moved(e,touch){
 const p=touch?e.touches[0]:e;if(!p)return;
 if(hold&&hold.touch===touch){hold.px=p.clientX;hold.py=p.clientY;if(Math.hypot(hold.x-p.clientX,hold.y-p.clientY)>13)clearHold()}
 if(!drag||drag.touch!==touch)return;
 if(e.cancelable)e.preventDefault();
 drag.moved ||= Math.hypot(drag.x-p.clientX,drag.y-p.clientY)>10;
 drag.ghost.style.left=p.clientX+'px';drag.ghost.style.top=p.clientY+'px';
 document.querySelectorAll('.bh29-drop').forEach(el=>el.classList.remove('bh29-drop'));
 const hit=dragAt(p.clientX,p.clientY);hit?.el?.classList.add('bh29-drop');
}
function ended(e,touch){
 if(hold?.touch===touch)clearHold();
 if(!drag||drag.touch!==touch)return;
 const state=drag,p=touch?e.changedTouches[0]:e,hit=p?dragAt(p.clientX,p.clientY):null;
 drag=null;state.ghost.remove();document.body.classList.remove('bh29-dragging');
 document.querySelectorAll('.bh29-drop').forEach(el=>el.classList.remove('bh29-drop'));
 suppressUntil=Date.now()+700;
 if(!state.moved||!hit||hit.id===state.id)return;
 const source=get(state.id),target=get(hit.id);if(!source||!target||rootOf(source)?.id!==rootOf(target)?.id)return;
 const category=isCategory(target)?target:categoryOf(target);
 if(!category||descendants(source.id).includes(category.id))return;
 if(state.isCat){
  // Between sibling categories: reorder. Across branches: move into category.
  const sameLevel=source.parent===category.parent;
  const newParent=sameLevel?category.parent:category.id;
  if(!newParent||newParent===source.id||descendants(source.id).includes(newParent))return;
  source.parent=newParent;
  const siblings=data.nodes.filter(n=>n.parent===newParent&&isCategory(n)&&n.id!==source.id);
  if(sameLevel){const index=siblings.findIndex(n=>n.id===category.id);siblings.splice(index<0?siblings.length:index,0,source)}
  else siblings.push(source);
  siblings.forEach((n,i)=>n.bh27Order=i);
  save();render();notice('Kategorie verschoben');return;
 }
 source.parent=category.id;
 const siblings=data.nodes.filter(x=>x.parent===category.id&&x.id!==source.id&&!isCategory(x));
 if(!isCategory(target)){
  const index=siblings.findIndex(x=>x.id===target.id);
  siblings.splice(index<0?siblings.length:index,0,source);
 }else siblings.push(source);
 siblings.forEach((x,i)=>x.bh27Order=i);
 save();render();notice('Aufgabe einsortiert');
}
document.addEventListener('touchstart',e=>started(e,true),{capture:true,passive:true});
document.addEventListener('pointerdown',e=>started(e,false),true);
window.addEventListener('touchmove',e=>moved(e,true),{capture:true,passive:false});
window.addEventListener('pointermove',e=>{if(e.pointerType!=='touch')moved(e,false)},true);
window.addEventListener('touchend',e=>ended(e,true),true);
window.addEventListener('pointerup',e=>{if(e.pointerType!=='touch')ended(e,false)},true);
window.addEventListener('touchcancel',()=>{clearHold();drag?.ghost?.remove();drag=null},true);
window.addEventListener('pointercancel',()=>{clearHold();drag?.ghost?.remove();drag=null},true);
document.addEventListener('click',e=>{if(Date.now()<suppressUntil&&e.target.closest('.bh29-task,.bh29-category')){e.preventDefault();e.stopImmediatePropagation()}},true);

// Open the full view with the same list layout. Legacy graph openers would
// otherwise replace it with the old branching diagram after the render hook.
window.addEventListener('click',e=>{
 const button=e.target.closest?.('[data-action="bh13-open-tree"],[data-action="bh11-open-tree"]');
 if(!button||data.tab!=='tree')return;
 e.preventDefault();e.stopImmediatePropagation();
 if(!modal.open)modal.showModal();
 const root=get(data.active),full=document.getElementById('bh11TreeContent');
 if(!root||!full)return;
 document.getElementById('bh11TreeTitle').textContent=root.name;
 full.classList.add('bh29-full','bh30-full');full.innerHTML=treeHTML(root);
 const scroll=document.getElementById('bh11TreeScroll');scroll.classList.add('bh13-full-scroll');
 scroll.scrollLeft=0;scroll.scrollTop=0;
 window.BH15?.applyZoom?.('full');
},true);

// Preserve jumping from "Alle Aufgaben" to the matching row in the new tree.
window.addEventListener('click',e=>{
 const control=e.target.closest?.('[data-action="bh15-task-jump"]');if(!control)return;
 const node=get(control.dataset.id),root=node&&rootOf(node);
 if(!node||!root||node.privateSection||hiddenAncestor(node))return;
 e.preventDefault();e.stopImmediatePropagation();
 let p=categoryOf(node);while(p&&p.parent){p.collapsed=false;p=categoryOf(p)}
 if(node.done)showDone=true;
 openProject(root.id);
 if(!modal.open)modal.showModal();
 const full=document.getElementById('bh11TreeContent');full.classList.add('bh29-full','bh30-full');full.innerHTML=treeHTML(root);
 const item=[...full.querySelectorAll('.bh29-task')].find(el=>el.dataset.bh29Task===node.id);
 if(item){item.classList.add('bh29-drop');item.scrollIntoView({block:'center',behavior:'instant'})}
 window.BH15?.applyZoom?.('full');
},true);

const stepsDialog=document.createElement('dialog');stepsDialog.className='bh29-step-dialog';stepsDialog.id='bh29StepsDialog';
stepsDialog.innerHTML=`<div class="bh29-step-head"><div><small>AUFGABE</small><h2 id="bh29StepTitle"></h2></div><button type="button" data-bh29-step-close class="btn">✕</button></div><div id="bh29StepsContent"></div><form id="bh29StepForm"><input maxlength="250" placeholder="Nächsten Schritt hinzufügen …" aria-label="Neuer Schritt" required><button type="submit" class="btn primary">＋</button></form><p class="bh29-step-foot">Jeder abgeschlossene Schritt zählt einzeln in deiner Statistik. Die Aufgabe bleibt offen, bis du sie selbst abhakst.</p>`;
document.body.append(stepsDialog);
const steps=n=>Array.isArray(n.steps)?n.steps:(n.steps=[]);
function drawSteps(){
 const n=get(openTaskId);if(!n){stepsDialog.close();openTaskId=null;return}
 document.getElementById('bh29StepTitle').textContent=n.name;
 const items=steps(n),completed=items.filter(x=>x.done).length;
 document.getElementById('bh29StepsContent').innerHTML=`<div class="bh29-step-progress">${completed} von ${items.length} Schritten erledigt</div><div class="bh29-step-list">${items.map(s=>`<div class="bh29-step-row ${s.done?'is-done':''}"><input type="checkbox" data-bh29-step-check="${safe(s.id)}" ${s.done?'checked':''} aria-label="${safe(s.name)} erledigt"><span>${safe(s.name)}</span><button type="button" data-bh29-step-edit="${safe(s.id)}" title="Umbenennen">✎</button><button type="button" data-bh29-step-delete="${safe(s.id)}" title="Schritt entfernen">×</button></div>`).join('')||'<p class="bh29-step-empty">Noch keine Schritte. Du kannst gleich den ersten hinzufügen.</p>'}</div>`;
}
function openSteps(id){const n=get(id);if(!n)return;openTaskId=id;drawSteps();if(!stepsDialog.open)stepsDialog.showModal()}
stepsDialog.addEventListener('close',()=>openTaskId=null);
const stepEvent=(step,type)=>({id:newID(),type,taskId:`step:${step.id}`,stepId:step.id,parentId:openTaskId,name:`${get(openTaskId)?.name||'Aufgabe'} · ${step.name}`,at:new Date().toISOString(),source:'step'});
function saveSteps(){save();render();drawSteps()}
stepsDialog.querySelector('#bh29StepForm').addEventListener('submit',e=>{
 e.preventDefault();const input=e.target.querySelector('input'),name=input.value.trim(),n=get(openTaskId);
 if(!name||!n)return;
 const item={id:newID(),name,done:false,createdAt:new Date().toISOString()};steps(n).push(item);
 if(!Array.isArray(data.taskEvents))data.taskEvents=[];
 data.taskEvents.push(stepEvent(item,'created'));
 input.value='';saveSteps();input.focus();
});
stepsDialog.addEventListener('change',e=>{
 const check=e.target.closest('[data-bh29-step-check]');if(!check)return;
 const n=get(openTaskId),item=steps(n).find(x=>x.id===check.dataset.bh29StepCheck);if(!item||item.done===check.checked)return;
 item.done=check.checked;item.completedAt=check.checked?new Date().toISOString():null;
 if(check.checked){if(!Array.isArray(data.taskEvents))data.taskEvents=[];data.taskEvents.push(stepEvent(item,'completed'))}
 saveSteps();
});
stepsDialog.addEventListener('click',e=>{
 if(e.target.closest('[data-bh29-step-close]')){stepsDialog.close();return}
 const edit=e.target.closest('[data-bh29-step-edit]'),del=e.target.closest('[data-bh29-step-delete]');
 if(!edit&&!del)return;
 const n=get(openTaskId),id=edit?.dataset.bh29StepEdit||del?.dataset.bh29StepDelete,item=steps(n).find(x=>x.id===id);if(!item)return;
 if(edit){const name=prompt('Schritt umbenennen',item.name);if(name?.trim()){item.name=name.trim();saveSteps()}}
 if(del&&confirm('Diesen Schritt entfernen? Bereits erfasste Statistik-Ereignisse bleiben erhalten.')){n.steps=steps(n).filter(x=>x.id!==id);saveSteps()}
});
// Capture UI actions so old delegated listeners don't turn a quick category click
// into a nested task or open a legacy task editor.
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-bh29-open-task],[data-bh29-quick-toggle],[data-bh29-new-category],[data-bh29-cancel]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(b.hasAttribute('data-bh29-open-task')){openSteps(b.dataset.bh29OpenTask);return}
 if(b.hasAttribute('data-bh29-new-category')){const id=b.dataset.bh29NewCategory;openEditor(null,id);document.getElementById('kind').value='category';document.getElementById('checkable').checked=false;updateEditorFields();return}
 if(b.hasAttribute('data-bh29-quick-toggle')){quickId=quickId===b.dataset.bh29QuickToggle?null:b.dataset.bh29QuickToggle;const insideFull=!!b.closest('#bh11TreeDialog');render();(insideFull?modal:app).querySelector('.bh29-quick input')?.focus();return}
 if(b.hasAttribute('data-bh29-cancel')){quickId=null;render()}
},true);
document.addEventListener('submit',e=>{
 const form=e.target.closest('[data-bh29-quick-form]');if(!form)return;
 e.preventDefault();e.stopImmediatePropagation();
 const parent=get(form.dataset.bh29QuickForm),name=form.querySelector('input').value.trim();if(!name||!parent||!isCategory(parent))return;
 data.nodes.push({id:newID(),parent:parent.id,name,kind:'task',checkable:true,priority:'',notes:'',due:'',collapsed:false,done:false,userCreated:true});
 quickId=parent.id;const insideFull=!!form.closest('#bh11TreeDialog');save();render();(insideFull?modal:app).querySelector('.bh29-quick input')?.focus();notice('Aufgabe hinzugefügt');
},true);
// Make sure even the legacy editor cannot save a task under another task.
document.getElementById('editForm').addEventListener('submit',e=>{
 const input=document.getElementById('parent'),parent=get(input.value),kind=document.getElementById('kind').value;
 if(['task','list','category'].includes(kind)&&parent&&!isCategory(parent))input.value=categoryOf(parent)?.id||'inbox';
},true);
// Steps appear in the visible Erledigt page as individual historical outcomes.
function addStepHistory(){
 if(data.tab!=='history')return;
 const entries=(data.taskEvents||[]).filter(ev=>ev.type==='completed'&&ev.stepId&&ev.at).slice().reverse();
 if(!entries.length)return;
 const host=app.querySelector('.bh13-history');if(!host)return;
 const section=document.createElement('section');section.className='bh29-step-history';
 section.innerHTML=`<h3>✓ Abgeschlossene Schritte</h3>${entries.map(x=>`<div class="bh29-step-history-row"><span>✓</span><span>${safe(x.name)}</span><small>${safe(new Date(x.at).toLocaleDateString('de-DE'))}</small></div>`).join('')}`;
 host.append(section);
}
const renderWithHistory=render;
render=function(...args){renderWithHistory(...args);addStepHistory()};
normalizeTasks();render();
})();


/* BrainHome 3.3 – Recovery-first editor fix and orphaned data visibility.
 * Existing node IDs, parent links, and cloud payload are unchanged on startup.
 * No automatic migration: missing parents are shown for manual recovery instead.
 */
(() => {
 'use strict';
 const host=document.getElementById('app');
 const html=s=>esc(s??'');
 const nodes=()=>Array.isArray(data.nodes)?data.nodes:[];
 const isOrphan=n=>n && n.parent!==null && n.parent!=='inbox' && (!n.parent || !get(n.parent));
 const orphans=()=>nodes().filter(isOrphan);
 const allCategories=()=>nodes().filter(n=>isCategory(n));
 const latestBackup=()=>{
   const content=JSON.stringify(window.BH10.exportData(),null,2);
   const blob=new Blob([content],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
   a.href=url;a.download='BrainHome-Rettung-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
 };
 function addMissingChoice(select,parentId) {
   if(!parentId||parentId==='inbox'||!get(parentId)||!isCategory(get(parentId)))return;
   if(![...select.options].some(option=>option.value===parentId)){
     const opt=new Option(path(get(parentId)),parentId);select.add(opt);
   }
   select.value=parentId;
 }
 // Previous v2.9 had filtered privateSection categories out of the selector,
 // causing <select>.value === '' and subsequently invisible, orphaned tasks.
 const oldEditor=openEditor;
 openEditor=function(id,parent){
   oldEditor(id,parent);
   const selected=document.getElementById('parent');
   const existing=id?get(id):null;
   const intended=existing?.parent||parent||newParent;
   addMissingChoice(selected,intended);
 };
 document.getElementById('editForm').addEventListener('submit',e=>{
   const selected=document.getElementById('parent');
   if(selected.value && (selected.value==='inbox' || !!get(selected.value)))return;
   const record=editId?get(editId):null;
   const intended=record?.parent||newParent;
   addMissingChoice(selected,intended);
   if(!selected.value){
     e.preventDefault();e.stopImmediatePropagation();
     alert('Dieser Eintrag hat kein gültiges Ziel. Bitte wähle eine Kategorie, bevor du speicherst. Deine Eingabe bleibt im Fenster stehen.');
   }
 },true);
 // A persisted-but-unreachable entry must never be silently discarded.
 // Show it on the Privat page and on Home rather than changing its parent.
 function rescueOptions(n){
   const banned=new Set([n.id,...descendants(n.id)]);
   return '<option value="">Kategorie auswählen …</option><option value="inbox">Inbox</option>'+allCategories().filter(c=>!banned.has(c.id)).map(c=>`<option value="${html(c.id)}">${html(path(c))}</option>`).join('');
 }
 function showRecovery(){
   host.querySelector('#bh33RecoveryPanel')?.remove();
   host.querySelector('#bh33RecoveryAlert')?.remove();
   const missing=orphans();if(!missing.length)return;
   const root=get(data.active),privateArea=privateRoot();
   const inPrivate=data.tab==='tree'&&root&&privateArea&&root.id===privateArea.id;
   if(data.tab==='home'||data.tab==='projects'){
     const banner=document.createElement('div');banner.id='bh33RecoveryAlert';banner.className='bh33-alert';
     banner.innerHTML=`<strong>⚠ ${missing.length} Einträge ohne Zuordnung gefunden</strong><span>Sie sind noch gespeichert, aber nicht im Baum sichtbar.</span><button type="button" data-bh33-open-recovery>In Privat ansehen</button>`;
     host.prepend(banner);
   }
   if(!inPrivate)return;
   const section=document.createElement('section');section.id='bh33RecoveryPanel';section.className='bh33-recovery';
   section.innerHTML=`<details open><summary>🛟 ${missing.length} nicht zugeordnete Einträge wiederfinden</summary><p>Diese Einträge wurden gespeichert, haben aber keine gültige Kategorie. Nichts wird automatisch verändert.</p><button type="button" class="btn" data-bh33-backup>Vollständiges Rettungs-JSON herunterladen</button><div class="bh33-recovery-list">${missing.map(n=>`<div class="bh33-recovery-item"><div><strong>${html(n.name)}</strong><small>${html(n.notes||'')}${n.parent?` · Alte Zuordnung: ${html(n.parent)}`:''}</small></div><select aria-label="Ziel für ${html(n.name)}" data-bh33-target="${html(n.id)}">${rescueOptions(n)}</select><button type="button" class="btn" data-bh33-rescue="${html(n.id)}">Einsortieren</button></div>`).join('')}</div></details>`;
   host.append(section);
 }
 const oldRender=render;
 render=function(...args){oldRender(...args);showRecovery()};
 document.addEventListener('click',e=>{
   const open=e.target.closest?.('[data-bh33-open-recovery]');if(open){
     e.preventDefault();e.stopImmediatePropagation();const privateArea=privateRoot();if(privateArea){openProject(privateArea.id);document.getElementById('bh33RecoveryPanel')?.scrollIntoView({block:'start'})}return;
   }
   if(e.target.closest?.('[data-bh33-backup]')){e.preventDefault();e.stopImmediatePropagation();latestBackup();return}
   const btn=e.target.closest?.('[data-bh33-rescue]');if(!btn)return;
   e.preventDefault();e.stopImmediatePropagation();const n=get(btn.dataset.bh33Rescue);
   const select=host.querySelector(`[data-bh33-target="${CSS.escape(btn.dataset.bh33Rescue)}"]`);
   const parent=select?.value;if(!n||!isOrphan(n)||!parent||(parent!=='inbox'&&!get(parent)))return alert('Bitte ein gültiges Ziel auswählen.');
   // Store one local, pre-repair snapshot if storage allows it, in addition to
   // the explicit JSON export available above. Never overwrite earlier snapshots.
   try{const key='brainhome-v33-before-repair-'+new Date().toISOString();localStorage.setItem(key,JSON.stringify(window.BH10.exportData()))}catch(err){console.warn('Vorherige Version zusätzlich lokal sichern',err)}
   n.parent=parent;save();render();notice('Eintrag wieder sichtbar: '+n.name);
 },true);
 const css=document.createElement('style');css.textContent=`
 .bh33-alert,.bh33-recovery{border:1px solid #d8aa7b;border-radius:13px;background:#fff9f0;padding:12px 15px;margin:12px 0;color:#453a2f}
 .bh33-alert{display:flex;flex-wrap:wrap;gap:9px;align-items:center}.bh33-alert span{font-size:12px;flex:1;min-width:170px}.bh33-alert button{background:#fff;border:1px solid #dabf9b;border-radius:8px;padding:7px 9px}
 .bh33-recovery summary{cursor:pointer;font-weight:650}.bh33-recovery p{font-size:12px;margin:8px 0}.bh33-recovery-list{display:grid;gap:8px;margin-top:12px}
 .bh33-recovery-item{display:grid;grid-template-columns:minmax(130px,1fr) minmax(150px,1fr) auto;align-items:center;gap:8px;padding:9px 0;border-top:1px solid #ebddca}
 .bh33-recovery-item strong{display:block;font-size:13px;overflow-wrap:anywhere}.bh33-recovery-item small{display:block;font-size:11px;color:#766b5b;white-space:pre-wrap;max-height:90px;overflow:auto}.bh33-recovery select{min-width:0;width:100%;padding:8px;border:1px solid #b6cdbb;border-radius:8px}
 @media(max-width:580px){.bh33-recovery-item{grid-template-columns:1fr auto}.bh33-recovery-item>div{grid-column:1/-1}}
 `;document.head.append(css);
 render();
})();


/* BrainHome 3.5 — Sport und Essen: pastels, set-by-set log, recipebook, chart. */
(() => {
'use strict';
const host=document.getElementById('app');
const safe=x=>esc(x??'');
const types=()=>Array.isArray(data.trainingTypes)?data.trainingTypes:(data.trainingTypes=[]);
const logs=()=>Array.isArray(data.trainingLog)?data.trainingLog:(data.trainingLog=[]);
const meals=()=>Array.isArray(data.mealSchedule)?data.mealSchedule:(data.mealSchedule=[]);
const isSportRoot=n=>!!n&&n.parent===null&&(n.lifeArea===true||/^(?:sport\s*(?:und|&|\+)\s*essen|lebenshaltung)$/i.test(String(n.name||'').trim()));
const sportRoot=()=>data.nodes.find(isSportRoot);
const isSportView=()=>data.tab==='tree'&&!!get(data.active)&&isSportRoot(get(data.active));
const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const plusDays=(s,amount)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+amount);return dateKey(d)};
const formatDate=s=>new Date(s+'T12:00:00').toLocaleDateString('de-DE',{weekday:'short',day:'numeric',month:'short'});
const weightText=w=>new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(w);
const paletteGroups=[
 {name:'Grün & Natur',colors:[
  ['Salbei','#dcebdd'],['Mint','#e0f0e9'],['Eukalyptus','#cee5dc'],
  ['Matcha','#e5edd5'],['Pistazie','#edf0cf'],['Waldnebel','#d5e4d5']
 ]},
 {name:'Blau & Türkis',colors:[
  ['Himmelblau','#dcecf3'],['Lavendelblau','#e2e7f5'],['Eisblau','#e0f3f6'],
  ['Taubenblau','#d5e3ef'],['Aquamarin','#d3ebe8'],['Fjord','#cedfe8']
 ]},
 {name:'Lila & Flieder',colors:[
  ['Flieder','#eee5f8'],['Mauve','#ebd9ec'],['Veilchen','#e5dcf5'],
  ['Orchidee','#f4e3f1'],['Immergrün','#dcdff4'],['Blauregen','#ede4ff']
 ]},
 {name:'Rosa & Koralle',colors:[
  ['Altrosa','#f8e4ea'],['Puderrosa','#f7e1e7'],['Rosenholz','#f1dadb'],
  ['Kirschblüte','#fae7ef'],['Koralle','#f8e1dd'],['Pfirsich','#fce7df']
 ]},
 {name:'Sonne & Erde',colors:[
  ['Sand','#f7ebd2'],['Apricot','#f7e7dc'],['Vanille','#fbf1d9'],
  ['Honig','#f4e4bd'],['Terrakotta','#f2ddcf'],['Creme','#f6f0e7']
 ]},
 {name:'Sanfte Neutraltöne',colors:[
  ['Muschel','#ece6df'],['Nebelgrau','#e9eeed'],['Stein','#e4e5df'],
  ['Hafer','#efe9df'],['Nebelrosa','#f0e8ea'],['Eisweiß','#edf4f1']
 ]}
];
const palette=paletteGroups.flatMap(group=>group.colors);

const colorValue=s=>/^#[\da-f]{6}$/i.test(String(s||''))?s:'#dcebdd';
let currentSection='sport';try{currentSection=localStorage.getItem('brainhome-v34-current')==='food'?'food':'sport'}catch{}
let selectedType='all';
let statView='overview';
try{const setting=localStorage.getItem('brainhome-v36-stat-view');if(['overview','device','trend'].includes(setting))statView=setting}catch{}
function rememberStatView(){try{localStorage.setItem('brainhome-v36-stat-view',statView)}catch{}}
function chooseExercise(){const names=typeNames();if(!names.includes(selectedType))selectedType=names[0]||'all';return selectedType}

let historyOpen=false;try{historyOpen=localStorage.getItem('brainhome-v35-history-open')==='yes'}catch{}
function typeNames(){const out=new Set();for(const t of types())if(t.name?.trim())out.add(t.name.trim());for(const e of logs())if(e.exercise?.trim())out.add(e.exercise.trim());return [...out].sort((a,b)=>a.localeCompare(b,'de'))}
function shownLogs(){return logs().filter(e=>selectedType==='all'||e.exercise===selectedType)}
// Read v3.4 records without altering them. V3.5 stores individual reps and weight for every set.
function details(e){
 if(Array.isArray(e.setDetails)&&e.setDetails.length)return e.setDetails.map(r=>({weight:r.weight==null||r.weight===''?null:Number(r.weight),reps:Number(r.reps)||0}));
 const count=Math.max(1,Math.min(99,Number(e.sets)||1));
 return Array.from({length:count},()=>({weight:e.weight==null?null:Number(e.weight),reps:Number(e.reps)||0}));
}
function statistics(records){
 const days=new Set(records.map(e=>e.date)),all=records.flatMap(details);
 const weighted=all.filter(s=>s.weight!==null&&Number.isFinite(s.weight)&&s.weight>=0);
 return {count:records.length,days:days.size,sets:all.length,average:weighted.length?weighted.reduce((a,s)=>a+s.weight,0)/weighted.length:null,max:weighted.length?Math.max(...weighted.map(s=>s.weight)):null};
}
const isAssistedPullup=name=>/(?:klimmz[üu]g|klimmzüge|pull\s*-?ups?)/i.test(String(name||'').trim());
function metric(label,value){return `<div class="bh34-metric"><small>${safe(label)}</small><strong>${safe(value)}</strong></div>`}
function kgMetric(v){return v===null?'—':weightText(v)+' kg'}
function statTab(label,mode){return `<button type="button" data-bh36-view="${mode}" aria-pressed="${statView===mode}" class="bh36-switch ${statView===mode?'is-selected':''}">${label}</button>`}
function statTable(headings,rows,foot=''){
 return `<div class="bh36-table-scroll" tabindex="0" aria-label="Statistik-Tabelle horizontal scrollbar"><table class="bh36-table"><thead><tr>${headings.map(x=>`<th scope="col">${safe(x)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody>${foot?`<tfoot>${foot}</tfoot>`:''}</table></div>`;
}
function bestAssistance(records){const values=records.flatMap(details).map(s=>s.weight).filter(w=>w!==null&&Number.isFinite(w));return values.length?Math.min(...values):null}
function statOverview(){
 const names=typeNames(),all=logs(),rows=names.map(name=>{const d=all.filter(e=>e.exercise===name),m=statistics(d);
  return `<tr><th scope="row"><button type="button" class="bh36-device-link" data-bh36-open-exercise="${safe(name)}">${safe(name)}</button></th><td>${m.count}</td><td>${m.days}</td><td>${kgMetric(m.average)}</td><td>${kgMetric(isAssistedPullup(name)?bestAssistance(d):m.max)}</td></tr>`;
 });
 const m=statistics(all);
 const foot=`<tr><th scope="row">Gesamt</th><td>${m.count}</td><td>${m.days}</td><td>${kgMetric(m.average)}</td><td>${kgMetric(m.max)}</td></tr>`;
 return all.length?statTable(['Gerät / Trainingsart','Einträge','Tage','Ø kg','Max./Min. kg'],rows.join(''),foot):'<div class="bh35-chart-empty">Deine Trainingseinträge erscheinen hier nach dem ersten Training.</div>';
}
function statDevice(){
 const name=chooseExercise();if(name==='all')return '<div class="bh35-chart-empty">Lege zuerst eine Trainingsart an.</div>';
 const sessions=shownLogs().slice().sort((a,b)=>(b.at||b.date||'').localeCompare(a.at||a.date||'')),m=statistics(sessions);
 const selection=`<label class="bh36-device-select">Trainingsart <select id="bh36ExerciseSelect">${typeNames().map(n=>`<option value="${safe(n)}" ${n===name?'selected':''}>${safe(n)}</option>`).join('')}</select></label>`;
 const summary=`<div class="bh36-summary">${metric('Einträge',m.count)}${metric('Sätze',m.sets)}${metric('Ø Gewicht',kgMetric(m.average))}${metric(isAssistedPullup(name)?'Min. Unterstützung':'Maximum',kgMetric(isAssistedPullup(name)?bestAssistance(sessions):m.max))}</div>`;
 const rows=sessions.map(e=>{const sets=details(e),local=statistics([e]);return `<tr><th scope="row">${safe(formatDate(e.date))}</th><td>${sets.length}</td><td class="bh36-reps">${safe(sets.map(s=>s.reps).join(' / '))}</td><td>${kgMetric(local.average)}</td><td>${kgMetric(isAssistedPullup(name)?bestAssistance([e]):local.max)}</td></tr>`}).join('');
 return `${selection}${summary}${sessions.length?statTable(['Datum','Sätze','Wdh. pro Satz','Ø kg',isAssistedPullup(name)?'Min. kg':'Max. kg'],rows):'<div class="bh35-chart-empty">Noch keine Einträge für diese Trainingsart.</div>'}`;
}
function statTrend(){
 const name=chooseExercise();if(name==='all')return '<div class="bh35-chart-empty">Lege zuerst eine Trainingsart an.</div>';
 const selection=`<label class="bh36-device-select">Trainingsart <select id="bh36ExerciseSelect">${typeNames().map(n=>`<option value="${safe(n)}" ${n===name?'selected':''}>${safe(n)}</option>`).join('')}</select></label>`;
 const series=new Map();for(const log of shownLogs()){const day=log.date||dateKey(),arr=series.get(day)||[];arr.push(...details(log));series.set(day,arr)}
 const weighted=[...series.values()].some(arr=>arr.some(s=>s.weight!==null&&Number.isFinite(s.weight)));
 const rows=[...series.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([day,sets])=>{
  const valid=sets.filter(s=>s.weight!==null&&Number.isFinite(s.weight)),nums=weighted?valid.map(s=>s.weight):sets.map(s=>s.reps);
  return {day,sets:sets.length,average:nums.length?nums.reduce((a,b)=>a+b,0)/nums.length:null,max:nums.length?(weighted&&isAssistedPullup(name)?Math.min(...nums):Math.max(...nums)):null};
 });
 if(!rows.length)return selection+'<div class="bh35-chart-empty">Noch keine Trainingstage für diese Trainingsart.</div>';
 const graphic=rows.slice(-10),highest=Math.max(1,...graphic.map(r=>r.max||0)),unit=weighted?'kg':'Wdh.',reverse=weighted&&isAssistedPullup(name);
 const columns=`<div class="bh36-columns" role="img" aria-label="${weighted?(reverse?'Minimale Unterstützung':'Maximales Gewicht'):'Maximale Wiederholungen'} nach Trainingstag">${graphic.map(r=>`<div class="bh36-col"><span class="bh36-col-number">${r.max===null?'—':safe(weightText(r.max))}</span><div class="bh36-col-plot"><div class="bh36-col-bar" style="height:${r.max===null?0:Math.max(3,Math.round(100*(reverse?((highest-r.max+1)/(highest+1)):r.max/highest)))}%"></div></div><span class="bh36-col-date">${safe(new Date(r.day+'T12:00:00').toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'}))}</span></div>`).join('')}</div>`;
 const table=statTable(['Datum','Sätze',weighted?'Ø kg':'Ø Wdh.',weighted?(reverse?'Min. kg':'Max. kg'):'Max. Wdh.'],rows.slice().reverse().map(r=>`<tr><th scope="row">${safe(formatDate(r.day))}</th><td>${r.sets}</td><td>${r.average===null?'—':weightText(r.average)}</td><td>${r.max===null?'—':weightText(r.max)}</td></tr>`).join(''));
 return `${selection}<div class="bh36-trend-unit">${reverse?'Unterstützung (weniger ist besser)':weighted?'Gewichtsentwicklung':'Wiederholungsentwicklung'} · ${unit}</div>${columns}${table}`;
}
function statPanel(){
 const content=statView==='device'?statDevice():statView==='trend'?statTrend():statOverview();
 return `<section class="bh36-stat-panel" aria-label="Trainingsstatistik"><div class="bh36-head"><h4>Statistik</h4><div class="bh36-switches" role="group" aria-label="Statistikansicht">${statTab('Übersicht','overview')}${statTab('Gerät','device')}${statTab('Verlauf','trend')}</div></div>${content}</section>`;
}
function inputRows(count,preserved=[]){
 if(!Number.isInteger(count)||count<1||count>40)return '<p class="bh35-set-placeholder">Satzanzahl eingeben, dann erscheinen die einzelnen Sätze.</p>';
 return Array.from({length:count},(_,i)=>`<div class="bh35-set-row"><span class="bh35-set-index">${i+1}.</span><label>kg <input type="number" inputmode="decimal" min="0" max="1500" step="any" placeholder="optional" name="weight-${i}" value="${safe(preserved[i]?.weight||'')}"></label><label>Wiederholungen <input type="number" inputmode="numeric" min="1" max="1000" step="1" required name="reps-${i}" placeholder="z. B. 8" value="${safe(preserved[i]?.reps||'')}"></label></div>`).join('');
}
function workoutUI(){
 const names=typeNames(),ordered=logs().slice().sort((a,b)=>(b.at||'').localeCompare(a.at||''));
 return `<section class="bh34-body" id="bh34Workout">
  <div class="bh34-section-title"><h3>Training</h3><button type="button" class="btn bh34-mini-btn" data-bh35-new-exercise>＋ Trainingsart</button></div>
  ${statPanel()}
  <form id="bh35TrainingForm" class="bh35-training-form"><div class="bh35-training-basics"><label>Gerät / Trainingsart<input name="exercise" list="bh35ExerciseList" maxlength="120" autocomplete="off" required placeholder="z. B. Beinpresse"></label><datalist id="bh35ExerciseList">${names.map(n=>`<option value="${safe(n)}"></option>`).join('')}</datalist><label>Sätze<input name="sets" type="number" inputmode="numeric" min="1" max="40" step="1" placeholder="z. B. 3" required></label></div>
   <div class="bh35-setfields" id="bh35SetFields">${inputRows(0)}</div><button class="btn primary" type="submit">＋ Eintragen</button></form>
  <details id="bh35History" class="bh35-history" ${historyOpen?'open':''}><summary>Trainingstagebuch <span>${ordered.length} Einträge</span></summary><div class="bh34-log">${ordered.slice(0,200).map(e=>`<div class="bh34-log-row"><div><strong>${safe(e.exercise)}</strong><small>${safe(formatDate(e.date))} · ${details(e).map((s,i)=>`${i+1}. ${s.reps} Wdh.${s.weight==null?'':` · ${weightText(s.weight)} kg`}`).map(safe).join('　|　')}</small></div><button type="button" class="bh34-delete" data-bh35-delete-log="${safe(e.id)}" aria-label="Eintrag löschen">×</button></div>`).join('')||'<p class="bh34-empty">Noch keine Trainingseinträge.</p>'}</div></details>
 </section>`;
}
function hasRoot(n,root){let current=n;const seen=new Set();while(current&&!seen.has(current.id)){seen.add(current.id);if(current.id===root.id)return true;current=current.parent?get(current.parent):null}return false}
function normalizedLabel(text){return String(text||'').trim().replace(/^[^\p{L}\p{N}]+/gu,'').trim()}
const recipeParentPattern=/^(?:rezept(?:e|buch|sammlung)?|kochbuch|kochrezepte|gerichte|lieblingsgerichte|lieblingsrezepte|rezepte\s*&\s*ideen)$/i;
const recipeGrouping=/^(?:frühstück|mittag(?:essen)?|abend(?:essen)?|snacks?|süßes|hauptgerichte|beilagen|desserts?|suppen|salate|backen|vegetarisch|vegan)$/i;
function discoverRecipes(){
 const priv=privateRoot();if(!priv)return[];
 const containers=data.nodes.filter(n=>hasRoot(n,priv)&&recipeParentPattern.test(normalizedLabel(n.name)));
 const recipes=new Map();
 const visit=(container,depth,seen)=>{
  if(depth>12||seen.has(container.id))return;seen.add(container.id);
  for(const n of kids(container.id)){
   if(['gift','pantry'].includes(n.kind))continue;
   const name=String(n.name||'').trim();if(!name)continue;
   if(n.kind==='category'&&recipeGrouping.test(normalizedLabel(name))){visit(n,depth+1,new Set(seen));continue}
   // A meal can itself be a category containing ingredients or preparation steps.
   // Include that meal once; do not turn its ingredients into separate meal ideas.
   if(/^(?:zutaten|zubereitung|anleitung|schritte|notizen)$/i.test(normalizedLabel(name)))continue;
   recipes.set(n.id,{id:n.id,name,notes:n.notes||''});
  }
 };
 for(const c of containers)visit(c,0,new Set());
 return [...recipes.values()].sort((a,b)=>a.name.localeCompare(b.name,'de'));
}
function recipeFrom(entry,recipes){return recipes.find(r=>r.id===entry?.recipeId)}
function pickRecipe(recipes,day,excludedIds=[]){if(!recipes.length)return null;const excluded=new Set(excludedIds);const eligible=recipes.filter(r=>!excluded.has(r.id));const pool=eligible.length?eligible:(recipes.length>1?recipes.filter(r=>r.id!==excludedIds.at(-1)):recipes);
 const history=meals().filter(e=>e.date!==day&&e.date<day).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,24);
 const weighted=pool.map(r=>{let weight=1;for(let i=0;i<history.length;i++)if(history[i].recipeId===r.id)weight*=i<3?.1:i<7?.35:.82;return{recipe:r,weight:Math.max(.001,weight)}});
 let cursor=Math.random()*weighted.reduce((s,e)=>s+e.weight,0);for(const e of weighted){cursor-=e.weight;if(cursor<=0)return e.recipe}return weighted[weighted.length-1].recipe;
}
function setMeal(date,r){const list=meals(),existing=list.find(x=>x.date===date);if(existing){existing.recipeId=r.id;existing.recipeName=r.name}else list.push({date,recipeId:r.id,recipeName:r.name,createdAt:new Date().toISOString()})}
function ensureTodayMeal(recipes){const day=dateKey();if(!recipes.length||meals().some(m=>m.date===day))return;const recent=meals().filter(m=>m.date<day&&m.date>=plusDays(day,-7)).map(m=>m.recipeId);const r=pickRecipe(recipes,day,recent);if(r){setMeal(day,r);save()}}
function foodUI(){const recipes=discoverRecipes();ensureTodayMeal(recipes);const day=dateKey(),today=meals().find(m=>m.date===day),selected=recipeFrom(today,recipes),seven=Array.from({length:7},(_,i)=>plusDays(day,i));
 return `<section class="bh34-body" id="bh34Meals"><div class="bh34-section-title"><h3>Essen</h3><span class="bh34-muted">${recipes.length} Rezepte</span></div>${!recipes.length?`<div class="bh34-empty"><strong>Ich finde unter Privat noch kein 🍙 Rezeptbuch mit Rezepten.</strong><p>Die Rezeptnamen müssen als Einträge in der Kategorie stehen.</p><button type="button" class="btn" data-bh35-open-private>Privat öffnen</button></div>`:`<div class="bh34-today"><small>Heute · ${safe(formatDate(day))}</small><strong>${safe(selected?.name||today?.recipeName||'Noch kein Rezept ausgewählt')}</strong>${today&&!selected?'<small>Dieses Rezept ist in Privat nicht mehr auffindbar.</small>':''}<div class="bh34-today-actions"><button type="button" class="btn primary" data-bh35-reroll>🎲 Neu würfeln</button>${selected?`<button type="button" class="btn" data-bh35-view-recipe="${safe(selected.id)}">Rezept öffnen</button>`:''}</div></div>
  <div class="bh34-section-title"><h4>Deine nächsten 7 Tage</h4><button type="button" class="btn bh34-mini-btn" data-bh35-week>🎲 7 Tage würfeln</button></div><div class="bh34-week">${seven.map(date=>{const e=meals().find(m=>m.date===date),r=recipeFrom(e,recipes);return `<div class="bh34-week-row ${date===day?'is-today':''}"><small>${safe(formatDate(date))}</small><span>${safe(r?.name||e?.recipeName||'—')}</span>${e?`<button type="button" class="bh34-reroll-one" data-bh35-reroll-date="${safe(date)}" title="Diesen Tag neu würfeln">⟳</button>`:''}</div>`}).join('')}</div>`}</section>`;
}
function hubUI(){return `<section id="bh35Hub" class="bh34-hub" aria-label="Lebenshaltung"><div class="bh34-tabs" role="tablist" aria-label="Sport oder Essen"><button type="button" role="tab" aria-selected="${currentSection==='sport'}" class="${currentSection==='sport'?'is-active':''}" data-bh35-tab="sport">🏋️ Sport</button><button type="button" role="tab" aria-selected="${currentSection==='food'}" class="${currentSection==='food'?'is-active':''}" data-bh35-tab="food">🥗 Essen</button></div>${currentSection==='sport'?workoutUI():foodUI()}</section>`}
function applyAreaColors(){for(const n of data.nodes.filter(n=>n.parent===null&&n.color)){
 const color=colorValue(n.color),surface=`color-mix(in srgb, ${color} 80%, white)`,edge=`color-mix(in srgb, ${color} 75%, #a7b9a9)`;
 for(const card of host.querySelectorAll('.project[data-id]'))if(card.dataset.id===n.id){card.style.background=surface;card.style.borderColor=edge}
 for(const row of host.querySelectorAll('[data-area]'))if(row.dataset.area===n.name && row.dataset.kind==='category'){const item=row.matches('.outline-item')?row.querySelector(':scope > .outline-row'):row;if(item){item.style.background=surface;item.style.borderColor=edge}}
 for(const node of host.querySelectorAll('.bh30-category-node[data-area]'))if(node.dataset.area===n.name){node.style.background=surface;node.style.borderColor=edge}
}}
const oldRender=render;
render=function(...args){oldRender(...args);applyAreaColors();
 if(data.tab==='tree'&&get(data.active)?.parent===null){const title=host.querySelector('#v1ProjectTitle');if(title&&!host.querySelector('[data-bh35-edit-area]'))title.insertAdjacentHTML('afterend','<button type="button" class="bh34-area-edit" data-bh35-edit-area title="Name, Emoji und Pastellfarbe ändern" aria-label="Name, Emoji und Pastellfarbe ändern">🎨</button>')}
 if(isSportView()){
  // Remove only the visual task tree and its tools. No stored nodes are touched.
  host.querySelector('.tree-scroll')?.remove();host.querySelector('.bh13-graph-scroll')?.remove();
  host.querySelector('.toolbar')?.remove();host.querySelector('.topline [data-action="add"]')?.remove();
  host.querySelectorAll('.bh11-more,[data-action="bh13-open-tree"],.bh13-graph-controls').forEach(e=>e.remove());
  host.querySelectorAll('p.hint').forEach(e=>{if(/Baum|Kategorie|Verzweigung|Äste|Knoten/i.test(e.textContent))e.remove()});
  host.querySelector('#bh35Hub')?.remove();host.insertAdjacentHTML('beforeend',hubUI());
 }
};
// A palette instead of the native saturated HSV color picker.
const projectDialog=document.createElement('dialog');projectDialog.id='bh35ProjectDialog';projectDialog.innerHTML=`<form class="modal" id="bh35ProjectForm"><h2 id="bh35ProjectTitle">Lebensbereich</h2><label class="field">Name<input name="name" required maxlength="120"></label><label class="field">Emoji<input name="emoji" maxlength="12" placeholder="🌿"></label><div class="field"><span>Pastellfarbe</span><div id="bh35Palette" class="bh35-palette" role="group" aria-label="Pastellfarbe auswählen"></div><input type="hidden" name="color" value="#dcebdd"></div><footer><button type="button" class="btn" data-bh35-project-cancel>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer></form>`;document.body.append(projectDialog);
let editingProject=null;
function paintPalette(current){
 const f=projectDialog.querySelector('form');f.elements.color.value=current;
 const known=palette.some(([,v])=>v.toLowerCase()===current.toLowerCase());
 const groups=known?paletteGroups:[{name:'Deine bisherige Farbe',colors:[['Bisherige Farbe',current]]},...paletteGroups];
 projectDialog.querySelector('#bh35Palette').innerHTML=groups.map(group=>`<div class="bh36-palette-group"><h3>${safe(group.name)}</h3><div class="bh36-palette-row">${group.colors.map(([label,color])=>`<button type="button" class="bh35-swatch" data-bh35-color="${safe(color)}" style="--swatch:${safe(color)}" aria-label="${safe(label)}" title="${safe(label)}" aria-pressed="${color.toLowerCase()===current.toLowerCase()}"><span aria-hidden="true">${color.toLowerCase()===current.toLowerCase()?'✓':''}</span><small>${safe(label)}</small></button>`).join('')}</div></div>`).join('');
}

function projectForm(mode){const n=mode==='edit'?get(data.active):null;if(mode==='edit'&&(!n||n.parent!==null))return;editingProject=n?.id||null;const f=projectDialog.querySelector('form');f.elements.name.value=n?.name||'';f.elements.emoji.value=n?.emoji||'🌿';paintPalette(colorValue(n?.color));projectDialog.querySelector('#bh35ProjectTitle').textContent=n?'Lebensbereich bearbeiten':'Neuer Lebensbereich';projectDialog.showModal()}
createMainProject=function(){projectForm('new')};editMainProject=function(){projectForm('edit')};
projectDialog.addEventListener('click',e=>{if(e.target.closest('[data-bh35-project-cancel]')){projectDialog.close();return}const sw=e.target.closest('[data-bh35-color]');if(sw)paintPalette(sw.dataset.bh35Color)});
projectDialog.querySelector('form').addEventListener('submit',e=>{e.preventDefault();const f=e.currentTarget,name=f.elements.name.value.trim(),emoji=f.elements.emoji.value.trim()||'🌿',color=f.elements.color.value;if(!name)return;
 const exists=data.nodes.some(n=>n.parent===null&&n.id!==editingProject&&n.name.toLocaleLowerCase('de')===name.toLocaleLowerCase('de'));if(exists)return alert('Dieser Lebensbereich existiert bereits.');
 if(editingProject){const n=get(editingProject);if(!n)return;n.name=name;n.emoji=emoji;n.color=color;save();projectDialog.close();render();notice('Lebensbereich aktualisiert')}
 else{const n={id:uid(),parent:null,name,emoji,color,kind:'category',userCreated:true,done:false,priority:'spaeter',due:'',notes:'',collapsed:false};data.nodes.push(n);save();projectDialog.close();openProject(n.id);notice('Lebensbereich angelegt')}
});
document.addEventListener('click',e=>{
 const edit=e.target.closest('[data-bh35-edit-area]');if(edit){e.preventDefault();e.stopImmediatePropagation();projectForm('edit');return}
 const b=e.target.closest('[data-bh36-view],[data-bh36-open-exercise],[data-bh35-tab],[data-bh35-new-exercise],[data-bh35-delete-log],[data-bh35-reroll],[data-bh35-reroll-date],[data-bh35-week],[data-bh35-view-recipe],[data-bh35-open-private]');if(!b)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(b.dataset.bh36View){statView=b.dataset.bh36View;if(statView!=='overview')chooseExercise();rememberStatView();render();return}
 if(b.dataset.bh36OpenExercise){selectedType=b.dataset.bh36OpenExercise;statView='device';rememberStatView();render();return}
 if(b.dataset.bh35Tab){currentSection=b.dataset.bh35Tab;try{localStorage.setItem('brainhome-v34-current',currentSection)}catch{}render();return}
 if(b.hasAttribute('data-bh35-new-exercise')){const name=prompt('Gerät oder Trainingsart');if(!name?.trim())return;const cleaned=name.trim().slice(0,120);if(!typeNames().some(t=>t.toLocaleLowerCase('de')===cleaned.toLocaleLowerCase('de'))){types().push({id:uid(),name:cleaned});save();render()}return}
 if(b.dataset.bh35DeleteLog){const id=b.dataset.bh35DeleteLog,entry=logs().find(e=>e.id===id);if(!entry||!confirm(`Trainingseintrag „${entry.exercise}“ löschen?`))return;data.trainingLog=logs().filter(e=>e.id!==id);save();render();notice('Trainingseintrag gelöscht');return}
 if(b.hasAttribute('data-bh35-open-private')){const root=privateRoot();if(root)openProject(root.id);return}
 if(b.dataset.bh35ViewRecipe){const n=get(b.dataset.bh35ViewRecipe);if(n){const root=privateRoot();if(root)openProject(root.id);openEditor(n.id)}return}
 const recipes=discoverRecipes();if(!recipes.length)return;
 if(b.hasAttribute('data-bh35-week')){const today=dateKey(),used=[];for(let i=0;i<7;i++){const day=plusDays(today,i),recent=used.slice(-Math.min(recipes.length-1,6)),r=pickRecipe(recipes,day,recent);if(r){setMeal(day,r);used.push(r.id)}}save();render();notice('7-Tage-Plan gewürfelt');return}
 const date=b.dataset.bh35RerollDate||dateKey();if(b.hasAttribute('data-bh35-reroll')||b.dataset.bh35RerollDate){const old=meals().find(e=>e.date===date),excluded=meals().filter(m=>m.date>=plusDays(date,-3)&&m.date<=plusDays(date,3)&&m.date!==date).map(m=>m.recipeId);if(old&&recipes.length>1)excluded.push(old.recipeId);const r=pickRecipe(recipes,date,excluded);if(r){setMeal(date,r);save();render();notice('Neues Essen ausgewählt')}}
},true);
document.addEventListener('input',e=>{
 if(e.target?.name!=='sets'||e.target.closest('form')?.id!=='bh35TrainingForm')return;
 const rows=document.getElementById('bh35SetFields');if(!rows)return;
 const current=[...rows.querySelectorAll('.bh35-set-row')].map(row=>({weight:row.querySelector('input[name^="weight-"]')?.value,reps:row.querySelector('input[name^="reps-"]')?.value}));
 rows.innerHTML=inputRows(Number(e.target.value),current);
});
document.addEventListener('change',e=>{if(e.target.id==='bh36ExerciseSelect'){selectedType=e.target.value;render()}});
document.addEventListener('toggle',e=>{if(e.target.id==='bh35History'){historyOpen=e.target.open;try{localStorage.setItem('brainhome-v35-history-open',historyOpen?'yes':'no')}catch{}}},true);
document.addEventListener('submit',e=>{
 if(e.target.id!=='bh35TrainingForm')return;e.preventDefault();e.stopImmediatePropagation();const f=e.target;
 const name=f.elements.exercise.value.trim().slice(0,120),count=Number(f.elements.sets.value);
 if(!name||!Number.isInteger(count)||count<1||count>40)return alert('Bitte Trainingsart und Satzanzahl eingeben.');
 const setDetails=[];for(let i=0;i<count;i++){
  const r=f.querySelector(`[name="reps-${i}"]`),w=f.querySelector(`[name="weight-${i}"]`);
  if(!r||!w)return alert('Bitte die Satzanzahl bestätigen.');
  const reps=Number(r.value),weight=w.value.trim()===''?null:Number(w.value);
  if(!r.value||!Number.isInteger(reps)||reps<1||reps>1000||(weight!==null&&(!Number.isFinite(weight)||weight<0||weight>1500)))return alert(`Ungültige Werte in Satz ${i+1}.`);
  setDetails.push({reps,weight});
 }
 const normalized=typeNames().find(t=>t.toLocaleLowerCase('de')===name.toLocaleLowerCase('de'))||name;
 if(!typeNames().includes(normalized))types().push({id:uid(),name:normalized});
 // Keep legacy summary fields, but setDetails are authoritative and lossless.
 logs().push({id:uid(),exercise:normalized,sets:count,reps:setDetails[0].reps,weight:setDetails[0].weight,setDetails,date:dateKey(),at:new Date().toISOString()});
 f.reset();save();render();document.querySelector('#bh35TrainingForm [name="exercise"]')?.focus();notice('Training eingetragen');
},true);
const style=document.createElement('style');style.textContent=`
.bh34-area-edit{border:1px solid #c4d8c6;background:#e7f1e5;border-radius:9px;cursor:pointer;font-size:17px;padding:6px 9px;margin-right:auto}
.bh35-palette{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.bh35-swatch{border:2px solid transparent;background:transparent;border-radius:12px;min-width:0;display:grid;gap:5px;padding:6px;color:#375340;text-align:center}
.bh35-swatch span{display:grid;place-items:center;background:var(--swatch);border-radius:10px;height:34px;border:1px solid #b9c6b9;color:#274a36;font-weight:700}
.bh35-swatch small{font-size:10px;overflow-wrap:anywhere}
.bh35-swatch[aria-pressed="true"]{border-color:#477455;background:#f2f8f0}
.bh34-hub{margin:15px 0 28px;background:#fafcf9;border:1px solid #d2dfd3;border-radius:16px;overflow:hidden;box-shadow:0 4px 18px #304d3610}
.bh34-tabs{display:grid;grid-template-columns:1fr 1fr;background:#e8f0e7;padding:6px;gap:6px}
.bh34-tabs button{font:600 15px system-ui,sans-serif;border:0;border-radius:11px;padding:12px;background:transparent;color:#4a6251;cursor:pointer}
.bh34-tabs button.is-active{background:#fff;color:#214d36;box-shadow:0 1px 8px #244d3521}
.bh34-body{padding:18px;display:grid;gap:15px}.bh34-section-title{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}
.bh34-section-title h3,.bh34-section-title h4{margin:0;color:#285640}.bh34-section-title h3{font-size:18px}.bh34-section-title h4{font-size:15px}
.bh34-muted{font-size:12px;color:#667968}.bh34-mini-btn{font-size:12px;padding:8px 10px!important}
.bh34-stat-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.bh34-stat-head label{font-size:12px;font-weight:650}
.bh34-stat-head select{flex:1;min-width:170px;max-width:380px;border:1px solid #cbd9ce;border-radius:9px;padding:9px;background:#fff;color:#294335}
.bh34-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.bh34-metric{padding:11px 9px;border:1px solid #d8e5da;border-radius:11px;background:#eef6ee;min-width:0}
.bh34-metric small{display:block;font-size:11px;color:#59705f;line-height:1.4}.bh34-metric strong{display:block;font-size:18px;color:#264d38;margin-top:3px;overflow-wrap:anywhere}
.bh35-chart{border:1px solid #d9e6d9;border-radius:13px;padding:13px;background:#f8fbf6}.bh35-chart-title{font-size:12px;font-weight:650;color:#466851;margin-bottom:10px}
.bh35-bars{display:grid;gap:8px;max-height:300px;overflow-y:auto}.bh35-bar-line{display:grid;grid-template-columns:minmax(66px,128px) minmax(0,1fr) 64px;gap:9px;align-items:center}
.bh35-bar-label{font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#365141}.bh35-bar-track{height:12px;border-radius:20px;background:#e4eee5;overflow:hidden}
.bh35-bar-fill{height:100%;background:linear-gradient(90deg,#8db8a0,#4f8466);border-radius:20px}.bh35-bar-value{font-size:11px;color:#385642;text-align:right}
.bh35-chart-empty{background:#f5f9f3;color:#748879;border-radius:10px;padding:14px;font-size:12px}
.bh35-training-form{display:grid;gap:12px;background:#f2f8f1;border:1px solid #dce8dd;border-radius:12px;padding:13px}
.bh35-training-basics{display:grid;grid-template-columns:minmax(0,2fr) minmax(88px,.6fr);gap:10px}
.bh35-training-form label{display:grid;gap:5px;min-width:0;font-size:12px;font-weight:650;color:#4b6252}
.bh35-training-form input{min-width:0;width:100%;border:1px solid #c9d7ca;border-radius:8px;padding:10px 8px;font-size:14px;background:#fff;color:#243e2e}
.bh35-setfields{display:grid;gap:7px}.bh35-set-placeholder{font-size:12px;color:#809183;margin:0}.bh35-set-row{display:grid;grid-template-columns:24px minmax(70px,1fr) minmax(100px,1.4fr);gap:8px;align-items:end}
.bh35-set-index{font-size:13px;color:#4c6d56;padding-bottom:12px}.bh35-training-form>.btn{justify-self:start}
.bh35-history{border:1px solid #d9e6d9;border-radius:12px;background:#fff;overflow:hidden}.bh35-history>summary{cursor:pointer;display:flex;justify-content:space-between;gap:10px;align-items:center;padding:12px 14px;color:#2a583b;font-weight:650;font-size:13px;list-style:none}
.bh35-history>summary::-webkit-details-marker{display:none}.bh35-history>summary:before{content:'▸';margin-right:5px}.bh35-history[open]>summary:before{content:'▾'}.bh35-history>summary span{font-size:11px;color:#7a8a7c;font-weight:400;margin-left:auto}
.bh34-log{display:grid;max-height:560px;overflow:auto;padding:0 12px}.bh34-log-row{display:flex;align-items:center;gap:12px;justify-content:space-between;border-bottom:1px solid #e3eae2;padding:10px 3px}
.bh34-log-row div{display:grid;gap:4px;min-width:0}.bh34-log-row strong{font-size:13px}.bh34-log-row small{color:#67796a;font-size:11px;line-height:1.55;overflow-wrap:anywhere}
.bh34-delete{border:0;background:transparent;color:#8c6666;font-size:21px;cursor:pointer}.bh34-empty{background:#f3f7f2;border-radius:12px;padding:18px;color:#657469;font-size:13px}
.bh34-today{background:linear-gradient(135deg,#e4f1de,#f4f8ec);border:1px solid #d4e5d0;border-radius:15px;padding:21px;display:grid;gap:12px}
.bh34-today>small{font-size:12px;color:#647565}.bh34-today>strong{font-size:23px;line-height:1.3;color:#244833}.bh34-today-actions{display:flex;gap:8px;flex-wrap:wrap}
.bh34-week{display:grid;gap:3px}.bh34-week-row{display:grid;grid-template-columns:100px minmax(0,1fr) 26px;gap:9px;align-items:center;padding:10px;border-radius:9px}
.bh34-week-row:nth-child(odd){background:#f0f5ef}.bh34-week-row.is-today{border:1px solid #bdd7bc}.bh34-week-row small{font-size:11px;color:#607264}.bh34-week-row span{font-size:13px;overflow-wrap:anywhere}
.bh34-reroll-one{border:0;background:transparent;cursor:pointer;color:#50705a;font-size:18px}
/* V3.6: grouped pastel swatches, compact statistics tables, vertical trend */
#bh35ProjectDialog{max-height:min(94dvh,900px);overflow:auto}
#bh35ProjectDialog .modal{max-height:none}
.bh35-palette{display:grid;grid-template-columns:1fr;gap:11px;max-height:min(48dvh,390px);overflow-y:auto;padding:4px 6px 9px 2px;scrollbar-gutter:stable}
.bh36-palette-group h3{font-size:11px;margin:0 0 4px;color:#58715f;letter-spacing:.02em}
.bh36-palette-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.bh35-swatch{padding:3px;gap:3px;border-radius:9px}
.bh35-swatch span{height:27px;border-radius:7px}
.bh35-swatch small{font-size:9px;line-height:1.1}
.bh36-stat-panel{display:grid;gap:12px;border:1px solid #d8e6db;border-radius:13px;background:#fbfdf9;padding:12px;min-width:0}
.bh36-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.bh36-head h4{margin:0;color:#315540;font-size:14px}
.bh36-switches{display:flex;gap:4px;border-radius:10px;background:#e9f0e8;padding:4px;max-width:100%}
.bh36-switch{border:0;border-radius:7px;background:transparent;padding:8px 11px;font-size:12px;font-weight:650;color:#58715d;cursor:pointer;white-space:nowrap}
.bh36-switch.is-selected,.bh36-switch[aria-pressed=true]{background:#fff;color:#1c4931;box-shadow:0 1px 4px #233a2923}
.bh36-table-scroll{width:100%;overflow:auto;overscroll-behavior-x:contain;border:1px solid #e0e9df;border-radius:11px;background:white}
.bh36-table{border-collapse:collapse;width:100%;min-width:510px;font-size:12px;font-variant-numeric:tabular-nums;color:#375540}
.bh36-table th,.bh36-table td{padding:10px 11px;text-align:right;border-bottom:1px solid #e8eee7;white-space:nowrap}
.bh36-table th:first-child,.bh36-table td:first-child{text-align:left;white-space:normal;min-width:140px;position:sticky;left:0;background:inherit}
.bh36-table thead th{font-size:11px;font-weight:700;color:#5b7460;background:#eaf3e9;position:sticky;top:0;z-index:2}
.bh36-table thead th:first-child{z-index:3;background:#eaf3e9}
.bh36-table tbody tr:nth-child(odd){background:#f6faf5}
.bh36-table tbody tr:nth-child(even){background:#fff}
.bh36-table tfoot tr{font-weight:750;background:#e7f1e7}
.bh36-table tr:last-child th,.bh36-table tr:last-child td{border-bottom:0}
.bh36-device-link{font:inherit;font-weight:650;background:none;border:0;text-align:left;padding:0;color:#265d41;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.bh36-device-select{display:grid;gap:4px;font-size:11px;font-weight:700;color:#58715d;max-width:370px}
.bh36-device-select select{width:100%;padding:9px;border:1px solid #cbd9ce;border-radius:8px;background:white;color:#2c543b}
.bh36-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.bh36-summary .bh34-metric{padding:8px}
.bh36-summary .bh34-metric strong{font-size:15px}
.bh36-trend-unit{font-size:12px;font-weight:650;color:#4a6754}
.bh36-columns{height:180px;display:flex;align-items:stretch;justify-content:space-around;gap:7px;padding:12px 3px 7px;border-radius:9px;background:linear-gradient(#f9fcf9,#eef5ed);overflow-x:auto}
.bh36-col{flex:1 0 27px;max-width:65px;min-width:26px;display:grid;grid-template-rows:22px minmax(0,1fr) 18px;align-items:stretch;gap:3px;text-align:center;color:#466851}
.bh36-col-number{font-size:10px;font-weight:700;white-space:nowrap}
.bh36-col-plot{display:flex;align-items:flex-end;justify-content:center;height:100%;min-height:0;border-bottom:1px solid #b6c9b6}
.bh36-col-bar{background:linear-gradient(#8bbda1,#578d70);border-radius:6px 6px 0 0;max-width:35px;width:80%;min-height:0}
.bh36-col-date{font-size:9px;white-space:nowrap}
@media(max-width:520px){.bh36-switch{padding:8px 9px;font-size:11px}.bh36-table{min-width:0;table-layout:fixed;font-size:10px}.bh36-table th,.bh36-table td{padding:9px 4px;white-space:normal;overflow-wrap:anywhere}.bh36-table th:first-child,.bh36-table td:first-child{min-width:0;width:34%;white-space:normal;position:static}.bh36-table thead th{font-size:9px}.bh36-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.bh36-palette-row{grid-template-columns:repeat(4,minmax(0,1fr))}.bh35-palette{max-height:42dvh}}
@media(max-width:720px){.bh34-body{padding:12px}.bh34-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.bh35-palette{grid-template-columns:1fr}.bh35-bar-line{grid-template-columns:90px minmax(0,1fr) 52px}.bh35-training-form>.btn{width:100%}}
@media(max-width:380px){.bh35-set-row{grid-template-columns:18px minmax(62px,1fr) minmax(90px,1.1fr)}.bh35-set-row input{padding:8px 6px}.bh34-week-row{grid-template-columns:75px minmax(0,1fr) 23px}}
`;document.head.append(style);
render();
})();
/* BrainHome 3.7 — gentle living area, dated tasks, periodic reviews and safer projects.
   No existing node IDs, routine records, task events or cloud settings are rewritten. */
(() => {
'use strict';
const host=document.getElementById('app');
const escapeText=value=>esc(value??'');
const isoDay=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const parseDay=value=>new Date(String(value).slice(0,10)+'T12:00:00');
const endOfWeek=date=>{const d=new Date(date);d.setHours(12,0,0,0);d.setDate(d.getDate()+((7-d.getDay())%7));return d};
const findLife=()=>data.nodes.find(n=>n.parent===null&&(n.lifeArea===true||/^(?:sport\s*(?:und|&|\+)\s*essen|lebenshaltung)$/i.test(String(n.name||'').trim())));
// The old editable project remains exactly the same record, with all children attached.
function ensureLifeName(){const area=findLife();if(area&&(!area.lifeArea||area.name!=='Lebenshaltung')){area.lifeArea=true;area.name='Lebenshaltung';save()}return area}
function areaIsLife(area){return !!area&&(area.lifeArea===true||/^(?:sport\s*(?:und|&|\+)\s*essen|lebenshaltung)$/i.test(String(area.name||'').trim()))}
function taskCounts(){
 const skip=x=>!x||!isTask(x)||x.done;
 const counts=new Map();for(const root of data.nodes.filter(n=>n.parent===null)){
  if(areaIsLife(root)){counts.set(root.id,null);continue}
  counts.set(root.id,descendants(root.id).map(get).filter(n=>!skip(n)).length);
 }return counts;
}
function refreshHomeCounts(){
 if(data.tab!=='projects'&&data.tab!=='home')return;
 const totals=taskCounts();
 for(const card of host.querySelectorAll('.project[data-id]')){
  const small=card.querySelector('small');if(!small)continue;
  const amount=totals.get(card.dataset.id);
  small.textContent=amount===null?'Sport · Essen · Rituale':amount+' offene Aufgaben';
 }
}
// Preserve the existing routines records, grouping and completion history. Move only the panel.
function relocateRituals(){
 const life=findLife();if(!life||data.tab!=='tree')return;
 const root=get(data.active);if(!root)return;
 if(root.privateArea||root.name==='Privat'){
  host.querySelector('.private-panel[data-panel="routines"]')?.remove();
 }
 if(root.id!==life.id)return;
 const old=host.querySelector('#bh37Rituals');old?.remove();
 const area=document.createElement('div');area.id='bh37Rituals';area.className='specials bh37-rituals';
 area.innerHTML=foldPanel('routines','🌿 Rituale',routinesHTML());
 host.append(area);
 // Match the previous compact private styling and keep old expanded state.
 const panel=area.querySelector('[data-panel="routines"]');
 if(panel){panel.classList.add('bh37-ritual-panel');
  for(const row of panel.querySelectorAll('.routine-record')){
   const id=row.querySelector('[data-action="routine-edit"]')?.dataset.id;
   if(id){row.dataset.bh14DragRoutine=id;row.classList.add('bh14-routine-draggable')}
  }
  for(const group of panel.querySelectorAll('.routine-subgroup')){
    const groupId=group.querySelector(':scope > summary [data-action="routine-group-rename"]')?.dataset.id;
    if(groupId){const summary=group.querySelector(':scope > summary'),body=group.querySelector(':scope > .routine-subgroup-body');if(summary)summary.dataset.bh14DropGroup=groupId;if(body)body.dataset.bh14DropGroup=groupId;}
  }
 }
}
function renameNotesUI(){
 // Visible headings/buttons only. Never replace user-authored text or stored notes.
 const selectors=['[data-bh25-notes]','#bh27FoundationNotes ~ button','.bh27-foundation-notes h3','.bh25-notes-dialog h2','.bh25-notes-dialog button','label[for="notes"]'];
 for(const node of document.querySelectorAll(selectors.join(','))){
  if(node.matches('textarea,input'))continue;
  node.childNodes.forEach(child=>{if(child.nodeType===Node.TEXT_NODE)child.textContent=child.textContent.replace(/Notizen/g,'Lager').replace(/Bereichsnotizen/g,'Lager')});
 }
 for(const field of document.querySelectorAll('[data-bh25-notes]'))field.title=(field.title||'').replace(/Notizen/g,'Lager');
}
function prepareFoundationDeletion(){
 if(data.tab!=='tree')return;
 for(const edit of host.querySelectorAll('.bh27-project-row [data-bh27-project-edit]')){
  if(edit.parentNode.querySelector('[data-bh37-delete-project]'))continue;
  const button=document.createElement('button');button.type='button';button.className='mini bh37-remove-project';button.dataset.bh37DeleteProject=edit.dataset.bh27ProjectEdit;
  button.textContent='×';button.title='Projekt oder Untergruppe entfernen';button.setAttribute('aria-label','Projekt entfernen');
  edit.after(button);
 }
}
// Calendar is rendered from tasks, without copying/modifying their due dates.
const nav=document.querySelector('nav.tabs');
if(nav&&!nav.querySelector('[data-tab="calendar"]')){
 const button=document.createElement('button');button.type='button';button.dataset.tab='calendar';button.textContent='Kalender';
 const done=nav.querySelector('[data-tab="history"]');if(done)done.after(button);else nav.append(button);
 button.addEventListener('click',()=>{setTab('calendar');rememberMonth()});
}
let calendarMonth;try{const stored=localStorage.getItem('brainhome-v37-calendar-month');calendarMonth=/^\d{4}-\d{2}$/.test(stored||'')?stored:isoDay().slice(0,7)}catch{calendarMonth=isoDay().slice(0,7)}
let chosenDay=isoDay();
function rememberMonth(){try{localStorage.setItem('brainhome-v37-calendar-month',calendarMonth)}catch{}}
function datedEntries(){return data.nodes.filter(n=>typeof n?.due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(n.due)&& (isTask(n)||n.kind==='task'||n.appointment||n.kind==='list'&&!n.checkable)).map(n=>({id:n.id,due:n.due,name:n.name,appointment:!!n.appointment,done:!!n.done,area:rootOf(n)?.name||'Inbox',time:n.appointmentTime||''}));}
const deDate=d=>parseDay(d).toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
function calendarHtml(){
 const [year,month]=calendarMonth.split('-').map(Number),first=new Date(year,month-1,1,12),length=new Date(year,month,0).getDate();
 const pad=(first.getDay()+6)%7,entries=datedEntries(),byDay=new Map();
 for(const e of entries){const records=byDay.get(e.due)||[];records.push(e);byDay.set(e.due,records)}
 const squares=Array.from({length:Math.ceil((pad+length)/7)*7},(_,i)=>{
  const d=i-pad+1;if(d<1||d>length)return '<span class="bh37-empty-day"></span>';
  const date=`${year}-${String(month).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  const rows=byDay.get(date)||[];
  return `<button type="button" class="bh37-day ${date===isoDay()?'today':''} ${date===chosenDay?'selected':''}" data-bh37-day="${date}" aria-label="${d}. ${month}. ${year}: ${rows.length} Einträge"><strong>${d}</strong>${rows.length?`<span class="bh37-dot-count">${rows.length}</span>`:''}</button>`;
 }).join('');
 const todayItems=(byDay.get(chosenDay)||[]).sort((a,b)=>a.time.localeCompare(b.time));
 const monthAll=entries.filter(e=>e.due.startsWith(calendarMonth));
 return `<section class="bh37-calendar" aria-label="Aufgabenkalender"><div class="bh37-calendar-head"><h2>Kalender</h2><button type="button" class="btn bh37-export" data-bh37-ics>⇩ Für Google Kalender (.ics)</button></div>
 <div class="bh37-month-nav"><button type="button" data-bh37-month="-1" aria-label="Vorheriger Monat">‹</button><strong>${escapeText(first.toLocaleDateString('de-DE',{month:'long',year:'numeric'}))}</strong><button type="button" data-bh37-month="1" aria-label="Nächster Monat">›</button></div>
 <div class="bh37-calendar-week">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>`<span>${x}</span>`).join('')}</div><div class="bh37-calendar-days">${squares}</div>
 <div class="bh37-appointments"><h3>${escapeText(deDate(chosenDay))}</h3>${todayItems.length?todayItems.map(e=>`<button type="button" class="bh37-event ${e.done?'is-done':''}" data-bh37-open-node="${escapeText(e.id)}"><span>${e.appointment?'📌':'□'}</span><strong>${escapeText(e.name)}</strong><small>${escapeText(e.time?e.time+' · '+e.area:e.area)}</small></button>`).join(''):'<p class="muted">Für diesen Tag ist nichts eingetragen.</p>'}</div>
 <div class="bh37-month-list"><h3>Im ganzen Monat · ${monthAll.length}</h3>${monthAll.slice().sort((a,b)=>a.due.localeCompare(b.due)||a.time.localeCompare(b.time)).map(e=>`<button type="button" class="bh37-event" data-bh37-open-node="${escapeText(e.id)}"><time>${escapeText(e.due.slice(8)+'.'+e.due.slice(5,7)+'.')}</time><strong>${escapeText(e.name)}</strong><small>${escapeText(e.area)}</small></button>`).join('')||'<p class="muted">Keine Aufgaben mit Fälligkeitsdatum.</p>'}</div>
 <p class="bh37-calendar-help">Fällige Aufgaben werden automatisch angezeigt. Der .ics-Export ist eine einmalige Übertragung, keine automatische Synchronisierung.</p></section>`;
}
function icsEscape(s){return String(s??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c)}
function exportIcs(){
 const entries=datedEntries();if(!entries.length){notice('Noch keine Termine oder Aufgaben mit Datum');return}
 const events=entries.map(e=>{
  const start=e.due.replace(/-/g,''),endDate=parseDay(e.due);endDate.setDate(endDate.getDate()+1);const end=isoDay(endDate).replace(/-/g,'');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const time=/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)?e.time.replace(':','')+'00':null;
  const dtStart=time?`DTSTART;TZID=Europe/Berlin:${start}T${time}`:`DTSTART;VALUE=DATE:${start}`;
  const dtEnd=time?`DTEND;TZID=Europe/Berlin:${start}T${String(Math.min(23,Number(e.time.slice(0,2))+1)).padStart(2,'0')}${e.time.slice(3,5)}00`:`DTEND;VALUE=DATE:${end}`;
  return `BEGIN:VEVENT\r\nUID:${icsEscape(e.id)}@brainhome.local\r\nDTSTAMP:${stamp}\r\n${dtStart}\r\n${dtEnd}\r\nSUMMARY:${icsEscape(e.name)}\r\nDESCRIPTION:${icsEscape(e.area+(e.done?' · Erledigt':''))}\r\nEND:VEVENT`;
 });
 const content='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//BrainHome//Aufgabenkalender 3.7//DE\r\nCALSCALE:GREGORIAN\r\n'+events.join('\r\n')+'\r\nEND:VCALENDAR\r\n';
 const url=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='BrainHome-Kalender-'+isoDay()+'.ics';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
// Safe optional period review: local notification on next opening, not an impossible background push.
const REVIEW_KEY='brainhome-v37-reviewed-periods';
function reviewCandidates(date=new Date()){
 const now=new Date(date),today=new Date(date);today.setHours(12,0,0,0);
 const weekEnd=endOfWeek(today);
 if(now.getDay()!==0||now.getHours()<18)weekEnd.setDate(weekEnd.getDate()-7);
 const weekStart=new Date(weekEnd);weekStart.setDate(weekStart.getDate()-6);
 const currentMonthEnd=new Date(now.getFullYear(),now.getMonth()+1,0,12);
 const monthEnd=(now.getDate()===currentMonthEnd.getDate()&&now.getHours()>=18)?currentMonthEnd:new Date(now.getFullYear(),now.getMonth(),0,12);
 const monthStart=new Date(monthEnd.getFullYear(),monthEnd.getMonth(),1,12);
 const year=(now.getMonth()===11&&now.getDate()===31&&now.getHours()>=18)?now.getFullYear():now.getFullYear()-1;
 return [
  {kind:'week',start:isoDay(weekStart),end:isoDay(weekEnd),title:'Wochenrückblick'},
  {kind:'month',start:isoDay(monthStart),end:isoDay(monthEnd),title:'Monatsrückblick'},
  {kind:'year',start:year+'-01-01',end:year+'-12-31',title:'Jahresrückblick'}
 ];
}
function eventsFor(period){
 const within=at=>{if(!at)return false;const date=String(at).slice(0,10);return date>=period.start&&date<=period.end};
 const created=(data.taskEvents||[]).filter(e=>e.type==='created'&&within(e.at));
 const done=(data.taskEvents||[]).filter(e=>e.type==='completed'&&within(e.at));
 const extra=(data.completionLog||[]).filter(e=>within(e.at)&&['routine','gift','prep'].includes(e.kind));
 const groups=new Map();
 for(const e of [...done,...extra]){
  const node=get(e.parentId||e.taskId||e.sourceId),area=node?rootOf(node)?.name||'Inbox':e.kind==='routine'?'Lebenshaltung':'Andere / Archiv';
  if(!groups.has(area))groups.set(area,[]);
  groups.get(area).push(e.name||node?.name||'Aufgabe');
 }
 return {created,done,extra,groups,count:done.length+extra.length};
}
const reviewDialog=document.createElement('dialog');reviewDialog.className='bh37-review-dialog';reviewDialog.id='bh37ReviewDialog';document.body.append(reviewDialog);
let pendingReviews=[];
function reviewShow(period){
 const e=eventsFor(period);const ratio=e.created.length?`${Math.round(e.count/e.created.length*100)} %`:(e.count?`${e.count} : 0`:'—');
 const groups=[...e.groups].sort((a,b)=>b[1].length-a[1].length).map(([label,names])=>`<section class="bh37-review-group"><h3>${escapeText(label)} <span>${names.length}</span></h3>${names.map(name=>`<div>✓ ${escapeText(name)}</div>`).join('')}</section>`).join('');
 const pieces=Array.from({length:42},(_,i)=>`<i style="--x:${(i*37)%100}%;--delay:${((i*13)%19)/10}s;--duration:${3+(i%7)/6}s;--rotate:${(i*41)%360}deg;--hue:${(i*89)%360}"></i>`).join('');
 reviewDialog.innerHTML=`<div class="bh37-confetti" aria-hidden="true">${pieces}</div><div class="bh37-review-content"><div class="bh37-review-top"><span>✨ ${period.title}</span><button type="button" class="mini" data-bh37-close-review>✕</button></div><small>${escapeText(period.start)} – ${escapeText(period.end)}</small><div class="bh37-review-metrics"><div><strong>${e.count}</strong><span>erledigt</span></div><div><strong>${e.created.length}</strong><span>hinzugefügt</span></div><div><strong>${ratio}</strong><span>Abschluss / Eingang</span></div></div>${groups||'<p>In diesem Zeitraum gab es noch keine erfassten Abschlüsse.</p>'}<button type="button" class="btn primary" data-bh37-close-review>Schließen</button></div>`;
 if(!reviewDialog.open)reviewDialog.showModal();
 try{const seen=JSON.parse(localStorage.getItem(REVIEW_KEY)||'{}');seen[period.kind+':'+period.end]=true;localStorage.setItem(REVIEW_KEY,JSON.stringify(seen))}catch{}
}
function scanReviews(){if(reviewDialog.open)return;let seen={};try{seen=JSON.parse(localStorage.getItem(REVIEW_KEY)||'{}')}catch{}
 const next=reviewCandidates().filter(p=>!seen[p.kind+':'+p.end]&&((eventsFor(p).count||eventsFor(p).created.length)>0));
 if(next.length){pendingReviews=next.slice(1);reviewShow(next[0])}
}
reviewDialog.addEventListener('close',()=>{if(pendingReviews.length)setTimeout(()=>reviewShow(pendingReviews.shift()),100)});
// Apply the visible-only customisations after the existing v3.6 rendering pipeline.
const previousRender=render;
render=function(...args){
 ensureLifeName();
 if(data.tab==='calendar'){
  document.querySelectorAll('[data-tab]').forEach(btn=>btn.classList.toggle('active',btn.dataset.tab==='calendar'));
  host.innerHTML=calendarHtml();
  try{localStorage.setItem('brainhome-v25-last-route',JSON.stringify({tab:'calendar',active:null}))}catch{}
  return;
 }
 const result=previousRender(...args);
 refreshHomeCounts();relocateRituals();renameNotesUI();prepareFoundationDeletion();
 if(data.tab==='tree'&&areaIsLife(get(data.active))){
  // Leisure maintenance gets no task dashboard, only sport / food / rituals.
  for(const elem of host.querySelectorAll('p.muted, .bh13-stat-head, .bh13-count'))if(/offene Aufgaben|Aufgabenzahl/i.test(elem.textContent))elem.remove();
 }
 return result;
};
// Navigation actions: events are delegated, so the page survives normal rerenders.
document.addEventListener('click',event=>{
 const month=event.target.closest('[data-bh37-month]'),day=event.target.closest('[data-bh37-day]'),go=event.target.closest('[data-bh37-open-node]'),exporter=event.target.closest('[data-bh37-ics]'),del=event.target.closest('[data-bh37-delete-project]'),close=event.target.closest('[data-bh37-close-review]');
 if(!month&&!day&&!go&&!exporter&&!del&&!close)return;
 event.preventDefault();event.stopImmediatePropagation();
 if(month){const [y,m]=calendarMonth.split('-').map(Number),d=new Date(y,m-1+Number(month.dataset.bh37Month),1);calendarMonth=isoDay(d).slice(0,7);chosenDay=calendarMonth+'-01';rememberMonth();render();}
 if(day){chosenDay=day.dataset.bh37Day;render()}
 if(go){const n=get(go.dataset.bh37OpenNode);if(n)openEditor(n.id)}
 if(exporter)exportIcs();
 if(del){const n=get(del.dataset.bh37DeleteProject);if(!n)return;
  const base=data.nodes.find(x=>x.parent===n.parent),root=rootOf(n);
  if(!root||!/^Studienstiftung(?: des deutschen Volkes)?$/i.test(root.name)||!base||base.name==='Studienstiftung')return;
  const count=kids(n.id).length;
  if(!confirm(`„${n.name}“ entfernen? ${count?`${count} direkte Unterpunkte bleiben erhalten und werden eine Ebene höher einsortiert.`:'Der Eintrag wird aus der Projektübersicht entfernt.'}`))return;
  // Keep a restorable original in BrainHome's trash, including notes.
  if(!Array.isArray(data.trash))data.trash=[];
  data.trash.push({id:uid(),label:n.name,deletedAt:new Date().toISOString(),items:[{field:'nodes',record:JSON.parse(JSON.stringify(n))}]});
  for(const child of kids(n.id))child.parent=n.parent;
  data.nodes=data.nodes.filter(x=>x.id!==n.id);
  save();render();notice('Projekt entfernt · Inhalte erhalten');
 }
 if(close){reviewDialog.close()}
},true);
// Stale previous versions may still restore to Home; make the calendar route explicit.
try{const saved=JSON.parse(localStorage.getItem('brainhome-v25-last-route')||'null');if(saved?.tab==='calendar'){data.tab='calendar'}}catch{}
render();
setTimeout(()=>{if(document.visibilityState!=='visible')return;if('requestIdleCallback' in window)requestIdleCallback(()=>scanReviews(),{timeout:8000});else scanReviews()},6500);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(()=>{if('requestIdleCallback' in window)requestIdleCallback(()=>scanReviews(),{timeout:6000});else scanReviews()},1800)},true);
window.BH37={datedEntries,reviewCandidates,eventsFor,taskCounts,findLife};
const style=document.createElement('style');style.textContent=`
/* v3.7: colors belong to category cards, not to the canvas or every task row */
#app .tree-scroll,#app .bh13-graph-scroll,#app .bh30-graph-scroll,#bh11TreeDialog .bh11-modal-scroll{background:#f9fcf8!important}
#app .task[data-area],#app .bh29-task,#app .bh13-graph-canvas{background:#fff}
#app .bh37-rituals{margin:15px 0 22px}
#app .bh37-rituals .private-panel{margin:0;box-shadow:none}
.bh37-remove-project{font-size:18px!important;color:#8a6664!important}
.bh37-calendar{max-width:900px;margin:13px auto 40px;color:#294936}
.bh37-calendar-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}.bh37-calendar-head h2{font-size:22px;margin:0}
.bh37-month-nav{display:flex;justify-content:space-between;align-items:center;gap:12px;background:#e8f2e9;border:1px solid #d1e1d3;border-radius:14px;padding:8px 12px;margin-bottom:9px;color:#2c593e}
.bh37-month-nav button{border:0;background:#fff;border-radius:8px;font-size:23px;min-width:37px;min-height:34px;color:#3a704e;cursor:pointer}
.bh37-calendar-week,.bh37-calendar-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}
.bh37-calendar-week span{text-align:center;font-size:11px;color:#66816e;font-weight:700;padding:8px 0}
.bh37-day,.bh37-empty-day{min-height:67px;border-radius:10px;background:#fff;border:1px solid #dfebdf;display:flex;flex-direction:column;align-items:start;justify-content:space-between;padding:7px;color:#355a42;cursor:pointer;font:inherit}
.bh37-day.today{border-color:#86b397}.bh37-day.selected{background:#dcebdd;border:2px solid #709e7c}.bh37-day strong{font-size:14px}
.bh37-dot-count{font-size:10px;border-radius:30px;background:#b9d6bf;padding:2px 6px;align-self:flex-end}
.bh37-appointments,.bh37-month-list{border:1px solid #e1eae0;background:#fff;border-radius:13px;padding:13px;margin-top:17px}
.bh37-appointments h3,.bh37-month-list h3{font-size:14px;margin:0 0 9px;color:#355c40}
.bh37-event{display:flex;align-items:center;gap:9px;width:100%;text-align:left;border:0;border-bottom:1px solid #e6eee5;padding:10px 4px;background:transparent;color:#3a5944;cursor:pointer}.bh37-event strong{font-size:13px;flex:1;min-width:0;overflow-wrap:anywhere}.bh37-event small{font-size:11px;color:#7a8a7e}.bh37-event.is-done{opacity:.6}.bh37-event time{font-size:11px;color:#688971}
.bh37-calendar-help{color:#748879;font-size:11px;margin-top:12px}
.bh37-review-dialog{border:0;border-radius:19px;width:min(93vw,690px);max-height:90dvh;padding:0;background:#fbfdfb;color:#294738;box-shadow:0 15px 80px #13271970;overflow:hidden}.bh37-review-dialog::backdrop{background:#132e2170}
.bh37-review-content{position:relative;z-index:2;padding:22px;max-height:90dvh;overflow:auto}.bh37-review-top{display:flex;justify-content:space-between;gap:8px;align-items:center;color:#305b42;font-weight:800;font-size:22px}
.bh37-review-content>small{color:#7a8c7d}.bh37-review-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:17px 0}
.bh37-review-metrics div{background:#eaf3e9;border-radius:12px;padding:13px 9px;text-align:center;display:grid;gap:3px}.bh37-review-metrics strong{font-size:23px}.bh37-review-metrics span{font-size:10px;color:#64806e}
.bh37-review-group{padding:11px 0;border-top:1px solid #e1eae0}.bh37-review-group h3{font-size:14px;margin:0 0 7px;display:flex;justify-content:space-between}.bh37-review-group div{font-size:12px;line-height:1.7}
.bh37-confetti{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:3}.bh37-confetti i{position:absolute;width:8px;height:13px;top:-20px;left:var(--x);transform:rotate(var(--rotate));background:hsl(var(--hue) 48% 75%);animation:bh37-fall var(--duration) ease-in var(--delay) forwards;opacity:0}
@keyframes bh37-fall{0%{transform:translateY(-18px) rotate(0);opacity:0}10%{opacity:1}85%{opacity:.85}100%{transform:translateY(600px) rotate(800deg);opacity:0}}
@media(max-width:430px){.bh37-day,.bh37-empty-day{min-height:51px;padding:5px}.bh37-review-content{padding:15px}.bh37-review-metrics strong{font-size:18px}.bh37-calendar-head h2{font-size:19px}}
@media(prefers-reduced-motion:reduce){.bh37-confetti i{animation:none;display:none}}
`;document.head.append(style);
})();


/* BrainHome 3.8 — living hub, editable cleaning schedule, skill goals and read-only Google Calendar. */
(() => {
'use strict';
const root=document.getElementById('app');
const x=s=>esc(s??'');
const day=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const daysFrom=s=>{const d=new Date(String(s).slice(0,10)+'T12:00:00');return Number.isFinite(d.getTime())?d:null};
const addDays=(s,by)=>{const d=daysFrom(s);if(!d)return null;d.setDate(d.getDate()+by);return day(d)};
const nicerDate=s=>s?new Date(s+'T12:00:00').toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}):'Noch nicht erledigt';
const life=()=>data.nodes.find(n=>n.parent===null&&(n.lifeArea===true||/^(?:sport\s*(?:und|&|\+)\s*essen|lebenshaltung)$/i.test(n.name||'')));
const inLife=()=>data.tab==='tree'&&get(data.active)?.id===life()?.id;
const list=(key)=>Array.isArray(data[key])?data[key]:(data[key]=[]);
const templateNames=['Schlafzimmer','Wohnzimmer','Küche','Arbeitszimmer','Flur','Bad'];
const defaultRooms=()=>templateNames.map((name,i)=>({id:`bh38-room-${i+1}`,name,frequencyDays:0,lastDone:'',items:[]}));
// Default rooms are virtual until the user edits or checks something: no premature
// save() on a fresh device that is still waiting to restore its Firebase backup.
const roomsInit=()=>Array.isArray(data.householdSettings)&&data.householdSettings.some(s=>s?.id==='clean-rooms-initialized');
const rooms=()=>roomsInit()?(data.cleanRooms||[]):data.cleanRooms?.length?data.cleanRooms:defaultRooms();
function mutableRooms(){if(!roomsInit()){data.cleanRooms=data.cleanRooms?.length?data.cleanRooms:defaultRooms();data.householdSettings=[...(data.householdSettings||[]),{id:'clean-rooms-initialized'}]}return data.cleanRooms}
let section='sport';try{const saved=localStorage.getItem('brainhome-v38-view');if(['sport','food','house'].includes(saved))section=saved;else if(localStorage.getItem('brainhome-v34-current')==='food')section='food'}catch{}
function setSection(s){section=s;try{localStorage.setItem('brainhome-v38-view',s)}catch{}}
const goalArray=()=>list('sportGoals');
const getGoal=id=>goalArray().find(g=>g.id===id);
const getRoom=id=>rooms().find(r=>r.id===id);
const getItem=(r,id)=>r?.items?.find(i=>i.id===id);
const dueDate=(last,freq)=>freq>0?(last?addDays(last,freq):day()):null;
const cleaningCurrent=i=>!!i.lastDone&&!i.manualReset&&(!(Number(i.frequencyDays)>0)||addDays(i.lastDone,Number(i.frequencyDays))>day());
const cleaningDue=i=>!cleaningCurrent(i);
function dueEntries(){const out=[];for(const room of rooms())for(const item of room.items||[]){const freq=Number(item.frequencyDays)||0;if(!freq)continue;out.push({room,item,next:dueDate(item.lastDone,freq)})}return out.sort((a,b)=>(a.next||'').localeCompare(b.next||'')||a.room.name.localeCompare(b.room.name,'de'))}
function sportGoalsHTML(){
 const g=goalArray();return `<section class="bh38-panel" aria-label="Sportziele"><div class="bh38-heading"><h3>🎯 Sportziele</h3><button type="button" class="btn" data-bh38-add-goal>＋ Ziel</button></div>
 ${g.length?g.map(goal=>{const steps=goal.steps||[],checked=steps.filter(s=>s.done).length;return `<article class="bh38-goal"><div class="bh38-goal-head"><div><strong>${x(goal.title)}</strong><small>${checked} von ${steps.length} Leveln erreicht</small></div><div><button type="button" class="mini" data-bh38-edit-goal="${x(goal.id)}" aria-label="Ziel bearbeiten">✎</button><button type="button" class="mini" data-bh38-remove-goal="${x(goal.id)}" aria-label="Ziel löschen">×</button></div></div><div class="bh38-progress"><span style="width:${steps.length?100*checked/steps.length:0}%"></span></div><div class="bh38-levels">${steps.map((s,i)=>`<div class="bh38-level"><label><input type="checkbox" data-bh38-level="${x(goal.id)}" data-step="${x(s.id)}" ${s.done?'checked':''}><span>${i+1}. ${x(s.name)}</span></label><button type="button" class="mini" data-bh38-edit-level="${x(goal.id)}" data-step="${x(s.id)}" aria-label="Level bearbeiten">✎</button><button type="button" class="mini" data-bh38-remove-level="${x(goal.id)}" data-step="${x(s.id)}" aria-label="Level löschen">×</button></div>`).join('')}</div><form class="bh38-inline-form" data-bh38-add-level="${x(goal.id)}"><input name="name" maxlength="180" required placeholder="Nächstes Level oder ein Schritt …"><button type="submit" class="btn">＋</button></form></article>`}).join(''):'<p class="muted">Ein Ziel anlegen und die Etappen auf dem Weg dorthin festhalten.</p>'}</section>`;
}
function safeRecipeTree(parent,seen=new Set(),depth=0){
 if(depth>8||seen.has(parent))return '';const visited=new Set(seen);visited.add(parent);
 return data.nodes.filter(n=>n.parent===parent).map(n=>{
   const children=data.nodes.filter(v=>v.parent===n.id);
   if(children.length&&n.kind==='category')return `<details class="bh38-recipe-group"><summary>📂 ${x(n.name)}</summary><div>${safeRecipeTree(n.id,visited,depth+1)}</div></details>`;
   return `<div class="bh38-recipe-entry"><span>🍽️ ${x(n.name)}</span><button class="mini" type="button" data-bh38-recipe="${x(n.id)}" aria-label="Rezept öffnen">Öffnen</button></div>`;
 }).join('');
}
function sharedFood(){
 const priv=privateRoot?.(),candidates=data.nodes.filter(n=>n.parent&&/rezeptbuch/i.test(String(n.name||''))&&rootOf(n)?.id===priv?.id);
 const source=document.createElement('div');source.innerHTML=specialsHTML();
 const sections=['food','shopping'].map(key=>source.querySelector(`.private-panel[data-panel="${key}"]`)?.outerHTML||'').join('');
 const recipes=candidates.map(n=>`<section class="bh38-recipes"><div class="bh38-heading"><h3>${x(n.name)}</h3><button class="btn" type="button" data-bh38-add-recipe="${x(n.id)}">＋ Rezept</button></div>${safeRecipeTree(n.id)||'<p class="muted">Noch keine Rezepte eingetragen.</p>'}</section>`).join('');
 return `<div class="bh38-shared-food">${recipes||'<p class="muted">Kein Rezeptbuch gefunden. Die vorhandenen Rezepte unter Privat bleiben unverändert.</p>'}${sections}</div>`;
}
function houseHTML(){
 const rs=rooms(),clean=dueEntries().filter(e=>cleaningDue(e.item)).slice(0,6);
 const cell=(r,side)=>{const items=(r.items||[]).filter(i=>(i.column==='tidy'?'tidy':'clean')===side);
  return `<div class="bh39-cell">${items.map(i=>`<label class="bh39-clean-line"><input type="checkbox" data-bh39-check="${x(r.id)}" data-item="${x(i.id)}" ${cleaningCurrent(i)?'checked':''}><span class="${cleaningCurrent(i)?'is-checked':''}" data-bh39-edit-item="${x(r.id)}" data-item="${x(i.id)}" title="Antippen zum Bearbeiten">${x(i.name)}</span></label>`).join('')}<button type="button" class="bh39-plus" aria-label="${side==='tidy'?'Aufräumaufgabe':'Putzaufgabe'} hinzufügen" data-bh39-add-clean="${x(r.id)}" data-column="${side}">＋</button></div>`};
 return `<section class="bh34-body bh38-house bh39-house"><section class="bh39-white-plan"><div class="bh39-plan-header"><h3>Putzplan</h3><button type="button" class="bh39-plus" aria-label="Raum hinzufügen" title="Raum hinzufügen" data-bh38-add-room>＋</button></div>
 <div class="bh39-table"><div class="bh39-table-head"><strong>Aufräumen</strong><strong>Putzen</strong></div>${rs.map(r=>`<section class="bh39-room"><div class="bh39-room-title"><button type="button" data-bh39-edit-room="${x(r.id)}" title="Raum bearbeiten (auch löschen)">${x(r.name)}</button><label title="Den gesamten Raum als gemacht markieren"><input type="checkbox" data-bh39-check="${x(r.id)}" ${cleaningCurrent(r)?'checked':''}> Raum</label></div><div class="bh39-room-cells">${cell(r,'tidy')}${cell(r,'clean')}</div></section>`).join('')}</div>
 <div class="bh39-clean-stats"><h4>Zuletzt erledigt</h4>${(data.cleanHistory||[]).slice(-12).reverse().map(h=>`<div><span>${x(h.name)}</span><time>${x(nicerDate(h.date))}</time></div>`).join('')||'<p class="muted">Noch keine Einträge.</p>'}</div>
 </section><section class="bh39-next" ${clean.length?'':'hidden'}><strong>Als Nächstes</strong>${clean.map(e=>`<span>${x(e.room.name)} · ${x(e.item.name)}</span>`).join('')}</section><div id="bh38RitualSlot"></div></section>`;
}
// Render after the existing, fully tested v3.7 navigation and data pipeline.
const previousRender=render;
render=function(...args){
 const result=previousRender(...args);
 if(inLife()){
   const hub=root.querySelector('#bh35Hub');if(hub){
     const originalTabs=hub.querySelector('.bh34-tabs');if(originalTabs)originalTabs.hidden=true;
     const tabs=document.createElement('div');tabs.className='bh38-tabs';tabs.innerHTML=[['sport','🏋️ Sport'],['food','🥗 Essen'],['house','🧹 Haushalt']].map(([value,label])=>`<button type="button" class="${section===value?'active':''}" aria-pressed="${section===value}" data-bh38-tab="${value}">${label}</button>`).join('');hub.prepend(tabs);
     if(section==='house'){
       hub.querySelector('#bh34Workout')?.remove();hub.querySelector('#bh34Meals')?.remove();
       hub.insertAdjacentHTML('beforeend',houseHTML());
       const oldRitual=root.querySelector('#bh37Rituals');
       if(oldRitual){hub.querySelector('#bh38RitualSlot')?.append(oldRitual)}
       else hub.querySelector('#bh38RitualSlot')?.insertAdjacentHTML('beforeend',foldPanel('routines','🌿 Rituale',routinesHTML()));
     }else{
       root.querySelector('#bh37Rituals')?.remove();
       if(section==='sport')hub.insertAdjacentHTML('beforeend',sportGoalsHTML());
       if(section==='food')hub.insertAdjacentHTML('beforeend',sharedFood());
     }
   }
 }
 if(data.tab==='projects'||data.tab==='home'){
   const p=life();if(p){const el=root.querySelector(`.project[data-id="${CSS.escape(p.id)}"] small`);
     if(el){const due=(data.routines||[]).filter(r=>r.asTask===true&&routineDue(r)).length;const cleaning=rooms().flatMap(r=>[r,...(r.items||[])]).filter(i=>i.asTask===true&&cleaningDue(i)).length;const tasks=data.nodes.filter(n=>isTask(n)&&!n.done&&rootOf(n)?.id===p.id).length;el.textContent=`${due+cleaning+tasks} offene Aufgaben`;}
   }
 }
 const f=root.querySelector('.bh27-foundation-appointments');if(f){
   let expanded=false;try{expanded=localStorage.getItem('brainhome-v38-foundation-dates')==='open'}catch{}
   f.querySelector('.bh27-foundation-heading h3')?.remove();const details=document.createElement('details');details.className='bh38-foundation-fold';details.dataset.bh38FoundationFold='1';details.open=expanded;
   details.innerHTML=`<summary>📅 Anstehende Termine</summary><div></div>`;details.lastElementChild.append(...Array.from(f.childNodes));f.replaceWith(details);
 }
 if(data.tab==='calendar')decorateCalendar();
 return result;
};
// Generic edit dialog for cleaning rooms and their individually scheduled items.
const editDlg=document.createElement('dialog');editDlg.className='bh38-editor';editDlg.innerHTML=`<form class="modal"><h2 id="bh38EditTitle"></h2><label class="field">Name<input name="name" maxlength="140" required></label><label class="field">Reinigungsintervall in Tagen (optional)<input name="frequencyDays" type="number" min="0" max="3650" step="1" placeholder="z. B. 7"></label><label class="field">Zuletzt gereinigt<input type="date" name="lastDone"></label><label class="field" id="bh39ColumnField">Bereich<select name="column"><option value="tidy">Aufräumen</option><option value="clean">Putzen</option></select></label><label class="field bh39-task-option"><input type="checkbox" name="asTask"> Als offene Aufgabe zählen, wenn fällig</label><footer><button class="btn" type="button" data-bh38-cancel>Abbrechen</button><button class="btn primary" type="submit">Speichern</button></footer></form>`;document.body.append(editDlg);
let editing=null;
function editCleaning(kind,roomId=null,itemId=null){
 editing={kind,roomId,itemId};const room=getRoom(roomId),obj=kind==='room'?room:getItem(room,itemId),f=editDlg.querySelector('form');
 f.elements.name.value=obj?.name||'';f.elements.frequencyDays.value=obj?.frequencyDays||'';f.elements.lastDone.value=obj?.lastDone||'';f.elements.column.value=obj?.column||'clean';f.elements.asTask.checked=obj?.asTask===true;editDlg.querySelector('#bh39ColumnField').hidden=kind==='room';
 editDlg.querySelector('#bh38EditTitle').textContent=kind==='room'?(obj?'Raum bearbeiten':'Raum hinzufügen'):(obj?'Putzaufgabe bearbeiten':'Putzaufgabe hinzufügen');editDlg.showModal();
}
editDlg.querySelector('[data-bh38-cancel]').onclick=()=>editDlg.close();
editDlg.querySelector('form').addEventListener('submit',e=>{
 e.preventDefault();if(!editing)return;const f=e.target,name=f.elements.name.value.trim(),freq=Number(f.elements.frequencyDays.value||0),last=f.elements.lastDone.value;
 if(!name||!Number.isInteger(freq)||freq<0||freq>3650)return;
 const rs=mutableRooms(),room=rs.find(r=>r.id===editing.roomId),asTask=f.elements.asTask.checked,column=f.elements.column.value;
 if(editing.kind==='room'){
   const existing=room||{id:uid(),items:[]};Object.assign(existing,{name,frequencyDays:freq,lastDone:last,asTask});if(!room)rs.push(existing);
 }else{
   if(!room)return;room.items=Array.isArray(room.items)?room.items:[];
   const item=room.items.find(i=>i.id===editing.itemId)||{id:uid()};Object.assign(item,{name,frequencyDays:freq,lastDone:last,column,asTask});if(!room.items.some(i=>i.id===item.id))room.items.push(item);
 }
 save();editDlg.close();render();
});
function markCleaning(roomId,itemId){const r=mutableRooms().find(q=>q.id===roomId);if(!r)return;
 const obj=itemId?getItem(r,itemId):r;if(!obj)return;obj.lastDone=day();obj.manualReset=false;
 list('cleanHistory').push({id:uid(),roomId:r.id,itemId:itemId||null,name:obj.name,date:day(),at:new Date().toISOString()});save();render();notice('Reinigung gespeichert');
}
function captureOpenRooms(){const host=root.querySelector('.bh38-house');if(!host)return;for(const el of host.querySelectorAll('.bh38-room-details')){
 const roomName=el.closest('tr')?.previousElementSibling?.querySelector('th strong')?.textContent;
 const room=mutableRooms().find(r=>r.name===roomName);if(room)room.open=el.open;
 }}
// Goals and cleaning interactions: all existing data is only mutated by explicit actions.
document.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-bh39-add-clean],[data-bh39-edit-item],[data-bh39-edit-room]');if(!trigger)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(trigger.dataset.bh39AddClean){editCleaning('item',trigger.dataset.bh39AddClean);editDlg.querySelector('form').elements.column.value=trigger.dataset.column||'clean'}
 else if(trigger.dataset.bh39EditItem)editCleaning('item',trigger.dataset.bh39EditItem,trigger.dataset.item);
 else if(trigger.dataset.bh39EditRoom){const r=getRoom(trigger.dataset.bh39EditRoom);if(!r)return;const choice=prompt('Raum: Name ändern oder zum Entfernen „LÖSCHEN“ eingeben',r.name);if(choice===null)return;if(choice.trim().toUpperCase()==='LÖSCHEN'){
   if(confirm(`Raum „${r.name}“ und seine ${(r.items||[]).length} Putzpunkte entfernen?`)){data.cleanRooms=mutableRooms().filter(q=>q.id!==r.id);save();render()}
 }else if(choice.trim()){mutableRooms().find(q=>q.id===r.id).name=choice.trim();save();render()}}
},true);
document.addEventListener('change',e=>{
 const clean=e.target.closest('[data-bh39-check]');if(clean){const r=mutableRooms().find(q=>q.id===clean.dataset.bh39Check),obj=clean.dataset.item?getItem(r,clean.dataset.item):r;if(!obj)return;
   if(clean.checked){markCleaning(r.id,clean.dataset.item)}else{obj.manualReset=true;save();render()}return;
 }
 const ready=e.target.closest('[data-bh39-prepared]');if(ready){const id=ready.dataset.bh39Prepared;if(!id)return;const arr=prepList(),entry=arr.find(q=>q.id===id);if(entry){entry.done=ready.checked;entry.updatedAt=new Date().toISOString()}else arr.push({id,done:ready.checked,updatedAt:new Date().toISOString()});save();render();}
},true);
document.addEventListener('toggle',e=>{const d=e.target.closest?.('[data-bh39-fold]');if(!d)return;try{localStorage.setItem('brainhome-v39-'+(d.dataset.bh39Fold==='google'?'google-open':'appointments-open'),d.open?'1':'0')}catch{}},true);
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-bh38-tab],[data-bh38-add-goal],[data-bh38-edit-goal],[data-bh38-remove-goal],[data-bh38-edit-level],[data-bh38-remove-level],[data-bh38-add-room],[data-bh38-edit-room],[data-bh38-remove-room],[data-bh38-add-item],[data-bh38-edit-item],[data-bh38-remove-item],[data-bh38-done-room],[data-bh38-done-item],[data-bh38-add-recipe],[data-bh38-recipe]');
 if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 if(b.dataset.bh38Tab){const next=b.dataset.bh38Tab;setSection(next);if(next==='sport'||next==='food'){
   const old=root.querySelector(`.bh34-tabs [data-bh35-tab="${next}"]`);if(old){old.click();return;}}
   render();return;
 }
 if(b.hasAttribute('data-bh38-add-goal')){const title=prompt('Dein neues Sportziel');if(title?.trim()){goalArray().push({id:uid(),title:title.trim(),steps:[],createdAt:new Date().toISOString()});save();render()}return}
 if(b.dataset.bh38EditGoal){const g=getGoal(b.dataset.bh38EditGoal),name=g&&prompt('Sportziel bearbeiten',g.title);if(g&&name?.trim()){g.title=name.trim();save();render()}return}
 if(b.dataset.bh38RemoveGoal){const g=getGoal(b.dataset.bh38RemoveGoal);if(g&&confirm(`„${g.title}“ und seine Level entfernen?`)){data.sportGoals=goalArray().filter(q=>q.id!==g.id);save();render()}return}
 if(b.dataset.bh38EditLevel){const g=getGoal(b.dataset.bh38EditLevel),s=g?.steps?.find(q=>q.id===b.dataset.step),name=s&&prompt('Level bearbeiten',s.name);if(s&&name?.trim()){s.name=name.trim();save();render()}return}
 if(b.dataset.bh38RemoveLevel){const g=getGoal(b.dataset.bh38RemoveLevel),s=g?.steps?.find(q=>q.id===b.dataset.step);if(s&&confirm(`Level „${s.name}“ entfernen?`)){g.steps=g.steps.filter(q=>q.id!==s.id);save();render()}return}
 if(b.hasAttribute('data-bh38-add-room'))return editCleaning('room');
 if(b.dataset.bh38EditRoom)return editCleaning('room',b.dataset.bh38EditRoom);
 if(b.dataset.bh38RemoveRoom){const r=getRoom(b.dataset.bh38RemoveRoom);if(r&&confirm(`Raum „${r.name}“ mitsamt seinen ${(r.items||[]).length} Einträgen löschen?`)){data.cleanRooms=mutableRooms().filter(q=>q.id!==r.id);save();render()}return}
 if(b.dataset.bh38AddItem)return editCleaning('item',b.dataset.bh38AddItem);
 if(b.dataset.bh38EditItem)return editCleaning('item',b.dataset.bh38EditItem,b.dataset.item);
 if(b.dataset.bh38RemoveItem){const r=getRoom(b.dataset.bh38RemoveItem),s=getItem(r,b.dataset.item);if(s&&confirm(`„${s.name}“ entfernen?`)){r.items=r.items.filter(q=>q.id!==s.id);save();render()}return}
 if(b.dataset.bh38DoneRoom)return markCleaning(b.dataset.bh38DoneRoom);
 if(b.dataset.bh38DoneItem)return markCleaning(b.dataset.bh38DoneItem,b.dataset.item);
 if(b.dataset.bh38AddRecipe){openEditor(null,b.dataset.bh38AddRecipe);if(document.getElementById('kind'))document.getElementById('kind').value='list';if(document.getElementById('checkable'))document.getElementById('checkable').checked=false;return}
 if(b.dataset.bh38Recipe){openEditor(b.dataset.bh38Recipe);return}
},true);
document.addEventListener('change',e=>{const i=e.target.closest('[data-bh38-level]');if(!i)return;
 const g=getGoal(i.dataset.bh38Level),s=g?.steps?.find(q=>q.id===i.dataset.step);if(s){s.done=i.checked;s.doneAt=i.checked?new Date().toISOString():null;save();render()}
},true);
document.addEventListener('submit',e=>{const f=e.target.closest('[data-bh38-add-level]');if(!f)return;e.preventDefault();e.stopImmediatePropagation();const g=getGoal(f.dataset.bh38AddLevel),name=f.elements.name?.value?.trim();if(g&&name){g.steps=g.steps||[];g.steps.push({id:uid(),name,done:false,doneAt:null});save();render()}},true);
document.addEventListener('toggle',e=>{const el=e.target;if(el.matches('[data-bh38-foundation-fold]')){try{localStorage.setItem('brainhome-v38-foundation-dates',el.open?'open':'closed')}catch{}}if(el.matches('[data-bh38-room-open]')){const current=mutableRooms().find(r=>r.id===el.dataset.bh38RoomOpen);if(current)current.open=el.open;}},true);
// Google Calendar: read-only OAuth token model; no Google data or credentials in Firebase,
// and no access token stored in localStorage. User grants the scope interactively.
const CLIENT_KEY='brainhome-v38-google-oauth-client';let clientId='';try{clientId=localStorage.getItem(CLIENT_KEY)||''}catch{}
let accessToken='',tokenExpiry=0,loadingGoogle=false,googleError='',googleStatus='',googleEvents=[],fetchedMonth='',calendarNames=[],pendingKey='',oauthClient=null;
// Prevent an API error from recursively triggering an endless fetch -> render -> fetch cycle.
let googleRetryAfter=0,googleFailures=0;
const googleReady=()=>!!accessToken&&Date.now()<tokenExpiry;
function calendarMonthKey(){const title=root.querySelector('.bh37-month-nav strong')?.textContent||''; // use actual displayed calendar grid, not device current month
 const calendarField=localStorage.getItem('brainhome-v37-calendar-month');return /^\d{4}-\d{2}$/.test(calendarField||'')?calendarField:day().slice(0,7);
}
function monthEdges(month){const [y,m]=month.split('-').map(Number);return [new Date(Date.UTC(y,m-1,1)-36*3600000).toISOString(),new Date(Date.UTC(y,m,1)+36*3600000).toISOString()]}
async function loadGIS(){if(window.google?.accounts?.oauth2)return;
 await new Promise((resolve,reject)=>{const old=document.querySelector('script[data-bh38-gis]');if(old){old.addEventListener('load',resolve,{once:true});old.addEventListener('error',()=>reject(new Error('Google-Anmeldung konnte nicht geladen werden')),{once:true});return}
 const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.dataset.bh38Gis='1';s.onload=resolve;s.onerror=()=>reject(new Error('Google-Anmeldung konnte nicht geladen werden'));document.head.append(s)});
}
async function googleFetch(path,params={}){
 const url=new URL('https://www.googleapis.com/calendar/v3/'+path);for(const [k,v] of Object.entries(params))if(v!=null)url.searchParams.set(k,String(v));
 const result=await fetch(url.toString(),{headers:{Authorization:'Bearer '+accessToken},cache:'no-store'});
 if(!result.ok){let err=String(result.status);try{const body=await result.json();err=body?.error?.message||err}catch{}if(result.status===401){accessToken='';tokenExpiry=0}throw Error(err)}return await result.json();
}
async function loadGoogleMonth(force=false){
 if(!googleReady()||data.tab!=='calendar')return;const month=calendarMonthKey();if(loadingGoogle||(!force&&(fetchedMonth===month||Date.now()<googleRetryAfter)))return;
 loadingGoogle=true;googleError='';googleStatus='Google-Termine laden …';pendingKey=month;decorateCalendar();
 try{
  const [start,end]=monthEdges(month);const calendars=await googleFetch('users/me/calendarList',{maxResults:100});
  const active=(calendars.items||[]).filter(c=>{const id=String(c.id||'').toLowerCase(),name=String(c.summary||'');return c.selected!==false&&!c.hidden&&!(/holiday@group\.v\.calendar\.google\.com|#holiday@/i.test(id)||/^(?:Feiertage(?: in .*)?|Holidays(?: in .*)?|Public holidays(?: in .*)?|Gesetzliche Feiertage.*)$/i.test(name))}).slice(0,20);
  calendarNames=active.map(c=>c.summary||c.id);const all=[];
  for(const c of active){let pageToken;let page=0;do{
    const response=await googleFetch(`calendars/${encodeURIComponent(c.id)}/events`,{singleEvents:'true',orderBy:'startTime',timeMin:start,timeMax:end,maxResults:250,pageToken});
    for(const ev of response.items||[])if(ev.status!=='cancelled'&&ev.start){all.push({id:c.id+'/'+ev.id,title:ev.summary||'(Ohne Titel)',calendar:c.summary||'Google Kalender',start:ev.start,end:ev.end||{},htmlLink:ev.htmlLink||'',allDay:!!ev.start.date})}
    pageToken=response.nextPageToken;page++;
  }while(pageToken&&page<4)}
  if(pendingKey===month){googleEvents=all.filter(ev=>eventDays(ev).some(d=>d.startsWith(month)));fetchedMonth=month;googleStatus=`${googleEvents.length} Google-Termine · ${active.length} Kalender`;googleFailures=0;googleRetryAfter=0}
 }catch(error){googleError=error.message||String(error);googleStatus='Google-Verbindung prüfen';googleFailures++;googleRetryAfter=Date.now()+Math.min(300000,30000*Math.pow(2,Math.min(googleFailures-1,4)))}
 finally{loadingGoogle=false;render()}
}
function joinDay(dateTime){if(!dateTime)return '';const date=new Date(dateTime);if(!Number.isFinite(date.getTime()))return '';const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));return `${parts.year}-${parts.month}-${parts.day}`}
function gDate(ev){return ev.start.date||joinDay(ev.start.dateTime)}
function eventDays(ev){const start=gDate(ev),end=ev.allDay?ev.end?.date:joinDay(ev.end?.dateTime||ev.start.dateTime);if(!start)return [];
 const until=ev.allDay&&end?addDays(end,-1):end||start;const out=[];for(let date=start,k=0;date&&date<=until&&k<75;date=addDays(date,1),k++)out.push(date);return out;
}
const gTime=ev=>ev.allDay?'Ganztägig':(ev.start.dateTime?new Date(ev.start.dateTime).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'}):'');
function googleBar(){const connected=googleReady();const label=googleError?'⚠ '+googleError:googleStatus||(connected?'Google verbunden':'Google verbinden');
 let open=false;try{open=localStorage.getItem('brainhome-v39-google-open')==='1'}catch{}
 return `<details class="bh39-settings" data-bh39-fold="google" ${open?'open':''}><summary>⚙ Kalender-Verbindung <span>${connected?'● Verbunden':'Einrichten'}</span></summary><div class="bh39-settings-inner">
 ${!clientId?`<div class="bh38-google-setup"><label>OAuth-Client-ID (Web-App)<input id="bh38ClientInput" type="text" placeholder="…apps.googleusercontent.com" autocomplete="off"></label><button class="btn" data-bh38-save-client>Einrichten</button></div>`:''}
 <div class="bh38-google-actions">${clientId?`<button type="button" class="btn" data-bh38-connect-google>${connected?'Neu verbinden':'Mit Google verbinden'}</button><button type="button" class="mini" data-bh38-change-client>⚙ Client-ID</button>`:''}${connected?`<button type="button" class="btn" data-bh38-refresh-google ${loadingGoogle?'disabled':''}>⟳ Aktualisieren</button><button type="button" class="btn" data-bh38-disconnect-google>Trennen</button>`:''}<button type="button" class="btn" data-bh37-ics>⇩ ICS-Export</button></div><small role="status">${x(label)}</small></div></details>`;
}
function prepList(){return list('calendarPreparations')}
function isPrepared(id){return prepList().some(p=>p.id===id&&p.done)}
function isUpcoming(event){
 const today=day();if(event.date<today)return false;if(event.date>today)return true;
 if(!event.timestamp)return true;return event.timestamp>Date.now();
}
function googleAsEntry(ev){const start=gDate(ev),end=ev.allDay?addDays(ev.end?.date||'',-1):joinDay(ev.end?.dateTime||ev.start?.dateTime);const date=start<day()&&end>=day()?day():start;
 const timestamp=ev.allDay?null:Date.parse((start<day()&&end>=day()?ev.end?.dateTime:ev.start?.dateTime)||'');
 return {id:'google:'+ev.id,date,name:ev.title,time:gTime(ev),timestamp,source:'google',url:ev.htmlLink||'',done:false}}
function localAsEntry(ev){const time=/^([01]\d|2[0-3]):[0-5]\d$/.test(ev.time||'')?ev.time:null;
 return {id:'brainhome:'+ev.id,date:ev.due,name:ev.name,time:time||'',timestamp:time?new Date(ev.due+'T'+time+':00').getTime():null,source:'brainhome',done:ev.done}}
function entryHtml(ev){const ready=isPrepared(ev.id),grey=ready||ev.done;return `<div class="bh39-event ${grey?'is-prepared':''}"><label><input type="checkbox" data-bh39-prepared="${x(ev.id)}" ${ready?'checked':''} ${ev.done?'disabled':''} title="Vorbereitung abgeschlossen"><span>${x(ev.date.slice(8)+'.'+ev.date.slice(5,7)+'.')}</span><strong>${x(ev.name)}</strong></label><small>${x(ev.time)}</small>${ev.source==='brainhome'?`<button class="mini" type="button" title="Aufgabe bearbeiten" data-bh37-open-node="${x(ev.id.slice(10))}">✎</button>`:ev.url.startsWith('https://')?`<a href="${x(ev.url)}" target="_blank" rel="noopener noreferrer" aria-label="In Google Kalender öffnen">↗</a>`:''}</div>`}
function decorateCalendar(){
 const host=root.querySelector('.bh37-calendar');if(!host)return;
 host.querySelector('.bh38-googlebar,.bh39-settings')?.remove();host.insertAdjacentHTML('afterbegin',googleBar());
 host.querySelector('.bh37-export')?.remove();
 // Render one unified, collapsible list of future items from both calendars.
 const month=calendarMonthKey();const googleActive=googleReady()&&fetchedMonth===month;
 const local=window.BH37.datedEntries().filter(e=>e.due.startsWith(month)).map(localAsEntry);
 const remote=googleActive?googleEvents.map(googleAsEntry):[];
 const all=[...local,...remote].filter(isUpcoming).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''));
 host.querySelector('.bh37-appointments')?.remove();host.querySelector('.bh37-month-list')?.remove();
 // The calendar itself remains selectable; the list below is always consolidated.
 const old=host.querySelector('.bh39-upcoming');old?.remove();
 let open=false;try{open=localStorage.getItem('brainhome-v39-appointments-open')==='1'}catch{}
 host.insertAdjacentHTML('beforeend',`<details class="bh39-upcoming" data-bh39-fold="appointments" ${open?'open':''}><summary>📋 Anstehende Termine <span>${all.length}</span></summary><div class="bh39-events">${all.length?all.map(entryHtml).join(''):'<p class="muted">Keine anstehenden Termine in diesem Monat.</p>'}</div></details>`);
 if(googleActive){const grouped=new Map();for(const ev of googleEvents)for(const date of eventDays(ev)){if(!date.startsWith(month))continue;grouped.set(date,(grouped.get(date)||0)+1)}
  for(const btn of host.querySelectorAll('[data-bh37-day]')){const n=grouped.get(btn.dataset.bh37Day)||0;if(!n)continue;const old=btn.querySelector('.bh37-dot-count'),before=Number(old?.textContent||0);if(old)old.textContent=before+n;else btn.insertAdjacentHTML('beforeend',`<span class="bh37-dot-count">${n}</span>`)}
 }
 if(googleReady()&&!googleActive&&!loadingGoogle&&Date.now()>=googleRetryAfter)void loadGoogleMonth();
}
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-bh38-save-client],[data-bh38-change-client],[data-bh38-connect-google],[data-bh38-refresh-google],[data-bh38-disconnect-google]');if(!button)return;
 e.preventDefault();e.stopImmediatePropagation();
 if(button.hasAttribute('data-bh38-change-client')){if(confirm('Google-OAuth-Client-ID auf diesem Gerät ändern?')){clientId='';accessToken='';fetchedMonth='';localStorage.removeItem(CLIENT_KEY);render()}return}
 if(button.hasAttribute('data-bh38-save-client')){const val=root.querySelector('#bh38ClientInput')?.value?.trim()||'';if(!/^[0-9]+-[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(val))return alert('Bitte die vollständige OAuth-Client-ID einer Google-Webanwendung verwenden.');clientId=val;localStorage.setItem(CLIENT_KEY,val);render();return}
 if(button.hasAttribute('data-bh38-disconnect-google')){if(accessToken&&window.google?.accounts?.oauth2?.revoke)window.google.accounts.oauth2.revoke(accessToken,()=>{});accessToken='';tokenExpiry=0;googleEvents=[];fetchedMonth='';googleStatus='Getrennt';render();return}
 if(button.hasAttribute('data-bh38-refresh-google')){fetchedMonth='';await loadGoogleMonth(true);return}
 if(button.hasAttribute('data-bh38-connect-google')){
   try{if(!window.google?.accounts?.oauth2){await loadGIS();googleStatus='Anmeldung bereit. Bitte nochmals auf „Mit Google verbinden“ tippen.';render();return}oauthClient=window.google.accounts.oauth2.initTokenClient({client_id:clientId,scope:'https://www.googleapis.com/auth/calendar.readonly',callback:async response=>{
     if(response.error){googleError=response.error;render();return}
     accessToken=response.access_token;tokenExpiry=Date.now()+(Math.max(30,Number(response.expires_in)||3500)-15)*1000;fetchedMonth='';googleFailures=0;googleRetryAfter=0;googleError='';googleStatus='Verbunden';render();await loadGoogleMonth(true);
   }});oauthClient.requestAccessToken({prompt:'consent'});
   }catch(error){googleError=error.message||String(error);render()}
 }
},true);
const css=document.createElement('style');css.textContent=`
.bh38-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:6px;gap:6px;background:#e9f1e9}
.bh38-tabs button{border:0;border-radius:10px;padding:12px 6px;background:transparent;color:#4e6657;font-size:13px;font-weight:700;cursor:pointer;white-space:nowrap}
.bh38-tabs button.active{background:white;color:#2b573b;box-shadow:0 1px 8px #23482f22}
.bh38-panel,.bh38-recipes{margin:12px;padding:16px;background:white;border:1px solid #dce8dc;border-radius:13px;color:#30513b}
.bh38-panel h3,.bh38-recipes h3{font-size:15px;margin:0;color:#315a41}.bh38-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:0 0 12px}
.bh38-goal{background:#f8fbf7;border:1px solid #e2ebe0;border-radius:12px;padding:13px;margin:9px 0}.bh38-goal-head{display:flex;justify-content:space-between;gap:10px}.bh38-goal-head>div:first-child{display:grid;gap:4px}.bh38-goal-head small{color:#748a78;font-size:11px}
.bh38-progress{height:6px;background:#e4eee2;border-radius:15px;margin:12px 0;overflow:hidden}.bh38-progress span{display:block;height:100%;background:#84ab90;border-radius:15px}
.bh38-levels{display:grid;gap:4px}.bh38-level{display:flex;gap:5px;align-items:center;background:white;padding:7px 8px;border-radius:8px}.bh38-level label{flex:1;min-width:0;display:flex;gap:8px;align-items:center;font-size:12px}.bh38-level input{accent-color:#689a76}
.bh38-inline-form{display:flex;gap:6px;margin-top:10px}.bh38-inline-form input{flex:1;min-width:0;border:1px solid #d3e3d3;border-radius:8px;padding:10px;font-size:12px}
.bh38-shared-food{padding:0 0 15px}.bh38-recipes{margin-bottom:12px}.bh38-recipe-entry,.bh38-clean-item{display:flex;align-items:center;justify-content:space-between;gap:7px;padding:9px;border-bottom:1px solid #e8eee6;font-size:12px}.bh38-recipe-entry span{flex:1;min-width:0;overflow-wrap:anywhere}
.bh38-recipe-group{border-left:2px solid #d9e7d9;margin:7px 0;padding-left:11px}.bh38-recipe-group summary{cursor:pointer;font-weight:650;font-size:12px;padding:8px 1px}.bh38-shared-food>.private-panel{margin:12px!important}
.bh38-house{gap:2px}.bh38-house .bh38-panel{margin:0 0 12px}.bh38-clean-table{overflow-x:auto}.bh38-clean-table table{width:100%;border-collapse:collapse;font-size:12px}.bh38-clean-table th,.bh38-clean-table td{padding:10px 5px;border-bottom:1px solid #edf2ed;vertical-align:middle;text-align:left}.bh38-clean-table td:last-child{white-space:nowrap}.bh38-clean-table .mini{padding:4px;min-width:22px}.bh38-room-row{background:#f4f8f3}.bh38-room-row small{font-weight:400;color:#708575;font-size:10px}.bh38-room-details summary{font-size:11px;color:#688675;padding:7px;cursor:pointer}.bh38-clean-children{padding:7px}.bh38-clean-item{background:#fcfdfb;gap:5px}.bh38-clean-item>div{flex:1;min-width:0}.bh38-clean-item small{display:block;font-size:10px;color:#788c7b;margin-top:3px}.bh38-next{display:flex;justify-content:space-between;gap:10px;align-items:center;border-top:1px solid #e5ede4;padding:11px 0}.bh38-next>span{display:grid;gap:3px}.bh38-next small{color:#778d7d;font-size:11px}
#bh38RitualSlot>.bh37-rituals{margin:0!important}#bh38RitualSlot .private-panel{margin:0!important}
.bh38-editor{border:0;border-radius:16px;padding:0;width:min(94vw,520px);color:#375b43;background:#fbfdfa}.bh38-editor::backdrop{background:#182a2077}
.bh38-foundation-fold{margin:12px 0;border:1px solid #dbe8dd;border-radius:12px;background:#fff;padding:11px}.bh38-foundation-fold>summary{font-size:14px;font-weight:700;cursor:pointer;color:#335f43}.bh38-foundation-fold>div{padding-top:10px}
.bh38-googlebar{background:#f6faf7;border:1px solid #dbe7dd;padding:13px;margin-bottom:13px;border-radius:12px}.bh38-googlebar .bh38-heading{margin-bottom:8px}.bh38-googlebar h3{font-size:14px}.bh38-google-setup label{display:grid;font-size:12px;gap:5px}.bh38-google-setup input{min-width:0;width:100%;font-size:12px;padding:10px;border:1px solid #cadece;border-radius:7px}.bh38-google-setup small{display:block;font-size:11px;color:#758978;margin:8px 0}.bh38-google-actions{display:flex;gap:7px;flex-wrap:wrap}.bh38-google-status{font-size:11px;color:#718674;margin:8px 0 0}.bh38-connected{color:#50845b;font-size:11px}
.bh38-google-events,.bh38-google-month{padding-top:10px}.bh38-google-month{border-top:1px solid #e5eee5;margin-top:15px}.bh38-google-event{display:flex;gap:9px;align-items:center;padding:9px 4px;border-top:1px solid #eaf0e9;color:#375a40;font-size:12px}.bh38-google-event>div{flex:1;min-width:0}.bh38-google-event strong{display:block;overflow-wrap:anywhere}.bh38-google-event small{color:#799080;font-size:10px}.bh38-google-event a{color:#3e7b55;text-decoration:none}.bh38-google-event time{color:#6a8d72;font-size:11px}
@media(max-width:500px){.bh38-panel,.bh38-recipes{padding:12px;margin:8px}.bh38-clean-table th,.bh38-clean-table td{font-size:10px;padding:8px 3px}.bh38-clean-item{padding:6px 2px}.bh38-house{padding:6px}.bh38-tabs button{font-size:12px;padding:11px 2px}}
`;document.head.append(css);
const polish=document.createElement('style');polish.textContent=`
.bh37-calendar .bh37-calendar-help{display:none}
.bh39-settings{border:1px solid #e0e7df;border-radius:10px;background:white;margin:0 0 10px;font-size:12px}
.bh39-settings>summary{cursor:pointer;padding:8px 12px;font-size:12px;font-weight:650;color:#56705c;list-style:none}.bh39-settings>summary::-webkit-details-marker{display:none}.bh39-settings>summary:before{content:'▸ ';color:#859b86}.bh39-settings[open]>summary:before{content:'▾ '}.bh39-settings>summary span{float:right;font-size:10px;font-weight:400}.bh39-settings-inner{padding:5px 11px 12px;border-top:1px solid #eef3ee}.bh39-settings-inner small{display:block;margin-top:9px;color:#819182;font-size:10px}
.bh39-upcoming{margin:12px 0;border:1px solid #dfe8df;border-radius:12px;background:white}.bh39-upcoming>summary{padding:13px;cursor:pointer;font-weight:700;list-style:none;color:#365943}.bh39-upcoming>summary::-webkit-details-marker{display:none}.bh39-upcoming>summary:before{content:'▸ ';color:#729177}.bh39-upcoming[open]>summary:before{content:'▾ '}.bh39-upcoming>summary span{float:right;font-weight:500;color:#809181}.bh39-events{padding:0 10px 10px}.bh39-event{display:flex;align-items:center;gap:7px;border-top:1px solid #eff2ef;padding:10px 2px;font-size:12px;min-width:0}.bh39-event label{display:flex;align-items:center;gap:7px;flex:1;min-width:0}.bh39-event label input{flex-shrink:0;width:17px;height:17px;accent-color:#6c9875}.bh39-event label strong{overflow-wrap:anywhere;min-width:0}.bh39-event label span{font-size:10px;color:#8c9b8f;white-space:nowrap}.bh39-event small{font-size:10px;color:#788a7c;white-space:nowrap}.bh39-event a{color:#498264;text-decoration:none}.bh39-event.is-prepared{opacity:.48;background:#f5f6f5}.bh39-event.is-prepared strong{text-decoration:line-through}
.bh39-house{background:transparent}.bh39-white-plan{background:#fff;border:1px solid #e4e6e3;border-radius:11px;padding:13px}.bh39-plan-header{display:flex;align-items:center;justify-content:space-between;margin-bottom:7px}.bh39-plan-header h3{font-size:15px;color:#394b40;margin:0}.bh39-plus{border:0;background:transparent;color:#72957d;font-size:20px;padding:2px 8px;cursor:pointer}.bh39-table{border:1px solid #e0e5e0;background:white}.bh39-table-head,.bh39-room-cells{display:grid;grid-template-columns:1fr 1fr}.bh39-table-head>strong{text-align:center;padding:9px 5px;font-size:12px;background:#fff;border-bottom:1px solid #dbe3db}.bh39-table-head>strong+strong,.bh39-room-cells>.bh39-cell+.bh39-cell{border-left:1px solid #dbe3db}.bh39-room{border-bottom:1px solid #dbe3db}.bh39-room:last-child{border-bottom:0}.bh39-room-title{display:flex;justify-content:space-between;align-items:center;background:#fafbfa;padding:8px 10px;border-top:1px solid #e2e8e2}.bh39-room-title button{border:0;background:none;font-size:12px;font-weight:700;color:#485d4d;text-align:left;padding:0}.bh39-room-title label{display:flex;gap:4px;align-items:center;font-size:10px;color:#8d9b90}.bh39-room-title input{width:14px;height:14px;accent-color:#7b9f85}.bh39-cell{min-width:0;display:grid;align-content:start;padding:7px;gap:5px;min-height:44px}.bh39-clean-line{display:flex;gap:7px;align-items:center;color:#465c4b;font-size:12px;cursor:pointer;min-width:0}.bh39-clean-line input{width:16px;height:16px;flex-shrink:0;accent-color:#84a78c}.bh39-clean-line span{overflow-wrap:anywhere}.bh39-clean-line span.is-checked{color:#9ba69d;text-decoration:line-through}.bh39-cell>.bh39-plus{justify-self:start;font-size:17px;padding:1px 3px}.bh39-clean-stats{margin-top:15px}.bh39-clean-stats h4{font-size:12px;color:#667968;margin:0 0 6px}.bh39-clean-stats>div{display:flex;gap:12px;justify-content:space-between;border-top:1px solid #eff2ef;padding:7px 2px;font-size:11px;color:#67806d}.bh39-clean-stats time{white-space:nowrap}.bh39-next{padding:10px 14px;border:1px solid #e4e9e4;border-radius:10px;background:white;margin-top:9px;color:#55715c;font-size:12px}.bh39-next strong{display:block;margin-bottom:6px}.bh39-next span{display:block;margin-top:3px}.bh39-task-option{display:flex!important;align-items:center;flex-direction:row;gap:9px!important}.bh39-task-option input{width:18px;height:18px}
@media(max-width:440px){.bh39-white-plan{padding:8px}.bh39-cell{padding:6px 5px}.bh39-clean-line{font-size:10px;gap:4px}.bh39-event{flex-wrap:wrap}.bh39-event label{flex-basis:80%}}
`;document.head.append(polish);
window.BH38={ownRituals:true,rooms,goalArray,googleStatus:()=>googleStatus};
render();
})();
