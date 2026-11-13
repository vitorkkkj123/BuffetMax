import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

app.listen(env.port, () => {
  console.log(`BuffetMax API rodando em http://localhost:${env.port} (${env.nodeEnv})`);
});
