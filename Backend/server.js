// Start the website and its account API on one local server.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const connectToDatabase = require('./db');
const authRoutes = require('./routes/auth');
const accountRoutes = require('./routes/account');
const adminRoutes = require('./routes/admin');
const publicRoutes = require('./routes/public');
const portfolioRoutes = require('./routes/portfolio');
const chatRoutes = require('./routes/chat');

const app = express();
const port = process.env.PORT || 5002;
const frontendDirectory = path.join(__dirname, '..', 'Frontend');
const apiConfigScript = fs.readFileSync(path.join(frontendDirectory, 'js', 'api-config.js'), 'utf8');

function isLiveServerOrigin(origin) {
  if (!origin) return false;
  try {
    const parsedOrigin = new URL(origin);
    const portNumber = Number(parsedOrigin.port);
    return parsedOrigin.protocol === 'http:'
      && ['localhost', '127.0.0.1'].includes(parsedOrigin.hostname)
      && portNumber >= 5500
      && portNumber <= 5599
      && parsedOrigin.origin === origin;
  } catch {
    return false;
  }
}

// Log each request, its response status, and how long it took.
app.use(morgan('dev'));

// Permit the local VS Code Live Server frontend to call this backend.
app.use((req, res, next) => {
  const origin = req.get('Origin');
  if (!isLiveServerOrigin(origin)) return next();

  res.set('Access-Control-Allow-Origin', origin);
  res.set('Access-Control-Allow-Credentials', 'true');
  res.vary('Origin');
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    return res.status(204).end();
  }
  return next();
});

// Allow short chat history without increasing the body limit for other APIs.
app.use('/api/chat', express.json({ limit: '32kb' }));

// Read JSON request bodies and the signed-in user's session cookie.
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

// Keep the API under one clear URL prefix.
app.use('/api/auth', authRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/portfolio', portfolioRoutes.admin);
app.use('/api', chatRoutes);
app.use('/api', publicRoutes);
app.use('/api/portfolio', portfolioRoutes.public);

app.get('/js/api-config.js', (_req, res) => {
  const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL;
  let apiBaseUrl = '';
  if (configuredApiUrl) {
    const parsedApiUrl = new URL(configuredApiUrl);
    if (!['http:', 'https:'].includes(parsedApiUrl.protocol)) {
      throw new Error('NEXT_PUBLIC_API_URL must use HTTP or HTTPS.');
    }
    apiBaseUrl = parsedApiUrl.origin;
  }
  res.type('application/javascript').send(
    `window.__HFM_API_BASE_URL__ = ${JSON.stringify(apiBaseUrl)};\n${apiConfigScript}`
  );
});

// Do not make backend source files or installed packages public.
app.use(['/routes', '/middleware', '/utils', '/node_modules'], (req, res) => {
  res.status(404).end();
});
app.use(['/server.js', '/db.js', '/user.js', '/asset.js', '/about-content.js', '/repair.js', '/repair-service.js', '/device-model.js', '/warranty-settings.js', '/password-reset.js', '/rate-limit.js', '/contact-message.js', '/service-price.js', '/notifications.js', '/test.js', '/package.json', '/package-lock.json', '/README.md', '/.env', '/.env.example'], (req, res) => {
  res.status(404).end();
});

// Serve the frontend, shared stylesheet, frontend assets, and catalog uploads.
const stylesheetDirectory = path.join(__dirname, '..', 'css');
const catalogUploadDirectory = path.join(__dirname, 'uploads');
const catalogAssetDirectory = path.join(frontendDirectory, 'assets', 'catalog');
app.use('/css', express.static(stylesheetDirectory));
app.use('/assets/catalog', express.static(catalogAssetDirectory));
// Keep existing stored catalog URLs resolving to the same image filenames.
app.use('/uploads/catalog', express.static(catalogAssetDirectory));
app.use('/uploads', express.static(catalogUploadDirectory));
app.use(express.static(frontendDirectory));

// Return a readable message for unknown API routes.
app.use('/api', (req, res) => {
  res.status(404).json({ message: 'That API route was not found.' });
});

// Return clear errors without exposing internal details to visitors.
app.use((error, req, res, next) => {
  console.error(
    `[${new Date().toISOString()}] ${req.method} ${req.path} failed:`,
    error.stack || error
  );

  if (res.headersSent) {
    return next(error);
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Request body must contain valid JSON.' });
  }
  if (error.name === 'MongoServerSelectionError' || error.name === 'MongooseServerSelectionError') {
    return res.status(503).json({ message: 'The account service is temporarily unavailable. Please try again shortly.' });
  }
  return res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

// Connect first so the server does not accept requests without a database.
async function startServer() {
  if (!process.env.CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) {
    throw new Error('CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY are required. Add both Clerk keys to .env.');
  }
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 characters. Add a secure value to .env.');
  }

  await connectToDatabase();
  app.listen(port, () => {
    console.log(`HomeFix Mobile is ready at http://localhost:${port}`);
  });
}

if (require.main === module) {
  startServer().catch(error => {
    if (error.message.includes('MONGODB_URI')
      || error.message.includes('SESSION_SECRET')
      || error.message.includes('CLERK_PUBLISHABLE_KEY')) {
      console.error('Could not start the server:', error.stack || error);
    } else {
      console.error('Could not connect to MongoDB. Check your connection string and network access.');
      console.error(error.stack || error);
    }
    process.exitCode = 1;
  });
}

module.exports = { app, startServer };
