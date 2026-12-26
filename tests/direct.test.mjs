import assert from 'node:assert/strict'
import test from 'node:test'
import { catalog } from '../skills/team-charter/scripts/catalog.mjs'
import { candidates, prepare, receipt } from '../skills/team-charter/scripts/direct.mjs'

const codex = { driverKind: 'codex', model: 'test-astra', roles: ['reviewer'], options: { reasoningEffort: 'high' } }
const claude = { driverKind: 'claudeAgent', model: 'test-opus', roles: ['reviewer'], options: { effort: 'high' } }
const brief = ['BRIEF FOR: peer', 'ROLE: reviewer', 'GOAL: test', 'CONTEXT: private-fixture',
  'DONE WHEN: checked', 'DO NOT: edit', 'RETURN: verdict'].join('\r\n')
const response = (...events) => ({ code: 0, stdout: events.map(e => JSON.stringify(e)).join('\n') })
const login = { ...response({ loggedIn: true, account: 'private-fixture' }), stderr: 'Logged in via private-fixture' }
const redacted = error => !error.message.includes('private-fixture')

test('Codex discovery follows cursors, skips hidden models and rejects partial catalogs', async () => {
  const run = fail => async (args, input, onLine) => {
    if (!onLine) return login
    const requests = [JSON.parse(input)]
    const reply = result => onLine(JSON.stringify({ id: requests.at(-1).id, result }),
      text => requests.push(JSON.parse(text)))
    reply({})
    reply({ data: [{ id: 'hidden', hidden: true }, { id: 'visible' }], nextCursor: 'next' })
    assert.deepEqual(requests.map(r => r.method), ['initialize', 'initialized', 'model/list', 'model/list'])
    assert.equal(requests.at(-1).params.cursor, 'next')
    if (!fail) reply({ data: [{ model: codex.model, supportedReasoningEfforts: [{ reasoningEffort: 'high' }] }] })
    return response()
  }
  assert.deepEqual(await catalog('codex', run(false)), [
    { id: 'visible', options: [] },
    { id: codex.model, options: [{ id: 'reasoningEffort', values: ['high'] }] },
  ])
  await assert.rejects(catalog('codex', run(true)), /discover/)
})

test('Claude discovery resolves aliases once and rejects failed control responses', async () => {
  const run = subtype => async (args, input, onLine) => {
    if (!onLine) return login
    const models = ['default', 'opus'].map(value => ({
      value, resolvedModel: claude.model, supportedEffortLevels: ['high'],
    }))
    onLine(JSON.stringify({ type: 'control_response', response: {
      request_id: JSON.parse(input).request_id, subtype, response: { models, account: 'private-fixture' },
    } }))
    return response()
  }
  assert.deepEqual(await catalog('claudeAgent', run('success')), [
    { id: claude.model, options: [{ id: 'effort', values: ['high'] }] },
  ])
  await assert.rejects(catalog('claudeAgent', run('error')), redacted)
})

test('failed login blocks discovery without disclosing CLI details', async () => {
  for (const { driverKind } of [codex, claude]) {
    let calls = 0
    await assert.rejects(catalog(driverKind, async () => {
      calls++
      return { ...login, code: 1 }
    }), redacted)
    assert.equal(calls, 1)
    await assert.rejects(catalog(driverKind, async () => { throw new Error('private-fixture') }), redacted)
  }
})

test('standalone policy excludes instance pins and unsupported effort or options', () => {
  const models = [{ id: claude.model, options: [{ id: 'effort', values: ['high'] }] }]
  const config = { models: [codex, claude, { ...claude, providerInstanceId: 'pinned' },
    { ...claude, options: { effort: 'max' } }, { ...claude, options: { fastMode: true } }] }
  assert.deepEqual(candidates(config, 'claudeAgent', models), [claude])
  assert.deepEqual(candidates(config, 'claudeAgent', []), [])
})

test('requests enforce roles, ordered fields and limits, keep handoffs on stdin and restrict tools', () => {
  assert.throws(() => prepare(claude, 'builder', brief), /Role/)
  assert.throws(() => prepare(codex, 'reviewer', brief.split('\r\n').reverse().join('\n')), /BRIEF/)
  assert.throws(() => prepare(codex, 'reviewer', brief + 'x'.repeat(512 * 1024)), /BRIEF/)
  for (const entry of [codex, claude]) {
    const { args, input } = prepare(entry, 'reviewer', brief)
    assert.ok(input.includes(brief))
    assert.doesNotMatch(args.join(' '), /private-fixture/)
    const option = key => args[args.indexOf(key) + 1]
    assert.equal(option('--model'), entry.model)
    assert.equal(option('--effort'), 'high')
    if (entry === codex) {
      assert.equal(option('--sandbox'), 'read-only')
      assert.ok(args.includes('--no-subagents') && args.includes('--ephemeral'))
      assert.equal(args.at(-1), '-')
    } else {
      assert.equal(option('--tools'), '')
      assert.equal(option('--permission-mode'), 'dontAsk')
      assert.ok(args.includes('--restricted') && args.includes('--strict-mcp-config'))
    }
  }
})

test('receipts require completion, expose missing model evidence and reject failures or mismatches', () => {
  const message = { type: 'item.completed', item: { type: 'agent_message', text: 'checked' } }
  const done = { type: 'turn.completed' }
  const assistant = { type: 'assistant', message: { model: claude.model } }
  const end = { type: 'result', subtype: 'success', result: 'checked' }
  assert.equal(receipt(codex, response(message, done)).executedModel, null)
  assert.equal(receipt(claude, response(assistant, end)).executedModel, claude.model)
  assert.throws(() => receipt(codex, response(message, { ...done, model: 'other' })), /model/)
  assert.throws(() => receipt(claude, response({ ...assistant, message: { model: 'other' } }, end)), /model/)
  for (const partial of [response(message), response(done), response(message, { type: 'error' }, done)]) {
    assert.throws(() => receipt(codex, partial))
  }
  assert.throws(() => receipt(claude, response(assistant)))
  assert.throws(() => receipt(claude, response(assistant, { ...end, is_error: true })))
  assert.throws(() => receipt(claude, { ...login, code: 1 }), redacted)
  assert.throws(() => receipt(codex, { code: 0, stdout: 'private-fixture' }), redacted)
})
