/**
 * Zero-API-cost, 100% private deterministic "Ask OptiAI" Result Explainer engine.
 * Generates medically responsible plain-language answers in English, Telugu, and Hindi
 * grounded strictly in the user's actual screening numbers.
 * Zero DOM dependencies.
 */

import { formatDiopter } from "@/lib/clinical/diopterEstimator";
import type { AppLanguage } from "@/lib/i18n/translations";

export type ExplainerTopicId =
  | "power"
  | "asymmetry"
  | "lenses"
  | "checks"
  | "questions";

export interface ExplainerContext {
  odSph: number;
  osSph: number;
  odAcuity: string;
  osAcuity: string;
  asymmetryLogMar: number;
  contrastCategory?: string | null;
  astigmatismLabel?: string | null;
  amslerStatus?: "normal" | "distortion_flagged" | null;
  colorCategory?: string | null;
  reliabilityPct: number;
}

export interface ExplainerChip {
  topic: ExplainerTopicId;
  label: Record<AppLanguage, string>;
}

export const EXPLAINER_CHIPS: readonly ExplainerChip[] = [
  {
    topic: "power",
    label: {
      en: "What does my estimated power mean?",
      te: "నా కంటి పవర్ అంచనా అర్థం ఏమిటి?",
      hi: "मेरी अनुमानित आँखों की पावर का क्या अर्थ है?",
    },
  },
  {
    topic: "asymmetry",
    label: {
      en: "Why are my Left & Right eyes different?",
      te: "నా ఎడమ మరియు కుడి కళ్ళు ఎందుకు వేరుగా ఉన్నాయి?",
      hi: "मेरी बाईं और दाईं आँख अलग क्यों हैं?",
    },
  },
  {
    topic: "lenses",
    label: {
      en: "Do I need High-Index or Blue-Light lenses?",
      te: "నాకు హై-ఇండెక్స్ లేదా బ్లూ-లైట్ లెన్స్ అవసరమా?",
      hi: "क्या मुझे हाई-इंडेक्स या ब्लू-लाइट लेंस चाहिए?",
    },
  },
  {
    topic: "checks",
    label: {
      en: "What do Contrast, Astigmatism, Amsler & Color show?",
      te: "కాంట్రాస్ట్, ఆస్టిగ్మాటిజం, ఆమ్స్లర్, రంగుల ఫలితాలు ఏమిటి?",
      hi: "कंट्रास्ट, एस्टिगमैटिज़्म, एम्सलर व रंग जाँच क्या दिखाती हैं?",
    },
  },
  {
    topic: "questions",
    label: {
      en: "What should I ask my optometrist?",
      te: "నేను నా కంటి వైద్యుని ఏం అడగాలి?",
      hi: "मुझे अपने ऑप्टोमेट्रिस्ट से क्या पूछना चाहिए?",
    },
  },
];

export function matchExplainerTopic(rawQuery: string): ExplainerTopicId {
  const q = rawQuery.toLowerCase();
  if (/left|right|diff|asym|equal|వేరు|ఎడమ|కుడి|अलग|अंतर|बाईं|दाईं/.test(q)) {
    return "asymmetry";
  }
  if (/lens|high.?index|blue|thick|coat|glass|లెన్స్|అద్ద|బ్లూ|लेंस|चश्मा|ब्लू/.test(q)) {
    return "lenses";
  }
  if (/contrast|astig|amsler|color|colour|కాంట్రాస్ట్|రంగ|ఆమ్స్లర్|कंट्रास्ट|रंग|एम्सलर/.test(q)) {
    return "checks";
  }
  if (/ask|doctor|optom|clinic|question|వైద్య|అడగ|डॉक्टर|पूछ|ऑप्टो/.test(q)) {
    return "questions";
  }
  return "power";
}

export function answerExplainerQuestion(
  topic: ExplainerTopicId,
  ctx: ExplainerContext,
  lang: AppLanguage
): string {
  const od = formatDiopter(ctx.odSph);
  const os = formatDiopter(ctx.osSph);
  const maxAbs = Math.max(Math.abs(ctx.odSph), Math.abs(ctx.osSph));
  const asym = Math.abs(ctx.odSph - ctx.osSph);

  if (topic === "power") {
    const nature =
      ctx.odSph <= -0.5 || ctx.osSph <= -0.5
        ? lang === "hi"
          ? "निकट दृष्टि दोष (मायोपिया — दूर की चीज़ें धुंधली)"
          : lang === "te"
            ? "సమీప దృష్టి లోపం (మయోపియా — దూరపు వస్తువులు మసక)"
            : "nearsightedness (myopia — far text/signs may look soft)"
        : ctx.odSph >= 0.5 || ctx.osSph >= 0.5
          ? lang === "hi"
            ? "दूर दृष्टि दोष / प्रेसबायोपिया (पास पढ़ने में तनाव)"
            : lang === "te"
              ? "హైపరోపియా / ప్రెస్బయోపియా (దగ్గర చదవడంలో శ్రమ)"
              : "farsightedness / presbyopia (near reading strain)"
          : lang === "hi"
            ? "लगभग सामान्य स्पष्ट दृष्टि (0.00 D)"
            : lang === "te"
              ? "సాధారణ స్పష్టమైన చూపు (0.00 D)"
              : "clear balanced vision near 0.00 D";

    if (lang === "hi") {
      return `आपका अनुमानित परिणाम OD (दाएँ) ${od} (${ctx.odAcuity}) और OS (बाएँ) ${os} (${ctx.osAcuity}) है। यह ${nature} का संकेत देता है (विश्वसनीयता ${ctx.reliabilityPct}%)। यह केवल स्क्रीनिंग अनुमान है — अंतिम नंबर ऑप्टोमेट्रिस्ट से जाँच करवाएँ।`;
    }
    if (lang === "te") {
      return `మీ అంచనా ఫలితం OD (కుడి) ${od} (${ctx.odAcuity}) మరియు OS (ఎడమ) ${os} (${ctx.osAcuity}). ఇది ${nature} ను సూచిస్తుంది (విశ్వసనీయత ${ctx.reliabilityPct}%). ఇది స్క్రీనింగ్ అంచనా మాత్రమే — కంటి వైద్యుని వద్ద నిర్ధారించుకోండి.`;
    }
    return `Your estimated screening shows OD (Right) ${od} (${ctx.odAcuity}) and OS (Left) ${os} (${ctx.osAcuity}). This points toward ${nature} (session reliability: ${ctx.reliabilityPct}%). Always confirm final lens power in person with a licensed optometrist.`;
  }

  if (topic === "asymmetry") {
    const flagged = ctx.asymmetryLogMar >= 0.2 || asym >= 0.75;
    if (lang === "hi") {
      return flagged
        ? `आपकी दोनों आँखों में ${asym.toFixed(2)} D (${ctx.asymmetryLogMar.toFixed(2)} LogMAR) का अंतर है। एक आँख दूसरे से अधिक धुंधली होना सामान्य है (एनिसोमेट्रोपिया), लेकिन सटीक संतुलन के लिए क्लीनिकल जाँच आवश्यक है।`
        : `आपकी दोनों आँखों (OD ${od} बनाम OS ${os}) में केवल ${asym.toFixed(2)} D का छोटा अंतर है, जो सामान्य श्रेणी में माना जाता है।`;
    }
    if (lang === "te") {
      return flagged
        ? `మీ రెండు కళ్ళ మధ్య ${asym.toFixed(2)} D (${ctx.asymmetryLogMar.toFixed(2)} LogMAR) వ్యత్యాసం ఉంది. సరైన బ్యాలెన్స్ కోసం కంటి వైద్యుని వద్ద తనిఖీ చేయించుకోవడం మంచిది.`
        : `మీ రెండు కళ్ళ మధ్య (OD ${od} vs OS ${os}) కేవలం ${asym.toFixed(2)} D చిన్న తేడా మాత్రమే ఉంది — ఇది సాధారణ పరిధిలో ఉంది.`;
    }
    return flagged
      ? `There is a noticeable ${asym.toFixed(2)} D (${ctx.asymmetryLogMar.toFixed(2)} LogMAR) difference between your eyes. Mild asymmetry (anisometropia) is common, and an optometrist will balance both eyes comfortably for depth perception.`
      : `Your eyes are closely matched (OD ${od} vs OS ${os}, Δ ${asym.toFixed(2)} D), which is comfortably balanced within normal screening variance.`;
  }

  if (topic === "lenses") {
    const idx = maxAbs >= 3 ? "1.67 High-Index" : maxAbs >= 1.5 ? "1.60 Mid-Index" : "1.50 Standard CR-39";
    if (lang === "hi") {
      return `आपकी अधिकतम अनुमानित पावर ${maxAbs.toFixed(2)} D के लिए ${idx} लेंस हल्के व पतले रहेंगे। यदि आप रोज़ 6+ घंटे स्क्रीन देखते हैं तो एंटी-ग्लेयर / ब्लू-लाइट कोटिंग आराम बढ़ा सकती है।`;
    }
    if (lang === "te") {
      return `మీ గరిష్ట అంచనా పవర్ ${maxAbs.toFixed(2)} D కు ${idx} లెన్స్‌లు సన్నగా, తేలికగా ఉంటాయి. రోజుకు 6+ గంటల స్క్రీన్ వాడితే యాంటీ-గ్లేర్ / బ్లూ-లైట్ కోటింగ్ సౌకర్యాన్ని ఇస్తుంది.`;
    }
    return `For your highest estimated power (${maxAbs.toFixed(2)} D), ${idx} lenses offer a sleek balance of thickness and clarity. Anti-glare coating is helpful for night driving; blue-light tint is optional comfort for heavy screen users.`;
  }

  if (topic === "checks") {
    const c = ctx.contrastCategory ?? "Not run";
    const a = ctx.astigmatismLabel ?? "Not run";
    const am = ctx.amslerStatus === "distortion_flagged" ? "Distortion flagged" : ctx.amslerStatus === "normal" ? "Straight & Clear" : "Not run";
    const col = ctx.colorCategory ?? "Not run";
    if (lang === "hi") {
      return `आपकी अतिरिक्त जाँचें: कंट्रास्ट = ${c}, एस्टिगमैटिज़्म = ${a}, एम्सलर ग्रिड = ${am}, रंग दृष्टि = ${col}। यदि एम्सलर ग्रिड में टेढ़ी रेखाएँ दिखें तो शीघ्र नेत्र विशेषज्ञ को दिखाएँ।`;
    }
    if (lang === "te") {
      return `మీ అదనపు పరీక్షలు: కాంట్రాస్ట్ = ${c}, ఆస్టిగ్మాటిజం = ${a}, ఆమ్స్లర్ గ్రిడ్ = ${am}, వర్ణ దృష్టి = ${col}. ఆమ్స్లర్ లో వంకర గీతలు కనిపిస్తే త్వరగా కంటి వైద్యుని కలవండి.`;
    }
    return `Your secondary checks: Contrast = ${c} · Astigmatism = ${a} · Amsler Grid = ${am} · Color Vision = ${col}. Any Amsler distortion warrants prompt in-person macular evaluation.`;
  }

  // questions to ask optometrist
  if (lang === "hi") {
    return `1) क्या मुझे पूरे समय चश्मा पहनने की आवश्यकता है या केवल दूर/पास के लिए? 2) मेरी वास्तविक SPH, CYL, AXIS और PD क्या है? 3) क्या मुझे पतले हाई-इंडेक्स या प्रोग्रेसिव लेंस लेने चाहिए? 4) मुझे अगली जाँच कब करवानी चाहिए?`;
  }
  if (lang === "te") {
    return `1) నేను ఎప్పుడూ కళ్ళద్దాలు వాడాలా లేదా దూరం/దగ్గరకు మాత్రమేనా? 2) నా ఖచ్చితమైన SPH, CYL, AXIS మరియు PD ఎంత? 3) నాకు ఏ లెన్స్ కోటింగ్ లేదా ఇండెక్స్ ఉత్తమం? 4) తదుపరి పరీక్ష ఎప్పుడు చేయించుకోవాలి?`;
  }
  return `1) Do I need full-time glasses or task-specific lenses? 2) What are my final verified SPH, CYL, AXIS, and binocular PD? 3) Would my lifestyle benefit from high-index or anti-reflective coatings? 4) When should I schedule my next comprehensive dilated exam?`;
}
