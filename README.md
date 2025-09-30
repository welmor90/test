# Plex Watchlist Checker

Eine kleine Node.js-Anwendung, die deine Plex-Watchlist abfragt und in einer modernen Oberfläche anzeigt, welche Titel bereits verfügbar sind und welche noch fehlen. Das Design orientiert sich an Apples Glas-Effekt und der Beispielansicht aus der Anfrage.

## Voraussetzungen

- Node.js (>=18)
- Ein gültiger `X-Plex-Token`

## Starten

Der Server kommt ohne zusätzliche Abhängigkeiten aus. Starte ihn einfach mit:

```bash
npm start
```

Standardmäßig lauscht die Anwendung auf Port `3000` und liefert sowohl das Frontend als auch die API aus. Im Browser erreichst du sie unter [http://localhost:3000](http://localhost:3000).

## Verwendung

1. Öffne die Anwendung im Browser.
2. Klicke rechts oben auf **Plex Token**, trage deinen Token ein und speichere ihn. Der Token wird nur lokal im Browser gespeichert.
3. Klicke anschließend auf **Watchlist prüfen**, um deine Daten von Plex abzurufen.
4. Die Ergebnisse werden in zwei Karten dargestellt:
   - **Verfügbar**: Titel, die laut Plex bereits gefunden wurden.
   - **Fehlend**: Titel, die noch nicht verfügbar sind.

## Konfiguration (optional)

Du kannst deinen Token auch in einer `.env`-Datei hinterlegen:

```env
PLEX_TOKEN=dein-token
PLEX_CLIENT_IDENTIFIER=deine-client-id
PORT=3000
```

Wenn ein Token im Backend hinterlegt ist, muss im Frontend kein Token gespeichert werden.

## Hinweise

- Die Verfügbarkeit wird anhand der Informationen in der Plex-Watchlist geschätzt. Falls Plex keine Details liefert, kann es zu Fehleinstufungen kommen.
- Für produktiven Einsatz empfiehlt sich die Absicherung des Servers (z. B. durch Authentifizierung oder den Betrieb im privaten Netzwerk).
