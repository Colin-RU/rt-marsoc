'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const icon=(name,cls='')=>'<svg class="'+cls+'" aria-hidden="true"><use href="#'+name+'"/></svg>';
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pad=n=>String(n).padStart(2,'0');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const guide=window.RT_GUIDE, training=window.RT_TRAINING;
let photo=0, slide=0, watchMode=false;
const captions={hero:'Ночные учения морской пехоты США',coast:'Морские пехотинцы на побережье',team:'Учения Raven, Нэшвилл',hangar:'Совместные занятия в ангаре',training:'Учения в Южной Корее',climb:'Marine Raiders на морских учениях',dive:'Учения Caribbean Coastal Warrior',jump:'Учения в Филиппинском море',swim:'Центр подготовки Marine Raiders',course:'Занятия на базе Кэмп-Хансен'};
const scenes=['hero','coast','team','jump'];
const photos=['climb','swim','jump','course','dive','coast'];
const menu=$('#menuToggle'), media=$('#media'), join=$('#join'), player=$('#player');
function setMenu(open){menu.setAttribute('aria-expanded',String(open));$('#navigation').classList.toggle('open',open)}
menu.onclick=()=>setMenu(menu.getAttribute('aria-expanded')!=='true');
document.addEventListener('click',e=>{if(!menu.contains(e.target))setMenu(false)});
const film=$('#heroFilm'),motion=$('#motion');
let stopped=reduce.matches,inFrame=!('IntersectionObserver' in window),blocked=false;
function motionLabel(){
 const running=slide===0&&!film.paused;
 const label=running?'Приостановить фоновое видео':'Включить фоновое видео';
 motion.setAttribute('aria-label',label);
 motion.title=label;
 motion.querySelector('use').setAttribute('href',running?'#pause':'#play');
}
function syncFilm(){
 if(slide!==0||stopped||!inFrame||$('#homeView').hidden||media.open||join.open){
  film.pause();
  if(slide!==0)film.classList.remove('ready');
 }else if(!blocked&&film.paused){
  film.muted=true;
  if(!film.hasAttribute('src'))film.src=film.dataset.src;
  film.play().catch(err=>{
   if(err.name!=='AbortError'&&film.paused){blocked=true;film.classList.remove('ready')}
   motionLabel();
  });
 }
 motionLabel();
}
film.addEventListener('playing',()=>{
 if(slide!==0||stopped||!inFrame||$('#homeView').hidden||media.open||join.open){film.pause();return}
 film.classList.add('ready');motionLabel()
});
film.addEventListener('pause',motionLabel);
film.addEventListener('error',()=>{film.classList.remove('ready');motion.hidden=true});
motion.hidden=false;
if('IntersectionObserver' in window){
 new IntersectionObserver(([entry])=>{inFrame=entry.isIntersecting;syncFilm()}).observe($('.hero'))
}
const dialogObserver=new MutationObserver(syncFilm);
[media,join].forEach(el=>dialogObserver.observe(el,{attributes:true,attributeFilter:['open']}));
reduce.addEventListener('change',()=>{stopped=reduce.matches;syncFilm()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){blocked=false;syncFilm()}});
window.addEventListener('pageshow',syncFilm);
function selectScene(index){
 slide=(index+scenes.length)%scenes.length;
 const next=scenes[slide],img=$('#scene');
 img.classList.remove('changed');img.alt=captions[next];
 img.onload=()=>img.classList.add('changed');img.src='assets/'+next+'.jpg';
 $('#num').textContent=pad(slide+1);
 $('#position').style.width=(slide+1)*25+'%';
 syncFilm();
}
$$('[data-step]').forEach(b=>b.onclick=()=>selectScene(slide+Number(b.dataset.step)));
motion.onclick=()=>{
 stopped=slide===0&&!film.paused;
 blocked=false;
 if(slide!==0)selectScene(0);else syncFilm()
};
$('#photographs').innerHTML=photos.map((name,i)=>'<button class="photo" data-photo="'+i+'" aria-label="Увеличить фото. '+captions[name]+'"><img loading="lazy" src="assets/'+name+'.jpg" alt="'+captions[name]+'">'+icon('plus')+'</button>').join('');
function showPhoto(i){
 watchMode=false;photo=(i+photos.length)%photos.length;const k=photos[photo];
 player.innerHTML='<img src="assets/'+k+'.jpg" alt="'+captions[k]+'"><div class="line"><button class="square prev" aria-label="Назад">'+icon('arrow')+'</button><span>'+captions[k]+' · '+pad(photo+1)+' / 06</span><button class="square next" aria-label="Вперёд">'+icon('arrow')+'</button></div>';
 $('#player .prev').onclick=()=>showPhoto(photo-1);$('#player .next').onclick=()=>showPhoto(photo+1);
 if(!media.open)media.showModal()
}
$$('[data-photo]').forEach(b=>b.onclick=()=>showPhoto(Number(b.dataset.photo)));
function showVideo(full=false){
 watchMode=true;
 player.innerHTML='<video controls playsinline autoplay muted poster="assets/'+(full?'swim':'team')+'.jpg" src="assets/'+(full?'film.mp4':'marsoc.mp4?v=3')+'"></video>'+
 '<div class="line"><span>'+(full?'Marine Raiders · Подводная подготовка, 01:14':'MARSOC · Фрагменты без звука, 00:25')+'</span><button class="textlink" id="switchVideo">'+(full?'Короткий ролик':'Полное видео')+icon('play')+'</button></div>';
 $('#switchVideo').onclick=()=>showVideo(!full);
 if(!media.open)media.showModal();
 const v=$('#player video');
 v.play().catch(()=>{});
 v.onerror=()=>{v.outerHTML='<p style="padding:64px 32px"><a rel="noopener" target="_blank" href="https://www.dvidshub.net/video/'+(full?'939864/b-roll-marine-raiders-conduct-dive-training':'916194/marsoc-command-video')+'">Открыть видео на DVIDS ↗</a></p>'}
}
$$('[data-film]').forEach(b=>b.onclick=()=>showVideo(true));
media.onclose=()=>{player.replaceChildren()};
$$('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
[media,join].forEach(box=>box.addEventListener('click',e=>{
 const r=box.getBoundingClientRect();
 if(e.target===box&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))box.close()
}));
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')setMenu(false);
 if(media.open&&!watchMode&&['ArrowLeft','ArrowRight'].includes(e.key))showPhoto(photo+(e.key==='ArrowRight'?1:-1))
});
const form=$('#candidate'), feedback=$('#feedback'), send=form.querySelector('button[type="submit"]');
let session='',busy=false;
function setStep(step){
 const submit=step===2;
 $('#fields').hidden=step!==1;$('#confirm').hidden=!submit;$('#done').hidden=step!==3;
 $('#joinTitle').textContent=['','Заявка на вступление','Проверьте Discord','Заявка отправлена'][step];
 form.hidden=step===3;form.elements.code.disabled=!submit;
 send.querySelector('span').textContent=submit?'Отправить заявку':'Получить код в Discord';
 feedback.textContent='';join.scrollTop=0;
 if(submit&&join.open)form.elements.code.focus()
}
$$('[data-join]').forEach(b=>b.onclick=()=>{
 if(form.hidden){form.reset();session='';setStep(1)}
 join.showModal()
});
$('.backToForm').onclick=()=>{if(!busy){session='';form.elements.code.value='';setStep(1)}};
const messages={
 invalid:'Проверьте заполнение полей. Используйте обычный текст без ссылок и упоминаний.',
 membership:'Не удалось отправить код. Проверьте свой Discord ID, вступите в RT, примите правила и разрешите личные сообщения. Если у вас уже есть доступ к игре, повторная заявка не нужна.',
 dm:'Включите личные сообщения от участников сервера RT. Запросить код повторно можно через 65 секунд.',
 member:'Похоже, у вас уже есть доступ. Если вам нужна помощь, напишите RT Team в Discord.',
 existing:'Анкета уже поступила. Дождитесь ответа в Discord. Повторная подача доступна через 12 часов после отправки и завершения проверки.',
 code:'Проверьте шесть цифр. Код действует 10 минут, доступно пять попыток. Можно вернуться к анкете и запросить новый.',
 rate:'Слишком много попыток. Между запросами кода должно пройти не меньше 65 секунд. Если лимит исчерпан, попробуйте позже.',
 discord:'Не удалось связаться с Discord. Проверьте личные сообщения и повторите позже.',
 origin:'Откройте форму на сайте RT MARSOC и повторите попытку.',
 service:'Сервис временно недоступен. Ответы остались в форме. Попробуйте ещё раз или обратитесь в Discord к RT Team.'
};
form.onsubmit=async e=>{
 e.preventDefault(); if(busy)return;
 const data=Object.fromEntries(new FormData(form));
 for(const k of ['nick','schedule','about']){
  if(data[k].trim().length<(k==='about'?10:2)||/(https?:|discord\.gg|www\.|@everyone|@here)/i.test(data[k])){
   feedback.textContent=messages.invalid; return
  }
 }
 const body=session?{...data,action:'submit',consent:data.consent==='on',session}:{action:'code',uid:data.uid,website:data.website};
 busy=true;send.disabled=true;feedback.textContent='';
 send.querySelector('span').textContent=session?'Отправляем…':'Запрашиваем код…';
 try{
  const res=await fetch('https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/recruit',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  const payload=await res.json();
  if(!res.ok||!payload.ok)throw Error(payload.error||'service');
  if(!session&&payload.session){ session=payload.session;setStep(2) }
  else if(session&&payload.ref){$('#receipt').textContent=payload.ref;form.reset();session='';setStep(3)}
  else throw Error('service')
 }catch(err){
  feedback.textContent=messages[err.message]||messages.service;
  send.querySelector('span').textContent=session?'Отправить заявку':'Получить код в Discord'
 }finally{busy=false;send.disabled=false}
};
const reading=$('#reading');
const get=k=>{try{return localStorage.getItem('rt-v1-'+k)}catch{return null}};
const put=(k,v)=>{try{localStorage.setItem('rt-v1-'+k,v)}catch{}};
function checklist(obj){
 return '<div class="exercise"><h3>Проверка готовности</h3>'+obj.check.map((t,i)=>'<label class="check"><input type="checkbox" data-mark="'+obj.id+'-'+i+'" '+(get(obj.id+'-'+i)==='1'?'checked':'')+'><span>'+esc(t)+'</span></label>').join('')+'</div>'
}
function lesson(obj){
 return obj.sections.map(s=>'<section class="lesson"><h3>'+esc(s.title)+'</h3><p>'+esc(s.text)+'</p><ul>'+s.items.map(li=>'<li>'+esc(li)+'</li>').join('')+'</ul></section>').join('')+checklist(obj)+
 '<div class="exercise quiz"><h3>Проверьте себя</h3><p>'+esc(obj.quiz.q)+'</p>'+
 obj.quiz.answers.map((a,i)=>'<button class="answer" data-answer="'+i+'"><i>'+pad(i+1)+'</i> '+esc(a)+'</button>').join('')+
 '<p id="explain" aria-live="polite"></p></div>'
}
function stages(obj){
 let time=0;
 return '<div class="timer"><div><strong id="clock">00:00</strong><span id="phase">Готовы к старту</span></div><button class="btn red" id="run">Старт</button><button class="reset">Сбросить</button></div>'+obj.stages.map(s=>{
 const start=time;time+=s.minutes;
 return '<section class="lesson stage" data-end="'+time+'"><time>'+pad(start)+'–'+pad(time)+' мин</time><div><h3>'+esc(s.title)+'</h3><p>'+esc(s.text)+'</p></div></section>'
 }).join('')+checklist(obj)
}
let ticking;
function prepareTimer(obj){
 const stages=$$('.stage'),timer=$('.timer'),btn=$('#run'),max=obj.duration*60;
 let total=0,start=0;
 function pause(){
  clearInterval(ticking);ticking=null;timer.classList.remove('running');
  if(start){total+=(Date.now()-start)/1000;start=0}
 }
 function draw(){
  const elapsed=Math.min(max,Math.floor(total+(start?(Date.now()-start)/1000:0)));
  const current=stages.findIndex(el=>Number(el.dataset.end)*60>elapsed);
  stages.forEach((s,i)=>s.classList.toggle('current',i===current&&(start>0||elapsed>0)));
  $('#clock').textContent=pad(Math.floor(elapsed/60))+':'+pad(elapsed%60);
  $('#phase').textContent=current===-1?'Занятие завершено':obj.stages[current].title;
  if(current===-1){pause();total=0;btn.textContent='Повторить'}
 }
 btn.onclick=()=>{
  if(start){pause();btn.textContent='Продолжить';draw();return}
  start=Date.now();timer.classList.add('running');btn.textContent='Пауза';draw();ticking=setInterval(draw,400)
 };
 $('.reset').onclick=()=>{pause();total=0;draw();btn.textContent='Старт';$('#phase').textContent='Готовы к старту'}
}
function book(mode,id){
 const plan=mode==='training',list=plan?training:guide;
 const n=Math.max(list.findIndex(v=>v.id===id),0),obj=list[n],next=list[n+1];
 const chapterTitle=plan?'Тренировки':'Методичка';
 const label=plan?'Занятие':'Глава';
 document.title=obj.title+' | RT MARSOC';
 reading.innerHTML='<div class="bookCover '+(plan?'plans':'')+'"><div class="block"><a class="textlink" href="#home">'+icon('arrow','reverse')+' На главную</a><h1>'+chapterTitle+'</h1><p>'+
 (plan?'Пять планов для ведущего. Выберите занятие и запустите таймер. Активный этап подсветится.':'Десять глав для игры на сервере Arma 3. Изучите тему и ответьте на вопрос. Прогресс хранится в этом браузере.')+'</p></div></div>'+
 '<div class="study block"><aside class="catalog"><div class="line"><strong class="label">'+(plan?'Планы занятий':'Содержание')+'</strong><small id="score"></small></div><progress id="progress" max="'+list.length+'" aria-label="Прогресс"></progress><label>'+icon('search')+'<input type="search" aria-label="Поиск по разделам" id="searchBox" placeholder="Поиск по '+(plan?'занятиям':'главам')+'"></label><div id="indexLinks">'+list.map((v,i)=>'<a class="'+(n===i?'active':'')+'" '+(n===i?'aria-current="page"':'')+' href="#'+mode+'/'+v.id+'"><span>'+pad(i+1)+'</span>'+esc(v.title)+'<span class="complete" hidden>'+icon('tick')+'</span></a>').join('')+'</div><p id="notfound" hidden>Ничего не найдено. Попробуйте другое слово.</p><button class="toggleIndex" aria-expanded="false">'+icon('plus')+' Все разделы</button><a href="#'+(plan?'guide':'training')+'">'+(plan?'Открыть методичку':'Перейти к тренировкам')+icon('arrow')+'</a></aside>'+
 '<article tabindex="-1"><div class="kicker">'+label+' '+pad(n+1)+' <b></b> '+(plan?(obj.duration+' мин'):obj.minutes+' мин чтения')+'</div><h2>'+esc(obj.title)+'</h2>'+
 (plan?'<p style="margin-top:14px;font-weight:600">'+esc(obj.players)+'</p>':'')+'<p class="summary">'+esc(obj.lead)+'</p>'+
 (plan?stages(obj):lesson(obj))+
 '<div class="line">'+(n?'<a class="textlink" href="#'+mode+'/'+list[n-1].id+'">'+icon('arrow','reverse')+' Назад</a>':'<a class="textlink" href="#home">На главную</a>')+
 '<a class="btn red" href="#'+(next?mode+'/'+next.id:plan?'guide':'training')+'">'+(next?(plan?'Следующее занятие':'Следующая глава'):plan?'К методичке':'К тренировкам')+icon('arrow')+'</a></div></article></div>';
 const links=$$('#indexLinks a'),search=$('#searchBox'),exp=$('.toggleIndex');
 const isDone=v=>plan?v.check.every((_,i)=>get(v.id+'-'+i)==='1'):get('pass-'+v.id)==='1';
 function score(){
  const done=list.filter(isDone).length;
  $('#progress').value=done;$('#score').textContent=done+' из '+list.length;
  links.forEach((a,i)=>a.querySelector('.complete').hidden=!isDone(list[i]))
 }
 score();
 function expand(on){
  exp.setAttribute('aria-expanded',String(on));exp.innerHTML=icon('plus')+(on?' Свернуть':' Все разделы');
  $('#indexLinks').classList.toggle('expanded',on)
 }
 exp.onclick=()=>{if(search.value){search.value='';filter()}else expand(exp.getAttribute('aria-expanded')!=='true')};
 function filter(){
  const q=search.value.toLowerCase().trim().replaceAll('ё','е');
  expand(Boolean(q));
  links.forEach((a,i)=>{
   const v=list[i],txt=[v.title,v.short,v.lead,...(plan?v.stages:v.sections).flatMap(s=>[s.title,s.text,...(s.items||[])]),...v.check].join(' ').toLowerCase().replaceAll('ё','е');
   a.hidden=!txt.includes(q)
  });
  $('#notfound').hidden=links.some(a=>!a.hidden)
 }
 search.oninput=filter;
 $$('.check input').forEach(el=>el.onchange=()=>{put(el.dataset.mark,el.checked?'1':'0');score()});
 if(plan)prepareTimer(obj);
 else $$('.answer').forEach(b=>b.onclick=()=>{
  const yes=Number(b.dataset.answer)===obj.quiz.correct;
  $$('.answer').forEach(el=>el.classList.remove('good','bad'));
  b.classList.add(yes?'good':'bad');$('#explain').textContent=yes?'Верно. '+obj.quiz.why:'Попробуйте ещё раз. '+obj.quiz.why;
  if(yes){put('pass-'+obj.id,'1');score()}
 });
}
function route(){
 const [section,id]=location.hash.slice(1).split('/');
 const isBook=['guide','training'].includes(section);
 const scrollToChapter=isBook&&id&&!reading.hidden;
 clearInterval(ticking);ticking=null;
 $('#homeView').hidden=isBook;reading.hidden=!isBook;
 syncFilm();
 $$('#navigation a').forEach(a=>a.classList.toggle('active',a.hash==='#'+section));
 if(isBook){
  book(section,id);
  if(scrollToChapter||id){
   requestAnimationFrame(()=>{const top=$('.study').getBoundingClientRect().top+window.scrollY-$('header').offsetHeight;
    window.scrollTo({top,behavior:'instant'})})
  }else window.scrollTo({top:0,behavior:'instant'})
 }else{
  reading.replaceChildren();document.title='RT MARSOC — Marine Raiders | Arma 3';
  if(['about','gallery'].includes(section))document.getElementById(section).scrollIntoView({behavior:reduce.matches?'instant':'smooth'});
  else window.scrollTo({top:0,behavior:'instant'})
 }
}
window.addEventListener('hashchange',route);
if('scrollRestoration'in history)history.scrollRestoration='manual';
route();
