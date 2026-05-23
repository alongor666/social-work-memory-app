import 'dotenv/config';
import { createSocialWorkApp } from './create-app.js';

const port = Number(process.env.PORT ?? 3100);
const app = createSocialWorkApp();

app.listen(port, '127.0.0.1', () => {
  console.log(`social-work-memory-app listening on http://127.0.0.1:${port}`);
});
