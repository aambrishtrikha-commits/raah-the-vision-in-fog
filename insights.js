'use strict';
const $=id=>document.getElementById(id);
const labels={facebook:'Facebook',linkedin:'LinkedIn',instagram:'Instagram',whatsapp:'WhatsApp',short:'Vaibhav’s Short'};
const keys=Object.keys(labels);
for(const k of keys) $('channel').add(new Option(labels[k],k));
let data,exportRows=[];
const iso=n=>new Date(n).toISOString().slice(0,10);
const pretty=n=>n==null?'—':n.toLocaleString('en-IN');
const ratio=(a,b)=>b?(100*a/b).toFixed(1)+'%':'—';
const sum=(rows,i)=>rows.reduce((n,r)=>n+r[i],0);
function period(){
 const n=+$('range').value;
 if(n && data){
   $('end').value=data.today;
   $('start').value=iso(Date.parse(data.today)-(n-1)*86400000);
 }
 render();
}
function grid(id,headers,rows){
 const t=document.createElement('table');
 for(const [i,row] of [headers,...rows].entries()){
   const tr=t.insertRow();
   for(const value of row){
     const cell=document.createElement(i?'td':'th');
     cell.textContent=pretty(value);tr.append(cell);
   }
 }
 $(id).replaceChildren(t);
}
function cards(id,items){
 $(id).replaceChildren(...items.map(([label,value])=>{
   const el=document.createElement('div'),b=document.createElement('strong');
   b.textContent=pretty(value);el.append(label,b);return el;
 }));
}
function render(){
 if(!data)return;
 const a=$('start').value,b=$('end').value;
 $('report').hidden=true;$('csv').disabled=true;
 if(!a||!b||a>b||b>data.today||Date.parse(b)-Date.parse(a)>365*86400000){
   $('status').textContent='Choose up to 366 days ending today or earlier.';return;
 }
 const dates=[];
 for(let d=Date.parse(b);d>=Date.parse(a);d-=86400000) dates.push(iso(d));
 const selected=$('channel').value?[$('channel').value]:keys;
 const tracked=dates.filter(d=>d>='2026-12-29');
 const count=(d,k)=>data.events?.[d]?.[k]??0;
 const rows=tracked.flatMap(d=>selected.map(k=>{
   const v=count(d,k+'_visit'),c=count(d,k+'_github_click');
   return [d,labels[k],v,c,ratio(c,v)];
 }));
 const total=rs=>{const v=sum(rs,2),c=sum(rs,3);return rs.length?[v,c,ratio(c,v)]:[null,null,null]};
 const [v,c,r]=total(rows);
 cards('metrics',[['Engaged visits',v],['GitHub clicks',c],['Conversion',r]]);
 grid('channels',['Channel','Visits','Clicks','Rate'],selected.map(k=>[labels[k],...total(rows.filter(row=>row[1]===labels[k]))]));
 const daily=tracked.map(d=>[d,...total(rows.filter(row=>row[0]===d))]);
 grid('daily',['Date','Visits','Clicks','Rate'],daily);
 $('note').textContent=(tracked.length?'Untagged GitHub clicks across the site · '+tracked.reduce((n,d)=>n+count(d,'other_github_click'),0)+' (excluded from campaign totals). ':'')+'Filter started 29 Dec 2026 UTC, a partial day. Earlier raw counts excluded.';
 $('status').textContent='Updated '+data.time+' UTC · '+(tracked.length?(data.events?'Filtered activity':'No filtered events recorded yet'):'Outside tracking coverage');
 const test=data.check;
 const latest=test?.days[Object.keys(test.days).sort().pop()];
 $('check').textContent=latest?'Installation test · '+test.updated.slice(0,16).replace('T',' ')+' UTC · Realtime snapshot including test traffic. Page views '+latest[0]+' · Session starts '+latest[1]+' · First visits '+latest[2]+' · Engagement events '+latest[3]+'. This snapshot is separate from the daily report.':'';
 const ga=data.ga;
 const gaRows=dates.filter(d=>ga?.days[d]).map(d=>[d,...ga.days[d]]);
 $('gaStatus').textContent=ga?'GA4 · '+gaRows.length+' days reported · synced '+ga.updated.slice(0,16).replace('T',' ')+' UTC. Daily active users may return on multiple days.':'Waiting for the first GA4 report. Missing days are excluded.';
 grid('ga',['Date','Active users','Sessions','Engaged','Views'],gaRows);
 const g=data.search;
 const gs=dates.filter(d=>g?.days[d]).map(d=>[d,...g.days[d]]);
 const imp=sum(gs,1),click=sum(gs,2);
 const position=imp?(gs.reduce((n,r)=>n+r[1]*r[3],0)/imp).toFixed(1):null;
 $('fresh').textContent=g?'Search Console · Pacific dates · '+gs.length+' of '+dates.length+' days available · synced '+g.updated.slice(0,16).replace('T',' ')+' UTC. * Preliminary.':'Search Console has not synced yet.';
 cards('google',[['Impressions',gs.length?imp:null],['Search clicks',gs.length?click:null],['CTR',ratio(click,imp)],['Avg. position',position]]);
 grid('search',['Date','Views','Clicks','CTR','Pos.'],gs.map(([d,i,c,p,u])=>[d+(u?'*':''),i,c,ratio(c,i),i?p.toFixed(1):null]));
 exportRows=[['Date','Time zone','Channel','Visits','GitHub clicks','Conversion','Impressions','Search clicks','CTR','Position','Preliminary'],...rows.map(([d,...r])=>[d,'UTC',...r,'','','','','']),...tracked.map(d=>[d,'UTC','Untagged (sitewide)','',count(d,'other_github_click'),'','','','','','']),...gs.map(([d,i,c,p,u])=>[d,'Pacific','Google Search','','','',i,c,ratio(c,i),i?p:'',u])];
 exportRows[0].push('Active users','Sessions','Engaged sessions','Page views');
 for(const row of exportRows.slice(1))row.push('','','','');
 for(const [d,...r] of gaRows)exportRows.push([d,'IST','GA4','','','','','','','','',...r]);
 $('report').hidden=false;$('csv').disabled=false;
}
async function refresh(){
 $('refresh').disabled=true;
 try{
   const res=await fetch('insights.php?data',{cache:'no-store'});
   if(res.status===401){location.replace('/insights.php');return}
   if(!res.ok)throw Error();
   data=await res.json();data.time=new Date().toISOString().slice(11,19);
   $('start').max=$('end').max=data.today;period();
 }catch{data=null;$('status').textContent='Counters unavailable. Refresh to retry.';$('report').hidden=true;$('csv').disabled=true}
 finally{$('refresh').disabled=false}
}
$('csv').onclick=()=>{
 const a=document.createElement('a');
 a.download='raah-'+$('start').value+'-'+$('end').value+'.csv';
 a.href=URL.createObjectURL(new Blob([exportRows.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}));
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
$('range').onchange=period;
for(const id of ['start','end'])$(id).onchange=()=>{$('range').value='0';render()};
$('channel').onchange=render;
$('refresh').onclick=refresh;
window.onpageshow=e=>{if(e.persisted)location.reload()};
window.onpagehide=()=>{$('report').hidden=true};
refresh();
fetch('https://api.github.com/repos/aambrishtrikha-commits/raah-the-vision-in-fog',{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(r=>{
 $('repo').textContent=r.stargazers_count+' stars · '+r.forks_count+' forks · '+r.subscribers_count+' watchers';
}).catch(()=>{$('repo').textContent='GitHub totals unavailable. Reload to retry.'});
