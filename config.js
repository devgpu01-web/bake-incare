const deepFreeze = (obj) => {
  Object.keys(obj).forEach((key) => {
    if (obj[key] && typeof obj[key] === "object") deepFreeze(obj[key]);
  });
  return Object.freeze(obj);
};

const CONFIG = deepFreeze({
  brandName: "bake_incare",
  displayTitle: "Bake Incare",
  ownerName: "Bushra Patel",
  brandMonogram: "B",
  locationBadge: "Ahmedabad • Certified Home Baker",
  tagline: "Certified home baker with 500+ orders completed Alhamdulillah. Crafted fresh to order with all-over Ahmedabad delivery.",
  statsBadge: "500+ Orders",
  deliveryNote: "All Ahmedabad",
  currency: "₹",

  // 1. PUT YOUR SUPABASE URL & PUBLISHABLE KEY HERE
  supabaseUrl: "https://xxynhzipqomusgtrjuxv.supabase.co",
  supabaseAnonKey: "sb_publishable_CLjZNsPhjuNnHRRn2W2OlA_bxieX052",

  // 2. BUSHRA'S WHATSAPP & UPI DETAILS
  whatsappNumber: "919773423956",
  upiId: "bakeincare@okaxis",
  upiMerchantName: "Bake Incare",

  links: [
    {
      title: "Order from Bake Incare Menu",
      subtitle: "Browse bakes & order on WhatsApp • All Ahmedabad delivery",
      url: "index.html",
      primary: true
    },
    {
      title: "Chat on WhatsApp",
      subtitle: "Custom cakes, celebrations & order queries",
      url: "https://wa.me/919773423956"
    },
    {
      title: "Instagram (@bake_incare)",
      subtitle: "Daily bakes, reviews & 500+ order highlights",
      url: "https://instagram.com/bake_incare"
    }
  ],

  showAgencyCredit: true
});