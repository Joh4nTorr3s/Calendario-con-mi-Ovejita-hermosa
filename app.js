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
function isOpen(day,now=Date.now()){ return day===1 || (day===6 && portal3Solved) || now>=unlockAt(day);
}
function dateLabel(day){return `${day} de diciembre · ${day===2?'8:00 p. m.':'9:00 a. m.'}`;}
function timeLeft(ms){let s=Math.max(0,Math.ceil(ms/1000)),d=Math.floor(s/86400);s%=86400;let h=Math.floor(s/3600),m=Math.floor(s%3600/60);return `${d?d+' d · ':''}${String(h).padStart(2,'0')} h ${String(m).padStart(2,'0')} min ${String(s%60).padStart(2,'0')} s`;}
const buttons=new Map();
for(const day of dates){const b=document.createElement('button');b.type='button';b.className='door';b.dataset.day=String(day);const n=document.createElement('span');n.className='door-number';n.textContent=day;b.append(n);if(day===2){const note=document.createElement('span');note.className='door-note';note.textContent='8:00 p. m.';b.append(note);}b.addEventListener('click',()=>selectDay(day,b));doors.append(b);buttons.set(day,b);}
function updateClock(){const now=Date.now(),open=dates.filter(d=>isOpen(d,now));if(open.length!==lastCount){for(const [day,b] of buttons){const yes=isOpen(day,now);b.classList.toggle('open',yes);b.classList.toggle('locked',!yes);b.classList.toggle('special-blink', day === 6 && portal3Solved);b.setAttribute('aria-label',`${day} de diciembre, ${yes?'abierto':'cerrado, se abre '+dateLabel(day)}`);const note=b.querySelector('.door-note');if(note)note.hidden=yes;} $('progress').textContent=`${open.length} de 31 portales abiertos`;lastCount=open.length;}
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

/* Portal 25: recuerdos en capas, con una única canción de fondo. */
let disposeSlideshow=null;
function renderSlideshow(data,body,onGesture){
 const items=(Array.isArray(data.items)?data.items:[]).filter(item=>item&&['image','video'].includes(item.type)&&localMedia(item.src));
 if(!items.length)return;
 const section=node('section','christmas-album');
 const stage=node('button','christmas-stage');stage.type='button';
 const counter=node('p','christmas-count');
 const hint=node('p','christmas-hint','Toca la fotografía para descubrir el siguiente recuerdo');
 const replay=node('button','small-button christmas-replay','Volver a ver nuestros recuerdos');replay.type='button';replay.hidden=true;
 const status=node('span','christmas-status');status.setAttribute('role','status');status.hidden=true;
 section.append(counter,stage,hint,replay);body.append(section);
 let index=-1,current=null,pending=null,preloaded=null,locked=false,disposed=false,transitionTimer=0,loadTimer=0;
 function release(layer){
  if(!layer)return;
  const media=layer.querySelector('video,img');
  if(media?.tagName==='VIDEO'){media.pause();media.removeAttribute('src');media.load();}
  else if(media)media.removeAttribute('src');
  layer.remove();
 }
 function makeLayer(i){
  const item=items[i],layer=node('span','christmas-layer');
  const media=node(item.type==='video'?'video':'img','christmas-media');
  if(item.type==='video'){
   media.muted=true;media.defaultMuted=true;media.volume=0;media.loop=true;media.playsInline=true;media.preload='auto';media.controls=false;
   media.setAttribute('muted','');media.setAttribute('playsinline','');
  }else{media.alt='Nuestro recuerdo '+(i+1);media.decoding='async';}
  layer.append(media);
  const ready=new Promise(resolve=>{
   const finish=ok=>resolve(ok);
   media.addEventListener(item.type==='video'?'loadeddata':'load',()=>finish(true),{once:true});
   media.addEventListener('error',()=>finish(false),{once:true});
   media.src=item.src;
   if(item.type==='video'&&media.readyState>=2)finish(true);
   if(item.type==='image'&&media.complete&&media.naturalWidth)finish(true);
  });
  return {i,layer,media,ready};
 }
 function setLabel(){
  counter.textContent=String(index+1).padStart(2,'0')+' / '+String(items.length).padStart(2,'0');
  const last=index===items.length-1;
  stage.setAttribute('aria-label',last?'Último recuerdo':'Recuerdo '+(index+1)+'. Toca para avanzar');
  hint.textContent=last?'Feliz Navidad, mi ovejita ♡':'Toca la pantalla para ver el siguiente recuerdo';
  replay.hidden=!last;
 }
 async function show(i){
  if(disposed||locked)return;
  locked=true;stage.setAttribute('aria-busy','true');replay.hidden=true;
  status.textContent='Cargando recuerdo…';status.hidden=false;stage.append(status);
  const next=preloaded?.i===i?preloaded:makeLayer(i);
  if(preloaded&&preloaded!==next)release(preloaded.layer);
  preloaded=null;pending=next;
  const loaded=await Promise.race([next.ready,new Promise(resolve=>{loadTimer=setTimeout(()=>resolve(false),12000);})]);
  clearTimeout(loadTimer);loadTimer=0;
  if(disposed)return;
  pending=null;status.hidden=true;
  if(!loaded){release(next.layer);next.layer.replaceChildren(node('span','christmas-error','No se pudo cargar este recuerdo. Toca para continuar.'));}
  const old=current;current=next.layer;index=i;
  current.classList.add('christmas-incoming');stage.append(current);
  if(next.media.tagName==='VIDEO'&&loaded){next.media.muted=true;next.media.play().catch(()=>{hint.textContent='Toca para continuar al siguiente recuerdo';});}
  setLabel();
  const finish=()=>{
   if(disposed)return;
   release(old);current.classList.remove('christmas-incoming');
   locked=false;stage.setAttribute('aria-busy','false');
   if(index+1<items.length)preloaded=makeLayer(index+1);
  };
  if(reduceMotion.matches||!old)finish();else transitionTimer=setTimeout(finish,720);
 }
 stage.addEventListener('click',()=>{
  onGesture();
  if(!locked&&index<items.length-1)show(index+1);
 });
 replay.addEventListener('click',()=>{onGesture();show(0);});
 disposeSlideshow=()=>{
  disposed=true;clearTimeout(loadTimer);clearTimeout(transitionTimer);
  release(pending?.layer);release(preloaded?.layer);
  for(const layer of stage.querySelectorAll('.christmas-layer'))release(layer);
 };
 show(0);
}

function renderContent(data){const body=$('detailBody');body.replaceChildren();$('detailSubtitle').textContent=data.subtitle||`Portal ${currentDay}`;
for(const photo of (Array.isArray(data.photos)?data.photos:[])){const src=localMedia(photo.src);if(!src)continue;const frame=node('div','photo-frame'),img=node('img');img.src=src;img.alt=photo.alt||'Un recuerdo de nosotros';img.decoding='async';img.addEventListener('error',()=>{frame.replaceChildren(node('p','media-note','La foto todavía no está disponible.'));});frame.append(img);body.append(frame);}
// Reproducción de videos en los portales
for (const video of (Array.isArray(data.videos) ? data.videos : [])) {
    const src = localMedia(video.src);
    if (!src) continue;

    const frame = node('div', 'photo-frame');
    const el = node('video');

    el.src = src;
    el.controls = true;
    el.preload = 'metadata';
    el.playsInline = true;

    if (video.title) {
        el.setAttribute('title', video.title);
    }

    el.addEventListener('error', () => {
        frame.replaceChildren(
            node('p', 'media-note', 'El video todavía no está disponible.')
        );
    });

    frame.append(el);
    body.append(frame);
}
if(typeof data.text==='string'&&data.text.trim())body.append(node('p','letter',data.text));
let firstTrack=null;
let retriedSlideshowMusic=false;
if(data.slideshow)renderSlideshow(data.slideshow,body,()=>{if(!retriedSlideshowMusic&&firstTrack&&soundEnabled&&firstTrack.player.paused){retriedSlideshowMusic=true;firstTrack.play();}});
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
if(data.puzzle) renderPuzzle(data.puzzle, body);
if(!body.childElementCount)body.append(node('p','empty','Este recuerdo todavía se está preparando. Vuelve a entrar más tarde, mi ovejita. ♡'));
if(data.quiz)renderQuiz(data.quiz,body);
if (currentDay === 8 && data.hawkins === true) {

    const registration = node(
        'section',
        'hawkins-register'
    );

    registration.id = 'hawkinsRegister';

    registration.textContent =
        'Conectando con el otro lado...';

    body.append(registration);

    window.dispatchEvent(
        new Event('hawkins:portal8')
    );
}
if(firstTrack&&soundEnabled&&firstTrack.player.paused)firstTrack.play();
}
let portal3Solved = false;

try {
    portal3Solved =
        localStorage.getItem('portal3Solved') === 'true';
} catch {}

function renderPuzzle(data, body) {

    const src = localMedia(data.image);
    if (!src) return;

    const section = node('section', 'portal-puzzle');

    const title = node('h3', 'puzzle-title', data.title);

    const instructions = node(
        'p',
        'puzzle-instructions',
        'Desliza las piezas hasta completar nuestra foto.'
    );

    const board = node('div', 'puzzle-board');

    const counter = node('p', 'puzzle-counter', 'Movimientos: 0');

    const result = node('div', 'puzzle-result');
    result.hidden = true;
    result.setAttribute('aria-live', 'polite');

    section.append(title, instructions, board, counter, result);
    body.append(section);

    const rows = 3;
    const cols = 3;
    const total = rows * cols;
    const empty = total - 1;

    let state = Array.from({length: total}, (_, i) => i);
    let moves = 0;
    let completed = false;

    function isSolved() {
        return state.every((tile, index) => tile === index);
    }

    function neighbors(index) {
        return state.map((_, i) => i).filter(i => {
            const rowDistance = Math.abs(
                Math.floor(i / cols) - Math.floor(index / cols)
            );

            const colDistance = Math.abs(
                i % cols - index % cols
            );

            return rowDistance + colDistance === 1;
        });
    }

    function shuffle() {

        do {
            let previous = -1;

            for (let i = 0; i < 45; i++) {

                const position = state.indexOf(empty);

                const options = neighbors(position)
                    .filter(index => index !== previous);

                const next = options[
                    Math.floor(Math.random() * options.length)
                ];

                [state[position], state[next]] =
                    [state[next], state[position]];

                previous = position;
            }

        } while (isSolved());
    }

    function finish() {

        completed = true;
        portal3Solved = true;

        try {
            localStorage.setItem('portal3Solved', 'true');
        } catch {}

        lastCount = -1;
        updateClock();

        const photo = node('img', 'puzzle-complete-photo');
        photo.src = src;
        photo.alt = 'Nuestra fotografía completa';

        board.replaceChildren(photo);
        board.classList.add('completed');

        instructions.hidden = true;
        result.hidden = false;

        result.replaceChildren(
            node('div', 'puzzle-heart', '♡'),
            node('h3', 'puzzle-congratulations', '¡Felicidades!'),
            node('p', 'puzzle-message', data.successMessage)
        );
    }

    function move(index) {

        if (completed) return;

        const emptyIndex = state.indexOf(empty);

        if (!neighbors(emptyIndex).includes(index)) return;

        const oldBox = board.children[index].getBoundingClientRect();

        [state[index], state[emptyIndex]] =
            [state[emptyIndex], state[index]];

        moves++;
        counter.textContent = `Movimientos: ${moves}`;

        if (isSolved()) {
            finish();
            return;
        }

        draw();

        const piece = board.children[emptyIndex];
        const newBox = piece.getBoundingClientRect();

        if (!reduceMotion.matches) {
            piece.animate([
                {
                    transform: `translate(${oldBox.left - newBox.left}px, ${oldBox.top - newBox.top}px)`
                },
                {
                    transform: 'translate(0, 0)'
                }
            ], {
                duration: 150,
                easing: 'ease-out'
            });
        }
    }
    function draw() {

        board.replaceChildren();

        state.forEach((tile, index) => {

            const piece = node('button', 'puzzle-piece');
            piece.type = 'button';

            if (tile === empty) {

                piece.classList.add('empty');
                piece.disabled = true;

            } else {

                const row = Math.floor(tile / cols);
                const col = tile % cols;

                piece.style.backgroundImage = `url("${src}")`;
                piece.style.backgroundSize = '300% 300%';
                piece.style.backgroundPosition =
                    `${col * 50}% ${row * 50}%`;

                piece.setAttribute('aria-label', `Pieza ${tile + 1}`);

                let startX = 0;
                let startY = 0;
                let dragged = false;

                piece.addEventListener('pointerdown', event => {
                    startX = event.clientX;
                    startY = event.clientY;
                    dragged = false;

                    piece.setPointerCapture(event.pointerId);
                });

                piece.addEventListener('pointerup', event => {

                    const dx = event.clientX - startX;
                    const dy = event.clientY - startY;

                    if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) {
                        return;
                    }

                    dragged = true;

                    const blank = state.indexOf(empty);

                    if (!neighbors(blank).includes(index)) return;

                    const direction = Math.abs(dx) > Math.abs(dy)
                        ? Math.sign(dx)
                        : Math.sign(dy) * cols;

                    if (index + direction === blank) {
                        move(index);
                    }
                });

                piece.addEventListener('click', () => {
                    if (!dragged && piece.isConnected) {
                        move(index);
                    }
                    dragged = false;
                });
            }

            board.append(piece);
        });
    }

    if (portal3Solved) {
        counter.hidden = true;
        finish();
    } else {
        shuffle();
        draw();
    }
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
async function goBack(){if(busy||currentDay===null)return;busy=true;activeRequest++;if(disposeSlideshow){disposeSlideshow();disposeSlideshow=null;}discardPreparedAudio();for(const audio of $('detailBody').querySelectorAll('audio')){audio.pause();audio.removeAttribute('src');audio.load();}detail.hidden=true;calendar.hidden=false;currentDay=null;startAmbient();previousFocus?.scrollIntoView({block:'nearest'});previousFocus?.focus({preventScroll:true});busy=false;}
$('back').addEventListener('click',goBack);$('backBottom').addEventListener('click',goBack);document.addEventListener('keydown',e=>{if(e.key==='Escape')goBack();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateClock();});window.addEventListener('focus',updateClock);
for(let i=0;i<24;i++){const p=node('i','particle');p.style.setProperty('--x',`${(i*43.7)%100}%`);p.style.setProperty('--y',`${(i*29.3)%100}%`);p.style.setProperty('--s',`${1+i%3}px`);p.style.setProperty('--d',`${7+i%8}s`);p.style.setProperty('--delay',`${-(i%11)}s`);$('particles').append(p);}updateClock();setInterval(updateClock,1000);
for(const day of dates.filter(d=>isOpen(d)||d===2))prefetchAudio(day);
