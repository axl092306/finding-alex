// Two original chapters, one multiplayer server.
const Chapter3=(()=>{
/* Shared game simulation. The server runs the same rules as solo mode. */
const MAP = [
 '11111111111111111',
 '10000000000000001',
 '10001000100010001',
 '10001000100010001',
 '10001000100010001',
 '10000000000000001',
 '11101110111011101',
 '10000010000010001',
 '10000010000010001',
 '10000000000000001',
 '10001000100010001',
 '10001000100010001',
 '11111111111111011',
 '10000000000000001',
 '10001000001000001',
 '10001000001000001',
 '10000000000000001',
 '11111111111111111'
];
const GATE={x:14.5,y:12.5}, EXIT={x:1.5,y:1.5};
const ITEMS=[
 {id:'note1',x:2.5,y:4.5,kind:'note',text:'Alex’s note: The whispering came from the basement. I found a way in.'},
 {id:'note2',x:10.5,y:3.5,kind:'note',text:'A torn diary: Break the lock with the brass key. Do not follow the blue eyes.'},
 {id:'key',x:3.5,y:10.5,kind:'key',text:'Basement key found. We can open the locked door.'}
];
const PALETTE=['#d99752','#80afc9','#b6a4d4','#9eac71'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function makePlayer(id,name,color=0){return {id,name,color,x:1.5+(color%2)*0.32,y:1.5+Math.floor(color/2)*0.32,angle:0,stamina:100,flash:true,down:false};}
function makeWorld(players){return {players:players.map(p=>makePlayer(p.id,p.name,p.color)),found:[],gate:false,alex:{x:2.5,y:15.5,rescued:false,leader:null},monster:{x:3.5,y:16.5,active:false,grace:0},status:'playing',elapsed:0,event:1,message:'Alex is missing. Find two notes and the basement key.'};}
function tell(w,message){w.message=message;w.event++;}
function wall(w,x,y){const ix=Math.floor(x),iy=Math.floor(y);return MAP[iy]?.[ix]!=='0'||(!w.gate&&ix===14&&iy===12);}
function fits(w,x,y,r=.18){return !wall(w,x-r,y-r)&&!wall(w,x+r,y-r)&&!wall(w,x-r,y+r)&&!wall(w,x+r,y+r);}
function move(w,p,dx,dy,r=.18){if(fits(w,p.x+dx,p.y,r))p.x+=dx;if(fits(w,p.x,p.y+dy,r))p.y+=dy;}
function clearLine(w,a,b){const n=Math.ceil(dist(a,b)/.09);for(let i=1;i<n;i++){const t=i/n;if(wall(w,a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;}return true;}
function nearby(w,p,o,r=.95){return dist(p,o)<r&&clearLine(w,p,o);}
function target(w,p){
 if(!p||p.down||w.status!=='playing')return null;
 const fallen=w.players.find(q=>q.down&&nearby(w,p,q,1.15));if(fallen)return {type:'revive',object:fallen,label:'E · Help '+fallen.name+' up'};
 const item=ITEMS.find(o=>!w.found.includes(o.id)&&nearby(w,p,o));if(item)return {type:'item',object:item,label:'E · '+(item.kind==='key'?'Take basement key':'Read note')};
 if(!w.gate&&dist(p,GATE)<1.25)return {type:'gate',label:'E · Unlock basement'};
 if(!w.alex.rescued&&nearby(w,p,w.alex,1.15))return {type:'alex',label:'E · Rescue Alex'};
 if(nearby(w,p,EXIT,1.1))return {type:'exit',label:'E · '+(w.alex.rescued?'Escape with Alex':'Check entrance')};
 return null;
}
function interact(w,p){const t=target(w,p);if(!t)return;
 if(t.type==='item'){w.found.push(t.object.id);tell(w,p.name+' — '+t.object.text);}
 else if(t.type==='gate'){if(ITEMS.some(o=>!w.found.includes(o.id)))tell(w,'The door is locked. Find both notes and the brass key first.');else{w.gate=true;tell(w,'Basement unlocked. Alex: Is somebody there?');}}
 else if(t.type==='alex'){w.alex.rescued=true;w.alex.leader=p.id;w.monster.active=true;w.monster.grace=6.5;w.monster.x=3.5;w.monster.y=16.5;tell(w,'Alex: You came back! RUN! Something is waking up!');}
 else if(t.type==='revive'){t.object.down=false;t.object.stamina=55;tell(w,p.name+' helped '+t.object.name+' up.');}
 else if(t.type==='exit'){if(!w.alex.rescued)tell(w,'We can’t leave without Alex.');else if(dist(w.alex,EXIT)>2.5){w.alex.leader=p.id;tell(w,'Wait for Alex to catch up, then press E again.');}else{w.status='won';tell(w,'Alex: You saved me. We made it out... but what did we bring back?');}}
}
// Breadth-first search through the house; actors follow cell centres around corners.
function path(w,a,b){const sx=Math.floor(a.x),sy=Math.floor(a.y),tx=Math.floor(b.x),ty=Math.floor(b.y);const key=(x,y)=>y*MAP[0].length+x;const start=key(sx,sy),end=key(tx,ty);if(start===end)return [];
 const q=[[sx,sy]],prev=new Map([[start,null]]);for(let i=0;i<q.length;i++){const [x,y]=q[i];if(key(x,y)===end)break;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=key(nx,ny);if(!wall(w,nx,ny)&&!prev.has(k)){prev.set(k,[x,y]);q.push([nx,ny]);}}}if(!prev.has(end))return null;
 const result=[];let x=tx,y=ty;while(key(x,y)!==start){result.unshift({x:x+.5,y:y+.5});[x,y]=prev.get(key(x,y));}return result;
}
function follow(w,a,b,speed,dt){
 if(!a.waypoint||dist(a,a.waypoint)<.04||wall(w,a.waypoint.x,a.waypoint.y)){
   const p=path(w,a,b);if(p===null)return;a.waypoint=p.length?p[0]:{x:b.x,y:b.y};
 }
 if(Math.floor(a.x)===Math.floor(b.x)&&Math.floor(a.y)===Math.floor(b.y)&&clearLine(w,a,b))a.waypoint={x:b.x,y:b.y};
 const dx=a.waypoint.x-a.x,dy=a.waypoint.y-a.y,len=Math.hypot(dx,dy);if(len>.001){const step=Math.min(len,speed*dt);move(w,a,dx/len*step,dy/len*step,.13);}
}
function objective(w){if(w.status==='won')return 'Alex is safe';if(w.status==='lost')return 'The creature found everyone';if(w.alex.rescued)return 'Escape through the entrance with Alex';if(w.gate)return 'Find Alex in the basement';if(w.found.length===3)return 'Unlock the basement door';return 'Find two notes and the basement key';}
function tick(w,inputs,dt){if(w.status!=='playing')return;w.elapsed+=dt;
 for(const p of w.players){const c=inputs[p.id]||{};if(Number.isFinite(c.angle))p.angle=c.angle;if(typeof c.flash==='boolean')p.flash=c.flash;if(p.down)continue;
 const f=(c.w?1:0)-(c.s?1:0),s=(c.d?1:0)-(c.a?1:0),len=Math.hypot(f,s)||1;const sprint=c.run&&p.stamina>1&&(f||s);p.stamina=clamp(p.stamina+(sprint?-24:14)*dt,0,100);const v=sprint?3.8:2.3;
 move(w,p,(Math.cos(p.angle)*f-Math.sin(p.angle)*s)/len*v*dt,(Math.sin(p.angle)*f+Math.cos(p.angle)*s)/len*v*dt);
 if(c.use){c.use=false;interact(w,p);if(w.status!=='playing')return;}}
 const living=w.players.filter(p=>!p.down);if(!living.length){w.status='lost';tell(w,'The creature found everyone. Alex is still inside.');return;}
 if(w.alex.rescued){let p=living.find(p=>p.id===w.alex.leader)||living.reduce((a,b)=>dist(a,w.alex)<dist(b,w.alex)?a:b);if(w.alex.leader!==p.id){w.alex.leader=p.id;w.alex.waypoint=null;}if(dist(w.alex,p)>.65||!clearLine(w,w.alex,p))follow(w,w.alex,p,3.65,dt);else w.alex.waypoint=null;}
 if(w.monster.active){w.monster.grace=Math.max(0,w.monster.grace-dt);if(w.monster.grace===0){const m=w.monster;let chosen=living.reduce((a,b)=>dist(a,m)<dist(b,m)?a:b);if(m.target!==chosen.id){m.target=chosen.id;m.waypoint=null;}follow(w,m,chosen,1.65,dt);for(const p of living){if(dist(p,m)<.43&&clearLine(w,p,m)){p.down=true;tell(w,p.name+' was caught! '+(living.length>1?'A teammate can help them up.':''));}}if(w.players.every(p=>p.down)){w.status='lost';tell(w,'The creature found everyone. Alex is still inside.');}}}
}

return {makeWorld,tick};})();
const Chapter4=(()=>{
/* Chapter IV simulation — identical rules in solo and online parties. */
const MAP = [
 '111111111111111111111',
 '100000000000000000001',
 '100010001000100010001',
 '100010001000100010001',
 '100010001000100010001',
 '100000000000000000001',
 '111011101110111011101',
 '100000100010001000001',
 '100000100010001000001',
 '100000000000000000001',
 '100010001000100010001',
 '100010001000100010001',
 '111111111111111111011',
 '100000000000000000001',
 '100001000010000100001',
 '100001000010000100001',
 '100000000000000000001',
 '111111111111111111111'
];
const GATE={x:18.5,y:12.5}, EXIT={x:1.5,y:1.5}, RADIO={x:3.5,y:15.5};
const ITEMS=[
 {id:'fuse1',x:2.5,y:4.5,kind:'fuse',text:'Fuse recovered from the ticket office. Alex: That should still work.'},
 {id:'fuse2',x:14.5,y:3.5,kind:'fuse',text:'A maintenance fuse. Someone has been working down here recently.'},
 {id:'fuse3',x:7.5,y:10.5,kind:'fuse',text:'The last fuse. Restore power at the service door.'}
];
const PALETTE=['#d99752','#80afc9','#b6a4d4','#9eac71'];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function makePlayer(id,name,color=0){return {id,name,color,x:1.5+(color%2)*0.32,y:1.5+Math.floor(color/2)*0.32,angle:0,stamina:100,flash:true,down:false,safe:0};}
function makeWorld(players){return {players:players.map(p=>makePlayer(p.id,p.name,p.color)),found:[],gate:false,recorded:false,alex:{x:2.5,y:1.5,rescued:true,leader:players[0].id},monster:{x:2.5,y:16.5,active:false,grace:0},status:'playing',elapsed:0,event:1,message:'Alex: The station has no power. We need three fuses.'};}
function tell(w,message){w.message=message;w.event++;}
function wall(w,x,y){const ix=Math.floor(x),iy=Math.floor(y);return MAP[iy]?.[ix]!=='0'||(!w.gate&&ix===18&&iy===12);}
function fits(w,x,y,r=.18){return !wall(w,x-r,y-r)&&!wall(w,x+r,y-r)&&!wall(w,x-r,y+r)&&!wall(w,x+r,y+r);}
function move(w,p,dx,dy,r=.18){if(fits(w,p.x+dx,p.y,r))p.x+=dx;if(fits(w,p.x,p.y+dy,r))p.y+=dy;}
function clearLine(w,a,b){const n=Math.ceil(dist(a,b)/.09);for(let i=1;i<n;i++){const t=i/n;if(wall(w,a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t))return false;}return true;}
function nearby(w,p,o,r=.95){return dist(p,o)<r&&clearLine(w,p,o);}
function target(w,p){
 if(!p||p.down||w.status!=='playing')return null;
 const fallen=w.players.find(q=>q.down&&nearby(w,p,q,1.15));if(fallen)return {type:'revive',object:fallen,label:'E · Help '+fallen.name+' up'};
 const item=ITEMS.find(o=>!w.found.includes(o.id)&&nearby(w,p,o));if(item)return {type:'item',object:item,label:'E · Collect fuse'};
 if(!w.gate&&dist(p,GATE)<1.25)return {type:'gate',label:'E · Restore power'};
 if(w.gate&&!w.recorded&&nearby(w,p,RADIO,1.15))return {type:'radio',label:'E · Play the recording'};
 if(nearby(w,p,EXIT,1.1))return {type:'exit',label:'E · '+(w.recorded?'Escape with Alex':'Check exit')};
 return null;
}
function interact(w,p){const t=target(w,p);if(!t)return;
 if(t.type==='revive'){t.object.down=false;t.object.stamina=55;t.object.safe=2;tell(w,p.name+' helped '+t.object.name+' up.');}
 else if(t.type==='item'){w.found.push(t.object.id);tell(w,t.object.text);}
 else if(t.type==='gate'){if(ITEMS.some(o=>!w.found.includes(o.id)))tell(w,'Three fuses are required to restore power.');else{w.gate=true;tell(w,'The lights flicker on. Alex: I hear a voice coming from the control room.');}}
 else if(t.type==='radio'){w.recorded=true;w.alex.leader=p.id;w.alex.waypoint=null;w.monster.active=true;w.monster.grace=7.5;w.monster.x=2.5;w.monster.y=16.5;tell(w,'Recording, 1987: It learns our voices. It follows the light. Alex: That was not my grandfather. RUN!');}
 else if(t.type==='exit'){if(!w.recorded)tell(w,'Alex: We need to find out who is sending the signal.');else if(dist(w.alex,EXIT)>2.5){if(w.alex.leader!==p.id){w.alex.leader=p.id;w.alex.waypoint=null;}tell(w,'Wait for Alex to catch up, then press E again.');}else{w.status='won';tell(w,'Alex: We escaped. But the recording said my name before I was even born.');}}
}
// Breadth-first search through the house; actors follow cell centres around corners.
function path(w,a,b){const sx=Math.floor(a.x),sy=Math.floor(a.y),tx=Math.floor(b.x),ty=Math.floor(b.y);const key=(x,y)=>y*MAP[0].length+x;const start=key(sx,sy),end=key(tx,ty);if(start===end)return [];
 const q=[[sx,sy]],prev=new Map([[start,null]]);for(let i=0;i<q.length;i++){const [x,y]=q[i];if(key(x,y)===end)break;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=key(nx,ny);if(!wall(w,nx,ny)&&!prev.has(k)){prev.set(k,[x,y]);q.push([nx,ny]);}}}if(!prev.has(end))return null;
 const result=[];let x=tx,y=ty;while(key(x,y)!==start){result.unshift({x:x+.5,y:y+.5});[x,y]=prev.get(key(x,y));}return result;
}
function follow(w,a,b,speed,dt){
 if(!a.waypoint||dist(a,a.waypoint)<.04||wall(w,a.waypoint.x,a.waypoint.y)){
   const p=path(w,a,b);if(p===null)return;a.waypoint=p.length?p[0]:{x:b.x,y:b.y};
 }
 if(Math.floor(a.x)===Math.floor(b.x)&&Math.floor(a.y)===Math.floor(b.y)&&clearLine(w,a,b))a.waypoint={x:b.x,y:b.y};
 const dx=a.waypoint.x-a.x,dy=a.waypoint.y-a.y,len=Math.hypot(dx,dy);if(len>.001){const step=Math.min(len,speed*dt);move(w,a,dx/len*step,dy/len*step,.13);}
}
function objective(w){if(w.status==='won')return 'You escaped the station';if(w.status==='lost')return 'The signal found you';if(w.recorded)return 'Escape with Alex — do not stop';if(w.gate)return 'Find the control-room radio';if(w.found.length===3)return 'Restore power at the service door';return 'Find three electrical fuses';}
function tick(w,inputs,dt){if(w.status!=='playing')return;w.elapsed+=dt;
 for(const p of w.players){const c=inputs[p.id]||{};p.safe=Math.max(0,(p.safe||0)-dt);if(Number.isFinite(c.angle))p.angle=c.angle;if(typeof c.flash==='boolean')p.flash=c.flash;if(p.down)continue;
 const f=(c.w?1:0)-(c.s?1:0),s=(c.d?1:0)-(c.a?1:0),len=Math.hypot(f,s)||1;const sprint=c.run&&p.stamina>1&&(f||s);p.stamina=clamp(p.stamina+(sprint?-24:14)*dt,0,100);const v=sprint?3.8:2.3;
 move(w,p,(Math.cos(p.angle)*f-Math.sin(p.angle)*s)/len*v*dt,(Math.sin(p.angle)*f+Math.cos(p.angle)*s)/len*v*dt);
 if(c.use){c.use=false;interact(w,p);if(w.status!=='playing')return;}}
 const living=w.players.filter(p=>!p.down);if(!living.length){w.status='lost';tell(w,'The signal found everyone. The station goes silent.');return;}
 if(w.alex.rescued){let p=living.find(p=>p.id===w.alex.leader)||living.reduce((a,b)=>dist(a,w.alex)<dist(b,w.alex)?a:b);if(w.alex.leader!==p.id){w.alex.leader=p.id;w.alex.waypoint=null;}if(dist(w.alex,p)>.65||!clearLine(w,w.alex,p))follow(w,w.alex,p,3.65,dt);else w.alex.waypoint=null;}
 if(w.monster.active){w.monster.grace=Math.max(0,w.monster.grace-dt);if(w.monster.grace===0){const m=w.monster;let chosen=living.reduce((a,b)=>dist(a,m)<dist(b,m)?a:b);if(m.target!==chosen.id){m.target=chosen.id;m.waypoint=null;}follow(w,m,chosen,chosen.flash?1.86:1.32,dt);for(const p of living){if(!p.safe&&dist(p,m)<.43&&clearLine(w,p,m)){p.down=true;tell(w,w.players.length>1?p.name+' was caught! A teammate can help them up.':'The shadow caught you.');}}if(w.players.every(p=>p.down)){w.status='lost';tell(w,'The signal found everyone. The station goes silent.');}}}
}

return {makeWorld,tick};})();
// Multiplayer server. Requires only Node.js; no npm packages or database.
const http=require('node:http'),fs=require('node:fs'),pathModule=require('node:path'),crypto=require('node:crypto');
const HTML3=fs.readFileSync(pathModule.join(__dirname,'chapter3.html'));
const HTML4=fs.readFileSync(pathModule.join(__dirname,'chapter4.html'));
const ENGINE={3:Chapter3,4:Chapter4};
const rooms=new Map(), attempts=new Map();
const now=()=>Date.now();
const randomId=()=>crypto.randomBytes(12).toString('hex');
const codeChars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode(){let c;do{c=Array.from({length:6},()=>codeChars[crypto.randomInt(codeChars.length)]).join('');}while(rooms.has(c));return c;}
function cleanName(n){return typeof n==='string'?(n.trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,20)||'Explorer'):'Explorer';}
function addMember(room,name){const color=[0,1,2,3].find(i=>!room.members.some(m=>m.color===i));const m={id:randomId(),token:randomId(),name:cleanName(name),color,seen:now(),input:{},inputAt:0};room.members.push(m);return m;}
function info(room,m){return {chapter:room.chapter,code:room.code,host:room.host,me:m.id,members:room.members.map(({id,name,color})=>({id,name,color})),world:room.world};}
function remove(room,m){room.members=room.members.filter(q=>q!==m);if(room.world)room.world.players=room.world.players.filter(p=>p.id!==m.id);if(!room.members.length){rooms.delete(room.code);return;}if(room.host===m.id)room.host=room.members[0].id;}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
function fail(res,msg,status=400){json(res,status,{error:msg});}
function cleanInput(raw){raw=raw&&typeof raw==='object'?raw:{};return {w:raw.w===true,a:raw.a===true,s:raw.s===true,d:raw.d===true,run:raw.run===true,flash:raw.flash!==false,angle:Number.isFinite(raw.angle)?Math.atan2(Math.sin(raw.angle),Math.cos(raw.angle)):0,use:raw.use===true};}
function permit(req){const ip=req.socket.remoteAddress||'unknown';let e=attempts.get(ip);if(!e||now()-e.start>60000){e={start:now(),count:0};attempts.set(ip,e);}return ++e.count<=80;}
async function api(req,res){let body='';try{for await(const chunk of req){body+=chunk;if(body.length>8192){req.destroy();return;}}const data=JSON.parse(body);if(!data||typeof data!=='object'||Array.isArray(data))return fail(res,'Invalid request.');
 if(data.action==='create'){if(!permit(req))return fail(res,'Too many attempts. Try again in a minute.',429);if(rooms.size>=150)return fail(res,'The server is full. Try again later.',503);const room={chapter:data.chapter===4?4:3,code:newCode(),host:null,members:[],world:null};const m=addMember(room,data.name);room.host=m.id;rooms.set(room.code,room);return json(res,200,{...info(room,m),token:m.token});}
 const room=rooms.get(String(data.code||'').trim().toUpperCase());if(data.action==='join'){if(!permit(req))return fail(res,'Too many attempts. Try again in a minute.',429);if(!room)return fail(res,'Party not found. Check the code.',404);if(room.chapter!==(data.chapter===4?4:3))return fail(res,'This party is playing Chapter '+room.chapter+'. Open that chapter and enter the code again.');if(room.world)return fail(res,'That party has already started.');if(room.members.length>=4)return fail(res,'That party is full.');const m=addMember(room,data.name);return json(res,200,{...info(room,m),token:m.token});}
 if(!room)return fail(res,'Party expired or closed. Make a new party.',404);const m=room.members.find(p=>p.token===data.token);if(!m)return fail(res,'Your seat expired. Rejoin a new party.',403);m.seen=now();
 if(data.action==='poll'){if(room.world?.status==='playing'&&data.input){const old=m.input.use;m.input=cleanInput(data.input);m.input.use=m.input.use||old;m.inputAt=now();}return json(res,200,info(room,m));}
 if(data.action==='start'){if(m.id!==room.host)return fail(res,'Only the host can start.');if(room.members.length<2)return fail(res,'Wait for at least one friend.');if(!room.world){room.world=ENGINE[room.chapter].makeWorld(room.members);for(const q of room.members)q.input={};}return json(res,200,info(room,m));}
 if(data.action==='leave'){remove(room,m);return json(res,200,{ok:true});}
 return fail(res,'Unknown action.');
 }catch(e){if(!res.headersSent)fail(res,'Invalid request.');}}
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(req.method==='GET'&&['/','/chapter3.html','/chapter4.html','/chapter4'].includes(url.pathname)){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});return res.end(url.pathname.startsWith('/chapter4')?HTML4:HTML3);}
 if(req.method==='GET'&&url.pathname==='/health'){return json(res,200,{ok:true});}
 if(req.method==='POST'&&url.pathname==='/api'){if(!String(req.headers['content-type']||'').startsWith('application/json'))return fail(res,'Expected JSON.',415);return void api(req,res);}
 res.writeHead(404);res.end('Not found');
});
let last=performance.now();setInterval(()=>{const t=performance.now(),dt=Math.min((t-last)/1000,.1);last=t;for(const room of rooms.values()){
 for(const m of [...room.members]){if(now()-m.seen>35000)remove(room,m);}
 if(!room.members.length||!room.world||room.world.status!=='playing')continue;
 const inputs=Object.create(null);for(const m of room.members){if(now()-m.inputAt>600)m.input={angle:m.input.angle,flash:m.input.flash};inputs[m.id]=m.input;}ENGINE[room.chapter].tick(room.world,inputs,dt);
 }},33);
setInterval(()=>{for(const [ip,e] of attempts)if(now()-e.start>120000)attempts.delete(ip);},60000).unref();
const port=Number(process.env.PORT)||3000;server.listen(port,'0.0.0.0',()=>console.log('Chapters 3 and 4 running: http://localhost:'+port));
