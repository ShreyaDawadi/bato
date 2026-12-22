/** The emails Bato sends, in English and Nepali. A native speaker should read the Nepali. */
export type Language = "en" | "ne";
type Message = { subject: string; before: string; label: string; after: string };

export const EMAIL_TEXT: Record<
  Language,
  { greeting: string; signature: string; verify: Message; reset: Message; changed: Message }
> = {
  en: {
    greeting: "Hello,",
    signature: "Bato",
    verify: {
      subject: "Confirm your email for Bato",
      before: "Someone created a Bato account with this email address. If it was you, please confirm the address.",
      label: "Confirm my email",
      after: "The link works for 24 hours. If it was not you, ignore this email.",
    },
    reset: {
      subject: "Choose a new password for Bato",
      before: "Someone asked for a new password for your Bato account. If it was you, choose one here.",
      label: "Choose a new password",
      after: "The link works once, for 1 hour. If it was not you, ignore this email: your password stays the same.",
    },
    changed: {
      subject: "Your Bato password was changed",
      before: "The password of your Bato account was just changed, and every device was logged out.",
      label: "Choose another password",
      after: "If it was you, there is nothing to do. If it was not you, choose another password now.",
    },
  },
  ne: {
    greeting: "नमस्ते,",
    signature: "बाटो",
    verify: {
      subject: "बाटोका लागि आफ्नो इमेल पुष्टि गर्नुहोस्",
      before: "कसैले यो इमेल ठेगानाबाट बाटोमा खाता बनायो। तपाईं हो भने, ठेगाना पुष्टि गर्नुहोस्।",
      label: "मेरो इमेल पुष्टि गर्नुहोस्",
      after: "लिंक २४ घण्टासम्म चल्छ। तपाईं होइन भने, यो इमेललाई वास्ता नगर्नुहोस्।",
    },
    reset: {
      subject: "बाटोका लागि नयाँ पासवर्ड छान्नुहोस्",
      before: "कसैले तपाईंको बाटो खाताका लागि नयाँ पासवर्ड माग्यो। तपाईं हो भने, यहाँ छान्नुहोस्।",
      label: "नयाँ पासवर्ड छान्नुहोस्",
      after:
        "लिंक एक पटक, १ घण्टासम्म मात्र चल्छ। तपाईं होइन भने, यो इमेललाई वास्ता नगर्नुहोस्: तपाईंको पासवर्ड उस्तै रहन्छ।",
    },
    changed: {
      subject: "तपाईंको बाटो पासवर्ड फेरियो",
      before: "तपाईंको बाटो खाताको पासवर्ड भर्खरै फेरियो, र सबै उपकरणबाट लग आउट गरियो।",
      label: "अर्को पासवर्ड छान्नुहोस्",
      after: "तपाईं नै हो भने, केही गर्नु पर्दैन। तपाईं होइन भने, अहिले नै अर्को पासवर्ड छान्नुहोस्।",
    },
  },
};

/** The address of a page in the user's language: Nepali pages live under /ne. */
export const pageIn = (language: Language, path: string) => (language === "ne" ? `/ne${path}` : path);
