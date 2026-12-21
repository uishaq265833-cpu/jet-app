// data.js - sample study content, helpers and safe progress storage.
// Later, topics will come from the admin upload instead of this sample list.

export const STUDY_KEY = "jet.study.v1";
export const COMPULSORY = "English Language";
export const ALL_SUBJECTS = [
  "Mathematics",
  "Physics",
  "Chemistry",
  "Biology",
  "Literature in English",
  "Government",
  "Economics",
  "Commerce",
  "Accounting",
  "Christian Religious Studies",
  "Islamic Religious Studies",
  "Geography",
  "Agricultural Science",
  "Civic Education",
];

const EXCRETION_DIAGRAM =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 210"><rect width="320" height="210" rx="12" fill="#0c1527"/>' +
  '<g font-family="Arial, sans-serif" font-size="13" fill="#e8edf8" text-anchor="middle">' +
  '<rect x="12" y="14" width="140" height="82" rx="10" fill="#1d3a66"/><text x="82" y="40" font-weight="700">Lungs</text><text x="82" y="62" font-size="11">carbon dioxide</text><text x="82" y="78" font-size="11">and water vapour</text>' +
  '<rect x="168" y="14" width="140" height="82" rx="10" fill="#1d4a3a"/><text x="238" y="40" font-weight="700">Skin</text><text x="238" y="62" font-size="11">sweat: water</text><text x="238" y="78" font-size="11">and salts</text>' +
  '<rect x="12" y="112" width="140" height="82" rx="10" fill="#5a3a1d"/><text x="82" y="138" font-weight="700">Kidneys</text><text x="82" y="160" font-size="11">remove urea, water</text><text x="82" y="176" font-size="11">and salts as urine</text>' +
  '<rect x="168" y="112" width="140" height="82" rx="10" fill="#4a1d4a"/><text x="238" y="138" font-weight="700">Liver</text><text x="238" y="160" font-size="11">makes urea and</text><text x="238" y="176" font-size="11">bile pigments</text>' +
  "</g></svg>";

export const TOPICS = [
  {
    id: "bio-nutrition",
    subject: "Biology",
    order: 1,
    title: "Nutrition",
    sections: [
      {
        id: "n1",
        title: "Classes of food",
        blocks: [
          { type: "text", text: "Food gives the body **energy**, materials for **growth and repair**, and substances that **protect** it from disease. Scientists group food into seven classes." },
          {
            type: "facts",
            title: "The seven classes of food",
            items: [
              { title: "Carbohydrates", text: "The main source of energy. Examples: yam, rice, bread." },
              { title: "Proteins", text: "Used for growth and repair. Examples: beans, fish, eggs." },
              { title: "Fats and oils", text: "Store energy and keep the body warm. Examples: palm oil, groundnut." },
              { title: "Vitamins", text: "Needed in small amounts to protect the body. Vitamin C prevents scurvy." },
              { title: "Mineral salts", text: "Build bones and teeth and help the body work. Example: calcium." },
              { title: "Water", text: "Needed by every cell and carries substances around the body." },
              { title: "Roughage", text: "Fibre that helps food move through the gut. It is not digested." },
            ],
          },
          {
            type: "check",
            questions: [
              { q: "Which food class is the main source of energy?", options: ["Proteins", "Carbohydrates", "Vitamins", "Roughage"], answer: 1, explain: "Carbohydrates are broken down to release energy." },
              { q: "Roughage is", options: ["digested for energy", "fibre that is not digested", "a type of vitamin", "a mineral salt"], answer: 1, explain: "Roughage is plant fibre. It helps food move along the gut." },
            ],
          },
        ],
      },
      {
        id: "n2",
        title: "A balanced diet",
        blocks: [
          { type: "text", text: "A **balanced diet** has all the food classes in the right amounts for a person's age, size and activity." },
          { type: "definition", text: "A balanced diet is a meal plan that contains every class of food in the correct proportion.", note: "A growing child needs more protein than an adult who rests most of the day." },
          { type: "remember", text: "Eating plenty of one food class and none of another is **not** balanced, even if the person feels full." },
          {
            type: "check",
            questions: [
              { q: "A diet with all food classes in the right amounts is called", options: ["a balanced diet", "a starvation diet", "a deficiency diet", "a fasting diet"], answer: 0, explain: "That is the meaning of a balanced diet." },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "bio-excretion",
    subject: "Biology",
    order: 2,
    title: "Excretion",
    sections: [
      {
        id: "e1",
        title: "What is excretion?",
        blocks: [
          { type: "text", text: "Every cell in your body carries out chemical reactions all day. These reactions together are called **metabolism**, and they make waste. Some of that waste is harmful if it stays inside, so the body must remove it." },
          { type: "definition", text: "Excretion is the removal of the waste products of metabolism from the body of a living organism.", note: "The waste must have been made inside the body's own cells." },
          {
            type: "compare",
            left: { title: "Excretion", text: "Removes waste **made inside the cells**, such as urea, carbon dioxide, extra salts and bile pigments." },
            right: { title: "Egestion", text: "Removes **undigested food** (faeces) that never entered any cell. It only passed through the gut." },
          },
          { type: "remember", text: "Faeces is egestion, not excretion. The brown colour in faeces comes from bile pigments, which the liver made, so those pigments are excretory." },
          {
            type: "check",
            questions: [
              { q: "Which of these is removed by excretion?", options: ["Undigested fibre", "Urea", "Swallowed air", "Partly chewed food"], answer: 1, explain: "Urea is made in the liver by metabolism." },
              { q: "Faeces leaving the body is an example of", options: ["excretion", "egestion", "secretion", "respiration"], answer: 1, explain: "Faeces is undigested food that never entered the cells." },
            ],
          },
        ],
      },
      {
        id: "e2",
        title: "The excretory organs",
        blocks: [
          { type: "text", text: "An organ is excretory only if it removes waste of metabolism. Do not just memorise the names. Know **why** each organ earns the title." },
          { type: "diagram", title: "The excretory organs", svg: EXCRETION_DIAGRAM, caption: "Four organs remove waste: the lungs, skin, kidneys and liver." },
          {
            type: "check",
            questions: [
              { q: "Which organ removes carbon dioxide?", options: ["Lungs", "Liver", "Kidneys", "Skin"], answer: 0, explain: "The lungs breathe out carbon dioxide made in respiration." },
              { q: "The liver makes bile pigments and", options: ["urea", "sweat", "saliva", "faeces"], answer: 0, explain: "The liver makes urea from extra amino acids." },
            ],
          },
        ],
      },
      {
        id: "e3",
        title: "Key waste products",
        blocks: [
          { type: "text", text: "Every waste product has a story: a cell activity that made it. Know the story and you will not forget the waste." },
          {
            type: "facts",
            title: "Waste products and where they come from",
            items: [
              { title: "Carbon dioxide", text: "Made in every cell when glucose is burnt for energy." },
              { title: "Water", text: "Made in respiration and also taken in with food and drink. The extra is removed." },
              { title: "Urea", text: "Made in the liver when extra amino acids from protein are broken down." },
              { title: "Mineral salts", text: "Extra salts from food that the body does not need." },
              { title: "Bile pigments", text: "Made in the liver when old red blood cells are broken down." },
            ],
          },
          {
            type: "check",
            questions: [
              { q: "Bile pigments come from the breakdown of", options: ["old red blood cells", "fats", "starch", "water"], answer: 0, explain: "The liver breaks down old red blood cells and makes bile pigments." },
            ],
          },
        ],
      },
    ],
  },
];

/* ---------- topic helpers ---------- */

export function topicsFor(subject, topics = TOPICS) {
  return topics.filter((t) => t.subject === subject).sort((a, b) => a.order - b.order);
}

export function getTopic(id, topics = TOPICS) {
  return topics.find((t) => t.id === id) || null;
}

/** First topic with sections is open. Each next one opens when the one before it is done. */
export function isTopicUnlocked(topic, progress, topics = TOPICS) {
  const list = topicsFor(topic.subject, topics).filter((t) => t.sections.length > 0);
  const i = list.findIndex((t) => t.id === topic.id);
  if (i === -1) return false;
  if (i === 0) return true;
  const prev = progress && progress[list[i - 1].id];
  return Boolean(prev && prev.done);
}

export function previousTopic(topic, topics = TOPICS) {
  const list = topicsFor(topic.subject, topics).filter((t) => t.sections.length > 0);
  const i = list.findIndex((t) => t.id === topic.id);
  return i > 0 ? list[i - 1] : null;
}

/* ---------- text and links ---------- */

/** Splits "a **b** c" into pieces so bold text can be shown without raw HTML. */
export function splitBold(text) {
  return String(text == null ? "" : text)
    .split("**")
    .map((t, i) => ({ text: t, bold: i % 2 === 1 }))
    .filter((p) => p.text !== "");
}

export function svgToSrc(svg) {
  return "data:image/svg+xml;utf8," + encodeURIComponent(String(svg || ""));
}

export const hubLink = (subject) => "#/home/s/" + encodeURIComponent(subject);
export const lessonLink = (id) => "#/home/t/" + encodeURIComponent(id);

export function parseHash(hash) {
  const h = String(hash || "");
  if (!h.startsWith("#/home")) return { view: "home" };
  const parts = h.slice(7).split("/").filter(Boolean);
  const dec = (s) => {
    try {
      return decodeURIComponent(s || "");
    } catch (_) {
      return "";
    }
  };
  if (parts[0] === "subjects") return { view: "subjects" };
  if (parts[0] === "s" && parts[1]) return { view: "hub", subject: dec(parts[1]) };
  if (parts[0] === "t" && parts[1]) return { view: "lesson", topicId: dec(parts[1]) };
  return { view: "home" };
}

/* ---------- safe progress storage ---------- */

export function defaultStudy() {
  return { version: 1, subjects: [], progress: {} };
}

export function sanitizeStudy(raw) {
  const base = defaultStudy();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const allowed = new Set(ALL_SUBJECTS);
  const picked = (Array.isArray(raw.subjects) ? raw.subjects : []).filter((s) => typeof s === "string" && allowed.has(s));
  const unique = Array.from(new Set(picked));
  if (unique.length === 3) base.subjects = [COMPULSORY, ...unique];
  const prog = raw.progress && typeof raw.progress === "object" && !Array.isArray(raw.progress) ? raw.progress : {};
  Object.keys(prog)
    .slice(0, 500)
    .forEach((id) => {
      const p = prog[id];
      if (!p || typeof p !== "object") return;
      const section = Number(p.section);
      base.progress[id] = {
        section: Number.isFinite(section) && section >= 0 ? Math.floor(section) : 0,
        done: p.done === true,
      };
    });
  return base;
}

export function loadStudy() {
  try {
    const text = window.localStorage.getItem(STUDY_KEY);
    return text ? sanitizeStudy(JSON.parse(text)) : defaultStudy();
  } catch (_) {
    return defaultStudy();
  }
}

export function saveStudy(study) {
  try {
    window.localStorage.setItem(STUDY_KEY, JSON.stringify(sanitizeStudy(study)));
    return true;
  } catch (_) {
    return false;
  }
}
