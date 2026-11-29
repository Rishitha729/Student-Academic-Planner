const APP_SOURCE = 'studyspace-planner'
const EXTENSION_SOURCE = 'studyspace-focus-extension'
const ALLOWED_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173'])

window.addEventListener('message', (event) => {
  if (event.source !== window || !ALLOWED_ORIGINS.has(event.origin)) return
  const message = event.data
  if (message?.source !== APP_SOURCE || !['ping', 'start', 'stop'].includes(message.action)) return

  chrome.runtime.sendMessage({
    action: message.action,
    domains: message.domains,
    endsAt: message.endsAt,
  }).then((response) => {
    window.postMessage({
      source: EXTENSION_SOURCE,
      requestId: message.requestId,
      response,
    }, event.origin)
  }).catch(() => {
    window.postMessage({
      source: EXTENSION_SOURCE,
      requestId: message.requestId,
      response: { ok: false, error: 'Could not contact the focus extension.' },
    }, event.origin)
  })
})
