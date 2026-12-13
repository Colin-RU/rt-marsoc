// Pre-review checks. No role grants or staff notifications until the applicant confirms.
type Discord = (path:string,method?:string,payload?:unknown)=>Promise<any>
type Member = (discord:Discord,uid:string)=>Promise<string>
type Fields = {nick:string,experience:string,about:string,schedule:string}
type Receipt = {ok:true,ref:string}|{error:'existing'|'dm'|'discord'}
type Outcome = 'confirmed'|'expired'|'duplicate'|'ineligible'|'failed'
const outcome:Record<Outcome,string>={
 confirmed:'Заявка подтверждена и передана RT Team. Решение придёт в личные сообщения Discord.',
 expired:'Время подтверждения истекло. Чтобы подать заявку, заполните анкету на сайте ещё раз.',
 duplicate:'У вас уже есть заявка или доступ к проекту. Повторную заявку не отправили.',
 ineligible:'Заявку не отправили. Проверьте участие в Discord RT и при необходимости обратитесь в RT Team.',
 failed:'Не удалось начать подтверждение. Попробуйте подать заявку на сайте ещё раз.'
}
const emoji=encodeURIComponent('✅')
const valid=(s:unknown):s is string=>typeof s==='string'&&/^[1-9][0-9]{16,19}$/.test(s)
const ref=(id:string)=>id.slice(0,8).toUpperCase()
const path=(room:string,msg:string)=>'/channels/'+room+'/messages/'+msg
const field=(name:string,value:string)=>({
 name,value:'```\n'+value.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,' ')
 .replace(/@/g,'＠').replace(/\x60/g,'ʼ')+'\n```'
})
function question(id:string,details:Fields){
 return {
  nonce:id.replaceAll('-','').slice(0,24),enforce_nonce:true,allowed_mentions:{parse:[]},
  embeds:[{
   title:'RT MARSOC · Заявка № '+ref(id),color:12523556,
   description:'Проверьте анкету. Если это ваша заявка, нажмите **✅ под сообщением** в течение **15 минут**. Тогда её увидит RT Team.\n\nЕсли вы не подавали эту заявку, оставьте сообщение без реакции.',
   fields:[field('Игровой ник',details.nick),field('Опыт в Arma 3',details.experience),
    field('Когда удобно играть',details.schedule),field('О себе',details.about)]
  }]
 }
}
async function receipt(discord:Discord,url:string,id:string,result:Outcome){
 await discord(url,'PATCH',{allowed_mentions:{parse:[]},embeds:[{
  title:'RT MARSOC · Заявка № '+ref(id),description:outcome[result],
  color:result==='confirmed'?0x26774b:0x64748b
 }]})
}

export async function sendConfirmation(sql:any,discord:Discord,uid:string,details:Fields,joined:string):Promise<Receipt>{
 const id=crypto.randomUUID()
 // A single outstanding DM per applicant. Only the owner of this UUID may finish the reservation.
 const [held]=await sql`insert into private.rt_join_checks(uid,id,details)
   select ${uid},${id}::uuid,${JSON.stringify({...details,joined})}::text::jsonb
   where not exists (select 1 from private.forms where uid=${uid} and
     (status in ('pending','approving') or submitted_at>now()-interval '12 hours'))
   on conflict(uid) do update set id=excluded.id,details=excluded.details,channel_id=null,message_id=null,
    expires=excluded.expires,check_after=excluded.check_after
   where rt_join_checks.expires<=now()
   returning id`
 if(!held)return {error:'existing'}
 let message=''
 try{
  const room=await discord('/users/@me/channels','POST',{recipient_id:uid})
  if(!valid(room?.id)||room.type!==1||!Array.isArray(room.recipients)||room.recipients.length!==1||
    room.recipients[0]?.id!==uid||room.recipients[0].bot)throw Error('Invalid DM')
  const sent=await discord('/channels/'+room.id+'/messages','POST',question(id,details))
  if(!valid(sent?.id)||sent.channel_id!==room.id)throw Error('Unconfirmed delivery')
  message=path(room.id,sent.id)
  await discord(message+'/reactions/'+emoji+'/@me','PUT')
  const [linked]=await sql`update private.rt_join_checks set channel_id=${room.id},message_id=${sent.id},
   expires=now()+interval '15 minutes', check_after=now()
   where uid=${uid} and id=${id} and message_id is null and expires>now() returning id`
  if(!linked)throw Error('Reservation expired')
  return {ok:true,ref:ref(id)}
 }catch(e:any){
  const [cancelled]=await sql`delete from private.rt_join_checks where uid=${uid} and id=${id} and message_id is null returning id`
  if(message&&cancelled)await receipt(discord,message,id,'failed').catch(()=>{})
  return {error:e?.status===403?'dm':'discord'}
 }
}

export async function processConfirmations(sql:any,discord:Discord,member:Member){
 // An exact DB timestamp acts as a lease. An old worker cannot complete a replaced or reclaimed request.
 const batch=await sql`with due as (
   select id from private.rt_join_checks where check_after<=now() and (message_id is not null or expires<=now())
   order by check_after,id limit 8 for update skip locked
  ) update private.rt_join_checks c set check_after=clock_timestamp()+interval '90 seconds'
   from due where c.id=due.id
   returning c.uid,c.id,c.details,c.channel_id,c.message_id,c.check_after::text lease,
    c.expires<=now() expired,c.expires<=now()-interval '1 hour' abandoned`
 async function check(c:any){
  const discard=()=>sql`delete from private.rt_join_checks where id=${c.id} and check_after=${c.lease}::timestamptz`
  const retry=()=>sql`update private.rt_join_checks set check_after=now()+interval '5 seconds'
    where id=${c.id} and check_after=${c.lease}::timestamptz`
  if(c.abandoned||!valid(c.uid)||!valid(c.channel_id)||!valid(c.message_id)){await discard();return}
  const url=path(c.channel_id,c.message_id)
  const details=typeof c.details==='string'?JSON.parse(c.details):c.details
  let result:Outcome|undefined=details.result
  let stored=Boolean(result)
  try{
   if(!result&&!c.expired){
    const people=await discord(url+'/reactions/'+emoji+'?limit=100')
    if(!Array.isArray(people)||!people.some(p=>p?.id===c.uid&&!p.bot&&!p.system)){await retry();return}
    let joined=''
    try{joined=await member(discord,c.uid)}
    catch(e:any){
     if(e?.code!=='membership'&&e?.code!=='member')throw e
     result=e.code==='member'?'duplicate':'ineligible'
    }
    if(!result&&joined!==details.joined)result='ineligible'
    if(!result){
     // Insert and redact the pending data in one statement. Retrying a failed DM edit
     // reads only the receipt and can never submit the same candidate twice.
     const [closed]=await sql`with candidate as (
       select * from private.rt_join_checks where id=${c.id} and uid=${c.uid}
        and check_after=${c.lease}::timestamptz and expires>clock_timestamp()
        and not (details ? 'result') for update
      ), submitted as (
       insert into private.forms(id,uid,nick,experience,about,schedule)
       select id,uid,details->>'nick',details->>'experience',details->>'about',details->>'schedule'
       from candidate c where not exists (select 1 from private.forms f where f.uid=c.uid and
        (f.status in ('pending','approving') or f.submitted_at>now()-interval '12 hours'))
       and not exists(select 1 from private.rt_admissions a where a.uid=c.uid and a.approved_at>=${joined}::timestamptz)
       on conflict do nothing returning id
      ) update private.rt_join_checks j set details=jsonb_build_object('result',
       case when exists(select 1 from submitted) then 'confirmed' else 'duplicate' end)
       from candidate where j.id=candidate.id returning j.details->>'result' as result`
     if(!closed){await retry();return}
     result=closed.result
     stored=true
    }
   }
   if(!result)result='expired'
   if(!stored){
    const [closed]=await sql`update private.rt_join_checks set details=jsonb_build_object('result',${result}::text)
     where id=${c.id} and check_after=${c.lease}::timestamptz returning id`
    if(!closed)return
   }
   await receipt(discord,url,c.id,result)
   await discard()
  }catch(e:any){
   if(e?.status===404)await discard()
   else await retry()
  }
 }
 await Promise.allSettled(batch.map(check))
}
