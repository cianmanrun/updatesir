// Keep a failed upstream from leaving the whole page blank.
(() => {
 const route=location.hash||'#/';
 const area=document.createElement('div');
 area.style.cssText='font:14px monospace;padding:1em;color:#eee;background:#1b1313';
 const timer=setTimeout(()=>{
   if(document.getElementById('page')?.firstElementChild)return;
   const a=document.createElement('a');
   a.href='preview.html'+route;
   a.textContent='Open local snapshot';
   area.append('Waiting for sir.computer. ',a);
   document.body.prepend(area);
 },6500);
 const observer=new MutationObserver(()=>{
   if(!document.getElementById('page')?.firstElementChild)return;
   clearTimeout(timer);area.remove();observer.disconnect();
 });
 observer.observe(document.body,{subtree:true,childList:true});
})();
