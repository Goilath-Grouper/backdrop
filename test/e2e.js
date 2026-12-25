// Runs the real app with a fake YouTube player. Usage: electron test/e2e.js
const { app, session, BrowserWindow, protocol, net } = require('electron'); const http=require('http'),fs=require('fs'),os=require('os'),path=require('path');
const OUT=process.env.OUT||os.tmpdir(); process.env.BACKDROP_DATA=fs.mkdtempSync(path.join(os.tmpdir(),'bd-'));
const MOCK=`window.YT={Player:class{constructor(id,o){this.e=o.events;this.s=-1;this.t=0;this.d=4;this.m=true;window.P=this;setTimeout(()=>this.e.onReady({target:this}),50);
setInterval(()=>{if(this.s===1){this.t+=.1;if(this.t>=this.d)this.st(0)}},100)}
st(x){if(this.s!==x){this.s=x;this.e.onStateChange({data:x})}}
loadVideoById(a){this.pl=null;this.v=a.videoId;{const f=document.createElement('iframe');f.src='https://www.youtube.com/embed/'+this.v;f.allow='autoplay';document.getElementById('box').replaceChildren(f)}this.t=a.startSeconds||0;this.s=-1;(window.LOG=window.LOG||[]).push(this.v);document.body.style.background='#357';setTimeout(()=>this.v.startsWith('BAD')?this.e.onError({data:150}):this.st(1),50)}
cuePlaylist(a){setTimeout(()=>{if(a.list==='PLgood')this.pl=['vid00000001','BAD00000002','vid00000003'];else if(a.list.length>20)this.pl=[1,2,3,4,5,6].map(n=>a.list.slice(2,12).replace(/-/g,'_')+n);this.st(5)},100)}
getPlaylist(){return this.pl}mute(){this.m=true}unMute(){this.m=false}setVolume(v){this.vol=v}pauseVideo(){this.st(2)}playVideo(){if(this.s!==-1)this.st(1)}
seekTo(t){this.t=t;this.seeks=(this.seeks||0)+1}getPlayerState(){return this.s}getDuration(){return this.d}getCurrentTime(){return this.t}getVideoData(){return{title:'Title '+this.v}}}};onYouTubeIframeAPIReady()`;
// A player page with real audio: equal 62 Hz, 1 kHz and 8 kHz tones
const EMBED=`<!DOCTYPE html><video loop></video><script>const R=44100,N=R,b=new DataView(new ArrayBuffer(44+N*2));const S=(o,s)=>[...s].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt()));S(0,'RIFF');b.setUint32(4,36+N*2,true);S(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,R,true);b.setUint32(28,R*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);S(36,'data');b.setUint32(40,N*2,true);
for(let i=0;i<N;i++)b.setInt16(44+i*2,1500*[62,1000,8000].reduce((a,f)=>a+Math.sin(6.28318530718*f*i/R),0),true);const v=document.querySelector('video');v.src=URL.createObjectURL(new Blob([b],{type:'audio/wav'}));v.play();
window.measure=async()=>{const e=window.__backdropEq;if(!e)return null;const a=e.ctx.createAnalyser();a.fftSize=16384;a.smoothingTimeConstant=0;e.out.connect(a);await new Promise(r=>setTimeout(r,900));const d=new Float32Array(a.frequencyBinCount);a.getFloatFrequencyData(d);const at=f=>{const k=Math.round(f*16384/e.ctx.sampleRate);return Math.max(...d.slice(k-3,k+4))};const o=[62,1000,8000].map(at);e.out.disconnect(a);return o.map(x=>+(x-o[1]).toFixed(1)).concat(+o[1].toFixed(1))}</script>`;
const wait=ms=>new Promise(r=>setTimeout(r,ms)); let bad=0; const ok=(c,m,x)=>{console.log((c?'ok   ':'FAIL ')+m+(c?'':' '+JSON.stringify(x)));if(!c)bad++};
process.on('uncaughtException',e=>{console.log('EXC',e);app.exit(3)});process.on('unhandledRejection',e=>{console.log('REJ',e);app.exit(2)});
app.whenReady().then(()=>{const mock=(S)=>{};http.createServer((q,r)=>{r.setHeader('content-type','text/javascript');r.end(MOCK)}).listen(0,'127.0.0.1',function(){const p=this.address().port;
 for(const S of [session.defaultSession,session.fromPartition('persist:browse')])S.webRequest.onBeforeRequest((d,cb)=>cb(S===session.defaultSession&&/iframe_api/.test(d.url)?{redirectURL:'http://127.0.0.1:'+p+'/'}:{cancel:S===session.defaultSession&&/^https:/.test(d.url)&&!/ytimg/.test(d.url)}))})});
app.whenReady().then(()=>session.fromPartition('persist:browse').protocol.handle('https',(r)=>r.url.includes('/embed/')?new Response(EMBED,{headers:{'content-type':'text/html'}}):r.url.includes('iframe_api')?new Response(MOCK,{headers:{'content-type':'text/javascript'}}):new Response('<!DOCTYPE html><title>'+(r.url.includes('playlist')?'My Mix - YouTube Music':'YouTube Music')+'</title><body style="background:#111;color:#fff">'+r.url,{headers:{'content-type':'text/html'}})));
require('../src/main.js');
async function part3({ui,U,shot,add,st}){
 const {dialog,net,powerMonitor}=require('electron'),os=require('os');const realCpus=os.cpus;let idle=0;os.cpus=()=>{idle+=1000;return[{times:{user:0,nice:0,sys:0,idle,irq:0}}]}; // this machine's own load must not switch the saver on
 const wins=()=>BrowserWindow.getAllWindows().filter(w=>w!==ui);const J=(w,c)=>w.webContents.executeJavaScript(c);let s;
 const until=async(f,ms=9000)=>{for(let i=0;i<ms/150;i++){s=await st();if(await f(s))return true;await wait(150)}return false};const tab=k=>U(`document.getElementById('tab-${k}').click()`);const C=(...a)=>U(`app.call(${a.map(x=>JSON.stringify(x)).join(',')})`);
 const w=()=>wins().find(x=>x.getBounds().width>400),mw=()=>wins().find(x=>x.getBounds().width===356);
 let give=['/tmp/v/City rain.mp4','/tmp/v/Bars.webm'];dialog.showOpenDialog=async()=>({canceled:false,filePaths:give});await C('addFiles');await until(s=>s.status.kind==='playing');const city=s.videos.find(v=>/City/.test(v.title)).id,bars=s.videos.find(v=>/Bars/.test(v.title)).id;
 // fade
 await C('play',bars);await wait(250);ok(await J(w(),"$('veil').className==='on'&&cfg.src.endsWith('"+city+"')"),'old video stays while fading');ok(await until(async()=>await J(w(),"$('veil').className===''&&cfg.src.endsWith('"+bars+"')")),'fades into the new one');
 // look
 await U(`{const e=document.getElementById('lb');e.value=60;e.oninput();const f=document.getElementById('lf');f.value=4;f.oninput()}`);await wait(300);ok((await J(w(),'film.style.filter')).includes('brightness(60%)')&&(await J(w(),'film.style.filter')).includes('blur(4px)'),'picture adjusted',await J(w(),'film.style.filter'));
 await C('play',city);await wait(900);ok(!(await J(w(),'film.style.filter')),'only that wallpaper');await C('play',bars);await wait(900);await shot('p3-walls');await U(`document.getElementById('lookreset').click()`);await wait(300);ok(!(await J(w(),'film.style.filter')),'reset look');
 // themes
 await tab('lookp');await U(`document.querySelector('[data-name=blue]').click()`);await wait(300);s=await st();ok(s.theme.name==='blue'&&(await U(`getComputedStyle(document.body).backgroundColor`))!=='rgb(125, 15, 25)','theme changes the app');ok(await J(w(),"getComputedStyle(document.documentElement).getPropertyValue('--go')!=='#f4c550'"),'and the desktop');
 // clock and weather
 const real=net.fetch;net.fetch=async u=>/geocoding/.test(u)?new Response(JSON.stringify({results:[{name:'Detroit',admin1:'Michigan',country_code:'US',latitude:42.33,longitude:-83.05}]})):/forecast/.test(u)?(net.last=u,new Response(JSON.stringify({current:{temperature_2m:28.6,weather_code:73}}))):real(u);
 await U(`document.getElementById('clockon').click();document.getElementById('clockweather').click()`);await wait(300);await U(`document.getElementById('placeq').value='Detroit';document.getElementById('placeform').requestSubmit()`);await wait(500);await U(`document.querySelector('#places button').click()`);
 ok(await until(async()=>/29° Snow/.test(await J(w(),"$('clock').textContent"))),'clock with weather',await J(w(),"$('clock').textContent"));ok(/fahrenheit/.test(net.last)&&/^\d?\d:\d\d(AM|PM)/.test(await J(w(),"$('clock').textContent")),'12-hour and Fahrenheit');await shot('p3-look');await wait(600);fs.writeFileSync(path.join(OUT,'p3-desktop.png'),(await w().webContents.capturePage()).toPNG());
 await U(`document.querySelector('[data-name=custom]').click()`);await C('set','theme',{name:'custom',base:'#ffffff',accent:'#003300'});await wait(300);ok(await U(`Theme.contrast(getComputedStyle(document.documentElement).getPropertyValue('--text').trim(),getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())>=4.5`),'odd custom colors stay readable');await C('set','theme',{name:'black',base:'#7d0f19',accent:'#f4c550'});await tab('setp');await shot('p3-black');await C('set','theme',{name:'red',base:'#7d0f19',accent:'#f4c550'});
 // own music
 give=['/tmp/v/Song A.mp3','/tmp/v/Song B.flac'];await tab('soundp');await U(`document.getElementById('addMusic').click()`);ok(await until(s=>s.musicOn&&s.musicNow.status.kind==='playing'),'own song plays',s.musicNow);ok(s.musicNow.video.title==='Song A'&&!mw().isVisible()&&!(await J(mw(),'film.muted')),'out of sight but heard',[s.musicNow.video,mw().isVisible()]);
 ok(await until(s=>s.musicNow.video.title==='Song B',7000),'next song follows',s.musicNow.video);ok(await until(s=>s.musicNow.video.title==='Song A',7000),'and starts over');await C('set','hideOwn',false);await wait(300);ok(mw().isVisible()&&(await J(mw(),"$('label').textContent"))==='Song A','player can be shown');await C('set','hideOwn',true);ok(!s.videos.filter(v=>v.audio).some(v=>s.current===v.id),'never a wallpaper');
 // random songs as the wallpaper
 await U(`document.getElementById('random').click()`);ok(await until(s=>s.current==='radio'&&s.on&&s.status.kind==='playing'),'random song becomes the wallpaper',[s.current,s.status]);
 ok(!s.musicOn&&!mw()&&s.sound&&!(await J(w(),'P.m'))&&(await J(w(),'cfg.id'))===s.now.id,'heard from the wallpaper, separate music stopped');ok(await U(`!document.getElementById('walls').hidden&&document.getElementById('title').textContent.startsWith('Title ')&&!document.getElementById('keep').hidden`),'shown on the first tab');await shot('p3-random');
 const r1=s.now.id;await U(`document.getElementById('keep').click()`);await wait(300);s=await st();ok(s.videos.some(v=>v.id===r1&&!v.music)&&await U(`document.getElementById('keep').textContent==='Kept'`),'kept as a wallpaper');
 await U(`document.getElementById('next').click()`);ok(await until(s=>s.status.kind==='playing'&&s.now&&s.now.id!==r1),'next gives another');const r2=s.now.id;ok(await until(s=>s.now&&s.now.id!==r2,8000),'moves on by itself when a song ends');
 await U(`document.getElementById('off').click()`);await wait(300);await U(`document.getElementById('off').click()`);ok(await until(s=>s.current==='radio'&&s.status.kind==='playing'),'turns off and on');await C('play',bars);await wait(700);await C('set','randomAs','music');
 // random songs as separate music
 await U(`document.getElementById('random').click()`);ok(await until(s=>s.musicOn&&s.musicNow.video.radio&&s.musicNow.status.kind==='playing'),'random song plays',s.musicNow);const one=s.musicNow.now.id;ok(mw().isVisible(),'YouTube player visible');
 await U(`{const e=document.getElementById('genre');e.value='rock';e.onchange();document.getElementById('random2').click()}`);ok(await until(s=>s.radio==='rock'&&s.musicNow.status.kind==='playing'&&s.musicNow.now.id.startsWith('nPDJT0PNi8')),'genre respected',s.musicNow);await U(`document.getElementById('mkeep').click()`);await wait(300);s=await st();const kept=s.musicNow.now.id;ok(s.videos.some(v=>v.id===kept&&v.music),'song kept');await shot('p3-sound');
 const seen=new Set();for(let i=0;i<5;i++){s=await st();seen.add(s.musicNow.now&&s.musicNow.now.id);await U(`document.getElementById('mnext').click()`);await wait(700)}ok(seen.size===5,'no quick repeats',[...seen]);
 // sleep timer
 const now=Date.now;await C('sleep',15);s=await st();ok(s.sleep===15,'timer set',s.sleep);Date.now=()=>now()+15*60000-9000;await wait(1300);ok((await J(mw(),'P.vol'))<30,'sound fading',await J(mw(),'P.vol'));Date.now=()=>now()+15*60000+100;await wait(1300);s=await st();ok(!s.musicOn&&!s.sound&&s.on,'music off, wallpaper on');Date.now=now;await C('set','sound',true);
 // performance
 await C('play','');await add('https://youtu.be/single00001');await until(s=>s.status.kind==='playing');const W0=await J(w(),"$('box').offsetWidth");powerMonitor.isOnBatteryPower=()=>true;await wait(1300);const M=JSON.parse(await J(w(),"JSON.stringify([$('box').offsetWidth,$('box').getBoundingClientRect().width,cfg.light,cfg.src,innerWidth,innerHeight,cfg.inset,$('box').style.transform])"));s=await st();console.log('     light',W0,JSON.stringify(M),s.saver,s.onBatteryNow);ok(await J(w(),"$('box').offsetWidth")<W0*0.6&&Math.abs(await J(w(),"$('box').getBoundingClientRect().width")-W0)<4,'lighter picture, same size on screen');await C('set','onBattery','pause');await wait(400);s=await st();ok(s.status.why==='saver','pauses on battery',s.status);powerMonitor.isOnBatteryPower=()=>false;await wait(1300);s=await st();ok(s.status.kind==='playing','back on power');
 const cpus=os.cpus;let k=0;os.cpus=()=>{k+=1000;return[{times:{user:k,nice:0,sys:0,idle:0,irq:0}}]};await wait(12500);s=await st();ok(s.saver==='light','notices a busy PC',s.saver);os.cpus=cpus;
 // apps
 await C('play',bars);await wait(700);globalThis.testApps=['Backdrop.exe','UnrealEditor.exe','explorer.exe'];await tab('setp');await wait(300);s=await st();ok(JSON.stringify(s.openNow)==='["UnrealEditor.exe"]','lists open apps',s.openNow);globalThis.testApps=[];await C('rule','UnrealEditor.exe','v:'+city);await wait(3500);s=await st();ok(s.current===bars,'nothing until it opens');globalThis.testApps=['unrealeditor.exe'];ok(await until(s=>s.current===city&&!!s.ruleNow),'switches when the app opens');await shot('p3-settings');globalThis.testApps=[];ok(await until(s=>s.current===bars&&!s.ruleNow),'goes back when it closes');
 globalThis.testApps=['UnrealEditor.exe'];await until(s=>s.current===city);await C('play','single00001');await wait(3600);s=await st();ok(s.current==='single00001','your own pick wins',s.current);globalThis.testApps=[];await wait(3500);s=await st();ok(s.current==='single00001','and stays');
 // backup
 const f=path.join(os.tmpdir(),'bk.json');dialog.showSaveDialog=async()=>({canceled:false,filePath:f});await U(`document.getElementById('backup').click()`);await wait(300);ok((await U(`document.getElementById('backmsg').textContent`))==='Backup saved.','backup saved');const n=(await st()).videos.length;await C('remove',city);await C('newGroup','Temp');await C('set','volume',5);
 give=[f];dialog.showMessageBox=async()=>({response:1});await C('restore');s=await st();ok(s.videos.length===n-1,'cancel changes nothing');dialog.showMessageBox=async()=>({response:0});await U(`document.getElementById('restore').click()`);ok(await until(s=>s.videos.length===n&&s.volume===50&&!s.groups.length),'restored',[s.videos.length,s.volume]);ok(await until(s=>s.status.kind==='playing'),'plays again after restore',s.status);
 fs.writeFileSync(f,'{"a":1}');await U(`document.getElementById('restore').click()`);await wait(300);ok(/isn't a Backdrop/.test(await U(`document.getElementById('backerr').textContent`)),'wrong file refused');
 await U(`document.getElementById('goMusic')`);ui.setSize(640,760);for(const k of['walls','soundp','lookp','setp']){await tab(k);await wait(100);ok(await U('document.documentElement.scrollWidth<=innerWidth'),'narrow '+k)}
}
async function part2({ui,U,shot,add,st}){
 const {dialog,screen,globalShortcut}=require('electron');const wins=()=>BrowserWindow.getAllWindows().filter(w=>w!==ui);const J=(w,c)=>w.webContents.executeJavaScript(c);let s;
 const until=async(f,ms=8000)=>{for(let i=0;i<ms/150;i++){s=await st();if(await f(s))return true;await wait(150)}return false};const tab=k=>U(`document.getElementById('tab-${k}').click()`);
 // own files
 let give=['/tmp/v/City rain.mp4','/tmp/v/Bars.webm','/tmp/v/notes.txt'];dialog.showOpenDialog=async()=>({canceled:false,filePaths:give});
 await U(`document.getElementById('addFiles').click()`);ok(await until(s=>s.status.kind==='playing'&&s.videos.length===2),'video file plays',s&&s.status);
 const w=()=>wins().find(x=>x.getBounds().width>400&&x.getBounds().width!==600);const city=s.videos.find(v=>/City/.test(v.title)).id,bars=s.videos.find(v=>/Bars/.test(v.title)).id;
 ok(s.current===city&&s.link==='','first file chosen, no web link',s.link);ok(await until(s=>s.videos.every(v=>v.thumb>0)),'pictures drawn for files',s.videos.map(v=>v.thumb));ok(Math.abs(s.videos.find(v=>v.id===bars).ar-4/3)<.01,'shape read from file');await wait(500);ok(await U(`[...document.querySelectorAll('#grid img')].length===2&&[...document.querySelectorAll('#grid img')].every(i=>i.naturalWidth>100)&&document.getElementById('shot').naturalWidth>100`),'file pictures really show');
 ok(!(await J(w(),'apiAsked')),'no YouTube needed for files');await wait(3500);ok(await J(w(),'!film.paused&&film.currentTime<3.1&&loadedSeq===cfg.seq'),'file loops');
 ok(await J(w(),'film.muted'),'file silent at first');await U(`document.getElementById('sound').click()`);await wait(300);ok(await J(w(),'!film.muted&&film.volume===0.5'),'file sound');
 // server only answers with the key
 const base=s.media;const code=(u,h)=>new Promise(r=>http.get(u,{headers:h||{}},x=>{x.resume();r(x.statusCode)}));ok(await code(base+'/f/'+city)===200&&await code(base+'/f/'+city,{range:'bytes=5-9'})===206,'serves file and ranges');
 ok(await code(base.replace(/[0-9a-f]{36}$/,'0'.repeat(36))+'/f/'+city)===404&&await code(base+'/f/'+city,{host:'evil.example'})===404&&await code(base+'/f/..%2f..%2fetc')===404,'refuses everything else');
 await shot('p2-walls');
 // EQ and visualizer on a file
 await U(`document.getElementById('viz').click()`);ok(await until(async()=>await J(w(),'have[2]>0.1&&have.some(x=>x<0.05)')),'visualizer bars move with file sound',await J(w(),'have'));fs.writeFileSync(path.join(OUT,'p2-desktop.png'),(await w().webContents.capturePage()).toPNG());
 await U(`{const e=document.getElementById('preset');e.value='deep';e.onchange()}`);await wait(500);ok(await J(w(),'!!__backdropEq&&__backdropEq.on===true'),'EQ on a file');await U(`document.getElementById('sound').click()`);ok(await until(async()=>await J(w(),'!drawing')),'bars rest when sound is off');await U(`document.getElementById('sound').click()`);
 // broken file
 give=['/tmp/v/Broken.mp4'];await U(`document.getElementById('addFiles').click()`);ok(await until(s=>s.status.kind==='error'),'broken file explained',s.status);const broke=s.current;await U(`app.call('remove','${broke}')`);ok(fs.existsSync('/tmp/v/Broken.mp4'),'removing never deletes the file');
 // groups
 await U(`app.call('play','${city}')`);await U(`app.call('newGroup','Chill')`);s=await st();const g=s.groups[0].id;ok(s.group===g,'group made and opened');await U(`app.call('toggleGroup','${bars}','${g}')`);await add('https://youtu.be/single00001');
 ok(await until(s=>s.status.kind==='playing'&&s.videos.length===3),'YouTube after file');ok(s.videos.find(v=>v.id==='single00001').groups.includes(g),'new link joins the open group');ok(await J(w(),`!film.hasAttribute('src')&&film.style.visibility==='hidden'`),'file put away');
 await U(`document.getElementById('cycle').click()`);const seen=new Set();for(let i=0;i<4;i++){s=await st();seen.add(s.current);await U(`document.getElementById('next').click()`);await wait(500)}ok(seen.size===2&&!seen.has(city),'cycles only the group',[...seen]);await U(`document.getElementById('cycle').click()`);await shot('p2-group');
 await U(`app.call('setGroup',null)`);
 // separate music
 await U(`app.call('play','${bars}')`);await U(`document.getElementById('link').value='https://music.youtube.com/playlist?list=PLgood';document.getElementById('goMusic').click()`);
 ok(await until(s=>s.musicOn&&s.musicNow.status.kind==='playing'&&s.status.kind==='playing'),'music and wallpaper together',[s.musicNow,s.status]);
 const mw=()=>wins().find(x=>x.getBounds().width===356);ok(!!mw()&&await J(mw(),'!P.m&&document.body.className==="mini"')&&await J(w(),'film.muted'),'music is heard, wallpaper silent');ok(await until(async()=>await J(w(),'have[2]>0.1')),'bars follow the music');
 const b=mw().getBounds(),a=screen.getPrimaryDisplay().workArea;ok(b.x+b.width===a.x+a.width-24&&b.y+b.height===a.y+a.height-24,'sits in the corner',b);await U(`app.call('set','corner','tl')`);await wait(300);ok(mw().getBounds().x===a.x+24,'corner moves');
 await tab('soundp');await shot('p2-sound');ok(await until(s=>s.musicNow.now&&s.musicNow.now.id==='vid00000003',9000),'music moves to next song',s.musicNow.now);ok(s.current===bars,'wallpaper stays');
 ok(s.videos.find(v=>v.id==='PLgood').music&&!(await U(`[...document.querySelectorAll('#grid .card')].some(c=>/playlist/i.test(c.textContent))`)),'music kept out of wallpapers');
 await U(`document.getElementById('off').click()`);await wait(400);s=await st();ok(s.musicOn&&!s.on&&!!mw(),'music goes on without wallpaper');await U(`app.call('on')`);await wait(800);await U(`document.getElementById('mstop').click()`);await wait(400);s=await st();ok(!s.musicOn&&!mw()&&!(await J(w(),'film.muted')),'stopping music gives sound back');
 // different video on each screen
 const real=screen.getAllDisplays.bind(screen),d0=real()[0];screen.getAllDisplays=()=>[d0,{...d0,id:777,size:d0.size,scaleFactor:1,bounds:{x:600,y:0,width:600,height:400},workArea:{x:600,y:0,width:600,height:400}}];
 await U(`app.call('set','display','each')`);ok(await until(s=>s.status.kind==='playing'&&wins().length===2),'two screens');const w2=()=>wins().find(x=>x.getBounds().width===600);
 await tab('walls');await U(`app.call('target',777)`);await U(`app.call('play','${city}')`);await wait(1500);s=await st();ok(s.current===city&&s.target==='777'&&(await J(w2(),'cfg.src')).endsWith(city)&&(await J(w(),'cfg.src')).endsWith(bars),'each screen shows its own',s.target);ok(await J(w2(),'film.muted')&&!(await J(w(),'film.muted')),'only the main screen makes sound');await shot('p2-screens');
 await U(`app.call('remove','${city}')`);await wait(900);ok((await J(w2(),'cfg.src')).endsWith(bars)&&(await J(w2(),'cfg.seq'))===(await J(w(),'cfg.seq')),'removed wallpaper falls back to main');screen.getAllDisplays=real;await U(`app.call('set','display','all')`);await wait(800);
 // day and night
 const hm=m=>{const d=new Date(Date.now()+m*6e4);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
 await U(`app.call('sched',{day:'${hm(-60)}',night:'${hm(120)}',dayPick:'v:single00001',nightPick:'v:${bars}'})`);s=await st();ok(s.current===bars,'nothing changes until switched on');await U(`app.call('sched',{on:true})`);await wait(900);s=await st();ok(s.current==='single00001'&&s.sched.applied==='day','day wallpaper',s.sched);
 await U(`app.call('play','PLgood')`);await wait(2200);s=await st();ok(s.current==='PLgood','your own pick stays');await U(`app.call('sched',{day:'${hm(120)}',night:'${hm(-60)}'})`);await wait(1800);s=await st();ok(s.current===bars&&s.sched.applied==='night','night wallpaper',[s.current,s.sched]);
 ok((await U(`app.call('sched',{day:'10:00',night:'10:00'})`)).error,'same times refused');await U(`app.call('sched',{on:false})`);
 // shortcuts
 ok(globalShortcut.isRegistered('Control+Alt+P'),'shortcuts registered',s.deadKeys);await tab('setp');await U(`document.getElementById('key-pause').focus();document.getElementById('key-pause').click()`);await wait(200);ok(!globalShortcut.isRegistered('Control+Alt+P'),'let go while choosing');
 const press=(c,o)=>U(`dispatchEvent(new KeyboardEvent('keydown',${JSON.stringify({code:c,key:c,...o})}))`);await press('KeyK',{});await wait(100);ok((await U(`document.getElementById('keymsg').textContent`)).includes('Hold Ctrl'),'bare letters refused');
 await press('KeyK',{ctrlKey:true,shiftKey:true});await wait(300);s=await st();ok(s.keys.pause==='Control+Shift+K'&&globalShortcut.isRegistered('Control+Shift+K')&&globalShortcut.isRegistered('Control+Alt+N'),'new shortcut works',s.keys);
 await U(`document.getElementById('key-next').focus();document.getElementById('key-next').click()`);await wait(200);await press('KeyK',{ctrlKey:true,shiftKey:true});await wait(300);ok((await U(`document.getElementById('keymsg').textContent`)).includes('already used'),'clash explained');await U(`document.getElementById('upstate').scrollIntoView({block:'center'})`);ok(/You have version/.test(await U(`document.getElementById('upstate').textContent`)),'version shown');await shot('p2-settings');
 await U(`document.getElementById('keysOn').click()`);await wait(200);ok(!globalShortcut.isRegistered('Control+Alt+N'),'shortcuts can be turned off');
 // narrow window
 ui.setSize(640,760);await tab('walls');await shot('p2-narrow');ok(await U('document.documentElement.scrollWidth<=innerWidth'),'fits a narrow window');
}
(async()=>{await app.whenReady();await wait(2500);
 const ui=BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Backdrop'); const U=s=>ui.webContents.executeJavaScript(s);
 const paper=()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Backdrop wallpaper'||(w!==ui&&/localhost/.test(w.webContents.getURL()))); const W=s=>paper().webContents.executeJavaScript(s);
 const shot=async n=>{if(process.env.NOSHOT)return;const hid=BrowserWindow.getAllWindows().filter(w=>w!==ui);hid.forEach(w=>w.hide());ui.hide();ui.show();ui.moveTop();ui.webContents.invalidate();await wait(700);fs.writeFileSync(path.join(OUT,n+'.png'),(await ui.webContents.capturePage()).toPNG());hid.forEach(w=>!w.isDestroyed()&&w.showInactive())};
 const add=l=>U(`document.getElementById('link').value=${JSON.stringify(l)};document.getElementById('go').click()`); const st=()=>U(`app.call('state').then(r=>r.state)`);
 ui.setAlwaysOnTop(true);ui.on('blur',()=>ui.moveTop());await wait(300);await shot('empty');
 if(process.env.PART==='3'){await part3({ui,U,shot,add,st});console.log(bad?bad+' FAILED':'ALL PASS');return app.exit(bad?1:0)}
 if(process.env.PART==='2'){await part2({ui,U,shot,add,st});console.log(bad?bad+' FAILED':'ALL PASS');return app.exit(bad?1:0)}
 await add('https://vimeo.com/1');await wait(200);ok((await U(`document.getElementById('msg').textContent`)).includes('Only YouTube'),'bad link explained');
 await add('https://youtu.be/single00001');await wait(2500);let s=await st();ok(s.status.kind==='playing','single plays',s.status);ok(await W('P.m'),'muted at first');
 await wait(4000);ok(await W('P.seeks>0&&LOG.length===1'),'single loops');
 await U(`document.getElementById('sound').click()`);await wait(300);ok(await W('!P.m&&P.vol===50'),'sound on');
 await U(`app.call('trim','single00001','0:01','0:03')`);await wait(2600);ok(await W('P.t<3.1'),'trim');await shot('single');
 await U(`document.getElementById('pause').click()`);await wait(300);ok(await W('P.s===2'),'pause');
 await add('https://www.youtube.com/playlist?list=PLgood');await wait(2500);s=await st();ok(s.now&&s.now.id==='vid00000001'&&s.now.of===3,'playlist starts',s.now);
 await wait(4000);s=await st();ok(s.now.id==='vid00000003','moves on and skips blocked video',s.now);await shot('playlist');
 for(let i=0;i<60;i++){await wait(150);s=await st();if(s.now.id==='vid00000001'&&s.status.kind==='playing')break}ok(s.now.id==='vid00000001','playlist repeats',s.now);
 await U(`app.call('set','every',5)`);await wait(5000);s=await st();ok(s.now.id==='vid00000001','timed mode loops',s.now);await U(`app.call('set','every',0)`);
 await U(`app.call('set','cycle',true)`);await U(`app.call('play','single00001')`);await wait(5200);s=await st();ok(s.current==='PLgood','cycles to next saved',s.current);
 for(let i=0;i<60;i++){await wait(200);s=await st();if(s.current==='single00001')break}ok(s.current==='single00001','cycles back',[s.current,s.now]);
 await U(`app.call('set','cycle',false)`);await add('https://youtu.be/BAD00000009');await wait(2500);s=await st();ok(s.status.kind==='error','blocked video explained',s.status);await shot('error');
 ok(!paper(),'wallpaper removed on error');
 await U(`app.call('play','PLgood')`);await wait(2500);s=await st();ok(s.status.kind==='playing','recovers',s.status);
 await U(`document.getElementById('off').click()`);await wait(300);ok(!paper(),'turn off');
 await U(`app.call('play','single00001')`);await wait(1500);
 await U(`document.getElementById('q').value='lofi beats';document.getElementById('find').requestSubmit()`);await wait(1200);s=await st();
 const v=ui.contentView.children.find(c=>c.webContents&&c.webContents!==ui.webContents);ok(s.browsing&&!s.pick&&v.webContents.getURL().includes('search?q=lofi%20beats'),'search opens',[s.browsing,s.pick]);ok(await W('P.m'),'wallpaper hushed while searching');ok(v.getBounds().y===162&&(await U(`document.getElementById('bar2').offsetHeight`))===162,'bar fits');await shot('search');
 await v.webContents.executeJavaScript(`history.pushState({},'','/watch?v=vid00000003&list=PLgood')`);await wait(300);s=await st();ok(s.pick&&s.pick.video&&s.pick.list,'in-page click noticed',s.pick);
 await v.webContents.executeJavaScript(`location.href='https://evil.example/'`).catch(()=>{});await wait(400);ok(v.webContents.getURL().includes('youtube.com'),'stays on youtube');
 await U(`document.getElementById('useSong').click()`);await wait(1800);s=await st();ok(!s.browsing&&s.current==='vid00000003'&&!s.videos.find(x=>x.id==='vid00000003').list,'use one video',s.current);ok(!(await W('P.m')),'sound returns');
 await U(`document.getElementById('q').value='x';document.getElementById('find').requestSubmit()`);await wait(800);const v2=ui.contentView.children.find(c=>c.webContents&&c.webContents!==ui.webContents);await v2.webContents.loadURL('https://music.youtube.com/playlist?list=PLgood');await wait(400);s=await st();ok(s.pick.title==='My Mix','title read',s.pick);await shot('picked');
 await U(`document.getElementById('useList').click()`);await wait(2500);s=await st();ok(s.current==='PLgood'&&s.status.kind==='playing','use whole playlist',s.status);await shot('home');
 await U(`document.getElementById('off').click()`);
 s=await st();ok(s.link==='https://www.youtube.com/watch?v='+(s.now&&s.now.id||'')+'&list=PLgood'||!s.now,'web link shown',s.link);
 const CB=require('electron').clipboard;await CB.writeText('https://youtu.be/pasted00001');await U(`document.getElementById('link').value='';document.getElementById('pasteLink').click()`);await wait(300);ok((await U(`document.getElementById('link').value`))==='https://youtu.be/pasted00001','paste button');
 await U(`document.getElementById('link').value='copy me';document.getElementById('copyLink').click()`);await wait(300);ok((await CB.readText())==='copy me','copy button');await shot('home2');await U(`document.getElementById('link').value=''`);
 await U(`app.call('play','single00001')`);await wait(1500);const F=()=>paper().webContents.mainFrame.framesInSubtree.find(f=>f.url.includes('/embed/'));
 ok(await F().executeJavaScript('window.__backdropEq===undefined'),'sound untouched while EQ is off');
 const pre=async p=>{await U(`{const e=document.getElementById('preset');e.value='${p}';e.onchange()}`);await wait(700);return F().executeJavaScript('measure()')};
 let m=await pre('flat');console.log('     flat',m);ok(m&&Math.abs(m[0])<1.5&&Math.abs(m[2])<1.5,'EQ flat is flat',m);
 m=await pre('bass');console.log('     bass',m);ok(m[0]>4&&Math.abs(m[2])<1.5,'bass boost lifts only bass',m);
 m=await pre('treble');console.log('     treble',m);ok(m[2]>3&&m[0]<1,'treble boost lifts only treble',m);
 await U(`{const i=document.querySelectorAll('#bands input')[1];i.value=-12;i.oninput()}`);await wait(700);m=await F().executeJavaScript('measure()');s=await st();ok(m[0]<-7&&s.eq.preset==='custom','slider works',m);await shot('eq');
 await U(`document.getElementById('eqon').click()`);await wait(500);m=await F().executeJavaScript('measure()');ok(Math.abs(m[0])<1.5&&Math.abs(m[2])<1.5,'EQ off returns to normal',m);
 await U(`document.getElementById('eqon').click()`);await U(`app.call('play','vid00000003')`);await wait(2600);m=await F().executeJavaScript('measure()');ok(m&&m[0]<-7,'EQ carries to next video',m);await U(`app.call('play','PLgood')`);await wait(1500);
 const SC=require('electron').screen,real=SC.getAllDisplays.bind(SC);SC.getAllDisplays=()=>real().map(d=>({id:d.id,size:d.size,scaleFactor:d.scaleFactor,bounds:d.bounds,workArea:{...d.bounds,height:d.bounds.height-48}}));
 const R=()=>W(`(()=>{layout();const r=document.getElementById('box').getBoundingClientRect(),q=document.getElementById('area').getBoundingClientRect();return{w:innerWidth,h:innerHeight,ab:q.bottom,l:r.left,r:r.right,t:r.top,b:r.bottom}})()`);
 paper().setBounds({x:0,y:0,width:1280,height:720});SC.getAllDisplays=()=>real().map(d=>({id:d.id,size:d.size,scaleFactor:1,bounds:{x:0,y:0,width:1280,height:720},workArea:{x:0,y:0,width:1280,height:672}}));
 await U(`app.call('set','aboveBar',true)`);await wait(400);let g=await R();console.log('     ',JSON.stringify(g));ok(Math.abs(g.ab-672)<1&&g.b<=673&&g.t>=-1&&g.l<=0&&g.r>=g.w,'whole video sits above taskbar, no side bars',g);
 await U(`app.call('set','fit','fit')`);await wait(300);g=await R();ok(g.b<=673&&g.l>0,'show whole video also stays above',g);await U(`app.call('set','fit','fill')`);
 await U(`document.getElementById('aboveBar').click()`);await wait(300);g=await R();ok(Math.abs(g.b-720)<2&&g.ab===720,'can go back to full screen',g);await U(`document.getElementById('aboveBar').click()`);await shot('bar');
 const VV=()=>ui.contentView.children.find(c=>c.webContents&&c.webContents!==ui.webContents);
 await U(`app.call('play','single00001')`);await wait(1200);const old=paper().id;
 await U(`document.getElementById('signin').click()`);await wait(1000);s=await st();ok(VV().webContents.getURL().startsWith('https://accounts.google.com/')&&s.signin==='open','sign-in page opens',s.signin);await shot('signin');ok(s.url.startsWith('https://accounts.google.com'),'address shown');
 await VV().webContents.loadURL('https://accounts.google.com/v3/signin/rejected?x');await wait(300);s=await st();ok(s.signin==='refused','refusal explained');await shot('refused');
 const B=session.fromPartition('persist:browse');await B.cookies.set({url:'https://www.youtube.com',name:'LOGIN_INFO',value:'x',domain:'.youtube.com',secure:true,sameSite:'no_restriction',expirationDate:Date.now()/1000+9999});await wait(2500);s=await st();ok(s.signedIn&&paper().id!==old&&s.status.kind==='playing','signed in, player reloaded with account',[s.signedIn,s.status]);
 ok(paper().webContents.session===B,'wallpaper shares account');await U(`app.call('closeBrowse')`);await wait(300);await shot('signedin');await require('electron').clipboard.writeText('https://music.youtube.com/playlist?list=PLother');ui.emit('focus');await wait(300);ok((await U(`document.getElementById('link').value`)).includes('PLother'),'copied link picked up');
 await U(`document.getElementById('signout').click()`);await wait(1500);s=await st();ok(!s.signedIn&&(await B.cookies.get({})).length===0&&s.videos.length>0,'sign out clears account, keeps wallpapers');
 await U(`document.getElementById('off').click()`);
 console.log(bad?bad+' FAILED':'ALL PASS');app.exit(bad?1:0)})();
