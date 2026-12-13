import postgres from 'npm:postgres@3.4.7'
const sql=postgres(Deno.env.get("SUPABASE_DB_URL")!, {prepare:false,max:2,idle_timeout:6,connect_timeout:8,onnotice:()=>{}})
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('')
import {processQueue} from "./review.ts"
const guild='1247656799423824016'
const origin='https://colin-ru.github.io'
const links='https://colin-ru.github.io/rt-marsoc/'
const out=(data:unknown,status=200)=>Response.json(data,{status,headers:{
 'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Headers':'Content-Type',
 'Access-Control-Allow-Methods':'POST, OPTIONS', 'Cache-Control':'no-store','Vary':'Origin',
 'X-Content-Type-Options':'nosniff'
}})
class Failure extends Error {constructor(public status:number,public code:string){super(code)}}
function expect(ok:any,status=400,code='invalid'){if(!ok)throw new Failure(status,code)}
async function vault(key:string){
 const [row]=await sql`select decrypted_secret as v from vault.decrypted_secrets where name=${key} limit 1`
 if(!row?.v) throw new Failure(503,"service")
 return row.v as string
}
async function discordClient(){
 const token=await vault('recruit-discord')
 return async function discord(path:string,method='GET',body?:unknown):Promise<any>{
  if(!path.startsWith('/')||path.includes('://'))throw new Error('bad route')
  for(let n=0;n<3;n++){
   const res=await fetch('https://discord.com/api/v10'+path,{method,headers:{
     'User-Agent':'DiscordBot ('+links+', 1.0)','Content-Type':'application/json','Authorization':'Bot '+token,
     ...(method==='PUT'||method==='DELETE'||(method==='PATCH'&&path.startsWith('/guilds/'+guild+'/members/'))?{'X-Audit-Log-Reason':encodeURIComponent("RT Military | MARSOC application")}: {})
    },body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10500)})
   const answer=await res.json().catch(()=>null)
   if(res.ok) return answer
   if(res.status===429 && n<2 && Number(answer?.retry_after)<4){
    await new Promise(ok=>setTimeout(ok,100+Number(answer.retry_after)*1000)); continue
   }
   throw Object.assign(new Error('Discord request failed'),{status:res.status,code:answer?.code})
  }
 }
}
async function limit(k:string,n:number,seconds:number){
 const rows=await sql`insert into private.throttle(k,until_at) values(${k},now()+${seconds}*interval '1 second')
 on conflict(k) do update set n=case when throttle.until_at<=now() then 1 else throttle.n+1 end,
 until_at=case when throttle.until_at<=now() then excluded.until_at else throttle.until_at end
 where throttle.until_at<=now() or throttle.n < ${n} returning n`
 expect(rows.length,429,'rate')
}
function clean(v:unknown,lo:number,hi:number){
 expect(typeof v==='string')
 const s=(v as string).replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,' ').replace(/\s+/gu,' ').trim()
 expect(s.length>=lo&&s.length<=hi)
 return s
}
async function member(discord:any,id:string){
 const m=await discord('/guilds/'+guild+'/members/'+id).catch((e:any)=>{
  if(e.status===404||e.status===400)throw new Failure(400,'membership')
  throw new Failure(503,'discord')
 })
 expect(m?.user?.id===id&&!m.user.bot&&!m.user.system&&!m.pending,400,'membership')
 expect(!m.roles.some((r:string)=>['1247656799436537895','1247656799436537892','1302072054706606214','1247656799436537893'].includes(r)),409,'member')
 // A legacy player role alone is not proof of approval for this Discord membership.
 expect(typeof m.joined_at==='string'&&Number.isFinite(Date.parse(m.joined_at)),503,'discord')
 const approved=await sql`select 1 from private.rt_admissions
   where uid=${id} and approved_at>=${m.joined_at}::timestamptz limit 1`
 expect(!approved.length,409,'member')
 return m.joined_at as string
}
const uidPattern=/^[1-9][0-9]{16,19}$/
const proofPattern=/^[a-f0-9-]{36}$/
function applicationFields(data:any){
 expect(data.consent===true)
 const nick=clean(data.nick,2,32),experience=clean(data.experience,1,64),about=clean(data.about,10,420),schedule=clean(data.schedule,2,96)
 expect(!/(https?:|discord\.gg|www\.|@everyone|@here)/i.test([nick,experience,about,schedule].join(' ')))
 return {nick,experience,about,schedule}
}
async function verifySession(data:any,r:Request){
 const pepper=await vault('recruit-pepper')
 const ip=(r.headers.get('cf-connecting-ip')||r.headers.get('x-forwarded-for')?.split(',')[0]||'missing').trim()
 const source=await digest(pepper+'|ip|'+ip)
 const uid=String(data.uid||'')
 expect(typeof data.uid==='string' && uidPattern.test(uid)&&BigInt(uid)<18446744073709551616n&&!data.website)
 if(data.action==='code'){
  await limit('source:'+source,9,1800)
  await limit('all',180,3600)
  await limit('cooldown:'+uid,1,65)
  const discord=await discordClient()
  // Report existing access without returning role names or application history.
  await member(discord,uid)
  await limit('day:'+uid,5,86400)
  const existing=await sql`select 1 from private.forms where uid=${uid} and (status in ('pending','approving') or submitted_at>now()-interval '12 hours')`
  expect(!existing.length,409,'existing')
  const code=(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).toString().padStart(6,'0')
  const sid=crypto.randomUUID()
  const hash=await digest(pepper+'|'+uid+'|'+sid+'|'+code)
  await sql`insert into private.challenges(id,uid,digest,expires) values(${sid},${uid},${hash},now()+interval '10 minutes')
    on conflict(uid) do update set id=excluded.id,digest=excluded.digest,created_at=now(),expires=excluded.expires,attempts=0`
  try{
   const dm=await discord('/users/@me/channels','POST',{recipient_id:uid})
   expect(dm?.type===1&&dm.recipients?.length===1&&dm.recipients[0].id===uid&&uidPattern.test(dm.id),400,'discord')
   await discord('/channels/'+dm.id+'/messages','POST',{allowed_mentions:{parse:[]},embeds:[{title:'RT MARSOC · Проверка Discord ID',description:'**Код для отправки анкеты**\n# '+code+'\nВернитесь на [сайт RT]('+links+'), введите код в течение **10 минут** и нажмите **«Отправить заявку»**.\n\nКод только подтверждает ваш Discord ID. Решение о приёме принимает **RT Team**. Роли и доступ к сайту появятся после одобрения.\n\nНикому не сообщайте код. Если вы не заполняли анкету, проигнорируйте это сообщение.',color:12523556}]})
  }catch(e:any){
   await sql`delete from private.challenges where id=${sid}`
   throw new Failure(400,e.status===403?'dm':'discord')
  }
  return out({ok:true,session:sid})
 }
 expect(data.action==='submit'&&typeof data.session==='string'&&proofPattern.test(data.session)&&typeof data.code==='string'&&/^\d{6}$/.test(data.code)&&data.consent===true)
 const sid=data.session,{nick,experience,about,schedule}=applicationFields(data)
 await limit('verify:'+source,40,1200)
 const hash=await digest(pepper+'|'+uid+'|'+sid+'|'+data.code)
 const [challenge]=await sql`update private.challenges set attempts=attempts+1 where uid=${uid} and id::text=${sid} and expires>now() and attempts<5 returning digest=${hash} ok`
 expect(challenge?.ok,400,'code')
 const discord=await discordClient()
 await member(discord,uid)
 const old=await sql`select 1 from private.forms where uid=${uid} and (status in ('pending','approving') or submitted_at>now()-interval '12 hours')`
 if(old.length){
  await sql`delete from private.challenges where id::text=${sid} and uid=${uid}`
  throw new Failure(409,'existing')
 }
 const rows=await sql`with validated as (delete from private.challenges where id::text=${sid} and uid=${uid} and digest=${hash} and expires>now() returning uid)
   insert into private.forms(uid,nick,experience,about,schedule)
   select uid,${nick},${experience},${about},${schedule} from validated on conflict do nothing returning id`
 expect(rows.length===1,409,'existing')
 // The applicant may only enqueue a pending form. A private worker handles decisions.
 const id=rows[0].id
 const delivery=processQueue(sql,discord,id).then(r=>r.notified).catch(()=>{
   console.warn('RT channel alert queued for retry',id.slice(0,8))
   return false
 })
 const runtime=(globalThis as any).EdgeRuntime
 if(runtime)runtime.waitUntil(delivery)
 let timer:ReturnType<typeof setTimeout>|undefined
 try{
  const notified=await Promise.race([delivery,new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),8000)})])
  return out({ok:true,ref:id.slice(0,8).toUpperCase(),notified})
 }finally{clearTimeout(timer)}
}
Deno.serve(async r=>{
 try{
  if(r.method==='OPTIONS')return out({ok:true})
  const url=new URL(r.url)
  if(r.method==='GET' && url.pathname.endsWith('/health'))return out({ready:true})
  expect(r.method==='POST',405,'method')
  if(url.pathname.endsWith('/queue')){
   const auth=r.headers.get('x-rt-cron')
   expect(auth && auth.length===96 && await digest(auth)===await digest(await vault('recruit-cron')),403,'forbidden')
   const discord=await discordClient()
   return out({ok:true,work:await processQueue(sql,discord)})
  }
  expect(r.headers.get('origin')===origin,403,'origin')
  expect(r.headers.get('content-type')?.split(';')[0]==='application/json' && Number(r.headers.get('content-length')||99999)<6500,400)
  const data=await r.json().catch(()=>null)
  expect(data && (data.action==='code'||data.action==='submit'))
  return await verifySession(data,r)
 }catch(e){
  if(e instanceof Failure) return out({error:e.code},e.status)
  console.warn('RT request failed')
  return out({error:'service'},503)
 }
})
