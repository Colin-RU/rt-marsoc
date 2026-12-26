(() => {
  'use strict';
  const pages = {
    roster: { title: 'Штатная структура', search: 'Игрок, звание, должность или допуск', mine: 'Моё назначение' },
    awards: { title: 'Наградной лист', search: 'Игрок, награда или основание', mine: 'Мои награды' },
    reports: { title: 'Отчёты', search: 'Автор, заголовок или текст', mine: 'Мои отчёты' }
  };
  const errors = {
    invalid: 'Проверьте поля и длину текста.',
    conflict: 'Данные уже изменились. Обновите список и проверьте запись перед повторной отправкой.',
    forbidden: 'Раздел доступен игрокам после одобрения RT Team. Если права изменились, обновите список.',
    scope: 'У вас нет прав на изменение этой записи. Обновите список или обратитесь в RT Team.',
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
  const marsocId = '1581574326144991252';
  const marsocSquads = ['1-е отделение', '2-е отделение', '3-е отделение'];
  const crewGroups = new Map([
    ['1581573919385854084','Авиагруппа'],
    ['1581704339825631414','Амфибийная группа']
  ]);
  // The roster API and Discord notices share one 55-character top-level field.
  // Only read groups saved for this unit, never old platoons or another unit's group.
  function crewName(assignment) {
    const title = crewGroups.get(assignment?.divisionId);
    const value = assignment?.platoon || '';
    const prefix = title + ' «';
    return title && value.startsWith(prefix) && value.endsWith('»') ? value.slice(prefix.length,-1) : '';
  }
  function crewFields(unitId,name) {
    const title = crewGroups.get(unitId);
    return {platoon:title && name ? title+' «'+name+'»' : '',squad:''};
  }
  const company = '1581379834574143561', platoonLead = '1581379838835433493', squadLead = '1581379841113198592';
  const commandTitles = new Map([
    [company,'Командир роты'], [platoonLead,'Командир взвода'], [squadLead,'Командир отделения']
  ]);
  const needsGroup = position => position===platoonLead || position===squadLead;
  const needsSquad = (position,unit) => position===squadLead && unit===marsocId;
  const roleNote = 'После сохранения бот обновит роли подразделения, звания и допусков в Discord.';
  const commandNote = roleNote + ' При смене должности бот также обновит командирскую роль.';
  const divisionLabels = {
    'MARSOC':'Основное подразделение', '4th AABn':'4-й амфибийный батальон', 'HMLA-267':'Вертолётная эскадрилья'
  };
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
    let divisionId = '';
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
          ${isRoster ? '<div class="ru-divisions" role="group" aria-label="Подразделения"></div>' : ''}
          <div class="ru-overview">
            <div><strong class="ru-count"></strong><p class="ru-access"></p></div>
            <div class="ru-create"></div>
          </div>
          <div class="ru-filters">
            <label class="ru-search">${icon('search')}<input type="search" aria-label="${page.search}" placeholder="${isRoster?'Поиск по подразделению':page.search}" maxlength="120"></label>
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
    async function send(operation='list', payload={}, quickRank=false) {
      if (busy || !active()) return;
      const read = operation==='list';
      setBusy(true);
      const slow = read ? setTimeout(() => {
        if (active()) announce('Ответ задерживается. Ждём список игроков и данные раздела…');
      },4500) : null;
      if (read) announce(isRoster ? 'Загружаем состав и назначения игроков…' : 'Обновляем список…');
      else if (quickRank) announce('Сохраняем звание…');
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
        if (isRoster) {
          if (!Array.isArray(data.divisions) || !data.divisions.length) throw Error('service');
          data.positions = data.positions.map(p=>({...p,name:commandTitles.get(p.id) || p.name}));
          divisionId = payload.divisionId || divisionId || data.me.scope?.divisionId || assignments.get(data.me.id)?.divisionId || '';
          if (!data.divisions.some(d=>d.id===divisionId)) divisionId = data.divisions[0].id;
        }
        if (dialog.open) dialog.close();
        if (!read && !quickRank) clearFilter();
        const saved = quickRank ? 'Звание сохранено.' : isRoster ? (operation==='delete' ? 'Игрок выписан.' : payload.version ? 'Назначение обновлено.' : 'Игрок добавлен в состав.')
          : operation==='delete' ? 'Запись удалена.' : 'Изменения сохранены.';
        const roleStatus = data.roleSync==='done' ? ' Роли в Discord обновлены.' :
          data.roleSync==='skipped' ? ' Роли не удалось обновить. Проверьте, что игрок на сервере Discord и его заявка одобрена.' :
          data.roleSync==='queued' ? ' Обновление ролей в Discord в очереди. Бот повторит попытку.' : '';
        announce(read ? '' : saved + roleStatus +
          (data.notice==='queued' ? ' Уведомление в Discord ожидает отправки.' :
           data.notice==='sent' ? ' Уведомление отправлено в Discord.' : ''));
        render();
        if (!read && !quickRank) status.scrollIntoView({block:'nearest'});
      } catch (error) {
        if (!active()) return;
        const text = read && error.name==='TimeoutError' ? 'Не удалось загрузить список за 25 секунд. Вход сохранён. Повторите попытку.' :
          Object.hasOwn(errors,error.message) ? errors[error.message] : errors.service;
        if (['membership','expired','forbidden'].includes(error.message)) {
          if (dialog.open) dialog.close();
          data = members = assignments = ranks = medals = null;
          clearFilter();
          $('.ru-panel').hidden = true;
          $('.ru-directory').replaceChildren();
          if (isRoster) { $('.ru-divisions').replaceChildren(); delete $('.ru-divisions').dataset.key; }
          feed.replaceChildren();
        }
        if (dialog.open) $('.ru-feedback').textContent = text;
        else {
          announce(text,true);
          if (quickRank && data) renderFeed();
          if (quickRank) status.scrollIntoView({block:'nearest'});
          if (!data) feed.innerHTML = action('reload','Попробовать снова');
        }
      } finally {
        clearTimeout(slow);
        if (active()) {
          setBusy(false);
          if (quickRank) feed.querySelector(`[data-rank="${CSS.escape(payload.id)}"]`)?.focus({preventScroll:true});
        }
      }
    }

    function render() {
      $('.ru-panel').hidden = false;
      const n = isRoster ? assignments.size : data.members.length;
      if (isRoster) delete $('.ru-divisions').dataset.key;
      if (isRoster && !n) clearFilter();
      const badges = isAwards ? data.members.reduce((sum,m) => sum + m.medals.length, data.awards.length) : 0;
      $('.ru-count').textContent = isRoster ? 'Личный состав'
        : isAwards ? plural(badges,'награда','награды','наград')
        : plural(data.reports.length,'отчёт','отчёта','отчётов');
      $('.ru-access').textContent = isReports ? 'Игроки RT могут читать и публиковать отчёты. Свои записи можно изменить или удалить.' +
          (data.me.staff ? ' Вам также доступно удаление чужих отчётов.' : '')
        : isRoster ? rosterAccess()
        : data.me.manage ? 'Вы можете вести наградной лист. Награды из Discord доступны для просмотра.'
        : 'Награды на сайте оформляет командование. Здесь также видны награды из Discord.';
      $('.ru-create').innerHTML = isRoster && data.me.manage
        ? action('add',icon('plus')+'Вписать игрока','','btn red')
        : isReports ? action('add',icon('plus')+'Написать отчёт','','btn red')
        : isAwards && data.me.manage && data.medals.length && n ? action('add',icon('plus')+'Наградить игрока','','btn red') : '';
      $('.ru-directory').innerHTML = isRoster ? `
        <details><summary>Что означают допуски</summary>
          <p>У игрока может быть несколько допусков. Командир смотрит результаты тестов и решает, какие допуски выдать.</p>
          <div class="ru-key">${data.qualifications.map(q=>`<span>${badge(q)} ${esc(qualificationName(q))}</span>`).join('')}</div>
        </details>` : isAwards && data.medals.length ? `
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
        ${filtered ? action('reset','Сбросить фильтры') : isReports ? '<p>Расскажите, как прошла игра.</p>' : ''}
      </div>`;
    }
    const displayName = (id,fallback) =>
      esc(members.get(id)?.name || fallback || 'Бывший участник') + (id===data.me.id ? self : '');
    function rosterAccess() {
      if (!data.me.manage) return 'Чтобы получить допуск или перевестись, обратитесь к своему командиру.';
      if (data.me.staff) return 'Звание в таблице сохраняется сразу. '+commandNote;
      const scope = data.me.scope;
      if (!scope) return 'Редактировать назначения командиров может только администрация.';
      const unit = data.divisions.find(d=>d.id===scope.divisionId)?.name;
      const area = [unit,needsGroup(scope.positionId) && scope.platoon,
        needsSquad(scope.positionId,scope.divisionId) && scope.squad].filter(Boolean).join(' · ');
      return area+'. Вы можете редактировать бойцов своего состава. Звание сохраняется сразу. '+roleNote+' Командиров назначает администрация.';
    }
    function canAdd(squad='') {
      const {manage,staff,scope} = data.me;
      if (!manage) return false;
      if (staff || scope===undefined) return true;
      return scope?.divisionId===divisionId && commandTitles.has(scope.positionId) &&
        (!needsGroup(scope.positionId) || !!(divisionId===marsocId ? norm(scope.platoon) : crewName(scope))) &&
        (!needsSquad(scope.positionId,divisionId) || !!norm(scope.squad)) &&
        (!squad || scope.positionId!==squadLead || norm(squad)===norm(scope.squad));
    }
    function canEdit(a) {
      if (!a || a.divisionId!==divisionId || !canAdd()) return false;
      if (a.editable!==undefined && a.editable!==true) return false;
      if (data.me.staff) return true;
      const scope = data.me.scope;
      return !a.positionId &&
        (!needsGroup(scope?.positionId) || norm(scope.platoon)===norm(a.platoon)) &&
        (!needsSquad(scope?.positionId,divisionId) || norm(scope.squad)===norm(a.squad));
    }
    function availablePlayers() {
      return (data.candidates || data.members).filter(m => !assignments.has(m.id))
        .slice().sort((a,b) => compare(a.name,b.name));
    }
    const qualificationName = q => q.name.replace(/^\S+\s+[—–-]\s*/u,'');
    const badge = q => `<span class="ru-badge" title="${esc(q.name)}" aria-label="${esc(q.name)}">${esc(q.name.split(' ')[0])}</span>`;
    function divisionTabs() {
      const strip = $('.ru-divisions');
      const selected = data.divisions.find(d=>d.id===divisionId);
      const counts = new Map(data.divisions.map(d=>[d.id,data.assignments.filter(a=>a.divisionId===d.id).length]));
      const markup = data.divisions.map(d=>`
        <button type="button" class="ru-branch" data-do="division" data-key="${esc(d.id)}" aria-pressed="${d.id===divisionId}">
          <strong>${esc(d.name)}</strong><small>${esc(divisionLabels[d.name] || 'Подразделение')}</small>
          <span aria-label="${players(counts.get(d.id))}">${counts.get(d.id)}</span>
        </button>`).join('');
      if (strip.dataset.key!==divisionId || strip.children.length!==data.divisions.length) {
        const tabFocused = strip.contains(document.activeElement);
        strip.innerHTML = markup;
        strip.dataset.key = divisionId;
        if (tabFocused) strip.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      }
      $('.ru-count').textContent = selected.name+' · '+players(counts.get(selected.id));
      return selected.name;
    }
    function roster(matches) {
      const unit = divisionTabs();
      const editable = canAdd();
      $('.ru-create').hidden = !editable;
      const infantry = divisionId===marsocId;
      const crewTitle = crewGroups.get(divisionId);
      const unitColumns = infantry ? ['Взвод','Отделение'] : crewTitle ? [crewTitle] : [];
      const columns = ['Игрок','Звание',...unitColumns,'Должность','Допуски'];
      if (editable) columns.push('Действия');
      const list = [];
      for (const a of assignments.values()) {
        if (a.divisionId!==divisionId) continue;
        const m = members.get(a.id);
        if (!m) continue;
        const rank = ranks.get(a.rankId)?.name || '';
        const quals = data.qualifications.filter(q=>a.qualificationIds.includes(q.id));
        const position = data.positions.find(p=>p.id===a.positionId)?.name || a.position || 'Боец';
        const unitValues = infantry ? [a.platoon,a.squad] : crewTitle ? [crewName(a)] : [];
        if (matches(m.id,m.name,rank,unit,...unitValues,position,...quals.map(q=>q.name))) {
          list.push({m,a,rank,unitValues,quals,position,priority:data.positions.findIndex(p=>p.id===a.positionId)});
        }
      }
      const first = (x,y,n) => Number(y.priority===n)-Number(x.priority===n);
      list.sort((x,y) => first(x,y,0) || compare(norm(x.unitValues[0]),norm(y.unitValues[0])) || first(x,y,1)
        || (infantry && compare(norm(x.a.squad),norm(y.a.squad))) || first(x,y,2) || compare(x.m.name,y.m.name));
      const blank = '<span class="ru-blank" aria-label="Не указано">—</span>';
      const text = v => v ? esc(v) : blank;
      const renderRows = group => group.map(({m,a,rank,unitValues,quals,position,priority},i) => {
        const allowed = canEdit(a);
        const rankCell = allowed ? rankPicker(a.rankId, m.id) : rankLabel(rank);
        const cells = [
          displayName(m.id), rankCell, ...unitValues.map(text), text(position),
          quals.length ? `<div class="ru-badges">${quals.map(badge).join('')}</div>` : blank
        ];
        if (editable) cells.push(allowed ? action('edit','Редактировать',m.id,'ru-record-edit') : blank);
        const separate = i && norm(unitValues[0])!==norm(group[i-1].unitValues[0]);
        return `<tr class="${priority>=0?'ru-lead ':''}${separate?'ru-division':''}">${cells.map((v,j) => j
          ? `<td data-label="${columns[j]}">${v}</td>`
          : `<th scope="row" id="ru-player-${esc(m.id)}">${v}</th>`).join('')}</tr>`;
      }).join('');
      const filtered = search.value.trim() || mine.getAttribute('aria-pressed')==='true';
      let rows;
      if (divisionId===marsocId) {
        // Squad headers exist independently of membership. Keep older/custom assignments visible.
        const groups = new Map(marsocSquads.map(name=>[norm(name),[]]));
        const other = [];
        for (const row of list) (groups.get(norm(row.a.squad)) || other).push(row);
        const heading = (name,count,standard) => `<tr class="ru-squad"><th colspan="${columns.length}">
          <div class="ru-squad-bar"><strong>${esc(name)}</strong>
            <span>${count ? players(count) : 'Пока нет игроков'}</span>
            ${standard && canAdd(name) ? action('add-squad','+ Вписать',name,'ru-add-squad') : ''}
          </div></th></tr>`;
        rows = marsocSquads.map(name=>{
          const group = groups.get(norm(name));
          if (filtered && !group.length) return '';
          return heading(name,group.length,true)+renderRows(group);
        }).join('');
        if (other.length) rows += heading('Другие назначения',other.length,false)+renderRows(other);
      } else {
        rows = renderRows(list);
      }
      const title = filtered ? (search.value.trim() ? 'Совпадений нет' : 'У вас пока нет назначения') : 'В '+esc(unit)+' пока нет игроков';
      const help = filtered ? action('reset','Сбросить фильтры') :
        editable ? '<p>Нажмите «Вписать игрока», чтобы выбрать участника и проверить его данные из Discord.</p>'
                 : '<p>Здесь появятся игроки, которых командиры внесут в состав.</p>';
      return `<div class="ru-sheet">
        <table class="ru-table${infantry?' ru-infantry':''}${editable?' ru-editable':''}" aria-label="Личный состав ${esc(unit)}">
          <thead${infantry && !list.length ? ' hidden' : ''}><tr>${columns.map(c=>`<th scope="col"${c==='Звание'?' id="ru-rank-title"':''}>${c}</th>`).join('')}</tr></thead>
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
    function rankLabel(name) {
      if (!name) return '<span class="ru-blank">Без звания</span>';
      const [title,grade] = name.split(' · ');
      const [code,description] = title.split(' — ');
      if (!description) return esc(name);
      return `<strong>${esc(code)}${grade ? ' · '+esc(grade) : ''}</strong> <span>${esc(description)}</span>`;
    }
    function rankPicker(rankId, playerId='') {
      const attrs = playerId
        ? `data-rank="${esc(playerId)}" aria-labelledby="ru-rank-title ru-player-${esc(playerId)}"`
        : 'name="rankId"';
      return `<span class="ru-rank-picker">
        <span aria-hidden="true">${rankLabel(ranks.get(rankId)?.name)}</span>
        <select ${attrs}><option value="">Без звания</option>${options(data.ranks,rankId)}</select>
      </span>`;
    }
    const list = (items,key) => [...new Set(items.map(x => x[key]).filter(Boolean))]
      .sort(compare).map(s => `<option value="${esc(s)}"></option>`).join('');
    const input = (label,name,value,len,extra='required') =>
      `<label>${label}<input type="text" name="${name}" maxlength="${len}" value="${esc(value)}" ${extra}></label>`;
    const area = (label,name,value,len,rows) => `<label>${label}
      <textarea name="${name}" rows="${rows}" maxlength="${len}" required>${esc(value)}</textarea>
      <span class="ru-length">${value?.length||0} / ${len}</span></label>`;
    function editDialog(id='', remove=false, squad='') {
      if (!data || busy) return;
      const item = isRoster ? assignments.get(id) : (isAwards ? data.awards : data.reports).find(r=>r.id===id);
      const member = members.get(isRoster ? id : item?.memberId);
      if ((id && !item) || (remove && !item) || (isRoster && item && !member)) return;
      if (!isReports && !data.me.manage) return;
      if (isRoster && !(item ? canEdit(item) : canAdd(squad))) return;
      const scope = isRoster && !data.me.staff ? data.me.scope : null;
      const fixedGroup = needsGroup(scope?.positionId);
      const fixedSquad = needsSquad(scope?.positionId,scope?.divisionId);
      if (isReports && item && item.authorId!==data.me.id && !(remove && data.me.staff)) return;
      let title, fields, submit;
      if (remove) {
        title = isRoster ? 'Выписать игрока?' : isAwards ? 'Удалить награждение?' : 'Удалить отчёт?';
        fields = `<p class="ru-target">${esc(isReports ? item.title : member?.name || 'Бывший участник')}</p>
          <p>${isRoster ? 'Бот снимет в Discord роли подразделения, звания и допусков из этой записи.' + (item.positionId ? ' Командирская роль тоже будет снята.' : '') + ' Зачёты и доступ к сайту сохранятся.' : isAwards ?
            esc(medals.get(item.medalId)?.name)+' · '+esc(moment(item.date)) : 'Отчёт больше не будет виден игрокам.'}</p>`;
        submit = isRoster ? 'Выписать' : 'Удалить';
      } else if (isRoster) {
        title = item ? 'Редактировать назначение' : squad ? 'Вписать в '+squad : 'Вписать игрока';
        submit = item ? 'Сохранить' : 'Вписать';
        const candidates = item ? [] : availablePlayers();
        if (!item && !candidates.length) {
          announce('Нет свободных кандидатов. Вписать можно игрока с одобренной заявкой, которого ещё нет в таблице.');
          return;
        }
        fields = `${item ? `<div class="ru-identity"><strong>${esc(member.name)}</strong>${action('prefill','Подставить роли из Discord')}</div>` :
          `<label>Игрок из Discord<select required name="id"><option value="">Выберите участника</option>${options(candidates)}</select></label>`}
          <div class="ru-assign"${item?'':' hidden'}>
            <div class="ru-field-grid">
              <label>Подразделение<select name="divisionId" required>${options(data.divisions.filter(d=>!scope||d.id===scope.divisionId),divisionId)}</select></label>
              <label>Должность<select name="positionId"><option value="">Боец</option></select></label>
              <label class="ru-wide">Звание${rankPicker('')}</label>
              ${input('Взвод','platoon','',55,'list="ru-platoons" placeholder="Выберите или укажите свой" autocomplete="off"')}
              <datalist id="ru-platoons"></datalist>
              ${input('Отделение','squad','',55,'list="ru-squads" placeholder="Выберите или укажите своё" autocomplete="off"')}
              <datalist id="ru-squads"></datalist>
              ${[...crewGroups].map(([key,title])=>`
                <label class="ru-wide" hidden>${title}
                  <input type="text" data-crew="${key}" maxlength="${55-title.length-3}" list="ru-crew-${key}"
                    placeholder="Выберите группу или введите название" autocomplete="off">
                </label>
                <datalist id="ru-crew-${key}">${list(data.assignments.filter(a=>a.divisionId===key)
                  .map(a=>({name:crewName(a)})),'name')}</datalist>`).join('')}
            </div>
            <div class="ru-results"></div>
            <fieldset class="ru-clearances">
              <legend>Допуски</legend>
              <p>Выберите все подтверждённые специальности. Решение о выдаче каждого допуска принимает командир.</p>
              <div class="ru-choices">${data.qualifications.map(q=>`
                <label><input type="checkbox" name="qualificationIds" aria-label="${esc(q.name)}" value="${esc(q.id)}">
                ${badge(q)}<span>${esc(qualificationName(q))}</span></label>`).join('')}</div>
              <label class="ru-confirm" hidden><input type="checkbox" name="confirmed">Подтверждаю подготовку игрока и выдачу выбранных допусков</label>
            </fieldset>
          </div>
          <p class="ru-note">${data.me.staff ? commandNote : roleNote + ' Назначать и снимать командиров может только администрация.'}</p>`;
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
        const el = form.elements;
        const boxes = [...form.querySelectorAll('[name="qualificationIds"]')];
        const crewInputs = form.querySelectorAll('input[data-crew]');
        el.platoon.readOnly = fixedGroup;
        el.squad.readOnly = fixedSquad;
        for (const field of crewInputs) field.readOnly = fixedGroup;
        function requirePlacement() {
          const unit = el.divisionId.value, position = el.positionId.value;
          el.platoon.required = unit===marsocId && needsGroup(position);
          el.squad.required = needsSquad(position,unit);
          for (const field of crewInputs) field.required = field.dataset.crew===unit && needsGroup(position);
        }
        const validate = () => {
          const adding = boxes.some(b=>b.checked && !item?.qualificationIds.includes(b.value));
          el.confirmed.required = adding;
          el.confirmed.checked = false;
          $('.ru-confirm').hidden = !adding;
        };
        const suggest = () => {
          requirePlacement();
          const infantry = el.divisionId.value===marsocId;
          el.platoon.closest('label').hidden = el.squad.closest('label').hidden = !infantry;
          for (const field of crewInputs) field.closest('label').hidden = field.dataset.crew!==el.divisionId.value;
          if (!infantry) return;
          const sameUnit = data.assignments.filter(a=>a.divisionId===marsocId);
          const numbers = [1,2,3,4,5,6,7,8,9];
          $('#ru-platoons').innerHTML = list([...sameUnit,...numbers.map(n=>({platoon:n+'-й взвод'}))],'platoon');
          $('#ru-squads').innerHTML = list([...sameUnit.filter(a=>norm(a.platoon)===norm(el.platoon.value)),
            ...marsocSquads.map(name=>({squad:name}))],'squad');
        };
        const showRank = () => {
          el.rankId.previousElementSibling.innerHTML = rankLabel(ranks.get(el.rankId.value)?.name);
        };
        function fill(person, saved) {
          $('.ru-assign').hidden = !person;
          if (!person) {
            el.confirmed.required = false;
            el.positionId.value = '';
            requirePlacement();
            return;
          }
          const source = saved || person;
          el.divisionId.value = scope?.divisionId || (squad ? marsocId : source.divisionId || divisionId);
          el.rankId.value = ranks.has(source.rankId) ? source.rankId : '';
          showRank();
          // A Discord prefill can suggest ranks and qualifications, never a new command appointment.
          const selected = item && !saved ? el.positionId.value : saved?.positionId || '';
          const positions = data.me.staff ? data.positions.filter(p=>commandTitles.has(p.id) && (person.id!==data.me.id || p.id===item?.positionId)) : [];
          el.positionId.innerHTML = '<option value="">Боец</option>'+options(positions,selected);
          if (!item || saved) {
            el.platoon.value = saved?.divisionId===marsocId ? saved.platoon : '';
            el.squad.value = saved?.divisionId===marsocId ? saved.squad : squad;
            for (const field of crewInputs) field.value = field.dataset.crew===saved?.divisionId ? crewName(saved) : '';
          }
          if (fixedGroup) {
            if (scope.divisionId===marsocId) el.platoon.value = scope.platoon;
            else for (const field of crewInputs) if (field.dataset.crew===scope.divisionId) field.value = crewName(scope);
          }
          if (fixedSquad) el.squad.value = scope.squad;
          for (const box of boxes) box.checked = source.qualificationIds.includes(box.value);
          suggest();
          validate();
          const results = [...(person.results || [])].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
          $('.ru-results').innerHTML = results.length ? `
            <details open><summary>Результаты тестов · ${results.length}</summary>
              <div class="ru-history">${results.map(r=>`<div>
                <span>${esc(r.title)}<small>${esc(moment(r.at))}</small></span>
                <strong>${esc(r.score)} / ${esc(r.total)}<small>Последний</small></strong>
                <strong>${esc(r.best)} / ${esc(r.total)}<small>Лучший</small></strong>
                <strong>${esc(r.attempts)}<small>Попыток</small></strong>
              </div>`).join('')}</div>
            </details>` : '<strong>Результаты тестов</strong><p>У игрока пока нет сохранённых попыток.</p>';
        }
        el.divisionId.onchange = suggest;
        el.positionId.onchange = requirePlacement;
        el.rankId.onchange = showRank;
        el.platoon.oninput = suggest;
        for (const box of boxes) box.onchange = validate;
        if (item) {
          fill(member,item);
          $('[data-do="prefill"]').onclick = () => fill(member);
        } else {
          const candidates = byId(availablePlayers());
          const picker = el.namedItem('id');
          picker.onchange = () => fill(candidates.get(picker.value));
        }
      }
      submitAction = () => {
        if (isRoster && !(item ? canEdit(item) : canAdd(squad))) return;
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
        if (isRoster) {
          if (scope) fields.divisionId = scope.divisionId;
          if (!data.me.staff) fields.positionId = '';
          if ((id||fields.id)===data.me.id && fields.positionId && fields.positionId!==item?.positionId) {
            $('.ru-feedback').textContent = 'Назначить вас командиром может другой участник RT Team.';
            return;
          }
          if (fields.divisionId!==marsocId) {
            const group = form.querySelector('input[data-crew="' + CSS.escape(fields.divisionId) + '"]');
            Object.assign(fields,crewFields(fields.divisionId,group?.value.trim()));
          }
          if (fixedGroup) fields.platoon = scope.platoon;
          if (fixedSquad) fields.squad = scope.squad;
          if ((needsGroup(fields.positionId) && !fields.platoon) || (needsSquad(fields.positionId,fields.divisionId) && !fields.squad)) {
            $('.ru-feedback').textContent = 'Укажите подразделение и место службы командира.';
            return;
          }
          fields.qualificationIds = new FormData(form).getAll('qualificationIds');
          fields.confirmed = form.elements.confirmed.checked;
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

    feed.addEventListener('change', event => {
      const select = event.target.closest('select[data-rank]');
      if (!select || !isRoster || !data?.me.manage || busy || dialog.open || !active()) return;
      const a = assignments.get(select.dataset.rank);
      if (!canEdit(a) || select.value===a.rankId || (select.value && !ranks.has(select.value))) return;
      const {id,version,positionId,qualificationIds,platoon,squad} = a;
      select.previousElementSibling.innerHTML = rankLabel(ranks.get(select.value)?.name);
      const grouping = divisionId===marsocId || a.editable!==undefined ? {platoon,squad} : crewFields(divisionId,crewName(a));
      send('save',{id,version,divisionId,positionId,qualificationIds,rankId:select.value,...grouping},true);
    },{signal});
    host.addEventListener('click', event => {
      const button = event.target.closest('button[data-do]');
      if (!button || busy || !active()) return;
      const {do:act,key} = button.dataset;
      switch (act) {
        case 'reload': send(); break;
        case 'reset': clearFilter(); renderFeed(); search.focus(); break;
        case 'division':
          if (!isRoster || !data.divisions.some(d=>d.id===key)) return;
          divisionId = key;
          clearFilter(); announce(); renderFeed(); break;
        case 'mine':
          if (isRoster && mine.getAttribute('aria-pressed')!=='true') {
            search.value = '';
            divisionId = assignments.get(data.me.id)?.divisionId || divisionId;
          }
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
        case 'add-squad':
          if (isRoster && divisionId===marsocId && marsocSquads.includes(key)) editDialog('',false,key);
          break;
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
