(() => {
  'use strict';
  const base='https://zksrecaqanxufvhmyvid.supabase.co/functions/v1/gallery';
  const alternate='https://zksrecaqanxufvhmyvid.functions.supabase.co/gallery';
  let preferred=base;
  const post={method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'};
  // Both URLs serve the same RT function. Probe with no account data. Switch
  // at most once, only for reads or a fresh remembered-device handshake.
  async function withFallback(parent,run){
    const first=preferred,other=first===base?alternate:base;
    const attempt=new AbortController(),probe=new AbortController();
    const stop=()=>{attempt.abort();probe.abort()};
    if(parent.signal.aborted)throw new DOMException('Отменено','AbortError');
    parent.signal.addEventListener('abort',stop,{once:true});
    const switchRoute=Symbol();
    let timer;
    const backup=new Promise(resolve=>{
      timer=setTimeout(async()=>{
        if(probe.signal.aborted)return;
        try{
          const response=await fetch(other,{...post,headers:{'Content-Type':'application/json'},
            body:JSON.stringify({action:'ping'}),signal:probe.signal});
          const data=await response.json();
          if(response.ok&&data.ok===true&&data.ready===true)resolve(switchRoute);
        }catch{/* Keep waiting for the original request within its deadline. */}
      },3000);
    });
    try{
      const result=await Promise.race([run(first,attempt),backup]);
      if(result!==switchRoute)return result;
    }catch(error){
      if(!error.connection||parent.signal.aborted)throw error;
    }finally{
      clearTimeout(timer);probe.abort();
      parent.signal.removeEventListener('abort',stop);
    }
    attempt.abort();
    if(parent.signal.aborted)throw new DOMException('Отменено','AbortError');
    preferred=other;
    return run(other,parent);
  }
  const allowed=['image/jpeg','image/png','image/webp','video/mp4','video/webm'];
  const labels={upload:'Загрузить', mine:'Мои материалы', pending:'На проверке'};
  const states={approved:'Опубликовано', pending:'На проверке', rejected:'Отклонено'};
  const uploadAccess='Загружать материалы могут участники с ролью «Игрок RT» или USMC и администрация RT.';
  const reviewAccess='Проверять публикации могут участники RT Team и старшие администраторы.';
  const errors={
    invalid:'Проверьте заполнение полей. Используйте обычный текст без ссылок и упоминаний.',
    membership:'Проверьте Discord ID. Для входа нужно состоять на сервере RT в Discord и принять его правила.',
    approval:'Для этого Discord ID пока нет допуска. Если вы уже подали заявку, дождитесь решения RT Team в Discord.',
    dm:'Разрешите личные сообщения от участников сервера RT, затем запросите новый код.',
    code:'Код не подошёл или истёк. Проверьте шесть цифр либо запросите новый код.',
    rate:'Слишком много попыток. Повторите позже.',
    codeRate:'Новый код можно запросить через 65 секунд после предыдущего. Доступно до пяти кодов за 24 часа.',
    uploadRate:'Достигнут лимит загрузок. Можно отправить до 6 материалов за 24 часа и оставить до 3 на проверке. Дождитесь решения или попробуйте позже.',
    service:'Не удалось получить ответ сервера. Проверьте подключение и повторите попытку.',
    expired:'Срок доступа истёк. Запросите новый код через Discord. Повторно подавать заявку не нужно.',
    forbidden:'У вас нет доступа к этому действию. Проверьте свои роли на сервере RT.',
    conflict:'Материал уже изменён. Обновите список, чтобы увидеть его текущий статус.',
    quota:'В хранилище галереи не хватает места. Сообщите об этом RT Team в Discord.',
    file:'Не удалось принять файл. Проверьте формат и размер или выберите другой файл.',
    discord:'Не удалось связаться с Discord. Повторите попытку позже.',
    timeout:'Сервер не ответил вовремя. Повторите попытку позже.',
    uploadTimeout:'Сервер не ответил вовремя. Перед повторной загрузкой проверьте раздел «Мои материалы».'
  };
  const id=s=>document.getElementById(s);
  const esc=v=>String(v??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
  const icon=n=>`<svg aria-hidden="true"><use href="#${n}"/></svg>`;
  const refresh=()=>window.dispatchEvent(new Event('galleryrefresh'));
  function dialog(name,label){
    const el=document.createElement('dialog');
    el.id=name;el.className='rtcm';el.setAttribute('aria-label',label);
    document.body.append(el);
    return el;
  }
  const main=dialog('rtCommunity','Материалы сообщества RT');
  const promptBox=dialog('rtConfirm','Подтверждение действия');
  const viewer=dialog('rtPreview','Просмотр материала');
  main.innerHTML=`<div class="cm-top"><div class="kicker">RT MARSOC <b></b> <span class="cm-scope">Галерея</span></div>
      <button type="button" class="cm-logout" hidden>Выйти</button>
      <button type="button" class="square cm-x" aria-label="Закрыть галерею">${icon('close')}</button></div>
      <div class="cm-wrap"><h2 id="cm-title"></h2>
      <div role="tablist" aria-label="Материалы сообщества" class="cm-tabs" hidden></div>
      <div id="cm-notice" role="status" aria-live="polite"></div><div id="cm-panel"></div></div>`;
  const panel=id('cm-panel'), message=id('cm-notice'), tabs=main.querySelector('.cm-tabs');
  const logout=main.querySelector('.cm-logout'), memberAccess=id('memberAccess');
  let auth=null, tab='upload', busy=false, expiresTimer, serial=0, previewURL;
  const active=()=>Boolean(auth && auth.until>Date.now());
  const isStaff=()=>active() && auth.staff===true;
  const atReview=()=>location.hash==='#gallery/review';
  const clearReview=()=>{if(atReview()) history.replaceState(history.state,'','#gallery')};
  const store=window.RTDevice;
  let generation=0, restoring=null, booting=true;
  const sessionNotice=id('sessionNotice'), retrySession=id('retrySession'), manualSession=id('manualSession');
  let recovery='', noticeTimer, restoreControl=null;
  function showRecovery(state='',text='',slow=false){
    recovery=state;
    clearTimeout(noticeTimer);
    sessionNotice.hidden=!state;
    sessionNotice.toggleAttribute('data-pending',state==='pending');
    retrySession.hidden=state!=='retry'&&!slow;
    retrySession.textContent=slow?'Начать заново':'Повторить вход';
    manualSession.hidden=!state;
    sessionNotice.querySelector('a').hidden=state!=='retry'&&!slow;
    sessionNotice.querySelector('span').textContent=text;
  }
  // An explicit choice of account always wins over a late background response.
  function chooseGuest(){
    if(active())return;
    generation++;
    restoreControl?.abort();
    showRecovery();
  }
  // Closing an unused application must leave a way back to the saved account.
  id('join').addEventListener('close',()=>{
    const turn=generation;
    if(main.open||auth)return;
    void store?.read().then(device=>{
      if(device&&turn===generation&&!auth&&!main.open&&!id('join').open)
        showRecovery('retry','На этом устройстве сохранён вход.')
    }).catch(()=>{})
  });
  const bus=(()=>{try{return new BroadcastChannel('rt-marsoc-session')}catch{return null}})();
  const validId=value=>/^[1-9]\d{16,19}$/.test(value||'')&&BigInt(value)<18446744073709551616n;
  const activation=()=>/^#activate\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(location.hash)?.[1];
  function updateAccess(){
    const signed=active();
    if(memberAccess)memberAccess.hidden=!signed;
    document.querySelectorAll('[data-join],section.enlist').forEach(el=>{
      el.hidden=signed;
    });
  }
  function stopSession(expired=false,reason='',removeKey=true,remote=false){
    const old=auth;
    generation++;
    restoreControl?.abort();
    showRecovery();
    if(old&&removeKey&&!remote)void request({action:'logout'}).catch(()=>{});
    if(old?.device&&removeKey&&!remote){
      void store.clear(old.device.id);
      bus?.postMessage({type:'logout',id:old.device.id})
    }
    clearTimeout(expiresTimer);auth=null;serial++;
    updateAccess();
    window.RTStudy?.lock(main.open?'':reason);
    if(promptBox.open)promptBox.close();
    if(viewer.open)viewer.close();
    stopMedia(main);panel.replaceChildren();
    if(main.open){login();if(expired)notice(errors.expired,true)}
    refresh();
  }
  const endSession=(expired=false,reason='')=>stopSession(expired,reason);
  if(bus)bus.onmessage=({data})=>{
    if(data?.type==='logout'&&data.id&&data.id===auth?.device?.id)stopSession(false,'',false,true)
  };
  function armTimer(session){
    clearTimeout(expiresTimer);
    const wait=session.until-Date.now();
    expiresTimer=setTimeout(()=>{
      if(auth!==session)return;
      if(session.device&&!document.hidden)void resume();
      else if(wait>0&&active())expiresTimer=setTimeout(()=>{if(auth===session&&!active())stopSession(true,'',false)},Math.max(1,session.until-Date.now()));
      else stopSession(true,'',false);
    },Math.max(5,wait-(session.device?300000:0)));
  }
  function accept(result,device,restored=false){
    if(!/^[-a-f0-9]{72}$/.test(result.token||''))throw Error('service');
    showRecovery();
    const renew=restored&&auth&&auth.device?.id===device?.id;
    const session={token:result.token,device,staff:result.staff===true,canUpload:result.canUpload===true,
      until:Date.now()+Math.min(result.ttl||3600,3600)*1000};
    if(renew){
      Object.assign(auth,session);
      armTimer(auth);updateAccess();refresh();
      if(main.open&&tab==='pending'&&!auth.staff)switchTab('pending');
      return;
    }
    auth=session;
    armTimer(session);updateAccess();refresh();
    window.RTStudy?.signedIn(restored);
  }
  async function restore(){
    const turn=generation,control=restoreControl=new AbortController();
    const start=performance.now(),deadline=start+25000;
    let device,step='device',slow=false;
    const labels={device:'Проверяем сохранённый вход…',begin:'Вход 1/2 · Подключаемся к серверу…',
      sign:'Вход 1/2 · Подтверждаем устройство…',resume:'Вход 2/2 · Проверяем доступ в Discord…',renew:'Открываем личные разделы…'};
    function progress(next){
      step=next;
      if(turn!==generation||active())return;
      if(recovery||performance.now()-start>=350)
        showRecovery('pending',labels[step]+(slow?' Соединение медленное. На вход отведено 25 секунд.':''),slow);
    }
    if(!active())noticeTimer=setTimeout(()=>progress(step),400);
    const warn=setTimeout(()=>{slow=true;progress(step)},4500);
    // Include local storage, signing and both response bodies in the same budget.
    const stop=setTimeout(()=>control.abort(),25000);
    const cancelled=new Promise((_,reject)=>control.signal.addEventListener('abort',()=>{
      reject(new DOMException('Время ожидания истекло','TimeoutError'));
    },{once:true}));
    const wait=operation=>Promise.race([operation,cancelled]);
    try{
      device=await wait(store?.read(true));
      if(turn!==generation)return;
      if(!device||auth?.device&&device.id!==auth.device.id){
        if(auth?.device)stopSession(false,'',false);
        else if(recovery==='pending')showRecovery();
        return;
      }
      const result=await wait(withFallback(control,async(endpoint,attempt)=>{
        const options={guest:true,deadline,control:attempt,endpoint};
        progress('begin');
        const first=await request({action:'begin',id:device.id},options);
        if(turn!==generation||attempt.signal.aborted)return;
        progress('sign');
        const signature=await store.sign(device,first.nonce);
        if(turn!==generation||attempt.signal.aborted)return;
        progress('resume');
        return request({action:'resume',id:device.id,nonce:first.nonce,signature},options);
      }));
      if(turn!==generation)return;
      progress('renew');
      const saved=await wait(store.renew?store.renew(device.id):store.read(true));
      if(turn!==generation)return;
      if(saved?.id!==device.id){
        if(auth)stopSession(false,'',false);
        else showRecovery();
        return
      }
      accept(result,device,true);
    }catch(e){
      if(turn!==generation)return;
      // Only begin confirms an expired device. A resume challenge can itself expire.
      if((step==='begin'&&e.status===401&&e.message==='expired')||(e.status===403&&['membership','approval'].includes(e.message))){
        void store.clear(device.id);
        if(auth)stopSession(true,errorText(e),false);
        else showRecovery('code',errorText(e));
      }else if(active()){
        clearTimeout(expiresTimer);
        expiresTimer=setTimeout(()=>void resume(),Math.min(60000,Math.max(1000,auth.until-Date.now())));
      }else{
        if(auth)stopSession(true,'',false);
        const reason=step==='device'||step==='renew'?'Браузер не открыл сохранённый вход.':
          step==='sign'?'Не удалось подтвердить устройство.':e.message==='discord'?errors.discord:
          e.name==='TimeoutError'?'Сервер входа долго не отвечает.':'Не удалось восстановить вход.';
        showRecovery('retry',e.message==='rate'?errors.rate:reason+' Попробуйте ещё раз без нового кода.');
      }
    }finally{
      clearTimeout(warn);clearTimeout(stop);clearTimeout(noticeTimer);
      if(restoreControl===control)restoreControl=null;
    }
  }
  function resume(){
    if(!restoring)restoring=restore().finally(()=>{restoring=null});
    return restoring
  }
  function checkDevice(){
    if(booting||document.hidden)return;
    if(auth?.device&&auth.until-Date.now()<300000)void resume();
    else if(auth&&!active())stopSession(true,'',false);
    else if(!auth&&!main.open&&!id('join')?.open)void resume();
  }

  function notice(text='',warning=false){
    message.classList.toggle('cm-warning',warning);
    message.textContent=text;
    if(text&&main.open&&message.getBoundingClientRect().top<main.getBoundingClientRect().top)main.scrollTop=0;
  }
  function stopMedia(el){
    el.querySelectorAll('video').forEach(v=>v.pause());
    if(el===main&&previewURL){URL.revokeObjectURL(previewURL);previewURL=null}
  }
  async function request(payload,options={}){
    const {file,title,guest=false}=options;
    if(!guest&&auth?.device&&!active()&&payload?.action!=='logout')await resume();
    const session=auth;
    const headers={'Content-Type':file?.type||'application/json'};
    if(!guest){
      if(!auth)throw Error('expired');
      if(!active()&&payload?.action!=='logout'){endSession(true);throw Error('expired')}
      headers['X-RT-Session']=auth.token;
    }
    if(file){headers['X-RT-Title']=encodeURIComponent(title);headers['X-RT-Consent']='yes'}
    // Bound the complete transfer, including a stalled body after HTTP headers.
    const control=options.control||new AbortController();
    const readOnly=['library','illustrations','public','pending','mine'].includes(payload?.action)||(payload?.action==='unit'&&payload.operation==='list');
    const timeout=options.deadline?Math.max(1,options.deadline-performance.now()):file?150000:readOnly?25000:30000;
    let timer,response,data;
    try{
      const deadline=new Promise((_,reject)=>{
        timer=setTimeout(()=>{
          reject(file?Error('uploadTimeout'):new DOMException('Время ожидания истекло','TimeoutError'));
          control.abort();
        },timeout);
      });
      const send=async(endpoint,attempt)=>{
        try{
          const res=await fetch(endpoint+(file?'?upload=1':''),{...post,keepalive:payload?.action==='logout',
            signal:attempt.signal,headers,body:file||JSON.stringify(payload)});
          return [res,await res.json().catch(e=>{if(e instanceof SyntaxError)return {};throw e})];
        }catch(error){
          if(attempt.signal.aborted)throw error;
          throw Object.assign(Error('service'),{connection:true});
        }
      };
      [response,data]=await Promise.race([deadline,readOnly?withFallback(control,send):send(options.endpoint||preferred,control)]);
    }finally{clearTimeout(timer)}
    if(!guest&&payload?.action!=='logout'){
      if(auth!==session)throw Error('expired');
      const denied=['approval','membership'].includes(data?.error);
      if(!active()||response.status===401||data?.error==='expired'||denied||
          (response.status===403&&data?.error!=='scope'&&['unit','library'].includes(payload?.action))){
        const reason=denied?errors[data.error]:response.status===403?errors.forbidden:errors.expired;
        endSession(!denied,reason);
        if(denied&&main.open)notice(errors[data.error],true);
        throw Object.assign(Error(data?.error||'expired'),{status:response.status});
      }
    }
    if(data?.error==='rate'){
      if(file)throw Error('uploadRate');
      if(payload?.action==='code')throw Error('codeRate')
    }
    if(!response.ok||!data?.ok)throw Object.assign(Error(data?.error||'service'),{status:response.status});
    return data;
  }
  function unitRequest(section,operation='list',data={}){
    return request({action:'unit',section,operation,data})
  }
  function loadLibrary(guideOnly=false){
    const session=auth;
    if(!session)return Promise.resolve(null);
    // Session restoration and route changes can request the same data in one frame.
    return session.libraryRequest??=fetchLibrary(session,guideOnly).finally(()=>{session.libraryRequest=null});
  }
  async function fetchLibrary(session,guideOnly){
    let result;
    try{
      result=await request({action:'library',lazyImages:true,guideOnly});
    }catch(e){
      if(auth===session&&(e.status===401||e.status===403||e.message==='expired'))endSession(true);
      return null;
    }
    if(auth!==session)return null;
    if(!active()){endSession(true);return null}
    const changed=['staff','canUpload'].some(k=>typeof result[k]==='boolean'&&session[k]!==result[k]);
    if(changed){
      for(const key of ['staff','canUpload'])if(typeof result[key]==='boolean')session[key]=result[key];
      if(!session.staff&&promptBox.open)promptBox.close();
      if(main.open&&tab!=='account'&&(!session.canUpload||tab==='pending'||tabs.hidden))switchTab(tab);
      refresh();
    }
    return result.library??null;
  }
  // Batch a chapter's images. Reuse earlier downloads only within this login.
  function lessonAsset(key,retry=false){
    const session=auth;
    if(!session||!active())return Promise.resolve(null);
    const cache=session.assets??=new Map(),old=cache.get(key);
    if(old&&(old.pending||(!retry&&old.until>Date.now())))return old.promise;
    const entry={pending:true};
    entry.promise=new Promise(resolve=>{entry.resolve=resolve});
    cache.set(key,entry);
    const queue=session.imageBatch??=new Map();
    queue.set(key,entry);
    if(queue.size===1)queueMicrotask(async()=>{
      session.imageBatch=null;
      const entries=[...queue];
      for(let offset=0;offset<entries.length;offset+=24){
        const batch=entries.slice(offset,offset+24);
        let images={};
        try{
          if(session===auth&&active()){
            const result=await request({action:'illustrations',keys:batch.map(([key])=>key)});
            if(session===auth&&active())images=result.images||{};
          }
        }catch{/* Each affected image has its own retry control. */}
        finally{
          for(const [name,item] of batch){
            const src=Object.hasOwn(images,name)&&typeof images[name]==='string'?images[name]:null;
            item.pending=false;item.until=Date.now()+3300000;
            if(!src)cache.delete(name);
            item.resolve(src);
          }
        }
      }
    });
    return entry.promise;
  }
  function errorText(e){return e.name==='TimeoutError'?errors.timeout:Object.hasOwn(errors,e.message)?errors[e.message]:errors.service}
  function lock(value){
    busy=value;
    main.setAttribute('aria-busy',String(value));
    for(const root of [main,promptBox]){
      if(value)root.querySelectorAll('button:not(:disabled),input:not(:disabled)').forEach(el=>{
        el.disabled=true;el.dataset.cmLocked='1'
      });
      else root.querySelectorAll('[data-cm-locked]').forEach(el=>{el.disabled=false;delete el.dataset.cmLocked});
    }
  }
  async function perform(task,progress=''){
    if(busy)return;
    const n=serial;
    lock(true);notice(progress);
    try{await task()}
    catch(e){
      if(n!==serial)return;
      if(e.message==='expired'||(auth&&e.message==='membership')){
        endSession();
        if(!main.open)open('mine');
        notice(errorText(e),true);return
      }
      if(e.message==='forbidden'&&isStaff()&&tab==='pending'){
        if(promptBox.open)promptBox.close();
        auth.staff=false;refresh();switchTab('pending');return
      }
      if(promptBox.open){
        promptBox.querySelector('[role=alert]').textContent=errorText(e);
        if(e.message==='conflict'){refresh();promptBox.querySelector('.cm-proceed').hidden=true}
      } else notice(errorText(e),true);
    } finally {lock(false)}
  }
  function resetUI(title,showTabs=active()){
    serial++;stopMedia(main);main.scrollTop=0;notice();
    const account=tab==='account';
    main.setAttribute('aria-label',account?'Вход на сайт RT':'Материалы сообщества RT');
    main.querySelector('.cm-scope').textContent=account?'Вход':'Галерея';
    main.querySelector('.cm-x').setAttribute('aria-label',account?'Закрыть окно входа':'Закрыть галерею');
    main.classList.toggle('cm-auth',!showTabs);
    id('cm-title').textContent=title;
    tabs.hidden=!showTabs;
    logout.hidden=!active();
    panel.replaceChildren();
    if(showTabs){
      panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','cm-tab-'+tab)
    }else{
      tabs.replaceChildren();
      panel.removeAttribute('role');panel.removeAttribute('aria-labelledby')
    }
  }
  function login(previous='',ref=''){
    const who=validId(previous)?previous:'';
    resetUI(ref?'Код из Discord':'Доступ к сайту',false);
    const intro=ref?'Введите шесть цифр из личного сообщения бота.':tab==='account'?
      'После одобрения RT Team бот пришлёт код в личные сообщения Discord. Если вы уже в RT, повторно заполнять анкету не нужно.':
      tab==='pending'?reviewAccess:uploadAccess;
    panel.innerHTML=`<form method="dialog" class="cm-login">
      <p>${intro} Одноразовый код действует 24 часа.</p>
      ${ref?'':`<label>Ваш Discord ID<input name="uid" inputmode="numeric" pattern="[1-9][0-9]{16,19}" maxlength="20" placeholder="17–20 цифр" value="${esc(who)}" required autocomplete="off"></label>
      <details><summary>Где найти Discord ID?</summary><p>В Discord включите «Настройки пользователя» → «Расширенные» → «Режим разработчика». В меню своего профиля выберите «Копировать ID пользователя».</p></details>`}
      <label>Код из сообщения бота<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required autocomplete="one-time-code"></label>
      <button type="button" class="cm-link cm-back">${ref?'Указать другой Discord ID или запросить код':'Получить код в Discord'}</button>
      <label class="agree cm-remember"><input name="remember" type="checkbox" checked>
      <span><strong>Запомнить меня</strong><small>На 30 дней с последнего посещения. На чужом устройстве снимите отметку.</small></span></label>
      <button class="btn red" type="submit">Подтвердить код ${icon('arrow')}</button>
      </form><div class="cm-apply"><strong>Впервые в RT?</strong><button class="textlink" type="button">Подать заявку ${icon('arrow')}</button></div>`;
    const form=panel.querySelector('form');
    const getId=()=>form.elements.uid?.value.trim()||who;
    panel.querySelector('.cm-apply button').onclick=()=>{
      if(busy)return;
      const uid=getId();
      main.close();
      id('joinButton').click();
      const field=id('candidate').elements.uid;
      if(validId(uid)){field.value=uid;field.dispatchEvent(new Event('input'))}
    };
    form.querySelector('.cm-back').onclick=()=>{
      if(ref){login(who);return}
      const uid=getId();
      if(!validId(uid)){notice('Сначала укажите свой Discord ID.',true);form.elements.uid.focus();return}
      perform(async()=>{
        const result=await request({action:'code',uid},{guest:true});
        if(!result.session)throw Error('service');
        login(uid,result.session);
        notice('Код отправлен в личные сообщения Discord.');
      },'Запрашиваем код…');
    };
    form.onsubmit=e=>{
      e.preventDefault();
      const uid=getId(),code=form.elements.code.value.trim();
      const remember=form.elements.remember.checked;
      if(!ref&&!validId(uid)){notice(errors.membership,true);return}
      perform(async()=>{
        const turn=++generation;
        let device=null;
        if(remember&&store)try{device=await store.create()}catch{}
        const result=await request({action:'verify',code,...(ref?{session:ref}:{uid}),
          ...(device?{device:{id:device.id,publicKey:device.publicKey}}:{})},{guest:true});
        if(turn!==generation)return;
        if(result.remembered&&device){
          try{await store.save(device)}catch{device=null}
        }else{device=null;await store?.clear()}
        if(turn!==generation)return;
        accept(result,device);
        if(tab==='account')main.close();else switchTab(tab);
        if(remember&&!device){
          const alert=document.createElement('p');
          alert.className='cm-device-warning';
          alert.setAttribute('role','status');
          alert.textContent='Браузер не смог запомнить устройство. Доступ сохранится только в этой вкладке в течение часа.';
          document.body.append(alert);setTimeout(()=>alert.remove(),10000)
        }
      },'Проверяем код…');
    };
    if(main.open)(ref||who?form.elements.code:form.elements.uid).focus();
  }
  function openCode(uid='',ref=''){
    if(active()||busy||main.open||promptBox.open||viewer.open)return;
    chooseGuest();
    tab='account';login(uid,ref);main.showModal();
    panel.querySelector(ref||validId(uid)?'input[name=code]':'input[name=uid]')?.focus()
  }
  function preview(url,kind,title){
    const el=document.createElement(kind==='video'?'video':'img');
    if(kind==='video'){
      el.controls=true;el.playsInline=true;el.muted=true;el.preload='metadata';
      el.setAttribute('aria-label',title);
      el.addEventListener('play',()=>main.querySelectorAll('video').forEach(other=>{if(other!==el)other.pause()}))
    }else {el.alt=title;el.loading='lazy'}
    el.onerror=()=>{
      const msg=document.createElement('span');msg.textContent='Предпросмотр недоступен';el.replaceWith(msg);
    };
    el.src=url;return el;
  }
  function zoom(url,kind,title){
    main.querySelectorAll('video').forEach(el=>el.pause());
    viewer.innerHTML=`<div class="cm-large"></div><div class="cm-large-title"><strong>${esc(title)}</strong>
      <button type="button" class="square" aria-label="Закрыть просмотр">${icon('close')}</button></div>`;
    viewer.querySelector('.cm-large').append(preview(url,kind,title));
    viewer.querySelector('button').onclick=()=>viewer.close();
    viewer.showModal()
  }
  function upload(){
    panel.innerHTML=`<form method="dialog" class="cm-upload">
      <div class="cm-source">
       <div class="cm-drop">
        <div class="cm-frame" hidden></div>
        <button class="cm-select" type="button"><span class="cm-add">${icon('plus')}</span><strong>Выберите файл</strong><span>или перетащите его сюда</span></button>
        <input hidden type="file" accept="${allowed.join(',')}" aria-label="Файл для публикации">
       </div>
       <div class="cm-filename" hidden><span></span><button class="cm-link" type="button">Заменить</button></div>
       <p class="cm-note">Фото JPEG, PNG, WebP до 8 МиБ<br>Видео MP4, WebM до 24 МиБ</p>
      </div>
      <div class="cm-data">
       <label>Название <span id="cm-count">0 / 80</span><input name="title" minlength="2" maxlength="80" placeholder="Например, возвращение на базу" required></label>
       <p>После одобрения RT Team материал станет общедоступным на сайте. Проверьте кадр, звук и метаданные файла. Уберите личные данные и приватную переписку.</p>
       <label class="agree"><input type="checkbox" required><span>У меня есть право опубликовать этот материал. Я согласен на его размещение в открытой галерее.</span></label>
       <button class="btn red" type="submit">Отправить на проверку${icon('arrow')}</button>
       <p class="cm-note">До 6 загрузок за сутки, до 3 материалов на проверке.</p>
      </div></form>`;
    const f=panel.querySelector('form'),drop=f.querySelector('.cm-drop'),input=f.querySelector('[type=file]'),
      frame=f.querySelector('.cm-frame'),pick=f.querySelector('.cm-select'),info=f.querySelector('.cm-filename'),
      title=f.elements.namedItem('title');
    let file;
    title.oninput=()=>{id('cm-count').textContent=title.value.length+' / 80';title.setCustomValidity('')};
    const select=files=>{
      if(!files?.length||busy)return;
      notice();
      const next=files[0],video=next.type.startsWith('video/');
      if(files.length!==1||!allowed.includes(next.type)||!next.size||next.size>(video?24:8)*1048576){
        file=null;stopMedia(main);frame.replaceChildren();frame.hidden=info.hidden=true;pick.hidden=false;
        notice(files.length>1?'Выберите один файл за раз.':errors.file,true);return
      }
      stopMedia(main);file=next;previewURL=URL.createObjectURL(file);
      frame.replaceChildren(preview(previewURL,video?'video':'image',file.name));
      frame.hidden=info.hidden=false;pick.hidden=true;
      info.querySelector('span').textContent=file.name+' · '+(file.size/1048576).toLocaleString('ru',{maximumFractionDigits:2})+' МиБ';
    };
    input.onchange=()=>{select(input.files);input.value=''};
    pick.onclick=info.querySelector('button').onclick=()=>input.click();
    drop.ondragover=e=>{e.preventDefault();drop.classList.add('cm-over')};
    drop.ondragleave=()=>drop.classList.remove('cm-over');
    drop.ondrop=e=>{e.preventDefault();drop.classList.remove('cm-over');select(e.dataTransfer.files)};
    f.onsubmit=e=>{
      e.preventDefault();
      if(!file){notice('Сначала выберите фото или видео.',true);pick.focus();return}
      const value=title.value.replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,' ').replace(/\s+/gu,' ').trim();
      if(value.length<2||value.length>80){title.setCustomValidity('Введите название от 2 до 80 символов.');title.reportValidity();return}
      if(/(https?:|www\.|discord\.gg|@|[<>\x60])/i.test(value)){
        title.setCustomValidity('Уберите ссылки, упоминания, угловые скобки и обратные кавычки.');title.reportValidity();return
      }
      const current=serial;
      perform(async()=>{
        await request(null,{file,title:value});
        if(serial===current)switchTab('mine','Материал отправлен на проверку. После одобрения он появится в галерее.');
      },'Загружаем файл. Не закрывайте окно…')
    };
  }

  function switchTab(next,text=''){
    if(!active()){endSession(true);return}
    const restricted=next==='pending'&&!isStaff();
    tab=next;
    if(restricted||!auth.canUpload){
      if(restricted)clearReview();
      resetUI('Материалы сообщества',false);
      notice([restricted&&reviewAccess,!auth.canUpload&&uploadAccess].filter(Boolean).join(' '),true);
      return;
    }
    resetUI('Материалы сообщества');
    tabs.innerHTML=Object.entries(labels).filter(([key])=>key!=='pending'||isStaff()).map(([key,name])=>
      `<button type="button" role="tab" data-tab="${key}" id="cm-tab-${key}" aria-controls="cm-panel" aria-selected="${key===tab}" tabindex="${key===tab?0:-1}">${name}</button>`).join('');
    for(const button of tabs.children)button.onclick=()=>{
      if(busy||tab===button.dataset.tab)return;
      switchTab(button.dataset.tab);id('cm-tab-'+tab)?.focus()
    };
    if(text)notice(text);
    if(tab==='upload')upload();else list();
  }
  tabs.onkeydown=e=>{
    if(busy||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    const arr=[...tabs.children],i=arr.indexOf(e.target),len=arr.length;
    const dest={Home:0,End:len-1,ArrowRight:(i+1)%len,ArrowLeft:(i+len-1)%len};
    arr[dest[e.key]].click()
  };
  function decide(action,mediaId,title=''){
    const approve=action==='approve',reject=action==='reject';
    if(busy||!active()||promptBox.open||viewer.open)return;
    const commit=()=>perform(async()=>{
      await request({action,id:mediaId});
      if(promptBox.open)promptBox.close();
      refresh();
      if(main.open&&active())switchTab(tab,approve?'Материал опубликован.':reject?'Материал отклонён.':'Материал удалён.');
    },approve?'Публикуем материал…':'');
    if(approve)return commit();
    promptBox.innerHTML=`<div class="cm-wrap"><div class="kicker">Галерея RT</div>
      <h2>${reject?'Отклонить':'Удалить'} материал?</h2>
      ${title?`<p><strong>${esc(title)}</strong></p>`:''}
      <p>${reject?'Материал не появится в галерее. Автор увидит решение в своих материалах.':'Материал исчезнет из галереи и списка автора. Отменить удаление нельзя.'}</p>
      <p role="alert"></p>
      <div class="cm-actions"><button type="button" class="cm-action cm-cancel">Отмена</button>
      <button type="button" class="cm-action cm-proceed">${reject?'Отклонить':'Удалить'}</button></div></div>`;
    promptBox.querySelector('.cm-cancel').onclick=()=>promptBox.close();
    promptBox.querySelector('.cm-proceed').onclick=commit;
    promptBox.showModal()
  }
  function card(item){
    const review=tab==='pending',el=document.createElement('article');
    const {id:mediaId,title,kind,status,uid,created_at}=item;
    let url;
    if(item.url)try{
      const src=new URL(item.url);
      if(src.origin===new URL(base).origin&&src.pathname.startsWith('/storage/v1/object/sign/rt-community/'))url=src.href;
    }catch{}
    const date=new Date(created_at).toLocaleDateString('ru-RU',{year:'numeric',month:'short',day:'numeric'});
    el.className='cm-card';
    el.innerHTML=`<div class="cm-frame"></div><div class="cm-meta"><strong class="cm-state cm-${status}">${states[status]}</strong>
      <span>${date}</span></div><h3>${esc(title)}</h3>
      ${review&&uid?`<p class="cm-note">Discord ID автора <strong>${esc(uid)}</strong></p>`:''}
      <div class="cm-actions">
      ${url?'<button class="cm-action cm-view" type="button">Открыть</button>':''}
      ${review?`<button class="cm-action" type="button" data-do="reject">Отклонить</button>
      <button class="cm-action cm-publish" type="button" data-do="approve" ${url?'':'disabled'}>Одобрить</button>`:
      '<button class="cm-action" type="button" data-do="delete">Удалить</button>'}</div>`;
    const frame=el.querySelector('.cm-frame');
    if(url){
      const media=preview(url,kind,title);
      frame.append(media);
      el.querySelector('.cm-view').onclick=()=>zoom(url,kind,title);
      if(kind==='image')media.onclick=()=>zoom(url,kind,title);
    }else frame.textContent=status==='rejected'?'Файл недоступен':'Предпросмотр недоступен';
    for(const button of el.querySelectorAll('[data-do]'))button.onclick=()=>decide(button.dataset.do,mediaId,title);
    return el;
  }
  async function list(){
    const n=++serial,review=tab==='pending';
    stopMedia(main);
    panel.innerHTML=`<div class="cm-listhead"><span role="status">Загружаем материалы…</span>
      <button class="cm-link" type="button" disabled>Обновить</button></div><div class="cm-grid"></div>`;
    const update=panel.querySelector('button'),grid=panel.querySelector('.cm-grid'),count=panel.querySelector('span');
    update.onclick=()=>{notice();list()};
    try{
      const {items}=await request({action:tab});
      if(n!==serial)return;
      if(!Array.isArray(items))throw Error('service');
      const rows=items.filter(item=>item&&Object.hasOwn(states,item.status)&&(!review||item.status==='pending'));
      count.textContent=(review?'На проверке · ':'Показано материалов · ')+rows.length;
      if(rows.length)grid.replaceChildren(...rows.map(card));
      else{
        grid.innerHTML=`<div class="cm-empty"><h3>${review?'Все материалы проверены':'Пока нет материалов'}</h3>
        <p>${review?'Здесь появятся новые фотографии и видео от участников RT.':'Загрузите первый скриншот или видео. Здесь можно будет посмотреть статус проверки.'}</p>
        ${review?'':'<button type="button" class="cm-link">Добавить материал</button>'}</div>`;
        if(!review)grid.querySelector('button').onclick=()=>switchTab('upload')
      }
    }catch(e){
      if(n!==serial)return;
      if(e.message==='expired')return endSession(true);
      if(e.message==='membership'){endSession();notice(errors.membership,true);return}
      if(review&&e.message==='forbidden'){
        auth.staff=false;refresh();switchTab('pending');return
      }
      count.textContent='Не удалось загрузить список';notice(errorText(e),true);
    }finally{update.disabled=false}
  }
  function open(next){
    if(busy||promptBox.open||viewer.open||main.open)return;
    if(auth&&!active()){if(auth.device){void resume().then(()=>{if(!active()&&auth)stopSession(true,'',false);open(next)});return}endSession()}
    if(!auth)chooseGuest();
    tab=next;
    if(active())switchTab(next);else login();
    if(!main.open)main.showModal();
    (panel.querySelector('.cm-login input')||id('cm-tab-'+tab)||main.querySelector('.cm-x')).focus();
  }
  for(const d of [main,promptBox,viewer]){
    d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
    d.addEventListener('click',e=>{
      if(busy||e.target!==d)return;
      const r=d.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()
    });
  }
  main.querySelector('.cm-x').onclick=()=>main.close();
  main.onclose=()=>{
    if(main.open)return;
    serial++;stopMedia(main);panel.replaceChildren();notice();clearReview();refresh();
    if(tab==='account'&&!active()&&window.RTStudy?.restrictedPage())location.hash='#about'
  };
  viewer.onclose=()=>{if(!viewer.open){stopMedia(viewer);viewer.replaceChildren()}};
  promptBox.onclose=()=>{if(!promptBox.open)promptBox.replaceChildren()};
  logout.onclick=()=>{clearReview();tab='upload';endSession()};
  memberAccess?.addEventListener('click',()=>{if(auth)endSession()});
  retrySession.onclick=async()=>{
    if(active()||retrySession.hidden)return;
    if(restoreControl){generation++;restoreControl.abort()}
    const turn=generation;
    showRecovery('pending','Проверяем сохранённый вход…');
    if(restoring)await restoring;
    if(turn===generation&&!active())void resume()
  };
  manualSession.onclick=()=>openCode();
  updateAccess();
  const ready=resume().catch(()=>{}).finally(()=>{
    booting=false;updateAccess();route()
  });
  window.RTGallery=Object.freeze({
    isStaff,active,loadLibrary,lessonAsset,unitRequest,ready,openCode,chooseGuest,
    publicGallery:offset=>request({action:'public',offset},{guest:true}),
    recovering:()=>recovery==='retry'||recovery==='pending',
    moderate(mediaId){
      if(isStaff()&&typeof mediaId==='string'&&mediaId)decide('delete',mediaId)
    }
  });
  id('contribute')?.addEventListener('click',()=>open('upload'));
  id('myMedia')?.addEventListener('click',()=>open('mine'));
  function route(){
    if(booting)return;
    const ref=activation();
    if(ref||location.hash==='#activate'){
      history.replaceState(history.state,'',active()?'#guide':'#about');
      if(!active())openCode('',ref||'');
      else window.dispatchEvent(new Event('hashchange'));
    }else if(atReview())open('pending')
  }
  window.addEventListener('hashchange',route);
  window.addEventListener('pageshow',e=>{if(e.persisted)checkDevice()});
  document.addEventListener('visibilitychange',checkDevice);
  window.addEventListener('online',checkDevice);
})();
