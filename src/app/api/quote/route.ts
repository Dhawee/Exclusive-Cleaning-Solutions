import { NextRequest, NextResponse } from "next/server";
import { quoteFormSchema } from "@/lib/validation";

// Optional in-memory record of inquiries during app runtime
interface StoredQuote {
  id: string;
  timestamp: string;
  data: Record<string, unknown>;
}

const recentQuotes: StoredQuote[] = [];

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Server-side Zod validation
    const validationResult = quoteFormSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          errors: validationResult.error.flatten().fieldErrors,
          message: "Please correct the highlighted errors."
        },
        { status: 400 }
      );
    }

    const validData = validationResult.data;
    const quoteId = `ECS-${Date.now().toString().slice(-6)}`;
    const timestamp = new Date().toISOString();

    const record: StoredQuote = {
      id: quoteId,
      timestamp,
      data: validData
    };

    // Store in memory
    recentQuotes.unshift(record);
    if (recentQuotes.length > 50) recentQuotes.pop();

    // Log the enquiry for operational review (safely on server)
    console.log(`[EXCLUSIVE CLEANING SOLUTIONS] New Quote Enquiry Received [${quoteId}]:`, {
      fullName: validData.fullName,
      email: validData.email,
      phone: validData.phone,
      serviceType: validData.serviceType,
      postcode: validData.postcode,
      frequency: validData.frequency,
      timestamp
    });

    // In a configured production environment with SMTP/Resend/SendGrid,
    // dispatch email notifications here without exposing keys to client.
    // Example: process.env.BUSINESS_EMAIL || "contactus@exclusivecleaningsolutions.co.uk"

    return NextResponse.json(
      {
        success: true,
        quoteId,
        message: "Thank You for Your Enquiry! Your quote request has been submitted successfully. Our team will review the information provided and contact you regarding your cleaning requirements.",
        submittedAt: timestamp
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Quote submission error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "An unexpected error occurred while processing your quote request. Please try again or call us directly."
      },
      { status: 500 }
    );
  }
}
