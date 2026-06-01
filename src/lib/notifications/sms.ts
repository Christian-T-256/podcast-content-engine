import twilio from "twilio";

let twilioClient: ReturnType<typeof twilio> | null = null;

function getClient() {
  if (!twilioClient) {
    twilioClient = twilio(
      process.env.TWILIO_ACCOUNT_SID!,
      process.env.TWILIO_AUTH_TOKEN!
    );
  }
  return twilioClient;
}

export async function sendSMS(to: string, message: string) {
  const client = getClient();
  await client.messages.create({
    body: message,
    from: process.env.TWILIO_PHONE_NUMBER!,
    to,
  });
}

// Convenience methods for client-facing notifications
export const sms = {
  contentReady: (
    phone: string,
    showName: string,
    episodeTitle: string,
    pieceCount: number,
    reviewUrl: string
  ) =>
    sendSMS(
      phone,
      `${showName}: ${pieceCount} content pieces ready for "${episodeTitle}". Review here: ${reviewUrl}`
    ),

  contentPublished: (
    phone: string,
    showName: string,
    platform: string,
    count: number
  ) =>
    sendSMS(
      phone,
      `${showName}: ${count} post${count > 1 ? "s" : ""} just went live on ${platform}.`
    ),

  publishingFailed: (
    phone: string,
    showName: string,
    platform: string
  ) =>
    sendSMS(
      phone,
      `${showName}: Publishing to ${platform} failed. Check your dashboard for details.`
    ),
};
