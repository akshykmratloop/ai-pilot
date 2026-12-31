import type { ShellStrings } from "../types";

export const HI_SHELL: ShellStrings = {
  appName: "आरिया की कक्षा",
  appDescription:
    "बच्चों और विद्यार्थियों के लिए एक ए.आई. शिक्षिका। कुछ भी पूछो — आरिया उसे सामने ही बनाती है, बोलकर समझाती है, और तुम्हारे सवालों का जवाब देती है।",
  homeLink: (appName) => `${appName} — मुख्य पृष्ठ`,
  themeSystem: "सिस्टम",
  themeLight: "उजला",
  themeDark: "गहरा",
  themeLabel: (current, next) => `रंग-रूप: ${current}। बदलकर ${next} करो`,
  errorEyebrow: "ओह — चॉक टूट गई",
  errorTitle: "कक्षा में कुछ गड़बड़ हो गई।",
  errorText: "इसमें तुम्हारी कोई गलती नहीं है। एक बार फिर कोशिश करो, या नया विषय चुनो।",
  errorRetry: "फिर कोशिश करो",
  errorPickNew: "नया विषय चुनो",
  errorReference: (digest) => `संदर्भ: ${digest}`,
  notFoundMetaTitle: "पृष्ठ नहीं मिला",
  notFoundEyebrow: "अरे, 404",
  notFoundTitle: "यह पृष्ठ कहीं खो गया।",
  notFoundText: "यहाँ कोई पाठ नहीं है। चलो वापस चलकर कोई विषय चुनते हैं — आरिया तैयार हैं।",
  notFoundCta: "कक्षा में वापस चलो",
};
