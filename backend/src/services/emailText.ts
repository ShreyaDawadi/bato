/** The emails Bato sends, in English and Nepali. A native speaker should read the Nepali. */
export type Language = "en" | "ne";
type Message = { subject: string; before: string; label: string; after: string };
/** An email without a link. */
type Notice = { subject: string; before: string; after: string };

export const EMAIL_TEXT: Record<
  Language,
  {
    greeting: string;
    signature: string;
    verify: Message;
    verifyNew: Message;
    reset: Message;
    changed: Message;
    emailChanged: Notice;
    deleted: Notice;
  }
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
    verifyNew: {
      subject: "Confirm your new email for Bato",
      before: "Someone changed the email of a Bato account to this address. If it was you, please confirm it.",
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
      before: "The password of your Bato account was just changed. Devices logged in with the old one were logged out.",
      label: "Choose another password",
      after: "If it was you, there is nothing to do. If it was not you, choose another password now.",
    },
    emailChanged: {
      subject: "The email of your Bato account was changed",
      before: "Your Bato account now uses another email address, and this address no longer logs in.",
      after: "If it was you, there is nothing to do. If it was not you, someone knows your password.",
    },
    deleted: {
      subject: "Your Bato account was deleted",
      before: "Your Bato account was deleted, with its saved journeys, places and suggestions.",
      after: "You can create a new account at any time. Thank you for using Bato.",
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
    verifyNew: {
      subject: "बाटोका लागि आफ्नो नयाँ इमेल पुष्टि गर्नुहोस्",
      before: "कसैले बाटो खाताको इमेल यो ठेगानामा बदल्यो। तपाईं हो भने, यसलाई पुष्टि गर्नुहोस्।",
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
      before: "तपाईंको बाटो खाताको पासवर्ड भर्खरै फेरियो। पुरानो पासवर्डले लग इन भएका उपकरणहरूबाट लग आउट गरियो।",
      label: "अर्को पासवर्ड छान्नुहोस्",
      after: "तपाईं नै हो भने, केही गर्नु पर्दैन। तपाईं होइन भने, अहिले नै अर्को पासवर्ड छान्नुहोस्।",
    },
    emailChanged: {
      subject: "तपाईंको बाटो खाताको इमेल बदलियो",
      before: "तपाईंको बाटो खाताले अब अर्को इमेल ठेगाना प्रयोग गर्छ, र यो ठेगानाले अब लग इन गर्दैन।",
      after: "तपाईं नै हो भने, केही गर्नु पर्दैन। तपाईं होइन भने, कसैलाई तपाईंको पासवर्ड थाहा छ।",
    },
    deleted: {
      subject: "तपाईंको बाटो खाता मेटियो",
      before: "तपाईंको बाटो खाता, यसका सुरक्षित यात्रा, ठाउँ र सुझावहरूसहित मेटियो।",
      after: "तपाईं जुनसुकै बेला नयाँ खाता बनाउन सक्नुहुन्छ। बाटो प्रयोग गर्नुभएकोमा धन्यवाद।",
    },
  },
};

/** The address of a page in the user's language: Nepali pages live under /ne. */
export const pageIn = (language: Language, path: string) => (language === "ne" ? `/ne${path}` : path);
