/* MANTRA Phase 4 mobile-first controls and clearer vault/Drive status. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const header=document.querySelector(".topbar"),sidebar=document.querySelector(".sidebar"),status=document.querySelector(".status");
  if(!header||!sidebar)return;

  // Prefer the explicit HTML control; create a fallback only for older markup.
  let menu=$("mobile-menu-toggle");
  if(!menu){
    menu=document.createElement("button");
    menu.type="button";menu.id="mobile-menu-toggle";menu.className="mobile-menu-toggle";
    menu.setAttribute("aria-label","Open menu");menu.setAttribute("aria-expanded","false");menu.textContent="☰ Menu";
    header.insertBefore(menu,status||null);
  }
  const closeMenu=()=>{
    document.body.classList.remove("menu-open");
    menu.setAttribute("aria-expanded","false");
    menu.setAttribute("aria-label","Open menu");
    menu.textContent="☰ Menu";
  };
  if(menu.dataset.bound!=="1"){
    menu.addEventListener("click",()=>{
      const open=!document.body.classList.contains("menu-open");
      document.body.classList.toggle("menu-open",open);
      menu.setAttribute("aria-expanded",String(open));
      menu.setAttribute("aria-label",open?"Close menu":"Open menu");
      menu.textContent=open?"✕ Close":"☰ Menu";
    });
    menu.dataset.bound="1";
  }
  sidebar.addEventListener("click",e=>{
    if(e.target.closest("button")&&window.matchMedia("(max-width: 759px)").matches)closeMenu();
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMenu();});

  const exp=$("backup-export"),imp=$("backup-import-trigger");
  if(exp){exp.textContent="↓ Export";exp.setAttribute("aria-label","Export encrypted backup");exp.title="Export encrypted backup";}
  if(imp){imp.textContent="↑ Import";imp.setAttribute("aria-label","Import encrypted backup");imp.title="Import encrypted backup";}

  const count=$("storage-count");
  const normalizeCount=()=>{
    if(!count)return;
    count.textContent=count.textContent
      .replace(/\b1 chats\b/g,"1 chat")
      .replace(/\b1 memories\b/g,"1 memory");
  };
  if(count){new MutationObserver(normalizeCount).observe(count,{childList:true,characterData:true,subtree:true});normalizeCount();}

  document.addEventListener("click",e=>{
    const del=e.target.closest(".memory-delete");
    if(!del)return;
    if(!window.confirm("Delete this saved memory permanently?")){
      e.preventDefault();e.stopImmediatePropagation();
    }
  },true);

  const statusText=()=>{
    const localOpen=!!window.MANTRA_VAULT?.isUnlocked?.();
    if(status){
      const next=localOpen?"PRIVATE VAULT UNLOCKED":"PRIVATE VAULT LOCKED";
      if(status.textContent.trim()!==next)status.textContent=next;
      status.classList.toggle("vault-open",localOpen);
    }
    const drive=$("drive-backup-status");
    if(drive&&localOpen){
      const t=drive.textContent||"";
      if(/token|unauthori[sz]ed|expired|connect google|connection failed|drive error/i.test(t)){
        const next="Google Drive ko dubara connect karein. Local vault unlocked hai; phone ka encrypted data safe hai.";
        if(t!==next)drive.textContent=next;
      }
    }
  };
  new MutationObserver(statusText).observe(document.body,{childList:true,subtree:true,characterData:true});
  window.addEventListener("mantra:security-unlocked",statusText);
  window.addEventListener("focus",statusText);
  statusText();
})();
