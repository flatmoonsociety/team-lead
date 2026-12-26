import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { routes, validate } from '../skills/team-charter/scripts/team.mjs'

const defaults = JSON.parse(readFileSync(new URL('../skills/team-charter/defaults.json', import.meta.url)))
const named = id => defaults.models.find(m => m.model === id)
const astra = named('gpt-6.3-astra')
const fable = named('claude-fable-5-2')
const opus = named('claude-opus-5-6')
const policy = (...models) => ({ ...defaults, models })
const catalog = (...providers) => ({
  inheritedProviderInstanceId: 'local', inheritedModel: 'custom-lead', providers,
})
const provider = (id, model, overrides = {}) => ({
  driverKind: model.driverKind, providerInstanceId: id, canRunChildTask: true,
  canRunCrossProviderChildTask: true, models: [{ id: model.model }], ...overrides,
})

test('filters disabled duplicates and respects an explicit instance pin', () => {
  const caps = catalog(
    provider('off', fable, { canRunChildTask: false }), provider('disabled', fable, { enabled: false }),
    provider('east', fable), provider('west', fable),
  )
  const targets = model => routes(policy(model), caps).candidates.map(c => c.target.providerInstanceId)
  assert.deepEqual(targets(fable), ['east', 'west'])
  assert.deepEqual(targets({ ...fable, providerInstanceId: 'west' }), ['west'])
  assert.deepEqual(targets({ ...fable, providerInstanceId: 'off' }), [])
})

test('only the initiating instance can run locally without cross-provider access', () => {
  const localOnly = { canRunCrossProviderChildTask: false }
  const caps = catalog(provider('local', astra, localOnly), provider('second', astra, localOnly),
    provider('third', opus, localOnly))
  const result = routes(defaults, caps)
  assert.deepEqual(result.lead, { active: 'custom-lead', preferred: astra.model })
  assert.deepEqual(result.candidates.map(c => c.target), [{ providerInstanceId: 'local', model: astra.model }])
})

test('missing, absent and shortened catalogs cannot produce speculative targets', () => {
  assert.throws(() => routes(defaults, {}))
  const caps = catalog(provider('partial', opus, { omittedModels: 3 }), provider('complete', opus))
  const result = routes(policy(fable, astra), caps)
  assert.deepEqual(result.candidates, [])
  assert.match(result.excluded.find(e => e.providerInstanceId === 'partial').reason, /shortened/)
  assert.match(result.excluded.find(e => e.providerInstanceId === 'complete').reason, /absent/)
  assert.match(result.excluded.find(e => e.model === astra.model).reason, /provider absent/)
})

test('checks options against the exact model and preserves false', () => {
  const options = { effort: 'high', fastMode: false }
  const caps = catalog(provider('worker', fable, { models: [
    { id: fable.model, options: [{ id: 'effort', values: ['high'] }, { id: 'fastMode', values: [true, false] }] },
    { id: opus.model, options: [{ id: 'effort', values: ['high'] }] },
  ] }))
  const result = routes(policy({ ...fable, options }, { ...opus, options }), caps)
  assert.deepEqual(result.candidates.map(c => c.target), [{ providerInstanceId: 'worker', model: fable.model, options }])
  assert.match(result.excluded[0].reason, /fastMode/)
  assert.deepEqual(routes(policy({ ...fable, options: { effort: 'unknown' } }), caps).candidates, [])
  caps.providers[0].models[0].options[0].values = 'xhigh'
  assert.deepEqual(routes(policy({ ...fable, options }), caps).candidates, [])
})

test('only review roles in a different family cover each author', () => {
  const authors = ['openai', 'anthropic']
  const caps = catalog(provider('local', astra), provider('first', fable), provider('second', opus))
  const restricted = routes(policy({ ...astra, roles: ['builder'] }, fable, opus), caps, authors)
  assert.deepEqual(restricted.uncovered, ['anthropic'])
  assert.deepEqual(restricted.candidates.find(c => c.target.model === astra.model).crossFamilyFor, [])
  for (const model of [fable, opus]) {
    const reviewer = restricted.candidates.find(c => c.target.model === model.model)
    assert.equal(reviewer.family, 'anthropic')
    assert.deepEqual(reviewer.crossFamilyFor, ['openai'])
  }
  const fresh = routes(defaults, { ...caps, inheritedModel: astra.model }, authors)
  assert.deepEqual(fresh.uncovered, [])
  assert.deepEqual(fresh.candidates.find(c => c.target.model === astra.model).crossFamilyFor, ['anthropic'])
})

test('malformed policies fail before selection', () => {
  for (const override of [
    { maxParallel: 0 }, { maxParallel: 1.5 }, { profile: 'typo' }, { review: 'none' },
    { mode: 'unknown' }, { models: [] }, { models: [fable, fable] },
    { models: [fable, { ...fable, providerInstanceId: 'west', roles: ['builder'] }] },
    { models: [{ ...fable, roles: ['admin'] }] }, { models: [{ ...opus, options: { effort: 1 } }] },
    { models: [astra, { ...astra, providerInstanceId: 'other', family: 'anthropic' }] },
  ]) assert.throws(() => validate({ ...defaults, ...override }), JSON.stringify(override))
})
