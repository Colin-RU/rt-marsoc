// Discord review worker. Only the server invokes this module.
// The gateway bot need not be interrupted. Session state survives edge restarts.
type Discord = (path: string, method?: string, body?: any) => Promise<any>
type Card = { channel: string; id: string; ready?: boolean; closed?: boolean; conflict?: boolean; hold?: boolean; inaccessibleUntil?: number }
type Review = {
  cards?: Record<string, Card>
  alerted?: boolean
  replacementFor?: string
  scanAfter?: string
  closed?: boolean
  publicClosed?: boolean
  applicantNotified?: boolean
  nickname?: "synced" | "manual"
  nicknameAttempts?: number
}
const GUILD = "1247656799423824016"
const CHANNEL = "1284348924823339008"
const TEAM = new Set(["1247656799436537892", "1302072054706606214", "1247656799436537893"])
const PLAYER = "1300239324310143088", USMC = "1581379884482306079", NOVICE = "1247656799423824023"
const READ = "🔎", YES = "✅", NO = "❌"
const valid = (id: any) => typeof id === "string" && /^\d{17,20}$/.test(id)
const missing = (e: any) => e?.status === 404
const denied = (e: any) => e?.status === 403 || missing(e)
const messages = (channel: string) => "/channels/" + channel + "/messages"
const memberPath = (uid: string) => "/guilds/" + GUILD + "/members/" + uid
const payload = (embed: any) => ({ embeds: [embed], allowed_mentions: { parse: [] } })
const ref = (id: string) => id.slice(0,8).toUpperCase()
const neutral = (done: boolean, id: string) => payload({
  color: done ? 0x64748b : 0xb32034,
  title: (done ? "RT MARSOC · Заявка рассмотрена" : "RT MARSOC · Новая заявка с сайта") + " № " + ref(id),
  description: done ? "Рассмотрение завершено." :
    "**RT Team** и старшие администраторы, нажмите 🔎, чтобы получить анкету в личных сообщениях бота.\n\nРешение принимает администратор в своей личной карточке. Реакции в этом канале не выдают роли.",
})
function field(value: unknown) {
  // A candidate cannot inject mentions, markdown, links or additional control text.
  const text = String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g," ")
    .replace(/@/g,"＠").replace(/[\x60]/g, "ʼ").replace(/\s+/g," ").trim() || "Не указано"
  const short = text.length <= 990 ? text : text.slice(0, 987).replace(/[\uD800-\uDBFF]$/, "") + "…"
  return "\x60\x60\x60\n" + short + "\n\x60\x60\x60"
}
function application(f: any, conflict = false) {
  return payload({
    title: "RT MARSOC · Заявка на вступление № " + ref(f.id),
    color: 0xb32034,
    description: conflict ? "Выбраны обе реакции. Чтобы принять решение, оставьте только одну." :
      "✅ Принять, установить игровой ник на сервере, выдать «Игрок RT» и «USMC» и снять «Новичок RT».\n❌ Отклонить без изменения ролей.",
    fields: [
      { name: "Игровое имя", value: field(f.nick) },
      { name: "Подтверждённый Discord ID", value: field(f.uid) },
      { name: "Опыт в Arma 3", value: field(f.experience) },
      { name: "Время для игры", value: field(f.schedule) },
      { name: "О себе", value: field(f.about) },
    ],
    footer: {text: "Бот проверяет решение каждые 10 секунд. Действует первый подтверждённый ответ."},
  })
}
async function post(api: Discord, channel: string, data: any, key: string) {
  if (!valid(channel)) throw Error("Invalid Discord channel")
  // The same scoped nonce closes the gap between a successful POST and an interrupted DB write.
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key)))
  const nonce = Array.from(digest.subarray(0,12), n=>n.toString(16).padStart(2,"0")).join("")
  const x = await api(messages(channel), "POST", {...data,nonce,enforce_nonce:true})
  if (!valid(x?.id) || x.channel_id !== channel) throw Error("Discord message not acknowledged")
  return x.id as string
}
async function dm(api: Discord, uid: string) {
  if (!valid(uid)) throw Error("Invalid recipient")
  const room = await api("/users/@me/channels","POST",{recipient_id:uid})
  if (!valid(room?.id) || room.type !== 1 || room.recipients?.length !== 1 || room.recipients[0].id !== uid) {
    throw Error("Not a one-to-one DM")
  }
  return room.id as string
}
async function member(api: Discord, id: string) {
  if (!valid(id)) return null
  try {
    const m=await api(memberPath(id))
    if (m?.user?.id===id && !m.user.bot && !m.user.system && !m.pending && Array.isArray(m.roles)) return m
    return null
  } catch(e) { if (missing(e)) return null; throw e }
}
function staff(m: any) {
  return Boolean(m?.roles?.some((id:string)=>TEAM.has(id)))
}
const reactionPath = (path:string, emoji:string) => path+"/reactions/"+encodeURIComponent(emoji)
async function reacts(api: Discord, path:string, emoji:string, user:string) {
  const people=await api(reactionPath(path,emoji)+"?limit=100")
  return people.some((p:any)=>p.id===user && !p.bot)
}
async function grant(api: Discord, uid: string) {
  const m=await member(api,uid)
  if (!m) throw Error("Candidate absent")
  const path=memberPath(uid)+"/roles/"
  for(const id of [PLAYER,USMC]) if (!m.roles.includes(id)) await api(path+id,"PUT")
  const current=await member(api,uid)
  if (![PLAYER,USMC].every(id=>current?.roles.includes(id))) throw Error("Incomplete grant")
  if (current.roles.includes(NOVICE)) await api(path+NOVICE,"DELETE")
  const now=await member(api,uid)
  if (!now || now.roles.includes(NOVICE) || ![PLAYER,USMC].every(id=>now.roles.includes(id))) throw Error("Incomplete handover")
}

export async function processQueue(sql: any, discord: Discord, onlyId?: string): Promise<any> {
  const deadline=Date.now()+35000
  const report={notified:false, checked:0, alerts:0, opened:0, approved:0, rejected:0, errors:0}
  const jobs=onlyId ? [{id:onlyId}] : await sql`
    select id from private.forms
    where (review_lock_until is null or review_lock_until < now())
      and (status in ('pending','approving') or
        (status in ('approved','rejected') and review_state->>'closed' = 'false'))
    order by review_checked_at nulls first, submitted_at, id limit 36`
  for (const job of jobs) {
    if (Date.now()>=deadline) break
    const [f]=await sql`
      update private.forms
      set review_token = gen_random_uuid(), review_lock_until=now()+interval '120 seconds', review_checked_at=now()
      where id=${job.id} and (review_lock_until is null or review_lock_until < now())
        and (status in ('pending','approving') or
          (status in ('approved','rejected') and review_state->>'closed' = 'false'))
      returning id,uid,nick,experience,about,schedule,status,message_id,reviewer,review_token,review_state,decided_at`
    if (!f) continue
    report.checked++
    const state: Review = typeof f.review_state==="string" ? JSON.parse(f.review_state) : f.review_state
    const cards=state.cards ||= {}
    const save=async () => {
      const [ok]=await sql`
        update private.forms set review_state=${JSON.stringify(state)}::text::jsonb,
          message_id=${f.message_id ?? null}, review_lock_until=now()+interval '120 seconds'
        where id=${f.id} and review_token=${f.review_token} returning id`
      if (!ok) throw Error("Lease expired")
    }
    const authorized=async (id:string)=> valid(id) && id!==f.uid && staff(await member(discord,id))
    const decide = async (id:string, yes:boolean) => {
      if (!valid(f.message_id) || !state.alerted || !cards[id]?.ready || cards[id].closed || !(await authorized(id))) return false
      const status = yes ? "approving" : "rejected"
      const [won]=await sql`
        update private.forms set status=${status}, reviewer=${id}, decided_at=now(),
        review_state=jsonb_set(review_state,'{closed}','false'::jsonb)
        where id=${f.id} and status='pending' and message_id is not null and review_token=${f.review_token} returning id`
      if (!won) throw Error("Decision conflict")
      state.closed=false
      f.status=status
      f.reviewer=id
      if (!yes) report.rejected++
      return true
    }
    const archive=async (card:Card, title:string)=>{
      try {
        await discord(messages(card.channel)+"/"+card.id,"PATCH",payload({title,color:0x64748b}))
      } catch(e) { if (!denied(e)) throw e }
      card.closed=true
      await save()
    }
    const candidateGone=async (card:Card)=>{
      // Keep the request pending. An approval from before a rejoin cannot grant roles.
      const notice = payload({
        title:"RT MARSOC · Участник недоступен",
        description:"Роли не выданы. Для повторного рассмотрения снимите ✅. Когда кандидат вернётся на сервер, примите решение ещё раз.",
        color:0xb32034,
      })
      await discord(messages(card.channel)+"/"+card.id,"PATCH",notice)

      card.hold=true
      await save()
    }
    const reviewExisting=async () => {
      for (const [id,card] of Object.entries(cards)) {
        if (Date.now()>=deadline) return
        if (card.closed || (card.inaccessibleUntil || 0)>Date.now()) continue
        try {
          if (!(await authorized(id))) {
            await archive(card,"RT MARSOC · Доступ к анкете закрыт")
            continue
          }
          const path=messages(card.channel)+"/"+card.id
          if (!card.ready) {
            for(const emoji of [YES,NO]) await discord(reactionPath(path,emoji)+"/@me","PUT")
            card.ready=true
            await save()
          }
          const yes=await reacts(discord,path,YES,id)
          const no=await reacts(discord,path,NO,id)
          if (card.hold) {
            if (yes) continue
            // Do not assume a returned member still wants to join. Require a fresh decision.
            card.hold=false
            if (!(await authorized(id))) continue
            await discord(path,"PATCH",application(f))

            card.conflict=false
            await save()
          }
          if (yes && !no && !(await member(discord,f.uid))) {
            await candidateGone(card)
            continue
          }
          if (yes!==no && await decide(id,yes)) return
          if (!!card.conflict !== (yes && no)) {
            if (!(await authorized(id))) continue
            await discord(path,"PATCH",application(f,yes && no))
            card.conflict=yes && no
            await save()
          }
        } catch(e) {
          if (!denied(e)) throw e
          // A lost DM must not block other reviewers. A re-open always checks roles anew.
          if (missing(e)) delete cards[id]
          else card.inaccessibleUntil=Date.now()+10*60*1000
          await save()
          report.errors++
        }
      }
    }
    const notify=async ()=>{
      if (!valid(f.message_id)) {
        f.message_id=await post(discord,CHANNEL,neutral(false,f.id),"announce-"+f.id+"-"+(state.replacementFor || "initial"))
        report.alerts++
        await save()
      }
      const path=messages(CHANNEL)+"/"+f.message_id
      if (!state.alerted) {
        await discord(reactionPath(path,READ)+"/@me","PUT")
        state.alerted=true
        await save()
      }
      // A submit request only delivers the channel notice. It cannot review or grant.
      if (onlyId) {report.notified=true;return}
      let after=valid(state.scanAfter)?state.scanAfter:""
      const previousCursor=after
      // Fresh member checks are repeated before any private data leaves the worker.
      outer:for(let page=0;page<10 && Date.now()<deadline;page++){
        const people=await discord(reactionPath(path,READ)+"?limit=100"+(after?"&after="+after:""))
        if (!Array.isArray(people)) throw Error("Notification not verified")
        if (f.status==="approving") return
        for(const p of people){
          if (Date.now()>=deadline) break outer
          if (valid(p.id)) after=p.id
          if (!valid(p.id) || p.bot || p.id===f.uid || cards[p.id]) continue
          try{
            if (!(await authorized(p.id))) continue
            const channel=await dm(discord,p.id)
            if (!(await authorized(p.id))) continue
            const id=await post(discord,channel,application(f),"review-"+f.id+"-"+f.message_id+"-"+p.id)
            const card:Card=cards[p.id]={channel,id}
            await save()
            report.opened++
            for(const emoji of [YES,NO]) await discord(reactionPath(messages(channel)+"/"+id,emoji)+"/@me","PUT")
            card.ready=true
            await save()
          } catch(e) { if (!denied(e)) throw e; report.errors++ }
        }
        if (people.length<100 || !valid(after)) {after="";break}
      }
      if (previousCursor!==after) {
        state.scanAfter=after
        await save()
      }
    }
    // Only the stored form and persisted approval can trigger a guild nickname change.
    const syncNickname=async ()=>{
      if (state.nickname) return
      const nick=f.nick
      if (!valid(f.reviewer) || f.uid===f.reviewer || typeof nick!=="string" ||
          nick.length<2 || nick.length>32 || nick!==nick.trim() ||
          /[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(nick)) {
        state.nickname="manual"
      } else {
        state.nicknameAttempts=(state.nicknameAttempts ?? 0)+1
        try {
          const m=await member(discord,f.uid)
          if (!m || ![PLAYER,USMC].every(id=>m.roles.includes(id)) ||
              (f.decided_at && Date.parse(m.joined_at)>new Date(f.decided_at).getTime())) {
            state.nickname="manual"
          } else if (m.nick===nick) {
            state.nickname="synced"
          } else {
            const updated=await discord(memberPath(f.uid),"PATCH",{nick})
            if (updated?.user?.id!==f.uid || updated.nick!==nick) throw Error("Nickname not confirmed")
            state.nickname="synced"
          }
        } catch(e:any) {
          if (denied(e) || e?.status===400 || state.nicknameAttempts>=3) state.nickname="manual"
          report.errors++
        }
      }
      await save()
    }
    const finish=async ()=>{
      const accepted=f.status==="approved"
      if (accepted) await syncNickname()
      if (!state.publicClosed) {
        if (valid(f.message_id)) {
          try {
            await discord(messages(CHANNEL)+"/"+f.message_id,"PATCH",neutral(true,f.id))
          } catch(e) { if (!denied(e)) throw e }
        }
        state.publicClosed=true
        await save()
      }
      if (!accepted || state.nickname) {
        const outcome=!accepted ? "Заявка отклонена" : state.nickname==="manual"
          ? "Роли выданы. Ник на сервере нужно проверить вручную"
          : "Заявка одобрена, роли выданы и ник установлен"
        for(const card of Object.values(cards)) {
          if (!card.closed) await archive(card,"RT MARSOC · "+outcome)
        }
      }
      if (!state.applicantNotified) {
        try {
          const channel=await dm(discord,f.uid)
          let description="К сожалению, вашу заявку отклонили. Роли не изменились. Если остались вопросы, обратитесь к RT Team."
          if(accepted){
            const [code]=await sql`select * from private.rt_login_code(${f.uid})`
            if(!code?.ref||!/^\d{6}$/.test(code.pin))throw Error("Code issuance failed")
            const expiry=Math.floor(new Date(code.valid_to).getTime()/1000)
            description="**RT Team одобрила вашу заявку.** Вы получили роли «Игрок RT» и USMC.\n\n"+
              "**Код для регистрации и входа**\n# "+code.pin+"\n"+
              "[Открыть сайт RT и ввести код](https://colin-ru.github.io/rt-marsoc/#activate/"+code.ref+")\n\n"+
              "Код одноразовый и действует 24 часа, до <t:"+expiry+":f>. Никому его не передавайте. "+
              "На своём устройстве оставьте отметку «Запомнить меня», чтобы не вводить код при каждом посещении.\n\n"+
              "[Подготовка к игре](https://discord.com/channels/1247656799423824016/1284349245113241610)"
          }
          const result=payload({
            title:accepted?"Добро пожаловать в RT Marine Raiders!":"RT MARSOC · Заявка рассмотрена",
            color:accepted?0x17765b:0x64748b,description
          })
          await post(discord,channel,result,"result-"+f.id)
        } catch(e) { if (!denied(e)) throw e; report.errors++ }
        state.applicantNotified=true
      }
      state.closed=!accepted || Boolean(state.nickname)
      await save()
    }
    try {
      if (!valid(f.uid)) throw Error("Invalid candidate")
      const clearDecision=async ()=>{
        await sql`update private.forms set status='pending',reviewer=null,decided_at=null
           where id=${f.id} and review_token=${f.review_token} and status='approving'`
        f.status="pending"
        f.reviewer=null
      }
      if (f.status==="pending" || f.status==="approving") {
        if (onlyId && f.status!=="pending") continue
        try {
          // A live channel notice is required even if a private vote is already queued.
          await notify()
        } catch(e) {
          if (!missing(e) || !valid(f.message_id)) throw e
          if (f.status==="approving") await clearDecision()
          for (const [id,card] of Object.entries(cards)) {
            if (!card.closed) await archive(card,"RT MARSOC · Откройте анкету заново в канале запрос-роли")
            delete cards[id]
          }
          state.replacementFor=f.message_id
          state.alerted=false
          state.scanAfter=""
          f.message_id=null
          await save()
          await notify()
          continue
        }
        if (onlyId) continue
        if (f.status==="pending" && Date.now()<deadline) await reviewExisting()
      }
      if (onlyId) continue
      if (f.status==="approving") {
        const card=cards[f.reviewer]
        const stillAllowed=valid(f.message_id) && state.alerted && card?.ready && !card.closed &&
          valid(card.id) && valid(card.channel) && await authorized(f.reviewer)
        const candidatePresent=stillAllowed && await member(discord,f.uid)
        if (!stillAllowed || !candidatePresent) {
          await clearDecision()
          if (stillAllowed && card) await candidateGone(card)
          continue
        }
        await grant(discord,f.uid)
        const [updated]=await sql`
          update private.forms set status='approved'
          where id=${f.id} and review_token=${f.review_token} and status='approving'
          returning id`
        if (!updated) throw Error("Lease expired")
        f.status="approved"
        report.approved++
      }
      if (f.status==="approved" || f.status==="rejected") await finish()
    } catch(e:any) {
      console.warn("RT review deferred",ref(f.id),e?.status??"internal",e?.code??"retry")
      report.errors++
    }
    finally {
      await sql`update private.forms set review_token=null,review_lock_until=null
        where id=${f.id} and review_token=${f.review_token}`
    }
  }
  return report
}
