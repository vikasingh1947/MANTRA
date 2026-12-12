/* MANTRA AI Phase 4 encrypted IndexedDB vault — resumable, verified migration. */
(() => {
  "use strict";
  const DB_NAME="mantra-private-data", DB_VERSION=2;
  const CRYPTO=()=>window.MANTRA_VAULT_CRYPTO;
  let db=null, dek=null, metadata=null;
  const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||new Error("IndexedDB request failed"));});
  function txDone(tx){return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error("Vault transaction aborted"));});}
  function openDB(){
    return new Promise((resolve,reject)=>{
      let settled=false;
      const finish=(fn,value)=>{if(settled)return;settled=true;clearTimeout(timer);fn(value);};
      const r=indexedDB.open(DB_NAME,DB_VERSION);
      const timer=setTimeout(()=>finish(reject,new Error("Vault database open timed out. Close other MANTRA tabs and retry. Your saved records are untouched.")),10000);
      r.onupgradeneeded=()=>{
        const d=r.result;
        if(!d.objectStoreNames.contains("conversations")){const st=d.createObjectStore("conversations",{keyPath:"id"});st.createIndex("updatedAt","updatedAt");}
        if(!d.objectStoreNames.contains("memories"))d.createObjectStore("memories",{keyPath:"id"});
        if(!d.objectStoreNames.contains("vaultRecords"))d.createObjectStore("vaultRecords",{keyPath:"key"});
        if(!d.objectStoreNames.contains("vaultMeta"))d.createObjectStore("vaultMeta",{keyPath:"key"});
      };
      r.onblocked=()=>finish(reject,new Error("Vault database is blocked by another MANTRA tab. Close other MANTRA tabs, then retry. Your saved records are untouched."));
      r.onerror=()=>finish(reject,r.error||new Error("Could not open encrypted vault database."));
      r.onsuccess=()=>{
        const opened=r.result;
        if(settled){opened.close();return;}
        opened.onversionchange=()=>opened.close();
        finish(resolve,opened);
      };
    });
  }
  async function init(){
    if(db){try{db.close();}catch{}db=null;}
    db=await openDB();
    metadata=await request(db.transaction("vaultMeta","readonly").objectStore("vaultMeta").get("metadata"));
    return {initialized:!!metadata?.value};
  }
  async function saveMeta(value){
    const tx=db.transaction("vaultMeta","readwrite");
    tx.objectStore("vaultMeta").put({key:"metadata",value});
    await txDone(tx);
    metadata={value};
  }
  async function readLegacy(){
    const [conversations,memories]=await Promise.all([
      request(db.transaction("conversations","readonly").objectStore("conversations").getAll()),
      request(db.transaction("memories","readonly").objectStore("memories").getAll())
    ]);
    return {conversations,memories};
  }
  const keyFor=(store,id)=>store+":"+id;
  async function readEncrypted(store,id){return request(db.transaction("vaultRecords","readonly").objectStore("vaultRecords").get(keyFor(store,id)));}
  async function stageMigration(){
    requireKey();
    const legacy=await readLegacy(), items=[];
    for(const [store,values] of Object.entries(legacy)) for(const value of values){
      if(!value||typeof value.id!=="string")throw new Error("Migration stopped: a legacy record has no valid ID.");
      const encrypted=await CRYPTO().encryptRecord(dek,store,value.id,value);encrypted.key=keyFor(store,value.id);items.push({store,value,encrypted});
    }
    const tx=db.transaction("vaultRecords","readwrite"),os=tx.objectStore("vaultRecords");
    for(const item of items)os.put(item.encrypted);
    await txDone(tx);
    for(const item of items){const saved=await readEncrypted(item.store,item.value.id);if(!saved)throw new Error("Migration verification failed: encrypted copy missing.");const plain=await CRYPTO().decryptRecord(dek,item.store,saved);if(JSON.stringify(plain)!==JSON.stringify(item.value))throw new Error("Migration verification failed: record contents differ.");}
    const next={...metadata.value,migration:{status:"staged",complete:true,recordCount:items.length,stagedAt:new Date().toISOString(),legacyCleanupPending:true}};
    await saveMeta(next);
    return {count:items.length};
  }
  async function activate(pin,recoveryKey,pattern){
    if(metadata?.value)throw new Error("A vault already exists. Unlock it instead of creating another key.");
    const made=await CRYPTO().createVault(pin,recoveryKey,pattern||null);
    dek=made.dek;
    const initial={...made.metadata,migration:{status:"staging",complete:false,recordCount:0,startedAt:new Date().toISOString(),legacyCleanupPending:true}};
    await saveMeta(initial); // Persist wrapped DEK/recovery envelope BEFORE touching legacy records.
    return stageMigration();
  }
  async function unlock(secret,method="pin"){if(!metadata)throw new Error("Vault is not initialized.");dek=await CRYPTO().unlockVault(secret,metadata.value,method);return true;}
  function lock(){if(dek)dek.fill(0);dek=null;}
  function requireKey(){if(!dek)throw new Error("Local vault is locked. Unlock MANTRA to access encrypted data.");}
  async function all(store){requireKey();const records=await request(db.transaction("vaultRecords","readonly").objectStore("vaultRecords").getAll()),out=[];for(const r of records)if(r.store===store)out.push(await CRYPTO().decryptRecord(dek,store,r));return out;}
  async function get(store,id){requireKey();const r=await readEncrypted(store,id);return r?CRYPTO().decryptRecord(dek,store,r):null;}
  async function put(store,value){requireKey();if(!value||typeof value.id!=="string")throw new Error("Record ID is required.");const r=await CRYPTO().encryptRecord(dek,store,value.id,value);r.key=keyFor(store,value.id);const tx=db.transaction("vaultRecords","readwrite");tx.objectStore("vaultRecords").put(r);await txDone(tx);return value;}
  async function remove(store,id){requireKey();const tx=db.transaction("vaultRecords","readwrite");tx.objectStore("vaultRecords").delete(keyFor(store,id));await txDone(tx);}
  async function clear(store){requireKey();const records=await request(db.transaction("vaultRecords","readonly").objectStore("vaultRecords").getAll()),tx=db.transaction("vaultRecords","readwrite"),os=tx.objectStore("vaultRecords");records.filter(x=>x.store===store).forEach(x=>os.delete(x.key));await txDone(tx);}
  async function makeBackup(){requireKey();const backup=await CRYPTO().encryptBackup(dek,await all("conversations"),await all("memories"));if(!metadata?.value?.envelopes?.recovery)throw new Error("Vault Recovery Key envelope is missing. Do not use this backup for phone migration.");backup.vaultRecovery={schema:1,envelope:metadata.value.envelopes.recovery};return backup;}
  async function restoreBackup(backup){requireKey();const data=await CRYPTO().decryptBackup(dek,backup),existing=await request(db.transaction("vaultRecords","readonly").objectStore("vaultRecords").getAll()),staged=[];for(const [store,items] of [["conversations",data.conversations],["memories",data.memories]])for(const item of items){if(!item||typeof item.id!=="string")throw new Error("Backup contains an invalid record.");const enc=await CRYPTO().encryptRecord(dek,store,item.id,item);enc.key=keyFor(store,item.id);staged.push(enc);}const tx=db.transaction("vaultRecords","readwrite"),os=tx.objectStore("vaultRecords");existing.forEach(x=>os.delete(x.key));staged.forEach(x=>os.put(x));await txDone(tx);}
  async function restorePortableBackup(backup,recoveryKey,devicePin){
    if(!backup?.vaultRecovery||backup.vaultRecovery.schema!==1||!backup.vaultRecovery.envelope)throw new Error("This backup has no phone-migration recovery envelope. Export a fresh backup from the old phone.");
    if(typeof devicePin!=="string"||!/^\d{4}$/.test(devicePin))throw new Error("Enter the same 4-digit PIN used to unlock this phone.");
    const recoveryMeta={schema:1,envelopes:{recovery:backup.vaultRecovery.envelope}};
    const nextDek=await CRYPTO().unlockVault(String(recoveryKey||"").trim().toUpperCase(),recoveryMeta,"recovery");
    const nextMeta=await CRYPTO().addUnlockMethod(nextDek,recoveryMeta,devicePin,"pin");
    const legacy=await readLegacy();if(legacy.conversations.length||legacy.memories.length)throw new Error("This device already contains legacy chats or memories. Keep this data intact and complete its local vault migration before restoring a phone backup.");
    const data=await CRYPTO().decryptBackup(nextDek,backup),staged=[];
    for(const [store,items] of [["conversations",data.conversations],["memories",data.memories]])for(const item of items){if(!item||typeof item.id!=="string")throw new Error("Backup contains an invalid record.");const encrypted=await CRYPTO().encryptRecord(nextDek,store,item.id,item);encrypted.key=keyFor(store,item.id);staged.push(encrypted);}
    const next={...nextMeta,migration:{status:"complete",complete:true,recordCount:staged.length,legacyCleanupPending:false,restoredAt:new Date().toISOString()}};
    const tx=db.transaction(["vaultMeta","vaultRecords"],"readwrite");tx.objectStore("vaultMeta").put({key:"metadata",value:next});const os=tx.objectStore("vaultRecords");os.clear();staged.forEach(record=>os.put(record));await txDone(tx);
    if(dek)dek.fill(0);dek=nextDek;metadata={value:next};
    return {conversations:data.conversations.length,memories:data.memories.length};
  }
  async function cleanupLegacy(){
    requireKey();
    let migration=metadata?.value?.migration;
    if(!migration)throw new Error("Migration metadata is missing. Legacy data has been left untouched.");
    let legacy=await readLegacy(), total=legacy.conversations.length+legacy.memories.length;
    if(!migration.status||migration.status==="staging"||(migration.status==="staged"&&total>0)){await stageMigration();migration=metadata.value.migration;}
    if(migration.status==="cleanup-pending"&&total===0){const done={...metadata.value,migration:{...migration,status:"complete",complete:true,legacyCleanupPending:false,legacyClearedAt:new Date().toISOString()}};await saveMeta(done);return;}
    if(migration.status!=="staged"&&migration.status!=="cleanup-pending")throw new Error("Migration is not fully staged. Legacy data was not deleted.");
    legacy=await readLegacy();
    for(const [store,values] of Object.entries(legacy))for(const value of values){const encrypted=await readEncrypted(store,value.id);if(!encrypted)throw new Error("Legacy cleanup blocked: encrypted copy missing for "+store+"/"+value.id);const plain=await CRYPTO().decryptRecord(dek,store,encrypted);if(JSON.stringify(plain)!==JSON.stringify(value))throw new Error("Legacy cleanup blocked: encrypted copy failed verification.");}
    const count=legacy.conversations.length+legacy.memories.length;
    await saveMeta({...metadata.value,migration:{...metadata.value.migration,status:"cleanup-pending",complete:true,recordCount:count,legacyCleanupPending:true}});
    if(count){const tx=db.transaction(["conversations","memories"],"readwrite");tx.objectStore("conversations").clear();tx.objectStore("memories").clear();await txDone(tx);}
    await saveMeta({...metadata.value,migration:{...metadata.value.migration,status:"complete",complete:true,legacyCleanupPending:false,legacyClearedAt:new Date().toISOString()}});
  }
  async function rewrap(secret,method="pin"){requireKey();const next=await CRYPTO().addUnlockMethod(dek,metadata.value,secret,method);await saveMeta(next);}
  async function removePattern(){requireKey();await saveMeta(CRYPTO().removeUnlockMethod(metadata.value,"pattern"));}
  async function getStats(){requireKey();const [conversations,memories]=await Promise.all([all("conversations"),all("memories")]);return {conversations:conversations.length,memories:memories.length};}
  window.MANTRA_VAULT={init,activate,unlock,lock,all,get,put,remove,clear,makeBackup,restoreBackup,restorePortableBackup,cleanupLegacy,rewrap,removePattern,getStats,isUnlocked:()=>!!dek,getMetadata:()=>metadata?.value||null};
})();
