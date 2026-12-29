const paths={cam:'M3 7h4l2-3h6l2 3h4v13H3ZM8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0',open:'M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5',save:'M12 3v13m-5-5 5 5 5-5M4 16v4h16v-4',reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',drag:'M8 8l-4 4 4 4m8-8 4 4-4 4',prev:'M5 5v14m14-14L9 12l10 7Z',next:'M19 5v14M5 5l10 7-10 7Z',mark:'M5 20V5q0-2 2-2h10q2 0 2 2v15l-7-4Z M9 9h6m-3-3v6',book:'M6 21V7h12v14l-6-4ZM9 3h12v14',expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',tune:'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',close:'M6 6l12 12M18 6 6 18',play:'M7 4v16l13-8Z',pause:'M6 5h3v14H6ZM15 5h3v14h-3Z'};
function icon(k){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','pause'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.i)));
function fit(){
 const stack=paired&&rawCanvas.width>rawCanvas.height&&matchMedia('(orientation: portrait)').matches;
 document.body.classList.toggle('stack',stack);
 const f=$('screen').parentElement,r=rawCanvas.width/rawCanvas.height*(stack?.5:paired?2:1),w=Math.min(f.clientWidth,f.clientHeight*r);
 Object.assign($('screen').style,{width:w+'px',height:w/r+'px'})
}
new ResizeObserver(fit).observe($('screen').parentElement);
function view(){
 const x=+$('wipe').value;document.body.classList.toggle('paired',paired);fit();
 $('divider').style.display=paired||x===0||x===100?'none':'grid';
 $('before').hidden=!paired&&x===0;$('after').hidden=!paired&&x===100;
 document.querySelectorAll('[data-x]').forEach(b=>b.setAttribute('aria-pressed',paired?b.dataset.x==='pair':+b.dataset.x===50?x>0&&x<100:x===+b.dataset.x));split()
}
document.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{paired=b.dataset.x==='pair';$('wipe').value=paired?50:b.dataset.x;view()});
$('wipe').oninput=view;
$('expand').onclick=()=>expandView();
$('library').onclick=()=>{$('drawer').classList.add('open');if(kind==='video')v.pause()};
$('close').onclick=()=>$('drawer').classList.remove('open');
$('record').onclick=()=>$('add').click();
$('marks').addEventListener('click',e=>{if(e.target.matches('button:first-child'))$('close').click()});
view();

document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('close').click();document.body.classList.remove('focus')}});

// Sample the clip independently without disturbing its playback position.
let probe=null;
function reel(){
 const c=$('reel'),cx=c.getContext('2d');
 cx.clearRect(0,0,c.width,c.height);
 if(probe){probe.removeAttribute('src');probe.load();probe=null}
 if(kind!=='video')return;
 const mine=generation,n=innerWidth<700?8:14;
 c.width=n*116;c.height=80;
 function frame(media,i){
  const w=media.videoWidth||media.width,h=media.videoHeight||media.height;
  const scale=Math.max(116/w,80/h);
  cx.drawImage(media,(w-116/scale)/2,(h-80/scale)/2,116/scale,80/scale,i*116,0,115,80)
 }
 for(let i=0;i<n;i++)frame(rawCanvas,i);
 const clip=probe=document.createElement('video');
 clip.muted=true;clip.playsInline=true;clip.preload='auto';
 let i=0;
 function next(){
  if(mine!==generation||probe!==clip)return;
  if(i===n){clip.removeAttribute('src');clip.load();probe=null;return}
  clip.currentTime=clip.duration*(i+.45)/n
 }
 clip.onloadedmetadata=next;clip.onseeked=()=>{
  if(mine!==generation||clip!==probe)return;
  frame(clip,i++);next()
 };
 clip.src=url
}
function highlight(){
 $('modes').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===active));
 $('cursor').style.left=(100*idx/Math.max(frames.length-1,1))+'%'
}
const symbols=[
 'M3 7h18M3 12h13M3 17h17',
 'M17 4A9 9 0 1 0 20 18 9 9 0 0 1 17 4ZM5 3v4M3 5h4',
 'M2 10h17M5 14h17',
 'M3 20 9 4m12 16L15 4M12 6v3m0 4v5',
 'M12 2a10 10 0 0 0 0 20ZM12 2a10 10 0 0 1 0 20',
 'M3 18 16 5l4 4L7 22H3ZM14 7l4 4',
 'M5 5h14v14H5zM5 19 19 5'
];
paths.near='M2 6h20M4 11h5m6 0h5M2 16h20M7 21h10M11 10h2v2h-2Z';
const choices=['Auto','Dense fog','Near Zero v2','Low light','Light fog','Edges','Mono','Illustrate','Off'];
['auto','dense','near','night','light','lane','mono','art','off'].forEach((m,i)=>{
 const b=document.createElement('button');b.dataset.mode=m;
 paths[m]=i===0?'M12 2Q12 12 2 12Q12 12 12 22Q12 12 22 12Q12 12 12 2Z':m==='near'?paths.near:symbols[i>2?i-2:i-1];
 b.innerHTML=icon(m)+choices[i];b.onclick=()=>{use(m);highlight()};$('modes').append(b)
});
const checkLabels=()=>{$('play').setAttribute('aria-label',v.paused?'Play':'Pause')};
v.addEventListener('pause',checkLabels);v.addEventListener('play',checkLabels);
$('preset').addEventListener('change',highlight);
$('save').title='Export image, clip or report';
$('camera').title='Live camera';
$('openFile').title='Choose photos or videos';
$('sample').title='Open the demo library';
$('prev').title='Previous frame';$('next').title='Next frame';
$('expand').title='Expand viewer';
$('add').title='Bookmark frame';
$('tune').title='Tune the image';
$('case').title='Choose an industry workflow';
$('zoom').title='Centre zoom';
$('sample').innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="m10 9 5 3-5 3Z"/></svg>Library';
$('demos').children[0].querySelector('button').click();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js?v=15').then(()=>navigator.serviceWorker.ready)
    .then(()=>{$('offline').textContent='Available offline'})
    .catch(()=>{$('offline').textContent='On-device processing'});
}
window.addEventListener('resize',()=>{fit();setZoom()});
$('modes').addEventListener('click',e=>{const b=e.target.closest('button');if(b)b.scrollIntoView({block:'nearest',inline:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})});

