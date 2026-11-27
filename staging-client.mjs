/** Browser-side staging adapter. Sessions stay in memory; no credentials bundled.
 * Only uses the configured project's publishable key, never a secret/service role key.
 * Real intake and arbitrary documents intentionally unsupported.
 */
export class StagingClient {
  constructor({url,key,fetcher=fetch}) {
    if (!/^https:\/\/[a-z]+\.supabase\.co$/.test(url)) throw Error('Invalid project URL');
    if (!key || key.startsWith('sb_secret_')) throw Error('Publishable key required');
    this.url=url;this.key=key;this.fetcher=(...args)=>fetcher(...args);this.token=null;this.user=null;
  }
  async request(path,{method='GET',body,auth=true,prefer}={}) {
    if(auth&&!this.token)throw Error('Sign in first');
    const headers={apikey:this.key,'Content-Type':'application/json'};
    if(auth)headers.Authorization='Bearer '+this.token;
    if(prefer)headers.Prefer=prefer;
    const res=await this.fetcher(this.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error'});
    const text=await res.text();let data;try{data=text?JSON.parse(text):null;}catch{throw Error('Unexpected service response');}
    if(!res.ok){if(res.status===401){this.token=null;this.user=null;}throw Error(data?.msg||data?.message||data?.error_description||'Request failed');}
    return data;
  }
  async login(email,password) {
    this.token=null;this.user=null;
    const data=await this.request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password},auth:false});
    if(!data.access_token||!data.user?.id)throw Error('Invalid sign-in response');
    this.token=data.access_token;this.user=data.user;return {id:data.user.id,email:data.user.email};
  }
  async logout(){try{if(this.token)await this.request('/auth/v1/logout',{method:'POST'});}finally{this.token=null;this.user=null;}}
  apps(){return this.request('/rest/v1/applications?select=*&order=created_at.desc');}
  create(certificate){return this.request('/rest/v1/applications',{method:'POST',body:{certificate},prefer:'return=representation'});}
  async fixture(id){this.id(id);return this.request('/rest/v1/test_documents',{method:'POST',body:{application_id:id,fixture:'DARALAMAN TEST DOCUMENT\nSAMPLE ONLY - NO PERSONAL DATA\n'},prefer:'return=representation'});}
  submit(id){this.id(id);return this.request('/rest/v1/rpc/submit_application',{method:'POST',body:{p_id:id}});}
  messages(id){this.id(id);return this.request('/rest/v1/application_messages?application_id=eq.'+id+'&select=*&order=created_at.asc');}
  message(id,body){this.id(id);if(typeof body!=='string'||!body.trim()||body.length>1000)throw Error('Message must be 1 to 1000 characters');return this.request('/rest/v1/application_messages',{method:'POST',body:{application_id:id,body},prefer:'return=representation'});}
  officeForm(id){this.id(id);return this.request('/rest/v1/office_forms?application_id=eq.'+id+'&select=*');}
  isStaff(){return this.request('/rest/v1/rpc/is_office_staff',{method:'POST',body:{}});}
  documents(id){this.id(id);return this.request('/rest/v1/test_documents?application_id=eq.'+id+'&select=id,cleared,created_at');}
  clearDocument(id){this.id(id);return this.request('/rest/v1/test_documents?id=eq.'+id,{method:'PATCH',body:{cleared:true},prefer:'return=representation'});}
  saveOfficeForm(id,fields){this.id(id);return this.request('/rest/v1/office_forms?on_conflict=application_id',{method:'POST',body:{...fields,application_id:id},prefer:'resolution=merge-duplicates,return=representation'});}
  acknowledge(id){this.id(id);return this.request('/rest/v1/staff_alerts?application_id=eq.'+id,{method:'PATCH',body:{seen:true},prefer:'return=representation'});}
  alerts(){return this.request('/rest/v1/staff_alerts?select=*&order=created_at.desc');}
  id(v){if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v))throw Error('Invalid application ID');}
}
StagingClient.prototype.saveProfile=function(id,profile,delivery,certificate){this.id(id);return this.request('/rest/v1/applications?id=eq.'+id,{method:'PATCH',body:{profile,delivery,certificate},prefer:'return=representation'});};
StagingClient.prototype.privateDocuments=function(id,content=false){this.id(id);return this.request('/rest/v1/private_documents?application_id=eq.'+id+'&select='+(content?'*':'id,category,original_name,mime,review,review_note,created_at')+'&order=created_at.asc');};
StagingClient.prototype.upload=async function(id,file,category){this.id(id);if(file.size>2097152)throw Error('Maximum 2 MiB');if(!['application/pdf','image/png','image/jpeg'].includes(file.type))throw Error('PDF, JPEG or PNG required');const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(const b of bytes)binary+=String.fromCharCode(b);return this.request('/rest/v1/private_documents',{method:'POST',body:{application_id:id,category,original_name:file.name.slice(0,120),mime:file.type,content_base64:btoa(binary)},prefer:'return=representation'});};
StagingClient.prototype.reviewDocument=function(id,review,review_note){this.id(id);return this.request('/rest/v1/private_documents?id=eq.'+id,{method:'PATCH',body:{review,review_note},prefer:'return=representation'});};
StagingClient.prototype.removeDocument=function(id){this.id(id);return this.request('/rest/v1/private_documents?id=eq.'+id,{method:'DELETE'});};
StagingClient.prototype.document=function(id){this.id(id);return this.request('/rest/v1/private_documents?id=eq.'+id+'&select=*');};
StagingClient.prototype.paymentSummary=function(id){return this.request('/rest/v1/rpc/payment_summary',{method:'POST',body:{p_id:id}});};
StagingClient.prototype.ledger=function(id){return this.request('/rest/v1/receipt_ledger?application_id=eq.'+id+'&select=*&order=created_at.asc');};
StagingClient.prototype.workflow=function(id){return this.request('/rest/v1/application_workflow?application_id=eq.'+id+'&select=*');};
StagingClient.prototype.events=function(id){return this.request('/rest/v1/application_events?application_id=eq.'+id+'&select=*&order=created_at.asc');};
StagingClient.prototype.receipt=function(id,stage,cents,reference){return this.request('/rest/v1/rpc/record_receipt',{method:'POST',body:{p_id:id,p_stage:stage,p_cents:cents,p_reference:reference}});};
StagingClient.prototype.advance=function(id,stage){return this.request('/rest/v1/rpc/advance_workflow',{method:'POST',body:{p_id:id,p_stage:stage}});};
StagingClient.prototype.pair=function(first,second){return this.request('/rest/v1/rpc/set_pair',{method:'POST',body:{p_first:first,p_second:second}});};
StagingClient.prototype.requirements=function(id,categories){return this.request('/rest/v1/rpc/set_document_requirements',{method:'POST',body:{p_id:id,p_categories:categories}});};

StagingClient.prototype.reviewApplication=function(id,action,note){return this.request('/rest/v1/rpc/review_application',{method:'POST',body:{p_id:id,p_action:action,p_note:note}});};
