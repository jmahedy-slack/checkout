import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3000);

export function startServer(port = PORT) {
  const app = createApp();
  return app.listen(port, () => {
    console.log(`We Are Wild checkout service listening on port ${port}`);
  });
}

startServer();
