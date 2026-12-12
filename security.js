/* MANTRA AI security: PIN + optional 3x3 pattern. Access gate only; not database encryption. */
(() => {
  'use strict';
  const DB='mantra-security-v1', STORE='credentials', ITERATIONS=210000;
  let credential=null, busy=false, patternTrail=[], patternMode='';
  const enc=new TextEncoder();
  const openDB=()=>new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(fn,value)=>{if(settled)return;settled=true;clearTimeout(timer);fn(value)};
    const r=indexedDB.open(DB,1);
    const timer=setTimeout(()=>finish(reject,new Error('Device security storage check timed out. Close other MANTRA tabs and retry.')),8000);
    r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:'id'});};
    r.onblocked=()=>finish(reject,new Error('Security database is blocked by another MANTRA tab. Close other MANTRA tabs, then Retry. Your saved data is untouched.'));
    r.onerror=()=>finish(reject,r.error||new Error('Could not open device security storage.'));
    r.onsuccess=()=>{const db=r.result;if(settled){db.close();return;}db.onversionchange=()=>db.close();finish(resolve,db);};
  });
  async function read(){
    const db=await openDB();
    return new Promise((resolve,reject)=>{
      let settled=false;
      const finish=(fn,value)=>{if(settled)return;settled=true;clearTimeout(timer);try{db.close()}catch{}fn(value)};
      const timer=setTimeout(()=>finish(reject,new Error("Device security credential read timed out. The existing chats and vault records are untouched.")),7000);
      try{
        const tx=db.transaction(STORE,"readonly");
        const r=tx.objectStore(STORE).get("main");
        r.onsuccess=()=>finish(resolve,r.result||null);
        r.onerror=()=>finish(reject,r.error||new Error("Could not read device security credentials."));
        tx.onabort=()=>finish(reject,tx.error||new Error("Device security read transaction was aborted."));
      }catch(e){finish(reject,e);}
    });
  }
  async function write(v){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(v);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=()=>{db.close();reject(tx.error)}})}
  const bytes=n=>crypto.getRandomValues(new Uint8Array(n)), b64=b=>btoa(String.fromCharCode(...b)), unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  async function hash(secret,salt){const k=await crypto.subtle.importKey('raw',enc.encode(secret),'PBKDF2',false,['deriveBits']);const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},k,256);return b64(new Uint8Array(bits))}
  async function verify(secret,salt,expected){if(!salt||!expected)return false;const a=enc.encode(await hash(secret,unb64(salt))),b=enc.encode(expected);if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0}
  function newRecovery(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(bytes(16),x=>alphabet[x%alphabet.length]).join('').match(/.{1,4}/g).join('-')}
  function overlay(){const e=document.createElement('div');e.id='mantra-lock';e.innerHTML='<div class="ml-card"><div class="ml-mark">M</div><h2>MANTRA <span>AI</span></h2><p class="ml-sub">Private workspace · Device lock</p><div id="ml-content"></div><p class="ml-foot">Your chats remain stored on this device.</p></div>';document.body.appendChild(e);return e.querySelector('#ml-content')}
  function render(c,h){c.innerHTML=h} function say(c,t){const e=[...c.querySelectorAll('.ml-error')].find(x=>!x.closest('[hidden]'))||c.querySelector('.ml-error');if(e)e.textContent=t}
  const field=(id,label,type='password',max='')=>`<label class="ml-label" for="${id}">${label}</label><input class="ml-input" id="${id}" type="${type}" ${max?`maxlength="${max}"`:''} autocomplete="off" inputmode="${type==='password'?'numeric':'text'}">`;
  const btn=(id,t)=>`<button class="ml-btn" id="${id}" type="button">${t}</button>`;
  const err='<p class="ml-error" role="alert"></p>';
  function patternPad(){return `<div class="ml-pattern-wrap"><div class="ml-pattern" id="ml-pattern" aria-label="Draw a 3 by 3 unlock pattern">${Array.from({length:9},(_,i)=>`<button class="ml-dot" type="button" data-dot="${i+1}" aria-label="Dot ${i+1}"><i></i></button>`).join('')}</div></div><p class="ml-hint">Kam se kam 4 dots connect karo.</p>`}
  function attachPattern(c,onDone){const pad=c.querySelector('#ml-pattern');patternTrail=[];let drawing=false;const add=el=>{const dot=el?.closest?.('[data-dot]');if(!dot||!pad.contains(dot))return;const n=Number(dot.dataset.dot);if(!patternTrail.includes(n)){patternTrail.push(n);dot.classList.add('selected')}};pad.addEventListener('pointerdown',e=>{e.preventDefault();drawing=true;patternTrail=[];pad.querySelectorAll('.selected').forEach(x=>x.classList.remove('selected'));add(document.elementFromPoint(e.clientX,e.clientY))});pad.addEventListener('pointermove',e=>{if(drawing){e.preventDefault();add(document.elementFromPoint(e.clientX,e.clientY))}});const finish=e=>{if(!drawing)return;drawing=false;onDone(patternTrail.slice());};pad.addEventListener('pointerup',finish);pad.addEventListener('pointercancel',finish);}
  async function setup(c){render(c,`<h3>Set your 4-digit PIN</h3><p>Create a PIN to protect MANTRA whenever it is reopened.</p>${field('ml-pin','4-digit PIN','password','4')}${field('ml-confirm','Confirm PIN','password','4')}${err}${btn('ml-create','Continue')}`);c.querySelector('#ml-create').onclick=async()=>{if(busy)return;const p=c.querySelector('#ml-pin').value,q=c.querySelector('#ml-confirm').value;if(!/^\d{4}$/.test(p)){say(c,'PIN exactly 4 digits ka hona chahiye.');return}if(p!==q){say(c,'Dono PIN match nahi karte.');return}busy=true;try{const salt=bytes(16),rs=bytes(16),key=newRecovery();const record={id:'main',pinSalt:b64(salt),pinHash:await hash(p,salt),recoverySalt:b64(rs),recoveryHash:await hash(key.replace(/-/g,''),rs),failedAttempts:0,lockUntil:0,lockLevel:0};await recoveryDisplay(c,key,record,true)}catch(e){say(c,'Security setup failed. HTTPS connection check karo.')}finally{busy=false}}}
  async function recoveryDisplay(c,key,record,isNew){render(c,`<h3>${isNew?'Save your Recovery Key':'New Recovery Key'}</h3><p>${isNew?'PIN bhoolne par isi key se access recover hoga.':'Purani key ab kaam nahi karegi. Nayi key safe jagah save karo.'} Ise password manager ya safe jagah par likh lo.</p><div class="ml-key" id="ml-key"></div>${btn('ml-copy','Copy key')}${btn('ml-saved','I have saved it')}${err}`);c.querySelector('#ml-key').textContent=key;c.querySelector('#ml-copy').onclick=()=>navigator.clipboard?.writeText(key).then(()=>say(c,'Recovery Key copied.')).catch(()=>say(c,'Copy nahi hua; key manually save karo.'));c.querySelector('#ml-saved').onclick=async()=>{await write(record);credential=record;if(isNew)showUnlock(c);else{window.MANTRA_SECURITY_NOTIFY_UNLOCKED?.();document.getElementById('mantra-lock').remove()}}}
  function lockWait(){return Math.max(0,(credential.lockUntil||0)-Date.now())}
  async function failedAttempt(c){credential.failedAttempts=(credential.failedAttempts||0)+1;if(credential.failedAttempts>=5){credential.failedAttempts=0;credential.lockLevel=(credential.lockLevel||0)+1;const delay=credential.lockLevel===1?60000:Math.min(300000,credential.lockLevel*60000);credential.lockUntil=Date.now()+delay;await write(credential);say(c,`5 galat attempts. ${Math.ceil(delay/60000)} minute baad try karo.`)}else{await write(credential);say(c,`Incorrect credential. ${5-credential.failedAttempts} attempts baaki.`)}}
  async function success(c){credential.failedAttempts=0;credential.lockUntil=0;await write(credential);window.MANTRA_SECURITY_NOTIFY_UNLOCKED?.();document.getElementById('mantra-lock').remove()}
  function showUnlock(c){const hasPattern=!!credential.patternHash;render(c,`<h3>Welcome back</h3><p>PIN ya Pattern se MANTRA unlock karo.</p><div class="ml-tabs"><button id="ml-pin-tab" class="active" type="button">PIN</button>${hasPattern?'<button id="ml-pattern-tab" type="button">Pattern</button>':''}</div><section id="ml-pin-pane">${field('ml-pin','4-digit PIN','password','4')}${err}${btn('ml-unlock','Unlock')}</section>${hasPattern?'<section id="ml-pattern-pane" hidden>'+patternPad()+err+btn('ml-pattern-unlock','Unlock with Pattern')+'</section>':''}<button class="ml-link" id="ml-recover" type="button">Forgot PIN / Pattern? Use Recovery Key</button><button class="ml-link" id="ml-set-pattern" type="button">${hasPattern?'Change':'Set up'} Pattern</button><p class="ml-wait" id="ml-wait"></p>`);
    const pinTab=c.querySelector('#ml-pin-tab');if(pinTab)pinTab.onclick=()=>{pinTab.classList.add('active');c.querySelector('#ml-pin-pane').hidden=false;const t=c.querySelector('#ml-pattern-tab');if(t)t.classList.remove('active');const p=c.querySelector('#ml-pattern-pane');if(p)p.hidden=true};
    const pt=c.querySelector('#ml-pattern-tab');if(pt)pt.onclick=()=>{pt.classList.add('active');c.querySelector('#ml-pattern-pane').hidden=false;pinTab.classList.remove('active');c.querySelector('#ml-pin-pane').hidden=true};
    c.querySelector('#ml-unlock').onclick=async()=>{if(busy)return;const wait=lockWait();if(wait){say(c,`Wait ${Math.ceil(wait/1000)} seconds.`);return}const p=c.querySelector('#ml-pin').value;if(!/^\d{4}$/.test(p)){say(c,'4-digit PIN enter karo.');return}busy=true;try{if(await verify(p,credential.pinSalt,credential.pinHash))await success(c);else await failedAttempt(c)}catch(e){say(c,'Unlock error. Dobara try karo.')}finally{busy=false}};
    if(hasPattern){let drawn=[];attachPattern(c,seq=>{drawn=seq;say(c,seq.length<4?'Kam se kam 4 dots chahiye.':'Pattern ready. Unlock dabao.')});c.querySelector('#ml-pattern-unlock').onclick=async()=>{if(busy)return;const wait=lockWait();if(wait){say(c,`Wait ${Math.ceil(wait/1000)} seconds.`);return}if(drawn.length<4){say(c,'Pehle pattern draw karo.');return}busy=true;try{if(await verify(drawn.join('-'),credential.patternSalt,credential.patternHash))await success(c);else await failedAttempt(c)}finally{busy=false}}}
    c.querySelector('#ml-recover').onclick=()=>recover(c);c.querySelector('#ml-set-pattern').onclick=()=>verifyPinForPattern(c);
  }
  async function verifyPinForPattern(c){render(c,`<h3>Verify your PIN</h3><p>Pattern set/change karne se pehle current PIN confirm karo.</p>${field('ml-pin','Current PIN','password','4')}${err}${btn('ml-verify-pin','Continue')}<button class="ml-link" id="ml-cancel" type="button">Cancel</button>`);c.querySelector('#ml-cancel').onclick=()=>showUnlock(c);c.querySelector('#ml-verify-pin').onclick=async()=>{const p=c.querySelector('#ml-pin').value;if(await verify(p,credential.pinSalt,credential.pinHash))drawPatternSetup(c);else say(c,'PIN galat hai.')};}
  function drawPatternSetup(c){let first=null;render(c,`<h3>Set your Pattern</h3><p>3×3 grid par kam se kam 4 dots connect karo.</p>${patternPad()}${err}${btn('ml-pattern-next','Continue')}<button class="ml-link" id="ml-pattern-cancel" type="button">Cancel</button>`);attachPattern(c,seq=>{first=seq;say(c,seq.length<4?'Kam se kam 4 dots chahiye.':'Pattern captured. Continue dabao.')});c.querySelector('#ml-pattern-next').onclick=()=>{if(!first||first.length<4){say(c,'Pehle pattern draw karo.');return}confirmPattern(c,first)};c.querySelector('#ml-pattern-cancel').onclick=()=>showUnlock(c)}
  function confirmPattern(c,first){let second=null;render(c,`<h3>Confirm Pattern</h3><p>Wahi pattern dobara draw karo.</p>${patternPad()}${err}${btn('ml-pattern-save','Save Pattern')}<button class="ml-link" id="ml-pattern-cancel" type="button">Cancel</button>`);attachPattern(c,seq=>{second=seq;say(c,seq.length<4?'Kam se kam 4 dots chahiye.':'Pattern captured.')});c.querySelector('#ml-pattern-save').onclick=async()=>{if(!second||first.join('-')!==second.join('-')){say(c,'Pattern match nahi hua. Dobara set karo.');return}const salt=bytes(16);credential.patternSalt=b64(salt);credential.patternHash=await hash(second.join('-'),salt);await write(credential);showUnlock(c)};c.querySelector('#ml-pattern-cancel').onclick=()=>showUnlock(c)}
  async function recover(c){render(c,`<h3>Recover access</h3><p>Apni saved Recovery Key enter karo.</p>${field('ml-recovery','Recovery Key','text','19')}${err}${btn('ml-verify-recovery','Verify key')}<button class="ml-link" id="ml-back" type="button">Back</button>`);c.querySelector('#ml-back').onclick=()=>showUnlock(c);c.querySelector('#ml-verify-recovery').onclick=async()=>{const key=c.querySelector('#ml-recovery').value.toUpperCase().replace(/[-\s]/g,'');if(key.length!==16){say(c,'Recovery Key format sahi nahi hai.');return}if(await verify(key,credential.recoverySalt,credential.recoveryHash)){credential.failedAttempts=0;credential.lockUntil=0;credential.lockLevel=0;resetPin(c)}else say(c,'Recovery Key match nahi hui.')};}
  async function resetPin(c){render(c,`<h3>Create a new PIN</h3>${field('ml-pin','New 4-digit PIN','password','4')}${field('ml-confirm','Confirm new PIN','password','4')}${err}${btn('ml-reset','Save new PIN')}`);c.querySelector('#ml-reset').onclick=async()=>{const p=c.querySelector('#ml-pin').value,q=c.querySelector('#ml-confirm').value;if(!/^\d{4}$/.test(p)||p!==q){say(c,'Valid 4-digit matching PIN enter karo.');return}const salt=bytes(16);credential.pinSalt=b64(salt);credential.pinHash=await hash(p,salt);credential.failedAttempts=0;credential.lockUntil=0;credential.lockLevel=0;const key=newRecovery(),rs=bytes(16);credential.recoverySalt=b64(rs);credential.recoveryHash=await hash(key.replace(/-/g,''),rs);await recoveryDisplay(c,key,credential,false)}}
  async function start(){
    window.__MANTRA_STARTUP_DIAGNOSTIC={stage:"Security panel mounted; reading device credentials",error:""};
    const c=overlay();
    render(c,'<h3>Checking device security…</h3><p>MANTRA is checking the PIN lock on this device. Please wait.</p>');
    const showStartupError=(title,message)=>{
      window.__MANTRA_STARTUP_DIAGNOSTIC={stage:title,error:String(message||"Unknown startup error")};
      render(c,`<h3>${title}</h3><p id="ml-start-error"></p><p class="ml-hint">Aapka existing chat/vault data delete nahi kiya gaya hai.</p>${btn('ml-retry','Retry security check')}`);
      const detail=c.querySelector('#ml-start-error');if(detail)detail.textContent=message;
      const retry=c.querySelector('#ml-retry');if(retry)retry.onclick=()=>{retry.disabled=true;retry.textContent='Checking…';location.reload();};
    };
    if(!window.crypto?.subtle){showStartupError('Device security unavailable','Browser Web Crypto API available nahi hai. MANTRA ko updated Chrome mein HTTPS par kholen.');return;}
    if(!window.indexedDB){showStartupError('Device storage unavailable','Browser IndexedDB blocked/disabled hai. Chrome site settings mein on-device storage allow karein; site data clear na karein.');return;}
    try{credential=await read();if(credential)showUnlock(c);else setup(c);}
    catch(e){showStartupError('Security storage unavailable',e?.message||'Browser security storage open nahi ho paaya. Doosre MANTRA tabs band karke Retry karein.');}
  }
  // Loaded at the end of index.html, after <body> exists. Mount the local PIN
  // gate immediately; a delayed unrelated script must not hold up DOMContentLoaded.
  const launch=()=>start().catch(error=>{window.__MANTRA_STARTUP_DIAGNOSTIC={stage:'Security startup failed',error:String(error?.message||error)};});
  if(document.body)launch();else document.addEventListener('DOMContentLoaded',launch,{once:true});
})();
