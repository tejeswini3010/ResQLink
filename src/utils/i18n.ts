export type IndianLanguageCode = 'en' | 'hi' | 'kn' | 'ta' | 'te' | 'mr' | 'bn';

export interface LanguageOption {
  code: IndianLanguageCode;
  nativeName: string;
  englishName: string;
  speechLocale: string;
}

export const INDIAN_LANGUAGES: LanguageOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', speechLocale: 'en-IN' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', speechLocale: 'hi-IN' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', speechLocale: 'kn-IN' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', speechLocale: 'ta-IN' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', speechLocale: 'te-IN' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', speechLocale: 'mr-IN' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', speechLocale: 'bn-IN' },
];

export interface UiCopy {
  appName: string;
  tagline: string;
  easyModeBtn: string;
  coordinatorModeBtn: string;
  largeTextBtn: string;
  listenAloud: string;
  stopVoice: string;
  speakInstead: string;
  listening: string;
  callEmergencyBanner: string;
  call112: string;
  call108: string;
  call1033: string;
  easyTitle: string;
  easySubtitle: string;
  easyWelcomeVoice: string;
  step1Title: string;
  step2Title: string;
  step3Title: string;
  vehBike: string;
  vehCar: string;
  vehWalk: string;
  vehBus: string;
  hurtYes: string;
  hurtUnconscious: string;
  hurtUnsure: string;
  hurtNo: string;
  useMyGps: string;
  gpsLoading: string;
  gpsReady: string;
  placeHint: string;
  addPhotoOptional: string;
  phoneOptional: string;
  sendHelpNow: string;
  sending: string;
  helpSentTitle: string;
  helpSentVoice: string;
  sendAnother: string;
  navLabels: {
    easy_help: string;
    dashboard: string;
    public_report: string;
    cctv_monitoring: string;
    vehicle_alert: string;
    incident_management: string;
    ai_analysis: string;
    ambulance_coordination: string;
    hospital_information: string;
    incident_map: string;
    about_project: string;
  };
}

export const UI_TRANSLATIONS: Record<IndianLanguageCode, UiCopy> = {
  en: {
    appName: 'ResQLink AI',
    tagline: 'Every Second Matters. Every Alert Counts.',
    easyModeBtn: 'Easy Help Mode',
    coordinatorModeBtn: 'Coordinator View',
    largeTextBtn: 'Big Text',
    listenAloud: 'Listen (Audio Help)',
    stopVoice: 'Stop Audio',
    speakInstead: 'Speak Instead of Typing',
    listening: 'Listening... Speak now',
    callEmergencyBanner: 'Need immediate real emergency call in India?',
    call112: 'Call 112 (Emergency)',
    call108: 'Call 108 (Ambulance)',
    call1033: 'Call 1033 (Highway)',
    easyTitle: 'Report Road Accident in 3 Simple Taps',
    easySubtitle: 'No reading or typing needed. Tap the pictures, tap GPS location, and press Send.',
    easyWelcomeVoice:
      'Welcome to ResQLink AI. To report a road accident, tap what vehicle crashed, tap if anyone is hurt, press Use My Location, and tap the red Send Help button.',
    step1Title: '1. Tap What Crashed',
    step2Title: '2. Is Anyone Hurt?',
    step3Title: '3. Share Location & Send',
    vehBike: 'Bike / Scooter',
    vehCar: 'Car / Auto',
    vehWalk: 'Person Walking',
    vehBus: 'Bus / Truck',
    hurtYes: 'Yes, Hurt / Bleeding',
    hurtUnconscious: 'Person Not Waking Up',
    hurtUnsure: 'Not Sure',
    hurtNo: 'No One Hurt',
    useMyGps: 'Use My Current Location (GPS)',
    gpsLoading: 'Finding your location...',
    gpsReady: 'Location Ready',
    placeHint: 'Near which shop, bridge, or village? (Optional)',
    addPhotoOptional: 'Take / Pick Photo (Optional)',
    phoneOptional: 'Your Phone Number (Optional, kept secret)',
    sendHelpNow: 'SEND ACCIDENT ALERT NOW',
    sending: 'Sending...',
    helpSentTitle: 'Alert Sent to Emergency Team!',
    helpSentVoice: 'Your accident alert has been sent. Stay safe away from traffic.',
    sendAnother: 'Report Another Accident',
    navLabels: {
      easy_help: 'Easy Public Help (All Ages)',
      dashboard: 'Dashboard',
      public_report: 'Public Accident Reporting',
      cctv_monitoring: 'CCTV Monitoring',
      vehicle_alert: 'Vehicle Alert Simulation',
      incident_management: 'Incident Management',
      ai_analysis: 'AI Analysis',
      ambulance_coordination: 'Ambulance Coordination',
      hospital_information: 'Hospital Information',
      incident_map: 'Incident Map',
      about_project: 'About Project',
    },
  },
  hi: {
    appName: 'ResQLink AI',
    tagline: 'हर सेकंड कीमती है। हर सूचना महत्वपूर्ण है।',
    easyModeBtn: 'आसान मदद मोड',
    coordinatorModeBtn: 'कंट्रोल रूम',
    largeTextBtn: 'बड़े अक्षर',
    listenAloud: 'सुनें (ऑडियो मदद)',
    stopVoice: 'आवाज़ रोकें',
    speakInstead: 'लिखने के बजाय बोलें',
    listening: 'सुन रहा हूँ... अभी बोलें',
    callEmergencyBanner: 'भारत में तुरंत आपातकालीन कॉल चाहिए?',
    call112: '112 पर कॉल करें (आपातकाल)',
    call108: '108 पर कॉल करें (एम्बुलेंस)',
    call1033: '1033 (हाईवे मदद)',
    easyTitle: '3 आसान क्लिक में सड़क दुर्घटना की सूचना दें',
    easySubtitle: 'पढ़ने या लिखने की ज़रूरत नहीं। तस्वीर चुनें, लोकेशन दबाएँ और भेजें।',
    easyWelcomeVoice:
      'रेसक्यूलिंक में आपका स्वागत है। दुर्घटना बताने के लिए पहले वाहन की तस्वीर चुनें, फिर चोट की स्थिति चुनें, अपनी लोकेशन बटन दबाएँ और लाल बटन से मदद भेजें।',
    step1Title: '1. किसकी दुर्घटना हुई? (तस्वीर चुनें)',
    step2Title: '2. क्या किसी को चोट लगी है?',
    step3Title: '3. जगह बताएँ और मदद भेजें',
    vehBike: 'बाइक / स्कूटर',
    vehCar: 'कार / ऑटो',
    vehWalk: 'पैदल यात्री',
    vehBus: 'बस / ट्रक',
    hurtYes: 'हाँ, चोट / खून',
    hurtUnconscious: 'व्यक्ति बेहोश है',
    hurtUnsure: 'पता नहीं',
    hurtNo: 'कोई घायल नहीं',
    useMyGps: 'मेरी अभी की जगह चुनें (GPS)',
    gpsLoading: 'आपकी जगह खोज रहे हैं...',
    gpsReady: 'जगह मिल गई',
    placeHint: 'पास की दुकान, पुल या गाँव का नाम? (वैकल्पिक)',
    addPhotoOptional: 'फोटो चुनें (वैकल्पिक)',
    phoneOptional: 'आपका फ़ोन नंबर (वैकल्पिक, गुप्त रखा जाएगा)',
    sendHelpNow: 'अभी दुर्घटना सूचना भेजें',
    sending: 'भेजा जा रहा है...',
    helpSentTitle: 'सूचना कंट्रोल रूम को भेज दी गई!',
    helpSentVoice: 'आपकी दुर्घटना सूचना भेज दी गई है। कृपया सड़क से सुरक्षित दूरी बनाए रखें।',
    sendAnother: 'एक और सूचना भेजें',
    navLabels: {
      easy_help: 'आसान नागरिक मदद (सभी उम्र)',
      dashboard: 'डैशबोर्ड',
      public_report: 'सार्वजनिक दुर्घटना रिपोर्ट',
      cctv_monitoring: 'CCTV निगरानी',
      vehicle_alert: 'वाहन अलर्ट सिमुलेशन',
      incident_management: 'घटना प्रबंधन',
      ai_analysis: 'AI विश्लेषण',
      ambulance_coordination: 'एम्बुलेंस समन्वय',
      hospital_information: 'अस्पताल जानकारी',
      incident_map: 'दुर्घटना मानचित्र',
      about_project: 'प्रोजेक्ट जानकारी',
    },
  },
  kn: {
    appName: 'ResQLink AI',
    tagline: 'ಪ್ರತಿ ಕ್ಷಣವೂ ಮುಖ್ಯ. ಪ್ರತಿ ಎಚ್ಚರಿಕೆಯೂ ಜೀವ ಉಳಿಸುತ್ತದೆ.',
    easyModeBtn: 'ಸುಲಭ ಸಹಾಯ',
    coordinatorModeBtn: 'ನಿಯಂತ್ರಣ ಕೊಠಡಿ',
    largeTextBtn: 'ದೊಡ್ಡ ಅಕ್ಷರ',
    listenAloud: 'ಕೇಳಿ (ಧ್ವನಿ ಸಹಾಯ)',
    stopVoice: 'ಧ್ವನಿ ನಿಲ್ಲಿಸಿ',
    speakInstead: 'ಟೈಪ್ ಮಾಡುವ ಬದಲು ಮಾತನಾಡಿ',
    listening: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ... ಮಾತನಾಡಿ',
    callEmergencyBanner: 'ಭಾರತದಲ್ಲಿ ತಕ್ಷಣದ ತುರ್ತು ಕರೆ ಬೇಕೇ?',
    call112: '112 ಕರೆ ಮಾಡಿ (ತುರ್ತು)',
    call108: '108 ಕರೆ ಮಾಡಿ (ಆಂಬ್ಯುಲೆನ್ಸ್)',
    call1033: '1033 (ಹೈವೇ ಸಹಾಯ)',
    easyTitle: '3 ಸುಲಭ ಹಂತಗಳಲ್ಲಿ ಅಪಘಾತ ವರದಿ ಮಾಡಿ',
    easySubtitle: 'ಓದುವ ಅಥವಾ ಟೈಪ್ ಮಾಡುವ ಅಗತ್ಯವಿಲ್ಲ. ಚಿತ್ರ ಒತ್ತಿ, ಸ್ಥಳ ಒತ್ತಿ ಮತ್ತು ಕಳುಹಿಸಿ.',
    easyWelcomeVoice:
      'ರೆಸ್ಕ್ಯೂಲಿಂಕ್‌ಗೆ ಸ್ವಾಗತ. ಅಪಘಾತವನ್ನು ವರದಿ ಮಾಡಲು ಚಿತ್ರವನ್ನು ಆಯ್ಕೆಮಾಡಿ, ಗಾಯದ ಸ್ಥಿತಿಯನ್ನು ಒತ್ತಿ, ನಿಮ್ಮ ಸ್ಥಳವನ್ನು ಹಂಚಿಕೊಳ್ಳಿ ಮತ್ತು ಕೆಂಪು ಬಟನ್ ಒತ್ತಿ.',
    step1Title: '1. ಯಾವ ವಾಹನ ಅಪಘಾತವಾಗಿದೆ?',
    step2Title: '2. ಯಾರಿಗಾದರೂ ಗಾಯವಾಗಿದೆಯೇ?',
    step3Title: '3. ಸ್ಥಳ ಹಂಚಿಕೊಂಡು ಕಳುಹಿಸಿ',
    vehBike: 'ಬೈಕ್ / ಸ್ಕೂಟರ್',
    vehCar: 'ಕಾರು / ಆಟೋ',
    vehWalk: 'ನಡೆದುಕೊಂಡು ಹೋಗುವವರು',
    vehBus: 'ಬಸ್ / ಲಾರಿ',
    hurtYes: 'ಹೌದು, ಗಾಯವಾಗಿದೆ',
    hurtUnconscious: 'ಪ್ರಜ್ಞೆ ತಪ್ಪಿದ್ದಾರೆ',
    hurtUnsure: 'ಗೊತ್ತಿಲ್ಲ',
    hurtNo: 'ಯಾರಿಗೂ ಗಾಯವಿಲ್ಲ',
    useMyGps: 'ನನ್ನ ಈಗಿನ ಸ್ಥಳ ಬಳಸಿ (GPS)',
    gpsLoading: 'ಸ್ಥಳ ಹುಡುಕುತ್ತಿದೆ...',
    gpsReady: 'ಸ್ಥಳ ಸಿಕ್ಕಿದೆ',
    placeHint: 'ಹತ್ತಿರದ ಅಂಗಡಿ, ಸೇತುವೆ ಅಥವಾ ಊರಿನ ಹೆಸರು? (ಐಚ್ಛಿಕ)',
    addPhotoOptional: 'ಫೋಟೋ ತೆಗೆಯಿರಿ (ಐಚ್ಛಿಕ)',
    phoneOptional: 'ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆ (ಗೌಪ್ಯವಾಗಿ ಇಡಲಾಗುತ್ತದೆ)',
    sendHelpNow: 'ಈಗಲೇ ಅಪಘಾತ ಮಾಹಿತಿ ಕಳುಹಿಸಿ',
    sending: 'ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ...',
    helpSentTitle: 'ಮಾಹಿತಿ ತಲುಪಿದೆ!',
    helpSentVoice: 'ನಿಮ್ಮ ಅಪಘಾತ ವರದಿ ಕಳುಹಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಸುರಕ್ಷಿತವಾಗಿರಿ.',
    sendAnother: 'ಮತ್ತೊಂದು ವರದಿ ಕಳುಹಿಸಿ',
    navLabels: {
      easy_help: 'ಸುಲಭ ಸಾರ್ವಜನಿಕ ಸಹಾಯ',
      dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      public_report: 'ಸಾರ್ವಜನಿಕ ವರದಿ',
      cctv_monitoring: 'CCTV ವೀಕ್ಷಣೆ',
      vehicle_alert: 'ವಾಹನ ಎಚ್ಚರಿಕೆ',
      incident_management: 'ಘಟನೆ ನಿರ್ವಹಣೆ',
      ai_analysis: 'AI ವಿಶ್ಲೇಷಣೆ',
      ambulance_coordination: 'ಆಂಬ್ಯುಲೆನ್ಸ್ ಸಮನ್ವಯ',
      hospital_information: 'ಆಸ್ಪತ್ರೆ ಮಾಹಿತಿ',
      incident_map: 'ಘಟನೆ ನಕ್ಷೆ',
      about_project: 'ಯೋಜನೆ ಬಗ್ಗೆ',
    },
  },
  ta: {
    appName: 'ResQLink AI',
    tagline: 'ஒவ்வொரு நொடியும் முக்கியம். ஒவ்வொரு தகவலும் உயிர் காக்கும்.',
    easyModeBtn: 'எளிய உதவி',
    coordinatorModeBtn: 'கட்டுப்பாட்டு அறை',
    largeTextBtn: 'பெரிய எழுத்து',
    listenAloud: 'கேளுங்கள் (குரல் உதவி)',
    stopVoice: 'நிறுத்து',
    speakInstead: 'டைப் செய்யாமல் பேசுங்கள்',
    listening: 'கேட்கிறது... இப்போது பேசுங்கள்',
    callEmergencyBanner: 'இந்தியாவில் உடனடி அவசர அழைப்பு வேண்டுமா?',
    call112: '112 அழைக்கவும் (அவசரம்)',
    call108: '108 அழைக்கவும் (ஆம்புலன்ஸ்)',
    call1033: '1033 (நெடுஞ்சாலை)',
    easyTitle: '3 எளிய தட்டுகளில் விபத்தை தெரிவிக்கவும்',
    easySubtitle: 'படிக்கவோ டைப் செய்யவோ தேவையில்லை. படத்தைத் தட்டி அனுப்பவும்.',
    easyWelcomeVoice:
      'ரெஸ்க்யூலிங்கிற்கு வரவேற்கிறோம். விபத்து ஏற்பட்ட வாகனப் படத்தைத் தட்டி, காயம் ஏற்பட்டதா எனத் தேர்வு செய்து, இடத்தை அனுப்பவும்.',
    step1Title: '1. என்ன விபத்து நடந்தது?',
    step2Title: '2. யாருக்காவது காயமா?',
    step3Title: '3. இடத்தை பகிர்ந்து அனுப்பவும்',
    vehBike: 'பைக் / ஸ்கூட்டர்',
    vehCar: 'கார் / ஆட்டோ',
    vehWalk: 'நடந்து செல்பவர்',
    vehBus: 'பஸ் / லாரி',
    hurtYes: 'ஆம், காயம் உள்ளது',
    hurtUnconscious: 'மயக்கத்தில் உள்ளார்',
    hurtUnsure: 'தெரியவில்லை',
    hurtNo: 'காயம் இல்லை',
    useMyGps: 'என் தற்போதைய இடம் (GPS)',
    gpsLoading: 'இடம் தேடுகிறது...',
    gpsReady: 'இடம் தயார்',
    placeHint: 'அருகிலுள்ள கடை அல்லது பாலம் பெயர்? (விருப்பம்)',
    addPhotoOptional: 'புகைப்படம் சேர்க்க (விருப்பம்)',
    phoneOptional: 'தொலைபேசி எண் (ரகசியமாக வைக்கப்படும்)',
    sendHelpNow: 'விபத்து தகவலை உடனே அனுப்பவும்',
    sending: 'அனுப்புகிறது...',
    helpSentTitle: 'தகவல் அனுப்பப்பட்டது!',
    helpSentVoice: 'விபத்து தகவல் அனுப்பப்பட்டது. பாதுகாப்பாக இருங்கள்.',
    sendAnother: 'மற்றொரு தகவல் அனுப்பவும்',
    navLabels: {
      easy_help: 'எளிய பொது உதவி',
      dashboard: 'டாஷ்போர்டு',
      public_report: 'பொது விபத்து புகார்',
      cctv_monitoring: 'CCTV கண்காணிப்பு',
      vehicle_alert: 'வாகன எச்சரிக்கை',
      incident_management: 'விபத்து மேலாண்மை',
      ai_analysis: 'AI பகுப்பாய்வு',
      ambulance_coordination: 'ஆம்புலன்ஸ் ஒருங்கிணைப்பு',
      hospital_information: 'மருத்துவமனை தகவல்',
      incident_map: 'விபத்து வரைபடம்',
      about_project: 'திட்டம் பற்றி',
    },
  },
  te: {
    appName: 'ResQLink AI',
    tagline: 'ప్రతి క్షణం విలువైనది. ప్రతి సమాచారం ప్రాణం కాపాడుతుంది.',
    easyModeBtn: 'సులభ సహాయం',
    coordinatorModeBtn: 'కంట్రోల్ రూమ్',
    largeTextBtn: 'పెద్ద అక్షరాలు',
    listenAloud: 'వినండి (వాయిస్ సహాయం)',
    stopVoice: 'ఆపండి',
    speakInstead: 'టైప్ చేయకుండా మాట్లాడండి',
    listening: 'వింటోంది... ఇప్పుడు మాట్లాడండి',
    callEmergencyBanner: 'భారతదేశంలో తక్షణ అత్యవసర కాల్ కావాలా?',
    call112: '112 కాల్ చేయండి (అత్యవసరం)',
    call108: '108 కాల్ చేయండి (అంబులెన్స్)',
    call1033: '1033 (హైవే సహాయం)',
    easyTitle: '3 సులభ దశల్లో ప్రమాదాన్ని తెలపండి',
    easySubtitle: 'చదవడం లేదా టైప్ చేయడం అవసరం లేదు. చిత్రం నొక్కి పంపండి.',
    easyWelcomeVoice:
      'రెస్క్యూలింక్‌కు స్వాగతం. ప్రమాదాన్ని పంపడానికి వాహన చిత్రాన్ని నొక్కి, గాయాల స్థితిని ఎంచుకుని, మీ లోకేషన్ పంపండి.',
    step1Title: '1. ఏ వాహనం ప్రమాదానికి గురైంది?',
    step2Title: '2. ఎవరికైనా గాయాలయ్యాయా?',
    step3Title: '3. లోకేషన్ ఎంచుకుని పంపండి',
    vehBike: 'బైక్ / స్కూటర్',
    vehCar: 'కారు / ఆటో',
    vehWalk: 'నడిచే వ్యక్తి',
    vehBus: 'బస్సు / లారీ',
    hurtYes: 'అవును, గాయమైంది',
    hurtUnconscious: 'స్పృహ కోల్పోయారు',
    hurtUnsure: 'తెలియదు',
    hurtNo: 'గాయాలు లేవు',
    useMyGps: 'నా ప్రస్తుత లోకేషన్ (GPS)',
    gpsLoading: 'లోకేషన్ వెతుకుతోంది...',
    gpsReady: 'లోకేషన్ సిద్ధంగా ఉంది',
    placeHint: 'దగ్గరలోని షాపు లేదా వంతెన పేరు? (ఐచ్ఛికం)',
    addPhotoOptional: 'ఫోటో తీయండి (ఐచ్ఛికం)',
    phoneOptional: 'మీ ఫోన్ నంబర్ (రహస్యంగా ఉంచబడుతుంది)',
    sendHelpNow: 'ఇప్పుడే ప్రమాద సమాచారం పంపండి',
    sending: 'పంపుతోంది...',
    helpSentTitle: 'సమాచారం పంపబడింది!',
    helpSentVoice: 'మీ ప్రమాద సమాచారం పంపబడింది. దయచేసి సురక్షితంగా ఉండండి.',
    sendAnother: 'మరొక సమాచారం పంపండి',
    navLabels: {
      easy_help: 'సులభ ప్రజా సహాయం',
      dashboard: 'డ్యాష్‌బోర్డ్',
      public_report: 'ప్రజా ప్రమాద నివేదిక',
      cctv_monitoring: 'CCTV పర్యవేక్షణ',
      vehicle_alert: 'వాహన అలర్ట్',
      incident_management: 'ఘటన నిర్వహణ',
      ai_analysis: 'AI విశ్లేషణ',
      ambulance_coordination: 'అంబులెన్స్ సమన్వయం',
      hospital_information: 'ఆసుపత్రి సమాచారం',
      incident_map: 'ప్రమాద మ్యాప్',
      about_project: 'ప్రాజెక్ట్ గురించి',
    },
  },
  mr: {
    appName: 'ResQLink AI',
    tagline: 'प्रत्येक सेकंद महत्त्वाचा. प्रत्येक सूचना मोलाची.',
    easyModeBtn: 'सोपी मदत',
    coordinatorModeBtn: 'नियंत्रण कक्ष',
    largeTextBtn: 'मोठे अक्षर',
    listenAloud: 'ऐका (आवाज मदत)',
    stopVoice: 'आवाज थांबवा',
    speakInstead: 'लिहिण्याऐवजी बोला',
    listening: 'ऐकत आहे... आता बोला',
    callEmergencyBanner: 'भारतात तातडीचा आपत्कालीन कॉल हवा आहे का?',
    call112: '112 वर कॉल करा (आपत्कालीन)',
    call108: '108 वर कॉल करा (रुग्णवाहिका)',
    call1033: '1033 (महामार्ग मदत)',
    easyTitle: '3 सोप्या पायऱ्यांमध्ये अपघाताची माहिती द्या',
    easySubtitle: 'वाचण्याची किंवा टाईप करण्याची गरज नाही. चित्र दाबा आणि पाठवा.',
    easyWelcomeVoice:
      'रेस्क्यूलिंकमध्ये स्वागत आहे. अपघात कळवण्यासाठी वाहन निवडा, जखमी स्थिती निवडा, तुमचे ठिकाण दाबा आणि लाल बटण दाबा.',
    step1Title: '1. कशाचा अपघात झाला?',
    step2Title: '2. कोणी जखमी आहे का?',
    step3Title: '3. ठिकाण शेअर करा आणि पाठवा',
    vehBike: 'बाईक / स्कूटर',
    vehCar: 'कार / रिक्षा',
    vehWalk: 'पादचारी',
    vehBus: 'बस / ट्रक',
    hurtYes: 'हो, जखमी आहे',
    hurtUnconscious: 'व्यक्ती बेशुद्ध आहे',
    hurtUnsure: 'माहित नाही',
    hurtNo: 'कोणी जखमी नाही',
    useMyGps: 'माझे सध्याचे ठिकाण घ्या (GPS)',
    gpsLoading: 'ठिकाण शोधत आहे...',
    gpsReady: 'ठिकाण मिळाले',
    placeHint: 'जवळचे दुकान, पूल किंवा गाव? (ऐच्छिक)',
    addPhotoOptional: 'फोटो जोडा (ऐच्छिक)',
    phoneOptional: 'तुमचा फोन नंबर (गुप्त ठेवला जाईल)',
    sendHelpNow: 'त्वरित अपघात सूचना पाठवा',
    sending: 'पाठवत आहे...',
    helpSentTitle: 'सूचना नियंत्रण कक्षाकडे पाठवली!',
    helpSentVoice: 'तुमची अपघात सूचना पाठवली आहे. कृपया सुरक्षित रहा.',
    sendAnother: 'आणखी एक सूचना पाठवा',
    navLabels: {
      easy_help: 'सोपी नागरिक मदत',
      dashboard: 'डॅशबोर्ड',
      public_report: 'सार्वजनिक अपघात नोंद',
      cctv_monitoring: 'CCTV देखरेख',
      vehicle_alert: 'वाहन अलर्ट सिमुलेशन',
      incident_management: 'घटना व्यवस्थापन',
      ai_analysis: 'AI विश्लेषण',
      ambulance_coordination: 'रुग्णवाहिका समन्वय',
      hospital_information: 'रुग्णालय माहिती',
      incident_map: 'अपघात नकाशा',
      about_project: 'प्रकल्पाविषयी',
    },
  },
  bn: {
    appName: 'ResQLink AI',
    tagline: 'প্রতিটি সেকেন্ড মূল্যবান। প্রতিটি সতর্কতা জীবন বাঁচায়।',
    easyModeBtn: 'সহজ সহায়তা',
    coordinatorModeBtn: 'কন্ট্রোল রুম',
    largeTextBtn: 'বড় লেখা',
    listenAloud: 'শুনুন (ভয়েস সাহায্য)',
    stopVoice: 'থামান',
    speakInstead: 'টাইপ না করে বলুন',
    listening: 'শুনছি... এখন বলুন',
    callEmergencyBanner: 'ভারতে তাৎক্ষণিক জরুরি কল প্রয়োজন?',
    call112: '112 কল করুন (জরুরি)',
    call108: '108 কল করুন (অ্যাম্বুলেন্স)',
    call1033: '1033 (হাইওয়ে সাহায্য)',
    easyTitle: '৩টি সহজ ধাপে দুর্ঘটনার খবর দিন',
    easySubtitle: 'পড়া বা লেখার দরকার নেই। ছবিতে ট্যাপ করে পাঠিয়ে দিন।',
    easyWelcomeVoice:
      'রেসকিউলিঙ্কে স্বাগতম। দুর্ঘটনার খবর দিতে গাড়ির ছবি বাছুন, কেউ আহত কিনা জানান, লোকেশন চাপুন এবং লাল বাটনে পাঠান।',
    step1Title: '১. কীসের দুর্ঘটনা হয়েছে?',
    step2Title: '২. কেউ কি আহত হয়েছে?',
    step3Title: '৩. লোকেশন দিয়ে পাঠান',
    vehBike: 'বাইক / স্কুটার',
    vehCar: 'গাড়ি / অটো',
    vehWalk: 'পথচারী',
    vehBus: 'বাস / ট্রাক',
    hurtYes: 'হ্যাঁ, আহত হয়েছে',
    hurtUnconscious: 'অজ্ঞান হয়ে আছে',
    hurtUnsure: 'জানি না',
    hurtNo: 'কেউ আহত নয়',
    useMyGps: 'আমার বর্তমান লোকেশন (GPS)',
    gpsLoading: 'লোকেশন খোঁজা হচ্ছে...',
    gpsReady: 'লোকেশন পাওয়া গেছে',
    placeHint: 'কাছের দোকান, সেতু বা গ্রামের নাম? (ঐচ্ছিক)',
    addPhotoOptional: 'ছবি যোগ করুন (ঐচ্ছিক)',
    phoneOptional: 'আপনার ফোন নম্বর (গোপন রাখা হবে)',
    sendHelpNow: 'এখনই দুর্ঘটনার খবর পাঠান',
    sending: 'পাঠানো হচ্ছে...',
    helpSentTitle: 'খবর পাঠানো হয়েছে!',
    helpSentVoice: 'আপনার দুর্ঘটনার খবর পাঠানো হয়েছে। নিরাপদ স্থানে থাকুন।',
    sendAnother: 'আরেকটি খবর পাঠান',
    navLabels: {
      easy_help: 'সহজ জনসহায়তা',
      dashboard: 'ড্যাশবোর্ড',
      public_report: 'পাবলিক দুর্ঘটনা রিপোর্ট',
      cctv_monitoring: 'CCTV পর্যবেক্ষণ',
      vehicle_alert: 'গাড়ি অ্যালার্ট সিমুলেশন',
      incident_management: 'ঘটনা ব্যবস্থাপনা',
      ai_analysis: 'AI বিশ্লেষণ',
      ambulance_coordination: 'অ্যাম্বুলেন্স সমন্বয়',
      hospital_information: 'হাসপাতাল তথ্য',
      incident_map: 'দুর্ঘটনা মানচিত্র',
      about_project: 'প্রকল্প তথ্য',
    },
  },
};

export function speakAloud(text: string, langCode: IndianLanguageCode, onDone?: () => void) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onDone) onDone();
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const langObj = INDIAN_LANGUAGES.find((l) => l.code === langCode) || INDIAN_LANGUAGES[0];
  utter.lang = langObj.speechLocale;
  utter.rate = 0.92;
  utter.onend = () => {
    if (onDone) onDone();
  };
  utter.onerror = () => {
    if (onDone) onDone();
  };
  window.speechSynthesis.speak(utter);
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
