import type { ApiStrings } from "../types";

export const HI_API: ApiStrings = {
  kidSafe: {
    invalid_request: "यह अनुरोध सही नहीं था।",
    rate_limited: "अभी बहुत सारे अनुरोध आ गए हैं। थोड़ा रुककर फिर कोशिश करो।",
    topic_not_allowed: "चलो कोई ऐसा विषय चुनते हैं जो कक्षा के लिए बढ़िया हो।",
    lesson_not_found: "वह कक्षा समाप्त हो चुकी है। कृपया नई कक्षा शुरू करो।",
    provider_unavailable: "शिक्षिका अभी उपलब्ध नहीं हैं। थोड़ी देर में फिर कोशिश करो।",
    upstream_error: "शिक्षिका को यह सोचने में दिक्कत हुई। कृपया फिर कोशिश करो।",
    internal_error: "हमारी तरफ़ कुछ गड़बड़ हो गई। कृपया फिर कोशिश करो।",
  },
  teacherUnavailable: "शिक्षिका अभी उपलब्ध नहीं हैं।",
  declineNarration:
    "इस बारे में हम कक्षा में बात नहीं कर सकते। चलो अपने पाठ पर लौटते हैं — उसके बारे में मुझसे कुछ भी पूछो!",
  declineCaption: "वापस अपने पाठ पर",
  answerTitle: "जवाब",
  answerCaption: "जवाब का चित्र",
  answerBrief: "जवाब को दिखाता हुआ एक चित्र",
  visualFailed: "यह चित्र नहीं बन सका",
  repairFailed: "यह चित्र दोबारा नहीं बन सका",
  visualGone: "वह चित्र अब बोर्ड पर नहीं है।",
  stepVisualFailed: "इस चरण का चित्र नहीं बन सका",
};
