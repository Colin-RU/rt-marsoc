;(() => {
  'use strict'

  const lifetime = 30 * 24 * 60 * 60 * 1000
  const slot = 'current'
  const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  async function create() {
    const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign', 'verify'])
    const raw = await crypto.subtle.exportKey('raw', pair.publicKey)
    return {id: crypto.randomUUID(), publicKey: encode(raw), key: pair.privateKey}
  }

  function valid(device) {
    const {id, publicKey, key} = device || {}
    // Raw P-256 points start with 0x04. Their 65 bytes leave two zero padding bits in base64url.
    return typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id) &&
      typeof publicKey === 'string' && /^B[A-P][A-Za-z0-9_-]{84}[AEIMQUYcgkosw048]$/.test(publicKey) &&
      key instanceof CryptoKey && key.type === 'private' && key.extractable === false &&
      key.algorithm.name === 'ECDSA' && key.algorithm.namedCurve === 'P-256' && key.usages.includes('sign')
  }

  async function sign(device, nonce) {
    if (!valid(device) || typeof nonce !== 'string' || !nonce) throw new TypeError('Некорректный запрос подписи')
    const data = new TextEncoder().encode('rt-marsoc|' + device.id + '|' + nonce)
    return encode(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, device.key, data))
  }

  // Keep the lookup and any conditional removal in one transaction, including across tabs.
  function transact(action) {
    return new Promise((resolve, reject) => {
      let db, tx, result, done = false
      const timer = setTimeout(fail, 2500)
      function finish(error) {
        if (done) return
        done = true
        clearTimeout(timer)
        if (error && tx) {
          try { tx.abort() } catch { /* already ended */ }
        }
        db?.close()
        if (error) reject(error)
        else resolve(result)
      }
      function fail() { finish(new Error('Хранилище устройства недоступно')) }

      try {
        const open = indexedDB.open('rt-marsoc-device', 1)
        open.onblocked = open.onerror = fail
        open.onupgradeneeded = () => {
          if (done) { open.transaction.abort(); return }
          open.result.createObjectStore('device')
        }
        open.onsuccess = () => {
          db = open.result
          if (done) { db.close(); return }
          try {
            db.onversionchange = fail
            tx = db.transaction('device', 'readwrite')
            tx.onabort = tx.onerror = fail
            tx.oncomplete = () => finish()
            const store = tx.objectStore('device')
            const lookup = store.get(slot)
            lookup.onsuccess = () => {
              if (done) return
              try { result = action(store, lookup.result) } catch { fail() }
            }
          } catch { fail() }
        }
      } catch { fail() }
    })
  }

  async function save(device) {
    if (!valid(device)) throw new TypeError('Некорректный ключ устройства')
    const {id, publicKey, key} = device
    await transact(store => {
      store.put({id, publicKey, key, expiresAt: Date.now() + lifetime}, slot)
    })
  }

  function lookup(renewId) {
    return transact((store, record) => {
      if (!record || (renewId && record.id !== renewId)) return null
      if (!Number.isSafeInteger(record.expiresAt) || record.expiresAt <= Date.now() || !valid(record)) {
        store.delete(slot)
        return null
      }
      const {id, publicKey, key} = record
      if (renewId) store.put({id, publicKey, key, expiresAt: Date.now() + lifetime}, slot)
      return {id, publicKey, key}
    })
  }
  async function read(strict = false) {
    try { return await lookup() }
    catch (error) { if (strict) throw error; return null }
  }
  // Only extend the same device, atomically with the cross-tab logout check.
  function renew(id) {
    if (!id) throw new TypeError('Не указан ключ устройства')
    return lookup(id)
  }

  async function clear(id) {
    try {
      await transact((store, record) => {
        if (record && (id === undefined || record.id === id)) store.delete(slot)
      })
      return true
    } catch { return false }
  }

  window.RTDevice = Object.freeze({create, save, read, renew, clear, sign})
})()
