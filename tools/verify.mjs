import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = path.resolve(import.meta.dirname, '..')
const pluginDir = path.join(root, 'plugin')
const siteDir = path.join(root, 'site')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const manifest = JSON.parse(fs.readFileSync(path.join(pluginDir, 'plugin.json'), 'utf8'))

function fail(message) {
  console.error(`verify: ${message}`)
  process.exit(1)
}

function assert(condition, message) {
  if (!condition) fail(message)
}

assert(/^\d+\.\d+\.\d+$/.test(pkg.version), `package.json version must be x.y.z, got ${pkg.version}`)
assert(pkg.name === 'weekpane', `package.json name must be weekpane, got ${pkg.name}`)
assert(manifest.id === 'weekpane.workbench', `plugin.json id must be weekpane.workbench, got ${manifest.id}`)
assert(manifest.version === pkg.version, `plugin.json version ${manifest.version} must match package.json ${pkg.version}`)
assert(manifest.apiVersion === 2, 'plugin.json apiVersion must be 2')
assert(manifest.minAppVersion === '0.1.0', `plugin.json minAppVersion must be 0.1.0, got ${manifest.minAppVersion}`)
assert(manifest.main === 'main.js', 'plugin.json main must be main.js')
assert(fs.existsSync(path.join(pluginDir, 'main.js')), 'plugin/main.js is missing')
assert(
  !manifest.features || (Array.isArray(manifest.features) && manifest.features.length <= 8),
  'plugin.json features must be an array with at most 8 entries',
)
for (const feature of manifest.features || []) {
  assert(typeof feature === 'string' && feature.trim().length > 0, 'plugin.json features must be non-empty strings')
  assert(feature.length <= 120, `plugin.json feature exceeds 120 chars: ${feature}`)
}
assert(Array.isArray(manifest.permissions), 'plugin.json permissions must be an array')
for (const permission of ['git:read', 'ai:use', 'notes:write:week']) {
  assert(manifest.permissions.includes(permission), `plugin.json must declare ${permission}`)
}
assert(Array.isArray(manifest.panels) && manifest.panels.length === 1, 'plugin.json must declare one panel')
const [panel] = manifest.panels
assert(panel.id === 'workbench', 'panel id must be workbench')
assert(panel.context === 'workbench', 'panel context must be workbench')
assert(panel.local === 'index.html', 'panel local must be index.html')
assert(
  Array.isArray(panel.capabilities) &&
    panel.capabilities.length === 3 &&
    panel.capabilities.includes('week.read') &&
    panel.capabilities.includes('week.ai') &&
    panel.capabilities.includes('week.archive'),
  'panel capabilities must be week.read + week.ai + week.archive',
)

assert(fs.existsSync(path.join(siteDir, 'index.html')), 'site/index.html is missing; run npm run build first')
const html = fs.readFileSync(path.join(siteDir, 'index.html'), 'utf8')
const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1])
for (const asset of assets) {
  if (/^(?:https?:|data:|#)/.test(asset)) continue
  const relative = asset.replace(/^\.\//, '').split('?')[0]
  assert(!relative.startsWith('/'), `site/index.html contains an absolute asset path: ${asset}`)
  assert(fs.existsSync(path.join(siteDir, relative)), `site asset is missing: ${relative}`)
}

const assetDir = path.join(siteDir, 'assets')
assert(fs.existsSync(assetDir), 'site/assets is missing; run npm run build first')
const bundles = fs
  .readdirSync(assetDir)
  .filter((name) => name.endsWith('.js'))
  .map((name) => fs.readFileSync(path.join(assetDir, name), 'utf8'))
  .join('\n')
assert(
  !/weekpane:(?:rpc|ready|painted|theme|active)/.test(bundles),
  'built bundle still speaks the legacy weekpane: protocol; migrate to pane:',
)
assert(bundles.includes('pane:rpc'), 'built bundle must speak the pane: protocol')
assert(
  bundles.includes('week.read') && bundles.includes('week.ai') && bundles.includes('week.archive'),
  'built bundle must reference week.read, week.ai and week.archive capabilities',
)

assert(manifest.icon === 'icon.svg', 'plugin.json icon must be icon.svg')
assert(fs.existsSync(path.join(siteDir, 'icon.svg')), 'site/icon.svg is missing; keep public/icon.svg')
assert(fs.statSync(path.join(pluginDir, 'plugin.json')).size <= 64 * 1024, 'plugin.json exceeds 64 KiB')
assert(fs.statSync(path.join(pluginDir, 'main.js')).size <= 512 * 1024, 'plugin/main.js exceeds 512 KiB')

console.log(`Verified WeekPane ${pkg.version}`)
console.log(`Panels: ${manifest.panels.length} · Permissions: ${manifest.permissions.join(', ')}`)
console.log(`Panel context: ${panel.context} · Capabilities: ${panel.capabilities.join(', ')}`)
console.log(`Site assets: ${assets.length} referenced paths`)
