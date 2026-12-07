import { query, withTransaction } from "../config/database";
import { env } from "../config/env";
import { allocateSerialReference } from "../utils/references";

async function seedDevelopmentSamples() {
  if (env.NODE_ENV === "production") {
    console.error("Refusing to seed fictional sample records in production!");
    process.exit(1);
  }

  await withTransaction(async (client) => {
    const sampleCustomers = [
      {
        fullName: "Hannah Bennett (Sample)",
        email: "hannah.bennett@example.com",
        phone: "+447700900111",
        postcode: "BS8 1AA",
        addressLine: "12 Clifton Park Road, Bristol",
        propertyType: "House",
        propertySize: "3 Bedrooms, 2 Bathrooms",
      },
      {
        fullName: "Oliver Grant (Sample)",
        email: "oliver.grant@example.com",
        phone: "+447700900222",
        postcode: "BS1 4TR",
        addressLine: "45 Harbourside Way, Bristol",
        propertyType: "Commercial Premises",
        propertySize: "Open-plan Office (180 sqm)",
      },
    ];

    for (const sc of sampleCustomers) {
      const custRes = await client.query<{ id: string }>(
        `INSERT INTO public.customers (
          full_name, email, phone, whatsapp_number, postcode, address_line,
          property_type, property_size, privacy_consent, source
        ) VALUES ($1, $2, $3, $3, $4, $5, $6, $7, TRUE, 'dev_sample')
        ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
        RETURNING id`,
        [sc.fullName, sc.email, sc.phone, sc.postcode, sc.addressLine, sc.propertyType, sc.propertySize]
      );
      const custId = custRes.rows[0].id;
      const reqRef = await allocateSerialReference("ECS-REQ", client);

      await client.query(
        `INSERT INTO public.quote_requests (
          reference_code, customer_id, service_type, property_type, postcode,
          frequency, property_size, additional_details, status
        ) VALUES ($1, $2, 'Residential Cleaning', $3, $4, 'Weekly', $5, 'Fictional development sample enquiry.', 'pending')`,
        [reqRef, custId, sc.propertyType, sc.postcode, sc.propertySize]
      );
    }
  });

  console.log("Fictional development sample records seeded.");
  process.exit(0);
}

seedDevelopmentSamples().catch((err) => {
  console.error("Failed to seed dev samples:", err);
  process.exit(1);
});
