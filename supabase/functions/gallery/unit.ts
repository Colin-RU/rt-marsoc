import {unitNotice,type UnitEvent} from './notice.ts'

const commandIDs=['1581379834574143561','1581379838835433493','1581379841113198592']
const divisionIDs=['1581574326144991252','1581704339825631414','1581573919385854084']
const qualificationIDs=['1581379849518317610','1581379862810075338','1581379859165221015','1581379854065209375','1581379844971823275','1581379842757238786','1581379864852832408','1581379857005289582']
const rankIDs=['1581379869177151490','1581379871274307667','1581379873228722387','1581386056534720643','1581386058287947837','1581386060250877954','1581386062272528466','1581386064705093774','1581386066659639366','1581386069981532220','1581386071940403432','1581386073802543134','1581386075572543619','1581386077489594508','1581379875002916984','1581379876533964986','1581379878811607151','1581379882838007848','1581379881114144889']
const player='1300239324310143088'
const channel='1557091577430810624'
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
type Access={uid:string,manage:boolean,staff:boolean}
type Person={id:string,name:string,command:string,rank:string,medals:string[],rankId:string,positionId:string,divisionId:string,qualificationIds:string[],results?:any[]}
type Role={id:string,name:string,position:number,managed?:boolean}
const eligible=(m:any,approved:any)=>!m.user.bot&&!m.pending&&m.roles.includes(player)&&
  !!approved&&new Date(approved).getTime()>=Date.parse(m.joined_at)
const command=(m:any)=>commandIDs.find(id=>m.roles.includes(id))
const label=(r:Role)=>({id:r.id,name:r.name.slice(r.name.indexOf('|')+1).trim().replace(/\s+/g,' ').replace('Боец с специальным','Боец со специальным')})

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
    const catalog=(ids:string[])=>ids.flatMap(id=>{
      const role=(roles as Role[]).find(r=>r.id===id&&!r.managed)
      return role?[label(role)]:[]
    })
    const ranks=catalog(rankIDs),medals=lookup('🎖')
    const divisions=catalog(divisionIDs),positions=catalog(commandIDs),qualifications=catalog(qualificationIDs)
    const managers=new Set<string>(),admins=new Set<string>()
    const members:Person[]=[],byUid=new Map<string,Person>(),byId=new Map<string,string>()
    let next=''
    for(;;){
      const batch=await api(base+'/members?limit=1000'+next)
      expect(Array.isArray(batch),503,'discord')
      for(const m of batch){
        const uid=m.user.id
        if(m.user.bot||m.pending||!(staffIDs.some((id:string)=>m.roles.includes(id))||eligible(m,admitted.get(uid)))) continue
        const held=(list:ReturnType<typeof label>[])=>list.filter(r=>m.roles.includes(r.id))
        const rank=held(ranks)[0],position=held(positions)[0]
        if(staffIDs.some((id:string)=>m.roles.includes(id)))admins.add(uid)
        if(admins.has(uid)||position)managers.add(uid)
        const person:Person={
          id:await publicId(uid),name:m.nick||m.user.global_name||m.user.username,
          rank:rank?.name||'',rankId:rank?.id||'',command:position?.name||'',positionId:position?.id||'',
          divisionId:held(divisions)[0]?.id||'',qualificationIds:held(qualifications).map(r=>r.id),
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
    return {members,byUid,byId,ranks,medals,divisions,positions,qualifications,managers,admins}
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
    const {members,byUid,byId,ranks,medals,divisions,positions,qualifications,managers,admins}=await directory(api)
    const me=byUid.get(user.uid)
    expect(me,403,'approval')
    user={...user,manage:user.manage&&managers.has(user.uid),staff:user.staff&&admins.has(user.uid)}
    if(write)expect(user.manage||section==='reports',403,'forbidden')
    if(roster)expect(divisions.length===divisionIDs.length,503,'discord')
    const brief=(c:any)=>roster?[c.unit,c.platoon,c.squad,c.position,ranks.find(r=>r.id===c.rankId)?.name.split(' ')[0],
      qualifications.filter(q=>c.qualificationIds?.includes(q.id)).map(q=>q.name.split(' ')[0]).join(', ')].filter(Boolean).join(' · ')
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
            expect(!['unit','position','specialization','clearance'].some(key=>Object.hasOwn(d,key)))
            const division=divisions.find(r=>r.id===d.divisionId)
            const position=positions.find(r=>r.id===d.positionId)
            expect(division&&(d.positionId===''||position)&&(d.rankId===''||ranks.some(r=>r.id===d.rankId)))
            expect(Array.isArray(d.qualificationIds)&&d.qualificationIds.length<=qualifications.length)
            const qualificationIds=qualifications.filter(r=>d.qualificationIds.includes(r.id)).map(r=>r.id)
            expect(d.qualificationIds.length===qualificationIds.length)
            if(qualificationIds.some(id=>!prev?.content.qualificationIds?.includes(id)))expect(d.confirmed===true)
            content={divisionId:d.divisionId,unit:division!.name,platoon:field(d.platoon,55,0),squad:field(d.squad,55,0),
              positionId:d.positionId,position:position?.name||'Боец',rankId:d.rankId,qualificationIds}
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
        if(event.previous===event.title)delete event.previous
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
        assignments.push({...entry,id})
      }else if(award)awards.push({...entry,memberId:id})
      else reports.push({...entry,authorId:id,createdAt:row.created_at,updatedAt:row.updated_at})
    }
    if(roster&&user.manage){
      const summaries=await sql`select distinct on(uid,chapter_id) uid,chapter_id as "chapterId",title,score,total,
        completed_at as at,max(score) over(partition by uid,chapter_id,total) as best,
        (count(*) over(partition by uid,chapter_id))::int as attempts
        from private.rt_quiz_results order by uid,chapter_id,completed_at desc,attempt_id`
      for(const m of members)m.results=[]
      for(const {uid,...result} of summaries)byUid.get(uid)?.results?.push(result)
    }
    // Only the roster editor needs Discord defaults or private test results.
    const visible=members.filter(m=>!roster||assigned.has(m.id)).map(m=>roster&&user.manage?m:
      {id:m.id,name:m.name,rank:m.rank,command:m.command,medals:m.medals})
    return {ok:true,me:{id:me!.id,name:me!.name,manage:user.manage,staff:user.staff},
      members:visible,...(roster?{divisions,positions,qualifications}:{}),
      ...(roster&&user.manage?{candidates:members.filter(m=>!assigned.has(m.id))}:{}),
      ranks,medals,assignments,awards,reports,notice}
  }
  return {access,handle,flush}
}
