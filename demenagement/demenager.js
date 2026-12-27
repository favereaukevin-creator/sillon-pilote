'use strict'
const $ = id => document.getElementById(id)
const NOMS = { web: 'Version web', testeurs: 'Version des conseillers' }
const sources = Transfert.sources()
$('aucun').hidden = sources.length > 0
$('sources').append(...sources.map(s => {
  const b = document.createElement('button')
  b.textContent = sources.length > 1 ? `${NOMS[s.id]} : ${Transfert.compte(s.clients)}` : `Enregistrer mes données (${Transfert.compte(s.clients)})`
  b.addEventListener('click', async () => {
    try { $('message').textContent = `✓ Fichier enregistré : ${await Transfert.exporter(s.prefixe)}` } catch (e) { $('message').textContent = `Impossible d’enregistrer : ${e.message}` }
  })
  return b
}))

// Une fois l'ancienne adresse fermée : sa copie hors ligne de Sillon contient les documents, on l'enlève. Sillon mobile
// (sous-dossier) garde la sienne. Avant la fermeture, on n'y touche pas : l'ancienne adresse sert encore.
if (document.body.dataset.fermee === '1') {
  if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(l => l.filter(r => location.pathname.startsWith(new URL(r.scope).pathname)).forEach(r => r.unregister()))
  if ('caches' in window) caches.keys().then(l => l.filter(n => n.startsWith('sillon-') && !n.startsWith('sillon-mobile')).forEach(n => caches.delete(n)))
}
