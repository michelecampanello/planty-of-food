# Planty of Food

Configurare MONGODB_URI e PORT in .env, quindi eseguire `npm ci` e `npm start`.
Le transazioni degli ordini richiedono un replica set MongoDB o un cluster sharded.

## Autenticazione

Gli endpoint hanno prefisso `/api/v1`. Usare HTTPS in produzione.

1. Inviare a `POST /auth/register` un JSON con nome (`firstName`) e cognome (`lastName`) obbligatori e non vuoti, `email` e `password` (da 15 caratteri a 256 unità UTF-16). Il nuovo account ha ruolo `customer`.
2. Inviare le stesse credenziali a `POST /auth/login` e leggere `data.token`. Il token scade dopo 24 ore. Un nuovo login invalida quello precedente.
3. Includere `Authorization: Bearer <token>` nelle richieste protette. `GET /auth/me` restituisce il profilo e `POST /auth/logout` revoca la sessione.

Chiunque può consultare i prodotti. Solo gli amministratori possono modificarli e visualizzare tutti gli ordini, inclusi quelli precedenti all’introduzione degli account.

### Diventare amministratore

1. Recupera il tuo ID con `GET /api/v1/auth/me` nel campo `data.id`.
2. Chi gestisce il server verifica l’identità del richiedente ed esegue `npm run invite-admin -- <id-utente>` nel progetto. Il comando stampa un codice riservato al singolo account, valido per 15 minuti. Un nuovo invito sostituisce il precedente.
3. Con la sessione del cliente invia `POST /api/v1/auth/become-admin` con header `Authorization: Bearer <token>` e corpo JSON `{"code":"<codice ricevuto>"}`. In Postman usa la variabile locale `adminCode`.
4. La risposta HTTP 200 contiene il profilo aggiornato. Il server revoca la sessione e consuma il codice. Ripeti il login per usare i privilegi di amministratore.

Un codice malformato restituisce 400, una sessione assente o scaduta 401 e un invito non valido per l’account 403.

## Ordini condivisi

Tutte le rotte richiedono il token Bearer. Il creatore e gli amministratori possono modificare ed eliminare solo gli ordini in stato `pending_payment`. Gli altri partecipanti possono leggere l'ordine, inclusi gli ID dei partecipanti e l'email del creatore.

| Metodo | Percorso | Risultato |
| --- | --- | --- |
| POST | /api/v1/orders | Crea e riserva le scorte (201) |
| GET | /api/v1/orders | Elenca gli ordini accessibili (200) |
| GET | /api/v1/orders/:id | Restituisce il dettaglio (200) |
| PATCH | /api/v1/orders/:id | Aggiorna i campi inviati (200) |
| DELETE | /api/v1/orders/:id | Elimina definitivamente e ripristina le scorte dei prodotti ancora in catalogo (204) |

Esempio per POST e PATCH, con ID da sostituire con quelli presenti nel database.

```json
{
  "items": [
    { "productId": "prod-12345678", "quantity": 2 },
    { "productId": "prod-abcdef12", "quantity": 1 }
  ],
  "userIds": ["507f1f77bcf86cd799439011"],
  "deliverySlot": "18-20"
}
```

POST richiede solo `items`. Il server ricava `userId` e `customerEmail` dalla sessione, include automaticamente il creatore in `userIds` e rimuove i duplicati. Ogni partecipante può recuperare il proprio ID da `GET /api/v1/auth/me`.

PATCH sostituisce per intero gli elenchi inviati. Con `{"userIds":[]}` resta solo il creatore. Inviando `items` si ricalcolano i totali ai prezzi correnti e si aggiorna la disponibilità nella stessa transazione. Per azzerare la fascia di consegna inviare `deliverySlot` a null.

Un ordine assente o non accessibile, un prodotto o un utente inesistente restituiscono 404. Scorte insufficienti o stato incompatibile restituiscono 409.

Importare `Planty-of-Food.postman_collection.json` in Postman e impostare email e password di un account esistente. La variabile `userIds` accetta un array JSON di ID. Usare un database di prova. Le richieste nella cartella Cancellazioni definitive eliminano l’ordine e il prodotto di prova. Le operazioni di scrittura sul catalogo richiedono un amministratore.

Eseguire `npm test` per i test HTTP con persistenza simulata.

## Validazione delle richieste

Quando i dati non rispettano gli schemi, l'API risponde con HTTP 400 e un elenco `fields`. Gli indici degli array partono da zero. Per esempio, `items.1.quantity` indica la quantità del secondo articolo.

- Prezzi in centesimi, quantità e durata in giorni richiedono numeri interi positivi. Lo stock iniziale può essere zero. Per modificarlo usare `PATCH /api/v1/products/:id/stock` con un `delta` intero.
- Gli ID prodotto ammettono lettere ASCII, cifre, trattini e trattini bassi.
- I filtri ammessi sono `category`, `cert`, `storage` e `allergenFree`. Separare gli allergeni con virgole.
- Prodotti, filtri e singoli articoli rifiutano i campi sconosciuti. Registrazione, login e corpo principale degli ordini ignorano i campi extra.

## Slug dei prodotti

Alla creazione il server genera uno slug univoco dal nome. Per esempio, “Caffè d’orzo” diventa `caffe-d-orzo`. I duplicati ricevono suffissi progressivi come `-2` e `-3`. Lo slug rimane invariato anche in caso di rinomina. Al primo avvio dopo l'aggiornamento il server assegna gli slug mancanti ai prodotti esistenti prima di accettare richieste.

Il catalogo restituisce il campo `slug`. Per leggere un prodotto usa `GET /api/v1/products/slug/caffe-d-orzo` oppure il percorso esistente con ID. Ordini, modifiche e cancellazioni continuano a usare gli ID. In Postman esegui “Elenco prodotti” e poi “Dettaglio prodotto per slug”.
