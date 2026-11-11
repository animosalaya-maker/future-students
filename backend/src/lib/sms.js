import { config } from '../config.js';

/** Send an SMS. Supports Twilio; 'console' provider logs (development only). */
export async function sendSms(to, text) {
  if (config.sms.provider === 'twilio') {
    const { twilioSid, twilioToken, twilioFrom } = config.sms;
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
      method: 'POST',
      headers: {
        authorization: 'Basic ' + Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64'),
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ To: to, From: twilioFrom, Body: text }),
    });
    if (!res.ok) throw new Error(`SMS failed: ${res.status}`);
    return;
  }
  if (config.isProd) throw new Error('No SMS provider configured (set SMS_PROVIDER=twilio)');
  if (!config.isTest) console.log(`[sms:console] to ${to}: ${text}`);
}
