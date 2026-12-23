# Planty of Food

Configurare MONGODB_URI e PORT in .env, quindi eseguire `npm ci` e `npm start`.
Le transazioni degli ordini richiedono un replica set MongoDB o un cluster sharded.

## Autenticazione

Gli endpoint hanno prefisso `/api/v1`. Usare HTTPS in produzione.

1. Inviare a `POST /auth/register` un JSON con `email` e `password` (da 15 caratteri a 256 unità UTF-16). Il nuovo account ha ruolo `customer`.
2. Inviare le stesse credenziali a `POST /auth/login` e leggere `data.token`. Il token scade dopo 24 ore. Un nuovo login invalida quello precedente.
3. Includere `Authorization: Bearer <token>` nelle richieste protette. `GET /auth/me` restituisce il profilo e `POST /auth/logout` revoca la sessione.

Chiunque può consultare i prodotti. Solo gli amministratori possono modificarli e visualizzare tutti gli ordini, inclusi quelli precedenti all’introduzione degli account.
Per nominare il primo amministratore, verificare l’identità del titolare e usare in mongosh sul database applicativo l’ID restituito alla registrazione.

```js
db.users.updateOne({ _id: ObjectId("<id>") }, { $set: { role: "admin" }, $unset: { tokenHash: 1, expiresAt: 1 } })
```

Per creare un ordine usare `POST /orders` con `items` e, facoltativamente, `deliverySlot`. Il server ricava email e ID dalla sessione. `GET /orders` restituisce ai clienti solo i propri ordini.

Eseguire `npm test` per i test HTTP con persistenza simulata.
