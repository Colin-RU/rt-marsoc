(() => {
  'use strict';
  const pages = {
    roster: { title: 'Штатная структура', search: 'Игрок, должность или отделение', mine: 'Моё назначение' },
    awards: { title: 'Наградной лист', search: 'Игрок, награда или основание', mine: 'Мои награды' },
    reports: { title: 'Отчёты', search: 'Автор, заголовок или текст', mine: 'Мои отчёты' }
  };
  const errors = {
    invalid: 'Проверьте поля и длину текста.',
    conflict: 'Данные уже изменились. Обновите список и проверьте запись перед повторной отправкой.',
    forbidden: 'Раздел доступен игрокам после одобрения RT Team. Если права изменились, обновите список.',
    discord: 'Discord не отвечает. Обновите список через минуту.',
    membership: 'Чтобы открыть раздел, вступите в Discord RT и примите правила сервера.',
    expired: 'Время входа истекло. Войдите через Discord ещё раз.',
    rate: 'Слишком много запросов. Подождите минуту и попробуйте снова.',
    service: 'Не удалось получить ответ сервера. Проверьте соединение и обновите список.'
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  const compare = new Intl.Collator('ru', { numeric:true, sensitivity:'base' }).compare;
  const norm = text => String(text ?? '').trim().toLowerCase().replaceAll('ё','е').replace(/\s+/gu,' ');
  const byId = items => new Map(items.map(item => [item.id, item]));
  const ymd = date => new Intl.DateTimeFormat('sv-SE', {
    year:'numeric', month:'2-digit', day:'2-digit', timeZone:'Europe/Moscow'
  }).format(date);
  const moment = date => {
    const d = new Date(date);
    if (!Number.isFinite(d.getTime())) return '';
    const time = String(date).length > 10;
    return d.toLocaleString('ru-RU', {
      dateStyle:'long', timeZone:'Europe/Moscow', ...(time && {timeStyle:'short'})
    }) + (time ? ' МСК' : '');
  };
  const plural = (n, one, few, many) =>
    n + ' ' + ((n%100>=11 && n%100<=14) ? many : n%10===1 ? one : n%10>=2 && n%10<=4 ? few : many);
  const players = n => plural(n, 'игрок', 'игрока', 'игроков');
  const hq = s => /^(?:hq|штаб)(?:$|\s|[·|—-])/iu.test(norm(s));
  const command = s => /ротн|взводн|командир|лидер|\bleader\b/iu.test(s || '');
  const action = (act, label, id='', cls='') =>
    `<button type="button" class="ru-button ${cls}" data-do="${act}" data-key="${esc(id)}">${label}</button>`;
  const self = '<span class="ru-self">Вы</span>';
  let dispose;
  function close() { dispose?.(); dispose = undefined; }

  function open(root, section, request) {
    close();
    if (!Object.hasOwn(pages,section)) return;
    const page = pages[section];
    const isRoster = section === 'roster', isAwards = section === 'awards', isReports = section === 'reports';
    const host = document.createElement('div');
    host.className = 'ru-unit ru-' + section;
    root.replaceChildren(host);
    const $ = sel => host.querySelector(sel);
    const lifetime = new AbortController();
    const {signal} = lifetime;
    const active = () => !signal.aborted && root.contains(host);
    let data, members, assignments, ranks, medals, busy = false;
    let submitAction = null;
    host.innerHTML = `
      <section class="bookCover ru-cover">
        <div class="block">
          <div class="kicker">RT MARSOC <b></b> Игрокам</div>
          <h1 tabindex="-1">${page.title}</h1>
          <div class="readtabs" role="navigation" aria-label="Разделы игроков">
            ${Object.entries(pages).map(([k,p]) => `<a href="#${k}"${k===section?' aria-current="page"':''}>${p.title}</a>`).join('')}
          </div>
        </div>
      </section>
      <section class="block ru-main" aria-label="${page.title}">
        <div class="ru-panel" hidden>
          <div class="ru-overview">
            <div><strong class="ru-count"></strong><p class="ru-access"></p></div>
            <div class="ru-create"></div>
          </div>
          <div class="ru-filters">
            <label class="ru-search">${icon('search')}<input type="search" aria-label="${page.search}" placeholder="${page.search}" maxlength="120"></label>
            <button type="button" class="ru-button ru-mine" data-do="mine" aria-pressed="false">${page.mine}</button>
            ${action('reload','Обновить')}
          </div>
        </div>
        <div class="ru-status" role="status" aria-live="polite"></div>
        <div class="ru-feed"></div>
        <div class="ru-directory"></div>
      </section>
      <dialog class="ru-dialog" aria-labelledby="ru-dialog-title"></dialog>`;
    const dialog = $('dialog'), feed = $('.ru-feed'), status = $('.ru-status');
    const mine = $('.ru-mine'), search = $('.ru-search input');
    dispose = () => {
      lifetime.abort();
      if (dialog.open) dialog.close();
      submitAction = null;
      data = members = assignments = ranks = medals = null;
      host.replaceChildren();
      host.remove();
    };
    document.title = page.title + ' | RT MARSOC';
    $('h1').focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});

    function setBusy(flag) {
      busy = flag;
      $('.ru-main').setAttribute('aria-busy',String(flag));
      for (const control of host.querySelectorAll('button, input, textarea, select')) control.disabled = flag;
    }
    function announce(text='', warning=false) {
      status.classList.toggle('ru-error',warning);
      status.textContent = text;
    }
    function clearFilter() {
      search.value = '';
      mine.setAttribute('aria-pressed','false');
    }
    async function send(operation='list', payload={}) {
      if (busy || !active()) return;
      const read = operation==='list';
      setBusy(true);
      if (read) announce('Обновляем список…');
      else $('.ru-feedback').textContent = 'Сохраняем изменения…';
      try {
        const response = await request(section, operation, payload);
        if (!active()) return;
        if (!response?.ok || !response.me) throw Error('service');
        data = response;
        members = byId(data.members);
        medals = byId(data.medals);
        ranks = byId(data.ranks);
        assignments = byId(data.assignments);
        if (dialog.open) dialog.close();
        if (!read) clearFilter();
        const saved = isRoster ? (operation==='delete' ? 'Игрок выписан.' : payload.version ? 'Назначение обновлено.' : 'Игрок добавлен в состав.')
          : operation==='delete' ? 'Запись удалена.' : 'Изменения сохранены.';
        announce(read ? '' : saved +
          (data.notice==='queued' ? ' Уведомление в Discord ожидает отправки.' :
           data.notice==='sent' ? ' Уведомление отправлено в Discord.' : ''));
        render();
        if (!read) status.scrollIntoView({block:'nearest'});
      } catch (error) {
        if (!active()) return;
        const text = Object.hasOwn(errors,error.message) ? errors[error.message] : errors.service;
        if (['membership','expired','forbidden'].includes(error.message)) {
          if (dialog.open) dialog.close();
          data = members = assignments = ranks = medals = null;
          clearFilter();
          $('.ru-panel').hidden = true;
          $('.ru-directory').replaceChildren();
          feed.replaceChildren();
        }
        if (dialog.open) $('.ru-feedback').textContent = text;
        else {
          announce(text,true);
          if (!data) feed.innerHTML = action('reload','Попробовать снова');
        }
      } finally {
        if (active()) setBusy(false);
      }
    }

    function render() {
      $('.ru-panel').hidden = false;
      const n = isRoster ? assignments.size : data.members.length;
      if (isRoster && !n) clearFilter();
      $('.ru-filters').hidden = isRoster && !n;
      const badges = data.members.reduce((sum,m) => sum + m.medals.length, data.awards.length);
      const units = new Set(data.assignments.map(a => norm(a.unit))).size;
      $('.ru-count').textContent = isRoster ? (n ? players(n)+' · '+plural(units,'подразделение','подразделения','подразделений') : 'Личный состав')
        : isAwards ? plural(badges,'награда','награды','наград')
        : plural(data.reports.length,'отчёт','отчёта','отчётов');
      $('.ru-access').textContent = isReports ? 'Игроки RT могут читать и публиковать отчёты. Свои записи можно изменить или удалить.' +
          (data.me.staff ? ' Вам также доступно удаление чужих отчётов.' : '')
        : isRoster ? (data.me.manage ? (n ? 'Выберите «Редактировать» в строке игрока, чтобы изменить назначение или выписать его.' : 'Командование вносит игроков в таблицу вручную.') : 'По вопросам назначения и перевода обратитесь к командиру.')
        : data.me.manage ? 'Вы можете вести наградной лист. Награды из Discord доступны для просмотра.'
        : 'Награды на сайте оформляет командование. Здесь также видны награды из Discord.';
      $('.ru-create').innerHTML = isRoster && data.me.manage
        ? action('add',icon('plus')+'Вписать игрока','','btn red')
        : isReports ? action('add',icon('plus')+'Написать отчёт','','btn red')
        : isAwards && data.me.manage && data.medals.length && n ? action('add',icon('plus')+'Наградить игрока','','btn red') : '';
      $('.ru-directory').innerHTML = isAwards && data.medals.length ? `
        <details><summary>Список наград RT · ${data.medals.length}</summary>
          <ol>${data.medals.map(m => `<li>${esc(m.name)}</li>`).join('')}</ol>
        </details>` : '';
      renderFeed();
    }
    function renderFeed() {
      if (!data) return;
      const q = norm(search.value);
      const onlyMe = mine.getAttribute('aria-pressed')==='true';
      const matches = (id,...values) => (!onlyMe || id===data.me.id) && (!q || norm(values.join(' ')).includes(q));
      const markup = isRoster ? roster(matches) : isAwards ? awards(matches) : reports(matches);
      const filtered = q || onlyMe;
      const empty = isAwards ? 'Наград пока нет.' : 'Пока нет отчётов.';
      feed.innerHTML = markup || `<div class="ru-empty">
        <strong>${filtered ? 'По этому запросу ничего не найдено.' : empty}</strong>
        ${filtered ? action('reset','Сбросить фильтры') : isReports ? '<p>Расскажите, как прошла игра или тренировка.</p>' : ''}
      </div>`;
    }
    const displayName = (id,fallback) =>
      esc(members.get(id)?.name || fallback || 'Бывший участник') + (id===data.me.id ? self : '');
    function availablePlayers() {
      return (data.candidates || data.members).filter(m => !assignments.has(m.id))
        .slice().sort((a,b) => compare(a.name,b.name));
    }
    function roster(matches) {
      const editable = data.me.manage;
      const columns = ['Игрок','Звание','Подразделение','Отделение','Должность','Специализация','Допуски'];
      if (editable && assignments.size) columns.push('Действия');
      const list = [];
      for (const a of assignments.values()) {
        const m = members.get(a.id);
        if (!m) continue;
        const rank = ranks.get(a.rankId)?.name || m.rank;
        if (matches(m.id,m.name,rank,a.unit,a.squad,a.position,a.specialization,a.clearance)) {
          list.push({m,a,rank,lead:!!m.command || command(a.position)});
        }
      }
      list.sort((x,y) => Number(hq(y.a.unit))-Number(hq(x.a.unit)) || compare(norm(x.a.unit),norm(y.a.unit))
        || compare(norm(x.a.squad),norm(y.a.squad)) || Number(y.lead)-Number(x.lead) || compare(x.m.name,y.m.name));
      const blank = '<span class="ru-blank" aria-label="Не указано">—</span>';
      const text = v => v ? esc(v) : blank;
      const rows = list.map(({m,a,rank,lead},i) => {
        const grade = rank?.split(' · ')[0] || '';
        const cells = [
          displayName(m.id), text(grade), text(a.unit), text(a.squad), text(a.position),
          text(a.specialization), text(a.clearance)
        ];
        if (editable) cells.push(action('edit','Редактировать',m.id,'ru-record-edit'));
        const separate = i && norm(a.unit)!==norm(list[i-1].a.unit);
        return `<tr class="${lead?'ru-lead ':''}${separate?'ru-division':''}">${cells.map((v,j) => j
          ? `<td data-label="${columns[j]}">${v}</td>`
          : `<th scope="row">${v}</th>`).join('')}</tr>`;
      }).join('');
      const filtered = search.value.trim() || mine.getAttribute('aria-pressed')==='true';
      const title = filtered ? (search.value.trim() ? 'Совпадений нет' : 'У вас пока нет назначения') : 'Назначений пока нет';
      const help = filtered ? action('reset','Сбросить фильтры') :
        editable ? '<p>Нажмите «Вписать игрока», выберите участника и укажите его должность.</p>'
                 : '<p>Здесь появятся игроки, которых командиры внесут в состав.</p>';
      return `<div class="ru-sheet">
        <table class="ru-table${editable && assignments.size?' ru-editable':''}" aria-label="Личный состав RT">
          <thead><tr>${columns.map(c=>`<th scope="col">${c}</th>`).join('')}</tr></thead>
          <tbody>${rows || `<tr><td class="ru-table-empty" colspan="${columns.length}"><strong>${title}</strong>${help}</td></tr>`}</tbody>
        </table>
      </div>`;
    }
    function controls(item, edit, remove) {
      return (edit||remove) ? `<div class="ru-controls">
        ${edit ? action('edit','Изменить',item.id) : ''}${remove ? action('remove','Удалить',item.id,'ru-danger') : ''}
      </div>` : '';
    }
    function awards(matches) {
      const items = [...data.awards].sort((a,b) => compare(b.date,a.date));
      for (const m of members.values()) {
        for (const medalId of m.medals) items.push({memberId:m.id,medalId,discord:true});
      }
      return items.map(a => {
        const name = medals.get(a.medalId)?.name || 'Награда RT';
        const author = a.discord ? 'Discord' : a.by;
        if (!matches(a.memberId,members.get(a.memberId)?.name,name,a.reason,author)) return '';
        return `<article class="ru-entry">
          <div class="ru-meta"><strong>${displayName(a.memberId)}</strong>${a.discord ? '<span>Из Discord</span>' : `<span>${esc(moment(a.date))}</span>`}</div>
          <h2>${esc(name)}</h2>
          ${a.reason ? `<p class="ru-copy">${esc(a.reason)}</p>` : ''}
          ${!a.discord ? `<div class="ru-bottom"><small>Оформление · ${esc(a.by)}</small>${controls(a,data.me.manage,data.me.manage)}</div>` : ''}
        </article>`;
      }).join('');
    }
    function reports(matches) {
      return [...data.reports].sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt))
        .filter(r => matches(r.authorId,r.title,r.body,r.by,members.get(r.authorId)?.name))
        .map(r => {
          const mine = r.authorId===data.me.id;
          const long = r.body.length>300 || r.body.split('\n').length>4;
          return `<article class="ru-entry">
            <div class="ru-meta"><strong>${displayName(r.authorId,r.by)}</strong><span>${esc(moment(r.createdAt))}</span></div>
            <h2>${esc(r.title)}</h2>
            <p class="ru-copy${long?' ru-brief':''}">${esc(r.body)}</p>
            <div class="ru-bottom">${long ? '<button type="button" data-do="expand" aria-expanded="false">Читать полностью</button>' : ''}
              ${r.version>1?'<small>Изменено</small>':''}
              ${controls(r,mine,mine||data.me.staff)}
            </div>
          </article>`;
        }).join('');
    }
    const options = (values, id) => values.map(v =>
      `<option value="${esc(v.id)}"${id===v.id?' selected':''}>${esc(v.name)}</option>`).join('');
    const list = (items,key) => [...new Set(items.map(x => x[key]).filter(Boolean))]
      .sort(compare).map(s => `<option value="${esc(s)}"></option>`).join('');
    const input = (label,name,value,len,extra='required') =>
      `<label>${label}<input type="text" name="${name}" maxlength="${len}" value="${esc(value)}" ${extra}></label>`;
    const area = (label,name,value,len,rows) => `<label>${label}
      <textarea name="${name}" rows="${rows}" maxlength="${len}" required>${esc(value)}</textarea>
      <span class="ru-length">${value?.length||0} / ${len}</span></label>`;
    function editDialog(id='', remove=false) {
      if (!data || busy) return;
      const item = isRoster ? assignments.get(id) : (isAwards ? data.awards : data.reports).find(r=>r.id===id);
      const member = members.get(isRoster ? id : item?.memberId);
      if ((id && !item) || (remove && !item) || (isRoster && item && !member)) return;
      if (!isReports && !data.me.manage) return;
      if (isReports && item && item.authorId!==data.me.id && !(remove && data.me.staff)) return;
      let title, fields, submit;
      if (remove) {
        title = isRoster ? 'Выписать игрока?' : isAwards ? 'Удалить награждение?' : 'Удалить отчёт?';
        fields = `<p class="ru-target">${esc(isReports ? item.title : member?.name || 'Бывший участник')}</p>
          <p>${isRoster ? 'Строка исчезнет из штатной структуры. Роли в Discord и доступ к сайту сохранятся.' : isAwards ?
            esc(medals.get(item.medalId)?.name)+' · '+esc(moment(item.date)) : 'Отчёт больше не будет виден игрокам.'}</p>`;
        submit = isRoster ? 'Выписать' : 'Удалить';
      } else if (isRoster) {
        title = item ? 'Редактировать назначение' : 'Вписать игрока';
        submit = item ? 'Сохранить' : 'Вписать';
        const candidates = item ? [] : availablePlayers();
        if (!item && !candidates.length) {
          announce('Нет свободных кандидатов. Вписать можно игрока с одобренной заявкой, которого ещё нет в таблице.');
          return;
        }
        fields = `${item ? `<p class="ru-target">${esc(member.name)}</p>` :
          `<label>Игрок<select required name="id"><option value="">Выберите участника</option>${options(candidates)}</select></label>`}
          <div class="ru-field-grid">
            ${input('Подразделение','unit',item?.unit,55,'required list="ru-units"')}
            <datalist id="ru-units">${list(data.assignments,'unit')}</datalist>
            ${input('Отделение','squad',item?.squad,55,'list="ru-squads" placeholder="Необязательно"')}
            <datalist id="ru-squads"></datalist>
            ${input('Должность','position',item?.position,65,'required list="ru-positions"')}
            <datalist id="ru-positions">${list(data.assignments,'position')}</datalist>
            <label>Звание<select name="rankId">
              <option value="">${member?.rank ? 'Из Discord · '+esc(member.rank) : 'Как в Discord'}</option>
              ${options(data.ranks,item?.rankId)}</select></label>
            ${input('Специализация','specialization',item?.specialization,80,'placeholder="Необязательно" list="ru-specs"')}
            <datalist id="ru-specs">${list(data.assignments,'specialization')}</datalist>
            ${input('Допуски','clearance',item?.clearance,160,'placeholder="Необязательно"')}
          </div>
          <p class="ru-note">Назначение действует только в штатной структуре сайта. Роли в Discord не изменятся.</p>`;
      } else if (isAwards) {
        title = item ? 'Изменить награждение' : 'Наградить игрока';
        submit = item ? 'Сохранить' : 'Наградить';
        fields = `<label>Игрок<select required name="memberId">
          <option value="">Выберите игрока</option>
          ${options([...data.members].sort((a,b)=>compare(a.name,b.name)),item?.memberId)}</select></label>
          <label>Награда<select required name="medalId">
          <option value="">Выберите награду</option>${options(data.medals,item?.medalId)}</select></label>
          <label>Дата награждения<input type="date" name="date" max="${ymd(new Date())}" value="${esc(item?.date || ymd(new Date()))}" required></label>
          ${area('За что награждён игрок','reason',item?.reason,500,3)}`;
      } else {
        title = item ? 'Изменить отчёт' : 'Новый отчёт';
        submit = item ? 'Сохранить' : 'Опубликовать';
        fields = `${input('Заголовок','title',item?.title,100)}
          ${area('Текст отчёта','body',item?.body,4000,8)}
          <p class="ru-note">Отчёт увидят все игроки RT.</p>`;
      }
      const ping = isReports ? 'автора отчёта' : isAwards ? 'награждённого игрока' : 'игрока';
      dialog.innerHTML = `
        <form class="ru-form">
          <div class="ru-formhead"><div class="kicker">${page.title}</div>
            <button type="button" aria-label="Закрыть" data-do="cancel">${icon('close')}</button></div>
          <h2 id="ru-dialog-title">${title}</h2>
          ${fields}
          <p class="ru-notify">В Discord бот опубликует уведомление в канале «Сводки штаба» и упомянет ${ping}.${isReports ? ' В уведомление попадёт только заголовок отчёта. Полный текст доступен игрокам на сайте.' : ''}</p>
          <p class="ru-feedback" role="alert"></p>
          <div class="ru-buttons"><button class="btn red" type="submit">${submit}</button>
            ${action('cancel','Отмена')}
            ${isRoster && item && !remove ? action('remove','Выписать',id,'ru-danger') : ''}
          </div>
        </form>`;
      const form = $('form');
      if (isRoster && !remove) {
        const updateSquads = () => {
          const unit = norm(form.elements.unit.value);
          $('#ru-squads').innerHTML = list(data.assignments.filter(a => norm(a.unit)===unit),'squad');
        };
        updateSquads();
        form.elements.unit.oninput = updateSquads;
      }
      submitAction = () => {
        if (remove) return send('delete',{id,version:item.version});
        const fields = Object.fromEntries(new FormData(form));
        for (const [name,value] of Object.entries(fields)) {
          fields[name] = value.trim();
          if (!fields[name] && form.elements.namedItem(name)?.required) {
            $('.ru-feedback').textContent = 'Заполните обязательные поля.';
            form.elements.namedItem(name).focus();
            return;
          }
        }
        if (item) Object.assign(fields,{id,version:item.version});
        else if (isRoster) {
          if (!availablePlayers().some(m=>m.id===fields.id)) return;
          fields.version = 0;
        }
        return send('save', fields);
      };
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      dialog.querySelector(remove?'[data-do="cancel"].ru-button':'input,textarea,select')?.focus({preventScroll:true});
    }

    host.addEventListener('click', event => {
      const button = event.target.closest('button[data-do]');
      if (!button || busy || !active()) return;
      const {do:act,key} = button.dataset;
      switch (act) {
        case 'reload': send(); break;
        case 'reset': clearFilter(); renderFeed(); search.focus(); break;
        case 'mine':
          mine.setAttribute('aria-pressed',String(mine.getAttribute('aria-pressed')!=='true'));
          renderFeed(); break;
        case 'expand': {
          const expand = button.getAttribute('aria-expanded')!=='true';
          button.closest('article').querySelector('.ru-copy').classList.toggle('ru-brief',!expand);
          button.setAttribute('aria-expanded',String(expand));
          button.textContent = expand ? 'Свернуть' : 'Читать полностью';
          if (!expand) button.scrollIntoView({block:'nearest'});
          break;
        }
        case 'cancel': dialog.close(); break;
        case 'remove': editDialog(key,true); break;
        case 'edit': editDialog(key); break;
        case 'add': editDialog(); break;
      }
    },{signal});
    dialog.addEventListener('cancel',e => { if (busy) e.preventDefault(); },{signal});
    dialog.addEventListener('close',() => {
      if (!dialog.open) { dialog.replaceChildren(); submitAction=null; }
    },{signal});
    host.addEventListener('submit',e => {
      e.preventDefault();
      if (dialog.open && !busy && active()) submitAction?.();
    },{signal});
    search.addEventListener('input',renderFeed,{signal});
    dialog.addEventListener('input', e => {
      const el = e.target;
      if (el.matches('textarea')) el.nextElementSibling.textContent = el.value.length+' / '+el.maxLength;
    },{signal});
    send();
  }
  window.RTUnit = Object.freeze({ open, close });
})();
