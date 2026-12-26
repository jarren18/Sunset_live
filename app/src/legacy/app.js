// The control page, moved unchanged from Sunset-Live-v4.html. It is a classic script on purpose: its functions and
// script-level variables are globals that the inline onclick handlers rely on. Shared logic comes from window.Sunset
// (app/src/main.ts); Phase 3 replaces this file with Svelte components.
const bundle=JSON.parse(document.getElementById('pack').textContent)
let keyStore='sunset.share.'+bundle.id
// Cloud sync: songs are saved to the shared database, with a copy on this device for offline use.
let syncW=null,cloud=null,cloudApi='',syncState=null,cloudText='',pushT
function newUid(){return Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('')}
function stamp(){let seen=new Set,fresh=false;for(let s of db.songs){if(!s.uid||seen.has(s.uid)){s.uid=newUid();fresh=true}seen.add(s.uid)}return fresh}
function keepSync(){if(!syncState)return;let k=keyStore+'#sync';try{localStorage.setItem(k,JSON.stringify(syncState))}catch{}if(storeDB)try{storeDB.transaction('data','readwrite').objectStore('data').put(syncState,k)}catch{}}


const $=id=>document.getElementById(id),{esc,num}=Sunset,cats=['轻松一下','一起嗨','有点心动','有点 Emo','给我力量','青春与回忆'],tabs=['现场','互动','曲库','画面','设置'],modes=['自由点歌','心情点歌','二选一','命运抽歌','猜歌挑战','歌词接龙']
const titles='找自己|稻香|微笑|夏天的风|陪我看日出|普通朋友|阿呆|恋爱ing|平行的冒险|创作很爽|阳光宅男|当你|简单爱|几分之几|小幸运|蒲公英的约定|不就是哭吗|如果可以|花海|与法同行|奔跑的稻草人|倔强|逆光|星辰大海|Kampung Girl 普通人|恒星不忘|知足|当下的星空|生命中的朋友|干杯|如果我们不曾相遇|人醒着不过一万多天'.split('|')
const base=Sunset.BASE_SONG
const builtin=['河畔落日','雨林萤火','橙浪夏日','雨夜霓虹','水墨远山','风筝花田','流光舞台','像素营火','海岸列车','极光星湖'],B=builtin.length
// Backgrounds users add (shared through the cloud) come after the built-in ten. A scene's CSS class is tied to the image, not its position.
let scenes=[...builtin],userSc=[],userUrl=new Map,cssDirty=false
function scClass(t){if(t<B)return 'sc'+t;let u=userSc[t-B];return u?'su'+u.id.slice(0,16):'sc0'}
function darkScene(t){return t<B?[1,3,6,7,9].includes(t):!!userSc[t-B]?.dark}
function pin(){db.img=db.theme>=B?userSc[db.theme-B]?.id||null:null}
function setUserScenes(list){
let id=db.theme>=B?db.img||userSc[db.theme-B]?.id:null
userSc=list;scenes=[...builtin,...list.map(x=>x.name)]
if(id){let i=list.findIndex(x=>x.id===id),t=i<0?0:B+i;if(t!==db.theme){db.theme=t;pin();save()}}
else if(db.theme>=scenes.length){db.theme=0;save()}
syncScene();if(tab===3){let g=document.querySelector('.gallery');if(g)g.outerHTML=gallery()}}
function gotImage(m){if(userUrl.has(m.id))return;let url=URL.createObjectURL(m.blob);userUrl.set(m.id,url);new Image().src=url;sceneCssSoon()}
// Style changes wait until no transition is running, like other remote changes. Rules for deleted images stay, so a picture on the LED never blanks.
// The LED window is not covered by the service worker, so offline it could not load the built-in background files.
// The page keeps in-memory copies of them (fetched once through the service worker) and gives those to the LED window.
let bgCss=''
async function bgCopies(){let css=''
for(let i=0;i<B;i++){let t=document.createElement('i');t.className='sc'+i;document.body.append(t);let url=getComputedStyle(t).backgroundImage.slice(5,-2);t.remove()
try{css+='.sc'+i+'{background-image:url('+URL.createObjectURL(await (await fetch(url)).blob())+')}\n'}catch{}}
bgCss=css;try{let x=led&&!led.closed&&led.document.getElementById('bgsc');if(x)x.textContent=css}catch{}}
function sceneCssSoon(){if(cssDirty)return;cssDirty=true;still(()=>{cssDirty=false;let css='';for(let [id,url] of userUrl)css+='.su'+id.slice(0,16)+'{background-image:url('+url+')}\n'
$('usersc').textContent=css;try{let x=led&&!led.closed&&led.document.getElementById('usersc');if(x)x.textContent=css}catch{}})}
// Runs fn once no transition or song spin is on screen, in idle time, so remote changes never disturb the LED.
function still(fn){let moving=[$('screen'),led&&!led.closed&&led.document.getElementById('out')].some(el=>el&&el.getAnimations({subtree:true}).some(a=>a.effect?.getTiming().iterations!==Infinity))
if(moving||rolling)return setTimeout(()=>still(fn),300);(window.requestIdleCallback||setTimeout)(fn,{timeout:1000})}
function addImages(input){let files=[...input.files].filter(f=>/^image\//.test(f.type));input.value=''
if(!syncW)return toast('需要连接云端才能添加背景图')
for(let f of files){if(f.size>40e6){toast('《'+f.name+'》太大');continue}syncW.postMessage({t:'addImage',file:f,name:f.name})}
if(files.length)toast('正在压缩并上传背景图…')}
function removeImage(id){if(syncW&&confirm('删除这张背景图？所有设备都会删除，30 天内可在「最近删除的背景」恢复。'))syncW.postMessage({t:'delImage',id})}
function gallery(){return '<div class="gallery">'+scenes.map((t,i)=>{let u=userSc[i-B];return btn('<i class="'+scClass(i)+'"></i>'+num(i+1)+'　'+esc(t)+(u?'<span class="x" title="删除这张背景图" onclick="event.stopPropagation();removeImage(\''+u.id+'\')">✕</span>':''),'scene('+i+')',i===db.theme?'active':'')}).join('')+btn('<i class="add">＋</i>添加背景图',"$('imgfile').click()")+'<input id="imgfile" hidden type="file" accept="image/*" multiple onchange="addImages(this)"></div>'}
function scene(i){let n=scenes.length;db.theme=(i%n+n)%n;pin();commit();paint();if(tab===3){document.querySelectorAll('.gallery button').forEach((b,j)=>b.classList.toggle('active',j===db.theme))}}
function cycle(){db.cycle=!db.cycle;commit();syncScene()}
function syncScene(){$('which').textContent=num(db.theme+1)+' '+(scenes[db.theme]||'');$('cycle').textContent=db.cycle?'逐首轮换 ✓':'手动换景';$('cycle').classList.toggle('active',!!db.cycle)}
const initial32=()=>({version:1,seq:33,played:[],theme:0,cycle:false,ratio:2,size:10,motion:true,name:'三圣佛堂 · 第20届青少年欢喜成长营',songs:titles.map((name,i)=>({...base,id:i+1,name,cat:[7,11,16,19,25,32].findIndex(v=>i<v)}))})
function addDior(d){
const extra=['大人的快乐','过了几天','有天会再相见','花期不同','Proud of Myself','给我的 Crush']
const norm=x=>x.toLowerCase().replace(/\s/g,'')
extra.forEach((name,i)=>{if(!d.songs.some(s=>norm(s.name)===norm(name)))d.songs.push({...base,id:d.seq++,name,cat:[5,3,5,4,4,2][i],artist:i===1?'DIOR 大颖 × 郭家玮':'DIOR 大颖'})})
return d}
const initial=()=>addDior(initial32())
let db=initial(),tab=0,led=null,live=null,prep=1,idx=0,view={type:'home'},prev=null,timer,rolling,filter=-1,pair=[],pageNo=0,category=-1,storage='读取中',storeDB,dirty=false,loaded=false
const song=id=>db.songs.find(s=>s.id===+id),btn=(label,fn,cl='')=>'<button class="'+cl+'" onclick="'+fn+'">'+label+'</button>',opt=(arr,val)=>arr.map((a,i)=>'<option value="'+i+'" '+(i==val?'selected':'')+'>'+esc(a)+'</option>').join(''),ids=()=>db.songs.filter(s=>s.on)
function toast(t){$('toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('toast').textContent='',2400)}
function save(){
if(!loaded)return
try{localStorage.setItem(keyStore,JSON.stringify(db));storage='本机已保存'}catch{storage='请导出备份'}
if(storeDB)try{let tx=storeDB.transaction('data','readwrite');tx.objectStore('data').put(db,keyStore);tx.oncomplete=()=>{storage='本机已保存';state()};tx.onabort=()=>{storage='请导出备份';state()}}catch{}
state()}
function state(){syncFx();$('link').textContent=storage+' · '+(cloudText?cloudText+' · ':'')+(led&&!led.closed?'LED 已连接':'仅预览')}
async function init(){
let data
try{storeDB=await new Promise((ok,no)=>{let r=indexedDB.open('SunsetSST1',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>ok(r.result);r.onerror=no});data=await new Promise((ok,no)=>{let r=storeDB.transaction('data').objectStore('data').get(keyStore);r.onsuccess=()=>ok(r.result);r.onerror=no})}catch{}
try{let copy=JSON.parse(localStorage.getItem(keyStore));if(copy&&(!data||copy.time>=data.time))data=copy}catch{}
if(bundle.data)db=bundle.data;if(data)db=data;let fresh=stamp();prep=ids()[0]?.id;loaded=true;if(fresh)save();storage=data?'已载入曲库':'内置曲库';paint();render();setTimeout(bgCopies,800)
let stored=null;try{stored=await new Promise((ok,no)=>{let r=storeDB.transaction('data').objectStore('data').get(keyStore+'#sync');r.onsuccess=()=>ok(r.result);r.onerror=no})}catch{}
if(!stored)try{stored=JSON.parse(localStorage.getItem(keyStore+'#sync'))}catch{}
startSync(stored)}
function startSync(stored){
cloudApi=/^https?:$/.test(location.protocol)?location.origin:''
if(!cloudApi)return
cloud=stored?.cloud||null;syncState=stored
let init={t:'init',api:cloudApi,cloud,sync:stored,fileH:origin(),local:{name:db.name,songs:db.songs}}
syncW=Sunset.startSync(init,onSync)
document.addEventListener('visibilitychange',()=>syncW.postMessage({t:'visible',v:!document.hidden}))
for(let ev of ['focus','online'])addEventListener(ev,()=>syncW.postMessage({t:'poke'}))}
// Hash of each song as it came in this file (or the built-in list), so joining can tell songs edited on this device from untouched ones.
function origin(){let from=bundle.data?.songs||initial().songs,byUid=new Map(from.filter(s=>s.uid).map(s=>[s.uid,s])),byId=new Map(from.map(s=>[s.id,s])),out={}
for(let s of db.songs){let o=byUid.get(s.uid)||byId.get(s.id);if(o)out[s.uid]=songHash(o)}return out}
function onSync(e){let m=e.data
if(m.t==='status'){cloudText={ok:'云端已同步',busy:'云端同步中',offline:m.n?'离线 · '+m.n+' 项待同步':'云端离线',auth:'云端密钥无效'}[m.s]+(m.bad?' · '+m.bad+' 首未同步':'');state()}
if(m.t==='cloud'){cloud=m.cloud;syncState={cloud,cursor:'0:',shadow:{},name:null,join:true};keepSync();state()}
if(m.t==='persist'){syncState=m.sync;keepSync()}
if(m.t==='apply')applyRemote(m)
if(m.t==='images')setUserScenes(m.list)
if(m.t==='image')gotImage(m)
if(m.t==='imageError')toast('《'+m.name+'》'+(m.why||'无法添加'))
if(m.t==='trash')showTrash(m)
if(m.t==='restored'){toast(m.error||'已恢复，所有设备会同步更新');if(!m.error)setTimeout(loadTrash,1200)}}
function loadTrash(){if(!syncW)return showTrash({error:1});syncW.postMessage({t:'trash'})}
const when=t=>new Date(t).toLocaleDateString()
function showTrash(m){
let box=$('trashsongs'),pics=$('trashpics'),none='<p class="muted">没有最近删除的内容。</p>',off='<p class="muted">需要联网才能查看最近删除。</p>'
if(box)box.innerHTML=m.error?off:m.songs.map(s=>'<div class="row"><span class="grow">'+num(s.no)+'　'+esc(s.name)+'<br><small>删除于 '+when(s.deleted_at)+(pages(s).length?' · '+pages(s).length+' 页歌词':'')+'</small></span>'+btn('恢复',"restoreSong('"+s.uid+"')")+'</div>').join('')||none
if(pics)pics.innerHTML=m.error?off:m.images.map(i=>'<div class="row"><span class="grow">'+esc(i.name)+'<br><small>删除于 '+when(i.deleted_at)+'</small></span>'+btn('恢复',"restoreImage('"+i.id+"')")+'</div>').join('')||none}
function restoreSong(uid){syncW?.postMessage({t:'restoreSong',uid})}
function restoreImage(id){syncW?.postMessage({t:'restoreImage',id})}
function pushLocal(){if(!syncW)return;clearTimeout(pushT);pushT=setTimeout(()=>syncW.postMessage({t:'local',local:{name:db.name,songs:db.songs}}),300)}
// Changes from other devices wait until no transition or song spin is running, then apply in idle time; the LED is never repainted.
// Remote edits to the song open in the editor wait in `held` and apply when the editor closes.
// If the song was saved in the meantime, the server reports a conflict and both versions are kept.
let held=[]
$('editor').addEventListener('close',()=>{if(held.length){let ops=held;held=[];applyRemote({ops,late:true})}})
function applyRemote(m){still(()=>{
let ok=[],copies=[],fields=SONG_FIELDS
for(let o of m.ops){
if(o.name!==undefined){if(db.name===o.expect)db.name=o.name;continue}
let s=db.songs.find(x=>x.uid===o.uid)
if(o.renumber){if(s)move(s,o.renumber);ok.push(o.uid);continue}
if((s?songHash(s):null)!==o.expect)continue
if(s&&$('editor').open&&editing===s.uid){held.push(o);continue}
if(o.rekey){s.uid=newUid();ok.push(o.uid);continue}
let r=o.row,f={};for(let k of fields)f[k]=r[k]
if(o.adopt)s.uid=r.uid
if(r.deleted){if(s){db.songs=db.songs.filter(x=>x!==s);db.played=db.played.filter(x=>x!==s.id)}}
else if(s){if(!o.mine)Object.assign(s,f);move(s,r.no)}
else{let c=db.songs.find(x=>x.id===r.no);if(c)move(c,nextNo());db.songs.push({...base,...f,id:r.no,uid:r.uid})}
if(o.copy){let c={...base,...o.copy,name:o.copy.name+'（副本）',uid:newUid(),id:nextNo()};db.songs.push(c);copies.push(c.name)}
ok.push(o.uid)}
db.seq=Math.max(db.seq,m.seq||0,nextNo());db.time=Date.now();save()
if(!song(prep)?.on)prep=ids()[0]?.id
ready();list();if(tab===2||tab===1&&!document.activeElement?.matches('select'))body();state()
if(copies.length)toast('同步冲突，已另存《'+copies.join('》《')+'》')
syncW.postMessage({t:'applied',ok,local:{name:db.name,songs:db.songs},rows:m.late?m.ops.filter(o=>o.row&&ok.includes(o.uid)).map(o=>o.row):undefined})})}
function nextNo(){return Math.max(db.seq,...db.songs.map(x=>x.id+1))}
function move(s,no){let old=s.id;if(old===no)return;let c=db.songs.find(x=>x!==s&&x.id===no);if(c)move(c,nextNo())
s.id=no;db.played=db.played.map(x=>x===old?no:x);if(prep===old)prep=no;pair=pair.map(x=>x===old?no:x);if(live?.uid===s.uid)live.id=no;db.seq=Math.max(db.seq,no+1)}
function commit(){stamp();db.time=Date.now();save();pushLocal()}
const pageMemo=new WeakMap
function pages(s){
if(!s)return []
let k=s.lyrics+'\u0000'+s.lines+'\u0000'+s.manual,m=pageMemo.get(s);if(m?.k===k)return m.v
let v=Sunset.splitPages(s);pageMemo.set(s,{k,v});return v}
function slide(v){return Sunset.renderSlide(v,{eventName:db.name,size:db.size,dark:darkScene(db.theme)})}
function fit(el){if(!el)return;let stage=el.querySelector('.stage');if(!stage||!stage.clientWidth)return
for(let node of stage.querySelectorAll('.front .fit')){node.style.fontSize='';let f=parseFloat(node.ownerDocument.defaultView.getComputedStyle(node).fontSize);while((node.scrollWidth>node.clientWidth+1||node.offsetHeight>stage.clientHeight*.87)&&f>1){f*=Math.min(.99,node.clientWidth/Math.max(1,node.scrollWidth),stage.clientHeight*.865/Math.max(1,node.offsetHeight));node.style.fontSize=f+'px'}}}
const effects=['Cut','Fade','Crossfade','Slide','Push','Rise','Zoom']
const roles=['歌词翻页','歌曲标题','背景图片','互动页面','歌单翻页','歌曲揭晓','结束画面']
const presets={
Acoustic:[[5,190],[5,440],[2,1050],[3,360],[4,350],[6,430],[1,750]],
Festival:[[5,160],[6,340],[2,650],[3,310],[4,320],[6,370],[2,570]],
Cinematic:[[2,260],[5,620],[2,1450],[2,500],[3,460],[6,580],[2,980]],
Minimal:[[0,0],[1,200],[2,380],[1,180],[0,0],[1,210],[1,320]]}
function rules(){
let a=db.fx
return roles.map((_,i)=>{let x=a?.[i];return Array.isArray(x)&&Number.isInteger(x[0])&&effects[x[0]]&&Number.isFinite(x[1])?[x[0],Math.min(2000,Math.max(0,x[1])),[0,1,2,3].includes(x[2])?x[2]:0]:[...presets.Acoustic[i],0]})}
let draftFx,trial=0
function config(){
let d=$('fxpanel');draftFx=rules()
d.innerHTML='<div class="row"><h2 class="grow">转场</h2><button onclick="fxpanel.close()">关闭</button></div><div class="row">'+Object.keys(presets).map((n,i)=>btn(n,'preset('+i+')')).join('')+'</div><div class="fxcols"><div id="fxrows"></div><div><div class="frame" id="tryframe"></div><p class="muted" id="trymsg">点任一行的 ▶ 预览，不影响现场。</p><label><input id="fxenabled" type="checkbox" '+(db.motion?'checked':'')+'> 启用转场</label><p>毫秒 · 数值越小越快</p><small>推移翻页会按前后方向反转。F8 立即黑屏。</small></div></div><hr><div class="row">'+btn('恢复默认','preset(0)')+'<span class="grow"></span>'+btn('取消','fxpanel.close()')+btn('应用并保存','useFx()','hot')+'</div>'
d.showModal();rows();previewFx(0)}
function preset(i){draftFx=Object.values(presets)[i].map(x=>[...x,0]);$('fxenabled').checked=true;rows();previewFx(0)}
function rows(){
$('fxrows').innerHTML=draftFx.map(([e,m,d],i)=>'<div class="fxrow"><b>'+roles[i]+'</b><select aria-label="效果" onchange="draftFx['+i+'][0]=+this.value;if(!draftFx['+i+'][1])draftFx['+i+'][1]=300;rows();previewFx('+i+')">'+opt(effects,e)+'</select><select aria-label="方向" '+([3,4].includes(e)?'':'disabled')+' onchange="draftFx['+i+'][2]=+this.value;previewFx('+i+')">'+opt(['向左','向右','向上','向下'],d)+'</select><input aria-label="毫秒" type="number" min="0" max="2000" step="10" '+(e?'':'disabled')+' value="'+(e?m:0)+'" onchange="this.value=draftFx['+i+'][1]=Math.max(0,Math.min(2000,+this.value))">'+btn('▶','previewFx('+i+')')+'</div>').join('')
let n=Object.keys(presets).find(n=>presets[n].every(([e,m],i)=>draftFx[i][0]===e&&draftFx[i][1]===m&&!draftFx[i][2]))
$('fxpanel').querySelectorAll('[onclick^="preset"]').forEach(b=>b.classList.toggle('active',b.textContent===n))}
function useFx(){db.fx=draftFx;db.motion=$('fxenabled').checked;commit();syncFx();$('fxpanel').close();toast('转场已保存')}
function syncFx(){$('fxkill').textContent=db.motion?'停用动画':'恢复动画';$('fxkill').classList.toggle('warn',!db.motion)}
function offFx(){db.motion=!db.motion;commit();syncFx();if(!db.motion){for(let el of [$('screen'),led&&!led.closed&&led.document.getElementById('out')])if(el)el.getAnimations({subtree:true}).forEach(a=>{try{a.finish()}catch{}})}}
function previewFx(i){
let t=++trial,el=$('tryframe'),song={name:'夕阳清唱'},a={type:'home'},b={type:'title',s:{name:'夏天的风'}}
if(i===0){a={type:'lyrics',text:'试投歌词　第一句'};b={type:'lyrics',text:'试投歌词　下一句'}}
if(i===2)b=a
if(i===3||i===4){b={type:'menu',title:'自由点歌　2 / 4',items:db.songs.slice(8,16)};if(i===4)a={...b,title:'自由点歌　1 / 4',items:db.songs.slice(0,8)}}
if(i===5)b={...b,type:'reveal'}
if(i===6)b={type:'end'}
el.style.aspectRatio=['16/9','2/1','7/4'][db.ratio];el.replaceChildren()
drawFrame(el,slide(a),a,db.theme,[0,0,0])
$('trymsg').textContent='后台预览 · '+roles[i]+' · '+effects[draftFx[i][0]]
setTimeout(()=>{if(t===trial&&$('fxpanel').open)drawFrame(el,slide(b),b,i===2?(db.theme+1)%scenes.length:db.theme,$('fxenabled').checked?draftFx[i]:[0,0,0])},290)}
function role(a,b){
if(b.type==='end')return 6
if(b.type==='reveal')return 5
if(b.type==='menu'&&a?.type==='menu'&&a.title.split('　')[0]===b.title.split('　')[0])return 4
if(['menu','game','vote'].includes(b.type))return 3
if(b.type==='lyrics'||b.type==='blank'&&a?.type==='lyrics')return 0
return 1}
function dissolve(parent,kind,node,config,back=false){
let [mode,ms,d=0]=config,old=parent.querySelector('.'+kind)
let start={opacity:1,transform:'none'}
if(old&&old.getAnimations().length&&kind!=='land'){
let css=old.ownerDocument.defaultView.getComputedStyle(old)
start={opacity:parseFloat(css.opacity),transform:css.transform}
}
parent.querySelectorAll('.gone-'+kind).forEach(n=>n.remove())
if(old){old.classList.replace(kind,'gone-'+kind);old.getAnimations().forEach(a=>a.cancel())}
node.classList.add(kind);parent.append(node)
if(!old||!mode||!ms){old?.remove();return}
let easing='cubic-bezier(.22,.72,.15,1)',full={opacity:1,transform:'none'},enter={opacity:0},exit={opacity:0}
if(mode===3||mode===4){
let dist=(d%2?1:-1)*(back?-1:1)*(mode===4?100:8)
let move=x=>d<2?'translate3d('+x+'%,0,0)':'translate3d(0,'+x+'%,0)'
enter={opacity:mode===4?1:0,transform:move(-dist)}
exit={opacity:mode===4?1:0,transform:move(mode===4?dist:dist*.25)}
easing='cubic-bezier(.26,.72,.18,1)'
}
if(mode===5){enter.transform='translate3d(0,1.65%,0)';exit.transform='translate3d(0,-0.65%,0)'}
if(mode===6){enter.transform='scale(.965)';exit.transform='scale(1.012)'}
if(mode===2)easing='cubic-bezier(.37,0,.23,1)'
let opt={duration:ms,easing,fill:'both'}
let incoming=node.animate(mode===1?[{opacity:0,offset:0},{opacity:0,offset:.39},{opacity:1}]:[enter,full],opt)
let outgoing=old.animate(mode===1?[start,{opacity:0,offset:.41},{opacity:0}]:mode===2&&kind==='land'?[full,full]:[start,exit],opt)
outgoing.onfinish=()=>{old.remove();outgoing.cancel()}
incoming.onfinish=()=>incoming.cancel()
}
function drawFrame(el,html,v=view,theme=db.theme,custom=null){
if(!el)return
let doc=el.ownerDocument,stage=el.querySelector('.stage')
if(el.id!=='tryframe'&&!el._preloaded){el._preloaded=true;let next=0;function warm(){if(!el.isConnected||next>=scenes.length)return;let t=doc.createElement('i');t.className=scClass(next++);el.append(t);let url=doc.defaultView.getComputedStyle(t).backgroundImage.slice(5,-2);t.remove();let im=doc.createElement('img');im.src=url;im.decode().catch(()=>{}).finally(()=>setTimeout(warm,140))}setTimeout(warm,400)}
if(!stage||stage.dataset.ratio!=db.ratio){
el.innerHTML='<div class="stage" data-ratio="'+db.ratio+'" style="'+(db.ratio===2?'height:57.142857cqw;max-width:175cqh':db.ratio?'height:50cqw;max-width:200cqh':'')+'"></div>';stage=el.firstElementChild}
let a=stage.lastView,kind=role(a,v),cut=[0,0,0],opts=rules()
let instant=!a||v.type==='black'||a.type==='black'||v.type==='game'&&v.title==='命运抽歌'||(!custom&&!db.motion)
let fx=instant?cut:custom||opts[kind],bg=instant?cut:custom||opts[2]
if(v.type==='black'||a?.type==='black'){stage.replaceChildren();stage.lastHTML=null;stage.lastBg=null}
let cls=scClass(theme)
if(stage.lastBg!==cls){
let img=doc.createElement('div');img.className='picture '+cls
dissolve(stage,'land',img,bg);stage.lastBg=cls}
if(stage.lastHTML!==html){
let box=doc.createElement('div');box.innerHTML=html
let shade=box.firstElementChild,content=box.lastElementChild
if(stage.lastShade!==shade.style.background||!stage.querySelector('.dim')){
let ms=fx[0]?Math.min(fx[1],460):0
dissolve(stage,'dim',shade,[2,ms,0]);stage.lastShade=shade.style.background}
let back=kind===4&&Number(v.title.split('　')[1]?.split('/')[0])<Number(a.title.split('　')[1]?.split('/')[0])
if(stage.lastContent!==content.innerHTML||!stage.querySelector('.front')){
stage.lastContent=content.innerHTML
if(stage.querySelector('.front')?.getAnimations().length&&kind===0)fx=[2,85,0]
dissolve(stage,'front',content,fx,back)}
stage.lastHTML=html
}
stage.lastView={type:v.type,title:v.title}
fit(el)}


function paint(){syncScene();
let html=slide(view);$('screen').style.aspectRatio=db.ratio===2?'7/4':db.ratio?'2/1':'16/9';$('screen').style.setProperty('--ar',db.ratio===2?1.75:db.ratio?2:16/9);drawFrame($('screen'),html);$('status').textContent=view.type.toUpperCase()
try{if(led&&!led.closed)drawFrame(led.document.getElementById('out'),html)}catch{led=null}state()}

function openLED(){
if(led&&!led.closed){led.focus();return}
led=window.open('','_blank','popup,width=1120,height=630')
if(!led)return alert('请允许浏览器弹出窗口，再点击打开 LED。')
let d=led.document,base=d.createElement('base');base.href=location.href;d.title='Sunset Live · LED';let css=d.createElement('style');css.textContent=[...document.styleSheets].filter(s=>s.ownerNode?.id!=='usersc').map(s=>[...s.cssRules].map(r=>r.cssText).join('\n')).join('\n');let bg=d.createElement('style');bg.id='bgsc';bg.textContent=bgCss;d.head.append(base,css,bg,$('usersc').cloneNode(true));d.body.innerHTML='<div id="out" class="frame" style="width:100vw;height:100vh;border-radius:0;margin:0;cursor:none"></div>'
d.body.ondblclick=()=>{if(d.fullscreenElement)d.exitFullscreen();else d.documentElement.requestFullscreen().catch(()=>{})};led.onresize=paint;led.addEventListener('pagehide',()=>setTimeout(state,100));paint();toast('将新窗口移到 LED，双击画面全屏')}
window.onresize=()=>{if(loaded)paint()}
function project(v){clearInterval(rolling);rolling=null;prev={view,live,idx};view=v;paint()}
function send(type){project({type,s:live});if(tab===0)body()}
function undo(){if(!prev)return;clearInterval(rolling);rolling=null;let p=prev;prev={view,live,idx};({view,live,idx}=p);paint();render()}
function ready(){
let s=song(prep);$('ready').innerHTML=s?'<h3>'+num(s.id)+'　'+esc(s.name)+'</h3><p class="muted">'+esc([s.key,s.bpm&&s.bpm+' BPM',s.lead,s.note].filter(Boolean).join(' · '))+'</p><div class="row">'+btn('GO　开始演唱','go()','hot')+btn('揭晓','reveal()')+btn('编辑','edit(prep)')+'</div>':'选择下方歌曲'}
function list(){let term=$('search').value.trim().toLowerCase();$('pool').innerHTML=ids().filter(s=>(num(s.id)+s.name+s.artist).toLowerCase().includes(term)).map(s=>btn('<b>'+num(s.id)+'</b><span class="grow">'+esc(s.name)+'</span><small>'+(db.played.includes(s.id)?'已唱 · ':'')+(pages(s).length||'待补')+'</small>','pick('+s.id+')','song '+(prep===s.id?'active':''))).join('')||'没有可用歌曲'}
function pick(id){prep=id;ready();list();if(tab===1)body()}
function reveal(){if(song(prep))project({type:'reveal',s:{...song(prep)}})}
function go(){let s=song(prep);if(!s?.on)return
if(db.cycle&&live&&live.id!==s.id){db.theme=(db.theme+1)%scenes.length;pin()}
project({type:'title',s:{...s}});live={...s};idx=-1;if(!db.played.includes(prep))db.played.push(prep);commit();tab=0;render()}
function lyric(i){let pg=pages(live);if(!pg[i])return toast(pg.length?'已到首尾':'请先选歌并补充歌词')
project({type:'lyrics',text:pg[i].text,s:live});idx=i;let cards=document.querySelectorAll('.tile')
if(tab===0&&$('cursorPage')&&cards.length===pg.length){$('cursorPage').textContent=(i+1)+' / '+pg.length;cards.forEach((n,j)=>{n.classList.toggle('active',j===i);n.classList.toggle('next',j===i+1)})}else{tab=0;render()}follow(i)}
// Keeps the current lyric card and the next one in view, scrolling the tab content smoothly only when they get near its edge.
function follow(i){let c=document.querySelectorAll('.tile'),a=c[i];if(!a)return;let n=c[i+1]||a,box=$('body')
if(box.scrollHeight<=box.clientHeight){a.scrollIntoView({block:'nearest'});return} // phones: the page scrolls, not the tab content
let r=box.getBoundingClientRect(),m=24,top=a.getBoundingClientRect().top,bot=n.getBoundingClientRect().bottom
let d=i===0?-box.scrollTop:bot>r.bottom-m?Math.min(bot-r.bottom+m,top-r.top-m):top<r.top+m?top-r.top-m:0 // page 1: back to the top, with the song name and buttons
if(d)box.scrollBy({top:d,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
function jump(x){let p=pages(live),i=p.findIndex(a=>typeof x==='number'?a.part===x:x.test(a.label));if(i<0)return toast('没有对应段落');lyric(i)}
function render(){$('nav').innerHTML=tabs.map((t,i)=>btn(t,'tab='+i+';render()',tab===i?'active':'')).join('');ready();list();body();state()}
function demo(){let s={...base,id:0,name:'歌词试投',lyrics:'[Verse]\n夕阳落在窗边\n我们轻轻唱一遍\n[Chorus]\n今天和你一起唱过的这一首歌\n明天还记得吗'};project({type:'title',s});live=s;idx=-1;lyric(0)}
function body(){
let html='',pg=pages(live)
if(tab===0)html='<article><div class="row"><small class="badge">LIVE　现场控制</small><span class="grow"></span>'+btn('结束画面',"send('end')")+'</div>'+(live?'<h2>'+esc(live.name)+'</h2><p class="muted">'+esc([live.artist,live.key,live.bpm,live.lead,live.note].filter(Boolean).join(' · '))+'</p><div class="row">'+btn('歌名 T',"send('title')")+btn('隐藏 / 恢复 L','toggle()')+btn('← 上页','lyric(idx-1)')+btn('下一页 →','lyric(idx+1)','hot')+'<small id="cursorPage">'+ (idx+1)+' / '+pg.length+'</small></div><div class="grid">'+pg.map((p,i)=>btn('<small>'+num(i+1)+'　'+esc(p.label)+'</small>'+esc(p.text),'lyric('+i+')','tile '+(i===idx&&view.type==='lyrics'?'active':i===idx+1?'next':''))).join('')+'</div>'+(!pg.length?'<p class="warn">这首歌还没有歌词。补好后重新按 GO 载入。</p>'+btn('补歌词','edit(live.id)'):''):'<h2>先预备，再上屏</h2><p>从左侧选择歌曲，按 GO 显示歌名。点击歌词卡片即可投放，按空格继续。</p><p class="muted">'+(db.songs.filter(s=>!pages(s).length).length?db.songs.filter(s=>!pages(s).length).length+' 首歌曲还没有歌词。点击「编辑」粘贴歌词，或在曲库新增自己的歌。':'全部 '+db.songs.length+' 首歌曲都已有歌词。')+'</p><div class="row">'+btn('试投歌词','demo()')+btn('编辑预备歌曲','edit(prep)')+btn('打开互动台','tab=1;render()','hot')+'</div>')+'</article><article><h3>现场快捷键</h3><p>空格 / →　下一页　　←　上一页　　C　副歌　　B　桥段</p><p>1–9　跳段　　L　隐藏 / 恢复　　T　歌名　　H　主背景</p><small>后台编辑不改变已上屏的版本。改好后重新选择歌曲并按 GO。若只剩一个屏幕，可在 LED 窗口与控制台间切换。</small></article>'
if(tab===1)html=interaction()
if(tab===2)html='<article><div class="row"><h2 class="grow">曲库 · '+db.songs.length+' 首</h2>'+btn('＋ 新增','edit()','hot')+'<select onchange="filter=+this.value;body()"><option value="-1">全部分类</option>'+opt(cats,filter)+'</select></div><p class="muted">已有歌词 '+db.songs.filter(s=>pages(s).length).length+' 首　·　禁用后不参与本场选歌</p>'+db.songs.filter(s=>filter<0||filter===s.cat).map(s=>'<hr><div class="row"><span class="grow">'+num(s.id)+'　'+esc(s.name)+'<br><small>'+cats[s.cat]+' · '+(pages(s).length?pages(s).length+' 页':'歌词待补')+(s.ask?' · 点歌':'')+(s.draw?' · 抽歌':'')+'</small></span>'+btn(s.on?'已启用':'已禁用','switchOn('+s.id+')',s.on?'active':'')+btn('编辑','edit('+s.id+')')+btn('复制','edit('+s.id+',true)')+btn('删除','del('+s.id+')','red')+'</div>').join('')+'<hr><details ontoggle="if(this.open)loadTrash()"><summary>最近删除 · 30 天内可恢复</summary><div id="trashsongs"><p class="muted">读取中…</p></div></details></article>'
if(tab===3)html='<article class="stack"><h2>LED 画面</h2><small>方括号 [ ] 切换背景。逐首轮换只在不同歌曲按 GO 时换景，翻词不会换景。</small><label>活动名称<input id="event" value="'+esc(db.name)+'"></label><label>画幅<select id="ratio">'+opt(['16:9','2:1','7:4'],db.ratio)+'</select></label><b>背景 · 点击即切换</b>'+gallery()+'<details ontoggle="if(this.open)loadTrash()"><summary>最近删除的背景 · 30 天内可恢复</summary><div id="trashpics"><p class="muted">读取中…</p></div></details><label>歌词字号 · 3–22（屏宽 %，长句自动缩小）<input type="number" id="size" min="3" max="22" step="0.5" value="'+db.size+'"></label><button onclick="config()">转场设置</button>'+btn('应用到 LED','applyStyle()','hot')+btn('试投歌词','demo()')+'</article>'
if(tab===4)html='<article><h2>场次与备份</h2><p>已唱 '+db.played.length+' 首。新场次只清除演唱记录及当前画面，保留曲库与启用状态。</p><div class="row">'+btn('开始新场次','reset()')+btn('导出 JSON','backup()','hot')+btn('导入 JSON',"$('file').click()")+'<input id="file" hidden type="file" accept=".json" onchange="restore(this)"></div><p class="muted">曲库自动保存到云端，所有设备共用同一份；这台设备也留有一份，断网时照常使用，联网后自动补传。需要另存时可导出 JSON。</p></article><article><h3>开场前检查</h3><ol><li>用 Chrome 或 Edge 打开 '+esc(location.origin)+'。这台电脑打开过一次后，断网也能打开。显示器设为扩展桌面。</li><li>确认顶部显示「云端已同步」。显示「离线」时照常演出，联网后自动补传。</li><li>打开 LED，将弹窗拖至大屏，双击全屏。控制台留在电脑上。</li><li>检查画幅、字号与最后一排视距。曲库中禁用今天无法演唱的歌。</li><li>带唱员确认歌名后才按 GO。演唱中可选下一首，或回到互动台。</li><li>控制台需保持焦点。Cmd / Ctrl + F 搜索，编辑时 Cmd / Ctrl + S 保存。</li></ol><p>互动台快捷键　S 歌单　M 心情　V 投票　R 抽歌　G 猜歌　空格停止抽歌</p></article>'
$('body').innerHTML=html}
function toggle(){if(!live)return;if(view.type==='lyrics')send('blank');else lyric(Math.max(0,idx))}
function applyStyle(){Object.assign(db,{name:$('event').value,ratio:+$('ratio').value,size:Math.max(3,Math.min(22,+$('size').value||10))});pin();commit();paint()}
function requests(){return ids().filter(s=>s.ask)}
function tiles(arr,title,foot){project({type:'menu',items:arr.map(name=>({name})),title,foot})}
function menu(){tiles(modes,'今天，我们怎么玩？','告诉带唱员你的选择')}
function mood(){tiles(cats,'现在是什么心情？','选一个心情，告诉带唱员')}
function catalog(c=-1,k=0){
let a=requests().filter(s=>c<0||s.cat===c);if(!a.length)return toast('本分类没有开放歌曲')
category=c;let n=Math.ceil(a.length/8);pageNo=(k+n)%n;project({type:'menu',title:(cats[c]||'自由点歌')+'　'+(pageNo+1)+' / '+n,items:a.slice(pageNo*8,pageNo*8+8),foot:'举手告诉带唱员歌名或编号'});body()}
function random(a){return a[Math.floor(Math.random()*a.length)]}
function options(a,val){return a.map(s=>'<option value="'+s.id+'" '+(s.id===val?'selected':'')+'>'+num(s.id)+' '+esc(s.name)+'</option>').join('')}
function vote(mix=false){
let a=requests();if(a.length<2)return toast('至少开放两首点歌')
if(mix){let x=random(a.filter(s=>s.draw));let y=random(a.filter(s=>s.draw&&s!==x));if(!x||!y)return toast('至少两首可随机点歌');pair=[x.id,y.id]}else pair=[+$('A').value,+$('B').value]
if(pair[0]===pair[1])return toast('请选择两首不同的歌')
project({type:'vote',items:pair.map(song)});body()}
function winner(i){if(view.type!=='vote')return toast('先展示投票');let s=song(view.items[i].id);if(!s?.on||!s.ask)return toast('歌曲已禁用');pick(s.id);reveal()}
let spinningID
function spin(){
let c=+$('drawcat').value,a=ids().filter(s=>s.draw&&(c<0||s.cat===c));if(!a.length)return toast('没有可抽取的歌曲')
let fresh=a.filter(s=>!db.played.includes(s.id));if(fresh.length)a=fresh
project({type:'game',title:'命运抽歌',foot:'一起喊停！'})
function tick(){let s=random(a);spinningID=s.id;view.foot=s.name;paint()}
tick();rolling=setInterval(tick,125)}
function stop(){if(!rolling)return;clearInterval(rolling);rolling=null;if(!song(spinningID)?.on)return send('home');pick(spinningID);reveal()}
function game(i){project({type:'game',title:modes[i],foot:i===4?'听前奏，猜歌名':'下一句，换你唱！'})}
function interaction(){let a=requests();return '<article><div class="row"><h2 class="grow">带唱互动台</h2>'+btn('展示玩法大厅','menu()','hot')+'</div><small>由带唱员邀请营员回应。以下展示按钮直接切换大屏，揭晓后仍须按 GO。</small><hr><div class="row">'+btn('自由点歌 S','catalog()')+btn('上一页','catalog(category,pageNo-1)')+btn('下一页','catalog(category,pageNo+1)')+btn('心情首页 M','mood()')+'</div><div class="grid">'+cats.map((x,i)=>btn(x,'catalog('+i+')')).join('')+'</div><small>点上方分类展示歌单。听到营员选择后，在左侧预备并揭晓。</small></article><article><h3>二选一 · 举手表决</h3><div class="duo"><select id="A">'+options(a,pair[0])+'</select><select id="B">'+options(a,pair[1]||a[1]?.id)+'</select></div><p class="row">'+btn('展示指定组合','vote()')+btn('随机组合 V','vote(true)')+btn('A 胜出','winner(0)','active')+btn('B 胜出','winner(1)','active')+'</p></article><article><h3>命运抽歌</h3><div class="row"><select id="drawcat"><option value="-1">全部分类</option>'+opt(cats,-1)+'</select>'+btn('滚动 R','spin()')+btn('喊停 Space','stop()','hot')+'</div><small>优先抽取未唱过的歌曲。全唱过后允许重复。</small><hr><div class="row">'+btn('猜歌挑战 G','game(4)')+btn('揭晓预备歌曲','reveal()')+btn('歌词接龙','game(5)')+btn('恢复当前歌词','lyric(Math.max(0,idx))')+'</div></article>'}
function refresh(){if(rolling)send('home');if(!song(prep)?.on)prep=ids()[0]?.id;pair=[];commit();render()}
function switchOn(id){song(id).on=!song(id).on;refresh()}
function del(id){if(confirm('删除《'+song(id).name+'》和歌词？30 天内可在曲库「最近删除」恢复。')){db.songs=db.songs.filter(s=>s.id!==id);db.played=db.played.filter(x=>x!==id);refresh()}}
let editing,source
function edit(id,copy=false){
let s={...base,cat:0,name:'',...song(id)};editing=copy?null:s.uid;source=s;if(copy)s.name+='（副本）'
let field=(k,t)=>'<label>'+t+'<input id="e'+k+'" value="'+esc(s[k])+'"></label>',check=(k,t)=>'<label><input type="checkbox" id="e'+k+'" '+(s[k]?'checked':'')+'> '+t+'</label>'
$('editor').innerHTML='<form id="form"><div class="row"><h2 class="grow">'+(editing?'编辑 '+num(s.id):'新增歌曲')+'</h2>'+btn('取消','cancelEdit();return false')+'<button class="hot">保存歌曲</button></div><div class="grid">'+field('name','歌名 *')+'<label>分类<select id="ecat">'+opt(cats,s.cat)+'</select></label>'+field('artist','歌手')+field('key','Live Key')+field('bpm','BPM')+field('lead','主唱')+field('note','后台备注')+'</div><div class="row">'+check('on','启用')+check('ask','开放点歌')+check('draw','允许随机')+'</div><hr><div class="duo"><div><div class="row"><b>歌词</b><select id="elines">'+[2,3,4].map(n=>'<option '+(s.lines===n?'selected':'')+'>'+n+'</option>').join('')+'</select> 行 / 页 '+check('manual','只按空行分')+'</div><textarea id="elyrics" rows="12" placeholder="[Verse 1]&#10;第一行&#10;第二行&#10;&#10;[Chorus]&#10;副歌第一行">'+esc(s.lyrics)+'</textarea><small>空行强制分页。用 [Verse]、[Chorus]、【副歌】 标段，标记不会投影。手动模式可增删空行拆分或合并页面。</small></div><div><b id="npg"></b><div id="pages"></div></div></div><p class="warn" id="error"></p><button class="hot">保存歌曲</button></form>'
dirty=false;$('editor').showModal();$('form').oninput=()=>{dirty=true;preview()};$('form').onsubmit=e=>{e.preventDefault();saveSong()};preview();if(!id)$('ename').focus()}
function draft(){let s={...source};for(let k of ['name','artist','lead','key','bpm','lyrics','note'])s[k]=$('e'+k).value.trim();for(let k of ['on','ask','draw','manual'])s[k]=$('e'+k).checked;s.cat=+$('ecat').value;s.lines=+$('elines').value;return s}
function preview(){let a=pages(draft());$('npg').textContent='分页预览 · '+a.length+' 页';$('pages').innerHTML=a.map((p,i)=>'<p class="panel" style="white-space:pre-wrap;overflow-wrap:anywhere"><small>'+num(i+1)+' '+esc(p.label)+'</small>\n'+esc(p.text)+'</p>').join('')}
function cancelEdit(){if(!dirty||confirm('放弃未保存的修改？'))$('editor').close()}
$('editor').oncancel=e=>{e.preventDefault();cancelEdit()}
function saveSong(){let s=draft();if(!s.name)return $('error').textContent='请填写歌名'
let t=editing&&db.songs.find(x=>x.uid===editing)
if(t)Object.assign(t,s,{id:t.id,uid:t.uid}),s=t;else{s.id=db.seq++;s.uid=newUid();db.songs.push(s);if(editing)toast('原歌曲已被其他设备删除，已另存为新歌')}
if(s.on)prep=s.id;$('search').value='';$('editor').close();dirty=false;refresh();toast('已保存 · 按 GO 载入最新版本')}
function backup(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));a.download='SST-Sunset-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6000)}
function resetAll(){live=null;idx=-1;prep=ids()[0]?.id;tab=0;filter=-1;$('search').value='';send('home');prev=null;refresh()}
function reset(){if(confirm('开始新场次并清空已唱记录？')){db.played=[];resetAll()}}
async function restore(input){try{let data=JSON.parse(await input.files[0].text()),seen=new Set
if(data.version!==1||!Array.isArray(data.songs)||!Array.isArray(data.played)||typeof data.name!=='string'||!scenes.includes(scenes[data.theme])||!Number.isInteger(data.theme)||![0,1,2].includes(data.ratio)||typeof data.size!=='number'||data.size<3||data.size>22)throw Error()
for(let s of data.songs){if(!Number.isSafeInteger(s.id)||s.id<=0||seen.has(s.id)||!Number.isInteger(s.cat)||!cats[s.cat]||typeof s.name!=='string'||!s.name.trim()||![2,3,4].includes(s.lines)||Object.keys(base).some(k=>typeof s[k]!==typeof base[k]))throw Error();seen.add(s.id)}
if(!Number.isSafeInteger(data.seq)||data.seq<=Math.max(0,...seen)||data.played.some(x=>!seen.has(x)))throw Error()
if(confirm('用备份中的 '+seen.size+' 首歌替换当前曲库和场次？请先导出原曲库。')){if(data.cycle===undefined){data.ratio=2;data.theme=0;data.cycle=false}if(data.songs.length===32&&confirm("导入后补上这六首大颖歌曲？同名歌曲会保留原资料。"))addDior(data);db=data;resetAll();toast('导入完成')}}catch{alert('无法读取，请使用本系统导出的完整 JSON。')}input.value=''}
document.addEventListener('keydown',e=>{
if(e.key==='F8'&&loaded){e.preventDefault();send('black');return}if(!loaded||$('fxpanel').open||e.isComposing||e.repeat)return;let k=e.key.toLowerCase()
if($('editor').open){if((e.ctrlKey||e.metaKey)&&k==='s'){e.preventDefault();saveSong()}return}
if((e.ctrlKey||e.metaKey)&&k==='f'){e.preventDefault();$('search').focus();$('search').select();return}
if(e.ctrlKey||e.metaKey||e.altKey)return
if(e.target.matches('input,textarea,select')){if(k==='escape')e.target.blur();return}
if(k==='['||k===']'){scene(db.theme+(k==='['?-1:1));return}let fn={h:()=>send('home'),l:toggle,t:()=>live&&send('title'),arrowright:()=>lyric(idx+1),arrowleft:()=>lyric(idx-1),' ':()=>rolling?stop():lyric(idx+1),c:()=>jump(/^(chorus|副歌)/i),b:()=>jump(/^(bridge|桥段|过桥)/i)}[k]
if(view.type!=='menu'&&!rolling&&[' ','arrowleft','arrowright','c','b','l','t'].includes(k)&&!['lyrics','title','blank'].includes(view.type)){if(k===' ')e.preventDefault();return}if(rolling&&k===' '){e.preventDefault();stop();return}if(view.type==='menu'&&view.items?.[0]?.id&&[' ','arrowleft','arrowright'].includes(k)){e.preventDefault();catalog(category,pageNo+(k==='arrowleft'?-1:1));return}if(view.type==='menu'&&[' ','arrowleft','arrowright','c','b','l','t'].includes(k)){e.preventDefault();return}if(tab===1)fn=({s:()=>catalog(),m:mood,v:()=>vote(true),r:spin,g:()=>game(4)}[k]||fn)
if(/^[1-9]$/.test(k)&&tab===0&&['lyrics','title','blank'].includes(view.type))fn=()=>jump(+k)
if(fn){e.preventDefault();fn()}})
init()
