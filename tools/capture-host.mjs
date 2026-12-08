// Capture WeekPane inside the running Wensu dev shell through CDP.
// Usage: node tools/capture-host.mjs shots/weekpane-host.png [route]
import fs from 'node:fs'
import path from 'node:path'

const output = path.resolve(process.argv[2] || 'shots/weekpane-host.png')
const route = process.argv[3] || '/weekpane'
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
ws.addEventListener('message', (event) => {
  const message = JSON.parse(String(event.data))
  if (!message.id) return
  const entry = pending.get(message.id)
  if (!entry) return
  pending.delete(message.id)
  if (message.error) entry.reject(new Error(JSON.stringify(message.error)))
  else entry.resolve(message.result)
})

function send(method, params = {}) {
  const id = ++sequence
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text)
  return result.result?.value
}

await send('Page.enable')
await send('Runtime.enable')
await evaluate(`(() => {
  if (${JSON.stringify(route)} === '/weekpane') {
    const button = [...document.querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === 'WeekPane')
    if (button) { button.click(); return 'clicked' }
  }
  location.hash = ${JSON.stringify(`#${route}`)}
  return 'routed'
})()`)
await new Promise((resolve) => setTimeout(resolve, 3500))

const state = await evaluate(`({
  hash: location.hash,
  title: document.title,
  iframe: document.querySelector('iframe.plugin-panel-iframe')?.src || '',
  boot: !!document.querySelector('.weekpane-boot, .plugin-panel-iframe'),
  blocked: document.querySelector('.plugin-workbench-state')?.innerText || '',
  body: document.body.innerText.slice(0, 1600)
})`)
const screenshot = await send('Page.captureScreenshot', { format: 'png' })
fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, Buffer.from(screenshot.data, 'base64'))
console.log(JSON.stringify({ output, state }, null, 2))
ws.close()
