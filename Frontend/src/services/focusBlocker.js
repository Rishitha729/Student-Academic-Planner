const APP_SOURCE = 'studyspace-planner'
const EXTENSION_SOURCE = 'studyspace-focus-extension'

export function sendFocusBlockerCommand(command, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const requestId = `focus-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMessage)
      resolve({ ok: false, unavailable: true })
    }, timeoutMs)

    function onMessage(event) {
      if (event.source !== window || event.origin !== window.location.origin) return
      if (event.data?.source !== EXTENSION_SOURCE || event.data?.requestId !== requestId) return
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      resolve(event.data.response || { ok: false })
    }

    window.addEventListener('message', onMessage)
    window.postMessage({ source: APP_SOURCE, requestId, ...command }, window.location.origin)
  })
}
