import { MetadataRoute } from "next";
import { BRAND_DETAILS } from "@/lib/services-data";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin/"]
    },
    sitemap: `${BRAND_DETAILS.websiteUrl}/sitemap.xml`
  };
}
