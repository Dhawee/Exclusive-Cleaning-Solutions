import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { query, withTransaction } from "../config/database";
import { AppError } from "../middleware/errorHandler";
import { getAvailabilityRange } from "../services/availabilityService";
import { upsertCustomer } from "../services/customerService";
import { enqueueOutboxEmail, triggerOutboxFlush } from "../services/emailOutboxService";
import { sendNewContactAdminAlert } from "../services/emailService";
import { broadcastAdminEvent, createNotification } from "../services/notificationService";
import { recordStatusHistory } from "../services/statusService";
import { allocateSerialReference } from "../utils/references";
import { publicBookingSchema, publicContactSchema, publicQuoteSchema } from "../utils/validation";

export async function getPublicServices(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await query(
      `SELECT id, slug, title, category, short_description, pricing_note, base_duration_minutes, base_price_gbp
       FROM public.cleaning_services
       WHERE is_active = TRUE
       ORDER BY sort_order ASC`
    );
    res.json({ success: true, services: result.rows });
  } catch (err) {
    next(err);
  }
}

export async function getPublicEstimator(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await query(`SELECT * FROM public.estimator_settings WHERE config_key = 'default' LIMIT 1`);
    const row = result.rows[0];
    if (!row) {
      res.status(404).json({ success: false, message: "Estimator settings not found." });
      return;
    }
    res.json({
      success: true,
      settings: {
        baseHours: Number(row.base_hours),
        bedroomIncrementHours: Number(row.bedroom_increment_hours),
        bathroomIncrementHours: Number(row.bathroom_increment_hours),
        minHours: Number(row.min_hours),
        minBedrooms: Number(row.min_bedrooms),
        maxBedrooms: Number(row.max_bedrooms),
        minBathrooms: Number(row.min_bathrooms),
        maxBathrooms: Number(row.max_bathrooms),
        serviceMultipliers: row.service_multipliers,
        frequencyRates: row.frequency_rates,
        rangeLowerOffset: Number(row.range_lower_offset),
        rangeUpperOffset: Number(row.range_upper_offset),
        currencySymbol: row.currency_symbol,
        guideBadge: row.guide_badge,
        subtitle: row.subtitle,
        disclaimer: row.disclaimer,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getPublicAvailability(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const from =
      typeof req.query.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)
        ? req.query.from
        : new Date().toISOString().slice(0, 10);
    const days = req.query.days ? Number(req.query.days) : 30;
    const availability = await getAvailabilityRange(from, Number.isFinite(days) ? days : 30);
    res.json({ success: true, from, days: availability.length, availability });
  } catch (err) {
    next(err);
  }
}

export async function submitPublicQuote(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = publicQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        errors: parsed.error.flatten().fieldErrors,
        message: "Please correct the highlighted errors.",
      });
      return;
    }

    const data = parsed.data;

    const created = await withTransaction(async (client) => {
      if (data.idempotencyKey) {
        await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [data.idempotencyKey]);
        const existingIdem = await client.query<{ response_payload: Record<string, unknown> }>(
          `SELECT response_payload FROM public.quote_idempotency_keys WHERE idempotency_key = $1 LIMIT 1`,
          [data.idempotencyKey]
        );
        if (existingIdem.rows.length > 0) {
          return { duplicate: true as const, responsePayload: existingIdem.rows[0].response_payload };
        }
      }

      const quoteRef = await allocateSerialReference("ECS-REQ", client);
      const rfcMessageId = `<quote-${quoteRef.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@exclusivecleaningsolutions.co.uk>`;

      const customer = await upsertCustomer(
        {
          fullName: data.fullName,
          email: data.email,
          phone: data.phone,
          postcode: data.postcode,
          addressLine: data.propertyAddress || null,
          propertyType: data.propertyType || null,
          propertySize: data.propertySize || null,
          privacyConsent: data.privacyConsent,
          marketingConsent: data.marketingConsent,
          source: "website_quote",
        },
        client
      );

      const serviceMatch = await client.query<{ id: string }>(
        `SELECT id FROM public.cleaning_services WHERE LOWER(title) = LOWER($1) OR slug = $1 LIMIT 1`,
        [data.serviceType]
      );

      const quoteRes = await client.query<{ id: string; reference_code: string; created_at: Date }>(
        `INSERT INTO public.quote_requests (
          reference_code, customer_id, service_id, service_type, property_type, postcode,
          preferred_date, preferred_time_slot, frequency, property_size, additional_details,
          status, privacy_consent, marketing_consent
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'new', $12, $13)
        RETURNING id, reference_code, created_at`,
        [
          quoteRef,
          customer.id,
          serviceMatch.rows[0]?.id || null,
          data.serviceType,
          data.propertyType || null,
          data.postcode.toUpperCase(),
          data.preferredDate ? data.preferredDate : null,
          data.preferredTimeSlot || null,
          data.frequency || null,
          data.propertySize || null,
          data.additionalDetails || null,
          data.privacyConsent,
          Boolean(data.marketingConsent),
        ]
      );
      const quote = quoteRes.rows[0];

      await recordStatusHistory(
        {
          recordType: "quote",
          recordId: quote.id,
          customerId: customer.id,
          previousStatus: null,
          newStatus: "new",
          changedByLabel: "Customer Website Submission",
          reasonNote: "Quote request submitted via public website form",
        },
        client
      );

      const summaryBody = [
        `Quote Reference: ${quote.reference_code}`,
        `Service: ${data.serviceType}`,
        `Postcode: ${data.postcode.toUpperCase()}`,
        data.propertyType ? `Property Type: ${data.propertyType}` : null,
        data.propertySize ? `Size/Rooms: ${data.propertySize}` : null,
        data.frequency ? `Frequency: ${data.frequency}` : null,
        data.preferredDate ? `Preferred Date: ${data.preferredDate}` : null,
        data.preferredTimeSlot ? `Preferred Time Slot: ${data.preferredTimeSlot}` : null,
        data.additionalDetails ? `\nDetails:\n${data.additionalDetails}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      const convRes = await client.query<{ id: string }>(
        `INSERT INTO public.conversations (
          customer_id, channel, subject, status, quote_request_id, reference_code, unread_count,
          last_message_preview, last_customer_message_at, email_thread_id
        ) VALUES ($1, 'quote_thread', $2, 'unread', $3, $4, 1, $5, NOW(), $6)
        RETURNING id`,
        [
          customer.id,
          `[${quote.reference_code}] ${data.serviceType} Enquiry`,
          quote.id,
          quote.reference_code,
          summaryBody.slice(0, 180),
          rfcMessageId,
        ]
      );
      const convId = convRes.rows[0].id;

      await client.query(
        `INSERT INTO public.messages (
          conversation_id, customer_id, channel, direction, sender_type,
          source_system, from_address, to_address, subject, body_text, external_message_id, delivery_status
        ) VALUES ($1, $2, 'website_message', 'inbound', 'customer', 'website_form', $3, $4, $5, $6, $7, 'received')`,
        [
          convId,
          customer.id,
          data.email,
          "contactus@exclusivecleaningsolutions.co.uk",
          `[${quote.reference_code}] ${data.serviceType} Quote Request`,
          summaryBody,
          rfcMessageId,
        ]
      );

      let booking: Record<string, unknown> | null = null;
      if (data.bookDirectly && data.preferredDate && data.startTime && data.endTime) {
        const bkRef = await allocateSerialReference("ECS-BK", client);
        const bkRes = await client.query(
          `SELECT * FROM public.create_booking_atomic(
            $1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10::time, $11::time, $12, NULL, 'new_booking', $13, NULL, FALSE
          )`,
          [
            bkRef,
            customer.id,
            quote.id,
            serviceMatch.rows[0]?.id || null,
            data.serviceType,
            data.propertyType || null,
            data.propertyAddress || null,
            data.postcode.toUpperCase(),
            data.preferredDate,
            data.startTime,
            data.endTime,
            data.frequency || "One-Time Cleaning",
            data.additionalDetails || null,
          ]
        );
        booking = bkRes.rows[0] || null;
        if (booking) {
          await client.query(`UPDATE public.bookings SET quote_reference = $2 WHERE id = $1`, [
            booking.id,
            quote.reference_code,
          ]);
          await recordStatusHistory(
            {
              recordType: "booking",
              recordId: String(booking.id),
              customerId: customer.id,
              previousStatus: null,
              newStatus: "new_booking",
              changedByLabel: "Customer Website Booking",
              reasonNote: `Scheduled alongside quote enquiry ${quote.reference_code}`,
            },
            client
          );
        }
      }

      await enqueueOutboxEmail(client, {
        dedupeKey: `quote:${quote.id}:admin_alert`,
        emailType: "quote_admin_alert",
        recipientEmail: "contactus@exclusivecleaningsolutions.co.uk",
        subject: `[${quote.reference_code}] New Quote Request — ${data.fullName}`,
        payload: {
          referenceCode: quote.reference_code,
          customerName: data.fullName,
          customerEmail: data.email,
          customerPhone: data.phone,
          serviceType: data.serviceType,
          postcode: data.postcode.toUpperCase(),
          preferredDate: data.preferredDate || null,
          frequency: data.frequency || null,
          propertySize: data.propertySize || null,
          additionalDetails: data.additionalDetails || null,
          customMessageId: rfcMessageId,
        },
      });

      await enqueueOutboxEmail(client, {
        dedupeKey: `quote:${quote.id}:customer_confirmation`,
        emailType: "quote_customer_confirmation",
        recipientEmail: data.email,
        subject: `[${quote.reference_code}] We Have Received Your Quote Enquiry — Exclusive Cleaning Solutions`,
        payload: {
          toCustomerEmail: data.email,
          customerName: data.fullName,
          referenceCode: quote.reference_code,
          serviceType: data.serviceType,
          postcode: data.postcode.toUpperCase(),
          preferredDate: data.preferredDate || null,
        },
      });

      if (booking) {
        await enqueueOutboxEmail(client, {
          dedupeKey: `booking:${String(booking.id)}:confirmation`,
          emailType: "booking_confirmation",
          recipientEmail: data.email,
          subject: `[${String(booking.reference_code)}] Booking Details — Exclusive Cleaning Solutions`,
          payload: {
            toCustomerEmail: data.email,
            customerName: data.fullName,
            referenceCode: String(booking.reference_code),
            serviceType: data.serviceType,
            scheduledDate: data.preferredDate!,
            startTime: data.startTime!,
            endTime: data.endTime!,
            postcode: data.postcode.toUpperCase(),
            statusLabel: "New Booking",
          },
        });
      }

      const responsePayload = {
        success: true,
        quoteId: quote.reference_code,
        quoteUuid: quote.id,
        bookingReference: booking ? booking.reference_code : undefined,
        message:
          "Thank You for Your Enquiry! Your quote request has been submitted successfully. Our team will review the information provided and contact you regarding your cleaning requirements.",
        submittedAt: quote.created_at,
      };

      if (data.idempotencyKey) {
        await client.query(
          `INSERT INTO public.quote_idempotency_keys (
             idempotency_key, quote_id, quote_reference, booking_reference, response_payload
           ) VALUES ($1, $2, $3, $4, $5::jsonb)
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [
            data.idempotencyKey,
            quote.id,
            quote.reference_code,
            booking ? String(booking.reference_code) : null,
            JSON.stringify(responsePayload),
          ]
        );
      }

      return { duplicate: false as const, customer, quote, convId, booking, rfcMessageId, responsePayload };
    });

    if (created.duplicate) {
      res.status(200).json(created.responsePayload);
      return;
    }

    await createNotification({
      type: "new_quote",
      title: `New Quote Request [${created.quote.reference_code}]`,
      body: `${data.fullName} requested ${data.serviceType} (${data.postcode.toUpperCase()})`,
      recordType: "quote",
      recordId: created.quote.id,
      customerId: created.customer.id,
    });

    broadcastAdminEvent("quote_created", {
      id: created.quote.id,
      referenceCode: created.quote.reference_code,
    });

    triggerOutboxFlush();

    res.status(200).json(created.responsePayload);
  } catch (err) {
    next(err);
  }
}

export async function submitPublicContact(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = publicContactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        errors: parsed.error.flatten().fieldErrors,
        message: "Please correct the highlighted fields.",
      });
      return;
    }

    const data = parsed.data;

    const created = await withTransaction(async (client) => {
      const reqRef = await allocateSerialReference("ECS-REQ", client);
      const customer = await upsertCustomer(
        {
          fullName: data.fullName,
          email: data.email,
          phone: data.phone || null,
          privacyConsent: data.privacyConsent,
          source: "website_contact",
        },
        client
      );

      const convRes = await client.query<{ id: string }>(
        `INSERT INTO public.conversations (
          customer_id, channel, subject, status, reference_code, unread_count,
          last_message_preview, last_customer_message_at
        ) VALUES ($1, 'website_message', $2, 'unread', $3, 1, $4, NOW())
        RETURNING id`,
        [customer.id, data.subject, reqRef, data.message.slice(0, 180)]
      );
      const convId = convRes.rows[0].id;
      const rfcMessageId = `<msg-${reqRef.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@exclusivecleaningsolutions.co.uk>`;

      await client.query(`UPDATE public.conversations SET email_thread_id = $2 WHERE id = $1`, [
        convId,
        rfcMessageId,
      ]);

      await client.query(
        `INSERT INTO public.messages (
          conversation_id, customer_id, channel, direction, sender_type,
          source_system, from_address, to_address, subject, body_text,
          external_message_id, delivery_status
        ) VALUES ($1, $2, 'website_message', 'inbound', 'customer', 'website_form', $3, $4, $5, $6, $7, 'received')`,
        [
          convId,
          customer.id,
          data.email,
          "contactus@exclusivecleaningsolutions.co.uk",
          `[${reqRef}] ${data.subject}`,
          data.message,
          rfcMessageId,
        ]
      );

      await recordStatusHistory(
        {
          recordType: "message",
          recordId: convId,
          customerId: customer.id,
          previousStatus: null,
          newStatus: "unread",
          changedByLabel: "Customer Contact Form",
          reasonNote: `Direct message [${reqRef}] received from website contact form`,
        },
        client
      );

      return { customer, convId, rfcMessageId, reqRef };
    });

    await createNotification({
      type: "new_message",
      title: `New Direct Message [${created.reqRef}] from ${data.fullName}`,
      body: `${data.subject}: ${data.message.slice(0, 110)}`,
      recordType: "message",
      recordId: created.convId,
      customerId: created.customer.id,
    });

    broadcastAdminEvent("message_received", {
      conversationId: created.convId,
      customerId: created.customer.id,
      referenceCode: created.reqRef,
    });

    await sendNewContactAdminAlert({
      referenceCode: created.reqRef,
      customerName: data.fullName,
      customerEmail: data.email,
      customerPhone: data.phone || null,
      subject: data.subject,
      message: data.message,
      conversationId: created.convId,
      customMessageId: created.rfcMessageId,
    });

    res.status(200).json({
      success: true,
      messageId: created.reqRef,
      referenceCode: created.reqRef,
      conversationId: created.convId,
      message:
        "Thank you for reaching out! We have received your message and our Bristol team will respond promptly.",
      submittedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
}

export async function createPublicBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = publicBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        errors: parsed.error.flatten().fieldErrors,
        message: "Please check your booking details.",
      });
      return;
    }

    const data = parsed.data;

    const created = await withTransaction(async (client) => {
      const bookingRef = await allocateSerialReference("ECS-BK", client);
      const customer = await upsertCustomer(
        {
          fullName: data.fullName,
          email: data.email,
          phone: data.phone,
          postcode: data.postcode,
          addressLine: data.propertyAddress || null,
          propertyType: data.propertyType || null,
          privacyConsent: data.privacyConsent,
          marketingConsent: data.marketingConsent,
          source: "website_booking",
        },
        client
      );

      const serviceMatch = await client.query<{ id: string }>(
        `SELECT id FROM public.cleaning_services WHERE LOWER(title) = LOWER($1) OR slug = $1 LIMIT 1`,
        [data.serviceType]
      );

      const bookingRes = await client.query<{
        id: string;
        reference_code: string;
        scheduled_date: Date;
        start_time: string;
        end_time: string;
        status: string;
      }>(
        `SELECT * FROM public.create_booking_atomic(
          $1, $2, NULL, $3, $4, $5, $6, $7, $8::date, $9::time, $10::time, $11, NULL, 'new_booking', $12, NULL, FALSE
        )`,
        [
          bookingRef,
          customer.id,
          serviceMatch.rows[0]?.id || null,
          data.serviceType,
          data.propertyType || null,
          data.propertyAddress || null,
          data.postcode.toUpperCase(),
          data.scheduledDate,
          data.startTime,
          data.endTime,
          data.frequency || "One-Time Cleaning",
          data.customerNotes || null,
        ]
      );

      const booking = bookingRes.rows[0];
      if (!booking) {
        throw new AppError("Unable to create booking.", 500);
      }

      await recordStatusHistory(
        {
          recordType: "booking",
          recordId: booking.id,
          customerId: customer.id,
          previousStatus: null,
          newStatus: "new_booking",
          changedByLabel: "Customer Website Booking",
          reasonNote: "Appointment booked via website scheduler",
        },
        client
      );

      await enqueueOutboxEmail(client, {
        dedupeKey: `booking:${booking.id}:confirmation`,
        emailType: "booking_confirmation",
        recipientEmail: data.email,
        subject: `[${booking.reference_code}] Booking Details — Exclusive Cleaning Solutions`,
        payload: {
          toCustomerEmail: data.email,
          customerName: data.fullName,
          referenceCode: booking.reference_code,
          serviceType: data.serviceType,
          scheduledDate: data.scheduledDate,
          startTime: data.startTime,
          endTime: data.endTime,
          postcode: data.postcode.toUpperCase(),
          statusLabel: "New Booking",
        },
      });

      return { customer, booking };
    });

    await createNotification({
      type: "booking_created",
      title: `New Cleaning Booking [${created.booking.reference_code}]`,
      body: `${data.fullName} scheduled ${data.serviceType} for ${data.scheduledDate} (${data.startTime}–${data.endTime})`,
      recordType: "booking",
      recordId: created.booking.id,
      customerId: created.customer.id,
    });

    broadcastAdminEvent("booking_created", {
      id: created.booking.id,
      referenceCode: created.booking.reference_code,
    });

    triggerOutboxFlush();

    res.status(201).json({
      success: true,
      booking: created.booking,
      message: "Your cleaning appointment has been scheduled! A confirmation email has been sent.",
    });
  } catch (err) {
    next(err);
  }
}
