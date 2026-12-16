# Installation

**Funktioniert in:** Claude Code (Code-Tab der Claude-Desktop-App, Terminal, VS Code), Version 2.1.287 oder neuer.
**Funktioniert nicht in:** dem normalen Claude-Chat auf claude.ai oder im Chat-Tab der App.

## Weg 1: direkt von GitHub (empfohlen)

In Claude Code zwei Nachrichten nacheinander senden:

```
/plugin marketplace add gustavnehls-dev/prompt-optimizer
```
```
/plugin install prompt-optimizer@prompt-optimierer
```

Oder im Terminal:

```
claude plugin marketplace add gustavnehls-dev/prompt-optimizer
claude plugin install prompt-optimizer@prompt-optimierer
```

Solange das Repository privat ist, braucht Claude Code Zugriff auf deinen GitHub-Account (zum Beispiel über `gh auth login` oder ein eingerichtetes Git).

## Weg 2: aus einem geklonten Ordner

```
git clone https://github.com/gustavnehls-dev/prompt-optimizer.git
claude plugin marketplace add ./prompt-optimizer
claude plugin install prompt-optimizer@prompt-optimierer
```

Den Ordner danach nicht löschen oder verschieben, Claude lädt das Plugin von dort.

## Weg 3: als ZIP in der Claude-App

1. Auf GitHub "Code" und dann "Download ZIP" wählen.
2. In der Claude-App links auf "Plugins", dann "Hinzufügen" und "Plugin hochladen".
3. Die ZIP-Datei auswählen.

## Danach

Eine neue Claude-Code-Sitzung starten oder `/reload-plugins` tippen. Über dem Eingabefeld erscheint links die Leiste `Optimierer  [An|Aus]  [Haiku|Sonnet]  [5.5]  Vorschau`. Wie sie funktioniert, steht in der [README](README.md#bedienen).

## Aktualisieren

```
claude plugin marketplace update prompt-optimierer
```

## Entfernen

```
claude plugin uninstall prompt-optimizer@prompt-optimierer
claude plugin marketplace remove prompt-optimierer
```
