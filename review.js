const logo=new Image();logo.src='static.webp';
// Read presentation timestamps from a single non-fragmented MP4 video track.
async function timestamps(blob){
 const view=async(a,n)=>new DataView(await blob.slice(a,a+n).arrayBuffer());
 const type=(d,i)=>String.fromCharCode(...new Uint8Array(d.buffer,i,4));
 for(let i=0;i+8<=blob.size;){
  const h=await view(i,16),size=h.getUint32(0),len=size===1?Number(h.getBigUint64(8)):size;
  if(len<8||i+len>blob.size)break;
  if(type(h,4)!=='moov'){i+=len;continue}
  if(len>64000000)break;
  const d=await view(i,len),u=j=>d.getUint32(j);
  function boxes([start,end],tag){
   const out=[];
   for(let a=start;a+8<=end;){
    const n=u(a);if(n<8||a+n>end)throw Error('Invalid MP4 box');
    if(type(d,a+4)===tag)out.push([a+8,a+n]);a+=n
   }return out
  }
  const one=(box,key)=>boxes(box,key)[0];
  for(const track of boxes([size===1?16:8,len],'trak')){
   const md=one(track,'mdia');if(type(d,one(md,'hdlr')[0]+8)!=='vide')continue;
   const header=one(md,'mdhd')[0],scale=u(header+(d.getUint8(header)?20:12));
   const table=one(one(md,'minf'),'stbl'),times=[];
   function runs([a,b],fn){
    let k=0;
    for(let j=0;j<u(a+4);j++){
     const p=a+8+j*8;if(p+8>b||k+u(p)>2000000)throw Error('Invalid index');
     const value=d.getUint8(a)?d.getInt32(p+4):u(p+4);
     for(let n=u(p);n--;){fn(k++,value)}
    }
   }
   let t=0;runs(one(table,'stts'),(_,delta)=>{times.push(t);t+=delta});
   const offsets=one(table,'ctts');if(offsets)runs(offsets,(k,v)=>times[k]+=v);
   times.sort((a,b)=>a-b);const zero=times[0];
   if(times.length&&scale)return times.map(v=>(v-zero)/scale)
  }break
 }throw Error('No timing table')
}
const demo='urban.mp4';const $=id=>document.getElementById(id),v=$('video'),rawCanvas=$('raw'),enh=$('grade'),ctx=rawCanvas.getContext('2d'),state={};
const message=s=>$('status').textContent=s;
let engine;
try{engine=createRenderer(enh,state)}catch(e){message(e.message);throw e}
engine.setSource(rawCanvas);

let frames=[],idx=0,book=[],url='',generation=0,pending=true,sourceName='',key='',kind='',stream=null,queue=[],photo=null,zoom=1,paired=false,rec=null,active='auto',lastFrame=-1,frameCount=0,since=0;
const preset=$('preset'),sheet=$('sheet'),defaults={flat:0,mono:0,cartoon:0,steps:6,ink:.8,blur:.55,glare:.24,colour:1};
const modes=engine.presets;
for(const m in modes)modes[m]={...defaults,...modes[m]};
Object.assign(modes.dense,{glare:.86,localFog:true});
Object.assign(modes.night,{flat:.28,glare:.85});
Object.assign(modes.lane,{mono:.65,edges:.92});
modes.mono={...modes.light,mono:1};
modes.art={...modes.light,cartoon:1,steps:6,ink:.95,blur:.8,colour:1.15};
const groups=[
 [['veil','Haze removal',0,1],['contrast','Contrast limit',1,6],['flat','Brightness balance',0,1],['exposure','Exposure',.5,2],['gamma','Gamma',.45,1.6],['glare','Glare control',0,1]],
 [['history','Temporal denoise',0,.8],['smoothing','Spatial denoise',0,1],['edges','Edge highlight',0,1],['colour','Colour intensity',0,1.6],['mono','Monochrome',0,1]],
 [['cartoon','Illustration',0,1,1],['steps','Tone levels',2,16,1],['ink','Outline strength',0,1],['blur','Illustration smoothing',0,1]]];
let saved=[];
try{saved=JSON.parse(localStorage.getItem('raah04:presets')||'[]')}catch{}
function menu(){
 for(const o of [...preset.options])if(o.value.startsWith('user-'))o.remove();
 saved.forEach((b,i)=>preset.add(new Option(b.name,'user-'+i)))
}
menu();
function configure(m,values){
 active=m;state.auto=m==='auto';state.mode=m;
 state.p={...(values||modes[m]||saved[+m.slice(5)]?.p||modes.light)};
 preset.value=m;engine.resetHistory()
}
function current(){return state.auto?modes[state.effective]||modes.off:state.p}
function nameMode(){return state.auto?'Auto · '+(Array.from(preset.options).find(o=>o.value===state.effective)?.text||'Original'):preset.selectedOptions[0]?.text||'Custom'}
function use(m,values){configure(m,values);if(!pending)paint(true)}
preset.onchange=()=>use(preset.value);
function panel(id,title){
 if(kind==='video'&&id!=='tools')v.pause();
 $('sheetTitle').textContent=title;
 for(const n of ['tools','exports','guide','cases','inbox','demos'])$(n).hidden=n!==id;
 if(!sheet.open)sheet.showModal()
}
$('dismiss').onclick=()=>sheet.close();
$('help').onclick=()=>panel('guide','Using Raah');
let initial,tab=0,selected;
function controls(k){
 tab=k;$('sliders').replaceChildren();
 [...$('tabs').children].forEach((b,i)=>{b.setAttribute('aria-pressed',i===k);b.onclick=()=>controls(i)});
 for(const [key,label,min,max,step=.01] of groups[k]){
  const row=document.createElement('label'),input=document.createElement('input'),read=document.createElement('output');
  input.type='range';Object.assign(input,{min,max,step,value:initial.edit[key]});
  input.setAttribute('aria-label',label);read.value=(+input.value).toFixed(step===1?0:2);
  row.append(label,read,input);$('sliders').append(row);
  input.oninput=()=>{
   initial.edit[key]=+input.value;read.value=(+input.value).toFixed(step===1?0:2);
   if(k===2&&key!=='cartoon'){initial.edit.cartoon=1;$('sliders').querySelector('input').value=1;$('sliders').querySelector('output').value='1'}
   use('manual',initial.edit);
   $('feedback').textContent=key==='history'?'Denoising applies during playback or live capture.':'Custom settings applied'
  }
 }
}
$('tune').onclick=()=>{
 initial={mode:active,edit:{...current()},p:{...current()}};selected=active.startsWith('user-')?+active.slice(5):-1;
 $('nickname').value=saved[selected]?.name||'';$('remove').hidden=selected<0;$('feedback').textContent='';controls(0);panel('tools','Fine-tune')
};
$('reset').onclick=()=>{initial.edit={...initial.p};use(initial.mode,initial.p);controls(tab);$('feedback').textContent='Restored starting values'};
function writePresets(){
 try{localStorage.setItem('raah04:presets',JSON.stringify(saved));menu();return true}catch{$('feedback').textContent='Storage unavailable';return false}
}
$('store').onclick=()=>{
 const name=$('nickname').value.trim();if(!name){$('feedback').textContent='Name your preset first';return}
 const i=saved.findIndex(b=>b.name===name);
 if(i!==-1&&i!==selected){$('feedback').textContent='Choose a unique name';return}
 const j=i<0?saved.length:i;saved[j]={name,p:{...initial.edit},version:'0.4'};
 if(writePresets()){use('user-'+j);sheet.close();message('Preset saved on this device')}
};
$('remove').onclick=()=>{saved.splice(selected,1);if(writePresets()){use('auto');sheet.close()}};
const cases=[
 ['Fleet review','night','Inspect a dark vehicle against headlight glare.'],
 ['Camera benchmark','auto','Compare detail, highlight clipping and colour across clips.'],
 ['Site security','night','Check entrances and shadows in recorded CCTV.'],
 ['Traffic review','lane','Inspect markings and boundaries on recorded road footage.'],
 ['Claims review','off','Preserve the original. Label any enhanced comparison.'],
 ['Media & archives','light','Review contrast and colour before saving a still.'],
 ['Port review','dense','Compare outlines in recorded harbour footage.'],
 ['Ground training','light','Review recorded airfield scenes only. Never use for flight.']];
let scenario=0;
cases.forEach(([title,mode,desc],i)=>{
 const b=document.createElement('button'),s=document.createElement('small');b.append(title,s);s.textContent=desc;
 b.onclick=()=>{scenario=i;$('case').textContent=title;use(mode);sheet.close();message(desc)};$('cases').append(b)
});
$('case').onclick=()=>panel('cases','Review workflow');
const pad=n=>String(n).padStart(2,'0');
function stamp(i){
 const ms=Math.round((frames[i]||0)*1000);
 return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0')
}
function paint(reset=false){
 if(!kind||(!photo&&(v.readyState<2||v.seeking)))return;
 if(reset)engine.resetHistory();
 if(sharing&&portrait){
 const [w,h]=tabSize();ctx.drawImage(v,(v.videoWidth-w)/2,(v.videoHeight-h)/2,w,h,0,0,rawCanvas.width,rawCanvas.height);
 }else ctx.drawImage(photo||v,0,0,rawCanvas.width,rawCanvas.height);
 if(reset||frameCount%12===0)$('ambient').getContext('2d').drawImage(rawCanvas,0,0,56,56);
 engine.render();pending=false;
 if($('modes').dataset.name!==active){highlight();$('modes').dataset.name=active}
 $('cursor').style.left=(100*idx/Math.max(1,frames.length-1))+'%';
 if($('after').textContent!==nameMode())$('after').textContent=nameMode();
 if(kind==='video'){
 $('clock').textContent=stamp(idx);$('position').textContent='Frame '+(idx+1)+' / '+frames.length;
 $('seek').value=idx;$('seek').style.setProperty('--at',100*idx/Math.max(1,frames.length-1)+'%')
 }
 if(!reset){
  frameCount++;const now=performance.now();
  if(now-since>=1000){$('fps').textContent=Math.round(frameCount*1000/(now-since))+' fps';frameCount=0;since=now}
 }
 if(rec)drawMovie()
}
function find(t){
 let a=0,b=frames.length;
 while(a+1<b){let m=(a+b)>>1;if(frames[m]<=t+.00001)a=m;else b=m}return a
}
function jump(j){
 if(kind!=='video'||rec)return;
 v.pause();idx=Math.max(0,Math.min(frames.length-1,j));pending=true;
 const end=frames[idx+1]??v.duration;
 v.currentTime=frames[idx]+Math.min(.005,(end-frames[idx])/3)
}
v.onseeked=()=>{if(kind==='video')paint(true)};
function tick(){
 requestAnimationFrame(tick);
 if(!v.paused&&!v.seeking&&kind&&kind!=='photo'&&v.readyState>=2){
 const n=kind==='live'?v.currentTime:find(v.currentTime);
 if(n===lastFrame)return;lastFrame=n;if(kind==='video')idx=n;paint()
 }
}
tick();
v.onpause=()=>{$('play').innerHTML=icon('play');$('fps').textContent=''};
v.onended=()=>{if(kind==='video'){idx=frames.length-1;paint();finish()}};
v.onplay=()=>{since=performance.now();frameCount=0;$('play').innerHTML=icon('pause')};
$('play').onclick=()=>{if(kind!=='video'||pending||rec)return;if(v.paused){if(idx===frames.length-1)v.currentTime=0;v.play().catch(()=>message('Playback unavailable'))}else v.pause()};
$('prev').onclick=()=>jump(idx-1);$('next').onclick=()=>jump(idx+1);
$('seek').oninput=e=>jump(+e.target.value);
function split(){
 setZoom();const x=$('wipe').value+'%';$('divider').style.left=x
}
function list(){
 $('ticks').replaceChildren();const area=$('marks');area.replaceChildren();$('count').textContent=book.length;
 if(!book.length)area.textContent='Bookmark a video frame to return to it with the same settings.';
 for(const b of book){
  const tick=document.createElement('em');tick.style.left=100*b.i/Math.max(1,frames.length-1)+'%';$('ticks').append(tick);
  const row=document.createElement('div'),go=document.createElement('button'),del=document.createElement('button');
  row.className='row';go.textContent=stamp(b.i)+'  '+b.label;go.title=go.textContent;
  go.onclick=()=>{configure(b.mode,b.p);scenario=b.scenario||0;$('case').textContent=cases[scenario][0];jump(b.i);$('note').value=b.label};
  del.textContent='×';del.setAttribute('aria-label','Remove '+stamp(b.i));del.onclick=()=>{book=book.filter(x=>x!==b);persist()};
  row.append(go,del);area.append(row)
 }
}
function persist(){
 list();try{localStorage.setItem(key,JSON.stringify(book));message('Bookmark list saved locally')}catch{message('Session bookmarks only')}
}
$('add').onclick=()=>{
 // jump() sets the target frame before the decoder finishes seeking.
 if(kind!=='video'||rec||!key||frames[idx]==null)return;
 v.pause();const label=$('note').value.trim()||'Frame '+(idx+1);
 book=book.filter(b=>b.i!==idx);book.push({i:idx,label,mode:active.startsWith('user-')?'manual':active,p:{...current()},scenario});book.sort((a,b)=>a.i-b.i);
 $('note').value='';persist();$('close').click()
};
$('note').onkeydown=e=>{if(e.key==='Enter')$('add').click()};
document.onkeydown=e=>{
 if(sheet.open||document.querySelector('main').inert||rec||/INPUT|SELECT/.test(e.target.tagName)||e.ctrlKey||e.altKey||e.metaKey)return;
 const action={ArrowLeft:'prev',ArrowRight:'next',b:'add',B:'add'}[e.key];if(action){e.preventDefault();$(action).click()}
};

function clear(){
 resetTab();
 generation++;kind='';reel();pending=true;lastFrame=-1;
 if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;
 v.onloadeddata=v.onerror=null;v.pause();v.srcObject=null;v.removeAttribute('src');v.load();
 if(url)URL.revokeObjectURL(url);url='';photo=null;frames=[];book=[];idx=0;list();
 $('note').value='';$('info').textContent=$('fps').textContent=$('position').textContent='';
 $('camera').classList.remove('live');$('camera').setAttribute('aria-label','Start camera');
 document.body.dataset.kind='loading';$('screen').style.visibility='hidden';
 $('ambient').getContext('2d').clearRect(0,0,56,56);
 $('close').click();zoom=1;setZoom();return generation
}
function start(t,w,h,mode){
 kind=t;document.body.dataset.kind=t;
 const s=Math.min(1,1280/Math.max(w,h));rawCanvas.width=Math.max(1,Math.round(w*s));rawCanvas.height=Math.max(1,Math.round(h*s));
 $('info').textContent=w+' × '+h;$('screen').style.visibility='visible';
 configure(mode);fit();setZoom();if(t==="video")jump(0);else paint(true);reel();$('nameplate').textContent=sourceName
}
async function loadClip(file,sample){
 const id=clear();
 const item=file?null:demos.find(x=>x[1]===(sample?.path||demo));
 $('origin').hidden=!item;
 if(item){$('origin').href=item[6];$('origin').textContent='Source ↗';$('origin').title=item[5]}
 $('scenes').hidden=!!file;
 if(item)document.querySelectorAll('#scenes button').forEach((b,i)=>b.setAttribute('aria-pressed',demos[i]===item));
 sourceName=sample?.title||file?.name||'Indian highway · Night';$('nameplate').textContent=sourceName;message('Opening…');
 try{
 const blob=file||await (await fetch(sample?.path||demo)).blob();if(id!==generation)return;
 url=URL.createObjectURL(blob);
 if(blob.type.startsWith('image/')||/\.(png|jpe?g|webp|avif|heic)$/i.test(sourceName)){
  const img=new Image();img.src=url;await img.decode();if(generation!==id)return;photo=img;
  start('photo',img.naturalWidth,img.naturalHeight,sample?.mode||'auto');message(sample?.tip||'Photo · Processed locally');return
 }
 const times=await timestamps(blob);if(id!==generation)return;
 v.onerror=()=>{if(id===generation)message('Cannot decode. Try an H.264 MP4.')};
 v.onloadeddata=()=>{
  if(id!==generation)return;
  if(!isFinite(v.duration)||times.at(-1)>=v.duration||v.duration-times.at(-1)>Math.max(.5,3*v.duration/times.length)){message('Unsupported edit. Try an untrimmed MP4.');return}
  frames=times;idx=0;$('seek').max=frames.length-1;$('end').textContent=stamp(frames.length-1);
  key=['raah04',sourceName,blob.size,file?.lastModified||0,frames.length].join('|');
  try{book=JSON.parse(localStorage.getItem(key)||'[]').filter(b=>frames[b.i]!=null&&b.p)}catch{book=[]}
  list();start('video',v.videoWidth,v.videoHeight,sample?.mode||(file?'night':'night'));message(sample?.tip||(file?'Local video · No upload':'Swipe across the taxi and flyover · India'))
 };
 v.src=url
 }catch{if(id===generation)message('Use a supported photo or standard H.264 MP4 with a timing table.')}
}
$('openFile').onclick=()=>$('file').click();
$('file').onchange=e=>{
 const files=Array.from(e.target.files);if(!files.length)return;
 queue=files;e.target.value='';$('queue').hidden=files.length<2;$('queue').textContent='Files · '+files.length;
 $('inbox').replaceChildren();files.forEach((f,i)=>{const b=document.createElement('button');b.textContent=(i+1)+'  '+f.name;b.onclick=()=>{sheet.close();loadClip(f)};$('inbox').append(b)});
 loadClip(files[0])
};
$('queue').onclick=()=>panel('inbox','Local files');
$('sample').onclick=()=>loadClip();
$('camera').onclick=async()=>{
 if(!sharing&&(stream||$('camera').classList.contains('live'))){loadClip();return}
 const id=clear();$('origin').hidden=$('scenes').hidden=true;$('camera').classList.add('live');$('camera').setAttribute('aria-label','Stop camera');
 $('nameplate').textContent='Camera';message('Allow camera access · कैमरा अनुमति दें');
 try{
 const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
 if(id!==generation){media.getTracks().forEach(t=>t.stop());return}
 stream=media;v.srcObject=stream;await v.play();if(id!==generation)return;
 sourceName='Live camera';start('live',v.videoWidth,v.videoHeight,'auto');message('Stationary or passenger use only · Tap camera to stop');
 media.getVideoTracks()[0].onended=()=>{if(generation===id){finish();loadClip()}}
 }catch{if(id===generation){clear();message('Camera unavailable. Check permission or open a file.')}}
};
v.onresize=()=>{if(sharing){resizeTab();return}if(kind==='live'&&v.videoWidth&&v.videoHeight&&!rec){const old={...state.p};start('live',v.videoWidth,v.videoHeight,active);state.p=old}};
function stopLive(){if(sharing){stopTab();return}if(rec)finish();if(stream||$('camera').classList.contains('live')){clear();$('nameplate').textContent='Camera stopped';message('Tap camera to restart')}}
window.addEventListener('pagehide',stopLive);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!sharing)stopLive()});
function setZoom(){
 for(const c of [rawCanvas,enh]){c.style.transform='scale('+zoom+')';c.style.transformOrigin='center';c.style.clipPath=paired?(document.body.classList.contains('stack')?'inset('+(50-50/zoom)+'% 0)':'inset(0 '+(50-50/zoom)+'%)'):c===enh?'inset(0 0 0 '+(50+(+$('wipe').value-50)/zoom)+'%)':'none'}
 $('zoom').textContent=zoom+'×'
}
$('zoom').onclick=()=>{zoom=zoom===1?1.5:zoom===1.5?2:zoom===2?3:1;setZoom()};
function expandView(){
 const on=document.body.classList.toggle('focus');
 if(on)document.documentElement.requestFullscreen?.().catch(()=>{});
 else if(document.fullscreenElement)document.exitFullscreen()
}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)document.body.classList.remove('focus')});
const downloads=[];
function download(blob,name){
 if(!blob){message('Export failed. Try a smaller clip.');return}
 const a=document.createElement('a');a.download='Raah-04-'+name;a.href=URL.createObjectURL(blob);a.textContent='Save '+name;downloads.push(a.href);
 if(downloads.length>6)URL.revokeObjectURL(downloads.shift());
 $('status').replaceChildren(a);a.click();document.body.classList.remove('focus')
}
function drawPair(out,w,h,tag){
 const c=out.getContext('2d'),t=Math.max(16,Math.round(w*.024));
 c.fillStyle='#0c3a34';c.fillRect(0,0,out.width,out.height);
 c.font='bold '+t+'px sans-serif';c.fillStyle='white';
 c.fillText('ORIGINAL',14,30);c.fillText('RAAH  /  '+nameMode(),w+14,30,w-28);
 c.drawImage(rawCanvas,0,44,w,h);c.drawImage(enh,w,44,w,h);
 c.font='bold 18px sans-serif';c.fillText(tag,14,h+73,2*w-135);
 c.font='15px sans-serif';c.fillText('Raah · AppD AI · Enhanced footage for review only',14,h+100,2*w-120);
 if(logo.naturalWidth)c.drawImage(logo,2*w-101,h+49,90,59)
}
const frameTag=()=>['Raah v0.4',cases[scenario][0],sourceName,kind==='video'?stamp(idx)+'  /  #'+(idx+1):new Date().toISOString(),book.find(b=>b.i===idx)?.label].filter(Boolean).join('  ·  ');
function dimensions(limit){
 const w=Math.min(limit,Math.max(600,rawCanvas.width)),h=Math.round(w*rawCanvas.height/rawCanvas.width/2)*2;
 return [w,h]
}
const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
$('save').onclick=()=>{if(sharing)return;
 if(pending||!kind){message('Open media first');return}
 $('movie').hidden=kind==='photo';$('desc').textContent=frameTag();
 $('hint').textContent=kind==='photo'?'PNG exports use the full processed frame.':'Video starts here. Keep the tab open. Up to 60 seconds, silent, at device speed.';
 panel('exports','Export')
};
$('png').onclick=()=>{
 sheet.close();const [w,h]=dimensions(1280),out=makeCanvas(w*2,h+162);drawPair(out,w,h,frameTag());
 const c=out.getContext('2d');c.fillStyle='white';c.font='14px sans-serif';
 const settings=Object.entries(current()).map(([k,n])=>k+' '+n);
 [settings.slice(0,8),settings.slice(8)].forEach((a,i)=>c.fillText(a.join('  ·  '),14,h+128+21*i,w*2-30));
 out.toBlob(b=>download(b,'comparison-'+(idx+1)+'.png'))
};
$('still').onclick=()=>{
 sheet.close();const w=enh.width,h=enh.height,out=makeCanvas(w,h+92),c=out.getContext('2d');
 c.drawImage(enh,0,0);c.fillStyle='#0c3a34';c.fillRect(0,h,w,92);c.fillStyle='white';c.font='bold 16px sans-serif';c.fillText('Raah 0.4 · '+nameMode(),10,h+24,w-100);c.font='13px sans-serif';c.fillText('Raah · AppD AI · Enhanced footage for review only',10,h+48,w-100);c.fillText('Compare with the original · raah.appd.ai',10,h+72,w-100);
 if(logo.naturalWidth)c.drawImage(logo,w-90,h+14,82,54);
 out.toBlob(b=>download(b,'enhanced.png'))
};
let movieCanvas,recTimer;
function drawMovie(){drawPair(movieCanvas,movieCanvas.width/2,movieCanvas.height-112,frameTag())}
function busy(on){
 document.querySelector('main').inert=on;document.querySelector('header').inert=on;$('finish').hidden=!on
}
function finish(){
 if(!rec)return;clearTimeout(recTimer);const r=rec;rec=null;if(r.state!=='inactive')r.stop();if(kind==='video')v.pause();busy(false)
}
$('finish').onclick=finish;
$('movie').onclick=async()=>{
 sheet.close();
 let media;
 try{
 const mime=['video/mp4;codecs=avc1.42E01E','video/webm;codecs=vp8','video/mp4','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
 if(!mime)throw Error();
 let [w,h]=dimensions(640);w=Math.ceil(w/2)*2;movieCanvas=makeCanvas(2*w,h+112);drawMovie();media=movieCanvas.captureStream(30);
 const chunks=[],r=new MediaRecorder(media,{mimeType:mime,videoBitsPerSecond:5200000});
 r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 r.onstop=()=>{media.getTracks().forEach(t=>t.stop());if(chunks.length)download(new Blob(chunks,{type:mime.split(';')[0]}),'comparison.'+(mime.includes('mp4')?'mp4':'webm'));else message('No video recorded')};
 r.onerror=()=>{finish();message('Recording failed on this device')};
 r.start(1000);rec=r;busy(true);drawMovie();recTimer=setTimeout(finish,60000);
 if(kind==='video'){if(v.ended||idx===frames.length-1)v.currentTime=0;await v.play()}
 }catch{finish();media?.getTracks().forEach(t=>t.stop());message('Video recording unavailable. Try Chrome or save a PNG.')}
};

const samples=[];
function sampleReview(){
 if(pending||!kind)return;
 if(kind==='video')v.pause();
 const out=makeCanvas(1200,444),c=out.getContext('2d');
 drawPair(out,600,332,frameTag());
 // Keep the original aspect ratio for portrait and wide clips.
 c.fillStyle='#eaf0f8';c.fillRect(0,44,1200,332);
 let k=Math.min(600/rawCanvas.width,332/rawCanvas.height),w=k*rawCanvas.width,h=k*rawCanvas.height;
 [rawCanvas,enh].forEach((img,i)=>c.drawImage(img,i*600+(600-w)/2,44+(332-h)/2,w,h));
 const mini=makeCanvas(96,54),m=mini.getContext('2d',{willReadFrequently:true});
 function metrics(img){
  m.drawImage(img,0,0,96,54);const data=m.getImageData(0,0,96,54).data;
  let high=0,low=0,colour=0;
  for(let i=0;i<data.length;i+=4){
   const a=Math.max(data[i],data[i+1],data[i+2]),b=Math.min(data[i],data[i+1],data[i+2]);
   if(a>=252)high++;if(a<=4)low++;colour+=a-b
  }
  return {brightPercent:+(100*high/5184).toFixed(2),darkPercent:+(100*low/5184).toFixed(2),meanChannelSpread:+(colour/5184).toFixed(1)}
 }
 const entry={label:frameTag(),version:'0.4',source:sourceName,seconds:frames[idx]??null,workflow:cases[scenario][0],mode:nameMode(),settings:{...current()},original:metrics(rawCanvas),enhanced:metrics(enh),verdict:$('verdict').value};
 samples.push({out,entry});$('log').textContent='Add to report · '+samples.length;
 $('report').disabled=$('json').disabled=false;$('log').disabled=samples.length>=8;
 $('hint').textContent='Near-white pixels (sampled) '+entry.original.brightPercent+'% → '+entry.enhanced.brightPercent+'%. '+samples.length+' of 8 frames in this session.'
}
$('log').onclick=sampleReview;
$('report').onclick=()=>{
 const out=makeCanvas(1200,samples.length*500),c=out.getContext('2d');
 samples.forEach(({out:img,entry:e},i)=>{
 const y=i*500;c.drawImage(img,0,y);c.fillStyle='#e4edff';c.fillRect(0,y+444,1200,56);c.font='bold 19px sans-serif';c.fillStyle='#193579';
 c.fillText(e.verdict+'   /   Sampled near-white pixels   '+e.original.brightPercent+'% → '+e.enhanced.brightPercent+'%   /   Near-black   '+e.original.darkPercent+'% → '+e.enhanced.darkPercent+'%',16,y+478)
 });
 sheet.close();out.toBlob(b=>download(b,'review-sheet.png'))
};
$('json').onclick=()=>{sheet.close();download(new Blob([JSON.stringify({notice:'Raah · AppD AI · Enhanced footage for review only',measurements:'96x54 samples. Maximum channel >=252 or <=4. Descriptive, not an accuracy score.',frames:samples.map(s=>s.entry)},null,2)],{type:'application/json'}),'settings.json')};
$('clearReport').onclick=()=>{samples.length=0;$('log').disabled=false;$('log').textContent='Add to report';$('report').disabled=$('json').disabled=true;$('hint').textContent='Report cleared'};



const demos=[["Traffic in heavy fog", "v36480475.mp4", "near", 0, "Follow the second car and the broken lane markings.", "Pexels \u00b7 36480475", "https://www.pexels.com/video/cars-driving-through-heavy-fog-on-highway-36480475/"], ["Night through glass", "v35165834.mp4", "night", 0, "Check the road edge between wiper passes.", "Pexels \u00b7 35165834", "https://www.pexels.com/video/driving-through-dense-night-fog-on-empty-road-35165834/"], ["Faint headlights", "p25460817.jpg", "dense", 3, "Look for the car body behind the lights.", "Pexels \u00b7 25460817", "https://www.pexels.com/photo/car-on-road-in-fog-25460817/"], ["Pedestrians at night", "p11259505.jpg", "night", 3, "Compare the walkers against the headlight glare.", "Pexels \u00b7 11259505", "https://www.pexels.com/photo/a-car-behind-people-walking-on-the-road-11259505/"], ["Highway in mist", "v34649177.mp4", "dense", 0, "Compare the far vehicle with the guardrail.", "Pexels \u00b7 34649177", "https://www.pexels.com/video/foggy-highway-journey-with-sparse-traffic-34649177/"], ["Oncoming traffic", "p15295134.jpg", "dense", 3, "Check the bend and approaching cars.", "Pexels \u00b7 15295134", "https://www.pexels.com/photo/driving-on-fog-covered-road-15295134/"], ["Following distance", "p17606290.jpg", "dense", 3, "Compare the vehicles beyond the nearest car.", "Pexels \u00b7 17606290", "https://www.pexels.com/photo/cars-on-a-highway-in-dense-fog-17606290/"], ["Unlit road", "p15882292.jpg", "night", 3, "Inspect the tree line beside the headlights.", "Pexels \u00b7 15882292", "https://www.pexels.com/photo/headlights-on-road-in-fog-at-night-15882292/"],
 ['Indian highway · Night','urban.mp4','night',0,'Swipe across the taxi and flyover. Look for glare.','md Jahangir alam · Pexels','https://www.pexels.com/video/foggy-urban-night-traffic-on-indian-highway-35196607/'],
 ['Delhi · 27 Dec 2010','delhi.jpg','dense',3,'Compare the cyclist, wheels and far guardrail.','MoEFCC, Government of India via PIB · GODL India','https://commons.wikimedia.org/wiki/File:Cold_wave_and_dense_fog_disturbed_the_routine_life_in_Delhi_on_December_27,_2010._Picture_shows_traffic_out_of_the_gear_under_the_visibility_almost_nil.jpg'],
 ['Village road · India','village.mp4','dense',3,'Watch the rider emerge from the haze.','Subham Das · Pexels','https://www.pexels.com/video/foggy-village-road-with-motorcyclist-in-india-35644820/'],
 ['Fog highway','fog-highway.mp4','dense',0,'Compare the far trucks with the foreground traffic.','Orhan Pergel','https://www.pexels.com/video/a-highway-with-cars-driving-on-it-in-the-fog-19107642/'],
 ['Night traffic','night.mp4','night',1,'Look for bodywork in the shadows beside bright tail lights.','Meenakshi Vinay Rai','https://www.pexels.com/video/night-traffic-5258413/'],
 ['Hillside bend','road.jpg','lane',3,'Check the guardrail and tree edges. Switch to Light fog to compare colour.','Deshna Subramanian · CC0','https://commons.wikimedia.org/wiki/File:Foggy_road_with_Greenery.jpg']
];
$('sample').textContent='Demos';
$('sample').onclick=()=>panel('demos','Scene library');
demos.forEach(([title,path,mode,workflow,tip,by,link],i)=>{
 const row=document.createElement('div'),b=document.createElement('button'),img=new Image(),a=document.createElement('a'),text=document.createElement('span'),detail=document.createElement('small');
 img.src=["t36480475.jpg", "t35165834.jpg", "p25460817.jpg", "p11259505.jpg", "t34649177.jpg", "p15295134.jpg", "p17606290.jpg", "p15882292.jpg",'flyover.jpg','delhi.jpg','rider.jpg','thumb0.jpg','thumb1.jpg','thumb2.jpg'][i];img.alt='';const tag=document.createElement('em');tag.textContent=(path.endsWith('.mp4')?'VIDEO':'PHOTO')+'  /  '+({dense:'DENSE FOG',night:'LOW LIGHT',lane:'EDGES'}[mode]||mode);text.append(tag,title,detail);detail.textContent=tip;b.append(img,text);
 a.href=link;a.target='_blank';a.rel='noopener';a.textContent=by+(i===11||i===12?' · Pexels · trimmed, silent':'')+' ↗';
 row.dataset.type=path.endsWith('.mp4')?'Video':'Photo';row.dataset.india=[8,9,10].includes(i);img.loading='lazy';row.append(b,a);$('demos').append(row);
 b.onclick=async()=>{
 sheet.close();$('wipe').value=50;paired=false;view();scenario=workflow;$('case').textContent=cases[scenario][0];
 await loadClip(null,{title,path,mode,tip})
 }
});


$('refFog').onclick=()=>$('demos').children[0].querySelector('button').click();
$('refNight').onclick=()=>$('demos').children[1].querySelector('button').click();

Array.from($('scenes').children).forEach((b,i)=>b.onclick=()=>$('demos').children[i].querySelector('button').click());
$('demos').insertAdjacentHTML('beforeend','<p class="credit">Delhi image © Ministry of Environment, Forest and Climate Change, Government of India, via PIB 32747. Resized for comparison under <a target="_blank" rel="noopener" href="https://www.data.gov.in/government-open-data-license-india">GODL India</a>. Processing by AppD AI. Video samples are silent excerpts. Processing can amplify noise and cannot reveal hidden objects.</p><p class="credit"><b>Why visibility matters</b><br><a href="https://indianexpress.com/article/cities/delhi/dense-fog-dozen-vehicles-collide-yamuna-expressway-greater-noida-9084414/" target="_blank" rel="noopener">Yamuna Expressway pile-up · The Indian Express ↗</a><br>Separate reporting. The samples above do not depict this collision. For footage review only.</p>');

const library=$('demos'), filters=document.createElement('nav'), examples=document.createElement('article');
filters.id='filters';examples.id='references';examples.hidden=true;
examples.innerHTML='<p>Protected video can appear blank. Playback controls stay in the source tab.</p>';
for(const [id,title,author] of [["4iqvyaBwQoc", "How To Drive Cars in Foggy Weather ?", "MRD Cars"], ["TzXgJiC-r-g", "Dense Fog Engulfs Udhampur As Cold Wave Conditions Grip Jammu & Kashmir", "India Today"], ["AVxZdwj3tbM", "Driving in Fog with Zero Visibility !!!", "HASANASTIC"], ["Z3c2bN6plHc", "Heavy Fog at Golden Temple Amritsar \ud83c\udf2b\ufe0f | Beautiful Amritvela Darshan \ud83d\ude4f |  #solutionsamritsarvlogs", "Solutions Amritsar Vlogs  "], ["7KzhVOWHAGQ", "Driving in dense fog: how far can you actually see? #shorts", "ShelfNova USA"], ["uSIebJj8FsI", "Zero Visibility! \ud83c\udf2b\ufe0f Heavy Fog Driving Experience \ud83d\ude97 | Dangerous Road Conditions #viral", "TheBhushanSharma"], ["bXAHfgicIQw", "Dense Fog Engulfs Prayagraj, Visibility Drops In Early Morning Hours", "India Today"], ["pREi3UocWrA", "Delhi fog \u00b7 Visibility below 50 metres", "YouTube"]]){
 const a=document.createElement('a'),name=document.createElement('strong'),desc=document.createElement('small');
 a.href='https://www.youtube.com/shorts/'+id;a.target='_blank';a.rel='noopener noreferrer';
 name.textContent=title.split('|')[0].split('#')[0];desc.textContent=author+'  ↗';a.append(name,desc);examples.append(a)
}
library.append(filters,examples);
const cards=Array.from(library.querySelectorAll(':scope > div'));
for(const label of ['All','India','Video','Photo','YouTube']){
 const el=document.createElement('button');el.textContent=label;filters.append(el);
 el.setAttribute('aria-pressed',label==='All');
 el.onclick=()=>{
  for(const tab of filters.children)tab.setAttribute('aria-pressed',tab===el);
  cards.forEach(card=>card.hidden=!(label==='All'||card.dataset.type===label||label==='India'&&card.dataset.india==='true'));
  examples.hidden=label!=='YouTube';sheet.scrollTop=0;
 }
}

// Display capture is opt-in and view-only. It never reads the source page.
let sharing=false, choosing=false, portrait=false;
const shareBar=document.createElement('div');
shareBar.id='shareBar';shareBar.hidden=true;
shareBar.innerHTML='<strong>● Live tab</strong><button id="cropTab" aria-pressed="false">9:16 crop</button><button id="endTab">Stop sharing</button>';
$('scenes').after(shareBar);
const shareBox=document.createElement('div');
shareBox.id='shareBox';
const supported=!!navigator.mediaDevices?.getDisplayMedia;
shareBox.innerHTML='<strong>Live comparison</strong><p id="tabHelp" role="status"></p><button id="pickTab">Share tab</button>';
examples.prepend(shareBox);
const instructions='Open a Short below. Return here, tap Share tab and select the playing tab. Only share content you can use. No audio, upload or recording.';
$('tabHelp').textContent=supported?instructions:'Tab sharing is unavailable here. Try desktop Chrome or Edge, or open a local video you have permission to use.';
if(!supported)$('pickTab').textContent='Open local video';
for(const a of examples.querySelectorAll('a')){
 const title=a.querySelector('strong').textContent;
 a.querySelector('small').textContent+='  ·  Open Short';
 a.onclick=()=>{
  if(supported)$('tabHelp').textContent='Playing “'+title.trim()+'”? Select its tab in the browser picker. Raah will show only the tab you select.';
  a.scrollIntoView({block:'nearest'});
  sheet.scrollTop=0;library.scrollTop=0;shareBox.scrollIntoView({block:'nearest'});
 }
}
function resetTab(){
 sharing=false;portrait=false;shareBar.hidden=true;$('save').hidden=false;
 $('cropTab').setAttribute('aria-pressed','false');
}
function stopTab(reason){
 if(!sharing)return;
 clear();$('nameplate').textContent='Sharing stopped';message(reason||'Open Library to choose another source.');
 $('scenes').hidden=false;
 document.querySelectorAll('#scenes button').forEach(b=>b.setAttribute('aria-pressed','false'));
}
function tabSize(){
 const w=v.videoWidth,h=v.videoHeight;
 return portrait?[Math.min(w,Math.round(h*9/16)),Math.min(h,Math.round(w*16/9))]:[w,h];
}
function resizeTab(){
 if(!sharing||!v.videoWidth||!v.videoHeight)return;
 const [w,h]=tabSize(),scale=Math.min(1,1280/Math.max(w,h));
 rawCanvas.width=Math.max(1,Math.round(w*scale));rawCanvas.height=Math.max(1,Math.round(h*scale));
 $('info').textContent=w+' × '+h;fit();setZoom();paint(true);
}
$('cropTab').onclick=()=>{
 portrait=!portrait;$('cropTab').setAttribute('aria-pressed',String(portrait));resizeTab()
};
$('endTab').onclick=()=>stopTab();
$('pickTab').onclick=async()=>{
 if(!supported){sheet.close();$('file').click();return}
 if(choosing||rec)return;
 choosing=true;$('pickTab').disabled=true;
 const before=generation;
 let media;
 try{
  media=await navigator.mediaDevices.getDisplayMedia({audio:false,video:{displaySurface:'browser',frameRate:{ideal:24,max:30}},selfBrowserSurface:'exclude',monitorTypeSurfaces:'exclude',surfaceSwitching:'exclude'});
  const track=media.getVideoTracks()[0];
  if(before!==generation||!sheet.open||!track||track.readyState!=='live'){media.getTracks().forEach(t=>t.stop());return}
  const surface=track.getSettings().displaySurface;
  if(surface&&surface!=='browser'){
   media.getTracks().forEach(t=>t.stop());$('tabHelp').textContent='Select a browser tab. Window and entire-screen sharing are disabled for privacy.';return
  }
  sheet.close();const id=clear();sharing=true;stream=media;
  $('origin').hidden=$('scenes').hidden=$('save').hidden=true;shareBar.hidden=false;
  $('nameplate').textContent='Connecting…';message('Waiting for shared video…');
  track.onended=()=>{if(generation===id)stopTab()};
  track.onmute=()=>{if(generation===id){$('screen').style.visibility='hidden';message('Shared video paused or unavailable.')}};
  track.onunmute=()=>{if(generation===id){$('screen').style.visibility='visible';message('Live tab · view only')}};
  v.srcObject=media;await v.play();if(id!==generation)return;
  if(track.readyState!=='live'){stopTab();return}
  sourceName='Shared tab';paired=false;$('wipe').value=50;
  start('live',v.videoWidth,v.videoHeight,'near');view();
  message('Drag to compare · Try 9:16 for centred Shorts');
 }catch(e){
  media?.getTracks().forEach(t=>t.stop());
  if(media&&stream===media)stopTab('Tab unavailable. Try another source.');
  else $('tabHelp').textContent=e.name==='NotAllowedError'?'Sharing cancelled or blocked. Choose Share tab to try again.':'Cannot share here. Try desktop Chrome or Edge.';
 }finally{choosing=false;$('pickTab').disabled=false}
};

