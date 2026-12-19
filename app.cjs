'use strict';

// Phusion Passenger (Plesk Node.js) compatible CommonJS entrypoint.
// Loads the ESM Express app cleanly and prevents double-listening.
if (!globalThis.__hokiAppStarted) {
  globalThis.__hokiAppStarted = true;
  import('./server.js')
    .then(({ createApp }) => createApp())
    .then(({ app, db }) => {
      const port = Number(process.env.PORT || 3000);
      app.listen(port, () => {
        console.log(`HOKI server listening via app.cjs on port ${port} (db driver: ${db.driver})`);
      });
    })
    .catch((err) => {
      console.error('Failed to start HOKI server via app.cjs:', err);
      process.exit(1);
    });
}
