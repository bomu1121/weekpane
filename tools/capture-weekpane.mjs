// Drive the WeekPane iframe inside Wensu through CDP.
// Usage: node tools/capture-weekpane.mjs shots/weekpane-scan.png [repo]
import fs from 'node:fs'
import path from 'node:path'

const output = path.resolve(process.argv[2] || 'shots/weekpane-scan.png')
const repo = process.argv[3] || 'D:\\Develop\\yebian'
const list = await (await fetch('http://127.0.0.1:9222/json/list')).json()
const page = list.find((item) => item.type === 'page' && item.url.includes('localhost:1420'))
if (!page) throw new Error('Wensu dev page is not available on CDP 9222')

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true })
  ws.addEventListener('error', reject, { once: true })
})

let sequence = 0
const pending = new Map()
const contexts = new Map()
ws.addEventListener('message', (event) => {
  const message = JSON.parse(String(event.data))
  if (message.method === 'Runtime.executionContextCreated') {
    contexts.set(message.params.context.id, message.params.context)
    return
  }
  if (message.method === 'Runtime.executionContextDestroyed') {
    contexts.delete(message.params.executionContextId)
    return
  }
  if (!message.id) return
  const entry = pending.get(message.id)
  if (!entry) return
  pending.delete(message.id)
  if (message.error) entry.reject(new Error(JSON.stringify(message.error)))
  else entry.resolve(message.result)
})

function send(method, params = {}, sessionId) {
  const id = ++sequence
  ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}

async function evaluate(expression, sessionId) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  }, sessionId)
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
  return result.result?.value
}

async function iframeTarget() {
  const targets = await send('Target.getTargets')
  return targets.targetInfos.find(
    (target) =>
      (target.url.includes('weekpane.workbench/site/index.html') ||
        target.url.includes('127.0.0.1:3943')) &&
      (target.type === 'iframe' || target.type === 'page'),
  )
}

async function iframeSession(previous) {
  const target = await iframeTarget()
  if (!target) throw new Error('WeekPane iframe is not mounted')
  if (previous?.targetId === target.targetId) return previous
  const attached = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
  await send('Runtime.enable', {}, attached.sessionId)
  return { targetId: target.targetId, sessionId: attached.sessionId }
}

await send('Page.enable')
await send('Runtime.enable')
await evaluate(`(() => {
  if (location.hash === '#/weekpane') return
  const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'WeekPane')
  if (button) button.click()
  else location.hash = '#/weekpane'
})()`)
await new Promise((resolve) => setTimeout(resolve, 7000))

const entry = await iframeSession()
const state = await evaluate(
  `({
    hash: location.hash,
    repos: [...document.querySelectorAll('.repo-item-name')].map((item) => item.textContent?.trim() || ''),
    path: document.querySelector('.repo-item-path')?.textContent || '',
    range: document.querySelector('.range-note')?.textContent?.trim() || '',
    commits: document.querySelector('.output-summary')?.textContent?.trim() || '',
    report: document.querySelector('.archive-doc-head h1')?.textContent || document.querySelector('.brief-heading')?.textContent || '',
    body: document.body.innerText.slice(0, 2400)
  })`,
  entry.sessionId,
)

let box = null
for (let attempt = 0; attempt < 20 && !box; attempt += 1) {
  const candidate = await evaluate(`(() => {
    const frame = [...document.querySelectorAll('iframe.plugin-panel-iframe')]
      .find(
        (item) =>
          item.src.includes('weekpane.workbench/site/index.html') ||
          item.src.includes('127.0.0.1:3943'),
      )
    const rect = frame?.getBoundingClientRect()
    return rect && rect.width > 0 && rect.height > 0
      ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
      : null
  })()`)
  if (candidate) box = candidate
  else await new Promise((resolve) => setTimeout(resolve, 500))
}
if (!box) throw new Error('WeekPane iframe is not visible')
const screenshot = await send('Page.captureScreenshot', {
  format: 'png',
  ...(box ? { clip: { ...box, scale: 1 } } : {}),
})
fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, Buffer.from(screenshot.data, 'base64'))
console.log(JSON.stringify({ output, repo, state }, null, 2))
ws.close()
