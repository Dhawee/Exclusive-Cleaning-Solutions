import twilio from "twilio";
import { env } from "../config/env";
import { query } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { normalizePhone } from "../utils/references";
import { upsertCustomer } from "./customerService";
import { createNotification, broadcastAdminEvent } from "./notificationService";

const AccessToken = twilio.jwt.AccessToken;
const VoiceGrant = AccessToken.VoiceGrant;
const VoiceResponse = twilio.twiml.VoiceResponse;

export function isTwilioVoiceConfigured(): boolean {
  return Boolean(
    env.TWILIO_ACCOUNT_SID &&
      env.TWILIO_API_KEY_SID &&
      env.TWILIO_API_KEY_SECRET &&
      env.TWILIO_TWIML_APP_SID
  );
}

export function generateVoiceAccessToken(adminId: string, adminName: string): {
  token: string;
  identity: string;
  callerId: string;
  configured: boolean;
} {
  if (!isTwilioVoiceConfigured()) {
    throw new AppError(
      "Twilio Programmable Voice credentials (TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET, TWILIO_TWIML_APP_SID) are not configured.",
      503,
      "TWILIO_NOT_CONFIGURED"
    );
  }

  const identity = `admin_${adminId.replace(/-/g, "").slice(0, 16)}`;
  const token = new AccessToken(
    env.TWILIO_ACCOUNT_SID!,
    env.TWILIO_API_KEY_SID!,
    env.TWILIO_API_KEY_SECRET!,
    { identity, ttl: 3600 }
  );

  const voiceGrant = new VoiceGrant({
    outgoingApplicationSid: env.TWILIO_TWIML_APP_SID!,
    incomingAllow: true,
  });

  token.addGrant(voiceGrant);

  return {
    token: token.toJwt(),
    identity,
    callerId: env.TWILIO_VOICE_CALLER_ID,
    configured: true,
  };
}

export function buildOutboundVoiceTwiml(params: {
  toNumber?: string;
  callLogId?: string;
  recordCalls?: boolean;
}): string {
  const twiml = new VoiceResponse();

  if (!params.toNumber) {
    twiml.say("No destination phone number was provided.");
    return twiml.toString();
  }

  const statusCallbackUrl = `${env.PUBLIC_BACKEND_URL.replace(/\/+$/, "")}/api/webhooks/twilio/voice-status`;
  const dialOptions: Record<string, unknown> = {
    callerId: env.TWILIO_VOICE_CALLER_ID,
    answerOnBridge: true,
  };

  if (params.recordCalls || env.TWILIO_RECORD_CALLS) {
    dialOptions.record = "record-from-answer-dual";
    dialOptions.recordingStatusCallback = `${env.PUBLIC_BACKEND_URL.replace(/\/+$/, "")}/api/webhooks/twilio/voice-recording`;
  }

  const dial = twiml.dial(dialOptions);
  dial.number(
    {
      statusCallback: statusCallbackUrl,
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
      statusCallbackMethod: "POST",
    },
    normalizePhone(params.toNumber)
  );

  return twiml.toString();
}

export async function handleInboundVoiceCall(params: {
  callSid: string;
  fromNumber: string;
  toNumber: string;
}): Promise<string> {
  const normalizedFrom = normalizePhone(params.fromNumber);
  const customer = await upsertCustomer({
    fullName: `Caller ${normalizedFrom}`,
    phone: normalizedFrom,
    source: "phone",
  });

  await query(
    `INSERT INTO public.call_logs (
      customer_id, direction, from_number, to_number, twilio_call_sid, status, started_at
    ) VALUES ($1, 'inbound', $2, $3, $4, 'ringing', NOW())
    ON CONFLICT (twilio_call_sid) DO NOTHING`,
    [customer.id, normalizedFrom, params.toNumber, params.callSid]
  );

  await createNotification({
    type: "call_event",
    title: `Incoming Call from ${customer.full_name}`,
    body: `Caller number: ${normalizedFrom}`,
    recordType: "customer",
    recordId: customer.id,
    customerId: customer.id,
  });

  // Route incoming call to connected admin browser clients
  const adminsRes = await query<{ id: string }>(
    `SELECT id FROM public.administrators WHERE is_active = TRUE`
  );

  const twiml = new VoiceResponse();
  const statusCallbackUrl = `${env.PUBLIC_BACKEND_URL.replace(/\/+$/, "")}/api/webhooks/twilio/voice-status`;
  const dial = twiml.dial({
    timeout: 25,
    action: statusCallbackUrl,
  });

  for (const admin of adminsRes.rows.slice(0, 10)) {
    dial.client(`admin_${admin.id.replace(/-/g, "").slice(0, 16)}`);
  }

  return twiml.toString();
}

export async function updateCallStatusFromWebhook(params: {
  callSid: string;
  callStatus: string;
  callDuration?: string;
  fromNumber?: string;
  toNumber?: string;
}): Promise<void> {
  const duration = Number(params.callDuration || 0);
  const terminal = ["completed", "busy", "no-answer", "failed", "canceled"].includes(params.callStatus);

  const res = await query(
    `UPDATE public.call_logs
     SET status = $2,
         duration_seconds = CASE WHEN $3 > 0 THEN $3 ELSE duration_seconds END,
         ended_at = CASE WHEN $4 THEN NOW() ELSE ended_at END
     WHERE twilio_call_sid = $1
     RETURNING *`,
    [params.callSid, params.callStatus, duration, terminal]
  );

  if (res.rows[0]) {
    broadcastAdminEvent("call_status", res.rows[0]);
  }
}

export async function updateCallRecordingFromWebhook(params: {
  callSid: string;
  recordingSid: string;
  recordingUrl: string;
}): Promise<void> {
  await query(
    `UPDATE public.call_logs
     SET recording_sid = $2, recording_url = $3
     WHERE twilio_call_sid = $1`,
    [params.callSid, params.recordingSid, params.recordingUrl]
  );
}
