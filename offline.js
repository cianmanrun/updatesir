// Public snapshot reader for an HTTP subdirectory (including Project Archive).
(() => {
  document.querySelector('base')?.remove();
  window.SIR_ARCHIVE = true;
  const {entries, saved} = window.SIR_SNAPSHOT;
  const base = new URL('./snapshot/',document.baseURI);
  const paths = new Map(Object.entries(entries));
  const lookup = url => {
    const a = new URL(url,document.baseURI);
    if (a.origin !== location.origin || !a.pathname.startsWith('/api/')) return null;
    const k=a.pathname+a.search;
    let item=paths.get(k);
    if (!item && k.includes('/px/')) item=paths.get(a.pathname+'?from=0');
    return item ? new URL(item,base).href : '';
  };
  const get=window.fetch.bind(window);
  window.fetch = async (input, options={}) => {
    const u=lookup(typeof input==='string'?input:input.url || input);
    if (options.method && options.method!=='GET')
      return Response.json({no:'Read-only archive.'},{status:405});
    if(u===null) return get(input,options);
    if(!u) return Response.json({no:'Not in this snapshot. Open the live copy.'},{status:404});
    return get(u,options);
  };
  const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{...d,set(url){
    const u=lookup(url);
    if(u==='') {queueMicrotask(()=>this.dispatchEvent(new Event('error')));return;}
    d.set.call(this,u||url);
  }});
  // No event stream exists in a static capture.
  window.EventSource=class extends EventTarget {close(){}};
  document.getElementById('saved').textContent=saved;
})();
