# Sajt Aleksandre Grujić

Pokretanje zahteva Node.js 22.9 ili noviji.

```sh
npm ci
npm start
```

Na hostingu podesi promenljive iz `.env.example` prema podacima mejl servera. Za lokalno pokretanje možeš ih staviti u `.env`. Adresa `SMTP_FROM` mora biti dozvoljena za slanje na tom nalogu.

Forma šalje upite na `advokataleksandragrujic@gmail.com`. Odgovor iz primljenog mejla ide na adresu koju posetilac unese u formu. Za probu otvori sajt preko pokrenutog servera. Samostalni HTML pregled otvara se i bez servera, a za isporuku poruke je potreban podešen SMTP nalog.
