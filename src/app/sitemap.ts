import { MetadataRoute } from "next";
import { CLEANING_SERVICES, BRAND_DETAILS } from "@/lib/services-data";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = BRAND_DETAILS.websiteUrl;
  const currentDate = new Date().toISOString();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: currentDate,
      changeFrequency: "weekly",
      priority: 1.0
    },
    {
      url: `${baseUrl}/services`,
      lastModified: currentDate,
      changeFrequency: "weekly",
      priority: 0.9
    },
    {
      url: `${baseUrl}/about`,
      lastModified: currentDate,
      changeFrequency: "monthly",
      priority: 0.8
    },
    {
      url: `${baseUrl}/quote`,
      lastModified: currentDate,
      changeFrequency: "weekly",
      priority: 0.95
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: currentDate,
      changeFrequency: "monthly",
      priority: 0.8
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: currentDate,
      changeFrequency: "yearly",
      priority: 0.3
    },
    {
      url: `${baseUrl}/cookies`,
      lastModified: currentDate,
      changeFrequency: "yearly",
      priority: 0.3
    }
  ];

  // Include individual anchor URLs for all 8 services
  const serviceRoutes: MetadataRoute.Sitemap = CLEANING_SERVICES.map((s) => ({
    url: `${baseUrl}/services#${s.slug}`,
    lastModified: currentDate,
    changeFrequency: "monthly",
    priority: 0.85
  }));

  return [...staticRoutes, ...serviceRoutes];
}
