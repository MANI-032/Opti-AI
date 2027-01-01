import type { AppLanguage } from "@/lib/i18n/translations";

export type AtlasLayerId =
  | "cornea"
  | "iris"
  | "lens"
  | "vitreous"
  | "retina"
  | "macula"
  | "optic-nerve";

export type AtlasPathologyId =
  | "healthy"
  | "myopia"
  | "hyperopia"
  | "astigmatism"
  | "cataract"
  | "glaucoma"
  | "macular";

export interface AtlasLayerInfo {
  id: AtlasLayerId;
  colorHex: string;
  baseZ: number;
  explodeZOffset: number;
  label: Record<AppLanguage, string>;
  role: Record<AppLanguage, string>;
}

export interface AtlasPathologyInfo {
  id: AtlasPathologyId;
  accentHex: string;
  label: Record<AppLanguage, string>;
  shortTag: string;
  summary: Record<AppLanguage, string>;
  visionEffect: Record<AppLanguage, string>;
  /** 3D physical morph parameters driven into LivingEyeAtlas3D. */
  axialScaleZ: number;
  corneaToricScaleY: number;
  lensOpacity: number;
  maculaPulseError: number;
  glaucomaTunnel: number;
}

export const ATLAS_LAYERS: readonly AtlasLayerInfo[] = [
  {
    id: "cornea",
    colorHex: "#38BDF8",
    baseZ: -2.05,
    explodeZOffset: -3.2,
    label: { en: "Cornea", te: "కార్నియా (ముందు పొర)", hi: "कॉर्निया (आगे की पारदर्शी परत)" },
    role: {
      en: "Clear anterior dome providing ~67% of the eye's refractive focusing power.",
      te: "కంటి ఫోకసింగ్ శక్తిలో సుమారు 67% అందించే పారదర్శక ముందు పొర.",
      hi: "आँख की लगभग 67% फोकसिंग शक्ति देने वाली पारदर्शी बाहरी परत।",
    },
  },
  {
    id: "iris",
    colorHex: "#818CF8",
    baseZ: -1.42,
    explodeZOffset: -1.9,
    label: { en: "Iris & Pupil", te: "ఐరిస్ & కంటి పాప", hi: "आइरिस और पुतली" },
    role: {
      en: "Muscular pigmented aperture regulating how much light enters the eye.",
      te: "కంటిలోకి ప్రవేశించే కాంతి పరిమాణాన్ని నియంత్రించే రంగు వలయం.",
      hi: "आँख में प्रवेश करने वाले प्रकाश को नियंत्रित करने वाला रंगीन भाग।",
    },
  },
  {
    id: "lens",
    colorHex: "#E2C275",
    baseZ: -0.92,
    explodeZOffset: -0.7,
    label: { en: "Crystalline Lens", te: "స్ఫటిక లెన్స్", hi: "क्रिस्टलीय लेंस" },
    role: {
      en: "Flexible biconvex lens that fine-tunes near and distant focus (accommodation).",
      te: "దూరపు మరియు సమీప దృష్టిని సర్దుబాటు చేసే సహజమైన లెన్స్.",
      hi: "पास और दूर की वस्तुओं पर सटीक फोकस करने वाला लचीला लेंस।",
    },
  },
  {
    id: "vitreous",
    colorHex: "#67E8F9",
    baseZ: 0.2,
    explodeZOffset: 0.4,
    label: { en: "Vitreous Chamber", te: "విట్రియస్ గది", hi: "विट्रियस कक्ष" },
    role: {
      en: "Crystal-clear hydrogel volume supporting globe shape and transmitting light.",
      te: "కంటి ఆకారాన్ని నిలబెట్టి, కాంతిని రెటీనాకు చేరవేసే పారదర్శక జెల్.",
      hi: "आँख के आकार को बनाए रखने और प्रकाश को रेटिना तक पहुँचाने वाला जेल।",
    },
  },
  {
    id: "retina",
    colorHex: "#FB7185",
    baseZ: 1.85,
    explodeZOffset: 1.7,
    label: { en: "Retina & Fovea", te: "రెటీనా & ఫోవియా", hi: "रेटिना और फोविया" },
    role: {
      en: "Light-sensitive neural layer converting photons into electrical optic signals.",
      te: "కాంతిని మెదడుకు వెళ్లే నాడీ సంకేతాలుగా మార్చే సున్నితమైన పొర.",
      hi: "प्रकाश को मस्तिष्क के लिए विद्युत संकेतों में बदलने वाली संवेदनशील परत।",
    },
  },
  {
    id: "macula",
    colorHex: "#FBBF24",
    baseZ: 2.02,
    explodeZOffset: 2.8,
    label: { en: "Macula", te: "మాక్యులా", hi: "मैकुला" },
    role: {
      en: "High-density central photoreceptor zone enabling reading, faces, and fine detail.",
      te: "చదవడం, ముఖాలను గుర్తించడం కోసం అత్యంత స్పష్టమైన కేంద్ర దృష్టి ప్రాంతం.",
      hi: "पढ़ने और चेहरे पहचानने के लिए सबसे तीक्ष्ण केंद्रीय दृष्टि क्षेत्र।",
    },
  },
  {
    id: "optic-nerve",
    colorHex: "#34D399",
    baseZ: 2.85,
    explodeZOffset: 3.9,
    label: { en: "Optic Nerve", te: "ఆప్టిక్ నరం", hi: "ऑप्टिक तंत्रिका" },
    role: {
      en: "Bundle of ~1.2 million ganglion axons transmitting visual signals to the cortex.",
      te: "దృశ్య సమాచారాన్ని మెదడుకు చేరవేసే సుమారు 12 లక్షల నాడీ తంతువుల మార్గం.",
      hi: "लगभग 12 लाख तंत्रिकाओं का बंडल जो दृश्य संकेत मस्तिष्क तक ले जाता है।",
    },
  },
];

export const ATLAS_PATHOLOGIES: readonly AtlasPathologyInfo[] = [
  {
    id: "healthy",
    accentHex: "#34D399",
    shortTag: "6/6",
    label: { en: "Healthy 6/6", te: "ఆరోగ్యకరమైన 6/6", hi: "स्वस्थ 6/6" },
    summary: {
      en: "Parallel rays refract cleanly through cornea and lens to converge right on the fovea.",
      te: "కాంతి కిరణాలు కార్నియా మరియు లెన్స్ ద్వారా నేరుగా ఫోవియాపై స్పష్టంగా కేంద్రీకృతమవుతాయి.",
      hi: "प्रकाश किरणें कॉर्निया और लेंस से गुजरकर सीधे फोविया पर सटीक केंद्रित होती हैं।",
    },
    visionEffect: {
      en: "Sharp edge-to-edge clarity at both far and near distances with natural color contrast.",
      te: "దూరం మరియు సమీప దృష్టి రెండూ సహజ రంగులతో స్పష్టంగా కనిపిస్తాయి.",
      hi: "दूर और पास दोनों जगह स्पष्ट दृश्यता और प्राकृतिक रंग कंट्रास्ट।",
    },
    axialScaleZ: 1.0,
    corneaToricScaleY: 1.0,
    lensOpacity: 0.28,
    maculaPulseError: 0,
    glaucomaTunnel: 0,
  },
  {
    id: "myopia",
    accentHex: "#38BDF8",
    shortTag: "−D",
    label: { en: "Myopia (Axial Elongation)", te: "మయోపియా (దూరపు మసక)", hi: "मायोपिया (निकट दृष्टि दोष)" },
    summary: {
      en: "The eye globe elongates axially, causing distant light rays to converge in front of the retina.",
      te: "కంటి గుడ్డు పొడవుగా పెరగడం వల్ల దూరపు కాంతి కిరణాలు రెటీనాకు ముందే కలుస్తాయి.",
      hi: "नेत्रगोलक के लंबा होने के कारण दूर की प्रकाश किरणें रेटिना के आगे केंद्रित हो जाती हैं।",
    },
    visionEffect: {
      en: "Road signs and classroom boards soften while close reading remains clear.",
      te: "దూరపు బోర్డులు మసకగా, దగ్గరి పుస్తకాలు స్పష్టంగా కనిపిస్తాయి.",
      hi: "दूर के साइनबोर्ड धुंधले दिखते हैं जबकि पास पढ़ना साफ़ रहता है।",
    },
    axialScaleZ: 1.24,
    corneaToricScaleY: 1.0,
    lensOpacity: 0.28,
    maculaPulseError: 0,
    glaucomaTunnel: 0,
  },
  {
    id: "hyperopia",
    accentHex: "#818CF8",
    shortTag: "+D",
    label: { en: "Hyperopia (Short Axis)", te: "హైపరోపియా (సమీప మసక)", hi: "हाइपरोपिया (दूर दृष्टि दोष)" },
    summary: {
      en: "A slightly shorter eyeball places the focal point behind the retinal plane.",
      te: "కంటి గుడ్డు కొద్దిగా చిన్నదిగా ఉండటం వల్ల కాంతి కిరణాలు రెటీనా వెనుక కేంద్రీకృతమవుతాయి.",
      hi: "छोटे नेत्रगोलक के कारण फोकस बिंदु रेटिना के पीछे चला जाता है।",
    },
    visionEffect: {
      en: "Near text triggers eye strain and blur; distance may remain clearer in younger eyes.",
      te: "దగ్గరి అక్షరాలు చదివేటప్పుడు అలసట మరియు మసకదనం కలుగుతుంది.",
      hi: "पास के अक्षर पढ़ने में खिंचाव व धुंधलापन महसूस होता है।",
    },
    axialScaleZ: 0.84,
    corneaToricScaleY: 1.0,
    lensOpacity: 0.28,
    maculaPulseError: 0,
    glaucomaTunnel: 0,
  },
  {
    id: "astigmatism",
    accentHex: "#F59E0B",
    shortTag: "CYL",
    label: { en: "Astigmatism (Toric Cornea)", te: "అస్టిగ్మాటిజం (కార్నియా వంపు)", hi: "दृष्टिवैषम्य (टॉरिक कॉर्निया)" },
    summary: {
      en: "Asymmetric corneal curvature splits incoming light into two orthogonal focal lines.",
      te: "కార్నియా వంపు అసమానంగా ఉండటం వల్ల కాంతి రెండు వేర్వేరు బిందువులపై పడుతుంది.",
      hi: "कॉर्निया की असमान वक्रता प्रकाश को दो अलग-अलग फोकस रेखाओं में बाँट देती है।",
    },
    visionEffect: {
      en: "Ghosting, stretched headlights at night, and uneven sharpness across radial lines.",
      te: "రాత్రిపూట లైట్లు సాగినట్లుగా, కొన్ని గీతలు ముదురుగా కనిపిస్తాయి.",
      hi: "रात में रोशनी खिंची हुई और कुछ रेखाएँ अधिक गहरी दिखती हैं।",
    },
    axialScaleZ: 1.02,
    corneaToricScaleY: 1.24,
    lensOpacity: 0.28,
    maculaPulseError: 0,
    glaucomaTunnel: 0,
  },
  {
    id: "cataract",
    accentHex: "#E2C275",
    shortTag: "CLOUD",
    label: { en: "Cataract (Lens Scattering)", te: "క్యాటరాక్ట్ (శుక్లం)", hi: "मोतियाबिंद (लेंस धुंधलापन)" },
    summary: {
      en: "Protein clumping inside the crystalline lens scatters light and dims contrast transmission.",
      te: "స్ఫటిక లెన్స్ మబ్బుగా మారడంతో కాంతి చెదరిపోయి దృష్టి మసకగా అనిపిస్తుంది.",
      hi: "लेंस में प्रोटीन जमाव के कारण प्रकाश बिखरता है और धुंधलापन बढ़ता है।",
    },
    visionEffect: {
      en: "Cloudy yellowish haze, pronounced night halos, and reduced low-light sensitivity.",
      te: "పసుపు రంగు మబ్బుదనం మరియు రాత్రిపూట కాంతి వలయాలు ఎక్కువగా కనిపిస్తాయి.",
      hi: "पीली धुंध, रात में तेज़ चकाचौंध और कम रोशनी में स्पष्टता घटती है।",
    },
    axialScaleZ: 1.0,
    corneaToricScaleY: 1.0,
    lensOpacity: 0.88,
    maculaPulseError: 0,
    glaucomaTunnel: 0,
  },
  {
    id: "glaucoma",
    accentHex: "#10B981",
    shortTag: "FIELD",
    label: { en: "Glaucoma (Tunnel Narrowing)", te: "గ్లాకోమా (సైడ్ విజన్ తగ్గుదల)", hi: "ग्लूकोमा (परिधीय दृष्टि हानि)" },
    summary: {
      en: "Progressive optic nerve damage gradually narrows peripheral visual fields.",
      te: "ఆప్టిక్ నరం ఒత్తిడి వల్ల పక్కల దృష్టి క్రమంగా తగ్గిపోతుంది.",
      hi: "ऑप्टिक तंत्रिका क्षति के कारण किनारों की दृष्टि धीरे-धीरे संकुचित होती है।",
    },
    visionEffect: {
      en: "Center stays clear early on while outer peripheral edges darken like a tunnel.",
      te: "మధ్య భాగం స్పష్టంగా ఉన్నప్పటికీ, పక్కల దృష్టి సొరంగంలా తగ్గిపోతుంది.",
      hi: "केंद्र साफ़ रह सकता है, पर चारों किनारों पर सुरंग जैसा अंधेरा छा जाता है।",
    },
    axialScaleZ: 1.0,
    corneaToricScaleY: 1.0,
    lensOpacity: 0.28,
    maculaPulseError: 0,
    glaucomaTunnel: 0.85,
  },
  {
    id: "macular",
    accentHex: "#FB7185",
    shortTag: "CENTRAL",
    label: { en: "Macular Degeneration", te: "మాక్యులర్ డీజనరేషన్", hi: "मैकुलर डिजनरेशन" },
    summary: {
      en: "Central macular retinal wear distorts straight lines and creates a central blind spot.",
      te: "కేంద్ర మాక్యులా బలహీనపడటం వల్ల నేరుగా ఉండే గీతలు వంకరగా కనిపిస్తాయి.",
      hi: "केंद्रीय मैकुला क्षति के कारण सीधी रेखाएँ मुड़ी हुई और केंद्र में धब्बा दिख सकता है।",
    },
    visionEffect: {
      en: "Straight grid lines appear wavy and central words/faces blur while side vision remains.",
      te: "నేరుగా ఉన్న గీతలు అలల్లా వంపుగా, మధ్య అక్షరాలు మసకగా కనిపిస్తాయి.",
      hi: "सीधी रेखाएँ लहरदार और केंद्र का पाठ धुंधला, जबकि किनारों की दृष्टि सामान्य।",
    },
    axialScaleZ: 1.0,
    corneaToricScaleY: 1.0,
    lensOpacity: 0.28,
    maculaPulseError: 1.0,
    glaucomaTunnel: 0,
  },
];
