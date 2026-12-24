async function sendSms(phone, message) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER } = process.env;
  if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_FROM_NUMBER) {
    const error = new Error('SMS notifications are not configured.');
    error.code = 'SMS_NOT_CONFIGURED';
    throw error;
  }
  if (!process.env.PUBLIC_BASE_URL) {
    const error = new Error('PUBLIC_BASE_URL is required for customer SMS links.');
    error.code = 'PUBLIC_BASE_URL_NOT_CONFIGURED';
    throw error;
  }

  const digits = phone.replace(/\D/g, '');
  const destination = digits.length === 10 ? `+91${digits}` : `+${digits}`;
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(TWILIO_ACCOUNT_SID)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        From: TWILIO_FROM_NUMBER,
        To: destination,
        Body: message
      })
    }
  );
  if (!response.ok) {
    throw new Error(`SMS provider rejected the message (HTTP ${response.status}).`);
  }
}

function feedbackInvitationUrl(reference, token) {
  if (!process.env.PUBLIC_BASE_URL) {
    const error = new Error('PUBLIC_BASE_URL is required for customer SMS links.');
    error.code = 'PUBLIC_BASE_URL_NOT_CONFIGURED';
    throw error;
  }
  let url;
  try {
    url = new URL('/service-feedback.html', process.env.PUBLIC_BASE_URL);
  } catch {
    const error = new Error('PUBLIC_BASE_URL must be a valid absolute URL.');
    error.code = 'PUBLIC_BASE_URL_NOT_CONFIGURED';
    throw error;
  }
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') {
    const error = new Error('PUBLIC_BASE_URL must use HTTPS in production.');
    error.code = 'PUBLIC_BASE_URL_NOT_CONFIGURED';
    throw error;
  }
  url.searchParams.set('ref', reference);
  url.searchParams.set('token', token);
  return url.toString();
}

module.exports = { sendSms, feedbackInvitationUrl };
