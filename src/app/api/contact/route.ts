import { NextRequest, NextResponse } from "next/server";
import { contactFormSchema } from "@/lib/validation";

interface StoredContact {
  id: string;
  timestamp: string;
  data: Record<string, unknown>;
}

const recentContacts: StoredContact[] = [];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Server-side Zod validation
    const validationResult = contactFormSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          errors: validationResult.error.flatten().fieldErrors,
          message: "Please correct the highlighted fields."
        },
        { status: 400 }
      );
    }

    const validData = validationResult.data;
    const messageId = `MSG-${Date.now().toString().slice(-6)}`;
    const timestamp = new Date().toISOString();

    const record: StoredContact = {
      id: messageId,
      timestamp,
      data: validData
    };

    recentContacts.unshift(record);
    if (recentContacts.length > 50) recentContacts.pop();

    console.log(`[EXCLUSIVE CLEANING SOLUTIONS] Contact Message Received [${messageId}]:`, {
      fullName: validData.fullName,
      email: validData.email,
      phone: validData.phone,
      subject: validData.subject,
      timestamp
    });

    return NextResponse.json(
      {
        success: true,
        messageId,
        message: "Thank you for reaching out! We have received your message and our Bristol team will respond promptly.",
        submittedAt: timestamp
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Contact submission error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "We encountered an issue processing your message. Please try again or reach us by phone."
      },
      { status: 500 }
    );
  }
}
