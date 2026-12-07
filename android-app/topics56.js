// BrainHome 5.6 — circular topic navigation, using existing knowledge records.
const topicDefaults=[
 ['Medizin und Wissenschaft','🩺','forest','medicine'],
 ['Politik und Historie','🏛️','terracotta','politics'],
 ['Sprachen und Rhetorik','💬','blue','languages'],
 ['Hard skills','🛠️','sage','skills'],
 ['Unternehmertum & Finanzen','💼','gold','business'],
 ['Spiritualität und Religion','🌙','lavender','spirituality'],
 ['Psychologie, Nervensystem und Körper','🌿','rose','psychology'],
 ['Beziehungen & Network','🤝','blue','relationships']
];
const hobbyDefaults=[
 ['Holzarbeit','🪵','terracotta','wood'],
 ['Stricken, Sticken, Häkeln','🧶','rose','textile'],
 ['Malen, Zeichnen','🎨','lavender','art'],
 ['Musik, Singen und Instrumente','🎵','blue','music'],
 ['Tanzen','💃','rose','dance'],
 ['Kampfsport','🥋','forest','martial'],
 ['Calisthenics und Turnen','🤸','sage','fitness'],
 ['Basteln','✂️','gold','craft'],
 ['Programmieren und Modellieren','💻','blue','coding']
];
let wheelMode='topics';
const wheelRoots=()=>subs(null).filter(n=>(n.wheelGroup==='hobbies')===(wheelMode==='hobbies'));
const hobbyMarker='knowledge-hobby-wheel-v1';
const topicMarker='knowledge-wheel-v1';
function makeTopic(name,emoji,color,parent=null,extra={}){
 const n={id:newId(),parent,name,emoji,body:'',color,order:subs(parent).length,createdAt:new Date().toISOString(),...extra};
 nodes().push(n);return n;
}
ensureRoots=function(){
 if(!Array.isArray(data.knowledgeNodes))data.knowledgeNodes=[];
 if(!Array.isArray(data.knowledgeDocuments))data.knowledgeDocuments=[];
 if(!Array.isArray(data.householdSettings))data.householdSettings=[];
 if(!data.householdSettings.some(s=>s?.id===topicMarker)){
 const existing=subs(null),ordered=[];
 for(const [name,emoji,color,key] of topicDefaults){
  let n=existing.find(x=>x.name===name);
  if(key==='medicine'){
   // Prefer the original Uni ID; documents, PDFs and review references stay intact.
   n=existing.find(x=>x.isUniRoot===true||x.name==='Uni')||n;
   if(n){n.name=name;n.isUniRoot=true;n.topicKey=key;}
  }
  if(!n)n=makeTopic(name,emoji,color,null,{topicKey:key,...(key==='medicine'?{isUniRoot:true}:{})});
  else n.topicKey=key;
  ordered.push(n);
  if(key==='politics'){
   if(!subs(n.id).some(x=>x.name==='Politik'))makeTopic('Politik','🏛️','terracotta',n.id);
   let historic=subs(n.id).find(x=>x.topicTimeline||x.name==='Historie');
   if(!historic)historic=makeTopic('Historie','⏳','gold',n.id);
   historic.topicTimeline=true;
  }
 }
 [...ordered,...existing.filter(n=>!ordered.includes(n))].forEach((n,i)=>n.order=i);
 data.householdSettings.push({id:topicMarker,version:1});
 save();
 }
 if(!data.householdSettings.some(s=>s?.id===hobbyMarker)){
  for(const [name,emoji,color,key] of hobbyDefaults){
   if(!subs(null).some(n=>n.wheelGroup==='hobbies'&&n.hobbyKey===key))
    makeTopic(name,emoji,color,null,{wheelGroup:'hobbies',hobbyKey:key});
  }
  data.householdSettings.push({id:hobbyMarker,version:1});save();
 }
};
// Don't bring back a subject that the user deliberately removed.
ensureSubjects=function(){
 const u=uni();if(!u||u.topicSubjectsInitialized)return;
 if(!subs(u.id).length)for(const name of SUBJECTS)makeTopic(name,iconFor(name),u.color||'forest',u.id);
 u.topicSubjectsInitialized=true;save();
};
const wheelCenter=210, outerR=196, innerR=91;
const polar=(r,a)=>[wheelCenter+r*Math.sin(a*Math.PI/180),wheelCenter-r*Math.cos(a*Math.PI/180)];
const point=(r,a)=>polar(r,a).map(x=>x.toFixed(3)).join(' ');
function ringArc(a,b,outer=outerR,inner=innerR){
 const large=b-a>180?1:0;
 return 'M '+point(outer,a)+' A '+outer+' '+outer+' 0 '+large+' 1 '+point(outer,b)+' L '+point(inner,b)+' A '+inner+' '+inner+' 0 '+large+' 0 '+point(inner,a)+' Z';
}
function labelArc(r,a,b,reverse){return 'M '+point(r,reverse?b:a)+' A '+r+' '+r+' 0 '+(b-a>180?1:0)+' '+(reverse?0:1)+' '+point(r,reverse?a:b)}
function wheelLines(name,capacity){
 const words=String(name).split(/\s+/),lines=[];
 for(const word of words){if(lines.length&&lines.at(-1).length+word.length+1<=capacity)lines[lines.length-1]+=' '+word;else lines.push(word)}
 return lines;
}
let previousWheel=new Map();
rootScreen=function(){
 const roots=wheelRoots(),count=roots.length,step=360/Math.max(1,count),first=-step/2, gap=Math.min(2.4,step*.085);
 const colors=roots.map(n=>themeOf(n));
 const segments=roots.map((n,i)=>{
  const a=first+i*step+gap/2,b=first+(i+1)*step-gap/2,mid=(a+b)/2;
  const reverse=mid>90&&mid<270;
  let font=Math.min(15,Math.max(7.5,step*.34));
  let lines=wheelLines(n.name,Math.max(7,Math.floor((step-gap)*Math.PI/180*132/(font*.53))));
  if(lines.length>4){font=Math.max(6.5,font*.82);lines=wheelLines(n.name,Math.max(7,Math.floor((step-gap)*Math.PI/180*132/(font*.53))))}
  const maxLines=5;if(lines.length>maxLines)lines=[...lines.slice(0,maxLines-1),lines.slice(maxLines-1).join(' ')];
  const spacing=font*1.12;
  const texts=lines.map((line,j)=>{
   const radius=145+(j-(lines.length-1)/2)*spacing*(reverse?1:-1),id='topic-label-'+i+'-'+j;
   const cap=(step-gap)*Math.PI/180*radius*.91;
   const estimated=Array.from(line).length*font*.55;
   return '<path id="'+id+'" d="'+labelArc(radius,a,b,reverse)+'" fill="none" stroke="none"/><text font-size="'+font+'" fill="'+colors[i].dark+'"'+(estimated>cap?' textLength="'+cap.toFixed(2)+'" lengthAdjust="spacingAndGlyphs"':'')+'><textPath href="#'+id+'" startOffset="50%" text-anchor="middle">'+safe(line)+'</textPath></text>';
  }).join('');
  const old=previousWheel.get(n.id),delta=old==null?0:((old-mid+540)%360)-180;
  return '<g class="bh56-segment" data-wheel-id="'+safe(n.id)+'" data-angle="'+mid+'" data-delta="'+delta+'" data-fresh="'+(old==null?'1':'0')+'" role="button" tabindex="0" aria-label="'+safe(n.name)+'"><title>'+safe(n.name)+'</title><path class="bh56-sector" d="'+ringArc(a,b)+'" fill="'+colors[i].light+'" stroke="'+colors[i].dark+'" stroke-opacity=".23" stroke-width="1.2"/>'+texts+'</g>';
 }).join('');
 previousWheel=new Map(roots.map((n,i)=>[n.id,first+(i+.5)*step]));
 return '<section class="kb28 bh56-page"><div class="bh57-switch" role="group" aria-label="Kreis auswählen"><button type="button" data-wheel-mode="topics" aria-pressed="'+(wheelMode==='topics')+'">Meine Themen</button><button type="button" data-wheel-mode="hobbies" aria-pressed="'+(wheelMode==='hobbies')+'">Meine Hobbys</button></div><div class="kb31-pagehead"><h2>'+(wheelMode==='hobbies'?'Meine Hobbys':'Meine Themen')+'</h2><button class="kb31-plus" type="button" data-kb-action="newroot" aria-label="Neues Thema hinzufügen" title="Neues Thema hinzufügen">＋</button></div><svg class="bh56-wheel" viewBox="0 0 420 420" aria-label="Kreis '+(wheelMode==='hobbies'?'meiner Hobbys':'meiner Themen')+'">'+segments+'<circle cx="210" cy="210" r="84" fill="#f6f8f3" stroke="#d8e3d6" stroke-width="1.5"/><text x="210" y="214" text-anchor="middle" font-size="35" font-family="Georgia,serif" fill="#365a46">Ich</text><text x="210" y="238" text-anchor="middle" font-size="11" fill="#718476">Mein Seelenkern</text></svg>'+(count?'':'<p class="hint">Mit dem Plus entsteht dein erstes Thema.</p>')+'<p class="bh56-hint">Antippen zum Öffnen · lange halten zum Bearbeiten oder Verschieben</p><button type="button" class="bh56-manage" data-wheel-manage>Reihenfolge bearbeiten</button></section>';
};
const wheelMenu=document.createElement('dialog');
wheelMenu.id='bh56WheelMenu';
document.body.append(wheelMenu);
function moveTopic(id,offset){
 const all=wheelRoots(),from=all.findIndex(x=>x.id===id);if(from<0||all.length<2)return;
 const to=(from+offset+all.length)%all.length;const [item]=all.splice(from,1);all.splice(to,0,item);all.forEach((n,i)=>n.order=i);save();render();
}
function showWheelMenu(id){
 const n=node(id);if(!n)return;
 wheelMenu.innerHTML='<div class="modal"><h2>'+safe(n.name)+'</h2><div class="bh56-menu"><button class="btn" data-wheel-edit="'+safe(id)+'">Name, Farbe, Emoji oder Löschen</button><button class="btn" data-wheel-move="-1" data-id="'+safe(id)+'">↶ Gegen den Uhrzeigersinn</button><button class="btn" data-wheel-move="1" data-id="'+safe(id)+'">↷ Im Uhrzeigersinn</button><button class="btn" data-wheel-close>Schließen</button></div></div>';wheelMenu.showModal();
}
function showWheelManage(){
 wheelMenu.innerHTML='<div class="modal"><h2>Reihenfolge bearbeiten</h2><div class="bh56-menu">'+wheelRoots().map(n=>'<button class="btn" data-wheel-menu="'+safe(n.id)+'">'+safe(n.name)+'</button>').join('')+'<button class="btn" data-wheel-close>Schließen</button></div></div>';wheelMenu.showModal();
}
function openTopic(id){if(!node(id))return;if(id===uni()?.id)ensureSubjects();changeRoute({rootId:id,folderId:id,docId:null,mode:'folder',filter:''})}
let wheelPress=null,wheelSuppress=0;
function endWheelPress(){if(wheelPress)clearTimeout(wheelPress.timer);document.querySelectorAll('.bh56-held,.bh56-target').forEach(el=>el.classList.remove('bh56-held','bh56-target'));wheelPress=null}
document.addEventListener('pointerdown',e=>{
 const target=e.target.closest?.('[data-wheel-id]');if(!target||e.button!==0)return;
 endWheelPress();const press={id:target.dataset.wheelId,pointer:e.pointerId,x:e.clientX,y:e.clientY,active:false,to:null,target};
 wheelPress=press;target.setPointerCapture?.(e.pointerId);
 press.timer=setTimeout(()=>{if(wheelPress===press){press.active=true;target.classList.add('bh56-held');navigator.vibrate?.(18)}},500);
},true);
document.addEventListener('pointermove',e=>{
 const p=wheelPress;if(!p||e.pointerId!==p.pointer)return;
 if(!p.active){if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>14)endWheelPress();return}
 const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-wheel-id]');
 document.querySelectorAll('.bh56-target').forEach(el=>el.classList.remove('bh56-target'));
 p.to=hit&&hit.dataset.wheelId!==p.id?hit.dataset.wheelId:null;if(p.to)hit.classList.add('bh56-target');
 e.preventDefault();
},{capture:true,passive:false});
document.addEventListener('pointerup',e=>{
 const p=wheelPress;if(!p||e.pointerId!==p.pointer)return;
 endWheelPress();if(!p.active)return;
 wheelSuppress=Date.now()+700;e.preventDefault();
 if(p.to){const all=wheelRoots(),from=all.findIndex(n=>n.id===p.id),to=all.findIndex(n=>n.id===p.to);if(from>=0&&to>=0){const [item]=all.splice(from,1);all.splice(to,0,item);all.forEach((n,i)=>n.order=i);save();render()}}
 else showWheelMenu(p.id);
},true);
document.addEventListener('pointercancel',endWheelPress,true);
document.addEventListener('contextmenu',e=>{const el=e.target.closest?.('[data-wheel-id]');if(el){e.preventDefault();if(!wheelPress&&!wheelMenu.open)showWheelMenu(el.dataset.wheelId)}},true);
document.addEventListener('keydown',e=>{const el=e.target.closest?.('[data-wheel-id]');if(!el)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();openTopic(el.dataset.wheelId)}else if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();showWheelMenu(el.dataset.wheelId)}},true);
document.addEventListener('click',e=>{
 const el=e.target.closest?.('[data-wheel-mode],[data-wheel-id],[data-wheel-manage],[data-wheel-edit],[data-wheel-menu],[data-wheel-move],[data-wheel-close]');
 if(!el)return;e.preventDefault();e.stopImmediatePropagation();
 if(el.dataset.wheelMode){wheelMode=el.dataset.wheelMode;previousWheel.clear();render();return}
 if(el.hasAttribute('data-wheel-id')){if(Date.now()>wheelSuppress)openTopic(el.dataset.wheelId);return}
 if(el.hasAttribute('data-wheel-manage'))return showWheelManage();
 if(el.hasAttribute('data-wheel-close'))return wheelMenu.close();
 if(el.dataset.wheelEdit){wheelMenu.close();editFolder(el.dataset.wheelEdit);return}
 if(el.dataset.wheelMenu){wheelMenu.close();showWheelMenu(el.dataset.wheelMenu);return}
 if(el.dataset.wheelMove){wheelMenu.close();moveTopic(el.dataset.id,Number(el.dataset.wheelMove))}
},true);
// Timeline events are existing knowledgeDocuments with a structured date.
// Deleting the category uses the original document-preserving behavior.
function timelineItems(folder){return docs().filter(d=>d.folderId===folder&&d.historyDate&&Number.isInteger(d.historyDate.year)).sort((a,b)=>a.historyDate.year-b.historyDate.year||(a.historyDate.month||0)-(b.historyDate.month||0)||(a.historyDate.day||0)-(b.historyDate.day||0))}
function dateLabel(d){const prefix=d.day?d.day+'.'+d.month+'. ':d.month?new Intl.DateTimeFormat('de',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2000,d.month-1,1)))+' ':'';return prefix+Math.abs(d.year)+(d.year<0?' v. Chr.':'')}
function timelineHTML(f){
 const events=timelineItems(f.id);
 return '<section class="bh56-timeline"><div class="kb31-section-head"><h3>Zeitstrahl</h3><button class="kb31-plus" type="button" data-history-add aria-label="Historisches Ereignis hinzufügen">＋</button></div>'+(events.length?'<div class="bh56-axis">'+events.map(d=>'<article class="bh56-event"><span class="bh56-date">'+safe(dateLabel(d.historyDate))+'</span><div><button class="bh56-event-title" data-history-edit="'+safe(d.id)+'">'+safe(d.title)+'</button>'+(d.text?'<p>'+safe(d.text)+'</p>':'')+'</div><button type="button" class="btn" data-history-edit="'+safe(d.id)+'" aria-label="'+safe(d.title)+' bearbeiten">⋯</button></article>').join('')+'</div>':'<p class="bh56-empty">Hier sammelst du historische Ereignisse, die du dir merken möchtest.</p>')+'</section>';
}
const originalFolderScreen=folderScreen;
folderScreen=function(){const f=node(route.folderId);let html=originalFolderScreen();if(f?.topicTimeline){const idx=html.indexOf('<section class="kb32-collection">');if(idx>=0)html=html.slice(0,idx)+timelineHTML(f)+html.slice(idx)}return html};
const historyDialog=document.createElement('dialog');historyDialog.id='bh56HistoryDialog';
historyDialog.innerHTML='<form class="modal"><h2>Historisches Ereignis</h2><label class="field">Ereignis<input name="title" required maxlength="240"></label><div class="bh56-date-grid"><label class="field">Jahr<input name="year" type="number" min="1" max="999999999" required step="1"></label><label class="field">Zeitrechnung<select name="era"><option value="ce">n. Chr.</option><option value="bce">v. Chr.</option></select></label><label class="field">Monat (optional)<input name="month" type="number" min="1" max="12" step="1"></label><label class="field">Tag (optional)<input name="day" type="number" min="1" max="31" step="1"></label></div><label class="field">Notizen<textarea name="text" rows="5" maxlength="40000"></textarea></label><footer><button type="button" class="btn" data-history-delete>Löschen</button><button type="button" class="btn" data-history-close>Abbrechen</button><button type="submit" class="btn primary">Speichern</button></footer></form>';
document.body.append(historyDialog);
let eventID=null,eventFolder=null;
function editHistory(id=null){const f=node(route.folderId);if(!f?.topicTimeline)return;const d=id?docs().find(x=>x.id===id&&x.folderId===f.id):null;if(id&&!d)return;eventID=id;eventFolder=f.id;const form=historyDialog.querySelector('form');form.reset();form.elements.title.value=d?.title||'';form.elements.year.value=d?Math.abs(d.historyDate.year):'';form.elements.era.value=d?.historyDate?.year<0?'bce':'ce';form.elements.month.value=d?.historyDate?.month||'';form.elements.day.value=d?.historyDate?.day||'';form.elements.text.value=d?.text||'';historyDialog.querySelector('[data-history-delete]').hidden=!d;historyDialog.showModal()}
historyDialog.querySelector('form').onsubmit=e=>{
 e.preventDefault();const f=e.currentTarget.elements;const title=f.title.value.trim(),text=f.text.value,year=Number(f.year.value)*(f.era.value==='bce'?-1:1),month=Number(f.month.value)||null,day=Number(f.day.value)||null;
 if(!title||!Number.isInteger(year)||!year||!node(eventFolder))return;
 if(day&&!month){alert('Bitte zuerst den Monat auswählen.');return}
 if(day){const y=year<0?1+year:year,leap=y%4===0&&(y%100!==0||y%400===0);const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];if(day>days[month-1]){alert('Dieses Datum existiert nicht.');return}}
 const old=eventID?docs().find(d=>d.id===eventID):null;if(!canStoreDoc({text},old))return;
 const value={title,text,historyDate:{year,month,day},updatedAt:new Date().toISOString()};
 if(old)Object.assign(old,value);else docs().push({id:newId(),folderId:eventFolder,createdAt:value.updatedAt,review:{},...value});
 historyDialog.close();save();render();
};
document.addEventListener('click',e=>{const b=e.target.closest?.('[data-history-add],[data-history-edit],[data-history-close],[data-history-delete]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(b.hasAttribute('data-history-add'))editHistory();else if(b.dataset.historyEdit)editHistory(b.dataset.historyEdit);else if(b.hasAttribute('data-history-close'))historyDialog.close();else if(eventID&&confirm('Dieses Ereignis löschen?')){data.knowledgeDocuments=docs().filter(d=>d.id!==eventID);historyDialog.close();save();render()}},true);
const previousRenderLibrary=renderLibrary;
renderLibrary=function(){
 previousRenderLibrary();
 document.querySelectorAll('.bh56-segment').forEach(el=>{
  if(!el.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const delta=Number(el.dataset.delta);
  if(delta)el.animate([{transform:'rotate('+delta+'deg)'},{transform:'rotate(0deg)'}],{duration:340,easing:'cubic-bezier(.22,.75,.24,1)'});
  else if(el.dataset.fresh==='1')el.animate([{opacity:0},{opacity:1}],{duration:240});
 });
};
const wheelStyle=document.createElement('style');
wheelStyle.textContent=`
.bh57-switch{display:flex;gap:4px;padding:4px;background:#e7eee6;border-radius:14px;margin:0 0 16px}.bh57-switch button{flex:1;min-width:0;border:0;border-radius:11px;padding:11px 5px;background:transparent;color:#55715c;font:inherit;font-weight:650;font-size:13px;cursor:pointer}.bh57-switch button[aria-pressed=true]{background:white;color:#315641;box-shadow:0 1px 5px #294b3020}.bh56-page{max-width:610px;text-align:center}.bh56-wheel{display:block;width:100%;max-width:560px;margin:8px auto 0;overflow:visible}.bh56-segment,.bh56-sector{touch-action:none}.bh56-segment{cursor:pointer;user-select:none;-webkit-user-select:none;transform-origin:210px 210px;outline:none}.bh56-segment text,.bh56-segment title{pointer-events:none;font-weight:650}.bh56-segment:focus-visible .bh56-sector,.bh56-held .bh56-sector,.bh56-target .bh56-sector{stroke:#4f8460;stroke-width:3;stroke-opacity:1}.bh56-held{opacity:.65}.bh56-target{filter:brightness(.95)}.bh56-hint{font-size:12px;color:#758779;line-height:1.5;margin:12px 0 5px}.bh56-manage{background:none;border:0;color:#50715c;font:inherit;font-size:12px;text-decoration:underline;padding:10px}.bh56-menu{display:grid;gap:8px}.bh56-menu .btn{text-align:left}.bh56-timeline{padding:12px 0 20px}.bh56-axis{margin:6px 0 4px 9px;border-left:2px solid #9cb9a4;padding:0 0 0 19px}.bh56-event{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 10px;padding:13px 12px;margin:0 0 16px;background:#fff;border:1px solid #e2e9df;border-radius:11px}.bh56-event:before{content:'';position:absolute;left:-27px;top:19px;width:11px;height:11px;background:#739980;border:2px solid #f6f8f3;border-radius:50%}.bh56-date{grid-column:1/-1;font-size:12px;font-weight:700;color:#688471}.bh56-event-title{border:0;background:none;padding:0;text-align:left;font:inherit;font-weight:700;color:#315641;overflow-wrap:anywhere}.bh56-event p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.5;margin:7px 0 0}.bh56-empty{border:1px dashed #cadccd;padding:18px;border-radius:12px;font-size:14px;color:#738677}.bh56-date-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.bh56-date-grid .field{min-width:0}
`;document.head.append(wheelStyle);
document.querySelector('nav.tabs [data-tab="knowledge"]')?.replaceChildren('Meine Themen');
