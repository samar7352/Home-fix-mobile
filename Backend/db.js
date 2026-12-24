// Connect to the MongoDB database configured in the environment.
const mongoose = require('mongoose');

mongoose.connection.on('error', error => {
  console.error('[mongodb] Connection error:', error.stack || error);
});
mongoose.connection.on('disconnected', () => {
  console.error('[mongodb] Connection lost.');
});

async function connectToDatabase() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI is missing. Add your MongoDB connection string to .env.');
  }

  await mongoose.connect(uri);
  console.log(`Connected to MongoDB database "${mongoose.connection.name}".`);
}

module.exports = connectToDatabase;
