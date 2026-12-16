import { expect, test } from 'claude-code/testing'

const usage = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const origin = { kind: 'composer' } as const
const LONG = 'mach mir bitte das da besser und schneller'

// Gemeinsame Stubs: Store, Anzeige, Verlauf, Weitergabe des Prompts
function setup(
  on,
  opts: { stored?: unknown; reply?: unknown; saved?: Map<string, unknown>; calls?: any[]; draft?: string; filled?: string[] } = {},
) {
  const saved = opts.saved ?? new Map<string, unknown>()
  if (opts.stored !== undefined) saved.set('settings', opts.stored)
  on('store.get', ($, e) => ({ value: saved.get(e.key) }))
  on('store.set', ($, e) => {
    saved.set(e.key, e.value)
    return { value: undefined }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('command.register', () => ({ value: undefined }))
  on('session.start', () => ({ cwd: '/work' }))
  on('session.messages', () => ({
    value: [
      { role: 'user', text: 'Ich baue eine Roblox-Shop-UI.', toolUses: [] },
      { role: 'assistant', text: 'Hier ist der Shop-Code.', toolUses: [] },
    ],
  }))
  on('model.complete', ($, e) => {
    opts.calls?.push(e)
    return { value: opts.reply ?? { isAnswered: true, text: 'VERBESSERT', usage } }
  })
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('prompt.read', () => ({ value: { text: opts.draft ?? '', cursor: 0 } }))
  on('prompt.fill', ($, e) => {
    opts.filled?.push(e.text)
    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  return saved
}

async function mountBand($) {
  return $.ui.mount({
    plugin: 'prompt-optimizer',
    component: 'AbovePrompt',
    surface: 'terminal',
    viewport: { columns: 100, rows: 30 },
    props: { bodyColumns: 100 },
  } as any)
}

async function start($) {
  await $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
}

test('normaler Text wird durch die Modellantwort ersetzt, mit Verlauf', async ($, on) => {
  const calls: any[] = []
  setup(on, { calls })
  await start($)
  const out = await $.prompt.submit({ text: LONG, wait: false, origin })
  expect(out.text).toBe('VERBESSERT')
  expect(calls).toHaveLength(1)
  expect(calls[0].model).toBe('haiku')
  expect(calls[0].prompt).toContain('Roblox-Shop-UI')
  expect(calls[0].prompt).toContain(LONG)
  expect(calls[0].prompt).toContain('8 Wörter')
})

test('AUS: Text bleibt unverändert', async ($, on) => {
  const calls: any[] = []
  setup(on, { stored: { enabled: false, model: 'haiku' }, calls })
  await start($)
  const out = await $.prompt.submit({ text: LONG, wait: false, origin })
  expect(out.text).toBe(LONG)
  expect(calls).toHaveLength(0)
})

test('Slash-Befehl bleibt unverändert', async ($, on) => {
  setup(on)
  await start($)
  const out = await $.prompt.submit({ text: '/commit mit einer guten Nachricht bitte', wait: false, origin })
  expect(out.text).toBe('/commit mit einer guten Nachricht bitte')
})

test('kurze Nachricht bleibt unverändert', async ($, on) => {
  setup(on)
  await start($)
  const out = await $.prompt.submit({ text: 'ja mach weiter', wait: false, origin })
  expect(out.text).toBe('ja mach weiter')
})

test('!! schickt den Rest unverändert', async ($, on) => {
  const calls: any[] = []
  setup(on, { calls })
  await start($)
  const out = await $.prompt.submit({ text: '!! genau so wörtlich senden bitte', wait: false, origin })
  expect(out.text).toBe('genau so wörtlich senden bitte')
  expect(calls).toHaveLength(0)
})

test('!! in eingefügtem Text wird erkannt', async ($, on) => {
  const calls: any[] = []
  setup(on, { calls })
  await start($)
  const out = await $.prompt.submit({
    text: '<pasted_content id="p1">!! genau so wörtlich senden bitte</pasted_content>',
    wait: false,
    origin,
  })
  expect(out.text).not.toContain('!!')
  expect(out.text).toContain('genau so wörtlich senden bitte')
  expect(calls).toHaveLength(0)
})

test('Nachricht einer anderen Sitzung bleibt unverändert', async ($, on) => {
  setup(on)
  await start($)
  const out = await $.prompt.submit({ text: LONG, wait: false, origin: { kind: 'peer' } })
  expect(out.text).toBe(LONG)
})

test('Modell antwortet nicht: Original wird gesendet', async ($, on) => {
  setup(on, { reply: { isAnswered: false, reason: 'aborted', usage } })
  await start($)
  const out = await $.prompt.submit({ text: LONG, wait: false, origin })
  expect(out.text).toBe(LONG)
})

test('Code-Block-Rahmen in der Antwort wird entfernt', async ($, on) => {
  setup(on, { reply: { isAnswered: true, text: '```\nSauberer Prompt\n```', usage } })
  await start($)
  const out = await $.prompt.submit({ text: LONG, wait: false, origin })
  expect(out.text).toBe('Sauberer Prompt')
})

test('/optimizer: aus, sonnet und Sonnet-Version werden gespeichert', async ($, on) => {
  const calls: any[] = []
  const saved = setup(on, { calls })
  await start($)
  await $.command.run({ command: 'optimizer', args: 'sonnet' })
  expect(saved.get('settings')).toEqual({ enabled: true, model: 'sonnet', sonnetVersion: 'claude-sonnet-5-5' })
  await $.prompt.submit({ text: LONG, wait: false, origin })
  expect(calls[0].model).toBe('claude-sonnet-5-5')
  await $.command.run({ command: 'optimizer', args: 'sonnet 4.6' })
  expect(saved.get('settings')).toEqual({ enabled: true, model: 'sonnet', sonnetVersion: 'claude-sonnet-4-6' })
  const answer = await $.command.run({ command: 'optimizer', args: 'aus' })
  expect(saved.get('settings')).toEqual({ enabled: false, model: 'sonnet', sonnetVersion: 'claude-sonnet-4-6' })
  expect(answer.text).toBe('Prompt-Optimierer ist aus, Modell Sonnet 4.6')
})

test('alte Einstellungen ohne Sonnet-Version werden übernommen', async ($, on) => {
  const calls: any[] = []
  setup(on, { stored: { enabled: true, model: 'sonnet' }, calls })
  await start($)
  await $.prompt.submit({ text: LONG, wait: false, origin })
  expect(calls[0].model).toBe('claude-sonnet-5-5')
})

test('Leiste: An, Aus, Haiku, Sonnet und Version nebeneinander', async ($, on) => {
  const saved = setup(on)
  await start($)
  const ui = await mountBand($)
  expect(await ui.find({ key: 'po-on' })).toBeDefined()
  expect(await ui.find({ key: 'po-haiku' })).toBeDefined()
  expect(await ui.find({ key: 'po-version' })).toBeFalsy()
  await ui.press({ key: 'po-off' })
  expect(saved.get('settings')).toEqual({ enabled: false, model: 'haiku', sonnetVersion: 'claude-sonnet-5-5' })
  await ui.press({ key: 'po-off' })
  expect(saved.get('settings')).toEqual({ enabled: false, model: 'haiku', sonnetVersion: 'claude-sonnet-5-5' })
  await ui.press({ key: 'po-on' })
  await ui.press({ key: 'po-sonnet' })
  expect(saved.get('settings')).toEqual({ enabled: true, model: 'sonnet', sonnetVersion: 'claude-sonnet-5-5' })
  expect(await ui.find({ key: 'po-version' })).toBeDefined()
  await ui.select({ key: 'po-version', value: 'claude-sonnet-5' })
  expect(saved.get('settings')).toEqual({ enabled: true, model: 'sonnet', sonnetVersion: 'claude-sonnet-5' })
  await ui.press({ key: 'po-haiku' })
  expect(saved.get('settings')).toEqual({ enabled: true, model: 'haiku', sonnetVersion: 'claude-sonnet-5' })
  await ui.unmount()
})

test('Leiste: keine Emojis und keine Ausrufezeichen', async ($, on) => {
  setup(on)
  await start($)
  const ui = await mountBand($)
  expect(await ui.find({ text: /!|\p{Extended_Pictographic}/u })).toBeFalsy()
  await ui.unmount()
})

test('Vorschau zeigt den Prompt im Fenster, Senden schickt genau ihn', async ($, on) => {
  const calls: any[] = []
  const filled: string[] = []
  const BETTER = 'Mach den Shop-Code schneller und übersichtlicher.'
  setup(on, { calls, filled, draft: LONG, reply: { isAnswered: true, text: BETTER, usage } })
  await start($)
  const ui = await mountBand($)
  await ui.press({ key: 'po-preview' })
  expect(filled).toEqual([])
  expect(await ui.find({ key: 'po-preview-use' })).toBeDefined()
  expect(await ui.find({ text: /Shop-Code schneller/ })).toBeDefined()
  expect(calls).toHaveLength(1)
  const out = await $.prompt.submit({ text: LONG, wait: false, origin })
  expect(out.text).toBe(BETTER)
  expect(calls).toHaveLength(1)
  expect(await ui.find({ key: 'po-preview-use' })).toBeFalsy()
  await ui.unmount()
})

test('Vorschau übernehmen und schließen', async ($, on) => {
  const calls: any[] = []
  const filled: string[] = []
  const BETTER = 'Mach den Shop-Code schneller und übersichtlicher.'
  setup(on, { calls, filled, draft: LONG, reply: { isAnswered: true, text: BETTER, usage } })
  await start($)
  const ui = await mountBand($)
  await ui.press({ key: 'po-preview' })
  await ui.press({ key: 'po-preview-close' })
  expect(await ui.find({ key: 'po-preview-use' })).toBeFalsy()
  expect(filled).toEqual([])
  await ui.press({ key: 'po-preview' })
  await ui.press({ key: 'po-preview-use' })
  expect(filled).toEqual([BETTER])
  expect(await ui.find({ key: 'po-preview-use' })).toBeFalsy()
  const out = await $.prompt.submit({ text: BETTER, wait: false, origin })
  expect(out.text).toBe(BETTER)
  expect(calls).toHaveLength(2)
  await ui.unmount()
})

test('Vorschau zeigt auch, was verbessert wurde, gesendet wird nur der Prompt', async ($, on) => {
  const calls: any[] = []
  const BETTER = 'Erstelle eine Präsentation über Haie.'
  const reply = '<prompt>\n' + BETTER + '\n</prompt>\n<verbesserungen>\n- Ziel klarer formuliert\n</verbesserungen>'
  setup(on, { calls, draft: 'mach mir eine präsentation über haie', reply: { isAnswered: true, text: reply, usage } })
  await start($)
  const ui = await mountBand($)
  await ui.press({ key: 'po-preview' })
  expect(calls[0].prompt).toContain('<verbesserungen>')
  expect(await ui.find({ text: /Ziel klarer formuliert/ })).toBeDefined()
  const out = await $.prompt.submit({ text: 'mach mir eine präsentation über haie', wait: false, origin })
  expect(out.text).toBe(BETTER)
  await ui.unmount()
})
