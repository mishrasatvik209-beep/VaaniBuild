import { DesignLens } from '../../types/studio';
import { LanguageCode } from './indianLanguages';

export interface LensLocalization {
  welcomeQuestion: string;
  starterMood: string;
  starterPrecision: string;
  lensLabels: Record<DesignLens, string>;
}

export const LENS_I18N: Record<LanguageCode, LensLocalization> = {
  en: {
    welcomeQuestion:
      'Namaste! Welcome to VaaniCAD. Before we shape your 3D world—would you like to design around a mood and atmosphere, or build with scientific and structural precision?',
    starterMood: 'Design around a mood & atmosphere',
    starterPrecision: 'Build with scientific & structural precision',
    lensLabels: {
      undecided: 'Open Studio',
      mood_driven: 'Mood & Atmosphere',
      scientific_precision: 'Scientific Precision',
      balanced: 'Balanced Studio',
    },
  },
  hi: {
    welcomeQuestion:
      'नमस्ते! VaaniCAD में आपका स्वागत है। अपनी 3D दुनिया बनाने से पहले बताएं—क्या आप किसी खास मूड और माहौल के अनुसार डिज़ाइन करना चाहेंगे, या वैज्ञानिक और संरचनात्मक सटीकता के साथ?',
    starterMood: 'मूड और माहौल के अनुसार डिज़ाइन करें',
    starterPrecision: 'वैज्ञानिक और संरचनात्मक सटीकता से बनाएं',
    lensLabels: {
      undecided: 'खुला स्टूडियो',
      mood_driven: 'मूड और माहौल',
      scientific_precision: 'वैज्ञानिक सटीकता',
      balanced: 'संतुलित स्टूडियो',
    },
  },
  bn: {
    welcomeQuestion:
      'নমস্কার! VaaniCAD-এ স্বাগতম। আপনার 3D নকশা শুরু করার আগে বলুন—আপনি কি কোনো নির্দিষ্ট মুড ও পরিবেশ অনুযায়ী সাজাতে চান, নাকি বৈজ্ঞানিক ও কাঠামোগত নির্ভুলতার সাথে তৈরি করতে চান?',
    starterMood: 'মুড ও পরিবেশ অনুযায়ী ডিজাইন করুন',
    starterPrecision: 'বৈজ্ঞানিক ও কাঠামোগত নির্ভুলতায় তৈরি করুন',
    lensLabels: {
      undecided: 'উন্মুক্ত স্টুডিও',
      mood_driven: 'মুড ও পরিবেশ',
      scientific_precision: 'বৈজ্ঞানিক নির্ভুলতা',
      balanced: 'সুষম স্টুডিও',
    },
  },
  te: {
    welcomeQuestion:
      'నమస్కారం! VaaniCAD కు స్వాగతం. మీ 3D డిజైన్ ప్రారంభించే ముందు—మీరు ఒక మూడ్ మరియు వాతావరణం ఆధారంగా రూపొందించాలనుకుంటున్నారా, లేక శాస్త్రీయ మరియు నిర్మాణ ఖచ్చితత్వంతో నిర్మించాలనుకుంటున్నారా?',
    starterMood: 'మూడ్ & వాతావరణం ప్రకారం డిజైన్ చేయండి',
    starterPrecision: 'శాస్త్రీయ & నిర్మాణ ఖచ్చితత్వంతో నిర్మించండి',
    lensLabels: {
      undecided: 'ఓపెన్ స్టూడియో',
      mood_driven: 'మూడ్ & వాతావరణం',
      scientific_precision: 'శాస్త్రీయ ఖచ్చితత్వం',
      balanced: 'సమతుల్య స్టూడియో',
    },
  },
  mr: {
    welcomeQuestion:
      'नमस्कार! VaaniCAD मध्ये स्वागत आहे. तुमची 3D रचना सुरू करण्यापूर्वी—तुम्हाला एखाद्या मूड आणि वातावरणाभोवती डिझाइन करायचे आहे, की वैज्ञानिक आणि संरचनात्मक अचूकतेसह?',
    starterMood: 'मूड आणि वातावरणाभोवती डिझाइन करा',
    starterPrecision: 'वैज्ञानिक आणि संरचनात्मक अचूकतेने तयार करा',
    lensLabels: {
      undecided: 'खुला स्टुडिओ',
      mood_driven: 'मूड आणि वातावरण',
      scientific_precision: 'वैज्ञानिक अचूकता',
      balanced: 'संतुलित स्टुडिओ',
    },
  },
  ta: {
    welcomeQuestion:
      'வணக்கம்! VaaniCAD-க்கு நல்வரவு. உங்கள் 3D வடிவமைப்பைத் தொடங்கும் முன்—ஒரு மனநிலை மற்றும் சூழலை மையமாக வைத்து வடிவமைக்க விரும்புகிறீர்களா, அல்லது அறிவியல் மற்றும் கட்டமைப்பு துல்லியத்துடன் உருவாக்க விரும்புகிறீர்களா?',
    starterMood: 'மனநிலை & சூழல் அடிப்படையில் வடிவமைக்கவும்',
    starterPrecision: 'அறிவியல் & கட்டமைப்பு துல்லியத்துடன் உருவாக்கவும்',
    lensLabels: {
      undecided: 'திறந்த ஸ்டுடியோ',
      mood_driven: 'மனநிலை & சூழல்',
      scientific_precision: 'அறிவியல் துல்லியம்',
      balanced: 'சமநிலை ஸ்டுடியோ',
    },
  },
  ur: {
    welcomeQuestion:
      'آداب! VaaniCAD میں خوش آمدید۔ اپنا 3D ڈیزائن شروع کرنے سے پہلے بتائیں—کیا آپ کسی خاص موڈ اور ماحول کے مطابق ڈیزائن کرنا چاہیں گے، یا سائنسی اور تعمیراتی درستگی کے ساتھ؟',
    starterMood: 'موڈ اور ماحول کے مطابق ڈیزائن کریں',
    starterPrecision: 'سائنسی اور تعمیراتی درستگی سے بنائیں',
    lensLabels: {
      undecided: 'اوپن اسٹوڈیو',
      mood_driven: 'موڈ اور ماحول',
      scientific_precision: 'سائنسی درستگی',
      balanced: 'متوازن اسٹوڈیو',
    },
  },
  gu: {
    welcomeQuestion:
      'નમસ્તે! VaaniCAD માં આપનું સ્વાગત છે. તમારી 3D ડિઝાઇન શરૂ કરતાં પહેલાં—શું તમે કોઈ મૂડ અને વાતાવરણ મુજબ ડિઝાઇન કરવા માંગો છો, કે વૈજ્ઞાનિક અને માળખાકીય ચોકસાઈ સાથે?',
    starterMood: 'મૂડ અને વાતાવરણ મુજબ ડિઝાઇન કરો',
    starterPrecision: 'વૈજ્ઞાનિક અને માળખાકીય ચોકસાઈથી બનાવો',
    lensLabels: {
      undecided: 'ઓપન સ્ટુડિયો',
      mood_driven: 'મૂડ અને વાતાવરણ',
      scientific_precision: 'વૈજ્ઞાનિક ચોકસાઈ',
      balanced: 'સંતુલિત સ્ટુડિયો',
    },
  },
  kn: {
    welcomeQuestion:
      'ನಮಸ್ಕಾರ! VaaniCAD ಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ 3D ವಿನ್ಯಾಸವನ್ನು ಪ್ರಾರಂಭಿಸುವ ಮೊದಲು—ನೀವು ಮನಸ್ಥಿತಿ ಮತ್ತು ವಾತಾವರಣದ ಆಧಾರದ ಮೇಲೆ ವಿನ್ಯಾಸಗೊಳಿಸಲು ಬಯಸುವಿರಾ, ಅಥವಾ ವೈಜ್ಞಾನಿಕ ಮತ್ತು ರಚನಾತ್ಮಕ ನಿಖರತೆಯೊಂದಿಗೆ ನಿರ್ಮಿಸಲು ಬಯಸುವಿರಾ?',
    starterMood: 'ಮನಸ್ಥಿತಿ ಮತ್ತು ವಾತಾವರಣದಂತೆ ವಿನ್ಯಾಸ ಮಾಡಿ',
    starterPrecision: 'ವೈಜ್ಞಾನಿಕ ಮತ್ತು ರಚನಾತ್ಮಕ ನಿಖರತೆಯಿಂದ ನಿರ್ಮಿಸಿ',
    lensLabels: {
      undecided: 'ಮುಕ್ತ ಸ್ಟುಡಿಯೋ',
      mood_driven: 'ಮನಸ್ಥಿತಿ & ವಾತಾವರಣ',
      scientific_precision: 'ವೈಜ್ಞಾನಿಕ ನಿಖರತೆ',
      balanced: 'ಸಮತೋಲಿತ ಸ್ಟುಡಿಯೋ',
    },
  },
  ml: {
    welcomeQuestion:
      'നമസ്കാരം! VaaniCAD-ലേക്ക് സ്വാഗതം. നിങ്ങളുടെ 3D രൂപകൽപ്പന തുടങ്ങുന്നതിന് മുമ്പ്—ഒരു മൂഡും അന്തരീക്ഷവും അടിസ്ഥാനമാക്കി ഡിസൈൻ ചെയ്യാനാണോ, അതോ ശാസ്ത്രീയവും ഘടനാപരവുമായ കൃത്യതയോടെ നിർമ്മിക്കാനാണോ ആഗ്രഹിക്കുന്നത്?',
    starterMood: 'മൂഡും അന്തരീക്ഷവും അനുസരിച്ച് ഡിസൈൻ ചെയ്യുക',
    starterPrecision: 'ശാസ്ത്രീയവും ഘടനാപരവുമായ കൃത്യതയോടെ നിർമ്മിക്കുക',
    lensLabels: {
      undecided: 'ഓപ്പൺ സ്റ്റുഡിയോ',
      mood_driven: 'മൂഡ് & അന്തരീക്ഷം',
      scientific_precision: 'ശാസ്ത്രീയ കൃത്യത',
      balanced: 'സന്തുലിത സ്റ്റുഡിയോ',
    },
  },
  or: {
    welcomeQuestion:
      'ନମସ୍କାର! VaaniCAD କୁ ସ୍ୱାଗତ। ଆପଣଙ୍କ 3D ଡିଜାଇନ୍ ଆରମ୍ଭ କରିବା ପୂର୍ବରୁ—ଆପଣ କୌଣସି ମୁଡ୍ ଓ ପରିବେଶ ଅନୁସାରେ ଗଢ଼ିବାକୁ ଚାହୁଁଛନ୍ତି, ନା ବୈଜ୍ଞାନିକ ଓ ଗଠନମୂଳକ ସଠିକତା ସହିତ?',
    starterMood: 'ମୁଡ୍ ଓ ପରିବେଶ ଅନୁସାରେ ଡିଜାଇନ୍ କରନ୍ତୁ',
    starterPrecision: 'ବୈଜ୍ଞାନିକ ଓ ଗଠନମୂଳକ ସଠିକତାରେ ଗଢ଼ନ୍ତୁ',
    lensLabels: {
      undecided: 'ମୁକ୍ତ ଷ୍ଟୁଡିଓ',
      mood_driven: 'ମୁଡ୍ ଓ ପରିବେଶ',
      scientific_precision: 'ବୈଜ୍ଞାନିକ ସଠିକତା',
      balanced: 'ସନ୍ତୁଳିତ ଷ୍ଟୁଡିଓ',
    },
  },
  pa: {
    welcomeQuestion:
      'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! VaaniCAD ਵਿੱਚ ਤੁਹਾਡਾ ਸੁਆਗਤ ਹੈ। ਆਪਣਾ 3D ਡਿਜ਼ਾਈਨ ਸ਼ੁਰੂ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ—ਕੀ ਤੁਸੀਂ ਕਿਸੇ ਖਾਸ ਮੂਡ ਅਤੇ ਮਾਹੌਲ ਮੁਤਾਬਕ ਡਿਜ਼ਾਈਨ ਕਰਨਾ ਚਾਹੋਗੇ, ਜਾਂ ਵਿਗਿਆਨਕ ਅਤੇ ਢਾਂਚਾਗਤ ਸ਼ੁੱਧਤਾ ਨਾਲ?',
    starterMood: 'ਮੂਡ ਅਤੇ ਮਾਹੌਲ ਅਨੁਸਾਰ ਡਿਜ਼ਾਈਨ ਕਰੋ',
    starterPrecision: 'ਵਿਗਿਆਨਕ ਅਤੇ ਢਾਂਚਾਗਤ ਸ਼ੁੱਧਤਾ ਨਾਲ ਬਣਾਓ',
    lensLabels: {
      undecided: 'ਖੁੱਲ੍ਹਾ ਸਟੂਡੀਓ',
      mood_driven: 'ਮੂਡ ਅਤੇ ਮਾਹੌਲ',
      scientific_precision: 'ਵਿਗਿਆਨਕ ਸ਼ੁੱਧਤਾ',
      balanced: 'ਸੰਤੁਲਿਤ ਸਟੂਡੀਓ',
    },
  },
  as: {
    welcomeQuestion:
      'নমস্কাৰ! VaaniCAD-লৈ স্বাগতম। আপোনাৰ 3D ডিজাইন আৰম্ভ কৰাৰ আগতে—আপুনি কোনো বিশেষ মুড আৰু পৰিৱেশৰ ওপৰত ভিত্তি কৰি সাজিব বিচাৰে নে বৈজ্ঞানিক আৰু গাঁথনিগত নিখুঁততাৰে নিৰ্মাণ কৰিব বিচাৰে?',
    starterMood: 'মুড আৰু পৰিৱেশ অনুযায়ী ডিজাইন কৰক',
    starterPrecision: 'বৈজ্ঞানিক আৰু গাঁথনিগত নিখুঁততাৰে নিৰ্মাণ কৰক',
    lensLabels: {
      undecided: 'মুক্ত ষ্টুডিঅ’',
      mood_driven: 'মুড আৰু পৰিৱেশ',
      scientific_precision: 'বৈজ্ঞানিক নিখুঁততা',
      balanced: 'সুষম ষ্টুডিঅ’',
    },
  },
  mai: {
    welcomeQuestion:
      'प्रणाम! VaaniCAD मे स्वागत अछि। अपन 3D डिज़ाइन शुरू करबा सँ पहिने कहू—की अहाँ कोनो खास मूड आ माहौल केर अनुसार बनेबाक चाहैत छी, वा वैज्ञानिक आ संरचनात्मक सटीकता संग?',
    starterMood: 'मूड आ माहौल केर अनुसार डिज़ाइन करू',
    starterPrecision: 'वैज्ञानिक आ संरचनात्मक सटीकता सँ बनाऊ',
    lensLabels: {
      undecided: 'खुला स्टूडियो',
      mood_driven: 'मूड आ माहौल',
      scientific_precision: 'वैज्ञानिक सटीकता',
      balanced: 'संतुलित स्टूडियो',
    },
  },
  kok: {
    welcomeQuestion:
      'नमस्कार! VaaniCAD मदीं येवकार। तुमचें 3D डिझाइन सुरू करचे पयलीं—तुमकां एका मूड आनी वातावरणा प्रमाणें रचणूक करपाची आसा, काय वैज्ञानिक आनी संरचनात्मक अचूकतायेन?',
    starterMood: 'मूड आनी वातावरणा प्रमाणें डिझाइन करात',
    starterPrecision: 'वैज्ञानिक आनी संरचनात्मक अचूकतायेन तयार करात',
    lensLabels: {
      undecided: 'उगतो स्टुडिओ',
      mood_driven: 'मूड आनी वातावरण',
      scientific_precision: 'वैज्ञानिक अचूकताय',
      balanced: 'संतुलित स्टुडिओ',
    },
  },
  ne: {
    welcomeQuestion:
      'नमस्ते! VaaniCAD मा स्वागत छ। तपाईंको 3D डिजाइन सुरु गर्नुअघि—के तपाईं कुनै विशेष मुड र वातावरणअनुसार डिजाइन गर्न चाहनुहुन्छ, वा वैज्ञानिक र संरचनात्मक सटीकताका साथ?',
    starterMood: 'मुड र वातावरणअनुसार डिजाइन गर्नुहोस्',
    starterPrecision: 'वैज्ञानिक र संरचनात्मक सटीकताले बनाउनुहोस्',
    lensLabels: {
      undecided: 'खुला स्टुडियो',
      mood_driven: 'मुड र वातावरण',
      scientific_precision: 'वैज्ञानिक सटीकता',
      balanced: 'सन्तुलित स्टुडियो',
    },
  },
  sa: {
    welcomeQuestion:
      'नमस्ते! VaaniCAD मध्ये स्वागतम्। स्वस्य 3D-वास्तुरचनायाः आरम्भात् पूर्वं वदतु—किं भवान् भावानुकूलं वातावरणं निर्मातुम् इच्छति, अथवा वैज्ञानिक-संरचनात्मक-सटीकतया रचयितुम् इच्छति?',
    starterMood: 'भाव-वातावरणानुसारं रचयतु',
    starterPrecision: 'वैज्ञानिक-सटीकतया निर्मातु',
    lensLabels: {
      undecided: 'मुक्तः कक्षः',
      mood_driven: 'भावः वातावरणं च',
      scientific_precision: 'वैज्ञानिकसटीकता',
      balanced: 'सन्तुलितः कक्षः',
    },
  },
  doi: {
    welcomeQuestion:
      'नमस्ते! VaaniCAD च तुंदा स्वागत ऐ। अपना 3D डिज़ाइन शुरू करने थमां पैह्ले दस्सो—क्या तुस कुसै मूड ते माहौल दे हिसाब कन्नै बनाना चाहंदे ओ, जां वैज्ञानिक ते संरचनात्मक सटीकता कन्नै?',
    starterMood: 'मूड ते माहौल दे हिसाब कन्नै बनाओ',
    starterPrecision: 'वैज्ञानिक ते संरचनात्मक सटीकता कन्नै बनाओ',
    lensLabels: {
      undecided: 'खुल्ला स्टूडियो',
      mood_driven: 'मूड ते माहौल',
      scientific_precision: 'वैज्ञानिक सटीकता',
      balanced: 'संतुलित स्टूडियो',
    },
  },
  brx: {
    welcomeQuestion:
      'खुलुमबाय! VaaniCAD आव बरायबाय। नोंथांनि 3D डिजाइन जागायजेननायनि सिगां—नोंथाङा मोनसे मुड आरो आबहावानि सायाव बानायनो सानो ना बिगियानारि आरो दाथायारि थार-थियारिजों?',
    starterMood: 'मुड आरो आबहावा बादियै डिजाइन खालाम',
    starterPrecision: 'बिगियानारि आरो दाथायारि थार-थियारिजों बानाय',
    lensLabels: {
      undecided: 'उदां स्टुडिअ',
      mood_driven: 'मुड आरो आबहावा',
      scientific_precision: 'बिगियानारि थार-थियारि',
      balanced: 'समान स्टुडिअ',
    },
  },
  mni: {
    welcomeQuestion:
      'খুরুমজরি! VaaniCAD দা তরাম্না ওকচরি। নহাক্কী 3D দিজাইন হৌদোক্ত্রিঙৈদা—নহাক্না মুড অমসুং অকোয়বগী ফীভমগী মতুং ইন্না শাগদরা, নত্রগা সাইন্তিফিক অমসুং স্ত্রকচরেল প্রিসিজনগা লোয়ননা শাগদরা?',
    starterMood: 'মুড অমসুং অকোয়বগী ফীভমগী মতুং ইন্না শাউ',
    starterPrecision: 'সাইন্তিফিক অমসুং স্ত্রকচরেল প্রিসিজনগা লোয়ননা শাউ',
    lensLabels: {
      undecided: 'অহাংবা স্টুদিও',
      mood_driven: 'মুড অমসুং অকোয়বগী ফীভম',
      scientific_precision: 'সাইন্তিফিক প্রিসিজন',
      balanced: 'চপ মান্নবা স্টুদিও',
    },
  },
  sat: {
    welcomeQuestion:
      'ᱡᱚᱦᱟᱨ! VaaniCAD ᱨᱮ ᱥᱟᱹᱜᱩᱱ ᱫᱟᱨᱟᱢ᱾ ᱟᱢᱟᱜ 3D ᱰᱤᱡᱟᱭᱤᱱ ᱮᱛᱚᱦᱚᱵ ᱢᱟᱲᱟᱝ—ᱟᱢ ᱫᱚ ᱢᱤᱫ ᱢᱩᱰ ᱟᱨ ᱦᱚᱭ-ᱦᱤᱥᱤᱫ ᱞᱮᱠᱟᱛᱮ ᱵᱮᱱᱟᱣ ᱥᱟᱱᱟᱢᱮᱫᱟ, ᱥᱮ ᱥᱟᱬᱮᱥᱤᱭᱟᱹ ᱟᱨ ᱜᱚᱲᱦᱚᱱ ᱥᱟᱹᱨᱤᱛᱮ?',
    starterMood: 'ᱢᱩᱰ ᱟᱨ ᱦᱚᱭ-ᱦᱤᱥᱤᱫ ᱞᱮᱠᱟᱛᱮ ᱰᱤᱡᱟᱭᱤᱱ ᱢᱮ',
    starterPrecision: 'ᱥᱟᱬᱮᱥᱤᱭᱟᱹ ᱟᱨ ᱜᱚᱲᱦᱚᱱ ᱥᱟᱹᱨᱤᱛᱮ ᱵᱮᱱᱟᱣ ᱢᱮ',
    lensLabels: {
      undecided: 'ᱠᱷᱩᱞᱟᱹ ᱥᱴᱩᱰᱤᱭᱳ',
      mood_driven: 'ᱢᱩᱰ ᱟᱨ ᱦᱚᱭ-ᱦᱤᱥᱤᱫ',
      scientific_precision: 'ᱥᱟᱬᱮᱥᱤᱭᱟᱹ ᱥᱟᱹᱨᱤᱛ',
      balanced: 'ᱥᱚᱢᱟᱱ ᱥᱴᱩᱰᱤᱭᱳ',
    },
  },
  ks: {
    welcomeQuestion:
      'آداب! VaaniCAD منٛز خوٗش آمدیٖد۔ پنُن 3D ڈیزائن شروٗع کرنہٕ برونٛہہ ؤنِو—تُہؠ چھِوا کُنہِ موڈ تہٕ ماحولَس مُطابِق بناوُن یَژھان، یا سائنسی تہٕ تعمیراتی دُرُستی سۭتؠ؟',
    starterMood: 'موڈ تہٕ ماحولَس مُطابِق ڈیزائن کٔرِو',
    starterPrecision: 'سائنسی تہٕ تعمیراتی دُرُستی سۭتؠ بناوِو',
    lensLabels: {
      undecided: 'کھُلہٕ سٹوڈیو',
      mood_driven: 'موڈ تہٕ ماحول',
      scientific_precision: 'سائنسی دُرُستی',
      balanced: 'متوازن سٹوڈیو',
    },
  },
  sd: {
    welcomeQuestion:
      'سلام! VaaniCAD ۾ ڀليڪار. پنهنجو 3D ڊيزائن شروع ڪرڻ کان اڳ—ڇا توهان ڪنهن موڊ ۽ ماحول موجب ٺاهڻ چاهيو ٿا، يا سائنسي ۽ تعميراتي درستگي سان؟',
    starterMood: 'موڊ ۽ ماحول موجب ڊيزائن ڪريو',
    starterPrecision: 'سائنسي ۽ تعميراتي درستگي سان ٺاهيو',
    lensLabels: {
      undecided: 'کليل اسٽوڊيو',
      mood_driven: 'موڊ ۽ ماحول',
      scientific_precision: 'سائنسي درستگي',
      balanced: 'متوازن اسٽوڊيو',
    },
  },
};
