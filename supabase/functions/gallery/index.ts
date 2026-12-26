import {deviceSessions} from './device.ts'
import {recordQuiz,quizLibrary,flushBadges} from './quiz.ts'
import {createUnitService} from './unit.ts'
import postgres from 'npm:postgres@3.4.7'
const sql=postgres(Deno.env.get("SUPABASE_DB_URL")!, {prepare:false,max:3,idle_timeout:6,connect_timeout:8,onnotice:()=>{}})
const digest=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('')
import {createClient} from 'npm:@supabase/supabase-js@2.120.0'
const guild='1247656799423824016'
const origin='https://colin-ru.github.io'
const links='https://colin-ru.github.io/rt-marsoc/'
const out=(data:unknown,status=200)=>Response.json(data,{status,headers:{
 'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Headers':'Content-Type, X-RT-Session, X-RT-Title, X-RT-Consent',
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
 return async function discord(path:string,method='GET',body?:unknown,reason?:string):Promise<any>{
  if(!path.startsWith('/')||path.includes('://'))throw new Error('bad route')
  for(let n=0;n<3;n++){
   const res=await fetch('https://discord.com/api/v10'+path,{method,headers:{
     'User-Agent':'DiscordBot ('+links+', 1.0)','Content-Type':'application/json','Authorization':'Bot '+token,
     ...(method==='PUT'||method==='DELETE'?{'X-Audit-Log-Reason':encodeURIComponent(reason||(path.includes('/roles/')?'RT | quiz mark':'RT MARSOC | community gallery'))}: {})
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

const bucket='rt-community'
const storage=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}}).storage.from(bucket)
const channel='1249669072753393716'
const staffIDs=['1247656799436537892','1302072054706606214','1247656799436537893']
const unit=createUnitService({sql,discordClient,limit,digest,expect,guild,staffIDs})
const mimes:Record<string,string>={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','video/mp4':'mp4','video/webm':'webm'}
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
const size=1024*1024
async function membership(api:any,uid:string) {
 const m=await api('/guilds/'+guild+'/members/'+uid).catch((e:any)=>{throw new Failure(e.status===404?403:503,e.status===404?'membership':'discord')})
 expect(m?.user?.id===uid&&!m.user.bot&&!m.pending&&Array.isArray(m.roles),403,'membership')
 return {...await unit.access(m),canUpload:true}
}
const devices=deviceSessions({sql,expect,digest,limit,discordClient,membership})
async function login(r:Request,data:any){
 const pepper=await vault('recruit-pepper')
 const ip=r.headers.get('cf-connecting-ip')||r.headers.get('x-forwarded-for')?.split(',')[0]||'missing'
 const source=await digest(pepper+'|pic-ip|'+ip)
 const hasId=typeof data.uid==='string'&&/^[1-9]\d{16,19}$/.test(data.uid)&&BigInt(data.uid)<18446744073709551616n
 if(data.action==='code'){
  expect(hasId)
  const uid=data.uid
  await limit('gallery-ip:'+source,12,1800)
  await limit('gallery-global',160,3600)
  await limit('gallery-delay:'+uid,1,65)
  const api=await discordClient()
  await devices.authorize(uid,api)
  await limit('gallery-day:'+uid,5,86400)
  const dm=await api('/users/@me/channels','POST',{recipient_id:uid}).catch((e:any)=>{
   throw new Failure(400,e.status===403?'dm':'discord')
  })
  expect(dm?.type===1&&dm.recipients?.length===1&&dm.recipients[0].id===uid&&/^\d{17,20}$/.test(dm.id))
  const [code]=await sql`select * from private.rt_login_code(${uid})`
  expect(code?.ref&&/^\d{6}$/.test(code.pin),503,'service')
  const expiry=Math.floor(new Date(code.valid_to).getTime()/1000)
  const description='**Ваш одноразовый код**\n# '+code.pin+'\n[Открыть сайт RT и ввести код]('+links+'#activate/'+code.ref+')'+
    '\n\nКод действует 24 часа с момента выдачи, до <t:'+expiry+':f>. Повторная отправка не продлевает срок. '+
    'Никому не сообщайте код. Если вы его не запрашивали, проигнорируйте сообщение.'
  try{
   await api('/channels/'+dm.id+'/messages','POST',{allowed_mentions:{parse:[]},embeds:[{title:'RT Marine Raiders · Доступ к сайту',description,color:12523556}]})
  }catch(e:any){throw new Failure(400,e.status===403?'dm':'discord')}
  return out({ok:true,session:code.ref})
 }
 expect(data.action==='verify'&&typeof data.code==='string'&&/^\d{6}$/.test(data.code))
 await limit('gallery-verify:'+source,40,1200)
 const hasRef=typeof data.session==='string'&&uuid.test(data.session)
 expect((hasRef||hasId)&&(!data.uid||hasId)&&(!data.session||hasRef))
 const [challenge]=hasRef?await sql`select uid,sid from private.gallery_codes where sid=${data.session}`:
   await sql`select uid,sid from private.gallery_codes where uid=${data.uid}`
 expect(challenge&&(!hasId||challenge.uid===data.uid),400,'code')
 const {uid,sid}=challenge
 const hash=await digest(pepper+'|media|'+uid+'|'+sid+'|'+data.code)
 const [verified]=await sql`update private.gallery_codes set attempts=attempts+1 where uid=${uid} and sid=${sid} and expires>now() and attempts<5 returning digest=${hash} as ok`
 expect(verified?.ok,400,'code')
 const user=await devices.authorize(uid)
 return out(await devices.activate(user,sid,hash,data.device))
}
async function session(r:Request, requireUpload=true){
 const token=r.headers.get('x-rt-session')
 if(!token||!/^[-a-f0-9]{72}$/.test(token))throw new Failure(401,'expired')
 const [sess]=await sql`select uid from private.gallery_sessions where digest=${await digest(token)} and expires>now()`
 expect(sess,401,'expired')
 const user=await devices.authorize(sess.uid)
 if(requireUpload) expect(user.canUpload,403,'forbidden')
 return user
}
const studyFiles=["library-v1/acre152.png","library-v1/ambush.jpg","library-v1/comms.jpg","library-v1/cqb.jpg","library-v1/debrief.jpg","library-v1/field.jpg","library-v1/map.jpg","library-v1/recovery.jpg","library-v1/start.jpg","library-v1/team.jpg","library-v1/transport.jpg"]
const handbookFiles=[
  "library-v2/corps.png",
  "library-v2/rank1.png",
  "library-v2/rank2.png",
  "library-v2/rank3.png",
  "library-v2/rank4.png",
  "library-v2/rank5.png",
  "library-v2/rank6.png",
  "library-v2/rank7.png",
  "library-v2/rank8.png",
  "library-v2/rank9.png",
  "library-v2/rtVehicle1.png",
  "library-v2/rtVehicle2.png",
  "library-v2/rtVehicle3.png",
  "library-v2/mapKeys.png",
  "library-v2/mapChannels.png",
  "library-v2/fieldOrder.png",
  "library-v2/fieldMap.png",
  "library-v2/signalStop.png",
  "library-v2/signalThree.png",
  "library-v2/signalGo.png",
  "library-v2/rtFlight.png",
  "library-v3/fly2.jpg",
  "library-v3/fly3.jpg",
  "library-v3/rtPark1.jpg",
  "library-v3/rtPark2.jpg",
  "library-v3/rtPark3.jpg",
  "library-v3/rtPark4.jpg",
  "library-v3/rtPark5.jpg",
  "library-v3/rtPark6.jpg",
  "library-v3/rtPark7.jpg",
  "library-v3/rtPark8.jpg",
  "library-v3/rtPark9.jpg"
]
async function library(r:Request){
 const user=await session(r,false)
 const [row]=await sql`select guide,illustrations from private.rt_exam_catalog where id='rt'`
 expect(row,503,'service')
 const signed=await storage.createSignedUrls([...studyFiles,...handbookFiles],3600)
 expect(!signed.error && signed.data,503,'service')
 const images: Record<string,string>={}
 for(const file of signed.data||[]){
  if(!file.path||!file.signedUrl)continue
  images[file.path!.split('/').pop()!.split('.')[0]]=file.signedUrl
 }
 const exams=await quizLibrary(sql,user.uid)
 return out({ok:true,staff:user.staff,canUpload:user.canUpload,library:{guide:row.guide,images:{...images,...row.illustrations},...exams}})
}
type User={uid:string,staff:boolean}
const kind=(mime:string)=>mime.startsWith('video/')?'video':'image'
async function list(mode:string,u?:User,offset=0){
 const pending=mode==='pending',mine=mode==='mine'
 if(pending)expect(u?.staff,403,'forbidden')
 if(mine)expect(u,401,'expired')
 const rows=await sql`select id,title,mime,status,created_at,path,uid from private.media
  where status in ('pending','approved','rejected') and
  (case when ${mine}::boolean then uid=${u?.uid||''} else status=${pending?'pending':'approved'} end)
  order by case when ${!mine&&!pending}::boolean then reviewed_at else created_at end desc,id limit ${mine?100:pending?80:12} offset ${offset}`
 const paths=rows.filter(x=>x.status!=='rejected').map(x=>x.path)
 const signed=new Map<string,string>()
 if(paths.length){
  const res=await storage.createSignedUrls(paths,900)
  if(res.error)throw new Failure(503,'service')
  for(const entry of res.data||[])if(entry.signedUrl&&entry.path)signed.set(entry.path,entry.signedUrl)
 }
 return out({ok:true,items:rows.map(x=>({id:x.id,title:x.title,kind:kind(x.mime),status:x.status,created_at:x.created_at,url:signed.get(x.path),...(pending?{uid:x.uid}:{})}))})
}
function signature(mime:string,b:Uint8Array){
 const ascii=(i:number,n:number)=>String.fromCharCode(...b.slice(i,i+n))
 if(b.length<28)return false
 switch(mime){
 case 'image/png':return ascii(0,8)==='\x89PNG\r\n\x1a\n'&&ascii(12,4)==='IHDR'
 case 'image/jpeg':return b[0]===255&&b[1]===216&&b[2]===255
 case 'image/webp':return ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'
 case 'video/mp4':return ascii(4,4)==='ftyp'&&/^(isom|iso[2-9]|mp4[12]|M4V |avc1|MSNV|dash|f4v |cmfc)/i.test(ascii(8,4))
 case 'video/webm':return ascii(0,4)==='\x1a\x45\xdf\xa3'&&ascii(0,128).includes('webm')
 default:return false
 }
}

async function upload(r:Request,user:User){
 const mime=r.headers.get('content-type')?.toLowerCase()||''
 const bytes=Number(r.headers.get('content-length'))
 expect(r.headers.get('x-rt-consent')==='yes')
 expect(Object.hasOwn(mimes,mime)&&Number.isSafeInteger(bytes)&&bytes>0&&bytes<=(kind(mime)==='image'?8:24)*size,400,'file')
 let title=''
 try{title=decodeURIComponent(r.headers.get('x-rt-title')||'')}catch{throw new Failure(400,'invalid')}
 title=clean(title,2,80)
 expect(!/(https?:|www\.|discord\.gg|@|[<>\x60])/i.test(title))
 const data=new Uint8Array(await r.arrayBuffer())
 expect(data.length===bytes&&signature(mime,data),400,'file')
 const uid=user.uid,id=crypto.randomUUID(),path=id+'.'+mimes[mime]
 await sql.begin(async tx=>{
  await tx`select pg_advisory_xact_lock(931222100)`
  const [cap]=await tx`select coalesce(sum(bytes) filter(where purged=false),0)::int used,
   count(*) filter(where uid=${uid} and status in ('pending','uploading')) as waiting,
   count(*) filter(where uid=${uid} and created_at>now()-interval '24 hours') as recent from private.media`
  expect(Number(cap.waiting)<3&&Number(cap.recent)<6,429,'rate')
  expect(cap.used+bytes<=800*size,409,'quota')
  await tx`insert into private.media(id,uid,title,mime,bytes,path,status) values(${id},${uid},${title},${mime},${bytes},${path},'uploading')`
 })
 const result=await storage.upload(path,data,{upsert:false,contentType:mime,cacheControl:'120'})
 if(result.error){
  await sql`update private.media set status='deleted' where id=${id}`
  throw new Failure(503,'service')
 }
 await sql`update private.media set status='pending' where id=${id} and status='uploading'`
 return id
}
async function decide(user:User,action:string,id:string){
 expect(typeof id==='string'&&uuid.test(id))
 const del=action==='delete'
 expect(del||action==='approve'||action==='reject')
 expect(del||user.staff,403,'forbidden')
 const status=del?'deleted':action==='approve'?'approved':'rejected'
 const res=await sql`update private.media set status=${status},reviewer=${user.uid},reviewed_at=now()
 where id=${id} and (${user.staff}::boolean or uid=${user.uid}) and
 (status='pending' or (${del}::boolean and status in ('approved','rejected'))) returning id`
 expect(res.length===1,409,'conflict')
}
function notice(row:any){
 const pending=row.status==='pending',published=row.status==='approved'
 const label=kind(row.mime)==='image'?'Фото':'Видео'
 const heading=pending?'На проверке':published?'Опубликовано':row.status==='rejected'?'Отклонено':'Удалено'
 const caption=label+' · '+row.id.slice(0,8).toUpperCase()+' · '+(row.bytes/size).toFixed(1)+' МиБ'
 const text=pending?'Новый материал с сайта. [Открыть на проверку для RT Team]('+links+'#gallery/review)':published?
   '«'+row.title.replace(/[*_~|\\[\]()]/g,' ')+'»\n[Открыть галерею RT]('+links+'#gallery)':'Материал не показывается в галерее.'
 return {allowed_mentions:{parse:[]},embeds:[{title:'Галерея RT · '+heading,description:caption+'\n\n'+text,color:pending?0xb32034:published?0x17765b:0x69757c}]}
}
// A single status card for each upload, with private media accessible only in the authenticated review screen.
async function reconcile(id:string,api:any){
 await sql.begin(async tx=>{
  const [row]=await tx`select * from private.media where id=${id} for update skip locked`
  if(!row||row.status==='uploading')return
  const removed=row.status==='deleted'||row.status==='rejected'
  if(removed&&!row.purged){
   const {error}=await storage.remove([row.path])
   if(!error)await tx`update private.media set purged=true where id=${id}`
  }
  if(row.notice_state===row.status)return
  let msg=row.notice_id
  const base='/channels/'+channel+'/messages'
  if(!msg&&!removed){
   const res=await api(base,'POST',{...notice(row),nonce:'g'+row.id.replaceAll('-','').slice(0,23),enforce_nonce:true})
   if(!res?.id||res.channel_id!==channel)throw new Failure(503,'discord')
   msg=res.id
  }else if(msg){
   try{await api(base+'/'+msg,'PATCH',notice(row))}catch(e:any){if(e.status!==404)throw e}
  }
  await tx`update private.media set notice_state=${row.status},notice_id=${msg||null} where id=${id}`
 })
}
async function sync(){
 const api=await discordClient()
 await sql`update private.media set status='deleted' where status='uploading' and created_at<now()-interval '15 minutes'`
 const rows=await sql`select id from private.media where status<>'uploading' and
   (notice_state is distinct from status or (not purged and status in ('deleted','rejected'))) order by created_at limit 12`
 let errors=0
 try{await unit.flush(api)}catch{errors++}
 try{errors+=await flushBadges({sql,discordClient:async()=>api,unit,guild})}catch{errors++}
 for(const row of rows){try{await reconcile(row.id,api)}catch{errors++}}
 return out({ok:errors===0,checked:rows.length,errors},errors?503:200)
}
function notify(id:string){
 const work=discordClient().then(api=>reconcile(id,api)).catch(()=>console.warn('gallery delivery queued'))
 if((globalThis as any).EdgeRuntime)(globalThis as any).EdgeRuntime.waitUntil(work)
 return work
}
async function serve(r:Request){
 try{
  if(r.method==='OPTIONS')return out({ok:true})
  const url=new URL(r.url)
  if(r.method==='GET'&&url.pathname.endsWith('/health'))return out({ready:true})
  expect(r.method==='POST',405,'invalid')
  if(url.pathname.endsWith('/sync')){
   const auth=r.headers.get('x-rt-cron')
   expect(auth&&auth.length===96&&await digest(auth)===await digest(await vault('recruit-cron')),403,'forbidden')
   return await sync()
  }
  expect(r.headers.get('origin')===origin,403,'forbidden')
  if(url.searchParams.get('upload')==='1'){
   const id=await upload(r,await session(r))
   notify(id)
   return out({ok:true,id})
  }
  expect(r.headers.get('content-type')?.split(';')[0]==='application/json'&&Number(r.headers.get('content-length')||99999)<26000)
  const data=await r.json().catch(()=>null)
  expect(data&&typeof data.action==='string')
  const action=data.action
  if(action==='unit'){
   const user=await session(r,false)
   if(data.section==='tests')return out(await recordQuiz({sql,limit,expect,digest,discordClient,unit,guild},user,data))
   return out(await unit.handle(user,data))
  }
  expect(Number(r.headers.get('content-length'))<3000)
  if(action==='public'){
   const offset=data.offset??0
   expect(Number.isInteger(offset)&&offset>=0&&offset<=100000)
   return await list(action,undefined,offset)
  }
  if(action==='begin'||action==='resume')return out(await devices.handle(data))
  if(action==='code'||action==='verify')return await login(r,data)
  if(action==='library')return await library(r)
  if(action==='logout'){
   const token=r.headers.get('x-rt-session')
   expect(token&&/^[-a-f0-9]{72}$/.test(token),401,'expired')
   await devices.logout(token!)
   return out({ok:true})
  }
  const user=await session(r)
  if(action==='pending'||action==='mine')return await list(action,user)
  await decide(user,action,data.id)
  notify(data.id)
  return out({ok:true})
 }catch(e){
  if(e instanceof Failure)return out({error:e.code},e.status)
  console.warn('Gallery request failed')
  return out({error:'service'},503)
 }
}
Deno.serve(serve)
