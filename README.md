# Planty of Food

Configurare MONGODB_URI e PORT in .env, quindi eseguire `npm ci` e `npm start`.
Le transazioni degli ordini richiedono un replica set MongoDB o un cluster sharded.

## Deploy su Vercel

1. Importa il repository dalla radice con il preset Express e lascia invariate le impostazioni di build e output. [Vercel rileva Express](https://vercel.com/docs/frameworks/backend/express) in `src/app.js`.
2. Nelle Environment Variables imposta `MONGODB_URI` con il nome del database nella URI. Usa database separati per Production e Preview. Verifica che il cluster accetti connessioni dalla rete del deployment e che l’utente possa creare indici e aggiornare i prodotti. Alla prima richiesta di ogni istanza l’app inizializza gli indici e genera gli slug mancanti. `PORT` serve solo in locale.
3. Esegui il deploy e verifica che `GET /health` restituisca 200 e `GET /api/v1/products` legga il catalogo. Dopo una modifica alle variabili esegui un nuovo deploy.

Per gli upload considera il [limite di Vercel Functions](https://vercel.com/docs/functions/limitations) di 4,5 MB per l’intera richiesta, inclusi campi e intestazioni multipart. Vercel può rispondere con 413 prima che intervenga il limite locale di 5 MiB per file.

## Autenticazione

Gli endpoint hanno prefisso `/api/v1`. Usare HTTPS in produzione.

1. Inviare a `POST /users` un JSON con nome (`firstName`) e cognome (`lastName`) obbligatori e non vuoti, `email` e `password` (da 15 caratteri a 256 unità UTF-16). Il nuovo account ha ruolo `customer`.
2. Inviare le stesse credenziali a `POST /sessions` e leggere `data.token` nella risposta 201. Il token scade dopo 24 ore. Un nuovo login invalida quello precedente.
3. Includere `Authorization: Bearer <token>` nelle richieste protette. `GET /users/me` restituisce il profilo e `DELETE /sessions/current` revoca la sessione.

Chiunque può consultare i prodotti. Solo gli amministratori possono modificarli e visualizzare tutti gli ordini, inclusi quelli precedenti all’introduzione degli account.

### Diventare amministratore

1. Recupera il tuo ID con `GET /api/v1/users/me` nel campo `data.id`.
2. Chi gestisce il server verifica l’identità del richiedente ed esegue `npm run invite-admin -- <id-utente>` nel progetto. Il comando stampa un codice riservato al singolo account, valido per 15 minuti. Un nuovo invito sostituisce il precedente.
3. Con la sessione del cliente invia `PATCH /api/v1/users/me/role` con header `Authorization: Bearer <token>` e corpo JSON `{"code":"<codice ricevuto>"}`. In Postman usa la variabile locale `adminCode`.
4. La risposta HTTP 200 contiene il profilo aggiornato. Il server revoca la sessione e consuma il codice. Ripeti il login per usare i privilegi di amministratore.

Un codice malformato restituisce 400, una sessione assente o scaduta 401 e un invito non valido per l’account 403.

## Prodotti e anagrafiche

Le risorse `/products` e `/users` usano gli stessi metodi sotto `/api/v1`. Le precedenti rotte `/auth/*` sono state sostituite dalle risorse utenti e sessioni descritte sopra.

| Metodo | Percorso | Risposta |
| --- | --- | --- |
| POST | /products oppure /users | 201 con Location |
| GET | /products oppure /users | 200 con elenco |
| GET | /products/:id oppure /users/:id | 200 con dettaglio |
| PATCH | /products/:id oppure /users/:id | 200 con risorsa aggiornata |
| DELETE | /products/:id oppure /users/:id | 204 senza corpo |

### Paginazione dei prodotti

`GET /api/v1/products?category=Snack&page=2&limit=10` restituisce la seconda pagina degli snack, dal più recente al meno recente. A parità di data l’ID è in ordine decrescente. Senza parametri si ottengono i primi 20 prodotti. `page` parte da 1 e `limit` accetta da 1 a 100 prodotti. Valori non validi o ripetuti restituiscono 400.

La risposta contiene l’elenco `data`, il numero di prodotti nella pagina `count`, i parametri `page` e `limit`, il totale dei prodotti filtrati `total` e il numero di pagine `totalPages`. Oltre l’ultima pagina si ottiene 200 con `data: []` e `count: 0`.

### Gestione dei prodotti e degli utenti

Un amministratore può creare un prodotto con `{"name":"Tofu"}`. Per venderlo occorrono anche un prezzo positivo in `priceCents` e scorte sufficienti in `stock`. Si possono impostare entrambi alla creazione.

Un amministratore può inserire una semplice anagrafica con `{"firstName":"Anna","lastName":"Rossi","email":"anna@example.org"}` senza abilitare il login. Solo gli amministratori possono elencare tutti gli utenti o gestire profili altrui. Per il proprio profilo si può usare anche `/users/me`. PATCH accetta uno o più dei tre campi anagrafici. Email duplicata restituisce 409. La cancellazione rimuove anche la sessione, mentre gli ordini conservano gli ID e l'email storica.

## Ordini condivisi

Tutte le rotte richiedono il token Bearer. Il creatore e gli amministratori possono modificare ed eliminare solo gli ordini in stato `pending_payment`. Gli altri partecipanti possono leggere l'ordine, inclusi gli ID dei partecipanti e l'email del creatore.

| Metodo | Percorso | Risultato |
| --- | --- | --- |
| POST | /api/v1/orders | Crea e riserva le scorte (201) |
| GET | /api/v1/orders | Elenca gli ordini accessibili (200) |
| GET | /api/v1/orders/:id | Restituisce il dettaglio (200) |
| PATCH | /api/v1/orders/:id | Aggiorna i campi inviati (200) |
| DELETE | /api/v1/orders/:id | Elimina definitivamente e ripristina le scorte dei prodotti ancora in catalogo (204) |

Per filtrare gli ordini usare `GET /api/v1/orders?date=2026-12-26&productId=prod-12345678`. Entrambi i parametri sono facoltativi. La data di creazione è un giorno UTC in formato YYYY-MM-DD. Il prodotto deve comparire in almeno una riga. I filtri si combinano con i permessi di lettura. Nessuna corrispondenza restituisce 200 con elenco vuoto.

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

POST richiede solo `items`. Il server ricava `userId` e `customerEmail` dalla sessione, include automaticamente il creatore in `userIds` e rimuove i duplicati. Ogni partecipante può recuperare il proprio ID da `GET /api/v1/users/me`.

PATCH sostituisce per intero gli elenchi inviati. Con `{"userIds":[]}` resta solo il creatore. Inviando `items` si ricalcolano i totali ai prezzi correnti e si aggiorna la disponibilità nella stessa transazione. Per azzerare la fascia di consegna inviare `deliverySlot` a null.

Un ordine assente o non accessibile, un prodotto o un utente inesistente restituiscono 404. Scorte insufficienti o stato incompatibile restituiscono 409.

Importare `Planty-of-Food.postman_collection.json` in Postman e impostare email e password di un account esistente. La variabile `userIds` accetta un array JSON di ID. Usare un database di prova. Le richieste nella cartella Cancellazioni definitive eliminano l’ordine e il prodotto di prova. Le operazioni di scrittura sul catalogo richiedono un amministratore.

## Test automatici

- `npm test` esegue la suite con il test runner di Node.js.
- `npm run test:coverage` mostra la copertura di righe, rami e funzioni dei moduli caricati in `src`.

I test HTTP avviano Express su porte locali temporanee e usano le rotte dell'applicazione. Multer e Sharp processano immagini generate durante i test. Le operazioni MongoDB sono simulate. Non servono credenziali o un database attivo. Il report esclude l'avvio del processo in `scripts/start.js`. La suite non verifica l'esecuzione delle transazioni su un replica set reale.

## Validazione delle richieste

Quando i dati non rispettano gli schemi, l'API risponde con HTTP 400 e un elenco `fields`. Gli indici degli array partono da zero. Per esempio, `items.1.quantity` indica la quantità del secondo articolo.

- Prezzi in centesimi, quantità e durata in giorni richiedono numeri interi positivi. Lo stock iniziale può essere zero. Per modificarlo usare `PATCH /api/v1/products/:id/stock` con un `delta` intero.
- Gli ID prodotto ammettono lettere ASCII, cifre, trattini e trattini bassi.
- I filtri del catalogo ammessi sono `category`, `cert`, `storage` e `allergenFree`. Separare gli allergeni con virgole.
- Prodotti, filtri e singoli articoli rifiutano i campi sconosciuti. Registrazione, login e corpo principale degli ordini ignorano i campi extra.

## Slug dei prodotti

Alla creazione il server genera uno slug univoco dal nome. Per esempio, “Caffè d’orzo” diventa `caffe-d-orzo`. I duplicati ricevono suffissi progressivi come `-2` e `-3`. Lo slug rimane invariato anche in caso di rinomina. Al primo avvio dopo l'aggiornamento il server assegna gli slug mancanti ai prodotti esistenti prima di accettare richieste.

Il catalogo restituisce il campo `slug`. Per leggere un prodotto usa `GET /api/v1/products/slug/caffe-d-orzo` oppure il percorso esistente con ID. Ordini, modifiche e cancellazioni continuano a usare gli ID. In Postman esegui “Elenco prodotti” e poi “Dettaglio prodotto per slug”.

## Immagini dei prodotti

Gli amministratori possono allegare una sola immagine con il campo file `image` in `multipart/form-data`. Le richieste JSON continuano a funzionare. Per sostituire la foto basta inviare il file con PATCH. Se lo si omette, la foto rimane invariata.

```bash
curl -H "Authorization: Bearer $TOKEN" -F 'name=Tofu' -F 'priceCents=320' -F 'stock=10' \
  -F 'image=@tofu.png' http://localhost:3000/api/v1/products

curl -X PATCH -H "Authorization: Bearer $TOKEN" -F 'image=@foto.jpg' \
  "http://localhost:3000/api/v1/products/$PRODUCT_ID"
```

In Postman scegliere Body → form-data e impostare il tipo File per `image`. Inviare array e oggetti come testo JSON, per esempio `["soia"]` per `allergens`.

Multer limita il file a 5 MiB (413). Sharp accetta JPEG, PNG e WebP fino a 20 megapixel (415 per immagini non valide), orienta la foto e la converte in WebP con lato massimo di 1600 px. MongoDB conserva i dati nel prodotto. Il campo `imageUrl` è null in assenza di foto, altrimenti contiene il percorso pubblico `GET /api/v1/products/:id/image` (200 oppure 404). Eliminando il prodotto si elimina anche la foto.
