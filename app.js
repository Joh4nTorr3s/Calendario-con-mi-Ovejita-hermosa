'use strict';
const $=id=>document.getElementById(id);
const YEAR=2026, MONTH=12, OFFSET='-06:00'; // Nicaragua
const dates=Array.from({length:31},(_,i)=>i+1);
const doors=$('doors'), calendar=$('calendar'), detail=$('detail'), ambient=$('ambient'), welcome=$('welcome');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let soundEnabled=false, currentDay=null, busy=false, previousFocus=null, toastTimer, audioFade, activeRequest=0;
let lastCount=-1;
const cachedPortalAudio=new Map();let preparedAudio=null;
function unlockAt(day){return Date.parse(`${YEAR}-${MONTH}-${String(day).padStart(2,'0')}T${day===2?'20':'09'}:00:00${OFFSET}`);}
function isOpen(day,now=Date.now()){return day===1||now>=unlockAt(day);}
function dateLabel(day){return `${day} de diciembre · ${day===2?'8:00 p. m.':'9:00 a. m.'}`;}
function timeLeft(ms){let s=Math.max(0,Math.ceil(ms/1000)),d=Math.floor(s/86400);s%=86400;let h=Math.floor(s/3600),m=Math.floor(s%3600/60);return `${d?d+' d · ':''}${String(h).padStart(2,'0')} h ${String(m).padStart(2,'0')} min ${String(s%60).padStart(2,'0')} s`;}
const buttons=new Map();
for(const day of dates){const b=document.createElement('button');b.type='button';b.className='door';b.dataset.day=String(day);const n=document.createElement('span');n.className='door-number';n.textContent=day;b.append(n);if(day===2){const note=document.createElement('span');note.className='door-note';note.textContent='8:00 p. m.';b.append(note);}b.addEventListener('click',()=>selectDay(day,b));doors.append(b);buttons.set(day,b);}
function updateClock(){const now=Date.now(),open=dates.filter(d=>isOpen(d,now));if(open.length!==lastCount){for(const [day,b] of buttons){const yes=isOpen(day,now);b.classList.toggle('open',yes);b.classList.toggle('locked',!yes);b.setAttribute('aria-label',`${day} de diciembre, ${yes?'abierto':'cerrado, se abre '+dateLabel(day)}`);const note=b.querySelector('.door-note');if(note)note.hidden=yes;} $('progress').textContent=`${open.length} de 31 portales abiertos`;lastCount=open.length;}
const next=dates.find(d=>!isOpen(d,now));$('nextText').textContent=next?`Portal ${next} · ${timeLeft(unlockAt(next)-now)}`:'Todos los portales están abiertos ♡';}
function toast(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4500);}
function soundLabel(){ $('sound').setAttribute('aria-pressed',String(soundEnabled));$('sound').textContent=`♪ Música: ${soundEnabled?'sí':'no'}`;}
function cancelFade(){if(audioFade)cancelAnimationFrame(audioFade);audioFade=0;}
function fadeAmbient(target,ms,onEnd){cancelFade();let from=ambient.volume, start=performance.now();const tick=now=>{const p=Math.min(1,(now-start)/ms);ambient.volume=Math.max(0,Math.min(1,from+(target-from)*p));if(p<1)audioFade=requestAnimationFrame(tick);else{audioFade=0;onEnd?.();}};audioFade=requestAnimationFrame(tick);}
function startAmbient(){if(!soundEnabled||currentDay!==null)return;cancelFade();ambient.volume=.3;ambient.play().catch(()=>{if(currentDay===null&&soundEnabled)toast('Toca Música para activar el sonido.');});}
function stopAmbient(){if(ambient.paused)return;fadeAmbient(0,350,()=>ambient.pause());}
function enter(withSound){soundEnabled=withSound;soundLabel();welcome.hidden=true;calendar.removeAttribute('inert');if(withSound)startAmbient();buttons.get(1).focus({preventScroll:true});}
calendar.setAttribute('inert','');$('enter').addEventListener('click',()=>enter(true));$('silent').addEventListener('click',()=>enter(false));$('sound').addEventListener('click',()=>{soundEnabled=!soundEnabled;soundLabel();if(soundEnabled)startAmbient();else stopAmbient();});
function wait(ms){return new Promise(r=>setTimeout(r,ms));}
async function cross(from,swap){const overlay=$('crossing'),box=from.getBoundingClientRect();overlay.style.setProperty('--cx',`${box.left+box.width/2}px`);overlay.style.setProperty('--cy',`${box.top+box.height/2}px`);overlay.style.setProperty('--cw',`${Math.max(80,box.width)}px`);overlay.style.setProperty('--ch',`${Math.max(120,box.height)}px`);overlay.hidden=false;overlay.getBoundingClientRect();overlay.classList.add('active');await wait(reduceMotion.matches?25:720);swap();overlay.classList.remove('active');await wait(reduceMotion.matches?25:250);overlay.hidden=true;}
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function localMedia(path){if(typeof path!=='string'||!path.startsWith('assets/')||path.includes('..')||/[\\?#]/.test(path))return null;return path;}
function rememberAudio(day,data){const item=Array.isArray(data.audio)?data.audio[0]:null,src=localMedia(item?.src);if(src)cachedPortalAudio.set(day,{src,loop:item.loop===true});else cachedPortalAudio.delete(day);}
function prefetchAudio(day){fetch(`contenido/${String(day).padStart(2,'0')}.json`,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{if(data)rememberAudio(day,data);}).catch(()=>{});}
function discardPreparedAudio(){if(!preparedAudio)return;preparedAudio.player.pause();preparedAudio.player.removeAttribute('src');preparedAudio.player.load();preparedAudio=null;}
function primePortalAudio(day){
 discardPreparedAudio();const item=cachedPortalAudio.get(day);if(!soundEnabled||!item)return false;
 cancelFade();ambient.pause();
 const player=node('audio');player.preload='auto';player.src=item.src;player.loop=item.loop;
 preparedAudio={day,src:item.src,player};
 player.play().catch(()=>{});return true;
}
function createTrack(item,player){
 const track=node('div','track'),label=node('span','track-label',item.title||'Una canción para ti');
 const tip=node('p','track-tip','Pulsa Reproducir si la música no empieza sola.');
 const toggle=node('button','small-button track-toggle','▶ Reproducir audio');toggle.type='button';
 player.controls=true;player.preload='auto';
 const refresh=()=>{toggle.textContent=player.paused?'▶ Reproducir audio':'Ⅱ Pausar audio';};
 const reportError=()=>{if(!player.getAttribute('src'))return;tip.textContent='No se pudo cargar el audio. Pulsa Reproducir para volver a intentar.';refresh();};
 const play=()=>{
  if(player.error){player.load();}
  return player.play().catch(err=>{if(!player.getAttribute('src')||err.name==='AbortError')return;tip.textContent=err.name==='NotAllowedError'?'Tu navegador bloqueó el inicio automático. Pulsa Reproducir audio.':'No se pudo iniciar el audio. Intenta reproducirlo nuevamente.';refresh();});
 };
 toggle.addEventListener('click',()=>{if(player.paused)play();else player.pause();});
 player.addEventListener('play',()=>{tip.textContent='';refresh();});
 player.addEventListener('pause',refresh);player.addEventListener('ended',refresh);player.addEventListener('error',reportError);
 track.append(label,toggle,player,tip);refresh();if(player.error)reportError();
 return {track,play,player};
}
function renderContent(data){const body=$('detailBody');body.replaceChildren();$('detailSubtitle').textContent=data.subtitle||`Portal ${currentDay}`;
for(const photo of (Array.isArray(data.photos)?data.photos:[])){const src=localMedia(photo.src);if(!src)continue;const frame=node('div','photo-frame'),img=node('img');img.src=src;img.alt=photo.alt||'Un recuerdo de nosotros';img.decoding='async';img.addEventListener('error',()=>{frame.replaceChildren(node('p','media-note','La foto todavía no está disponible.'));});frame.append(img);body.append(frame);}
if(typeof data.text==='string'&&data.text.trim())body.append(node('p','letter',data.text));
let firstTrack=null;
for(const item of (Array.isArray(data.audio)?data.audio:[])){
 const src=localMedia(item.src);if(!src)continue;
 let player;
 if(preparedAudio?.day===currentDay&&preparedAudio.src===src){player=preparedAudio.player;preparedAudio=null;}
 else{player=node('audio');player.src=src;}
 player.loop=item.loop===true;
 const entry=createTrack(item,player);body.append(entry.track);if(!firstTrack)firstTrack=entry;
 player.addEventListener('play',()=>{for(const other of body.querySelectorAll('audio'))if(other!==player)other.pause();});
}
discardPreparedAudio();
if(!body.childElementCount)body.append(node('p','empty','Este recuerdo todavía se está preparando. Vuelve a entrar más tarde, mi ovejita. ♡'));
if(data.quiz)renderQuiz(data.quiz,body);
if(firstTrack&&soundEnabled&&firstTrack.player.paused)firstTrack.play();
}
function renderQuiz(quiz,body){
 if(typeof quiz.question!=='string'||!Array.isArray(quiz.options)||!quiz.options.length)return;
 const section=node('section','portal-quiz'),reveal=node('button','primary quiz-reveal','Mostrar pregunta');
 reveal.type='button';reveal.setAttribute('aria-expanded','false');reveal.setAttribute('aria-controls','portalQuestion');
 const panel=node('div','quiz-panel');panel.id='portalQuestion';panel.hidden=true;
 const question=node('h3','quiz-question',quiz.question);question.tabIndex=-1;
 const choices=node('div','quiz-choices'), result=node('div','quiz-result');result.hidden=true;
 result.setAttribute('role','status');result.setAttribute('aria-live','polite');
 let answered=false;
 for(const option of quiz.options){
  const button=node('button','quiz-choice');button.type='button';
  const icon=localMedia(option.icon);
  if(icon){const img=node('img','quiz-icon');img.src=icon;img.alt='';button.append(img);}
  button.append(node('span','quiz-label',option.label));choices.append(button);
  button.addEventListener('click',()=>{
   if(answered)return;answered=true;
   const wasPlaying=Array.from(body.querySelectorAll('audio')).some(a=>!a.paused);
   for(const a of body.querySelectorAll('audio'))a.pause();
   for(const b of choices.querySelectorAll('button'))b.disabled=true;
   button.classList.add(option.correct?'is-correct':'is-wrong');
   const track=body.querySelector('.track');
   if(track){track.hidden=true;for(const a of track.querySelectorAll('audio')){a.pause();a.removeAttribute('src');a.load();}}
   result.hidden=false;result.classList.add(option.correct?'is-correct':'is-wrong');
   result.append(node('div','quiz-symbol',option.correct?'♡':'!'),node('p','quiz-message',option.message));
   const src=localMedia(option.audio);
   if(src){
    const player=node('audio');player.src=src;
    const feedback=createTrack({title:option.audioTitle||'Sonido de respuesta'},player);
    feedback.track.classList.add('quiz-feedback');result.append(feedback.track);
    if(soundEnabled||wasPlaying)feedback.play();
   }
   result.scrollIntoView({block:'nearest',behavior:reduceMotion.matches?'auto':'smooth'});
  });
 }
 panel.append(question,choices,result);section.append(reveal,panel);body.append(section);
 reveal.addEventListener('click',()=>{panel.hidden=false;reveal.setAttribute('aria-expanded','true');reveal.hidden=true;question.focus({preventScroll:true});panel.scrollIntoView({block:'nearest',behavior:reduceMotion.matches?'auto':'smooth'});});
}
async function loadContent(day){const request=++activeRequest,body=$('detailBody');body.replaceChildren(node('p','empty','Abriendo el recuerdo…'));try{const res=await fetch(`contenido/${String(day).padStart(2,'0')}.json`,{cache:'no-store'});if(!res.ok)throw new Error(String(res.status));const data=await res.json();if(request===activeRequest&&currentDay===day){rememberAudio(day,data);renderContent(data);}}catch(err){if(request!==activeRequest||currentDay!==day)return;discardPreparedAudio();body.replaceChildren(node('p','empty','Este recuerdo todavía se está preparando o no hay conexión. Vuelve a intentarlo más tarde. ♡'));const retry=node('button','small-button retry','Volver a intentar');retry.addEventListener('click',()=>loadContent(day));body.append(retry);}}
async function selectDay(day,b){if(busy||currentDay!==null)return;if(!isOpen(day)){toast(`Este portal todavía está cerrado.\nSe abre el ${dateLabel(day)}.\nFaltan ${timeLeft(unlockAt(day)-Date.now())}.`);return;}
busy=true;previousFocus=b;currentDay=day;if(!primePortalAudio(day))stopAmbient();$('toast').hidden=true;$('detailTitle').textContent=`${day} de diciembre`;$('detailSubtitle').textContent=day===1?'Primer portal':`Portal ${day}`;$('detailBody').replaceChildren(node('p','empty','Abriendo el recuerdo…'));await cross(b,()=>{calendar.hidden=true;detail.hidden=false;window.scrollTo(0,0);loadContent(day);});$('back').focus({preventScroll:true});busy=false;}
async function goBack(){if(busy||currentDay===null)return;busy=true;activeRequest++;discardPreparedAudio();for(const audio of $('detailBody').querySelectorAll('audio')){audio.pause();audio.removeAttribute('src');audio.load();}detail.hidden=true;calendar.hidden=false;currentDay=null;startAmbient();previousFocus?.scrollIntoView({block:'nearest'});previousFocus?.focus({preventScroll:true});busy=false;}
$('back').addEventListener('click',goBack);$('backBottom').addEventListener('click',goBack);document.addEventListener('keydown',e=>{if(e.key==='Escape')goBack();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateClock();});window.addEventListener('focus',updateClock);
for(let i=0;i<24;i++){const p=node('i','particle');p.style.setProperty('--x',`${(i*43.7)%100}%`);p.style.setProperty('--y',`${(i*29.3)%100}%`);p.style.setProperty('--s',`${1+i%3}px`);p.style.setProperty('--d',`${7+i%8}s`);p.style.setProperty('--delay',`${-(i%11)}s`);$('particles').append(p);}updateClock();setInterval(updateClock,1000);
for(const day of dates.filter(d=>isOpen(d)||d===2))prefetchAudio(day);
