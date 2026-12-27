// The control page, moved unchanged from Sunset-Live-v4.html. It is a classic script on purpose: its functions and
// script-level variables are globals that the inline onclick handlers rely on. Shared logic comes from window.Sunset
// (app/src/main.ts); Phase 3 replaces this file with Svelte components.
// db, tab, view, live, idx, prep, loaded, scenes, userSc, pair, filter, editing, trash, storage, cloudText, led, message and search live in the shared store (app/src/state/app.svelte.ts);
// here they are window accessors with the same names. They hold proxies: use plain() before sending them anywhere.
// Everything on screen is Svelte (app/src/ui/) and follows the store by itself; edit, saveSong, cancelEdit and config
// (the song editor and the 转场 panel) come from there too. This script has the actions, the shortcuts and the sync messages. The preview frame itself (#screen) is still drawn here, by paint().
const bundle=JSON.parse(document.getElementById('pack').textContent)
let keyStore='sunset.share.'+bundle.id
// Cloud sync: songs are saved to the shared database, with a copy on this device for offline use.
let syncW=null,cloud=null,cloudApi='',syncState=null,pushT
function newUid(){return Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16).padStart(8,'0')).join('')}
function stamp(){let seen=new Set,fresh=false;for(let s of db.songs){if(!s.uid||seen.has(s.uid)){s.uid=newUid();fresh=true}seen.add(s.uid)}return fresh}
function keepSync(){if(!syncState)return;let k=keyStore+'#sync';try{localStorage.setItem(k,JSON.stringify(syncState))}catch{}if(storeDB)try{storeDB.transaction('data','readwrite').objectStore('data').put(syncState,k)}catch{}}
// The LED is its own page (/led), drawn in its own window from small messages over BroadcastChannel, so work on
// this page never makes it stutter. It answers with a heartbeat (「LED 已连接」), keeps the last frame if this page
// reloads, and asks for the current frame when it opens or reloads. One LED window per control tab, as before.
const ledOwner=(()=>{let k='sunset.ctl';try{let v=sessionStorage.getItem(k);if(!v){v=newUid().slice(0,12);sessionStorage.setItem(k,v)}return v}catch{return newUid().slice(0,12)}})()
const ledRun=newUid().slice(0,8),ledCh='BroadcastChannel' in window?new BroadcastChannel('sunset-led'):null
let ledSeq=0,ledSeen=0
function ledOn(){return Date.now()-ledSeen<3500}
function ledPost(m){try{ledCh?.postMessage({...m,from:ledOwner})}catch{}}
function ledFrame(html=slide(view)){ledPost({t:'frame',run:ledRun,seq:++ledSeq,html,v:{type:view.type,title:view.title},o:{cls:scClass(db.theme),ratio:db.ratio,motion:db.motion,rules:rules(),warm:scenes.map((_,i)=>scClass(i))}})}
function ledImages(){let map={};for(let id of userUrl.keys())map['su'+id.slice(0,16)]=id;ledPost({t:'images',map})}
async function ledFiles(ids){let files={};for(let id of ids){let u=userUrl.get(id);if(u)try{files[id]=await (await fetch(u)).blob()}catch{}}if(Object.keys(files).length)ledPost({t:'files',files})}
if(ledCh)ledCh.onmessage=e=>{let m=e.data;if(!m||m.c!==ledOwner)return
if(m.t==='bye'){ledSeen=0;state();return}
let was=ledOn();ledSeen=Date.now()
if(m.t==='hello'){ledImages();if(loaded)ledFrame()}
if(m.t==='need')ledFiles(m.ids)
if(!was)state()}
setInterval(()=>{if(ledSeen&&!ledOn()){ledSeen=0;state()}},1000)


const $=id=>document.getElementById(id),{esc,num,plain}=Sunset,cats=Sunset.CATS,modes=['自由点歌','心情点歌','二选一','命运抽歌','猜歌挑战','歌词接龙']
const titles='找自己|稻香|微笑|夏天的风|陪我看日出|普通朋友|阿呆|恋爱ing|平行的冒险|创作很爽|阳光宅男|当你|简单爱|几分之几|小幸运|蒲公英的约定|不就是哭吗|如果可以|花海|与法同行|奔跑的稻草人|倔强|逆光|星辰大海|Kampung Girl 普通人|恒星不忘|知足|当下的星空|生命中的朋友|干杯|如果我们不曾相遇|人醒着不过一万多天'.split('|')
const base=Sunset.BASE_SONG
const builtin=['河畔落日','雨林萤火','橙浪夏日','雨夜霓虹','水墨远山','风筝花田','流光舞台','像素营火','海岸列车','极光星湖'],B=builtin.length
// Backgrounds users add (shared through the cloud) come after the built-in ten. A scene's CSS class is tied to the image, not its position.
scenes=[...builtin]
let userUrl=new Map,cssDirty=false
function scClass(t){if(t<B)return 'sc'+t;let u=userSc[t-B];return u?'su'+u.id.slice(0,16):'sc0'}
function darkScene(t){return t<B?[1,3,6,7,9].includes(t):!!userSc[t-B]?.dark}
function pin(){db.img=db.theme>=B?userSc[db.theme-B]?.id||null:null}
function setUserScenes(list){
let id=db.theme>=B?db.img||userSc[db.theme-B]?.id:null
userSc=list;scenes=[...builtin,...list.map(x=>x.name)]
if(id){let i=list.findIndex(x=>x.id===id),t=i<0?0:B+i;if(t!==db.theme){db.theme=t;pin();save()}}
else if(db.theme>=scenes.length){db.theme=0;save()}}
function gotImage(m){if(userUrl.has(m.id))return;let url=URL.createObjectURL(m.blob);userUrl.set(m.id,url);new Image().src=url;sceneCssSoon()}
// Style changes wait until no transition is running, like other remote changes. Rules for deleted images stay, so a picture on the LED never blanks.
function sceneCssSoon(){if(cssDirty)return;cssDirty=true;still(()=>{cssDirty=false;let css='';for(let [id,url] of userUrl)css+='.su'+id.slice(0,16)+'{background-image:url('+url+')}\n'
$('usersc').textContent=css;ledImages()})}
// Runs fn once no transition or song spin is on screen, in idle time, so remote changes never disturb the LED.
function still(fn){let moving=[$('screen')].some(el=>el&&el.getAnimations({subtree:true}).some(a=>a.effect?.getTiming().iterations!==Infinity))
if(moving||rolling)return setTimeout(()=>still(fn),300);(window.requestIdleCallback||setTimeout)(fn,{timeout:1000})}
function addImages(input){let files=[...input.files].filter(f=>/^image\//.test(f.type));input.value=''
if(!syncW)return toast('需要连接云端才能添加背景图')
for(let f of files){if(f.size>40e6){toast('《'+f.name+'》太大');continue}syncW.postMessage({t:'addImage',file:f,name:f.name})}
if(files.length)toast('正在压缩并上传背景图…')}
function removeImage(id){if(syncW&&confirm('删除这张背景图？所有设备都会删除，30 天内可在「最近删除的背景」恢复。'))syncW.postMessage({t:'delImage',id})}
function scene(i){let n=scenes.length;db.theme=(i%n+n)%n;pin();commit();paint()}
function cycle(){db.cycle=!db.cycle;commit()}
const initial32=()=>({version:1,seq:33,played:[],theme:0,cycle:false,ratio:2,size:10,motion:true,name:'三圣佛堂 · 第20届青少年欢喜成长营',songs:titles.map((name,i)=>({...base,id:i+1,name,cat:[7,11,16,19,25,32].findIndex(v=>i<v)}))})
function addDior(d){
const extra=['大人的快乐','过了几天','有天会再相见','花期不同','Proud of Myself','给我的 Crush']
const norm=x=>x.toLowerCase().replace(/\s/g,'')
extra.forEach((name,i)=>{if(!d.songs.some(s=>norm(s.name)===norm(name)))d.songs.push({...base,id:d.seq++,name,cat:[5,3,5,4,4,2][i],artist:i===1?'DIOR 大颖 × 郭家玮':'DIOR 大颖'})})
return d}
const initial=()=>addDior(initial32())
db=initial()
let prev=null,rolling,pageNo=0,category=-1,storeDB
const song=id=>db.songs.find(s=>s.id===+id),ids=()=>db.songs.filter(s=>s.on)
function toast(t){Sunset.toast(t)}
function save(){
if(!loaded)return
try{localStorage.setItem(keyStore,JSON.stringify(db));storage='本机已保存'}catch{storage='请导出备份'}
if(storeDB)try{let tx=storeDB.transaction('data','readwrite');tx.objectStore('data').put(plain(db),keyStore);tx.oncomplete=()=>{storage='本机已保存';state()};tx.onabort=()=>{storage='请导出备份';state()}}catch{}
state()}
function state(){led=ledOn()}
async function init(){
let data
try{storeDB=await new Promise((ok,no)=>{let r=indexedDB.open('SunsetSST1',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>ok(r.result);r.onerror=no});data=await new Promise((ok,no)=>{let r=storeDB.transaction('data').objectStore('data').get(keyStore);r.onsuccess=()=>ok(r.result);r.onerror=no})}catch{}
try{let copy=JSON.parse(localStorage.getItem(keyStore));if(copy&&(!data||copy.time>=data.time))data=copy}catch{}
if(bundle.data)db=bundle.data;if(data)db=data;let fresh=stamp();prep=ids()[0]?.id;loaded=true;if(fresh)save();storage=data?'已载入曲库':'内置曲库';paint();render()
let stored=null;try{stored=await new Promise((ok,no)=>{let r=storeDB.transaction('data').objectStore('data').get(keyStore+'#sync');r.onsuccess=()=>ok(r.result);r.onerror=no})}catch{}
if(!stored)try{stored=JSON.parse(localStorage.getItem(keyStore+'#sync'))}catch{}
startSync(stored)}
function startSync(stored){
cloudApi=/^https?:$/.test(location.protocol)?location.origin:''
if(!cloudApi)return
cloud=stored?.cloud||null;syncState=stored
let init={t:'init',api:cloudApi,cloud,sync:stored,fileH:origin(),local:{name:db.name,songs:plain(db.songs)}}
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
if(m.t==='trash')trash=m
if(m.t==='restored'){toast(m.error||'已恢复，所有设备会同步更新');if(!m.error)setTimeout(loadTrash,1200)}}
function loadTrash(){if(!syncW){trash={error:1};return};syncW.postMessage({t:'trash'})}
function restoreSong(uid){syncW?.postMessage({t:'restoreSong',uid})}
function restoreImage(id){syncW?.postMessage({t:'restoreImage',id})}
function pushLocal(){if(!syncW)return;clearTimeout(pushT);pushT=setTimeout(()=>syncW.postMessage({t:'local',local:{name:db.name,songs:plain(db.songs)}}),300)}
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
if(tab===2||tab===1&&!document.activeElement?.matches('select'))body();state()
if(copies.length)toast('同步冲突，已另存《'+copies.join('》《')+'》')
syncW.postMessage({t:'applied',ok,local:{name:db.name,songs:plain(db.songs)},rows:m.late?m.ops.filter(o=>o.row&&ok.includes(o.uid)).map(o=>o.row):undefined})})}
function nextNo(){return Math.max(db.seq,...db.songs.map(x=>x.id+1))}
function move(s,no){let old=s.id;if(old===no)return;let c=db.songs.find(x=>x!==s&&x.id===no);if(c)move(c,nextNo())
s.id=no;db.played=db.played.map(x=>x===old?no:x);if(prep===old)prep=no;pair=pair.map(x=>x===old?no:x);if(live?.uid===s.uid)live.id=no;db.seq=Math.max(db.seq,no+1)}
function commit(){stamp();db.time=Date.now();save();pushLocal()}
const pages=Sunset.pages
function slide(v){return Sunset.renderSlide(v,{eventName:db.name,size:db.size,dark:darkScene(db.theme)})}
// Drawing and transitions are shared with the LED page (app/src/shared/frame.ts).
function rules(){return Sunset.rules(db.fx)}
function offFx(){db.motion=!db.motion;commit();if(!db.motion){{Sunset.finishAll($('screen'));ledPost({t:'finish'})}}}
function drawFrame(el,html,v=view,theme=db.theme,custom=null){Sunset.drawFrame(el,html,v,{cls:scClass(theme),ratio:db.ratio,motion:db.motion,rules:rules(),custom,warm:el&&el.id!=='tryframe'?scenes.map((_,i)=>scClass(i)):null,warmAfter:Sunset.synced})}


function paint(){
let html=slide(view);$('screen').style.aspectRatio=db.ratio===2?'7/4':db.ratio?'2/1':'16/9';$('screen').style.setProperty('--ar',db.ratio===2?1.75:db.ratio?2:16/9);drawFrame($('screen'),html)
ledFrame(html);state()}

// Opened without a link back to this page (noopener), so the browser runs it on its own thread: a busy control page
// cannot make the LED stutter. Without that link, the heartbeat tells whether it opened and whether it is still open.
let ledOpened=0
function openLED(){
if(ledOn()){ledPost({t:'focus'});return toast('LED 窗口已打开')}
if(Date.now()-ledOpened<5000)return
ledOpened=Date.now()
window.open('/led?c='+encodeURIComponent(ledOwner),'_blank','popup,noopener,width=1120,height=630')
toast('将新窗口移到 LED，双击画面全屏')
setTimeout(()=>{if(!ledOn())toast('LED 窗口没有打开：请允许浏览器弹出窗口，再点击打开 LED')},5000)}
window.onresize=()=>{if(loaded)paint()}
function project(v){clearInterval(rolling);rolling=null;prev={view,live,idx};view=v;paint()}
function send(type){project({type,s:live});if(tab===0)body()}
function undo(){if(!prev)return;clearInterval(rolling);rolling=null;let p=prev;prev={view,live,idx};({view,live,idx}=p);paint();render()}
function pick(id){prep=id;if(tab===1)body()}
function reveal(){if(song(prep))project({type:'reveal',s:{...song(prep)}})}
function go(){let s=song(prep);if(!s?.on)return
if(db.cycle&&live&&live.id!==s.id){db.theme=(db.theme+1)%scenes.length;pin()}
project({type:'title',s:{...s}});live={...s};idx=-1;if(!db.played.includes(prep))db.played.push(prep);commit();tab=0;render()}
function lyric(i){let pg=pages(live);if(!pg[i])return toast(pg.length?'已到首尾':'请先选歌并补充歌词')
project({type:'lyrics',text:pg[i].text,s:live});idx=i;if(tab!==0){tab=0;render()}else body();follow(i)}
// Keeps the current lyric card and the next one in view, scrolling the tab content smoothly only when they get near its edge.
function follow(i){let c=document.querySelectorAll('.tile'),a=c[i];if(!a)return;let n=c[i+1]||a,box=$('body')
if(box.scrollHeight<=box.clientHeight){a.scrollIntoView({block:'nearest'});return} // phones: the page scrolls, not the tab content
let r=box.getBoundingClientRect(),m=24,top=a.getBoundingClientRect().top,bot=n.getBoundingClientRect().bottom
let d=i===0?-box.scrollTop:bot>r.bottom-m?Math.min(bot-r.bottom+m,top-r.top-m):top<r.top+m?top-r.top-m:0 // page 1: back to the top, with the song name and buttons
if(d)box.scrollBy({top:d,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
function jump(x){let p=pages(live),i=p.findIndex(a=>typeof x==='number'?a.part===x:x.test(a.label));if(i<0)return toast('没有对应段落');lyric(i)}
function render(){body();state()}
function demo(){let s={...base,id:0,name:'歌词试投',lyrics:'[Verse]\n夕阳落在窗边\n我们轻轻唱一遍\n[Chorus]\n今天和你一起唱过的这一首歌\n明天还记得吗'};project({type:'title',s});live=s;idx=-1;lyric(0)}
// The tabs are Svelte (app/src/ui/body.ts); this draws the open one, afresh except for 现场.
function body(){Sunset.showTab(tab)}
function toggle(){if(!live)return;if(view.type==='lyrics')send('blank');else lyric(Math.max(0,idx))}
function applyStyle(){Object.assign(db,{name:$('event').value,ratio:+$('ratio').value,size:Math.max(3,Math.min(22,+$('size').value||10))});pin();commit();paint()}
function requests(){return ids().filter(s=>s.ask)}
function tiles(arr,title,foot){project({type:'menu',items:arr.map(name=>({name})),title,foot})}
function menu(){tiles(modes,'今天，我们怎么玩？','告诉带唱员你的选择')}
function mood(){tiles(cats,'现在是什么心情？','选一个心情，告诉带唱员')}
function catalog(c=-1,k=0){
let a=requests().filter(s=>c<0||s.cat===c);if(!a.length)return toast('本分类没有开放歌曲')
category=c;let n=Math.ceil(a.length/8);pageNo=(k+n)%n;project({type:'menu',title:(cats[c]||'自由点歌')+'　'+(pageNo+1)+' / '+n,items:a.slice(pageNo*8,pageNo*8+8),foot:'举手告诉带唱员歌名或编号'});body()}
function turn(d){catalog(category,pageNo+d)}
function random(a){return a[Math.floor(Math.random()*a.length)]}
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
function refresh(){if(rolling)send('home');if(!song(prep)?.on)prep=ids()[0]?.id;pair=[];commit();render()}
function switchOn(id){song(id).on=!song(id).on;refresh()}
function del(id){if(confirm('删除《'+song(id).name+'》和歌词？30 天内可在曲库「最近删除」恢复。')){db.songs=db.songs.filter(s=>s.id!==id);db.played=db.played.filter(x=>x!==id);refresh()}}
function resetAll(){live=null;idx=-1;prep=ids()[0]?.id;tab=0;filter=-1;search='';send('home');prev=null;refresh()}
function reset(){if(confirm('开始新场次并清空已唱记录？')){db.played=[];resetAll()}}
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
