import {unitNotice,type UnitEvent} from './notice.ts'

const commandIDs=['1581379834574143561','1581379838835433493','1581379841113198592']
const player='1300239324310143088'
const channel='1557091577430810624'
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
type Access={uid:string,manage:boolean,staff:boolean}
type Person={id:string,name:string,command:string,rank:string,medals:string[]}
type Role={id:string,name:string,position:number,managed?:boolean}
const eligible=(m:any,approved:any)=>!m.user.bot&&!m.pending&&m.roles.includes(player)&&
  !!approved&&new Date(approved).getTime()>=Date.parse(m.joined_at)
const command=(m:any)=>commandIDs.find(id=>m.roles.includes(id))
const label=(r:Role)=>({id:r.id,name:r.name.slice(r.name.indexOf('|')+1).trim()})

export function createUnitService({sql,discordClient,limit,digest,expect,guild,staffIDs}:any){
  async function access(m:any):Promise<Access>{
    const uid=m.user.id
    const staff=staffIDs.some((id:string)=>m.roles.includes(id))
    if(!staff){
      const [grant]=await sql`select approved_at from private.rt_admissions where uid=${uid}`
      expect(eligible(m,grant?.approved_at),403,'approval')
    }
    return {uid,staff,manage:staff||!!command(m)}
  }

  const publicId=async(uid:string)=>(await digest('rt-unit|'+uid)).slice(0,32)
  async function directory(api:any){
    const base='/guilds/'+guild
    const [roles,grants]=await Promise.all([api(base+'/roles'),sql`select uid,approved_at from private.rt_admissions`])
    const admitted=new Map(grants.map((a:any)=>[a.uid,a.approved_at]))
    const lookup=(prefix:string)=>(roles as Role[]).filter(r=>!r.managed&&r.name.startsWith(prefix)&&r.name.includes('|'))
      .sort((a,b)=>b.position-a.position).map(label)
    const ranks=lookup('🔰'),medals=lookup('🎖')
    const members:Person[]=[],byUid=new Map<string,Person>(),byId=new Map<string,string>()
    let next=''
    for(;;){
      const batch=await api(base+'/members?limit=1000'+next)
      expect(Array.isArray(batch),503,'discord')
      for(const m of batch){
        const uid=m.user.id
        if(m.user.bot||m.pending||!(staffIDs.some((id:string)=>m.roles.includes(id))||eligible(m,admitted.get(uid)))) continue
        const person={
          id:await publicId(uid),name:m.nick||m.user.global_name||m.user.username,
          rank:ranks.find(r=>m.roles.includes(r.id))?.name||'',
          command:roles.find((r:Role)=>r.id===command(m))?.name.split('|').pop().trim()||'',
          medals:medals.filter(r=>m.roles.includes(r.id)).map(r=>r.id)
        }
        members.push(person)
        byId.set(person.id,uid)
        byUid.set(uid,person)
      }
      if(batch.length<1000)break
      const after='&after='+batch.at(-1).user.id
      expect(after!==next,503,'discord')
      next=after
    }
    return {members,byUid,byId,ranks,medals}
  }

  // A row lock keeps the immediate delivery and the retry worker from posting twice.
  async function deliver(id:string,api:any){
    return await sql.begin(async(tx:any)=>{
      const [row]=await tx`select * from private.unit_events where id=${id} and message_id is null and retry_at<=now() for update skip locked`
      if(!row)return false
      let message
      try{
        message=await api('/channels/'+channel+'/messages','POST',row.notice)
        if(!message?.id||message.channel_id!==channel)throw new Error('Invalid receipt')
      }catch{
        await tx`update private.unit_events set attempt=attempt+1,retry_at=now()+least(60, power(2,least(attempt,6))::int)*interval '1 minute' where id=${id}`
        return false
      }
      await tx`update private.unit_events set message_id=${message.id},attempt=attempt+1 where id=${id}`
      return true
    })
  }
  async function flush(api:any){
    const rows=await sql`select id from private.unit_events where message_id is null and retry_at<=now() order by retry_at limit 8`
    for(const row of rows)await deliver(row.id,api)
  }

  function field(v:any,max:number,min=1,multi=false){
    expect(typeof v==='string')
    const s=v.replace(/\r\n?/g,'\n').replace(/[\x00-\x09\x0b-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,' ').trim()
    const value=multi?s:s.replace(/\s+/gu,' ')
    expect(value.length>=min&&value.length<=max)
    return value
  }
  async function handle(user:Access,input:any){
    const {section,operation,data:d}=input
    expect(['roster','awards','reports'].includes(section)&&['list','save','delete'].includes(operation))
    const write=operation!=='list',removing=operation==='delete',roster=section==='roster',award=section==='awards'
    if(write){
      expect(d&&typeof d==='object'&&!Array.isArray(d))
      expect(user.manage||section==='reports',403,'forbidden')
    }
    await limit((write?'unit-write:':'unit-read:')+user.uid,write?15:80,60)
    const api=await discordClient()
    const {members,byUid,byId,ranks,medals}=await directory(api)
    const me=byUid.get(user.uid)
    expect(me,403,'approval')
    const brief=(c:any)=>roster?[c.unit,c.squad,c.position,ranks.find(r=>r.id===c.rankId)?.name].filter(Boolean).join(' · ')
      :award?medals.find(r=>r.id===c.medalId)?.name||'Награда':c.title
    let notice:string|undefined
    if(write){
      const ref=crypto.randomUUID()
      const assignment=roster?byId.get(d.id):undefined
      if(roster)expect(assignment)
      else if(d.id!==undefined||removing)expect(typeof d.id==='string'&&uuid.test(d.id))
      const version=d.version??0
      expect(Number.isSafeInteger(version)&&version>=0)
      if(removing||(!roster&&d.id))expect(version>0)
      await sql.begin(async(tx:any)=>{
        const [prev]=roster?
          await tx`select * from private.unit_entries where section='roster' and subject=${assignment} and removed_at is null for update`:
          d.id?await tx`select * from private.unit_entries where id=${d.id} and section=${section} and removed_at is null for update`:[]
        expect(prev?prev.version===version:version===0&&!removing,409,'conflict')
        if(section==='reports'&&prev)expect(prev.subject===user.uid||(removing&&user.staff),403,'forbidden')
        const subject=roster?assignment:award&&!removing?byId.get(d.memberId):prev?.subject||user.uid
        expect(subject)
        let content:any=prev?.content
        if(!removing){
          if(roster){
            expect(d.rankId===''||ranks.some(r=>r.id===d.rankId))
            // Older clients omit these fields. Only an explicit empty string clears them.
            const optional=(key:string,max:number)=>field(d[key]===undefined?(prev?.content[key]??''):d[key],max,0)
            content={unit:field(d.unit,55),squad:field(d.squad,55,0),position:field(d.position,65),rankId:d.rankId,
              specialization:optional('specialization',80),clearance:optional('clearance',160)}
          }else if(award){
            expect(medals.some(r=>r.id===d.medalId))
            const date=field(d.date,10)
            expect(/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date&&date<=new Date(Date.now()+14*3600000).toISOString().slice(0,10))
            content={medalId:d.medalId,reason:field(d.reason,500,1,true),date,by:me!.name}
          }else{
            content={title:field(d.title,100),body:field(d.body,4000,1,true),by:me!.name}
          }
        }
        const [row]=prev?await tx`update private.unit_entries set subject=${subject},content=${tx.json(content)},version=version+1,
          updated_at=now(),removed_at=case when ${removing} then now() else null end where id=${prev.id} returning id,version`:
          await tx`insert into private.unit_entries(section,subject,content) values(${section},${subject},${tx.json(content)})
            on conflict do nothing returning id,version`
        expect(row,409,'conflict')
        const event:UnitEvent={ref,actor:user.uid,target:subject!,section,operation:removing?'delete':prev?'edit':'create',
          title:brief(content),previous:prev&&roster?brief(prev.content):undefined}
        if(roster&&prev&&!removing&&event.previous===event.title){
          const spec=(prev.content.specialization??'')!==content.specialization
          const clearance=(prev.content.clearance??'')!==content.clearance
          delete event.previous
          if(spec&&clearance)event.title='Обновлены специализация и допуски'
          else if(spec)event.title='Обновлена специализация'
          else if(clearance)event.title='Обновлены допуски'
        }
        await tx`insert into private.unit_events(id,entry_id,version,actor,operation,notice)
          values(${ref},${row.id},${row.version},${user.uid},${event.operation},${tx.json(unitNotice(event))})`
      })
      notice=(await deliver(ref,api).catch(()=>false))?'sent':'queued'
    }

    const assignments=[],awards=[],reports=[]
    const assigned=new Set<string>()
    const rows=await sql`select * from private.unit_entries where section=${section} and removed_at is null order by updated_at desc`
    for(const row of rows){
      const id=byUid.get(row.subject)?.id||await publicId(row.subject)
      const entry={...row.content,id:row.id,version:row.version}
      if(roster){
        if(!byUid.has(row.subject))continue
        assigned.add(id)
        assignments.push({specialization:'',clearance:'',...entry,id})
      }else if(award)awards.push({...entry,memberId:id})
      else reports.push({...entry,authorId:id,createdAt:row.created_at,updatedAt:row.updated_at})
    }
    return {ok:true,me:{id:me!.id,name:me!.name,manage:user.manage,staff:user.staff},
      members:roster?members.filter(m=>assigned.has(m.id)):members,
      ...(roster&&user.manage?{candidates:members.filter(m=>!assigned.has(m.id)).map(({id,name,rank})=>({id,name,rank}))}:{}),
      ranks,medals,assignments,awards,reports,notice}
  }
  return {access,handle,flush}
}
