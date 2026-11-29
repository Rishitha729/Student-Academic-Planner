const RULE_ID_START = 10000
const MAX_BLOCKED_DOMAINS = 30
const MAX_SESSION_MS = 24 * 60 * 60 * 1000
const APP_ORIGINS = new Set(['http://localhost:5173', 'http://127.0.0.1:5173'])

function normalizeDomain(value) {
  const domain = String(value || '').trim().toLowerCase().replace(/^\*\./, '').replace(/^www\./, '')
  if (domain.length > 253 || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) return null
  if (domain === 'localhost' || domain.endsWith('.localhost') || domain.endsWith('.local')) return null
  return domain
}

function makeRules(domains) {
  return domains.map((domain, index) => ({
    id: RULE_ID_START + index,
    priority: 1,
    action: { type: 'block' },
    condition: { requestDomains: [domain], resourceTypes: ['main_frame'] },
  }))
}

async function replaceFocusRules(domains) {
  const existing = await chrome.declarativeNetRequest.getSessionRules()
  const removeRuleIds = existing.filter((rule) => rule.id >= RULE_ID_START && rule.id < RULE_ID_START + MAX_BLOCKED_DOMAINS).map((rule) => rule.id)
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds, addRules: makeRules(domains) })
  const installed = await chrome.declarativeNetRequest.getSessionRules()
  const activeRules = installed.filter((rule) => rule.id >= RULE_ID_START && rule.id < RULE_ID_START + MAX_BLOCKED_DOMAINS)
  const installedDomains = new Set(activeRules.flatMap((rule) => rule.condition.requestDomains || []))
  const missing = domains.filter((domain) => !installedDomains.has(domain))
  if (missing.length) throw new Error(`Chrome did not install blocking rules for: ${missing.join(', ')}.`)
  return activeRules.length
}

async function clearFocus() {
  const existing = await chrome.declarativeNetRequest.getSessionRules()
  const removeRuleIds = existing.filter((rule) => rule.id >= RULE_ID_START && rule.id < RULE_ID_START + MAX_BLOCKED_DOMAINS).map((rule) => rule.id)
  if (removeRuleIds.length) await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds })
  await chrome.alarms.clear('studyspace-focus-end')
  await chrome.storage.local.remove('activeFocus')
}

async function startFocus({ domains, endsAt }) {
  const normalized = [...new Set((Array.isArray(domains) ? domains : []).map(normalizeDomain).filter(Boolean))].slice(0, MAX_BLOCKED_DOMAINS)
  const finishAt = Number(endsAt)
  if (!normalized.length) return { ok: false, error: 'Select at least one valid website to block.' }
  if (!Number.isFinite(finishAt) || finishAt <= Date.now() || finishAt > Date.now() + MAX_SESSION_MS) return { ok: false, error: 'The focus timer duration is invalid.' }

  try {
    const ruleCount = await replaceFocusRules(normalized)
    await chrome.storage.local.set({ activeFocus: { domains: normalized, endsAt: finishAt } })
    await chrome.alarms.create('studyspace-focus-end', { when: finishAt })
    return { ok: true, domains: normalized, endsAt: finishAt, ruleCount }
  } catch (error) {
    await clearFocus()
    return { ok: false, error: error.message || 'Chrome could not apply the website-blocking rules.' }
  }
}

async function restoreFocus() {
  const { activeFocus } = await chrome.storage.local.get('activeFocus')
  if (!activeFocus) return
  const finishAt = Number(activeFocus.endsAt)
  const domains = [...new Set((Array.isArray(activeFocus.domains) ? activeFocus.domains : []).map(normalizeDomain).filter(Boolean))].slice(0, MAX_BLOCKED_DOMAINS)
  if (!Number.isFinite(finishAt) || finishAt <= Date.now() || !domains.length) return clearFocus()
  await replaceFocusRules(domains)
  await chrome.alarms.create('studyspace-focus-end', { when: finishAt })
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  let senderOrigin = ''
  try { senderOrigin = new URL(sender.url || '').origin } catch { /* Ignore invalid sender URLs. */ }
  if (!APP_ORIGINS.has(senderOrigin)) {
    sendResponse({ ok: false, error: 'Only Studyspace can control this focus session.' })
    return false
  }
  if (message.action === 'ping') {
    sendResponse({ ok: true })
    return false
  }
  const operation = message.action === 'start'
    ? startFocus(message)
    : message.action === 'stop'
      ? clearFocus().then(() => ({ ok: true }))
      : Promise.resolve({ ok: false, error: 'Unknown focus command.' })
  operation.then(sendResponse).catch((error) => sendResponse({ ok: false, error: error.message }))
  return true
})

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'studyspace-focus-end') clearFocus().catch(console.error)
})
chrome.runtime.onStartup.addListener(() => restoreFocus().catch(console.error))
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') clearFocus().catch(console.error)
  else restoreFocus().catch(console.error)
})

