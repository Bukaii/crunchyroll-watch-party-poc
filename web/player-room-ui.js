(() => {
"use strict";
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const params=new URLSearchParams(location.search);
const code=String(params.get("room")||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);
const valid=/^[A-Z0-9]{6}$/.test(code);
const entry=document.querySelector("#room-entry"),codeDisplay=document.querySelector("#room-code-display");
const copy=document.querySelector("#copy-room-link"),state=document.querySelector("#room-connection-state");
const create=document.querySelector("#player-create-room"),join=document.querySelector("#player-join-room-form");
const input=document.querySelector("#player-room-code"),error=document.querySelector("#player-room-error");
const chat=document.querySelector("#chat-status");
if(entry)entry.hidden=valid;
if(codeDisplay&&valid){codeDisplay.textContent=code;codeDisplay.hidden=false;}
if(copy)copy.hidden=!valid;
function go(room){const url=new URL(location.href);url.searchParams.set("room",room);url.searchParams.delete("mode");location.assign(url.href);}
create?.addEventListener("click",()=>{const bytes=new Uint8Array(6);crypto.getRandomValues(bytes);go([...bytes].map(n=>alphabet[n%alphabet.length]).join(""));});
input?.addEventListener("input",()=>{input.value=input.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);if(error)error.hidden=true;});
join?.addEventListener("submit",event=>{event.preventDefault();const room=String(input?.value||"").toUpperCase().replace(/[^A-Z0-9]/g,"");if(!/^[A-Z0-9]{6}$/.test(room)){if(error){error.textContent="El código debe tener seis caracteres.";error.hidden=false;}return;}go(room);});
copy?.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(location.href);copy.textContent="Enlace copiado";}catch{copy.textContent="No se pudo copiar";}});
function update(){if(!state)return;if(!valid){state.textContent="Sin sala";state.dataset.state="idle";return;}const connected=/^Conectado\b/i.test(chat?.textContent||"");const available=document.body.dataset.extensionAvailable==="true";state.textContent=connected?(available?"Conectado":"Modo espectador"):"Conectando";state.dataset.state=connected?"connected":"pending";}
if(chat&&typeof MutationObserver==="function")new MutationObserver(update).observe(chat,{childList:true,characterData:true,subtree:true});
if(typeof MutationObserver==="function")new MutationObserver(update).observe(document.body,{attributes:true,attributeFilter:["data-extension-available"]});
update();
})();
