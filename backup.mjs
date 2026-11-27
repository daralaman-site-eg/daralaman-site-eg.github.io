// Staff-only: shows storage use and downloads one ZIP copy of all requests and files to the staff device.
// Nothing is sent anywhere else. Includes request numbers; the file is as sensitive as the documents in it.
const T=new TextEncoder();
const crcTable=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=crcTable[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zip(entries){const parts=[],central=[];let offset=0;const d=new Date(),time=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),date=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
 for(const [name,data] of entries){const n=T.encode(name),crc=crc32(data),h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint16(10,time,true);h.setUint16(12,date,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,n.length,true);h.setUint16(28,0,true);
  parts.push(new Uint8Array(h.buffer),n,data);
  const ch=new DataView(new ArrayBuffer(46));ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,0,true);ch.setUint16(12,time,true);ch.setUint16(14,date,true);ch.setUint32(16,crc,true);ch.setUint32(20,data.length,true);ch.setUint32(24,data.length,true);ch.setUint16(28,n.length,true);ch.setUint32(42,offset,true);central.push(new Uint8Array(ch.buffer),n);
  offset+=30+n.length+data.length;}
 let size=0;for(const p of central)size+=p.length;const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);
 return new Blob([...parts,...central,new Uint8Array(e.buffer)],{type:'application/zip'});}
const README=`Dar Al-Aman backup. SENSITIVE: contains student data, documents and request numbers. Keep on an office device only.\n\nmanifest.json: one entry per request with application record (id, profile, status), request_number (student tracking number, null for old account-era requests), messages, office form, workflow stage, events, receipt ledger, and metadata of every document and acceptance file. Each document entry has "file" pointing to the file inside this ZIP; application_id and the ids link everything together.\nFolders <first 8 characters of request id>/documents and /acceptance hold the original files.\n\nNOT included: staff or student accounts, passwords, login tokens, staff alert flags, intake duplicate-protection codes and rate-limit counters, and the site/database settings (see the source ZIP and Supabase dashboard).\n\nThis is a readable copy for manual recovery. There is no automatic restore tool: restoring needs a developer to re-insert the records and files. It has not been restore-tested.\n`;
const bytes=b64=>Uint8Array.from(atob(b64),x=>x.charCodeAt(0));
const ext={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'};
export async function backupPanel({c,en,run}){
 const t=(a,b)=>en?b:a;document.getElementById('backup-panel')?.remove();
 const apps=document.getElementById('apps');if(!apps)return;
 const box=document.createElement('section');box.id='backup-panel';apps.parentNode.insertBefore(box,apps);
 const add=(tag,word)=>{const n=document.createElement(tag);n.textContent=word;box.append(n);return n;};
 add('h3',t('التخزين والنسخة الاحتياطية','Storage and backup'));
 const info=add('p','');
 try{const s=await c.request('/rest/v1/rpc/office_storage_status',{method:'POST',body:{}});if(s){const mb=x=>(x*0.75/1048576).toFixed(1),cap=(s.cap_chars*0.75/1048576).toFixed(0),pct=Math.round(s.doc_chars/s.cap_chars*100);
  info.textContent=t(`الطلبات: ${s.requests}. مستندات الطلاب: ${s.documents}، حوالي ${mb(s.doc_chars)} ميجابايت من ${cap} (${pct}%). مستندات القبول: ${mb(s.acceptance_chars)} ميجابايت. عند امتلاء الحد لا يقبل الموقع طلبات جديدة.`,`Requests: ${s.requests}. Student documents: ${s.documents}, about ${mb(s.doc_chars)} MB of ${cap} (${pct}%). Acceptance files: ${mb(s.acceptance_chars)} MB. When the limit is full the site stops accepting new requests.`);
  if(pct>=80)add('p',t('تنبيه: المساحة قاربت على الامتلاء. نزّل نسخة ثم احذف المستندات المنتهية.','Warning: storage is almost full. Download a backup, then delete finished documents.')).className='notice';}}catch{info.textContent=t('تعذر قراءة حالة التخزين.','Could not read storage status.');}
 add('p',t('الملف يحتوي بيانات ومستندات الطلاب. احفظه على جهاز المكتب فقط ولا ترسله لأحد. الملف يشمل أرقام الطلب أيضًا، فاعتبره سريًا. لا توجد نسخة تلقائية، فالتنزيل يدوي ويجب تكراره بعد كل دفعة.','The file contains student data and documents. Keep it on an office device only and do not send it to anyone. It also includes the request numbers, so treat it as secret. There is no automatic copy: the download is manual and must be repeated after each batch.'));
 const btn=add('button',t('تنزيل نسخة من كل الطلبات والملفات (ZIP)','Download copy of all requests and files (ZIP)'));
 btn.onclick=()=>run(async()=>{
  const list=await c.apps(),refs=await c.request('/rest/v1/rpc/office_guest_refs',{method:'POST',body:{}}),files=[],manifest={created_at:new Date().toISOString(),requests:[]};
  for(const a of list){const id=a.id,short=id.slice(0,8);
   const [messages,form,workflow,events,docs,acc,ledger,fixtures]=await Promise.all([c.messages(id),c.officeForm(id),c.workflow(id),c.events(id),c.privateDocuments(id,true),c.request('/rest/v1/rpc/office_acceptance_list',{method:'POST',body:{p_id:id}}),c.ledger(id),c.documents(id)]);
   const entry={application:a,request_number:refs[id]||null,messages,office_form:form,workflow,events,receipt_ledger:ledger,legacy_test_documents:fixtures,documents:[],acceptance_files:[]};
   docs.forEach((d,i)=>{const path=`${short}/documents/${String(i+1).padStart(2,'0')}-${d.category}.${ext[d.mime]||'bin'}`;files.push([path,bytes(d.content_base64)]);const{content_base64,...meta}=d;entry.documents.push({...meta,file:path});});
   for(const [i,f] of (acc||[]).entries()){const r=await c.request('/rest/v1/rpc/office_acceptance_get',{method:'POST',body:{p_file:f.id}});if(!r)continue;const path=`${short}/acceptance/${String(i+1).padStart(2,'0')}-${f.kind}.${ext[r.mime]||'bin'}`;files.push([path,bytes(r.content_base64)]);entry.acceptance_files.push({...f,file:path});}
   manifest.requests.push(entry);}
  files.unshift(['README.txt',T.encode(README)]);files.unshift(['manifest.json',T.encode(JSON.stringify(manifest,null,1))]);
  const blob=zip(files),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='daralaman-backup-'+new Date().toISOString().slice(0,10)+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  document.getElementById('status').textContent=t(`تم تنزيل النسخة: ${manifest.requests.length} طلب، ${files.length-2} ملف. افتح الملف وتأكد منه قبل الاعتماد عليه.`,`Backup downloaded: ${manifest.requests.length} requests, ${files.length-2} files. Open the file and check it before relying on it.`);
 });
}
