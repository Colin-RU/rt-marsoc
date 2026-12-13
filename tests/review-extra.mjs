// Local review worker acceptance tests. No network, credentials, Supabase or real DMs.
// node tests/review-extra.mjs (Node 24)
import {webcrypto as crypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {test} from 'node:test'
const source=readFileSync(new URL('../supabase/functions/recruit/review.ts',import.meta.url),'utf8')
  .replace(/\bexport\s+(?=(?:async |function |const |type |class ))/g,'')
const processQueue=vm.runInNewContext(stripTypeScriptTypes(source,{mode:'transform'})+'\n;processQueue',
  {TextEncoder,crypto,URL,console:{warn(){},log(){},error(){}}},{timeout:2000})
const ROOM='1284348924823339008',TEAM='1247656799436537892',SENIOR='1302072054706606214',SUPREME='1247656799436537893'
const NOVICE='1247656799423824023',PLAYER='1300239324310143088',USMC='1581379884482306079'
const USER='970000000000000001',ADMIN='970000000000000002',OTHER='970000000000000003',BOT='970000000000000004'
const dm=uid=>String(BigInt(uid)+100n)
const error=status=>{throw Object.assign(Error('simulated Discord failure'),{status,code:status===404?10008:50013})}
function fake(){
  const form={id:crypto.randomUUID(),uid:USER,status:'pending',nick:'Private citizen',experience:'Private experience',
    about:'Private description',schedule:'Private schedule',submitted_at:'2026-12-13T12:00:00Z',
    review_state:{},review_token:null,message_id:null,reviewer:null}
  const actors={[USER]:[NOVICE],[ADMIN]:[TEAM],[OTHER]:[],[BOT]:[TEAM]}
  const messages=[],events=[],faults=[],pins=[],config={},nickEvents=[]
  const state={form,actors,messages,events,pins,config,nickEvents,nick:'Original nickname'}
  const one=()=>[{id:form.id}]
  const unsupported=msg=>{faults.push(msg);throw Error(msg)}
  async function sql(parts,...args){
    const q=parts.join('?').trim().replace(/\s+/g,' ').toLowerCase()
    const active=()=>['pending','approving'].includes(form.status)||form.review_state.closed===false
    if(q.includes('from private.rt_login_code')){
      pins.push([form.status,form.reviewer,args[0]])
      return [{ref:crypto.randomUUID(),pin:'021547',valid_to:new Date(Date.now()+86400000)}]
    }
    if(q.startsWith('select id from private.forms'))return active()&&!form.review_token?one():[]
    if(q.includes('set review_token = gen_random_uuid()')){
      if(!active()||form.review_token)return []
      if(!q.split('returning ').at(-1).includes('decided_at'))unsupported('missing decision timestamp')
      form.review_token=crypto.randomUUID()
      return [structuredClone(form)]
    }
    if(q.startsWith('update private.forms')){
      if(!args.includes(form.id)||!args.includes(form.review_token))unsupported('missing lease: '+q)
      if(q.includes('set review_token=null')){form.review_token=null;return []}
      if(q.includes('set review_state=?')){
        form.review_state=JSON.parse(args[0]); form.message_id=args[1]; return one()
      }
      if(q.includes('set status=?')){
        if(form.status!=='pending')return []
        form.status=args[0];form.reviewer=args[1];form.review_state.closed=false
        form.decided_at='2026-12-13T14:00:00Z'
        return one()
      }
      if(q.includes("set status='approved'")){
        if(form.status!=='approving')return []
        form.status='approved';return one()
      }
      if(q.includes("set status='pending'")){
        form.status='pending';form.reviewer=null;form.decided_at=null;return one()
      }
    }
    unsupported('unhandled SQL: '+q)
  }
  let counter=990000000000000000n
  async function discord(url,method='GET',data){
    let [,section,room,type,id,reaction,emoji]=decodeURIComponent(url.split('?')[0]).split('/')
    if(section==='guilds'&&type==='members'){
      if(!actors[id])error(404)
      const member=()=>({roles:[...actors[id]],user:{id,bot:id===BOT},nick:id===USER?state.nick:null,
        joined_at:id===USER&&config.rejoinedAt||'2026-12-12T12:00:00Z',pending:config.pending===id})
      if(method==='GET')return member()
      if(method==='PATCH'){
        const authorized=form.reviewer!==USER && actors[form.reviewer]?.some(role=>[TEAM,SENIOR,SUPREME].includes(role))
        if(url!=='/guilds/1247656799423824016/members/'+USER || form.status!=='approved' || !authorized)
          unsupported('Unexpected nickname target, reviewer or status')
        if(Object.keys(data).length!==1 || data.nick!==form.nick)unsupported('Unexpected member PATCH fields')
        nickEvents.push(data.nick)
        const status=config.nickFailures?.shift()
        if(status)throw Object.assign(Error('simulated nickname failure'),{status,code:status===400?50035:status===403?50013:0})
        state.nick=data.nick
        return member()
      }
      if(reaction!=='roles'||!['PUT','DELETE'].includes(method))unsupported('Unexpected member mutation')
      events.push([method,id,emoji])
      actors[id]=method==='PUT'?[...new Set([...actors[id],emoji])]:actors[id].filter(r=>r!==emoji)
      return
    }
    if(url==='/users/@me/channels'&&method==='POST'){
      const id=data.recipient_id
      if(config.denyDM===id)error(403)
      return {id:dm(id),type:1,recipients:[{id}]}
    }
    if(section==='channels'&&type==='messages'){
      if(room===ROOM && config.failPublic)error(config.failPublic)
      if(method==='POST'){
        const m={...data,id:String(counter++),channel_id:room,author:{id:BOT,bot:true},reactions:{}}
        messages.push(m)
        return m
      }
      const m=messages.find(x=>x.channel_id===room&&x.id===id&&!x.deleted)
      if(!m)error(404)
      if(method==='PATCH')return Object.assign(m,data)
      if(reaction==='reactions'){
        m.reactions[emoji]??=[]
        if(method==='PUT'){state.react(m,emoji,BOT);return}
        if(method==='GET')return m.reactions[emoji].map(id=>({id,bot:id===BOT}))
      }
      if(method==='GET')return m
    }
    unsupported('unhandled Discord call: '+method+' '+url)
  }
  state.react=(m,emoji,id)=>m.reactions[emoji]=[...new Set([...(m.reactions[emoji]||[]),id])]
  state.live=room=>messages.filter(x=>!x.deleted&&x.channel_id===room)
  state.alert=()=>state.live(ROOM).at(-1)
  state.tick=async(race=false)=>{
    const result=await processQueue(sql,discord)
    assert.deepEqual(faults,[])
    if(!race)assert.equal(form.review_token,null)
    return result
  }
  state.open=async(uid=ADMIN)=>{
    await state.tick()
    assert.equal(form.message_id,state.alert()?.id)
    assert.ok(form.message_id)
    state.react(state.alert(),'🔎',uid)
    await state.tick()
    const card=state.live(dm(uid)).at(-1)
    assert.ok(card,'reviewer card')
    return card
  }
  state.unchanged=()=>{
    assert.equal(form.status,'pending')
    assert.deepEqual(nickEvents,[])
    assert.deepEqual(events,[])
    assert.deepEqual(pins,[])
    assert.equal(state.live(dm(USER)).length,0)
  }
  return state
}
test('Public alert has no private form, Discord user ID or code',async()=>{
  const x=fake();await x.tick()
  const msg=x.alert()
  assert.ok(msg && msg.id===x.form.message_id)
  assert.ok(msg.reactions['🔎'].includes(BOT))
  for(const key of ['uid','nick','experience','about','schedule'])assert.ok(!JSON.stringify(msg).includes(x.form[key]))
  assert.ok(!JSON.stringify(msg).includes('021547'))
  x.unchanged()
})
test('Public checks and crosses, including from staff, cannot decide anything',async()=>{
  const x=fake();await x.tick()
  for(const id of [USER,OTHER,ADMIN,BOT])for(const icon of ['✅','❌'])x.react(x.alert(),icon,id)
  await x.tick(); x.unchanged()
  assert.equal(x.live(dm(ADMIN)).length,0)
})
test('Applicant promoted to staff, ordinary user and bots cannot open own or restricted cards',async()=>{
  const x=fake();await x.tick()
  x.actors[USER]=[SUPREME]
  for(const id of [USER,OTHER,BOT])x.react(x.alert(),'🔎',id)
  await x.tick();x.unchanged()
  assert.equal(x.live(dm(OTHER)).length+x.live(dm(BOT)).length,0)
})
test('Forged self-card cannot grant roles even if applicant has administrator role',async()=>{
  const x=fake();const card=await x.open()
  const cards=x.form.review_state.cards
  cards[USER]=cards[ADMIN];delete cards[ADMIN]
  x.actors[USER]=[SUPREME]
  x.react(card,'✅',USER)
  await x.tick();x.unchanged()
})
test('Only card recipient still in RT Team can decide',async()=>{
  const x=fake(),card=await x.open()
  x.actors[OTHER]=[SUPREME]
  for(const id of [USER,OTHER,BOT])x.react(card,'✅',id)
  await x.tick();x.unchanged()
  x.react(card,'✅',ADMIN);x.actors[ADMIN]=[]
  await x.tick();x.unchanged()
})
test('A pending Discord member cannot review',async()=>{
  const x=fake(),card=await x.open()
  x.react(card,'✅',ADMIN);x.config.pending=ADMIN
  await x.tick();x.unchanged()
})
test('On channel write failure, no roles, review or DM, and a later retry can notify once',async()=>{
  const x=fake();x.config.failPublic=403
  await x.tick();x.unchanged()
  assert.equal(x.messages.length,0);assert.equal(x.form.message_id,null)
  delete x.config.failPublic
  await x.tick();await x.tick()
  assert.equal(x.live(ROOM).length,1);assert.equal(x.form.message_id,x.alert().id);x.unchanged()
})
test('An existing private vote cannot bypass a channel permissions failure',async()=>{
  const x=fake(),card=await x.open()
  x.react(card,'✅',ADMIN);x.config.failPublic=403
  await x.tick();x.unchanged()
})
test('Deleted alert is restored before approval and cannot grant from stale votes',async()=>{
  const x=fake(),card=await x.open(),alert=x.alert()
  alert.deleted=true;x.react(card,'✅',ADMIN)
  await x.tick();x.unchanged()
  assert.notEqual(alert.id,x.form.message_id)
  assert.equal(x.form.message_id,x.alert()?.id);assert.ok(x.form.message_id)
  assert.equal(x.live(ROOM).length,1)
  assert.notEqual(alert.nonce,x.alert().nonce)
  await x.tick();x.unchanged()
  x.react(x.alert(),'🔎',ADMIN)
  await x.tick();x.unchanged()
  const fresh=x.live(dm(ADMIN)).at(-1)
  assert.notEqual(fresh.id,card.id)
  assert.notEqual(fresh.nonce,card.nonce)
  x.react(fresh,'✅',ADMIN);await x.tick()
  assert.equal(x.form.status,'approved')
  assert.equal(x.form.reviewer,ADMIN)
  assert.deepEqual(x.pins,[['approved',ADMIN,USER]])
})
test('Staff refusal requires a private vote and never issues any role or login code',async()=>{
  const x=fake(),card=await x.open()
  x.react(card,'❌',ADMIN);await x.tick();await x.tick()
  assert.equal(x.form.status,'rejected');assert.equal(x.form.reviewer,ADMIN)
  assert.deepEqual(x.nickEvents,[])
  assert.deepEqual(x.events,[]);assert.deepEqual(x.pins,[])
  assert.equal(x.live(dm(USER)).length,1)
  assert.ok(!JSON.stringify(x.live(dm(USER))).includes('#activate/'))
})
test('Conflicting votes wait until the reviewer chooses one',async()=>{
  const x=fake(),card=await x.open()
  x.react(card,'✅',ADMIN);x.react(card,'❌',ADMIN)
  await x.tick();x.unchanged()
  card.reactions['✅']=[BOT]
  await x.tick();assert.equal(x.form.status,'rejected')
  assert.deepEqual(x.events,[]);assert.deepEqual(x.pins,[])
})
for(const role of [TEAM,SENIOR,SUPREME])test('Confirmed staff role '+role+' grants once only after the private vote',async()=>{
  const x=fake(); x.actors[ADMIN]=[role]
  const card=await x.open()
  x.unchanged();x.react(card,'✅',ADMIN)
  await x.tick();await x.tick()
  assert.equal(x.form.status,'approved');assert.equal(x.form.reviewer,ADMIN)
  assert.deepEqual(x.nickEvents,[x.form.nick]);assert.equal(x.nick,x.form.nick)
  assert.deepEqual(x.events,[['PUT',USER,PLAYER],['PUT',USER,USMC],['DELETE',USER,NOVICE]])
  assert.deepEqual(x.pins,[['approved',ADMIN,USER]])
  assert.equal(x.live(dm(USER)).length,1)
  assert.match(JSON.stringify(x.live(dm(USER))),/#activate\//)
})

test('An interrupted approving state with the applicant as reviewer never issues roles',async()=>{
  const x=fake();await x.tick()
  x.actors[USER]=[SUPREME]
  x.form.status='approving'
  x.form.reviewer=USER
  await x.tick();x.unchanged()
})
test('Concurrent workers can process a decision at most once',async()=>{
  const x=fake();const card=await x.open()
  x.react(card,'✅',ADMIN)
  await Promise.all([x.tick(true),x.tick(true)]);await x.tick()
  assert.equal(x.form.status,'approved')
  assert.deepEqual(x.nickEvents,[x.form.nick])
  assert.deepEqual(x.events,[['PUT',USER,PLAYER],['PUT',USER,USMC],['DELETE',USER,NOVICE]])
  assert.equal(x.pins.length,1)
  assert.equal(x.live(dm(USER)).length,1)
})
test('Decline from a user outside RT Team does not close an application',async()=>{
  const x=fake(),card=await x.open()
  for(const uid of [OTHER,USER]){x.react(card,'❌',uid);x.react(x.alert(),'❌',uid)}
  await x.tick();x.unchanged()
})
test('An inaccessible staff DM does not block another administrator',async()=>{
  const x=fake();x.actors[OTHER]=[SENIOR];x.config.denyDM=ADMIN
  await x.tick()
  x.react(x.alert(),'🔎',ADMIN)
  x.react(x.alert(),'🔎',OTHER)
  await x.tick();x.unchanged()
  assert.equal(x.live(dm(ADMIN)).length,0)
  assert.equal(x.live(dm(OTHER)).length,1)
  x.react(x.live(dm(OTHER))[0],'❌',OTHER)
  await x.tick()
  assert.equal(x.form.status,'rejected')
  assert.equal(x.form.reviewer,OTHER)
  assert.deepEqual(x.events,[])
})

function assertAdmission(x) {
  assert.equal(x.form.status,'approved')
  assert.equal(x.form.reviewer,ADMIN)
  assert.equal(x.form.review_state.closed,true)
  assert.deepEqual(x.actors[USER],[PLAYER,USMC])
  assert.deepEqual(x.events,[['PUT',USER,PLAYER],['PUT',USER,USMC],['DELETE',USER,NOVICE]])
  assert.deepEqual(x.pins,[['approved',ADMIN,USER]])
  assert.equal(x.live(dm(USER)).length,1)
  assert.match(JSON.stringify(x.live(dm(USER))),/#activate\//)
  assert.ok(!JSON.stringify(x.alert()).includes(x.form.nick))
}

for (const [label,failures,legacyName] of [
  ['400 invalid nickname',[400]],
  ['403 missing permission',[403]],
  ['three transient failures',[503,503,503]],
  ['old 33-character name',[],'A'.repeat(33)],
  ['old name containing a line break',[],'Name\nSecond line'],
]) test(label+' preserves approval and informs the reviewer privately',async()=>{
  const x=fake()
  if(legacyName)x.form.nick=legacyName
  const original=x.nick
  x.config.nickFailures=[...failures]
  const card=await x.open()
  x.unchanged()
  x.react(card,'✅',ADMIN)
  for(let n=0;n<5;n++){
    await x.tick()
    assert.equal(x.form.status,'approved')
  }
  assertAdmission(x)
  assert.deepEqual(x.nickEvents,failures.map(()=>x.form.nick))
  assert.equal(x.nick,original)
  assert.match(JSON.stringify(card.embeds),/ник.*вручную/iu)
  assert.doesNotMatch(JSON.stringify(x.alert().embeds),/ник/iu)
})

test('A transient nickname failure retries only the name and delivers one login code',async()=>{
  const x=fake(),card=await x.open()
  x.config.nickFailures=[503]
  x.react(card,'✅',ADMIN)
  await x.tick();assert.equal(x.form.status,'approved')
  await x.tick();await x.tick()
  assertAdmission(x)
  assert.deepEqual(x.nickEvents,[x.form.nick,x.form.nick])
  assert.equal(x.nick,x.form.nick)
})

test('A later server join prevents an unfinished nickname change from affecting the new membership',async()=>{
  const x=fake(),card=await x.open()
  x.config.nickFailures=[503]
  x.react(card,'✅',ADMIN)
  await x.tick()
  assert.equal(x.form.status,'approved')
  assert.equal(x.form.review_state.closed,false)
  assert.deepEqual(x.nickEvents,[x.form.nick])
  x.config.rejoinedAt='2026-12-13T17:00:01+03:00'
  x.nick='New membership'
  await x.tick();await x.tick()
  assertAdmission(x)
  assert.deepEqual(x.nickEvents,[x.form.nick])
  assert.equal(x.nick,'New membership')
  assert.match(JSON.stringify(card.embeds),/ник.*вручную/iu)
})
