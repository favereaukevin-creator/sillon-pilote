// Emporter les dossiers d'une adresse à l'autre. Le navigateur range les données par adresse : sans ce passage,
// changer d'adresse ferait croire que les dossiers ont disparu. On copie tout tel quel, sans l'interpréter,
// pour qu'un contenu chiffré par Sillon passe aussi. Rien n'est envoyé : un fichier sort, un fichier rentre.
'use strict'

const Transfert = (() => {
  const FORMAT = 'sillon-demenagement'
  const DOSSIERS = 'patrimoine_dossiers_v1'
  // L'ancien lien testeurs partageait son adresse avec la version web : ses clés portent ce préfixe.
  const PREFIXE = 'apercu-refonte:'
  // Le mot de passe de Sillon : sa serrure (sels, clé enveloppée) et les contenus chiffrés.
  const SERRURE = 'sillon.serrure.v1', COFFRE = /^sillon\.coffre/
  const BASE = 'sillon-souscriptions', TABLE = 'recues'

  function lireCles(prefixe) {
    const cles = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (prefixe ? k.startsWith(prefixe) : !k.startsWith(PREFIXE)) cles[k.slice(prefixe.length)] = localStorage.getItem(k)
    }
    return cles
  }

  /** Nombre de clients, ou null si le contenu n'est pas lisible (chiffré, par exemple) : il compte alors comme plein. */
  const protege = cles => SERRURE in cles || Object.keys(cles).some(k => COFFRE.test(k))
  function clients(cles) {
    if (protege(cles)) return null
    if (!(DOSSIERS in cles)) return 0
    try {
      const l = JSON.parse(cles[DOSSIERS]).dossiers
      return Array.isArray(l) ? l.filter(d => d && d.donnees && Object.keys(d.donnees).length).length : null
    } catch { return null }
  }

  async function base() {
    // Ouvrir une base la crée : on vérifie d'abord qu'elle existe.
    if (!indexedDB.databases || !(await indexedDB.databases()).some(b => b.name === BASE)) return null
    return new Promise((ok, ko) => { const r = indexedDB.open(BASE, 1); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); r.onupgradeneeded = () => r.result.createObjectStore(TABLE, { keyPath: 'ref' }) })
  }
  const attendre = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error) })
  const versB64 = o => { let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768)); return btoa(s) }
  const depuisB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
  const emballer = l => l.map(o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v instanceof Uint8Array ? { b64: versB64(v) } : v])))
  const deballer = l => l.map(o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && typeof v === 'object' && typeof v.b64 === 'string' ? depuisB64(v.b64) : v])))

  async function lireRecues() {
    const b = await base()
    if (!b) return []
    try { return b.objectStoreNames.contains(TABLE) ? emballer(await attendre(b.transaction(TABLE).objectStore(TABLE).getAll())) : [] } finally { b.close() }
  }

  /** Les jeux de données présents ici, avec de quoi les nommer. */
  function sources() {
    return [{ id: 'web', prefixe: '' }, { id: 'testeurs', prefixe: PREFIXE }]
      .map(s => { const cles = lireCles(s.prefixe); return { ...s, clients: clients(cles), present: DOSSIERS in cles || protege(cles) } })
      .filter(s => s.present)
  }

  async function exporter(prefixe) {
    const contenu = { format: FORMAT, version: 1, le: new Date().toISOString(), cles: lireCles(prefixe), recues: await lireRecues() }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(contenu)], { type: 'application/json' }))
    a.download = `Sillon-demenagement-${contenu.le.slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
    return a.download
  }

  function lire(texte) {
    let c
    try { c = JSON.parse(texte) } catch { throw new Error('Ce fichier est illisible.') }
    if (c && c.format === 'patrimoine-dossiers') throw new Error('C’est une sauvegarde habituelle : ouvre Sillon, puis « Importer / exporter » et « Restaurer une sauvegarde ».')
    if (!c || c.format !== FORMAT || c.version !== 1 || !c.cles || typeof c.cles !== 'object') throw new Error('Ce n’est pas un fichier de déménagement Sillon.')
    if (!Object.values(c.cles).every(v => typeof v === 'string')) throw new Error('Ce fichier est abîmé.')
    return c
  }

  /** Vrai s'il y a déjà des clients ici : les remplacer demande une copie d'abord. */
  const occupe = () => clients(lireCles('')) !== 0

  async function installer(c) {
    const avant = lireCles('')
    try {
      for (const k of Object.keys(avant)) localStorage.removeItem(k)
      // La serrure en dernier : interrompu avant elle, rien ne se présente comme ouvert à moitié.
      for (const [k, v] of Object.entries(c.cles)) if (k !== SERRURE) localStorage.setItem(k, v)
      if (SERRURE in c.cles) localStorage.setItem(SERRURE, c.cles[SERRURE])
    } catch (e) {
      // Place insuffisante : on remet exactement ce qu'il y avait.
      for (const k of Object.keys(c.cles)) localStorage.removeItem(k)
      for (const [k, v] of Object.entries(avant)) localStorage.setItem(k, v)
      throw new Error('Pas assez de place dans ce navigateur. Rien n’a été changé.', { cause: e })
    }
    if (c.recues && c.recues.length) {
      const b = await new Promise((ok, ko) => { const r = indexedDB.open(BASE, 1); r.onupgradeneeded = () => r.result.createObjectStore(TABLE, { keyPath: 'ref' }); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error) })
      const t = b.transaction(TABLE, 'readwrite')
      for (const r of deballer(c.recues)) t.objectStore(TABLE).put(r)
      await new Promise((ok, ko) => { t.oncomplete = ok; t.onerror = t.onabort = () => ko(new Error('Les clients sont repris, mais pas les souscriptions reçues.')) })
      b.close()
    }
    return clients(c.cles)
  }

  const compte = n => n === null ? 'clients protégés par mot de passe' : `${n} client${n > 1 ? 's' : ''}`
  return { sources, exporter, lire, occupe, installer, compte }
})()
