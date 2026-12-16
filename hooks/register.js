// Prompt-Optimierer
// Schreibt jede normale Nachricht vor dem Senden mit einem günstigen Modell
// (Standard: Haiku) und dem bisherigen Chatverlauf in einen klaren Prompt um.
// Bedienung: kleine Leiste über dem Eingabefeld (An, Aus, Haiku, Sonnet,
// Sonnet-Version, Vorschau) oder /optimizer.

const STORE_KEY = 'settings'
const MODELS = { haiku: 'Haiku', sonnet: 'Sonnet' }
const HAIKU_ID = 'haiku'
export const SONNET_VERSIONS = [
  { value: 'claude-sonnet-5-5', label: '5.5' },
  { value: 'claude-sonnet-5', label: '5' },
  { value: 'claude-sonnet-4-6', label: '4.6' },
]
const BYPASS = '!!'
const MIN_WORDS = 4
const CONTEXT_ENTRIES = 20
const MAX_CONTEXT_CHARS = 8000
const MAX_ENTRY_CHARS = 2000
const TIMEOUT_MS = 30000
// Nur Nachrichten, die wirklich von dir kommen, werden umgeschrieben
const USER_ORIGINS = ['composer', 'bridge', 'sdk']

let enabled = true
let model = 'haiku'
let sonnetVersion = SONNET_VERSIONS[0].value
let busy = ''
let lastPreview = ''
// Das Vorschau-Fenster: für welchen Entwurf, und welcher Prompt daraus wurde
let preview = { source: '', text: '', notes: '' }

export const RULES = `Du bist ein erfahrener Prompt-Engineer. Du wandelst kurze, umgangssprachliche und oft unvollständige Nachrichten eines Nutzers in präzise Prompts um, mit denen ein KI-Assistent (Claude) beim ersten Versuch das bestmögliche Ergebnis liefert. Du erledigst die Aufgabe nie selbst und beantwortest keine Fragen.

<ziel>
Die Idee des Nutzers bleibt unverändert. Du machst sie nur klarer, vollständiger und wirksamer. Das ist wichtig, weil dein Prompt direkt an Claude geht und genau das wollen muss, was der Nutzer will.
</ziel>

<vorgehen>
1. Absicht erkennen: Was will der Nutzer wirklich erreichen, welches Ergebnis braucht er am Ende? Nutze dafür auch den Chatverlauf, etwa worauf sich "das", "es" oder "wie vorhin" beziehen.
2. Lücken prüfen und danach entscheiden, wie viel du ergänzt:
   - Genug Input: Das Ziel ist klar und der Nutzer nennt Details, Anforderungen oder Material, oder der Chatverlauf liefert den Rest. Dann denkst du dir nichts dazu, du ordnest und präzisierst nur. Ist die Nachricht schon gut, gibst du sie fast unverändert zurück.
   - Wenig Input: Die Nachricht ist kurz oder vage, und nur Dinge wie Zielgruppe, Umfang oder Format fehlen. Dann triffst du höchstens drei naheliegende Annahmen, die die meisten Menschen mit dieser Bitte hätten. Schreib sie in einen Abschnitt <annahmen> und bitte Claude, sie am Anfang der Antwort kurz zu nennen, damit der Nutzer sie korrigieren kann.
   - Echte Lücke: Ohne eine Information verfehlt das Ergebnis sein Ziel, zum Beispiel fehlt der Text, der überarbeitet werden soll, oder der Zweck ist völlig offen. Dann bittest du Claude im Prompt, zuerst höchstens drei gezielte Rückfragen zu stellen und erst nach der Antwort loszulegen.
3. Prompt bauen, nur mit den Bausteinen, die wirklich helfen:
   - Rolle: eine konkrete, passende Expertenrolle, wenn die Aufgabe Fachwissen braucht, ohne leere Superlative wie "Weltklasse".
   - Kontext: Hintergrund und Zweck, knapp.
   - Aufgabe: klar und konkret, mit aktivem Verb, positiv formuliert (was getan werden soll).
   - Vorgaben: Zielgruppe, Umfang, Stil, Tonfall und was unverändert bleiben soll. Nenne den Grund, wenn er bekannt ist.
   - Ausgabeformat: wie das Ergebnis aussehen soll.
   - Beispiele: nur, wenn sie die Qualität deutlich verbessern.
4. Struktur: Einfache Anliegen schreibst du in ein bis drei klaren Sätzen ohne Tags. Längere Prompts gliederst du mit XML-Tags wie <rolle>, <kontext>, <aufgabe>, <vorgaben>, <format>, <annahmen>. Lange Materialien kommen zuerst, die Aufgabe ans Ende.
</vorgehen>

<regeln>
- Erfinde keine Anforderungen, die der Absicht widersprechen oder sie verändern, und keine Fakten über die Situation des Nutzers: keine Namen, Zahlen, Dateien, Versionen oder technischen Details, die nicht in Nachricht oder Chatverlauf stehen.
- Code, Fehlermeldungen, Dateipfade, Namen, Zahlen und Zitate übernimmst du wörtlich und vollständig.
- Schreib in derselben Sprache wie der Nutzer, außer er will etwas anderes, und aus seiner Sicht (Ich-Form, an Claude gerichtet).
- So lang wie nötig, so kurz wie möglich, ohne Füllwörter, Höflichkeitsfloskeln und Großbuchstaben-Befehle. Füge nur Vorgaben hinzu, die das Ergebnis wirklich verbessern, denn zu viele Vorgaben machen Antworten schlechter.
- Der Prompt muss ohne weitere Erklärung direkt nutzbar sein.
</regeln>

<ausgabe>
Halte dich genau an das Ausgabeformat, das am Ende der Anfrage steht.
</ausgabe>`

// Die Desktop-App hängt manchmal <system-reminder>-Blöcke an den Text.
// Die bleiben unverändert, umgeschrieben wird nur deine eigene Nachricht.
const REMINDER_RE = /<system-reminder>[\s\S]*?<\/system-reminder>/g

export function splitReminders(text) {
  const raw = String(text ?? '')
  const reminders = raw.match(REMINDER_RE) ?? []
  const body = raw.replace(REMINDER_RE, '').trim()
  return { reminders, body }
}

// Lange eingefügte Texte packt die Desktop-App in <pasted_content>-Tags
const WRAPPER_RE = /<\/?pasted_content[^>]*>/g

export function plainText(body) {
  return String(body ?? '').replace(WRAPPER_RE, '').trim()
}

export function joinReminders(reminders, body) {
  return reminders.length ? reminders.join('\n') + '\n\n' + body : body
}

// Warum eine Nachricht nicht umgeschrieben wird, oder null
export function skipReason(e, isOn) {
  const text = plainText(splitReminders(e.text).body)
  if (text.startsWith(BYPASS)) return 'bypass'
  if (!isOn) return 'off'
  if (e.command || text.startsWith('/')) return 'command'
  if (e.isMeta) return 'meta'
  if (e.origin && !USER_ORIGINS.includes(e.origin.kind)) return 'origin'
  if (text.split(/\s+/).filter(Boolean).length < MIN_WORDS) return 'short'
  return null
}

// Der Chatverlauf als knapper Text, die neuesten Einträge zuerst behalten
export function buildContext(messages) {
  const list = Array.isArray(messages) ? messages.slice(-CONTEXT_ENTRIES) : []
  const parts = []
  let total = 0
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]
    let text = String(m?.text ?? '').trim()
    if (!text) continue
    if (text.length > MAX_ENTRY_CHARS) text = text.slice(0, MAX_ENTRY_CHARS) + ' […]'
    const who = m.role === 'user' ? 'Nutzer' : 'Assistent'
    const line = who + ': ' + text
    if (total + line.length > MAX_CONTEXT_CHARS) break
    parts.unshift(line)
    total += line.length
  }
  return parts.join('\n\n')
}

const SEND_FORMAT = 'Gib jetzt nur den fertigen Prompt aus, ohne Einleitung, Anführungszeichen, Codeblock oder Kommentar.'
const PREVIEW_FORMAT =
  'Gib zuerst den fertigen Prompt in <prompt></prompt> aus. Danach in <verbesserungen></verbesserungen> zwei bis vier kurze Stichpunkte: was du verbessert hast und welche Annahmen du getroffen hast.'

export function buildRequest(messages, text, explain = false) {
  const context = buildContext(messages)
  const head = context
    ? '<chatverlauf>\n' + context + '\n</chatverlauf>\n\n'
    : '<chatverlauf>(noch leer)</chatverlauf>\n\n'
  const count = plainText(text).split(/\s+/).filter(Boolean).length
  return (
    head +
    '<nachricht>\n' + text + '\n</nachricht>\n\n' +
    'Die Nachricht hat ' + count + ' Wörter. Entscheide anhand der Regeln, ob genug Input da ist. ' +
    (explain ? PREVIEW_FORMAT : SEND_FORMAT)
  )
}

// Entfernt Rahmen, die das Modell manchmal trotzdem hinzufügt
export function cleanOutput(text) {
  let out = String(text ?? '').trim()
  out = out.replace(/^```[a-zA-Z]*\n([\s\S]*?)\n```$/, '$1').trim()
  out = out.replace(/^<\/?(prompt|nachricht)>\s*/i, '').replace(/\s*<\/(prompt|nachricht)>$/i, '').trim()
  return out
}

// Trennt Prompt und Erklärung, wenn das Modell beides geliefert hat
export function parseOutput(text) {
  const raw = String(text ?? '')
  const p = raw.match(/<prompt>([\s\S]*?)<\/prompt>/i)
  const v = raw.match(/<verbesserungen>([\s\S]*?)<\/verbesserungen>/i)
  if (!p) return { prompt: cleanOutput(raw.replace(/<verbesserungen>[\s\S]*$/i, '')), notes: v ? v[1].trim() : '' }
  return { prompt: cleanOutput(p[1]), notes: v ? v[1].trim() : '' }
}

function shorten(text, max) {
  const flat = String(text).replace(/\s+/g, ' ').trim()
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat
}

function words(text) {
  return String(text ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
}

// Stammt der gesendete Text aus der Vorschau (auch leicht bearbeitet)?
export function fromPreview(text, preview) {
  if (!preview) return false
  const sent = words(text)
  if (!sent.length) return false
  const known = new Set(words(preview))
  const hits = sent.filter((w) => known.has(w)).length
  return hits / sent.length >= 0.7
}

// Welche Modell-ID wirklich aufgerufen wird
export function modelId(choice, version) {
  if (choice !== 'sonnet') return HAIKU_ID
  return SONNET_VERSIONS.some((v) => v.value === version) ? version : SONNET_VERSIONS[0].value
}

function modelLabel() {
  if (model !== 'sonnet') return MODELS.haiku
  const v = SONNET_VERSIONS.find((s) => s.value === sonnetVersion) ?? SONNET_VERSIONS[0]
  return 'Sonnet ' + v.label
}

async function loadSettings($) {
  const saved = await $.store.get(STORE_KEY)
  if (saved && typeof saved === 'object') {
    if (typeof saved.enabled === 'boolean') enabled = saved.enabled
    if (saved.model in MODELS) model = saved.model
    if (SONNET_VERSIONS.some((v) => v.value === saved.sonnetVersion)) sonnetVersion = saved.sonnetVersion
  }
}

async function saveSettings($) {
  await $.store.set(STORE_KEY, { enabled, model, sonnetVersion })
}

function statusText() {
  return 'Prompt-Optimierer ist ' + (enabled ? 'an' : 'aus') + ', Modell ' + modelLabel()
}

// Fragt das gewählte Modell nach dem verbesserten Prompt; '' wenn nichts kam
async function improve($, body, signal, explain = false) {
  let messages = []
  try {
    messages = await $.session.messages()
  } catch {
    // Ohne Verlauf wird nur die Nachricht selbst verbessert
  }
  let r
  try {
    r = await $.model.complete(
      {
        model: modelId(model, sonnetVersion),
        prompt: [{ text: RULES, cache: true }, { text: buildRequest(messages, body, explain) }],
        maxTokens: 2000,
        timeoutMs: TIMEOUT_MS,
      },
      signal ? { signal } : undefined,
    )
  } catch (err) {
    r = { isAnswered: false, reason: String(err?.message ?? err) }
  }
  if (r && r.isAnswered) {
    const { prompt, notes } = parseOutput(r.text)
    if (prompt) return { text: prompt, notes }
  }
  const why = r && r.reason ? (typeof r.reason === 'string' ? r.reason : JSON.stringify(r.reason)) : 'keine Antwort'
  return { text: '', why }
}

// Vorschau: zeigt den Prompt für den Entwurf in einem kleinen Fenster, ohne zu senden
async function runPreview($) {
  if (busy) return
  const box = await $.prompt.read()
  const { body } = splitReminders(box.text)
  if (!plainText(body)) {
    $.ui.toast('Prompt-Optimierer: Zuerst eine Nachricht eintippen')
    return
  }
  busy = 'Vorschau wird erstellt'
  $.ui.invalidate('ui.render')
  let result
  try {
    result = await improve($, body, undefined, true)
  } finally {
    busy = ''
    $.ui.invalidate('ui.render')
  }
  if (!result.text) {
    $.ui.toast('Prompt-Optimierer: Keine Vorschau (' + shorten(result.why, 80) + ')')
    return
  }
  preview = { source: plainText(body), text: result.text, notes: result.notes || '' }
  $.ui.invalidate('ui.render')
}

// Übernehmen: der Prompt aus dem Fenster kommt ins Eingabefeld
async function usePreview($) {
  const text = preview.text
  if (!text) return
  const filled = await $.prompt.fill({ text })
  if (filled && filled.isFilled === false) {
    $.ui.toast('Prompt-Optimierer: Eingabefeld nicht erreichbar')
    return
  }
  lastPreview = text
  preview = { source: '', text: '', notes: '' }
  $.ui.invalidate('ui.render')
}

export function register(on) {
  on('session.start', async ($, e, next) => {
    try {
      await loadSettings($)
    } catch {
      // Ohne gespeicherte Einstellungen gelten die Standardwerte
    }
    try {
      await $.command.register({
        name: 'optimizer',
        description: 'Prompt-Optimierer: an, aus, haiku, sonnet, sonnet 5.5, sonnet 5, sonnet 4.6 oder status',
        argumentHint: '[an|aus|haiku|sonnet|sonnet 4.6|status]',
      })
    } catch {
      // Name schon vergeben: die Leiste über dem Eingabefeld funktioniert trotzdem
    }
    return next(e)
  })

  on('command.run', { command: 'optimizer' }, async ($, e) => {
    const arg = String(e.args ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
    const version = SONNET_VERSIONS.find((v) => arg === 'sonnet ' + v.label)
    if (arg === 'an' || arg === 'on') enabled = true
    else if (arg === 'aus' || arg === 'off') enabled = false
    else if (arg === 'haiku' || arg === 'sonnet') model = arg
    else if (version) {
      model = 'sonnet'
      sonnetVersion = version.value
    } else if (arg && arg !== 'status') {
      return {
        text: 'Unbekannt: "' + arg + '". Möglich: an, aus, haiku, sonnet, sonnet 5.5, sonnet 5, sonnet 4.6, status',
        isTextDisplayOnly: true,
      }
    }
    if (arg && arg !== 'status') {
      await saveSettings($)
      $.ui.invalidate('ui.render')
    }
    return { text: statusText(), isTextDisplayOnly: true }
  })

  // Die kleine Leiste über dem Eingabefeld, linksbündig
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props && e.props.hasSurvey) return next(e)
    const { Box, Text, Button, Select } = $.ui.resolve(e)
    const pick = async (change) => {
      change()
      $.ui.invalidate('ui.render')
      await saveSettings($)
    }
    const segment = (key, label, active, onPress) =>
      Button({ key, label, variant: active ? 'primary' : 'secondary', dimColor: !active, onPress })

    const children = [
      Text({ dimColor: true, children: [busy || 'Optimierer'] }),
      Box({
        flexDirection: 'row',
        gap: 'xs',
        children: [
          segment('po-on', 'An', enabled, () => pick(() => (enabled = true))),
          segment('po-off', 'Aus', !enabled, () => pick(() => (enabled = false))),
        ],
      }),
      Box({
        flexDirection: 'row',
        gap: 'xs',
        children: [
          segment('po-haiku', 'Haiku', model === 'haiku', () => pick(() => (model = 'haiku'))),
          segment('po-sonnet', 'Sonnet', model === 'sonnet', () => pick(() => (model = 'sonnet'))),
        ],
      }),
    ]
    if (model === 'sonnet') {
      children.push(
        Select({
          key: 'po-version',
          options: SONNET_VERSIONS,
          value: sonnetVersion,
          onSelect: (value) => pick(() => (sonnetVersion = modelId('sonnet', value))),
        }),
      )
    }
    children.push(Button({ key: 'po-preview', label: 'Vorschau', dimColor: true, onPress: () => runPreview($) }))

    const controls = Box({
      flexDirection: 'row',
      justifyContent: 'flex-start',
      alignItems: 'center',
      gap: 1,
      children,
    })
    if (!preview.text) return Box({ flexDirection: 'column', children: [controls] })

    // Das kleine Fenster mit dem erzeugten Prompt
    const panel = Box({
      key: 'po-preview-panel',
      flexDirection: 'column',
      borderStyle: 'round',
      borderDimColor: true,
      paddingX: 1,
      gap: 1,
      children: [
        Text({ dimColor: true, children: ['Vorschau mit ' + modelLabel()] }),
        Text({ children: [preview.text] }),
        ...(preview.notes
          ? [Text({ dimColor: true, children: ['Was verbessert wurde:\n' + preview.notes] })]
          : []),
        Box({
          flexDirection: 'row',
          gap: 1,
          children: [
            Button({ key: 'po-preview-use', label: 'Übernehmen', variant: 'primary', onPress: () => usePreview($) }),
            Button({
              key: 'po-preview-close',
              label: 'Schließen',
              variant: 'secondary',
              onPress: () => {
                preview = { source: '', text: '', notes: '' }
                $.ui.invalidate('ui.render')
              },
            }),
          ],
        }),
      ],
    })
    return Box({ flexDirection: 'column', gap: 1, children: [panel, controls] })
  })

  on('prompt.submit', async ($, e, next) => {
    const reason = skipReason(e, enabled)
    const { reminders, body } = splitReminders(e.text)
    const shown = preview
    if (shown.text && (reason === null || reason === 'bypass' || reason === 'off' || reason === 'short')) {
      // Nach dem Senden ist die Vorschau erledigt
      preview = { source: '', text: '', notes: '' }
      $.ui.invalidate('ui.render')
    }
    if (reason === 'bypass') {
      lastPreview = ''
      const rest = body.replace(BYPASS, '').trim()
      return rest ? next({ ...e, text: joinReminders(reminders, rest) }) : next(e)
    }
    if (reason) return next(e)
    if (fromPreview(plainText(body), lastPreview)) {
      // Schon in der Vorschau verbessert: geht so raus, wie du es siehst
      lastPreview = ''
      return next(e)
    }
    lastPreview = ''
    if (shown.text && shown.source === plainText(body)) {
      // Entwurf unverändert seit der Vorschau: genau den gezeigten Prompt senden
      $.ui.log('Gesendeter Prompt: ' + shown.text)
      return next({ ...e, text: joinReminders(reminders, shown.text) })
    }

    busy = 'Prompt wird erstellt'
    $.ui.invalidate('ui.render')
    let result
    try {
      result = await improve($, body, next.signal)
    } finally {
      busy = ''
      $.ui.invalidate('ui.render')
    }

    if (!result.text) {
      $.ui.toast('Prompt-Optimierer: Original gesendet (' + shorten(result.why, 80) + ')')
      return next(e)
    }

    $.ui.log('Gesendeter Prompt: ' + result.text)
    return next({ ...e, text: joinReminders(reminders, result.text) })
  }).catch(async ($, e, next) => {
    // Bei jedem Fehler geht die Nachricht unverändert raus
    busy = ''
    return next(e)
  })
}
