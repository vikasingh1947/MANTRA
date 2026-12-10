/* Bridges the existing PIN/pattern gate to the encrypted vault without changing its credential database. */
(() => {
  "use strict";
  let pending={method:"secondary",secret:""},installed=false,patternTrail=[];
  const addDot=target=>{const dot=target?.closest?.("[data-dot]");if(!dot||!dot.closest("#ml-pattern"))return;const n=Number(dot.dataset.dot);if(n&&!patternTrail.includes(n))patternTrail.push(n);};
  document.addEventListener("pointerdown",event=>{if(event.target.closest?.("#ml-pattern")){patternTrail=[];addDot(event.target);}},true);
  document.addEventListener("pointermove",event=>{if(patternTrail.length)addDot(document.elementFromPoint(event.clientX,event.clientY));},true);
  document.addEventListener("click",event=>{const target=event.target.closest("button");if(!target)return;if(target.id==="ml-unlock"){pending={method:"pin",secret:document.getElementById("ml-pin")?.value||""};}else if(target.id==="ml-pattern-unlock"){pending={method:"pattern",secret:patternTrail.join("-")};}else if(target.id==="ml-saved"){pending={method:"secondary",secret:""};}},true);
  window.MANTRA_SECURITY_NOTIFY_UNLOCKED=()=>{window.dispatchEvent(new CustomEvent("mantra:security-unlocked",{detail:pending}));pending={method:"secondary",secret:""};patternTrail=[];};
  const observe=()=>{if(installed||!document.body)return;installed=true;const observer=new MutationObserver(records=>{for(const record of records)for(const node of record.removedNodes)if(node.nodeType===1&&node.id==="mantra-lock"){window.MANTRA_SECURITY_NOTIFY_UNLOCKED?.();return;}});observer.observe(document.body,{childList:true});};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",observe,{once:true});else observe();
})();
