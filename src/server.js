import { app } from './app.js';
import { PORT } from './config.js';

app.listen(PORT, () => {
  console.log(`Interactive Fiction is running on http://localhost:${PORT}`);
});