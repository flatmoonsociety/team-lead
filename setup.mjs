import { createHash, randomUUID } from 'node:crypto'
import {
  lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { readConfig, validate } from './skills/team-charter/scripts/team.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const settings = '.agents/team-lead/config.json'
const manifest = '.agents/team-lead/install.json'
const json = value => Buffer.from(JSON.stringify(value, null, 2) + '\n')
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const usage = `node setup.mjs install [--targets codex,claude,gemini] [--replace]
node setup.mjs configure [--profile quality|balanced|lean] [--max-parallel N]
                         [--review prefer-cross-family|require-cross-family|any] [--lead ID]
                         [--direct on|off] [--claude-profile NAME] [--codex-profile NAME]
node setup.mjs doctor [--targets codex,claude,gemini]
node setup.mjs uninstall
All commands accept --home PATH and --dry-run. Default target is codex.
For named home profiles use targets like claude_work or codex-work.`

// This allowlist also bounds reads and removals if an installation record is damaged.
function payload(targets) {
  const files = new Map()
  for (const file of ['SKILL.md', 'references/team-lead.md', 'references/routing.md',
    'references/standalone.md', 'scripts/team.mjs', 'scripts/direct.mjs', 'scripts/catalog.mjs']) {
    files.set('.agents/skills/team-charter/' + file, 'skills/team-charter/' + file)
  }
  for (const profile of targets) {
    const match = typeof profile === 'string' && /^(?:(codex|claude)(?:[-_][a-z0-9][a-z0-9_-]*)?|gemini)$/.exec(profile)
    if (!match) throw new Error('Unknown target ' + profile)
    const target = match[1] ?? 'gemini'
    const base = target === 'gemini' ? '.gemini/config' : '.' + profile
    const source = target === 'claude' ? 'adapters/claude/' : ''
    for (const skill of ['team-lead', 'brief']) {
      const path = 'skills/' + skill + '/'
      files.set(base + '/' + path + 'SKILL.md', source + path + 'SKILL.md')
      if (target === 'codex') files.set(base + '/' + path + 'agents/openai.yaml', path + 'agents/openai.yaml')
    }
    if (target !== 'codex') {
      files.set(base + '/skills/team-charter/SKILL.md', 'adapters/shared/skills/team-charter/SKILL.md')
    }
    if (target === 'claude') {
      for (const role of ['builder', 'copywriter', 'playtester']) {
        const path = 'agents/team-' + role + '.md'
        files.set(base + '/' + path, 'adapters/claude/' + path)
      }
    }
  }
  return files
}

function current(home, key) {
  let path = home
  for (const name of key.split('/')) {
    path = join(path, name)
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat) return null
    if (stat.isSymbolicLink()) throw new Error('Refusing to follow a link at ' + path)
  }
  return readFileSync(path)
}

function write(home, key, data) {
  const file = join(home, key)
  if (data === null) return rmSync(file)
  mkdirSync(dirname(file), { recursive: true })
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temp, data, { flag: 'wx', mode: 0o600 })
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}

function same(a, b) {
  return a === null || b === null ? a === b : a.equals(b)
}

function apply(home, changes, dryRun) {
  const done = []
  try {
    for (const change of changes) {
      const { key, before, after } = change
      if (same(before, after)) continue
      console.log((dryRun ? 'Would ' : '') + (after === null ? 'remove ' : 'write ') + key)
      if (dryRun) continue
      const now = current(home, key)
      if (!same(now, before)) throw new Error('Concurrent edit at ' + key)
      write(home, key, after)
      done.push(change)
    }
  } catch (error) {
    for (const { key, before, after } of done.reverse()) {
      const now = current(home, key)
      if (same(now, after)) write(home, key, before)
    }
    throw error
  }
}

function main() {
  const flag = { type: 'boolean' }
  const str = { type: 'string' }
  const { values: v, positionals: args } = parseArgs({
    options: { home: str, targets: str, 'dry-run': flag, replace: flag, help: flag,
      profile: str, 'max-parallel': str, review: str, lead: str, direct: str,
      'codex-profile': str, 'claude-profile': str },
    allowPositionals: true
  })
  if (v.help) return console.log(usage)
  const [command] = args
  const flags = { install: ['targets', 'replace'], doctor: ['targets'], uninstall: [],
    configure: ['profile', 'max-parallel', 'review', 'lead', 'direct', 'codex-profile', 'claude-profile'] }
  if (args.length !== 1 || !Object.hasOwn(flags, command) ||
      Object.keys(v).some(k => !['home', 'dry-run', ...flags[command]].includes(k))) {
    throw new Error(usage)
  }
  const home = resolve(v.home ?? homedir())
  const dryRun = v['dry-run']
  const beforeState = current(home, manifest)
  const state = beforeState ? JSON.parse(beforeState) : { version: 1, targets: [], files: {} }
  if (state.version !== 1 || !Array.isArray(state.targets) ||
      !state.files || typeof state.files !== 'object' || Array.isArray(state.files)) {
    throw new Error('Invalid installation record')
  }
  if (!beforeState && command !== 'install') throw new Error('Run install first')
  const installed = payload(state.targets)
  for (const [key, entry] of Object.entries(state.files)) {
    if (!installed.has(key) || !/^[a-f0-9]{64}$/.test(entry?.hash) ||
        !(entry.original === null || (typeof entry.original === 'string' &&
          Buffer.from(entry.original, 'base64').toString('base64') === entry.original))) {
      throw new Error('Invalid or unsupported installation record for ' + key)
    }
  }
  const changes = []
  const policy = current(home, settings)
  if (command === 'configure') {
    for (const [key, source] of installed) {
      if (!current(home, key)?.equals(readFileSync(join(root, source)))) {
        throw new Error('Run install before configuring. Missing or outdated file ' + key)
      }
    }
    const config = readConfig(home)
    if (v.direct !== undefined) {
      if (!['on', 'off'].includes(v.direct)) throw new Error('Use --direct on or --direct off')
      config.direct = v.direct === 'on'
    }
    for (const name of ['codex', 'claude']) {
      const profile = v[name + '-profile']
      if (profile === 'default') delete config[name + 'Profile']
      else if (profile !== undefined) config[name + 'Profile'] = profile
    }
    if (v.profile !== undefined) config.profile = v.profile
    if (v.review !== undefined) config.review = v.review
    if (v.lead !== undefined) config.preferredLead = v.lead
    if (v['max-parallel'] !== undefined) config.maxParallel = Number(v['max-parallel'])
    validate(config)
    apply(home, [{ key: settings, before: policy, after: json(config) }], dryRun)
    return console.log(json(config).toString())
  }
  if (command !== 'uninstall') {
    if (command === 'install' && policy === null) {
      const defaults = readFileSync(join(root, 'skills/team-charter/defaults.json'))
      validate(JSON.parse(defaults))
      changes.push({ key: settings, before: null, after: defaults })
    } else readConfig(home)
  }
  const requested = v.targets?.split(',') ?? (beforeState ? [] : ['codex'])
  if (command === 'doctor' && requested.some(t => !state.targets.includes(t))) {
    throw new Error('Requested adapter is not installed')
  }
  state.targets = [...new Set([...state.targets, ...requested])]
  const conflicts = []
  const pending = {}
  for (const [key, source] of payload(state.targets)) {
    const record = state.files[key]
    if (!record && command === 'uninstall') continue
    const before = current(home, key)
    const original = record?.original == null ? null : Buffer.from(record.original, 'base64')
    const hash = before && digest(before)
    if (record && before && hash !== record.hash && hash !== state.pending?.[key]) {
      // After an interrupted first install a path may still contain its exact original.
      if (!same(original, before) || !(v.replace || command === 'uninstall')) {
        throw new Error('Local changes at ' + key + '. Save edits and restore the installed version first.')
      }
    }
    if (command === 'uninstall') {
      changes.push({ key, before, after: original })
      continue
    }
    const after = readFileSync(join(root, source))
    if (command === 'doctor') {
      if (!record || !before?.equals(after)) throw new Error('Missing or outdated file ' + key + '. Run install.')
      continue
    }
    if (!record && before && !before.equals(after) && !v.replace) conflicts.push(key)
    const nextHash = digest(after)
    if (record && hash && hash !== nextHash) pending[key] = hash
    state.files[key] = {
      hash: nextHash, original: record ? record.original : before?.toString('base64') ?? null
    }
    changes.push({ key, before, after })
  }
  if (conflicts.length) {
    throw new Error('Existing files differ. Inspect them, then use --replace to back up and replace them:\n' +
      conflicts.join('\n'))
  }
  if (command === 'doctor') {
    return console.log('OK: ' + installed.size + ' files and valid config for ' + state.targets.join(', ') +
      '. Standalone cross-provider calls: ' + (readConfig(home).direct ? 'on' : 'off') +
      '. Live provider access is checked by the lead.')
  }
  // Save originals before replacing anything. Remove the record last on uninstall.
  if (command === 'uninstall') {
    changes.push({ key: manifest, before: beforeState, after: null })
  } else {
    // During updates both revisions are valid until all writes have landed.
    delete state.pending
    const finalState = json(state)
    const checkpoint = Object.keys(pending).length ? json({ ...state, pending }) : finalState
    changes.unshift({ key: manifest, before: beforeState, after: checkpoint })
    if (checkpoint !== finalState) changes.push({ key: manifest, before: checkpoint, after: finalState })
  }
  apply(home, changes, dryRun)
  console.log((dryRun ? 'Preview complete' : 'Done') + '. Policy: ' + join(home, settings))
}

try { main() } catch (error) { console.error(error.message); process.exitCode = 1 }
