(() => {
"use strict";
const CLIENT_ID="934054811286-ko8muuouvg0t07utkkbgl429eje47rh7.apps.googleusercontent.com";
const SCOPE="https://www.googleapis.com/auth/drive.appdata", FILE_NAME="MANTRA-private-backup.json";
const $=id=>document.getElementById(id);
const status=s=>{const e=$("drive-backup-status");if(e)e.textContent=s;};
let tokenClient=null,token=null;
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open("mantra-private-data",1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});}
function all(db,store){return new Promise((ok,no)=>{const r=db.transaction(store,"readonly").objectStore(store).getAll();r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>no(r.error);});}
async function get(url){const r=await fetch(url,{headers:{Authorization:"Bearer "+token}});if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.error?.message||"Google Drive error "+r.status);}return r.json();}
async function merge(data){
 if(!data||data.app!=="MANTRA AI"||data.formatVersion!==1||!Array.isArray(data.conversations)||!Array.isArray(data.memories))throw Error("Valid MANTRA backup not found.");
 const db=await openDB();
 try{
  const [lc,lm]=await Promise.all([all(db,"conversations"),all(db,"memories")]);
  const chats=new Map(lc.map(x=>[x.id,x]));
  for(const x of data.conversations){if(!x||typeof x.id!=="string"||!Array.isArray(x.messages))continue;const old=chats.get(x.id);if(!old||String(x.updatedAt||"")>String(old.updatedAt||""))chats.set(x.id,x);}
  const mem=new Map(lm.map(x=>[x.id,x]));
  for(const x of data.memories)if(x&&typeof x.id==="string"&&typeof x.text==="string"&&!mem.has(x.id))mem.set(x.id,x);
  await new Promise((ok,no)=>{const tx=db.transaction(["conversations","memories"],"readwrite");for(const x of chats.values())tx.objectStore("conversations").put(x);for(const x of mem.values())tx.objectStore("memories").put(x);tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error||Error("Restore cancelled"));});
 }finally{db.close();}
}
async function restore(){
 if(!token){connect();return;}
 try{
  status("Searching Google Drive backup…");
  const q=encodeURIComponent("name='"+FILE_NAME+"' and trashed=false");
  const listing=await get("https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q="+q+"&pageSize=10&fields=files(id,name,modifiedTime)");
  const file=listing.files?.[0];if(!file){status("No MANTRA backup found in this Google account.");return;}
  const data=await get("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(file.id)+"?alt=media");
  if(!confirm("Restore/merge "+(data.conversations?.length||0)+" chats and "+(data.memories?.length||0)+" memories from Google Drive? Existing local data will be kept.")){status("Restore cancelled.");return;}
  await merge(data);localStorage.setItem("mantra-drive-backup-linked","1");
  status("Google Drive restore complete. Reloading…");setTimeout(()=>location.reload(),900);
 }catch(e){status("Drive restore failed: "+e.message);}
}
function connect(){
 if(!window.google?.accounts?.oauth2){status("Google sign-in did not load. Refresh MANTRA and retry.");return;}
 if(!tokenClient)tokenClient=google.accounts.oauth2.initTokenClient({client_id:CLIENT_ID,scope:SCOPE,callback:r=>{if(r.error||!r.access_token){status("Google connection failed: "+(r.error||"No token"));return;}token=r.access_token;restore();}});
 tokenClient.requestAccessToken({prompt:""});
}
function addButton(){
 const box=$("drive-controls");if(!box||$("drive-restore"))return;
 const b=document.createElement("button");b.id="drive-restore";b.type="button";b.className="secondary-button";b.textContent="Restore from Google Drive";b.style.gridColumn="1 / -1";b.addEventListener("click",()=>token?restore():connect());box.append(b);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",addButton,{once:true});else addButton();
})();