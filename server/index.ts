import { createApp } from './app.js';

const { app, config, close } = createApp();

const server = app.listen(config.port, () => {
  console.log(`[sloophub] escuchando en http://localhost:${config.port}`);
  console.log(`[sloophub] datos en ${config.dataDir}`);
});

function shutdown(): void {
  server.close(() => {
    close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
