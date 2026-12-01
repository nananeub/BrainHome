(() => {
'use strict';
const dialog=document.getElementById('backupDialog');
if(!dialog || !window.fflate || !window.BH10) return;
const panel=document.createElement('section');
panel.style.cssText='padding:12px 0;display:grid;gap:8px';
panel.innerHTML='<strong>Komplettbackup · Daten + Original-PDFs</strong><small>ZIP lokal sichern oder wiederherstellen. JSON bleibt separat verfügbar.</small><button type="button" class="btn" id="bh52export">ZIP sichern</button><button type="button" class="btn" id="bh52import">ZIP wiederherstellen</button><input type="file" accept=".zip,application/zip" hidden><small role="status"></small>';
dialog.append(panel);
const input=panel.querySelector('input'), status=panel.querySelector('[role=status]'), buttons=[...panel.querySelectorAll('button')];
const limit=80*1024*1024;
function db(){return new Promise((ok,no)=>{const r=indexedDB.open('brainhome-original-pdfs-v1',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('pdfs'))r.result.createObjectStore('pdfs',{keyPath:'id'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('PDF-Speicher blockiert'))})}
async function records(){const d=await db();return new Promise((ok,no)=>{const t=d.transaction('pdfs','readonly'),r=t.objectStore('pdfs').getAll();t.oncomplete=()=>{d.close();ok(r.result)};t.onabort=()=>{d.close();no(t.error)}})}
async function write(rows){const d=await db();return new Promise((ok,no)=>{const t=d.transaction('pdfs','readwrite');for(const r of rows)t.objectStore('pdfs').put(r);t.oncomplete=()=>{d.close();ok()};t.onabort=()=>{d.close();no(t.error)}})}
async function busy(fn){buttons.forEach(b=>b.disabled=true);try{await fn()}catch(e){status.textContent='Fehler: '+e.message;alert(status.textContent)}finally{buttons.forEach(b=>b.disabled=false);input.value=''}}
function validate(d){if(!Array.isArray(d?.nodes)||!d.nodes.every(n=>typeof n?.id==='string'&&typeof n?.name==='string'&&(typeof n.parent==='string'||n.parent===null)))throw Error('Ungültige BrainHome-Daten')}
const {zipSync,unzipSync,strToU8,strFromU8}=window.fflate;
panel.querySelector('#bh52export').onclick=()=>busy(async()=>{
 status.textContent='Sicherung wird erstellt …';const data=BH10.exportData(), rows=await records(), files=Object.create(null), manifest=[];
 let total=0;for(const r of rows){if(!(r.blob instanceof Blob))throw Error('Ungültige PDF im Speicher');total+=r.blob.size;if(total>limit)throw Error('PDFs überschreiten 80 MB. Bitte einzeln sichern.');const path='pdfs/'+manifest.length+'.pdf';files[path]=new Uint8Array(await r.blob.arrayBuffer());manifest.push({id:r.id,name:r.name,path,savedAt:r.savedAt});}
 files['data.json']=strToU8(JSON.stringify(data));files['manifest.json']=strToU8(JSON.stringify({format:'brainhome-full',version:1,pdfs:manifest}));
 const bytes=zipSync(files,{level:0});const url=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));const a=document.createElement('a');a.href=url;a.download='BrainHome-Komplett-'+new Date().toISOString().slice(0,10)+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),120000);status.textContent=manifest.length+' PDFs enthalten. Bitte ZIP im Teilen-Dialog dauerhaft speichern.';
});
panel.querySelector('#bh52import').onclick=()=>input.click();
input.onchange=()=>{const file=input.files[0];if(!file)return;void busy(async()=>{
 if(file.size>limit+5*1024*1024)throw Error('ZIP zu groß');status.textContent='ZIP wird geprüft …';let total=0;const files=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:f=>{total+=f.originalSize;if(total>limit+5*1024*1024)throw Error('Entpackte ZIP zu groß');return true}});
 const m=JSON.parse(strFromU8(files['manifest.json'])),data=JSON.parse(strFromU8(files['data.json']));validate(data);if(m.format!=='brainhome-full'||m.version!==1||!Array.isArray(m.pdfs))throw Error('Unbekanntes Backupformat');const ids=new Set();const rows=m.pdfs.map((r,i)=>{if(typeof r.id!=='string'||ids.has(r.id)||r.path!=='pdfs/'+i+'.pdf'||!files[r.path])throw Error('Ungültiger PDF-Eintrag');ids.add(r.id);const blob=new Blob([files[r.path]],{type:'application/pdf'});return {id:r.id,name:String(r.name||'Dokument.pdf'),blob,size:blob.size,savedAt:r.savedAt}});
 if(!confirm('Aktuelle Einträge ersetzen und '+rows.length+' PDFs wiederherstellen? Bitte vorher aktuelles Backup sichern.')){status.textContent='Abgebrochen';return;}
 await write(rows);BH10.applyData(data);const saved=JSON.parse(localStorage.getItem('brainhome-v02')||'null');if(!saved||JSON.stringify(saved.nodes)!==JSON.stringify(data.nodes))throw Error('Datenspeicherung nicht bestätigt. Bitte Backup behalten.');status.textContent='Wiederhergestellt: '+rows.length+' PDFs';BH10.showNotice('Komplettbackup geladen');
 });};
})();
