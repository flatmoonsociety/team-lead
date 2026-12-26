const line = message => JSON.stringify(message) + '\n'
const isId = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_./:@+-]*$/.test(value)

function parse(text) {
  try { return JSON.parse(text) } catch { return null }
}

// Send control messages only. Neither discovery protocol starts a model turn.
async function codexModels(run) {
  const init = { id: 1, method: 'initialize', params: { clientInfo: { name: 'team-lead', version: '1' } } }
  const models = []
  const cursors = new Set()
  let id = 1
  let complete = false
  const { code } = await run(['app-server', '--stdio'], line(init), (text, send) => {
    const event = parse(text)
    if (event?.id !== id) return false
    if (event.error || !event.result) return true
    if (id === 1) {
      send(line({ method: 'initialized' }))
    } else {
      if (!Array.isArray(event.result.data)) return true
      models.push(...event.result.data)
      const cursor = event.result.nextCursor
      if (cursor == null) return (complete = true)
      if (!cursor || typeof cursor !== 'string' || cursors.has(cursor)) return true
      cursors.add(cursor)
    }
    const params = { includeHidden: false, cursor: event.result.nextCursor }
    send(line({ id: ++id, method: 'model/list', params }))
    return false
  })
  return code === 0 && complete ? models.filter(m => !m.hidden) : []
}

async function claudeModels(run) {
  const init = { type: 'control_request', request_id: 'discovery', request: { subtype: 'initialize' } }
  const args = ['--print', '--input-format', 'stream-json', '--output-format', 'stream-json',
    '--verbose', '--no-session-persistence', '--strict-mcp-config', '--tools', '']
  let models
  const { code } = await run(args, line(init), text => {
    const event = parse(text)
    if (event?.type !== 'control_response' || event.response?.request_id !== init.request_id) return false
    if (event.response.subtype === 'success') models = event.response.response?.models
    return true
  })
  return code === 0 && Array.isArray(models) ? models : []
}

export async function catalog(driver, run) {
  const codex = driver === 'codex'
  if (!codex && driver !== 'claudeAgent') throw new Error('Unsupported local CLI')
  let signedIn = false
  try {
    const auth = await run(codex ? ['login', 'status'] : ['auth', 'status', '--json'])
    signedIn = auth.code === 0 && (codex
      ? /^\s*Logged in\b/im.test(auth.stdout + '\n' + auth.stderr)
      : parse(auth.stdout)?.loggedIn === true)
    if (signedIn) {
      const models = codex ? await codexModels(run) : await claudeModels(run)
      const found = new Map()
      for (const model of models) {
        const id = codex ? model.model ?? model.id : model.resolvedModel
        if (!isId(id) || found.has(id)) continue
        const levels = codex ? model.supportedReasoningEfforts?.map(e => e.reasoningEffort)
          : model.supportedEffortLevels
        const values = [...new Set((levels ?? []).filter(isId))]
        const options = values.length ? [{ id: codex ? 'reasoningEffort' : 'effort', values }] : []
        found.set(id, { id, options })
      }
      if (found.size) return [...found.values()]
    }
  } catch {
    // CLI events and errors may contain account details.
  }
  throw new Error(signedIn ? 'Could not discover available models' : 'Could not confirm CLI sign-in')
}
