/**
 * Strongly typed bilingual dictionary (English + natural Telugu).
 * Zero external i18n dependencies.
 */

export type AppLanguage = "en" | "te";

export interface TranslationStrings {
  header: {
    brandSubtitle: string;
    onDeviceVideo: string;
    aiCalibration: string;
    history: string;
    signIn: string;
    synced: string;
    liveBadge: string;
  };
  landing: {
    privacyBadge: string;
    headlineStart: string;
    headlineAccent: string;
    subtitle: string;
    startCta: string;
    viewLatest: string;
    bulletCard: string;
    bulletNoAccount: string;
    bulletSteps: string;
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step3Title: string;
    step3Desc: string;
    pillVoiceTitle: string;
    pillVoiceDesc: string;
    pillRemoteTitle: string;
    pillRemoteDesc: string;
    pillContrastTitle: string;
    pillContrastDesc: string;
    pillAstigTitle: string;
    pillAstigDesc: string;
    howItWorks: string;
  };
  calibration: {
    step1: string;
    step2: string;
    step3: string;
    cardTitle: string;
    cardSubtitle: string;
    diagSubtitle: string;
    modeCard: string;
    modeDiagonal: string;
    holdCardHint: string;
    matchesCardNext: string;
    confirmScreenPrefix: string;
    confirmScreenSuffix: string;
    back: string;
    cuePosition: string;
    cueCenter: string;
    cueRelaxEyes: string;
    cueMoveBackPrefix: string;
    cueMoveBackSuffix: string;
    cueMoveCloserPrefix: string;
    cueMoveCloserSuffix: string;
    cueAddLight: string;
    cueReduceGlare: string;
    cuePerfect: string;
    manualFallbackTitle: string;
    startVisionCheck: string;
  };
  test: {
    leftEye: string;
    rightEye: string;
    eye1Of2: string;
    eye2Of2: string;
    prepLeftTitle: string;
    prepRightTitle: string;
    coverRightPrompt: string;
    coverLeftPrompt: string;
    glassesHint: string;
    startLeftBtn: string;
    startRightBtn: string;
    enableMic: string;
    voiceOn: string;
    startingMic: string;
    tryAgain: string;
    noVoice: string;
    remote: string;
    phoneLive: string;
    exit: string;
    skipBtn: string;
    padHint: string;
    micLivePrefix: string;
    heardPrefix: string;
    clickingPrefix: string;
    remoteStartLeftCta: string;
    remoteStartRightCta: string;
    remoteSwitchTitle: string;
    remotePrepLeftInst: string;
    remotePrepRightInst: string;
    remoteAcuityInst: string;
  };
  duochrome: {
    badgePrefix: string;
    eyebrow: string;
    title: string;
    coverPrefix: string;
    coverSuffix: string;
    redSharper: string;
    greenSharper: string;
    bothEqual: string;
    notSure: string;
    skip: string;
  };
  near: {
    badge: string;
    eyebrow: string;
    title: string;
    desc: string;
    startBtn: string;
    skipNext: string;
    shapePrefix: string;
    remoteStartCta: string;
  };
  contrast: {
    badge: string;
    eyebrow: string;
    title: string;
    desc: string;
    startBtn: string;
    skipNext: string;
    remoteStartCta: string;
  };
  astigmatism: {
    badge: string;
    eyebrow: string;
    title: string;
    desc: string;
    allEqual: string;
    submitPrefix: string;
    skipToReport: string;
    remoteInstruction: string;
    tapAnglesHint: string;
    confirmSelected: string;
  };
  report: {
    badge: string;
    title: string;
    disclaimerStrong: string;
    disclaimerBody: string;
    shareCosmic: string;
    downloadClinicalPdf: string;
    exportJson: string;
    printPdf: string;
    newCheck: string;
    summaryTab: string;
    clinicalTab: string;
    cameraVerified: string;
    manualDistance: string;
    reminderTitle: string;
    reminderDesc: string;
    addGoogleCal: string;
    downloadIcs: string;
    reminderSavedNote: string;
    pdfDownloading: string;
  };
  remote: {
    appTitle: string;
    unpairedTitle: string;
    unpairedDesc: string;
    realtimeLive: string;
    sseLive: string;
    connecting: string;
    voiceModeLabel: string;
    voiceOnLabel: string;
    voiceUnavailable: string;
    voiceUnsupported: string;
    sentLabel: string;
    liveSynced: string;
    waitingDesc: string;
    syncStage: string;
    completeTitle: string;
    completeDesc: string;
    completeFooter: string;
    cantSeeSkip: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, TranslationStrings> = {
  en: {
    header: {
      brandSubtitle: "Private AI Vision Screening",
      onDeviceVideo: "100% On-Device Video",
      aiCalibration: "AI Calibration",
      history: "History",
      signIn: "Sign In",
      synced: "Synced",
      liveBadge: "OptiAI · Live",
    },
    landing: {
      privacyBadge: "Private · Runs 100% on your device",
      headlineStart: "Check your eyesight power with",
      headlineAccent: "lab-grade precision.",
      subtitle:
        "Estimate your eye power (−D / +D), astigmatism axis, and low-light contrast in ~3 minutes — calibrated strictly to your real screen and distance.",
      startCta: "Start Free Vision Check",
      viewLatest: "View Latest Results",
      bulletCard: "Just bring any bank or ID card",
      bulletNoAccount: "No account or uploads",
      bulletSteps: "Estimated −D / +D in 0.25 D steps",
      step1Title: "Match Screen Size",
      step1Desc:
        "Hold a bank or ID card to the outline so every letter stays razor-sharp and physically exact.",
      step2Title: "Distance & Quick Profile",
      step2Desc:
        "Our green camera ring confirms posture and suggests your screen's sharpest distance.",
      step3Title: "Get Power Estimate",
      step3Desc:
        "Prescription-style OD/OS screening card with estimated −D/+D power, axis, and clinical deep dive.",
      pillVoiceTitle: "Voice Answers",
      pillVoiceDesc: "Speak directions hands-free",
      pillRemoteTitle: "Phone Remote",
      pillRemoteDesc: "Stand back 2–3 meters via QR",
      pillContrastTitle: "Contrast Check",
      pillContrastDesc: "Night & glare sensitivity",
      pillAstigTitle: "Astigmatism Dial",
      pillAstigDesc: "Spot uneven line sharpness",
      howItWorks: "How OptiAI calculates your estimate (Clinical Science)",
    },
    calibration: {
      step1: "Screen Size",
      step2: "Camera & Distance",
      step3: "Vision Check",
      cardTitle: "Calibrate your screen scale",
      cardSubtitle: "Place any card flat against the outline and slide until edges match cleanly.",
      diagSubtitle:
        "Don't have a card handy? Enter your display's diagonal size in inches for instant optical scaling.",
      modeCard: "I Have a Card (Best Accuracy)",
      modeDiagonal: "No Card? Enter Screen Size",
      holdCardHint: "Hold card flush here",
      matchesCardNext: "Matches My Card — Next",
      confirmScreenPrefix: "Confirm",
      confirmScreenSuffix: "Screen — Next",
      back: "Back",
      cuePosition: "Position your face",
      cueCenter: "Center your face",
      cueRelaxEyes: "Relax your eyes",
      cueMoveBackPrefix: "Move ",
      cueMoveBackSuffix: " cm back",
      cueMoveCloserPrefix: "Move ",
      cueMoveCloserSuffix: " cm closer",
      cueAddLight: "Add room light",
      cueReduceGlare: "Reduce bright glare",
      cuePerfect: "Perfect — hold steady",
      manualFallbackTitle: "No Camera? Manual Distance",
      startVisionCheck: "Start Vision Check",
    },
    test: {
      leftEye: "Left Eye (OS)",
      rightEye: "Right Eye (OD)",
      eye1Of2: "Eye 1 of 2",
      eye2Of2: "Eye 2 of 2",
      prepLeftTitle: "Now check your Left Eye",
      prepRightTitle: "Switch to your Right Eye",
      coverRightPrompt: "Gently cover your RIGHT eye with your palm or a card — don't press on your eyelid. Keep both eyes relaxed.",
      coverLeftPrompt: "Gently cover your LEFT eye with your palm or a card — don't press on your eyelid. Keep both eyes relaxed.",
      glassesHint: "Keep your usual glasses or contacts on to check how well they work.",
      startLeftBtn: "I'm Ready — Start Left Eye",
      startRightBtn: "I'm Ready — Start Right Eye",
      enableMic: "Enable Mic",
      voiceOn: "Voice On",
      startingMic: "Starting Mic…",
      tryAgain: "Try Again",
      noVoice: "No Voice",
      remote: "Remote",
      phoneLive: "Phone Live",
      exit: "Exit",
      skipBtn: "Can't See / Skip (Space)",
      padHint: "Say W, M, E, 3 — or Up, Down, Left, Right",
      micLivePrefix: "Listening…",
      heardPrefix: "Heard",
      clickingPrefix: "Clicking",
      remoteStartLeftCta: "Start Left Eye (OS)",
      remoteStartRightCta: "Start Right Eye (OD)",
      remoteSwitchTitle: "Switch to Right Eye",
      remotePrepLeftInst: "Cover your Right Eye and tap Start Left Eye",
      remotePrepRightInst: "Cover your Left Eye and tap Start Right Eye",
      remoteAcuityInst: "Match the open side of the E — say W, M, E, 3",
    },
    duochrome: {
      badgePrefix: "Red–Green Balance Check",
      eyebrow: "Helps distinguish minus (−) vs plus (+) power · ~15 seconds",
      title: "Which side looks sharper and darker?",
      coverPrefix: "Gently cover your ",
      coverSuffix: " eye. Look at the black rings on each color and pick the clearer side.",
      redSharper: "Red is sharper",
      greenSharper: "Green is sharper",
      bothEqual: "Both look equally sharp",
      notSure: "Not sure",
      skip: "Skip",
    },
    near: {
      badge: "Near Reading Check (40 cm)",
      eyebrow: "Detects Plus (+) & Reading Power · ~25 seconds",
      title: "Quick Near Vision Check",
      desc: "Keep both eyes open and hold your head comfortably at 40 cm (~16 inches / forearm length) from the screen — just like reading a book or phone.",
      startBtn: "Start Near Check (6 quick shapes)",
      skipNext: "Skip to next step",
      shapePrefix: "Shape",
      remoteStartCta: "Start Near Check (40 cm)",
    },
    contrast: {
      badge: "Contrast Sensitivity",
      eyebrow: "Quick Check · ~45 seconds",
      title: "Low-Light & Contrast Check",
      desc: "Keep both eyes open. We'll show a large letter E that gradually fades into lighter grey. This helps spot glare or night-vision sensitivity issues.",
      startBtn: "Start Contrast Check",
      skipNext: "Skip to next step",
      remoteStartCta: "Start Contrast Check",
    },
    astigmatism: {
      badge: "Astigmatism Dial Check",
      eyebrow: "Final Quick Check · ~20 seconds",
      title: "Do any lines look darker or sharper?",
      desc: "Look comfortably at the center dot with both eyes open. Tap any spoke that clearly stands out — or choose below if they all look identical.",
      allEqual: "All lines look equally sharp",
      submitPrefix: "Submit Selected",
      skipToReport: "Skip to Report",
      remoteInstruction: "Tap any darker lines, or All Lines Look Equally Sharp",
      tapAnglesHint: "Or tap any darker / sharper meridian lines",
      confirmSelected: "Confirm Selected Lines",
    },
    report: {
      badge: "Power Screening Estimate",
      title: "Estimated Eyesight Power & Summary",
      disclaimerStrong: "AI-Estimated Refractive Power (Screening Only) —",
      disclaimerBody:
        "Based on optical defocus modeling. Always confirm final lens power with a licensed optometrist before buying glasses.",
      shareCosmic: "Share Cosmic Card",
      downloadClinicalPdf: "Download Clinical PDF",
      exportJson: "Export",
      printPdf: "Print",
      newCheck: "New Check",
      summaryTab: "Estimated Power Card",
      clinicalTab: "Clinical Deep Dive",
      cameraVerified: "Camera-Verified",
      manualDistance: "Manual Distance",
      reminderTitle: "Track Vision Drift — Remind Me in 3 Months",
      reminderDesc:
        "Save a quick 15-minute follow-up check 90 days from today so you can track eyesight changes over time.",
      addGoogleCal: "Add to Google Calendar",
      downloadIcs: "Download .ics Reminder",
      reminderSavedNote: "3-month calendar reminder downloaded!",
      pdfDownloading: "Generating PDF…",
    },
    remote: {
      appTitle: "OptiAI Remote",
      unpairedTitle: "OptiAI Mobile Remote",
      unpairedDesc:
        "Scan the QR code from your computer screen to link this phone as a wireless vision-test controller.",
      realtimeLive: "Realtime Live",
      sseLive: "SSE Live",
      connecting: "Connecting",
      voiceModeLabel: "Voice Mode (W / M / E / 3)",
      voiceOnLabel: "Voice Mode On",
      voiceUnavailable: "Voice Unavailable — Try Again",
      voiceUnsupported: "Voice Unsupported",
      sentLabel: "Sent",
      liveSynced: "Live synced with host screen",
      waitingDesc:
        "Ready when you are — your controls will automatically switch as each step starts on your screen.",
      syncStage: "Sync Current Stage",
      completeTitle: "Screening Complete!",
      completeDesc:
        "Head back to your main screen to view your estimated Power Card and collectible Cosmic Vision Certificate.",
      completeFooter: "OptiAI Screening Finished",
      cantSeeSkip: "Can't See / Skip",
    },
  },
  te: {
    header: {
      brandSubtitle: "ప్రైవేట్ AI కంటి చూపు పరీక్ష",
      onDeviceVideo: "100% మీ పరికరంలోనే వీడియో",
      aiCalibration: "AI కాలిబ్రేషన్",
      history: "చరిత్ర",
      signIn: "సైన్ ఇన్",
      synced: "సింక్ అయింది",
      liveBadge: "OptiAI · లైవ్",
    },
    landing: {
      privacyBadge: "ప్రైవేట్ · 100% మీ ఫోన్/ల్యాప్‌టాప్‌లోనే పనిచేస్తుంది",
      headlineStart: "ఖచ్చితమైన పద్ధతిలో",
      headlineAccent: "మీ కంటి పవర్ తెలుసుకోండి.",
      subtitle:
        "కేవలం 3 నిమిషాల్లో మీ కంటి పవర్ (−D / +D), ఆస్టిగ్మాటిజం యాక్సిస్ మరియు తక్కువ వెలుతురు చూపును మీ స్క్రీన్ పరిమాణం ఆధారంగా అంచనా వేయండి.",
      startCta: "ఉచిత కంటి పరీక్ష ప్రారంభించండి",
      viewLatest: "చివరి ఫలితాలు చూడండి",
      bulletCard: "ఏదైనా బ్యాంక్ / ఆధార్ కార్డ్ ఉంటే సరిపోతుంది",
      bulletNoAccount: "అకౌంట్ లేదా ఫోటో అప్‌లోడ్ అవసరం లేదు",
      bulletSteps: "0.25 D దశలలో −D / +D అంచనా",
      step1Title: "స్క్రీన్ పరిమాణం సెట్ చేయండి",
      step1Desc:
        "అక్షరాలు ఖచ్చితమైన పరిమాణంలో కనిపించేలా బ్యాంక్/ID కార్డ్‌ను బాక్స్‌కు సరిపోల్చండి.",
      step2Title: "దూరం & చిన్న వివరాలు",
      step2Desc:
        "కెమెరా రింగ్ ఆకుపచ్చగా మారి మీ కూర్చునే భంగిమ మరియు సరైన దూరాన్ని చూపిస్తుంది.",
      step3Title: "కంటి పవర్ అంచనా పొందండి",
      step3Desc:
        "కుడి/ఎడమ కళ్ళ పవర్ (−D/+D), యాక్సిస్ మరియు క్లినికల్ నివేదికను వెంటనే పొందండి.",
      pillVoiceTitle: "మాటలతో సమాధానం",
      pillVoiceDesc: "పైకి, కిందికి, ఎడమ, కుడి అని చెప్పండి",
      pillRemoteTitle: "ఫోన్ రిమోట్",
      pillRemoteDesc: "QR కోడ్ ద్వారా 2–3 మీ. దూరం నుంచే పరీక్ష",
      pillContrastTitle: "కాంట్రాస్ట్ చెక్",
      pillContrastDesc: "రాత్రి & మసక వెలుతురు చూపు పరీక్ష",
      pillAstigTitle: "ఆస్టిగ్మాటిజం డయల్",
      pillAstigDesc: "గీతల స్పష్టతలోని తేడాలను గుర్తించండి",
      howItWorks: "OptiAI మీ అంచనాను ఎలా లెక్కిస్తుంది? (క్లినికల్ సైన్స్)",
    },
    calibration: {
      step1: "స్క్రీన్ పరిమాణం",
      step2: "కెమెరా & దూరం",
      step3: "కంటి పరీక్ష",
      cardTitle: "మీ స్క్రీన్ స్కేల్‌ను సెట్ చేయండి",
      cardSubtitle: "ఏదైనా కార్డ్‌ను స్క్రీన్‌పై పెట్టి అంచులు సరిపోయే వరకు స్లైడర్‌ను జరపండి.",
      diagSubtitle:
        "కార్డ్ దగ్గర లేదా? మీ స్క్రీన్ డయాగనల్ సైజ్‌ను ఇంచుల్లో నమోదు చేయండి.",
      modeCard: "నా దగ్గర కార్డ్ ఉంది (అత్యుత్తమ ఖచ్చితత్వం)",
      modeDiagonal: "కార్డ్ లేదా? స్క్రీన్ సైజ్ ఇవ్వండి",
      holdCardHint: "కార్డ్‌ను ఇక్కడ సరిగ్గా ఉంచండి",
      matchesCardNext: "సరిపోయింది — ముందుకు వెళ్లండి",
      confirmScreenPrefix: "నిర్ధారించండి:",
      confirmScreenSuffix: "స్క్రీన్ — ముందుకు",
      back: "వెనక్కి",
      cuePosition: "మీ ముఖాన్ని చూపించండి",
      cueCenter: "ముఖాన్ని మధ్యలో ఉంచండి",
      cueRelaxEyes: "కళ్ళు రిలాక్స్ చేయండి",
      cueMoveBackPrefix: "",
      cueMoveBackSuffix: " cm వెనక్కి జరగండి",
      cueMoveCloserPrefix: "",
      cueMoveCloserSuffix: " cm దగ్గరకు రండి",
      cueAddLight: "లైటింగ్ పెంచండి",
      cueReduceGlare: "ఎక్కువ వెలుతురు తగ్గించండి",
      cuePerfect: "చాలా బాగుంది — కదలకుండా ఉండండి",
      manualFallbackTitle: "కెమెరా లేదా? దూరం మీరే ఇవ్వండి",
      startVisionCheck: "కంటి పరీక్ష ప్రారంభించండి",
    },
    test: {
      leftEye: "ఎడమ కన్ను (OS)",
      rightEye: "కుడి కన్ను (OD)",
      eye1Of2: "1వ కన్ను / 2",
      eye2Of2: "2వ కన్ను / 2",
      prepLeftTitle: "ఇప్పుడు మీ ఎడమ కన్ను పరీక్షించండి",
      prepRightTitle: "ఇప్పుడు మీ కుడి కన్ను పరీక్షించండి",
      coverRightPrompt: "మీ కుడి కన్నును అరచేతితో మెల్లగా మూయండి — కంటిపై ఒత్తిడి పెట్టకండి. రెండు కళ్ళను రిలాక్స్‌గా ఉంచండి.",
      coverLeftPrompt: "మీ ఎడమ కన్నును అరచేతితో మెల్లగా మూయండి — కంటిపై ఒత్తిడి పెట్టకండి. రెండు కళ్ళను రిలాక్స్‌గా ఉంచండి.",
      glassesHint: "మీరు వాడే కళ్ళద్దాలు ఉంటే వాటితోనే పరీక్ష చేయండి.",
      startLeftBtn: "సిద్ధంగా ఉన్నాను — ఎడమ కన్ను ప్రారంభించండి",
      startRightBtn: "సిద్ధంగా ఉన్నాను — కుడి కన్ను ప్రారంభించండి",
      enableMic: "మైక్ ఆన్ చేయండి",
      voiceOn: "వాయిస్ ఆన్",
      startingMic: "మైక్ మొదలవుతోంది…",
      tryAgain: "మళ్లీ ప్రయత్నించండి",
      noVoice: "వాయిస్ లేదు",
      remote: "రిమోట్",
      phoneLive: "ఫోన్ లైవ్",
      exit: "నిష్క్రమించు",
      skipBtn: "కనిపించడం లేదు / స్కిప్ (Space)",
      padHint: "పైకి, కిందికి, ఎడమ, కుడి — లేదా W, M, E, 3 చెప్పండి",
      micLivePrefix: "వింటున్నాను…",
      heardPrefix: "విన్నది",
      clickingPrefix: "నొక్కుతోంది",
      remoteStartLeftCta: "ఎడమ కన్ను ప్రారంభించండి",
      remoteStartRightCta: "కుడి కన్ను ప్రారంభించండి",
      remoteSwitchTitle: "కుడి కన్నుకు మారండి",
      remotePrepLeftInst: "కుడి కన్ను మూసి ఎడమ కన్ను ప్రారంభించండి",
      remotePrepRightInst: "ఎడమ కన్ను మూసి కుడి కన్ను ప్రారంభించండి",
      remoteAcuityInst: "E తెరుచుకున్న వైపు చెప్పండి — పైకి/కిందికి/ఎడమ/కుడి లేదా W, M, E, 3",
    },
    duochrome: {
      badgePrefix: "ఎరుపు–ఆకుపచ్చ బ్యాలెన్స్ చెక్",
      eyebrow: "మైనస్ (−) మరియు ప్లస్ (+) పవర్‌ను గుర్తిస్తుంది · ~15 సెకన్లు",
      title: "ఏ వైపు నల్ల రింగులు ఎక్కువ స్పష్టంగా ఉన్నాయి?",
      coverPrefix: "మీ ",
      coverSuffix: " కన్నును మెల్లగా మూసి, ఏ రంగులో రింగులు స్పష్టంగా ఉన్నాయో ఎంచుకోండి.",
      redSharper: "ఎరుపు స్పష్టంగా ఉంది",
      greenSharper: "ఆకుపచ్చ స్పష్టంగా ఉంది",
      bothEqual: "రెండూ సమానం",
      notSure: "ఖచ్చితంగా తెలియదు",
      skip: "స్కిప్",
    },
    near: {
      badge: "దగ్గర చూపు పరీక్ష (40 cm)",
      eyebrow: "ప్లస్ (+) & రీడింగ్ పవర్ గుర్తిస్తుంది · ~25 సెకన్లు",
      title: "దగ్గరగా చదివే చూపు పరీక్ష",
      desc: "రెండు కళ్ళు తెరిచి పుస్తకం చదివినట్లు స్క్రీన్ నుండి 40 cm దూరంలో సౌకర్యంగా ఉండండి.",
      startBtn: "దగ్గర చూపు పరీక్ష ప్రారంభించండి",
      skipNext: "తదుపరి దశకు వెళ్లండి",
      shapePrefix: "ఆకారం",
      remoteStartCta: "దగ్గర చూపు ప్రారంభించండి (40 cm)",
    },
    contrast: {
      badge: "కాంట్రాస్ట్ సెన్సిటివిటీ",
      eyebrow: "చిన్న పరీక్ష · ~45 సెకన్లు",
      title: "తక్కువ వెలుతురు & కాంట్రాస్ట్ చెక్",
      desc: "రెండు కళ్ళు తెరిచి ఉంచండి. పెద్ద E అక్షరం క్రమంగా లేత బూడిద రంగులోకి మారుతుంది.",
      startBtn: "కాంట్రాస్ట్ చెక్ ప్రారంభించండి",
      skipNext: "తదుపరి దశకు వెళ్లండి",
      remoteStartCta: "కాంట్రాస్ట్ చెక్ ప్రారంభించండి",
    },
    astigmatism: {
      badge: "ఆస్టిగ్మాటిజం డయల్ చెక్",
      eyebrow: "చివరి చిన్న పరీక్ష · ~20 సెకన్లు",
      title: "ఏవైనా గీతలు ఎక్కువ నల్లగా లేదా స్పష్టంగా ఉన్నాయా?",
      desc: "రెండు కళ్ళతో మధ్య చుక్కవైపు చూడండి. ఎక్కువ స్పష్టంగా కనిపించే గీతలపై నొక్కండి లేదా అన్నీ సమానంగా ఉంటే కింద ఎంచుకోండి.",
      allEqual: "అన్ని గీతలు సమానంగా ఉన్నాయి",
      submitPrefix: "ఎంచుకున్నవి పంపండి",
      skipToReport: "రిపోర్ట్‌కు వెళ్లండి",
      remoteInstruction: "స్పష్టమైన గీతలు నొక్కండి లేదా అన్ని గీతలు సమానంగా ఉన్నాయి నొక్కండి",
      tapAnglesHint: "లేదా ఎక్కువ స్పష్టమైన గీతల కోణాలను ఎంచుకోండి",
      confirmSelected: "ఎంచుకున్న గీతలను నిర్ధారించండి",
    },
    report: {
      badge: "కంటి పవర్ అంచనా",
      title: "అంచనా వేసిన కంటి పవర్ & నివేదిక",
      disclaimerStrong: "AI అంచనా వేసిన కంటి పవర్ (స్క్రీనింగ్ మాత్రమే) —",
      disclaimerBody:
        "ఇది ఆప్టికల్ మోడలింగ్ ఆధారిత అంచనా మాత్రమే. కళ్ళద్దాలు కొనుగోలు చేసే ముందు తప్పనిసరిగా కంటి వైద్యుని (optometrist) వద్ద నిర్ధారించుకోండి.",
      shareCosmic: "కాస్మిక్ కార్డ్ షేర్ చేయండి",
      downloadClinicalPdf: "క్లినికల్ PDF డౌన్‌లోడ్",
      exportJson: "ఎక్స్‌పోర్ట్",
      printPdf: "ప్రింట్",
      newCheck: "కొత్త పరీక్ష",
      summaryTab: "కంటి పవర్ కార్డ్",
      clinicalTab: "క్లినికల్ వివరాలు",
      cameraVerified: "కెమెరా ధృవీకృతం",
      manualDistance: "మాన్యువల్ దూరం",
      reminderTitle: "3 నెలల తర్వాత మళ్లీ కంటి పరీక్ష రిమైండర్",
      reminderDesc:
        "మీ కంటి చూపులో మార్పులను గమనించడానికి 90 రోజుల తర్వాత 15 నిమిషాల రిమైండర్‌ను మీ క్యాలెండర్‌లో సేవ్ చేసుకోండి.",
      addGoogleCal: "Google Calendar లో సేవ్ చేయండి",
      downloadIcs: ".ics రిమైండర్ డౌన్‌లోడ్",
      reminderSavedNote: "3 నెలల క్యాలెండర్ రిమైండర్ డౌన్‌లోడ్ అయింది!",
      pdfDownloading: "PDF సిద్ధమవుతోంది…",
    },
    remote: {
      appTitle: "OptiAI రిమోట్",
      unpairedTitle: "OptiAI మొబైల్ రిమోట్",
      unpairedDesc:
        "ఈ ఫోన్‌ను వైర్‌లెస్ రిమోట్‌గా కనెక్ట్ చేయడానికి మీ కంప్యూటర్ స్క్రీన్‌పై ఉన్న QR కోడ్‌ను స్కాన్ చేయండి.",
      realtimeLive: "రియల్‌టైమ్ లైవ్",
      sseLive: "SSE లైవ్",
      connecting: "కనెక్ట్ అవుతోంది",
      voiceModeLabel: "వాయిస్ మోడ్ (పైకి / కిందికి / ఎడమ / కుడి)",
      voiceOnLabel: "వాయిస్ మోడ్ ఆన్",
      voiceUnavailable: "వాయిస్ అందుబాటులో లేదు — మళ్లీ ప్రయత్నించండి",
      voiceUnsupported: "వాయిస్ సపోర్ట్ లేదు",
      sentLabel: "పంపింది",
      liveSynced: "ప్రధాన స్క్రీన్‌తో లైవ్‌గా సింక్ అయింది",
      waitingDesc:
        "ప్రధాన స్క్రీన్‌పై పరీక్ష ప్రారంభం కాగానే కంట్రోల్స్ ఇక్కడ మారుతాయి.",
      syncStage: "ప్రస్తుత దశను సింక్ చేయండి",
      completeTitle: "పరీక్ష పూర్తయింది!",
      completeDesc:
        "మీ అంచనా కంటి పవర్ కార్డ్ మరియు కాస్మిక్ సర్టిఫికెట్ చూడటానికి ప్రధాన స్క్రీన్‌ను చూడండి.",
      completeFooter: "OptiAI పరీక్ష పూర్తయింది",
      cantSeeSkip: "కనిపించడం లేదు / స్కిప్",
    },
  },
};
