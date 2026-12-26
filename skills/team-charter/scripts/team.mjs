import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const roles = ['advisor', 'builder', 'reviewer', 'copywriter']
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isId = value => typeof value === 'string' && /^[a-zA-Z0-9_./:@+-]+$/.test(value)

function requireValue(ok, message) {
  if (!ok) throw new Error(message)
}

function checkKeys(value, allowed, label) {
  requireValue(isObject(value) && Object.keys(value).every(k => allowed.includes(k)),
    'Invalid or unknown fields in ' + label)
}

export function validate(config) {
  checkKeys(config, ['profile', 'preferredLead', 'maxParallel', 'review', 'models',
    'direct', 'codexProfile', 'claudeProfile'], 'config')
  if ('direct' in config) requireValue(typeof config.direct === 'boolean', 'Invalid direct toggle')
  for (const name of ['codex', 'claude']) {
    const key = name + 'Profile'
    if (key in config) requireValue(typeof config[key] === 'string' &&
      new RegExp('^' + name + '(?:[-_][a-z0-9][a-z0-9_-]*)?$').test(config[key]), 'Invalid ' + key)
  }
  requireValue(['quality', 'balanced', 'lean'].includes(config.profile), 'Invalid profile')
  requireValue(isId(config.preferredLead), 'Invalid preferredLead')
  requireValue(Number.isSafeInteger(config.maxParallel) && config.maxParallel >= 1,
    'maxParallel must be a positive integer')
  requireValue(['prefer-cross-family', 'require-cross-family', 'any'].includes(config.review),
    'Invalid review policy')
  requireValue(Array.isArray(config.models) && config.models.length, 'Specify a nonempty models list')
  const instances = new Map()
  const families = new Map()
  for (const entry of config.models) {
    checkKeys(entry, ['driverKind', 'model', 'family', 'providerInstanceId', 'roles', 'options'], 'models')
    const { driverKind, model, family, providerInstanceId, options } = entry
    requireValue([driverKind, model, family].every(isId) &&
      (providerInstanceId === undefined || isId(providerInstanceId)), 'Invalid model, family or provider ID')
    const key = JSON.stringify([driverKind, model])
    const ids = instances.get(key) ?? new Set()
    requireValue(!ids.size || (providerInstanceId && !ids.has(undefined) && !ids.has(providerInstanceId)),
      'Duplicate configured route for ' + model)
    ids.add(providerInstanceId)
    instances.set(key, ids)
    requireValue(!families.has(model) || families.get(model) === family, 'Inconsistent family for ' + model)
    families.set(model, family)
    if ('roles' in entry) {
      requireValue(Array.isArray(entry.roles) && entry.roles.length &&
        entry.roles.every(r => roles.includes(r)), 'Invalid roles for ' + model)
    }
    if (options !== undefined) {
      requireValue(isObject(options) && Object.entries(options).every(([k, v]) =>
        isId(k) && (typeof v === 'boolean' || isId(v))), 'Invalid options for ' + model)
    }
  }
  return config
}

export function configPath(home) {
  return join(home, '.agents', 'team-lead', 'config.json')
}

export function readConfig(home) {
  return validate(JSON.parse(readFileSync(configPath(home), 'utf8').replace(/^\uFEFF/, '')))
}

// Keep model choice with the lead. This filter only verifies what the host advertised.
export function routes(config, catalog, authors = []) {
  validate(config)
  requireValue(Array.isArray(catalog?.providers) && isId(catalog.inheritedProviderInstanceId),
    'Expected orchestrator_capabilities structured content with an initiating provider')
  requireValue(Array.isArray(authors) && authors.every(isId), 'Invalid author families')
  const candidates = []
  const excluded = []
  for (const entry of config.models) {
    const { model, family, driverKind, providerInstanceId, options } = entry
    const providers = catalog.providers.filter(p => p?.driverKind === driverKind &&
      isId(p.providerInstanceId) && (!providerInstanceId || providerInstanceId === p.providerInstanceId))
    if (!providers.length) excluded.push({ model, reason: 'provider absent' })
    for (const provider of providers) {
      const id = provider.providerInstanceId
      const reject = reason => excluded.push({ model, providerInstanceId: id, reason })
      if (provider.enabled === false || provider.canRunChildTask !== true) {
        reject('child dispatch disabled')
        continue
      }
      if (catalog.inheritedProviderInstanceId !== id && provider.canRunCrossProviderChildTask !== true) {
        reject('cross-provider dispatch disabled')
        continue
      }
      const info = provider.models?.find(m => m.id === model)
      if (!info) {
        reject(provider.omittedModels > 0 ? 'unconfirmed in shortened catalog' : 'model absent')
        continue
      }
      const unsupported = Object.entries(options ?? {}).filter(([key, value]) =>
        !info.options?.some(option => option.id === key && Array.isArray(option.values) &&
          option.values.includes(value)))
      if (unsupported.length) {
        reject('unsupported options: ' + unsupported.map(([key]) => key).join(', '))
        continue
      }
      const target = { providerInstanceId: id, model }
      if (options) target.options = options
      // A target creates a new agent. This list never licenses reuse of an authoring session.
      const eligible = entry.roles ?? roles
      const covers = eligible.includes('reviewer') ? authors.filter(author => author !== family) : []
      candidates.push({ target, family, roles: eligible, crossFamilyFor: covers })
    }
  }
  const uncovered = authors.filter(a => !candidates.some(c => c.crossFamilyFor.includes(a)))
  return {
    lead: { active: catalog.inheritedModel ?? null, preferred: config.preferredLead },
    profile: config.profile, maxParallel: config.maxParallel, review: config.review,
    candidates, excluded, uncovered
  }
}

function main() {
  const { values, positionals } = parseArgs({
    options: { home: { type: 'string', default: homedir() }, authors: { type: 'string' } },
    allowPositionals: true
  })
  const [command] = positionals
  requireValue(positionals.length === 1 && ['config', 'routes'].includes(command),
    'Usage: node team.mjs config | routes [--authors openai,anthropic] [--home PATH]')
  const config = readConfig(values.home)
  const result = command === 'config' ? config : routes(config,
    JSON.parse(readFileSync(0, 'utf8').replace(/^\uFEFF/, '')), values.authors?.split(','))
  console.log(JSON.stringify(result, null, 2))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main() } catch (error) { console.error(error.message); process.exitCode = 1 }
}
