import { v2 } from 'cloudinary';
import Razorpay from 'razorpay';
import app from './app.js';
import connectToDB from './config/dbConnection.js';
import { startOutboxWorker } from './services/outboxWorker.service.js';
import { warmSearchCaches } from './services/search.service.js';

if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;
  
  connectToDB().then(async () => {
    // Warm the search readiness check and reference data before accepting traffic.
    try {
      await warmSearchCaches();
    } catch (error) {
      console.warn('Search warm-up skipped:', error instanceof Error ? error.message : error);
    }

    // Start background outbox retry worker
    startOutboxWorker();

    app.listen(PORT, () => {
      console.log(`App is running locally at http://localhost:${PORT}`);
    });
  });
}

export default app;