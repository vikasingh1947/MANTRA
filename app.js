
(() => {
  "use strict";
  const API_URL="https://mantra-ai-five.vercel.app/api/chat", $=id=>document.getElementById(id);
  const form=$("chat-form"),input=$("message-input"),notice=$("notice"),messagesEl=$("messages"),conversationList=$("conversation-list");
  let conversations=[],memories=[],currentId=null,busy=false,ready=false,activeVaultPin="";
  const makeId=()=>crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const stamp=()=>new Date().toISOString(),sortNewest=(a,b)=>b.updatedAt.localeCompare(a.updatedAt);

  function addMessage(role,text){
    const item=document.createElement("div");item.className=`message ${role}`;
    const avatar=document.createElement("div");avatar.className="avatar";avatar.textContent=role==="assistant"?"M":"U";
    const body=document.createElement("div"),name=document.createElement("strong"),p=document.createElement("p");
    name.textContent=role==="assistant"?"MANTRA":"YOU";p.textContent=text;
    body.append(name,p);item.append(avatar,body);messagesEl.append(item);
    item.scrollIntoView({behavior:"smooth",block:"nearest"});return p;
  }

  function renderConversationList(){
    conversationList.replaceChildren();
    if(!conversations.length){
      const p=document.createElement("p");p.className="empty-small";p.textContent="No saved chats yet.";conversationList.append(p);
    }
    conversations.forEach(chat=>{
      const b=document.createElement("button");
      b.className=`conversation-item${chat.id===currentId?" active":""}`;
      b.type="button";b.textContent=chat.title||"New conversation";
      b.addEventListener("click",()=>loadConversation(chat.id));conversationList.append(b);
    });
    $("storage-count").textContent=`${conversations.length} chats · ${memories.length} memories · encrypted`;
  }

  function renderMemories(){
    const list=$("memory-list");list.replaceChildren();
    if(!memories.length){
      const p=document.createElement("p");p.className="empty-small";p.textContent="No saved memories yet.";list.append(p);return;
    }
    memories.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)).forEach(memory=>{
      const row=document.createElement("div");row.className="memory-item";
      const t=document.createElement("span");t.textContent=memory.text;
      const del=document.createElement("button");del.type="button";del.className="memory-delete";
      del.textContent="×";del.setAttribute("aria-label","Delete memory");
      del.addEventListener("click",async()=>{
        await MANTRA_VAULT.remove("memories",memory.id);await refreshData();
      });
      row.append(t,del);list.append(row);
    });
  }

  async function refreshData(){
    conversations=(await MANTRA_VAULT.all("conversations")).sort(sortNewest);
    memories=await MANTRA_VAULT.all("memories");
    renderConversationList();renderMemories();
  }

  function showWelcome(){
    messagesEl.replaceChildren();
    const intro=document.createElement("div");intro.className="message assistant";
    const avatar=document.createElement("div");avatar.className="avatar";avatar.textContent="M";
    const body=document.createElement("div"),name=document.createElement("strong"),p=document.createElement("p");
    name.textContent="MANTRA";
    p.textContent="Namaste! Your chats and memories are protected by the encrypted vault.";
    body.append(name,p);intro.append(avatar,body);messagesEl.append(intro);
    currentId=null;$("chat-title").textContent="New conversation";
    $("delete-chat").disabled=true;renderConversationList();
  }

  async function loadConversation(id){
    const chat=await MANTRA_VAULT.get("conversations",id);if(!chat)return;
    currentId=id;messagesEl.replaceChildren();
    chat.messages.forEach(m=>addMessage(m.role,m.content));
    $("chat-title").textContent=chat.title||"Conversation";
    $("delete-chat").disabled=false;renderConversationList();
  }

  async function ensureConversation(first){
    if(currentId)return MANTRA_VAULT.get("conversations",currentId);
    const chat={
      id:makeId(),title:first.slice(0,42)||"New conversation",
      messages:[],createdAt:stamp(),updatedAt:stamp()
    };
    await MANTRA_VAULT.put("conversations",chat);currentId=chat.id;
    $("chat-title").textContent=chat.title;$("delete-chat").disabled=false;
    await refreshData();return chat;
  }

  async function persistMessage(role,content){
    const chat=await MANTRA_VAULT.get("conversations",currentId);if(!chat)return;
    chat.messages.push({role,content,createdAt:stamp()});
    chat.updatedAt=stamp();await MANTRA_VAULT.put("conversations",chat);await refreshData();
  }

  async function saveEncryptedBackup(){
    const backup=await MANTRA_VAULT.makeBackup();
    const blob=new Blob([JSON.stringify(backup,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=`MANTRA-private-backup-v2-${new Date().toISOString().slice(0,10)}.json`;
    a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);return true;
  }

  function recoverySetup(pin,pattern){
    return new Promise(resolve=>{
      const recovery=Array.from(crypto.getRandomValues(new Uint8Array(20)),x=>"ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x%32]).join("").match(/.{1,4}/g).join("-");
      const layer=document.createElement("div");layer.id="mantra-vault-setup";
      layer.style.cssText="position:fixed;inset:0;z-index:100000;background:#050505;color:white;display:grid;place-items:center;padding:18px;font-family:system-ui";
      const card=document.createElement("div");
      card.style.cssText="max-width:420px;width:100%;background:#151515;border:1px solid #444;border-radius:16px;padding:24px;text-align:center";
      card.innerHTML='<h2>Activate encrypted vault</h2><p>Save this new Vault Recovery Key separately from your app PIN. It is required if you lose access to this vault.</p><div id="vault-recovery" style="font:700 18px monospace;letter-spacing:1px;overflow-wrap:anywhere;padding:14px;background:#080808;border:1px dashed #777"></div><button id="vault-copy" style="margin:12px;padding:10px;width:100%">Copy recovery key</button><button id="vault-activate" style="margin:6px;padding:10px;width:100%">Create encrypted vault</button><button id="vault-restore-existing" style="margin:6px;padding:10px;width:100%">Restore encrypted backup from old phone</button><button id="vault-backup" disabled style="margin:6px;padding:10px;width:100%">Download encrypted backup</button><p id="vault-setup-status" style="color:#aaa;font-size:12px">First create the vault, then download the encrypted backup.</p><label style="display:block;margin:12px"><input type="checkbox" id="vault-confirm"> I saved the recovery key and downloaded the encrypted backup.</label><button id="vault-finish" disabled style="padding:12px;width:100%;background:#e53935;color:white;border:0;border-radius:8px">Finish activation</button>';
      layer.append(card);document.body.append(layer);
      card.querySelector("#vault-recovery").textContent=recovery;
      let created=false,backupSaved=false;
      card.querySelector("#vault-restore-existing").onclick=async()=>{
        const picker=document.createElement("input");picker.type="file";picker.accept="application/json,.json";
        try{
          const file=await new Promise(resolve=>{picker.onchange=()=>resolve(picker.files?.[0]||null);picker.click();});
          if(!file)return;
          const backup=JSON.parse(await file.text());
          const key=prompt("Enter the Vault Recovery Key from your old phone:");if(!key)return;
          const restored=await MANTRA_VAULT.restorePortableBackup(backup,key,pin);
          card.querySelector("#vault-setup-status").textContent=`Restored ${restored.conversations} chats and ${restored.memories} memories. Opening MANTRA…`;
          layer.remove();resolve(true);await startApp();
        }catch(e){card.querySelector("#vault-setup-status").textContent="Phone restore failed: "+e.message;}
      };
      card.querySelector("#vault-copy").onclick=()=>navigator.clipboard?.writeText(recovery).then(()=>card.querySelector("#vault-setup-status").textContent="Recovery key copied.").catch(()=>card.querySelector("#vault-setup-status").textContent="Copy unavailable; write it down manually.");
      card.querySelector("#vault-activate").onclick=async()=>{
        try{
          await MANTRA_VAULT.activate(pin,recovery,pattern);created=true;
          card.querySelector("#vault-activate").disabled=true;
          card.querySelector("#vault-backup").disabled=false;
          card.querySelector("#vault-setup-status").textContent="Vault created. Now download your encrypted backup.";
        }catch(e){card.querySelector("#vault-setup-status").textContent="Vault creation failed: "+e.message;}
      };
      card.querySelector("#vault-backup").onclick=async()=>{
        try{
          if(!created)throw new Error("Create the vault first.");
          await saveEncryptedBackup();backupSaved=true;
          card.querySelector("#vault-setup-status").textContent="Encrypted backup download started. Confirm after saving it.";
          card.querySelector("#vault-finish").disabled=!card.querySelector("#vault-confirm").checked;
        }catch(e){card.querySelector("#vault-setup-status").textContent="Backup failed: "+e.message;}
      };
      card.querySelector("#vault-confirm").onchange=e=>card.querySelector("#vault-finish").disabled=!(created&&e.target.checked&&backupSaved);
      card.querySelector("#vault-finish").onclick=async()=>{
        try{
          await MANTRA_VAULT.cleanupLegacy();layer.remove();resolve(true);await startApp();
        }catch(e){card.querySelector("#vault-setup-status").textContent="Activation paused: "+e.message;}
      };
    });
  }

  async function vaultUnlock(method,secret){
    if(method==="pin"&&/^\d{4}$/.test(secret||""))activeVaultPin=secret;
    await MANTRA_VAULT.init();const info=MANTRA_VAULT.getMetadata();
    if(!info){
      let pin=secret,pattern=null;
      if(method==="pattern"){pattern=secret;pin=prompt("First vault activation: enter your 4-digit PIN.");activeVaultPin=pin||"";}
      else if(method!=="pin")pin=prompt("First vault activation: enter your 4-digit PIN.");
      if(!pin)return;if(!activeVaultPin)activeVaultPin=pin;await recoverySetup(pin,pattern);return;
    }
    try{
      if(method==="pin"){
        activeVaultPin=secret;
        try{await MANTRA_VAULT.unlock(secret,"pin");}
        catch{
          const key=prompt("Device PIN changed or does not match the vault. Enter your Vault Recovery Key to re-wrap the vault with this PIN:");
          if(!key)return;
          await MANTRA_VAULT.unlock(key.trim().toUpperCase(),"recovery");
          await MANTRA_VAULT.rewrap(secret,"pin");
        }
      }
      else if(method==="pattern"&&secret){
        try{await MANTRA_VAULT.unlock(secret,"pattern");}
        catch{
          const pin=prompt("Pattern vault unlock is not enrolled yet. Enter your 4-digit vault PIN.");
          if(!pin)return;activeVaultPin=pin;
          try{await MANTRA_VAULT.unlock(pin,"pin");}
          catch{
            const key=prompt("PIN changed or does not match. Enter your Vault Recovery Key to update this PIN:");
            if(!key)return;
            await MANTRA_VAULT.unlock(key.trim().toUpperCase(),"recovery");
            await MANTRA_VAULT.rewrap(pin,"pin");
          }
          await MANTRA_VAULT.rewrap(secret,"pattern");
        }
      }else{
        const choice=prompt("Enter your 4-digit vault PIN. For recovery, enter R to use your Vault Recovery Key.");
        if(!choice)return;
        if(choice.trim().toUpperCase()==="R"){
          const key=prompt("Enter your Vault Recovery Key:");if(!key)return;
          await MANTRA_VAULT.unlock(key.trim().toUpperCase(),"recovery");
        }else{
          activeVaultPin=choice;
          try{await MANTRA_VAULT.unlock(choice,"pin");}
          catch{
            const key=prompt("PIN changed or does not match. Enter your Vault Recovery Key to update this PIN:");
            if(!key)return;
            await MANTRA_VAULT.unlock(key.trim().toUpperCase(),"recovery");
            await MANTRA_VAULT.rewrap(choice,"pin");
          }
        }
      }
      await startApp();
    }catch(e){
      throw new Error("Encrypted vault unlock failed: "+(e?.message||"Unknown error"));
    }
  }

  function showVaultFailure(error){
    ready=false;
    document.body.classList.remove("mantra-security-ready");
    let layer=document.getElementById("mantra-vault-startup-error");
    if(!layer){
      layer=document.createElement("div");
      layer.id="mantra-vault-startup-error";
      layer.style.cssText="position:fixed;inset:0;z-index:100001;background:#050505;color:#f5f5f5;display:grid;place-items:center;padding:20px;font-family:system-ui";
      layer.innerHTML='<section style="width:min(100%,390px);padding:24px;background:#111;border:1px solid #333;border-radius:14px;text-align:center"><h2>MANTRA vault could not open</h2><p id="mantra-vault-startup-message" style="color:#aaa;line-height:1.5"></p><p style="color:#888;font-size:12px">Your existing chats and vault records have not been deleted. Retry by reopening the secure PIN screen.</p><button id="mantra-vault-startup-retry" type="button" style="width:100%;padding:12px;border:0;border-radius:8px;background:#e53935;color:white;font-weight:700">Retry securely</button></section>';
      document.body.append(layer);
      layer.querySelector("#mantra-vault-startup-retry").addEventListener("click",()=>location.reload());
    }
    layer.querySelector("#mantra-vault-startup-message").textContent=error?.message||"Vault initialization failed. Reload and unlock again.";
  }

  // Phase 4: finish migration cleanup BEFORE reading conversations or memories.
  let startupPromise=null;
  async function startApp(){
    if(ready)return;
    if(startupPromise)return startupPromise;
    startupPromise=(async()=>{
      try{
        const meta=MANTRA_VAULT.getMetadata();
        if(meta?.migration?.legacyCleanupPending){
          await MANTRA_VAULT.cleanupLegacy();
          notice.textContent="Encrypted vault ready. Legacy plaintext records cleared.";
        }
        await refreshData();
        showWelcome();
        if(conversations.length)await loadConversation(conversations[0].id);
        if(!meta?.migration?.legacyCleanupPending)notice.textContent="Encrypted vault ready.";
        ready=true;
        // Reveal the workspace only after vault unlock, migration and first data read succeed.
        document.body.classList.add("mantra-security-ready");
      }catch(e){
        ready=false;
        showVaultFailure(new Error("Vault startup failed: "+(e?.message||"Unknown error")));
      }finally{
        startupPromise=null;
      }
    })();
    return startupPromise;
  }

  // Drive migration must enroll the same PIN used by the device lock screen.
  window.MANTRA_GET_ACTIVE_VAULT_PIN=()=>activeVaultPin;

  let securityGatePassed=false;
  window.addEventListener("mantra:security-unlocked",e=>{
    if(securityGatePassed)return;
    securityGatePassed=true;
    const d=e.detail||{};
    vaultUnlock(d.method||"pin",d.secret||"").catch(showVaultFailure);
  });

  // Fail closed if security.js did not load: never expose the chat UI without the PIN gate.
  setTimeout(()=>{
    if(securityGatePassed||document.getElementById("mantra-lock"))return;
    const lock=document.createElement("div");
    lock.id="mantra-lock";
    lock.innerHTML='<div class="ml-card"><div class="ml-mark">M</div><h2>MANTRA <span>AI</span></h2><h3>Security check unavailable</h3><p>PIN protection did not start. Your local data has not been changed. Reload MANTRA or check your connection.</p><button class="ml-btn" id="ml-security-retry" type="button">Reload securely</button></div>';
    document.body.append(lock);
    lock.querySelector("#ml-security-retry").onclick=()=>location.reload();
  },8000);

  $("new-chat").addEventListener("click",()=>{if(!busy){showWelcome();input.focus();}});
  $("delete-chat").addEventListener("click",async()=>{
    if(!currentId||busy||!confirm("Delete this conversation permanently from this device?"))return;
    await MANTRA_VAULT.remove("conversations",currentId);await refreshData();showWelcome();
    notice.textContent="Conversation deleted from encrypted storage.";
  });

  $("memory-add").addEventListener("click",async()=>{
    const field=$("memory-input"),text=field.value.trim();if(!text)return;
    await MANTRA_VAULT.put("memories",{id:makeId(),text,createdAt:stamp()});
    field.value="";await refreshData();notice.textContent="Memory saved in encrypted storage.";
  });

  $("memory-input").addEventListener("keydown",e=>{
    if(e.key==="Enter"){e.preventDefault();$("memory-add").click();}
  });

  $("backup-export").addEventListener("click",async()=>{
    try{await saveEncryptedBackup();notice.textContent="Encrypted v2 backup exported.";}
    catch(e){notice.textContent="Backup failed: "+e.message;}
  });

  $("backup-import-trigger").addEventListener("click",()=>$("backup-file").click());

  $("backup-file").addEventListener("change",async e=>{
    const file=e.target.files?.[0];if(!file)return;
    try{
      const data=JSON.parse(await file.text());
      if(data.formatVersion!==2)throw new Error("Only encrypted MANTRA v2 backups are accepted. Legacy v1 import is disabled in this release.");
      if(!confirm("Restore this encrypted backup? Current encrypted chats and memories will be replaced."))return;
      if(data.vaultRecovery){
        const recoveryKey=prompt("Enter the Vault Recovery Key saved from your old phone:");if(!recoveryKey)return;
        const pin=activeVaultPin||prompt("Enter the same 4-digit PIN used to unlock MANTRA on this phone:");if(!pin)return;
        const restored=await MANTRA_VAULT.restorePortableBackup(data,recoveryKey,pin);
        notice.textContent=`Phone migration complete: ${restored.conversations} chats and ${restored.memories} memories restored.`;
      }else{
        await MANTRA_VAULT.restoreBackup(data);notice.textContent="Encrypted backup restored on this vault.";
      }
      await refreshData();showWelcome();
    }catch(err){notice.textContent="Restore failed: "+err.message;}
    finally{e.target.value="";}
  });

  form.addEventListener("submit",async e=>{
    e.preventDefault();
    const message=input.value.trim();if(!message||busy||!ready)return;
    busy=true;input.value="";input.disabled=true;form.querySelector("button").disabled=true;
    let reply;
    try{
      const chat=await ensureConversation(message);
      const context=chat.messages.slice(-19).map(m=>({role:m.role,content:m.content}));
      const saved=await MANTRA_VAULT.all("memories");
      const memoryContext=saved.length?[{role:"user",content:"Saved personal notes (use only when relevant):\n"+saved.map(m=>"- "+m.text).join("\n")}]:[];
      await persistMessage("user",message);addMessage("user",message);
      reply=addMessage("assistant","Thinking…");notice.textContent="Connecting securely to MANTRA AI…";
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),50000);
      try{
        const response=await fetch(API_URL,{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({messages:[...memoryContext,...context,{role:"user",content:message}].slice(-20)}),
          signal:controller.signal
        });
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.error||`Server error (${response.status})`);
        if(typeof data.reply!=="string"||!data.reply.trim())throw new Error("AI returned an empty response.");
        reply.textContent=data.reply;await persistMessage("assistant",data.reply);
        notice.textContent=`Connected · ${data.provider||"Cloud AI"}${data.model?" · "+data.model:""}`;
      }finally{clearTimeout(timeout);}
    }catch(err){
      const message=err.name==="AbortError"?"Request timed out. Please try again.":`Connection error: ${err.message}`;
      if(reply)reply.textContent=message;else addMessage("assistant",message);
      notice.textContent="Cloud connection needs attention.";
    }finally{
      busy=false;input.disabled=false;form.querySelector("button").disabled=false;input.focus();
    }
  });

  if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
    window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js",{updateViaCache:"none"}).then(reg=>reg.update()).catch(e=>console.warn("Service worker update check failed",e)));
  }

  // Security overlay dispatches this event only after the existing PIN gate succeeds.
  notice.textContent="Waiting for device security unlock…";
})();
