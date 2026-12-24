const crypto = require('crypto');
const RateLimit = require('./rate-limit');

function requestRateLimit({ windowMs, limit, message, name }) {
  return async (req, res, next) => {
    try {
      const address = req.ip || req.socket.remoteAddress || 'unknown';
      const key = crypto.createHash('sha256').update(`${name}:${address}`).digest('hex');
      const now = new Date();
      const windowEnd = new Date(now.getTime() + windowMs);
      const incrementWindow = () => RateLimit.findOneAndUpdate(
        { key },
        [{
          $set: {
            count: {
              $cond: [
                { $gt: ['$expiresAt', now] },
                { $add: [{ $ifNull: ['$count', 0] }, 1] },
                1
              ]
            },
            expiresAt: {
              $cond: [
                { $gt: ['$expiresAt', now] },
                '$expiresAt',
                windowEnd
              ]
            }
          }
        }],
        { new: true, upsert: true, updatePipeline: true }
      );
      let record;
      try {
        record = await incrementWindow();
      } catch (error) {
        if (error.code !== 11000) throw error;
        record = await incrementWindow();
      }

      if (record.count > limit) {
        const retryAfter = Math.max(1, Math.ceil((record.expiresAt.getTime() - now.getTime()) / 1000));
        res.set('Retry-After', String(retryAfter));
        return res.status(429).json({ message });
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = requestRateLimit;
