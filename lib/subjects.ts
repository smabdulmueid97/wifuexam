// Works out which subject a question belongs to when the CSV has no "subject" column.

export const SUBJECTS = {
  it: "IT",
  engineering: "Engineering",
  english: "English",
  bangla: "Bangla",
  math: "Math",
  iq: "IQ",
  science: "Science",
  gk: "Current affairs & GK",
  chinese: "Chinese",
  german: "German",
} as const;
export type Subject = keyof typeof SUBJECTS;

/** Tried in this order; the first match wins. Specific wording comes before single words. */
const RULES: [Subject, RegExp][] = [
  [
    "it",
    /^\W*[A-Z]{2,6}\b.{0,12}\b(means|stands)|\b(nlp|hill climbing|data structure|function pointer|o\(log n\)|ssd|hdd|scanner|alu|time complexity)\b/i,
  ],
  [
    "english",
    /\b(synonyms?|antonyms?|prepositions?|correct(ly)? spel\w+|spelling|misspel\w+|(correct|right|incorrect) (sentence|form of|tense|translation|passive|article)|the sentence|tag question|question tag|passive (voice|form)|active voice|(change the )?voice of|indirect speech|narration|part of speech|parts of speech|noun|pronoun|adjective|adverb|gerund|participle|infinitive|conjunction|idioms?|phrase|proverb|fill in the (blank|gap)s?|one word substitut\w+|shakespeare|novel|poem|poet|playwright|wordsworth|drama|plural (form|of|number)|singular|feminine|masculine|opposite (word|meaning)|nearest (in )?meaning|similar meaning|closest (in )?meaning|the word|correct translation|transform the|complex sentence|compound sentence|simple sentence|subjunctive|appropriate (word|preposition|determiner)|determiner|comparative|superlative|means|meaning (of|is)|author|writer of|who wrote|elegy|metaphor|simile|novelist|(he|she|they|manager) (said|told|asked)|fill ?in the)\b|_ ?_.*\b(he|she|his|her|i|you|we|they|my)\b|\b(he|she|his|her|i|you|we|they|my)\b.*_ ?_/i,
  ],
  [
    "bangla",
    /সন্ধি|সমাস|কারক|বিভক্তি|প্রত্যয়|উপসর্গ|বাগধারা|সমার্থক|প্রতিশব্দ|বিপরীত (শব্দ|অর্থ)|বিপরীতার্থক|এক কথায়|ব্যাকরণ|বানান|শব্দের অর্থ|শব্দটি|শব্দ (কোন|এসেছে)|ভাষার শব্দ|তৎসম|তদ্ভব|কোন পদ|বিশেষ্য|বিশেষণ|ক্রিয়াকাল|ক্রিয়াপদ|বর্ণ(টি| |মালা|ের)|ব্যঞ্জন|স্বরধ্বনি|ধ্বনি|উপন্যাস|কাব্য|কবিতা|নাটক|ছোটগল্প|গল্প|প্রবন্ধ|কবি |কবির|রচয়িতা|রচিত|রচনা|সাহিত্য|রবীন্দ্রনাথ|নজরুল|চর্যাপদ|মঙ্গলকাব্য|ছদ্মনাম|বাক্য|লেখক|কার লেখা|পত্রিকা|সম্পাদক|বঙ্কিম|মাইকেল|শরৎচন্দ্র|অনুবাদ কোনটি|যতি|বিরাম|বচন|লিঙ্গ|পরিভাষা|শব্দের|শব্দ কোন|গীতাঞ্জলি|চণ্ডীদাস|পদাবলি|বাচক|কোন কবি|শুদ্ধ/,
  ],
  [
    "iq",
    /\b(next (number|term|letter)|(number|letter)s? (comes|series)|missing (number|letter|term)|complete the series|odd one out|is coded as|mirror image|clock (strikes|hands)|hands of a clock|facing (north|south|east|west)|walks? .*(north|south|east|west)|day of the week|what day|analogy|is to .* as|in the same way as|pair of words|relationship similar|resembles)\b|পরবর্তী সংখ্যা|লুপ্ত সংখ্যা|ঘড়ি|কী বার|কি বার|আয়নায়|ভাইয়ের|বোনের|সম্পর্কে কী/i,
  ],
  [
    "it",
    /\b(computers?|software|hardware|data ?base\w*|dbms|rdbms|sql|nosql|mysql|oracle|quer(y|ies)|algorithms?|binary|hexadecimal|octal|stack|queues?|linked list|array|tree|graph|sort\w*|hash\w*|recurs\w+|pointer|compil\w+|interpreter|java|javascript|python|php|html5?|css|xml|json|c\+\+|c#|c (program\w*|language)|printf|scanf|int|char|void|const|struct|loop|constructor|destructor|class(es)?|object|inherit\w*|polymorph\w*|encapsulat\w*|abstraction|oop|uml|sdlc|agile|scrum|waterfall|testing|debug\w*|cpu|ram|rom|eprom|cache|registers?|memory|disk|raid|bytes?|bits?|[kmgt]b|keyboard|printer|monitor|mouse|bios|usb|motherboard|operating system|os|linux|unix|windows|kernel|process(es|or|ors)?|threads?|deadlocks?|semaphore|mutex|schedul\w+|paging|pages?|segmentation|virtual|network\w*|protocols?|ip|ipv4|ipv6|tcp|udp|http|https|ftp|smtp|pop3?|imap|dns|dhcp|nat|arp|icmp|ospf|bgp|rip|eigrp|vlans?|subnet\w*|router|switch(es)?|hub|lan|wan|wi-?fi|bluetooth|ethernet|topolog\w+|osi|mac address|packets?|bandwidth|firewall|virus|worm|trojan|malware|phishing|ransomware|hack\w*|encrypt\w+|decrypt\w+|cryptograph\w+|cipher|rsa|aes|des|digital signature|security|cyber\w*|attack\w*|authenticat\w+|password|cloud|saas|paas|iaas|aws|docker|internet|web\w*|url|browser|e-?mail|server|client|excel|word processor|ms[- ]?word|powerpoint|spreadsheet|shortcut|file|folder|artificial intelligence|ai|machine learning|neural|data mining|big data|blockchain|iot|normali[sz]ation|[1-5]nf|bcnf|primary key|foreign key|(candidate|super) key|er diagram|entity|transactions?|acid|tables?|tuple|relational|instructions?|assembly|microprocessor|8086|8085|interrupt|dma|bus|pipelin\w+|flip-?flops?|(nand|nor|xor|and|or|not|logic|universal) gates?|boolean|multiplexer|decoder|encoder|k-map|sequential circuit|combinational|counter|ascii|unicode|ebcdic|bcd|automata|dfa|nfa|regular (expression|language|set)|grammar|turing|time complexity|big[- ]o|np-?(complete|hard)|gui|api|android|ios|google|facebook|microsoft|ibm|intel|apple|swift|atm|biometric|ocr|omr|micr|modem|fiber|optical fib\w+|gsm|cdma|5g|4g|3g|lte|satellite|bitcoin|cookies?|pixel|jpe?g|gif|mpeg|resolution|bitmap|programs?|programming|variables?|functions?|keywords?|operators?|statement|exception|threads?|applets?|servlet|jsp|\.net|framework|program counter|control unit|alu|client-server|attributes?|functional dependenc\w*|normal form|plagiarism|chatgpt|metadata|reinforcement learning|search|ieee|802\.11\w*|crc|complement|code (segment|fragment)|output of|prefix|postfix|flow control|super keys?|schema|mux|public key|surges|lpddr|backups?|recovery|index(es|ing)?|view|trigger|joins?|select|drop|delete|commit|rollback|design pattern|coupling|cohesion|requirements?|use case|cocomo|digital)\b|কম্পিউটার|সফটওয়্যার|হার্ডওয়্যার|ইন্টারনেট|ডাটা|ডেটা|মেমোরি|মেমরি|প্রোগ্রাম|কীবোর্ড|প্রিন্টার|মনিটর|নেটওয়ার্ক|ওয়েব|ভাইরাস|বাইট|বিট |বাইনারি|হেক্সাডেসিমেল|অক্টাল|গেইট|লজিক|অপারেটিং|মোবাইল|ই-মেইল|ইমেইল|ফেসবুক|গুগল|এলগরিদম|অ্যালগরিদম|কৃত্রিম বুদ্ধিমত্তা|সাইবার|প্রসেসর|মাইক্রোপ্রসেসর|ওয়াইফাই|ব্লুটুথ|রাউটার|ক্লাউড|এক্সেল|কি-বোর্ড|ক্যাবল|সাবমেরিন|চ্যাট|System\.out|\)(2|8|10|16) ?=/i,
  ],
  [
    "engineering",
    /\b(voltage|volts?|current|amperes?|resistors?|resistance|capacit\w+|induct\w+|impedance|reactance|transformers?|generators?|alternators?|motors?|stator|rotor|armature|synchronous|dc machine|diodes?|transistors?|bjt|j?fet|mosfet|scr|thyristor|rectifier|amplifiers?|op-?amp|oscillator|semiconductor|p-?n junction|biased?|biasing|circuits?|kirchhoff|thevenin|norton|power factor|transmission line|sub-?station|circuit breaker|relay|feeder|insulator|corona|three[- ]phase|single[- ]phase|3[- ]phase|antenna|modulation|nyquist|noise|snr|signal|fourier|laplace|z-transform|transfer function|root locus|bode|feedback|db|hz|watts?|kw|mw|kva|turbines?|boiler|engine|compressor|refrigerat\w+|otto|diesel cycle|carnot|entropy|enthalpy|nusselt|reynolds|viscosity|fluid|pump|gear|welding|lathe|casting|stress|strain|beam|shear|torsion|poisson|young's modulus|steel|cast iron|concrete|cement|soil|void ratio|conductors?|superconductor|electric\w*|magnet\w*|flux|waveguide|sinusoidal|rms|earthing|fuse|load|thermal|heat transfer|inventory|production|work study|therbligs?)\b|ট্রান্সফরমার|ট্রান্সফর্মার|ট্রান্সমিশন|ভোল্ট|রোধ|কারেন্ট|সার্কিট|মোটর|জেনারেটর|বর্তনী|বিদ্যুৎ কেন্দ্র|বিদ্যুৎ বিপর্যয়|অ্যামপ্লি|রেক্টিফায়ার|ট্রানজিস্টর|মডুলেশন|ফ্যারাড|পরিবাহী|মেগাওয়াট|টারবাইন|পিক আওয়ার|ইজিসিবি|পাওয়ার প্লান্ট|টাওয়ার কোথায়/i,
  ],
  [
    "math",
    /\b(solve|factori[sz]e|factors? of|prime number|perfect square|square root|percent\w*|profit|loss|interest|ratio|average|sum of|product of|triangle|circle|rectangle|square|radius|diameter|perimeter|area|angle|polygon|hypotenuse|equation|how many (ways|integers|numbers)|probability|dice|coin|cards|log|sin|cos|tan|integral|derivative|differentiat\w+|determinant|l\.?c\.?m|h\.?c\.?f|g\.?c\.?d|speed|km|miles|train|ages?|years old|can do a work|work in|complete the (work|job)|sold|sells|cost|price|integer|divisible|remainder|fraction|permutation|combination|liters?|cylinder|cube|sphere|volume|set a|subsets?|median|consecutive|half of a number|income|how many (days|hours|boys|players|people|positive)|is the value of|value of x|ladder)\b|শতকরা|লাভ|ক্ষতি|সুদ|মুনাফা|অনুপাত|গড়|সমষ্টি|ত্রিভুজ|বৃত্ত|আয়তক্ষেত্র|বর্গক্ষেত্র|ব্যাসার্ধ|পরিসীমা|ক্ষেত্রফল|কোণ |কোণের|সমীকরণ|উৎপাদক|মৌলিক সংখ্যা|ল\.?সা\.?গু|গ\.?সা\.?গু|ভগ্নাংশ|সম্ভাবনা|বয়স|দিনে করতে|কাজটি|ঘণ্টায়|গতিবেগ|টাকায়|মূল্য|বিক্রয়|log|ভাজক|বিন্যাস|সমাবেশ|সেট|বাহু|বহুভুজ|অঙ্ক|এর মান|গুণফল|যোগফল|[xyab]\s*[²³^]|[xyab]\s*[+\-−]\s*[xyab1]\b|=\s*\?|\d\s*[+×÷]\s*\d/i,
  ],
  [
    "science",
    /\b(vitamin|blood|disease|bacteria|cell|dna|insulin|hormone|planet|atom\w*|electron|proton|neutron|acid|ph|chemical|oxygen|hydrogen|nitrogen|metal|gas|velocity of light|speed of (light|sound)|gravity|wavelength|ozone|photosynthesis|isotope)\b|ভিটামিন|রক্ত|রোগ|ব্যাকটেরিয়া|কোষ|হরমোন|পরমাণু|ইলেকট্রন|প্রোটন|নিউট্রন|এসিড|অ্যাসিড|রাসায়নিক|অক্সিজেন|হাইড্রোজেন|ধাতু|গ্যাস|আলো|শব্দের (গতি|বেগ)|তাপমাত্রা|অভিকর্ষ|বিজ্ঞান|তরঙ্গ|গ্রহ|ওজোন|উদ্ভিদ|প্রাণী|মৌল|একক|ক্ষার|জারণ|রশ্মি|সংকেত কোনটি|ভেক্টর|তড়িৎ বিশ্লেষ্য|কঠিন পদার্থ|পদার্থ কোনটি|পাওডার|শ্রুতি|ভূ-পৃষ্ঠ/i,
  ],
  [
    "gk",
    /\b(bangladesh|dhaka|country|countries|capital|president|prime minister|minister|independence|liberation|war|world|nobel|olympics?|cup|football|cricket|united nations|un|unesco|unicef|imf|headquarters?|river|island|strait|currency|sdgs?|gdp|nato|saarc|asean|brics|eu|opec|treaty|mujib|governor|parliament|constitution|padma|metro|tribe|museum|award|india|china|usa|russia|ukraine|africa|asia|europe|founder|bank|ceo|chairman|ministry|space|sea|district|state|bcic|mona lisa|philosopher|sprint|wicket|commander|film|bir protic|fastest|largest|longest)\b|বাংলাদেশ|বাংলা|ঢাকা|দেশ|রাজধানী|রাষ্ট্রপতি|প্রধানমন্ত্রী|মন্ত্রী|স্বাধীনতা|মুক্তিযুদ্ধ|বীর|সেক্টর|যুদ্ধ|বিশ্ব|নোবেল|অলিম্পিক|ক্রিকেট|ফুটবল|জাতিসংঘ|সদর দপ্তর|সদরদপ্তর|নদী|দ্বীপ|প্রণালী|মুদ্রা|সংবিধান|সংসদ|বঙ্গবন্ধু|পদ্মা|জেলা|বিভাগ|গভর্নর|ব্যাংক|পুরস্কার|চুক্তি|দিবস|জাদুঘর|উপজাতি|শহর|প্রতিষ্ঠা|সাগর|মহাসাগর|সম্মেলন|সংস্থা|কত সালে|অবস্থিত|কে ছিলেন|SDG|নির্বাচন|আন্দোলন|ছয়দফা|ছয় দফা|সম্মেলন|রাজ্য|স্রোত|ভূমিকম্প|মহামারী|পাকিস্তান|ভারত|বন\?|কোন সালে|কবে/i,
  ],
];

/** Options such as "of / for / with" or "is / are / was": a fill-in-the-gap English question. */
const FUNCTION_WORDS =
  /^(a|an|the|no article|of|off|to|for|from|in|into|on|at|by|with|without|within|over|up|upto|down|out|about|since|before|after|against|under|between|among|away|through|during|despite|in spite of|because|because of|is|are|am|was|were|be|been|being|has|have|had|has been|have been|had been|will|would|shall|should|can|could|may|might|must|do|does|did|who|whom|whose|which|what|that|when|where|if|as|unless|few|a few|little|a little|many|much|more|most|less|fewer|some|any|none|both|either|neither|nor|or)$/i;

/** The subject its wording points to, or null when nothing does. */
export function guessSubject(stem: string, options: string[]): Subject | null {
  const words = options.filter((option) =>
    FUNCTION_WORDS.test(option.replace(/[.,;]/g, "").trim()),
  );
  if (words.length >= 3) return "english";
  for (const text of [stem, options.join(" ; ")]) {
    const rule = RULES.find(([, words]) => words.test(text));
    if (rule) return rule[0];
  }
  return null;
}

/** Papers group questions by subject, so an unclear one takes the subject of those around it. */
export function guessSubjects(
  rows: { paper: string; stem: string; options: string[] }[],
): Subject[] {
  const own = rows.map((row) => guessSubject(row.stem, row.options));
  return own.map((subject, i) => {
    if (subject) return subject;
    const votes = new Map<Subject, number>();
    for (let distance = 1; distance <= 4; distance++) {
      for (const j of [i - distance, i + distance]) {
        const near = rows[j]?.paper === rows[i]!.paper ? own[j] : null;
        if (near) votes.set(near, (votes.get(near) ?? 0) + 1 / distance);
      }
    }
    return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "gk";
  });
}
