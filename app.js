const M=[
{id:'rpm',pid:'010C',name:'RPM',unit:'rpm',max:8000,c:'#f59e0b',n:2,fast:1,f:d=>(d[0]*256+d[1])/4},
{id:'spd',pid:'010D',name:'Speed',unit:'km/h',max:240,c:'#2dd4bf',fast:1,f:d=>d[0]},
{id:'thr',pid:'0111',name:'Throttle',unit:'%',max:100,c:'#60a5fa',fast:1,f:d=>d[0]*100/255},
{id:'load',pid:'0104',name:'Engine load',unit:'%',max:100,c:'#c084fc',fast:1,f:d=>d[0]*100/255},
{id:'cool',pid:'0105',name:'Coolant',unit:'°C',max:130,c:'#f87171',f:d=>d[0]-40},
{id:'iat',pid:'010F',name:'Intake air',unit:'°C',max:80,c:'#34d399',f:d=>d[0]-40},
{id:'maf',pid:'0110',name:'MAF',unit:'g/s',max:150,c:'#fbbf24',n:2,f:d=>(d[0]*256+d[1])/100},
{id:'volt',pid:'0142',name:'Battery',unit:'V',max:16,c:'#a3e635',n:2,f:d=>(d[0]*256+d[1])/1000},
{id:'fuel',pid:'012F',name:'Fuel level',unit:'%',max:100,c:'#38bdf8',f:d=>d[0]*100/255},
{id:'oil',pid:'015C',name:'Oil temp',unit:'°C',max:150,c:'#fb923c',f:d=>d[0]-40},
{id:'amb',pid:'0146',name:'Ambient temp',unit:'°C',max:60,c:'#94a3b8',f:d=>d[0]-40},
{id:'map',pid:'010B',name:'Manifold pressure',unit:'kPa',max:255,c:'#e879f9',f:d=>d[0]},
{id:'baro',pid:'0133',name:'Barometric',unit:'kPa',max:120,c:'#a78bfa',f:d=>d[0]},
{id:'tim',pid:'010E',name:'Timing advance',unit:'°',min:-20,max:64,c:'#f472b6',d:1,f:d=>d[0]/2-64},
{id:'stft',pid:'0106',name:'Short fuel trim',unit:'%',min:-25,max:25,c:'#22d3ee',d:1,f:d=>(d[0]-128)*100/128},
{id:'ltft',pid:'0107',name:'Long fuel trim',unit:'%',min:-25,max:25,c:'#67e8f9',d:1,f:d=>(d[0]-128)*100/128},
{id:'fp',pid:'010A',name:'Fuel pressure',unit:'kPa',max:765,c:'#fcd34d',f:d=>d[0]*3},
{id:'run',pid:'011F',name:'Run time',unit:'s',max:3600,c:'#cbd5e1',n:2,f:d=>d[0]*256+d[1]},
{id:'ped',pid:'0149',name:'Pedal position',unit:'%',max:100,c:'#86efac',f:d=>d[0]*100/255},
{id:'cat',pid:'013C',name:'Catalyst temp',unit:'°C',max:900,c:'#f97316',n:2,f:d=>(d[0]*256+d[1])/10-40}
];
const $=id=>document.getElementById(id);
const sel=new Set(['rpm','spd','thr']);
let cur={},live=[],rec=null,view=null,running=false,mode='',dev,wr,rx,buf='',waiter=null,demoT=null,lock=null;
const T0=performance.now();
const log=s=>{$('log').textContent=s};
function setStatus(t,on){$('stt').textContent=t;$('dot').className=on?'on':''}

// tiles
M.forEach(m=>{const d=document.createElement('div');d.className='tile'+(sel.has(m.id)?' sel':'');d.style.setProperty('--c',m.c);
 d.innerHTML='<div class="l"></div><div><span class="v">—</span><span class="u"></span></div>';
 d.querySelector('.l').textContent=m.name;d.querySelector('.u').textContent=m.unit;
 d.onclick=()=>{sel.has(m.id)?sel.delete(m.id):sel.add(m.id);d.classList.toggle('sel');draw()};
 m.el=d;m.ve=d.querySelector('.v');$('tiles').appendChild(d)});
const fmt=(m,v)=>v==null?'—':(m.id==='volt'||m.id==='maf')?v.toFixed(1):Math.round(v);

// assignable tiles: each box can show any parameter, saved on this phone
const byId=Object.fromEntries(M.map(m=>[m.id,m]));
let slots=M.slice(0,8).map(m=>m.id);
try{const s=JSON.parse(localStorage.getItem('obd_slots')||'[]');if(Array.isArray(s)&&s.length===8&&s.every(i=>byId[i]))slots=s}catch(e){}
const saveSlots=()=>{try{localStorage.setItem('obd_slots',JSON.stringify(slots))}catch(e){}};
const active=()=>new Set(['rpm','spd',...slots]);
const fv=(m,v)=>v==null?'—':m.d!=null?v.toFixed(m.d):(m.id==='volt'||m.id==='maf')?v.toFixed(1):Math.round(v);
const opts=M.map(m=>'<option value="'+m.id+'">'+m.name+'</option>').join('');
let slotEls=[];
function paint(i){const d=slotEls[i],m=byId[slots[i]];d.style.setProperty('--c',m.c);d.classList.toggle('sel',sel.has(m.id));d.querySelector('select').value=m.id;d.querySelector('.u').textContent=m.unit}
const paintAll=()=>slots.forEach((_,i)=>paint(i));
function buildTiles(){const box=$('tiles');box.innerHTML='';slotEls=[];
 slots.forEach((id,i)=>{const d=document.createElement('div');d.className='tile';
  d.innerHTML='<select class="ps">'+opts+'</select><div><span class="v">—</span><span class="u"></span></div>';
  const ps=d.querySelector('select');
  ps.onclick=e=>e.stopPropagation();
  ps.onchange=()=>{const old=slots[i],nw=ps.value;slots[i]=nw;if(sel.delete(old))sel.add(nw);const m=byId[nw];m.off=false;m.fail=0;saveSlots();paintAll();draw()};
  d.onclick=()=>{const m=byId[slots[i]];sel.has(m.id)?sel.delete(m.id):sel.add(m.id);paintAll();draw()};
  slotEls.push(d);box.appendChild(d);paint(i)})}
function updTiles(){slotEls.forEach((d,i)=>{const m=byId[slots[i]];d.querySelector('.v').textContent=fv(m,cur[m.id]);d.style.opacity=m.off?.4:1})}
function csvOut(rows){const nM=rows[0].length-2,cols=[...M.slice(0,nM).map(m=>m.id+'_'+m.unit),'misfires'];
 const keep=cols.map((_,i)=>rows.some(r=>r[i+1]!=null)),L=[['time_s',...cols.filter((_,i)=>keep[i])].join(',')];
 rows.forEach(r=>L.push([r[0],...cols.map((_,i)=>r[i+1]).filter((_,i)=>keep[i]).map(v=>v==null?'':v)].join(',')));
 return L.join('\n')}
buildTiles();

// ELM327 over BLE
function onData(e){buf+=new TextDecoder().decode(e.target.value);
 if(buf.includes('>')){const r=buf;buf='';if(waiter){const w=waiter;waiter=null;w(r)}}}
function send(cmd,to=2500){return new Promise(res=>{
 const t=setTimeout(()=>{waiter=null;res('')},to);
 waiter=r=>{clearTimeout(t);res(r)};
 const d=new TextEncoder().encode(cmd+'\r');
 const p=(wr.properties.writeWithoutResponse&&wr.writeValueWithoutResponse)?wr.writeValueWithoutResponse(d):wr.writeValue(d);
 p.catch(()=>{})})}
function parse(r,pid){const s=r.replace(/[\s>]/g,'').toUpperCase(),i=s.indexOf('41'+pid.slice(2));
 if(i<0)return null;const h=s.slice(i+4),b=[];
 for(let j=0;j+1<h.length;j+=2){const x=parseInt(h.substr(j,2),16);if(isNaN(x))break;b.push(x)}
 return b.length?b:null}
async function connect(){
 if(!navigator.bluetooth){log('Web Bluetooth is not available here. Open this page in Chrome on Android.');return}
 try{
  stop();
  dev=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:[0xfff0,0xffe0,0x18f0,0xffe5,'e7810a71-73ae-499d-8c15-faa9aef0c3f2','49535343-fe7d-4ae5-8fa9-9fafd205e455']});
  setStatus('Connecting…',false);
  const srv=await dev.gatt.connect();
  rx=wr=null;
  for(const s of await srv.getPrimaryServices()){let r,w;
   for(const c of await s.getCharacteristics()){
    if(!r&&(c.properties.notify||c.properties.indicate))r=c;
    if(!w&&(c.properties.write||c.properties.writeWithoutResponse))w=c}
   if(r&&w){rx=r;wr=w;break}}
  if(!rx||!wr){log('Found the device but no serial-style characteristic. It may be a classic Bluetooth ELM327, which browsers cannot use.');dev.gatt.disconnect();setStatus('Offline',false);return}
  await rx.startNotifications();rx.addEventListener('characteristicvaluechanged',onData);
  dev.addEventListener('gattserverdisconnected',()=>{if(mode==='obd'){stop();log('Adapter disconnected.')}});
  mode='obd';running=true;M.forEach(m=>{m.fail=0;m.off=false});
  setStatus('Initialising…',false);
  for(const c of ['ATZ','ATE0','ATL0','ATS0','ATH0','ATSP0'])await send(c,c==='ATZ'?4000:2000);
  log('Detecting vehicle protocol… ignition must be on.');
  await send('0100',10000);
  setStatus(dev.name||'Connected',true);log('Live.');wakeLock();poll();
 }catch(e){setStatus('Offline',false);running=false;mode='';log(e.name==='NotFoundError'?'No device selected.':'Connect failed: '+e.message)}}
async function poll(){
 let k=0;
 while(running){
  if(k%20===0&&!misOff)await readMis();const act=M.filter(m=>active().has(m.id)&&!m.off),fast=act.filter(m=>m.fast),slow=act.filter(m=>!m.fast);const list=[...fast,...(slow.length?[slow[k%slow.length]]:[])];k++;if(!list.length)await new Promise(r=>setTimeout(r,500));
  for(const m of list){if(!running)return;if(m.off)continue;
   const b=parse(await send(m.pid),m.pid);
   if(b&&b.length>=(m.n||1)){cur[m.id]=m.f(b);m.fail=0}else if(++m.fail>=4){m.off=true;cur[m.id]=null}}}}

// demo
function demo(){stop();mode='demo';running=true;setStatus('Demo data',true);log('Simulated data, no adapter needed.');
 const t0=performance.now();
 demoT=setInterval(()=>{const t=(performance.now()-t0)/1000,s=Math.max(0,60+50*Math.sin(t/9)+8*Math.sin(t/2.3));
  cur={spd:s,rpm:850+s*32+120*Math.sin(t*3),thr:Math.max(0,22+30*Math.cos(t/9)+4*Math.sin(t)),
  load:25+s*0.4+5*Math.sin(t),cool:Math.min(90,40+t*0.8),iat:31+Math.min(8,t/10),maf:3+s*0.15,volt:13.9+0.2*Math.sin(t/4),fuel:62,oil:Math.min(95,35+t*0.6),amb:29,map:35+s*0.7,baro:100,tim:10+s*0.15,stft:3*Math.sin(t/3),ltft:1.5,fp:300,run:t,ped:Math.max(0,22+30*Math.cos(t/9))*0.9,cat:Math.min(450,120+t*4)};
  if(Math.random()<.04){const c=Math.random()<.7?3:1+Math.floor(Math.random()*4);mis.cyl[c]=(mis.cyl[c]||0)+1}
  mis.src='Demo data';mis.n=4},250)}
function stop(){running=false;clearInterval(demoT);demoT=null;
 try{if(dev&&dev.gatt.connected){const d=dev;mode='';d.gatt.disconnect()}}catch(e){}
 mode='';cur={};mis={cyl:{},n:0,total:null,src:'',dtc:null};misOff=false;misFail=0;if(lock){try{lock.release()}catch(e){}lock=null}
 if(rec)toggleRec();setStatus('Offline',false)}
async function wakeLock(){try{lock=await navigator.wakeLock.request('screen')}catch(e){}}

// gauges
function gauge(id,v,max,unit,color,step,red,div){
 const c=$(id),dpr=devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;if(!w)return;
 if(c.width!==Math.round(w*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
 const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
 const cs=getComputedStyle(document.documentElement),bd=cs.getPropertyValue('--bd').trim(),tx=cs.getPropertyValue('--tx').trim(),mu=cs.getPropertyValue('--mu').trim();
 const cx=w/2,cy=h*.55,r=Math.min(w/2,h*.55)-8,a0=Math.PI*.75,a1=Math.PI*2.25,ang=x=>a0+(a1-a0)*Math.min(1,Math.max(0,x/max));
 g.lineCap='round';g.lineWidth=9;g.strokeStyle=bd;g.beginPath();g.arc(cx,cy,r,a0,a1);g.stroke();
 if(red){g.strokeStyle='#ef4444';g.beginPath();g.arc(cx,cy,r,ang(red),a1);g.stroke()}
 if(v!=null&&v>0){g.strokeStyle=red&&v>=red?'#ef4444':color;g.beginPath();g.arc(cx,cy,r,a0,ang(v));g.stroke()}
 g.fillStyle=mu;g.font='10px system-ui';g.textAlign='center';
 for(let x=0;x<=max;x+=step){const a=ang(x);g.fillText(x/div,cx+Math.cos(a)*(r-20),cy+Math.sin(a)*(r-20)+3)}
 if(v!=null){const a=ang(v);g.strokeStyle=tx;g.lineWidth=3;g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+Math.cos(a)*(r-28),cy+Math.sin(a)*(r-28));g.stroke()}
 g.fillStyle=tx;g.beginPath();g.arc(cx,cy,5,0,7);g.fill();
 g.font='700 22px system-ui';g.fillText(v==null?'—':Math.round(v),cx,cy+38);g.fillStyle=mu;g.font='11px system-ui';g.fillText(unit,cx,cy+52);
}
const gauges=()=>{gauge('gs',cur.spd,240,'km/h','#2dd4bf',40,0,1);gauge('gr',cur.rpm,8000,'rpm ×1000','#f59e0b',1000,6500,1000)};

// misfire counter: Mode 06 per-cylinder counts, plus P030x codes from Mode 07 and 03
let mis={cyl:{},n:0,total:null,src:'',dtc:null},misOff=false,misFail=0;
const misTot=()=>mis.total!=null?mis.total:(mis.n?Object.values(mis.cyl).reduce((a,b)=>a+b,0):null);
function hexBytes(r){const s=r.split(/[\r\n]+/).map(l=>l.trim()).map(l=>/^[0-9A-F]:/i.test(l)?l.slice(2):l).map(l=>l.replace(/[^0-9A-F]/gi,'')).filter(l=>l.length>3&&l.length%2===0).join('');return (s.match(/../g)||[]).map(x=>parseInt(x,16))}
async function m06(mid){
 const b=hexBytes(await send('06'+mid.toString(16).toUpperCase(),3000)),i=b.indexOf(0x46);if(i<0)return null;
 const d=b.slice(i+1);let v=null,v2=null;
 for(let j=0;j+4<d.length;j++)if(d[j]===mid&&(d[j+1]===0x0C||d[j+1]===0x0B)){const x=d[j+3]*256+d[j+4];if(d[j+1]===0x0C)v=x;else v2=x}
 return v!=null?v:v2}
async function readMis(){
 let ok=false,found=0;
 for(let c=1;c<=(mis.n||12)&&running;c++){const v=await m06(0xA1+c);if(v==null){if(!mis.n)break;continue}mis.cyl[c]=v;found=c;ok=true}
 if(!mis.n&&found)mis.n=found;
 const codes=new Set();let dtcOk=false;
 for(const [rq,rs] of [['07',0x47],['03',0x43]]){if(!running)return;
  const b=hexBytes(await send(rq,3000)),i=b.indexOf(rs);if(i<0)continue;dtcOk=true;
  let d=b.slice(i+1);if(d.length%2)d=d.slice(1);
  for(let k=0;k+1<d.length;k+=2){if(!d[k]&&!d[k+1])continue;
   const code='PCBU'[d[k]>>6]+((d[k]>>4)&3)+(d[k]&15).toString(16).toUpperCase()+d[k+1].toString(16).toUpperCase().padStart(2,'0');
   if(/^P030/.test(code))codes.add(code)}}
 if(dtcOk)mis.dtc=[...codes];
 if(ok)mis.src='Mode 06 counts';
 else if(dtcOk)mis.src='Fault codes only (car gives no counts)';
 if(ok||dtcOk)misFail=0;else if(++misFail>=3){misOff=true;mis.src='Not available from this ECU'}}
function updMis(){
 const n=mis.n||0,t=misTot(),box=$('mc');
 $('mt').textContent=t==null?'—':t;$('mt').style.color=t>0?'var(--rec)':'';
 if(box.childElementCount!==n){box.innerHTML='';for(let i=1;i<=n;i++){const d=document.createElement('div');d.innerHTML='<small>Cyl '+i+'</small><b>0</b>';box.appendChild(d)}}
 for(let i=1;i<=n;i++){const d=box.children[i-1],v=mis.cyl[i];d.lastChild.textContent=v==null?'—':v;d.className=v>0?'bad':''}
 const dt=mis.dtc==null?'':mis.dtc.length?' · Codes: '+mis.dtc.join(', '):' · No misfire codes';
 $('ms').textContent=(mis.src||(running?'Reading…':'Connect or start Demo'))+dt}

// sampling at 4 Hz
setInterval(()=>{
 updTiles();
 if(running){const t=(performance.now()-T0)/1000;
  const row=[t,...M.map(m=>cur[m.id]??null),misTot()];
  live.push(row);if(live.length>4800)live.shift();
  if(rec)rec.rows.push([+(t-rec.t0).toFixed(2),...row.slice(1).map(v=>v==null?null:+v.toFixed(1))])}
 if(rec){const e=Math.floor((performance.now()-rec.start)/1000);
  $('rs').textContent='Recording '+String(Math.floor(e/60)).padStart(2,'0')+':'+String(e%60).padStart(2,'0')+' · '+rec.rows.length+' samples'}
 gauges();updMis();draw()},250);

// chart
function draw(){
 const c=$('cv'),dpr=devicePixelRatio||1,w=c.clientWidth,h=c.clientHeight;if(!w)return;
 if(c.width!==Math.round(w*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr)}
 const g=c.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
 const cs=getComputedStyle(document.documentElement),gc=cs.getPropertyValue('--bd'),mu=cs.getPropertyValue('--mu');
 g.strokeStyle=gc;g.lineWidth=1;
 for(let i=0;i<=4;i++){const y=4+(h-22)*i/4;g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
 const rows=view?view.rows:live;if(rows.length<2)return;
 const win=+$('win').value,t1=rows[rows.length-1][0],t0=view?rows[0][0]:t1-win,span=t1-t0||1;
 g.fillStyle=mu;g.font='11px system-ui';g.fillText(view?'0 s':'−'+win+' s',2,h-3);g.textAlign='right';g.fillText(view?Math.round(span)+' s':'now',w-2,h-3);g.textAlign='left';
 M.forEach((m,k)=>{if(!sel.has(m.id))return;g.strokeStyle=m.c;g.lineWidth=2;g.beginPath();let pen=false;
  for(let i=0;i<rows.length;i++){const r=rows[i];if(r[0]<t0)continue;const v=r[k+1];
   if(v==null){pen=false;continue}
   const x=(r[0]-t0)/span*w,y=4+(h-22)*(1-Math.min(1,Math.max(0,(v-(m.min||0))/(m.max-(m.min||0)))));
   pen?g.lineTo(x,y):g.moveTo(x,y);pen=true}
  g.stroke()})}
$('win').onchange=draw;

// recording and sessions
const csvHead='time_s,'+M.map(m=>m.id+'_'+m.unit).join(',')+',misfires';
const toCSV=rows=>csvHead+'\n'+rows.map(r=>r.map(v=>v==null?'':v).join(',')).join('\n');
function getS(){try{return JSON.parse(localStorage.getItem('obd_sessions')||'[]')}catch(e){return[]}}
function putS(a){try{localStorage.setItem('obd_sessions',JSON.stringify(a));return true}catch(e){return false}}
function toggleRec(){
 if(!rec){if(!running){log('Connect or start Demo first.');return}
  rec={start:performance.now(),t0:(performance.now()-T0)/1000,rows:[]};
  $('br').textContent='■ Stop & save';$('br').className='rec';
 }else{const r=rec;rec=null;$('br').textContent='● Record';$('br').className='';$('rs').textContent='Not recording';
  if(r.rows.length>1){const a=getS();a.unshift({name:new Date().toLocaleString(),rows:r.rows});
   log(putS(a)?'Saved '+r.rows.length+' samples.':'Storage full. Export, then delete old sessions.');renderS()}}}
$('br').onclick=toggleRec;
function renderS(){const el=$('sl');el.innerHTML='';const a=getS();
 if(!a.length){el.innerHTML='<small>No recordings yet.</small>';return}
 a.forEach((s,i)=>{const d=document.createElement('div');d.className='ses';
  const dur=Math.round(s.rows[s.rows.length-1][0]);
  d.innerHTML='<div><b></b><br><small></small></div><div class="b"><button class="sm">View</button><button class="sm">CSV</button><button class="sm">✕</button></div>';
  d.querySelector('b').textContent=s.name;d.querySelector('small').textContent=dur+' s · '+s.rows.length+' samples';
  const [v,x,del]=d.querySelectorAll('button');
  v.onclick=()=>{view=s;$('vb').hidden=false;$('vn').textContent='Viewing '+s.name;draw();scrollTo(0,0)};
  x.onclick=()=>exportCSV(s);
  del.onclick=()=>{const b=getS();b.splice(i,1);putS(b);if(view===s)back();renderS()};
  el.appendChild(d)})}
function back(){view=null;$('vb').hidden=true;draw()}
$('vx').onclick=back;
async function exportCSV(s){
 const csv=csvOut(s.rows),fn='obd-'+s.name.replace(/\W+/g,'_')+'.csv';
 try{const f=new File([csv],fn,{type:'text/csv'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]});return}}
 catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(csv);log('CSV copied to clipboard.');return}catch(e){}
 const o=$('out');o.hidden=false;o.value=csv;o.select();log('Copy the CSV text from the box below.')}

$('bc').onclick=connect;$('bdm').onclick=demo;
renderS();draw();addEventListener('resize',draw);
