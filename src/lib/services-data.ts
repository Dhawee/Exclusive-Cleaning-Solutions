export interface CleaningService {
  id: string;
  slug: string;
  title: string;
  headline: string;
  shortDescription: string;
  fullDescription: string;
  iconName: string;
  image: string;
  category: "domestic" | "commercial" | "specialist";
  badge?: string;
  includedTasks: string[];
  idealFor: string[];
  pricingNote: string;
}

export const CLEANING_SERVICES: CleaningService[] = [
  {
    id: "residential-cleaning",
    slug: "residential-cleaning",
    title: "Residential Cleaning",
    headline: "A Clean and Comfortable Home.",
    shortDescription: "Keep your home fresh, tidy, and welcoming with professional cleaning tailored to your household's needs.",
    fullDescription: "Our residential cleaning service delivers consistent, meticulous care for every room in your home. Whether on a weekly, fortnightly, or monthly schedule, our fully vetted staff follow comprehensive checklists so you can return to a fresh, spotless sanctuary after a busy day.",
    iconName: "Home",
    image: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1000&q=85",
    category: "domestic",
    badge: "Popular Choice",
    includedTasks: [
      "Dusting all surfaces, skirting boards, and fixtures",
      "Vacuuming carpets, rugs, and mopping hard flooring",
      "Complete sanitisation of kitchen countertops, sinks, and exterior appliances",
      "Detailed scrubbing and disinfection of bathrooms, toilets, and tiles",
      "Emptying waste bins and replacing liners",
      "Tidying and bed making upon request"
    ],
    idealFor: [
      "Busy working professionals and active families in Bristol",
      "Homeowners seeking consistent, reliable domestic upkeep",
      "Elderly residents desiring caring and dependable home care"
    ],
    pricingNote: "Bespoke quotes based on number of rooms, property layout, and cleaning frequency."
  },
  {
    id: "commercial-cleaning",
    slug: "commercial-cleaning",
    title: "Commercial Cleaning",
    headline: "Professional Spaces, Greater Productivity.",
    shortDescription: "Maintain clean, presentable working environments that create a positive impression on employees, visitors, and customers.",
    fullDescription: "Make an exceptional impression on clients and promote employee health with our tailored commercial cleaning contracts. We provide flexible after-hours or early-morning visits to ensure zero disruption to your daily business operations.",
    iconName: "Building2",
    image: "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=85",
    category: "commercial",
    badge: "Corporate",
    includedTasks: [
      "Sanitising individual workstations, desks, keyboards, and phones",
      "Reception area, boardroom, and client lounge detailing",
      "Communal kitchen and staff breakroom hygiene management",
      "Commercial restroom deep scrubbing, restocking, and sanitisation",
      "High-traffic carpet vacuuming and hard floor buffing/mopping",
      "Safe waste segregation, recycling, and disposal"
    ],
    idealFor: [
      "Offices, studios, and co-working hubs across Bristol and South Gloucestershire",
      "Retail boutiques, showrooms, and customer-facing premises",
      "Clinics, wellness centres, and professional consultancies"
    ],
    pricingNote: "Custom contract rates tailored to floor area, footfall, and visit schedule."
  },
  {
    id: "deep-cleaning",
    slug: "deep-cleaning",
    title: "Deep Cleaning",
    headline: "A More Thorough and Detailed Clean.",
    shortDescription: "Give your space extra attention with detailed cleaning designed to tackle accumulated dirt, grime, and overlooked areas.",
    fullDescription: "Our comprehensive deep cleaning service reaches beneath, behind, and beyond the surface. We target hard-to-reach corners, heavy limescale build-ups, stubborn grease, and overlooked crevices to restore your space to factory-fresh standards.",
    iconName: "Sparkles",
    image: "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1000&q=85",
    category: "specialist",
    badge: "Thorough Reset",
    includedTasks: [
      "Deep scrub of tile grout, bathroom lime, and mineral scale",
      "Cleaning behind and under heavy movable furniture and appliances",
      "Interior door frames, light switches, handles, and woodwork wipe-down",
      "Full inside window and frame cleaning (interior glass)",
      "High-dusting cobwebs, ceiling vents, and curtain rails",
      "Intensive kitchen degreasing of cooker hoods and splashbacks"
    ],
    idealFor: [
      "Seasonal spring or pre-holiday refresh",
      "Homes undergoing routine deep hygiene resets",
      "Post-event or pre-gathering transformations"
    ],
    pricingNote: "Priced per property square meterage and baseline condition assessment."
  },
  {
    id: "end-of-tenancy-cleaning",
    slug: "end-of-tenancy-cleaning",
    title: "End-of-Tenancy / Moving Cleaning",
    headline: "Ready for a Fresh New Start.",
    shortDescription: "Prepare properties for new occupants with detailed cleaning designed to leave spaces fresh and presentable.",
    fullDescription: "Designed specifically to satisfy the strict inventory standards of Bristol letting agents and landlords. We systematically work through our rigorous inventory checkout checklist to ensure your deposit inspection passes smoothly.",
    iconName: "KeyRound",
    image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?auto=format&fit=crop&w=1000&q=85",
    category: "specialist",
    badge: "Deposit Passed",
    includedTasks: [
      "Strict letting-agency checkout checklist compliance",
      "Interior cupboard and drawer vacuuming and sanitising",
      "Oven, hob, extractor, and fridge/freezer interior deep clean",
      "Limescale removal from taps, shower screens, and sanitary ware",
      "Skirting boards, radiators, doors, and window sills washed down",
      "Complete vacuum and mop of all floors throughout"
    ],
    idealFor: [
      "Tenants preparing for deposit return inspections",
      "Bristol landlords and estate agents preparing for new tenancies",
      "Homeowners moving into a new residence"
    ],
    pricingNote: "Fixed-scope quotes based on property bedroom/bathroom count."
  },
  {
    id: "airbnb-rental-cleaning",
    slug: "airbnb-rental-cleaning",
    title: "Airbnb / Short-Term Rental Cleaning",
    headline: "Immaculate Spaces for Happy Guests.",
    shortDescription: "Keep your rental accommodation welcoming and presentable between guest stays with professional cleaning support.",
    fullDescription: "First impressions drive 5-star host ratings. We provide rapid, dependable guest turnaround cleans, linen changes, and staging so your holiday let or serviced apartment is always showcase-ready.",
    iconName: "Hotel",
    image: "https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=1000&q=85",
    category: "commercial",
    badge: "5-Star Host",
    includedTasks: [
      "Swift turnaround cleaning between guest check-out and check-in",
      "Bed stripping, laundering coordination, and crisp hotel-style bed making",
      "Restocking guest amenities, toiletries, teas, and welcome trays",
      "Kitchen sanitisation and dishware spot-check",
      "Damage inspection and prompt notification to host with photos if needed",
      "Fresh presentation staging for welcoming guest arrival"
    ],
    idealFor: [
      "Airbnb, VRBO, and Booking.com property hosts in Bristol",
      "Serviced apartment operators and holiday let managers",
      "Property investors seeking hands-off guest turnover management"
    ],
    pricingNote: "Predictable per-turnaround pricing tailored to unit size and laundry requirements."
  },
  {
    id: "ironing-services",
    slug: "ironing-services",
    title: "Ironing Services",
    headline: "Fresh and Perfectly Pressed.",
    shortDescription: "Enjoy additional convenience with ironing services available upon request.",
    fullDescription: "Free up your valuable evenings and weekends. Our meticulous ironing service can be scheduled alongside your regular residential clean or as a stand-alone domestic service.",
    iconName: "Shirt",
    image: "https://images.unsplash.com/photo-1517677208171-0bc6725a3e60?auto=format&fit=crop&w=1000&q=85",
    category: "domestic",
    badge: "On Request",
    includedTasks: [
      "Shirts, blouses, trousers, and skirts crisply pressed",
      "Bed linens, duvet covers, and pillowcases smoothed",
      "Careful temperature selection tailored to delicate fabrics",
      "Neat hanging or folding according to your household preference",
      "Convenient add-on to regular domestic visits"
    ],
    idealFor: [
      "Professionals requiring sharp office shirts and corporate attire",
      "Families managing heavy laundry loads",
      "Anyone who wants to reclaim their free time from repetitive chores"
    ],
    pricingNote: "Available on an hourly basis or per-basket arrangement upon request."
  },
  {
    id: "carpet-cleaning",
    slug: "carpet-cleaning",
    title: "Carpet Cleaning",
    headline: "Revive Your Carpets. Refresh Your Space.",
    shortDescription: "Improve the appearance and freshness of your carpets with suitable cleaning methods tailored to the material and condition.",
    fullDescription: "Breathe new life into high-traffic carpets and rugs. Our professional carpet cleaning lifts stubborn trapped soil, allergens, pet dander, and odors, reviving pile texture and color vibrancy.",
    iconName: "Layers",
    image: "https://images.unsplash.com/photo-1558882224-dda166733046?auto=format&fit=crop&w=1000&q=85",
    category: "specialist",
    badge: "Deep Extract",
    includedTasks: [
      "Pre-inspection and fibre compatibility testing",
      "High-filtration dry vacuuming to extract loose grit",
      "Targeted pre-treatment of stubborn spots and stains",
      "Professional hot-water extraction and dirt lifting",
      "Deodorising and sanitising treatment",
      "Rapid-dry ventilation techniques"
    ],
    idealFor: [
      "Homes with children, pets, or allergy sufferers",
      "Living rooms, hallways, and stairs with heavy footfall",
      "Tenants completing checkout requirements"
    ],
    pricingNote: "Priced by number of rooms, hallway runners, or square metres."
  },
  {
    id: "oven-cleaning",
    slug: "oven-cleaning",
    title: "Oven Cleaning",
    headline: "A Cleaner Oven. A Better Cooking Experience.",
    shortDescription: "Remove built-up grease and food residue from suitable oven surfaces with careful, detailed cleaning.",
    fullDescription: "Restore the heart of your kitchen. We dismantle racks, trays, and fan covers to thoroughly dissolve baked-on grease, carbon deposits, and burnt food residue using safe, non-toxic techniques.",
    iconName: "Flame",
    image: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=1000&q=85",
    category: "specialist",
    badge: "Spotless Result",
    includedTasks: [
      "Full removal and dip-tank soaking of racks, side-holders, and trays",
      "Glass door disassembly and double-sided grease extraction",
      "Oven roof, floor, and interior wall carbon residue removal",
      "Extractor fan and filter degreasing",
      "Hob and control knob precision detailing",
      "Odor-free, non-caustic safe finishing"
    ],
    idealFor: [
      "Keen home cooks preparing for dinner hosting",
      "Tenants meeting stringent end-of-tenancy inventory checks",
      "Annual or bi-annual deep kitchen appliance maintenance"
    ],
    pricingNote: "Single, double, range, or AGA oven options with fixed quotes."
  }
];

export const BRAND_DETAILS = {
  name: "Exclusive Cleaning Solutions",
  slogan: "Cleaning Beyond Expectations",
  tagline: "Transforming your Space with our Sparkling Touch",
  address: "195 Long Down Avenue, Bristol, BS16 1GE, United Kingdom",
  postcode: "BS16 1GE",
  city: "Bristol",
  country: "United Kingdom",
  phone: "+44 7848 116898",
  phoneRaw: "+447848116898",
  whatsappUrl: "https://wa.me/447848116898?text=Hello%20Exclusive%20Cleaning%20Solutions%2C%20I%20would%20like%20to%20enquire%20about%20a%20cleaning%20quote.",
  email: "contactus@exclusivecleaningsolutions.co.uk",
  instagram: "exclusive_cleaning_solutions",
  instagramUrl: "https://instagram.com/exclusive_cleaning_solutions",
  websiteUrl: "https://www.exclusivecleaningsolutions.co.uk",
  operatingHours: [
    { days: "Monday – Friday", hours: "07:00 – 20:00" },
    { days: "Saturday", hours: "09:00 – 18:00" },
    { days: "Sunday", hours: "Closed" }
  ],
  serviceAreas: [
    "Bristol City Centre (BS1)",
    "Clifton & Redland (BS8, BS6)",
    "Bishopston & Cotham (BS6, BS7)",
    "Long Down Avenue & Stoke Gifford (BS16, BS34)",
    "Bradley Stoke & Filton (BS32, BS34)",
    "Bedminster & Southville (BS3)",
    "Keynsham & Saltford (BS31)",
    "Frenchay & Downend (BS16)"
  ]
};
