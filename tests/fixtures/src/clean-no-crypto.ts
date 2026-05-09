import express from 'express';

const app = express();

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.post('/echo', express.json(), (req, res) => {
  res.json({ received: req.body });
});

export default app;
