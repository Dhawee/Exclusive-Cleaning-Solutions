import { Router } from "express";
import {
  handleMetaWhatsAppWebhook,
  handleResendWebhook,
  handleTwilioVoiceRecording,
  handleTwilioVoiceStatus,
  handleTwilioVoiceTwiml,
  handleTwilioWhatsAppWebhook,
  verifyMetaWhatsAppWebhook,
} from "../controllers/webhookController";

const router = Router();

// Resend delivery & inbound webhooks
router.post("/resend", handleResendWebhook);

// Meta WhatsApp Cloud API webhooks
router.get("/whatsapp/meta", verifyMetaWhatsAppWebhook);
router.post("/whatsapp/meta", handleMetaWhatsAppWebhook);

// Twilio WhatsApp webhook
router.post("/whatsapp/twilio", handleTwilioWhatsAppWebhook);

// Twilio Programmable Voice webhooks
router.post("/twilio/voice-twiml", handleTwilioVoiceTwiml);
router.get("/twilio/voice-twiml", handleTwilioVoiceTwiml);
router.post("/twilio/voice-status", handleTwilioVoiceStatus);
router.post("/twilio/voice-recording", handleTwilioVoiceRecording);

export default router;
