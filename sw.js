// Adresse fermée : ce fichier remplace l'ancienne copie hors ligne, la vide puis se retire.
// Seuls les caches de cette adresse sont visés (préfixe suivi de 12 caractères), pas ceux des autres versions.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (/^sillon-sillon-pilote-[0-9a-f]{12}$/.test(n)) await caches.delete(n)
  await self.registration.unregister()
  for (const c of await self.clients.matchAll({ type: 'window' })) if (new URL(c.url).pathname === '/sillon-pilote/') c.navigate(c.url).catch(() => {})
})()))
