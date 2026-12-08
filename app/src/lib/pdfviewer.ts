import { Directory, File, Paths } from 'expo-file-system';

import { PDFJS_LIB, PDFJS_WORKER } from '../generated/pdfjs';

const VERSION = '2';

const VIEWER_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=12, user-scalable=yes">
<style>
html,body{margin:0;background:#2b2f36;color:#ddd;font-family:sans-serif}
.page{background:#fff;margin:8px auto;position:relative;box-shadow:0 1px 4px #0008}
.page canvas{width:100%;height:100%;display:block}
#msg{padding:24px;text-align:center}
</style>
<script src="pdf.worker.min.js"></script>
<script src="pdf.min.js"></script>
</head><body><div id="msg">Loading…</div><div id="pages"></div>
<script>
(function(){
  var post=function(o){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o));};
  var lib=window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc='pdf.worker.min.js';
  var doc=null, rendered={}, order=[];
  function render(n, box){
    if(rendered[n]) return; rendered[n]=1; order.push(n);
    doc.getPage(n).then(function(p){
      var v1=p.getViewport({scale:1});
      var target=Math.min(2800, Math.max(1600, window.innerWidth*(window.devicePixelRatio||1)*2.5));
      var vp=p.getViewport({scale: target/v1.width});
      var c=document.createElement('canvas'); c.width=Math.floor(vp.width); c.height=Math.floor(vp.height);
      box.innerHTML=''; box.appendChild(c);
      return p.render({canvasContext:c.getContext('2d'), viewport:vp}).promise;
    }).catch(function(e){post({type:'error',message:String(e)})});
    while(order.length>4){var old=order.shift(); delete rendered[old]; var b=document.getElementById('p'+old); if(b) b.innerHTML='';}
  }
  function open(src){
    lib.getDocument(src).promise.then(function(d){
      doc=d; document.getElementById('msg').style.display='none';
      post({type:'pages',count:d.numPages});
      var wrap=document.getElementById('pages');
      var io=new IntersectionObserver(function(es){es.forEach(function(e){ if(e.isIntersecting) render(+e.target.dataset.n, e.target); });},{rootMargin:'800px'});
      var chain=Promise.resolve();
      for(var i=1;i<=d.numPages;i++){(function(n){
        chain=chain.then(function(){return d.getPage(n)}).then(function(p){
          var v=p.getViewport({scale:1}); var box=document.createElement('div');
          box.className='page'; box.id='p'+n; box.dataset.n=n;
          box.style.width='calc(100% - 16px)'; box.style.aspectRatio=v.width+' / '+v.height;
          wrap.appendChild(box); io.observe(box);
        });
      })(i);}
    }).catch(function(e){ document.getElementById('msg').textContent='Could not open PDF: '+e; post({type:'error',message:String(e)}); });
  }
  window.openPdfBase64=function(b64){
    var bin=atob(b64), u=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
    open({data:u});
  };
  var q=new URLSearchParams(location.search).get('file');
  if(q) open({url:q}); else post({type:'ready'});
})();
</script></body></html>`;

/** Writes pdf.js + the viewer page to app storage once; returns the viewer page uri. */
export function ensurePdfViewer(): string {
  const dir = new Directory(Paths.document, 'pdfviewer');
  const marker = new File(dir, `v${VERSION}`);
  if (!marker.exists) {
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true, idempotent: true });
    const write = (name: string, text: string) => {
      const f = new File(dir, name);
      f.create();
      f.write(text);
    };
    write('pdf.min.js', PDFJS_LIB);
    write('pdf.worker.min.js', PDFJS_WORKER);
    write('viewer.html', VIEWER_HTML);
    marker.create();
  }
  return new File(dir, 'viewer.html').uri;
}
