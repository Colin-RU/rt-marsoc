export type UnitEvent = {
  section: 'roster' | 'awards' | 'reports'
  operation: 'create' | 'edit' | 'delete'
  actor: string
  target: string
  title: string
  previous?: string
  ref: string
}

const sections = {
  roster: {
    name: 'Штатная структура', color: 0x254678,
    create: 'Новое назначение', edit: 'Назначение изменено', delete: 'Назначение снято'
  },
  awards: {
    name: 'Наградной лист', color: 0xb78a3f,
    create: 'Новая награда', edit: 'Наградная запись обновлена', delete: 'Наградная запись удалена'
  },
  reports: {
    name: 'Отчёты', color: 0xbe232d,
    create: 'Новый отчёт', edit: 'Отчёт обновлён', delete: 'Отчёт удалён'
  }
}

// Keep only a short, single-line label. Never interpolate a report body or a free-form reason.
function label(value: string) {
  const text = value.slice(0, 1024).normalize('NFC')
    .replace(/[\p{Cf}\p{Cs}]/gu, '')
    .replace(/\[([^\]\n]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^<>]*>|@(?:here|everyone)\b|\b(?:[a-z]+:\/\/|www\.)\S+|\S+@\S+\.\S+/giu, ' ')
    .replace(/[\p{L}\p{N}-]+\.[\p{L}]{2,}\S*/gu, ' ')
    .replace(/\b\d{17,20}\b/g, ' ')
    .replace(/[^\p{L}\p{N}\p{M} .,!?()№«»"’'–—·/\-]/gu, ' ')
    .replace(/\s+/gu, ' ').trim()
  return text.length > 240 ? text.slice(0, 239).replace(/[\uD800-\uDBFF]$/, '') + '…' : text || 'Без названия'
}

export function unitNotice(e: UnitEvent) {
  if (![e.target, e.actor].every(id => typeof id === 'string' && /^[1-9]\d{16,19}$/.test(id)) ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(e.ref) ||
      !Object.hasOwn(sections, e.section) || !['create', 'edit', 'delete'].includes(e.operation)) {
    throw new TypeError('Invalid unit event')
  }
  const section = sections[e.section]
  const title = label(e.title)
  const lines: string[] = []
  if (e.section === 'roster' && e.operation === 'edit' && e.previous) {
    lines.push('**Было** · ' + label(e.previous), '**Стало** · ' + title)
  } else {
    lines.push(title)
  }
  if (e.actor !== e.target) {
    const action = {create: 'Запись добавил', edit: 'Запись изменил', delete: 'Запись удалил'}[e.operation]
    lines.push('', action + ' <@' + e.actor + '>')
  }
  return {
    content: '**' + section[e.operation] + '** · <@' + e.target + '>',
    embeds: [{
      title: section.name, url: 'https://colin-ru.github.io/rt-marsoc/#' + e.section,
      description: lines.join('\n'), color: e.operation === 'delete' ? 0x69757c : section.color
    }],
    allowed_mentions: {parse: [], users: [e.target], replied_user: false},
    nonce: e.ref.replaceAll('-', '').slice(0, 24),
    enforce_nonce: true
  }
}
