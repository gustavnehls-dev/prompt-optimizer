# Prompt-Optimierer

**Schreibt deine Nachrichten an Claude vor dem Senden in einen klaren, gut gebauten Prompt um.**

Ein Plugin für Claude Code (Terminal, Code-Tab der Claude-Desktop-App, VS Code). Ist es an, nimmt ein günstiges Modell (Standard: Haiku, wahlweise Sonnet) jede normale Nachricht zusammen mit dem bisherigen Chatverlauf und macht daraus einen präzisen Prompt. Erst dann geht sie an Claude. Deine Idee bleibt dieselbe, sie wird nur klarer.

![Version](https://img.shields.io/badge/version-1.4.0-blue) ![Lizenz](https://img.shields.io/badge/lizenz-MIT-green) ![Claude Code](https://img.shields.io/badge/Claude%20Code-2.1.287%2B-orange)

## Beispiel

Du tippst:

> mach mir eine erklärung zu photosynthese für die schule

Claude bekommt (sinngemäß):

> Erkläre mir Photosynthese so, dass ich sie für die Schule verstehe.
> `<annahmen>` Mittelstufe, etwa eine Seite, mit einer kurzen Zusammenfassung am Ende. `</annahmen>`
> Nenne diese Annahmen am Anfang deiner Antwort kurz, damit ich sie korrigieren kann.

Unter deiner Nachricht steht als graue Zeile genau der Prompt, der gesendet wurde.

## Installieren

In Claude Code zwei Befehle nacheinander senden:

```
/plugin marketplace add gustavnehls-dev/prompt-optimizer
```
```
/plugin install prompt-optimizer@prompt-optimierer
```

Danach eine neue Sitzung starten oder `/reload-plugins` tippen. Weitere Wege (Terminal, geklonter Ordner, ZIP-Upload in der App): [INSTALL.md](INSTALL.md).

## Bedienen

Über dem Eingabefeld erscheint links eine kleine Leiste:

```
Optimierer  [An|Aus]  [Haiku|Sonnet]  [5.5]  Vorschau
```

- **An / Aus:** schaltet den Optimierer ein oder aus.
- **Haiku / Sonnet:** wählt das Modell, das umschreibt. Bei Sonnet erscheint daneben die Version (5.5, 5 oder 4.6).
- **Vorschau:** zeigt in einem kleinen Fenster, welcher Prompt aus deinem eingetippten Text wird, und darunter, was verbessert wurde. Schickst du danach ab, geht genau dieser Prompt raus. "Übernehmen" setzt ihn zum Bearbeiten ins Eingabefeld, "Schließen" blendet das Fenster aus.
- Alle Einstellungen bleiben gespeichert.

### Befehle

| Befehl | Wirkung |
| --- | --- |
| `/optimizer an` | Optimierer einschalten |
| `/optimizer aus` | Optimierer ausschalten |
| `/optimizer haiku` | Mit Haiku umschreiben (Standard) |
| `/optimizer sonnet` | Mit Sonnet umschreiben |
| `/optimizer sonnet 4.6` | Sonnet-Version wählen (5.5, 5 oder 4.6) |
| `/optimizer status` | Aktuelle Einstellungen zeigen |

**Eine Nachricht unverändert senden:** zwei Ausrufezeichen davor schreiben, zum Beispiel `!!genau so schicken`.

## So funktioniert es

1. **Absicht erkennen:** Was willst du erreichen? Der Chatverlauf hilft bei "das", "es" oder "wie vorhin".
2. **Lücken prüfen:**
   - Genug Input: nichts dazudichten, nur ordnen und präzisieren.
   - Wenig Input: höchstens drei naheliegende Annahmen (Zweck, Umfang, Zielgruppe, Format), die Claude am Anfang der Antwort nennt.
   - Echte Lücke: Claude soll zuerst gezielt nachfragen.
3. **Prompt bauen:** nur mit den Bausteinen, die wirklich helfen (Rolle, Kontext, Aufgabe, Vorgaben, Format). Code, Pfade, Namen und Zahlen bleiben wörtlich erhalten.

Nicht umgeschrieben werden Slash-Befehle, sehr kurze Nachrichten (unter 4 Wörtern wie "ja" oder "weiter") und Nachrichten, die nicht von dir kommen. Kommt vom Modell keine Antwort (Fehler oder 30 Sekunden Zeitlimit), geht dein Originaltext unverändert raus.

Die Anweisung für den Optimierer steht als `RULES` in [`hooks/register.js`](hooks/register.js).

## FAQ

**Kostet das extra?**
Das Umschreiben läuft über dein eigenes Claude-Abo bzw. deinen API-Key. Mit Haiku ist das pro Nachricht ein Bruchteil eines Cents.

**Geht das auch im normalen Claude-Chat auf claude.ai?**
Nein. Das Plugin läuft nur in Claude Code: Terminal, Code-Tab der Desktop-App und VS Code.

**Ändert der Optimierer meine Idee?**
Nein. Er erfindet keine Fakten, Namen, Zahlen oder Dateien und schreibt in deiner Sprache und aus deiner Sicht.

## Aufbau

```
.claude-plugin/
  plugin.json        Plugin-Beschreibung
  marketplace.json   macht das Repository zum installierbaren Marktplatz
hooks/
  hooks.json         lädt das Modul
  register.js        Leiste, Befehl, Umschreiben
tests/
  optimizer.test.ts  Tests
```

## Entwicklung

```
git clone https://github.com/gustavnehls-dev/prompt-optimizer.git
cd prompt-optimizer
claude plugin validate .
claude plugin test .
```

Änderungen stehen in [CHANGELOG.md](CHANGELOG.md).

## Lizenz

[MIT](LICENSE) © 2026 Prompt-Optimierer
