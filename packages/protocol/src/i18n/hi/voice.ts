import type { VoiceStrings } from "../types";

export const HI_VOICE: VoiceStrings = {
  micNotAllowed: "माइक्रोफ़ोन की अनुमति नहीं मिली। तुम अपना सवाल लिखकर भी पूछ सकते हो।",
  micNoSpeech: "मुझे कुछ सुनाई नहीं दिया। फिर कोशिश करो, या अपना सवाल लिखो।",
  micNetwork: "आवाज़ का संपर्क टूट गया। फिर कोशिश करो, या अपना सवाल लिखो।",
  micUnsupported: "इस ब्राउज़र में आवाज़ से पूछना उपलब्ध नहीं है। अपना सवाल लिखकर पूछो।",
  micUnknown: "माइक्रोफ़ोन में कोई दिक्कत आई। तुम अपना सवाल लिखकर भी पूछ सकते हो।",
  speechUnsupported: "इस ब्राउज़र में बोलने की सुविधा उपलब्ध नहीं है",
  noVoiceForLanguage: (nativeName) =>
    `इस ब्राउज़र में ${nativeName} की कोई आवाज़ नहीं है, इसलिए पाठ लिखा तो जाएगा पर बोला नहीं जाएगा।`,
  boardReadyTimeout: "चित्र बनाने में बहुत समय लग गया",
  boardUnavailable: "श्यामपट का फ़्रेम शुरू नहीं हो सका",
  boardTooLarge: "चित्र बनाने के लिए बहुत बड़ा था",
};
