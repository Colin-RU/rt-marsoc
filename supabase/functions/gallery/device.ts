// A remembered browser proves possession of its non-exportable signing key.
// Each proof is bound to the device and a single short-lived server nonce.
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
const validId=(id:unknown)=>typeof id==='string'&&uuid.test(id)
function bytes(value:string){
  return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0))
}
async function publicKey(encoded:string){
  if(typeof encoded!=='string'||!/^[\w-]{87}$/.test(encoded))return null
  return crypto.subtle.importKey('raw',bytes(encoded),{name:'ECDSA',namedCurve:'P-256'},false,['verify']).catch(()=>null)
}

export function deviceSessions({sql,expect,digest,limit,discordClient,membership}:any){
  const token=()=>crypto.randomUUID()+crypto.randomUUID()
  const response=(t:string,m:any,remembered:boolean)=>({ok:true,token:t,staff:m.staff,canUpload:m.canUpload,remembered,ttl:3600})

  async function activate(user:any,sid:string,hash:string,device:any){
    const t=token(),key=await digest(t)
    if(device!=null)expect(validId(device.id)&&!!await publicKey(device.publicKey))
    // Burn the PIN, register the browser and mint its first session atomically.
    await sql.begin(async(tx:any)=>{
      const [used]=await tx`delete from private.gallery_codes where uid=${user.uid} and sid=${sid}
        and digest=${hash} and expires>now() returning uid`
      expect(used,400,'code')
      if(device){
        const [registered]=await tx`insert into private.rt_devices(id,uid,public_key)
          values(${device.id},${user.uid},${device.publicKey}) on conflict do nothing returning id`
        expect(registered,409,'conflict')
      }
      await tx`insert into private.gallery_sessions(uid,digest,expires,device_id)
        values(${user.uid},${key},now()+interval '60 minutes',${device?.id??null})`
    })
    return response(t,user,!!device)
  }
  async function handle({action,id,nonce,signature}:any){
    expect(validId(id))
    if(action==='begin'){
      const [device]=await sql`select id from private.rt_devices where id=${id} and expires>now()`
      expect(device,401,'expired')
      await limit('device:'+id,45,60)
      const [row]=await sql`insert into private.rt_device_nonces(device_id) values(${id}) returning nonce`
      return {ok:true,nonce:row.nonce}
    }
    expect(action==='resume'&&validId(nonce)&&typeof signature==='string'&&/^[\w-]{86}$/.test(signature))
    const [device]=await sql`delete from private.rt_device_nonces as n using private.rt_devices as d
      where d.id=${id} and n.device_id=d.id and n.nonce=${nonce} and n.expires>now() and d.expires>now()
      returning d.uid,d.public_key`
    expect(device,401,'expired')
    const key=await publicKey(device.public_key)
    expect(key&&await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes(signature),
      new TextEncoder().encode('rt-marsoc|'+id+'|'+nonce)),401,'expired')
    const user=await authorize(device.uid)
    const t=token(),hashed=await digest(t)
    const [result]=await sql`with renewed as (update private.rt_devices set expires=now()+interval '30 days'
      where id=${id} and uid=${device.uid} and expires>now() returning uid,id)
      insert into private.gallery_sessions(uid,digest,expires,device_id)
      select uid,${hashed},now()+interval '60 minutes',id from renewed returning uid`
    expect(result,401,'expired')
    return response(t,user,true)
  }
  async function authorize(uid:string,api?:any){
    try{return await membership(api||await discordClient(),uid)}
    catch(e:any){
      if(e.status===403&&['membership','approval'].includes(e.code)){
        await sql`delete from private.rt_devices where uid=${uid}`
        await sql`delete from private.gallery_sessions where uid=${uid}`
        await sql`delete from private.gallery_codes where uid=${uid}`
      }
      throw e
    }
  }
  async function logout(t:string){
    const hashed=await digest(t)
    await sql.begin(async(tx:any)=>{
      const [r]=await tx`delete from private.gallery_sessions where digest=${hashed} returning device_id`
      if(r?.device_id)await tx`delete from private.rt_devices where id=${r.device_id}`
    })
  }
  return {activate,handle,logout,authorize}
}
