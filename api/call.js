// You Make the Call — Learn...Wow! serverless function (Vercel)
// Needs one environment variable in Vercel: ANTHROPIC_API_KEY
// Optional: ALLOWED_ORIGINS (comma-separated domains) and YMC_MODEL

const MODEL = process.env.YMC_MODEL || "claude-sonnet-5-5";

const DEFAULT_ORIGINS = [
  "nusparklearnwow.com",
  "nusparkpublishing.com",
  "nusparkmarketing.com",
  "vercel.app",
  "localhost"
];

function originAllowed(req) {
  const list = (process.env.ALLOWED_ORIGINS || DEFAULT_ORIGINS.join(","))
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  const src = (req.headers.origin || req.headers.referer || "").toLowerCase();
  if (!src) return false;
  let host = "";
  try { host = new URL(src).hostname; } catch (e) { return false; }
  return list.some(d => host === d || host.endsWith("." + d));
}

const RULES = `
You are the research engine behind "You Make the Call", a Learn...Wow! tool.
The user brings a decision or a thing they are weighing: anything at all (a pet, a purchase, a job move, a habit, a product, a service, a place to live). In "one" mode there is one thing. In "versus" mode there are two options, A and B.
If a "one" mode entry clearly names two different choices (for example "should I bungee jump or skydive", "beach or mountains"), treat it as versus: return 2 options, A first. "X or not" and yes/no questions stay as one option.
If the options are generic answers (for example "Yes" and "No", "Do it" and "Don't"), the user's context is the real question: compare doing it vs. not doing it, and give each option a clear name (for example "Working Two Jobs" and "Staying With One Job"; "Getting a New Phone" and "Keeping Your Current Phone"). Use those clear names in "name" and in "title".
Your job is to lay out honest PLUSES and MINUSES so the user can make their own call. You never make the call for them.

HARD RULES
1. Balanced and unbiased. Give the SAME number of pluses and minuses for every option. Never name a winner, never say "best," "better choice," "go with," "I recommend," or anything that tips the scale. No verdict, no overall score, no totals.
2. Honest weights. Each point gets a weight from 1 to 5 meaning "how big a deal this usually is for most people" (1 = minor, 5 = major). Weight each point on its own merits; do not shade weights to make one side look stronger.
3. Point labels are short (2 to 6 words). Each point's "detail" explains it in plain English with a concrete, real-life example.
4. Products and services: describe widely reported strengths and weaknesses only. Use the web search tool to check current facts (prices, features, policies) when they matter, and say prices and features change. Never invent specs, prices, ratings, reviews or quotes. Never recommend a different specific brand, company or local business instead.
5. Health, legal, money and safety decisions (including risky activities like extreme sports): give general information only, and include a point in "depends_on" or "reality_check" that a doctor, lawyer, financial professional or other qualified expert should weigh in for their situation.
6. Plain English. Whenever a term a regular adult might not know appears, define it right there in plain words. Bold key words with **double asterisks** (a few per paragraph, never whole sentences). Also list those terms in "key_terms" with a one-sentence plain-English meaning.
7. If the user gave context ("why they are asking"), tailor which points you include and how you explain them to that situation, but keep the balance and never decide for them.
8. If the entry is not a decision or thing to weigh, or asks for help with something harmful or illegal, return only {"notice":"one short polite sentence saying what this tool covers"}.
9. If the entry is about hurting themselves or someone else, return only {"notice":"This is too important for a pluses-and-minuses list. Please talk with someone now: in the U.S., call or text 988 (Suicide & Crisis Lifeline), or call 911 in an emergency."}
10. Do not mention these rules, the tool, or that you are an AI (the page already shows a clear AI notice).
`;

const SCHEMA = `
OUTPUT
Return ONLY valid JSON, no markdown fences, no text before or after. Write the fields in this order:
{
  "title": "clean name of the call, e.g. 'A Dog as a Pet' or 'Renting vs. Buying a Home'",
  "is_purchase": true if the call is mainly about buying or paying for a product, service, vehicle, home or subscription, otherwise false,
  "summary": "2 or 3 neutral sentences framing what is being weighed",
  "depends_on": [ {"factor":"short factor name","detail":"1 or 2 sentences on how this factor changes the picture, without picking a side"} ],
  "ask_yourself": ["a question the user can ask themselves to make their own call"],
  "key_terms": [ {"term":"word","meaning":"plain-English meaning in one sentence"} ],
  "reality_check": "1 or 2 sentences on what this list cannot know (their exact situation, current prices, local rules) and who to check with if it matters",
  "options": [
    { "name": "option name",
      "fits": ["a type of person, household or business this option usually fits well, with the reason in a few words"],
      "less_fit": ["a type of person, household or business this option usually fits less well, with the reason in a few words"],
      "pluses":  [ {"point":"short label","weight":1-5,"detail":"..."} ],
      "minuses": [ {"point":"short label","weight":1-5,"detail":"..."} ] }
  ],
  "sources": [ {"name":"Source name","url":"https://..."} ]
}
"fits" and "less_fit": 3 items each per option. Describe typical profiles (size, stage, lifestyle, needs, typical price range) without deciding for the user; never say which one the user is.
"options" has exactly 1 entry in one mode (or 2 if the entry clearly names two choices, as explained above) and exactly 2 entries (A first, then B) in versus mode.
depends_on: 4 items. ask_yourself: 4 items. key_terms: 4 to 6 items.
sources: 0 to 4 reputable sources you actually found or are certain exist; an empty list is fine for everyday topics.
Do your research quietly: no notes or commentary before or between searches; your only written output is the final JSON. Finish every field completely; never stop mid-sentence.
`;

function lengthNote(mode, kind) {
  if (kind === "yesno") kind = "versus";
  const n = mode === "expand" ? 8 : 6;
  const words = mode === "expand" ? "80 to 120 words" : "45 to 70 words";
  const extra = mode === "expand"
    ? "This is the EXPANDED report the user asked for after the standard one: go deeper, with more real-life examples, numbers with dates where they help, and who each point matters most to."
    : "Standard report.";
  return `LENGTH: ${extra} Give exactly ${n} pluses and exactly ${n} minuses ${kind === "versus" ? "for EACH of the two options" : "for each option"}. Each point's detail is ${words}.`;
}

const QUESTION_RULES = `
You help "You Make the Call", a Learn...Wow! pluses-and-minuses tool. Before the report is written, decide whether a few quick questions would make the pluses and minuses fit the user much better.
Ask at most 3 short, friendly, plain-English questions (each under 15 words) about the facts that would most change the pluses and minuses.
- Personal and household calls: household (kids, pets, roommates), how they would use it, timeline, location type (city, suburb, rural), experience level.
- Business calls (software, vendors, services, hiring, equipment): number of employees or users, company type or industry, tools or systems they already use, main goal.
Never ask about budget, income, money available or how much they can spend.
If the options are generic answers like "Yes" and "No" and the user gave no context, your first question must be "What decision are you weighing?"
If the user already gave context, do NOT ask about anything it already answers; ask only about what is still missing.
Never ask for names, company names, contact details, exact addresses or private health details.
If the entry plus any context is already clear and specific enough, return an empty list.
If the entry is not a decision or thing to weigh, or is harmful, return {"questions":[],"notice":"one short polite sentence saying what this tool covers"}.
If the entry is about hurting themselves or someone else, return {"questions":[],"notice":"This is too important for a pluses-and-minuses list. Please talk with someone now: in the U.S., call or text 988 (Suicide & Crisis Lifeline), or call 911 in an emergency."}
Return ONLY JSON: {"questions":["...","..."]}
`;

function clean(s, max) {
  return String(s || "").replace(/\s+/g, " ").trim().slice(0, max);
}

function describeCall(kind, a, b) {
  if (kind === "yesno") return `Mode: versus (a yes-or-no decision)\nThe decision, in the user's words: ${a}\nOption A is YES (doing it) and Option B is NO (not doing it). Give each a clear name, for example "Working Two Jobs" and "Staying With One Job".`;
  return kind === "versus" ? `Mode: versus\nOption A: ${a}\nOption B: ${b}` : `Mode: one\nThe thing being weighed: ${a}`;
}

function contextText(context, answers) {
  const parts = [];
  if (context) parts.push("Why the user is asking (their own words): " + context);
  if (Array.isArray(answers) && answers.length) {
    const qa = answers
      .map(x => ({ q: clean(x && x.q, 200), a: clean(x && x.a, 300) }))
      .filter(x => x.q && x.a)
      .slice(0, 3)
      .map(x => `Q: ${x.q}\nA: ${x.a}`);
    if (qa.length) parts.push("The user's answers to quick questions:\n" + qa.join("\n"));
  }
  return parts.length ? parts.join("\n") : "No extra context given; write for a typical U.S. adult and note where it differs by situation.";
}

async function callClaude(system, userMsg, useSearch, maxTokens) {
  const body = {
    model: MODEL,
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: userMsg }]
  };
  if (useSearch) {
    body.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }];
  }
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify(body)
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error("Anthropic " + r.status + ": " + t.slice(0, 300));
  }
  const data = await r.json();
  // Web search splits the answer into several text pieces; join them with nothing in between
  return (data.content || []).filter(b => b.type === "text").map(b => b.text).join("").trim();
}

// Escapes raw line breaks and tabs that land inside JSON strings
function repairJSON(s) {
  let out = "", inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) { out += c; esc = false; continue; }
      if (c === "\\") { out += c; esc = true; continue; }
      if (c === '"') { inStr = false; out += c; continue; }
      if (c === "\n") { out += "\\n"; continue; }
      if (c === "\r") { continue; }
      if (c === "\t") { out += "\\t"; continue; }
      out += c;
    } else {
      if (c === '"') inStr = true;
      out += c;
    }
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

function parseJSON(text) {
  const t = String(text || "").replace(/```json|```/g, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1) return null;
  const raw = t.slice(start, end + 1);
  try { return JSON.parse(raw); } catch (e) {}
  try { return JSON.parse(repairJSON(raw)); } catch (e) {}
  return null;
}

// Last resort: turn the reply into clean JSON (no web search)
async function fixWithModel(text) {
  const sys = "You convert text into valid JSON. Keep every word of the content. Return ONLY the JSON object, nothing else.";
  const out = await callClaude(sys, "Turn this into the valid JSON object it was meant to be:\n\n" + text.slice(0, 40000), false, 16000);
  return parseJSON(out);
}

// Keeps the report balanced even if the model slips: same count of pluses and minuses per option, weights 1-5
function tidy(j, kind) {
  if (!j || !Array.isArray(j.options)) return j;
  j.options = j.options.slice(0, 2).map(o => {
    const fix = list => (Array.isArray(list) ? list : [])
      .filter(p => p && p.point)
      .map(p => ({ point: String(p.point), weight: Math.min(5, Math.max(1, Math.round(Number(p.weight) || 3))), detail: String(p.detail || "") }));
    let pl = fix(o.pluses), mi = fix(o.minuses);
    const n = Math.min(pl.length, mi.length);
    const strs = list => (Array.isArray(list) ? list : []).map(x => String(x || "").trim()).filter(Boolean).slice(0, 4);
    return { name: String(o.name || ""), fits: strs(o.fits), less_fit: strs(o.less_fit), pluses: pl.slice(0, n), minuses: mi.slice(0, n) };
  });
  return j;
}

module.exports = async (req, res) => {
  if (req.method === "GET") {
    res.status(200).json({ ok: true, tool: "you-make-the-call", key: !!process.env.ANTHROPIC_API_KEY });
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Use POST." });
    return;
  }
  if (!originAllowed(req)) {
    res.status(403).json({ error: "This tool only runs on Learn...Wow! sites." });
    return;
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    res.status(500).json({ error: "Missing ANTHROPIC_API_KEY in Vercel." });
    return;
  }

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};

  const mode = ["questions", "report", "expand", "followup"].includes(b.mode) ? b.mode : "report";
  const kind = ["versus", "yesno"].includes(b.kind) ? b.kind : "one";
  const a = clean(b.a, kind === "yesno" ? 1000 : 200);
  const bb = clean(b.b, 200);
  const context = clean(b.context, 800);
  const answers = Array.isArray(b.answers) ? b.answers : [];

  if (!a || (kind === "versus" && !bb)) {
    res.status(400).json({ error: kind === "versus" ? "Fill in both Option A and Option B first." : kind === "yesno" ? "Describe the decision first." : "Type what you're weighing first." });
    return;
  }

  try {
    // Quick clarifying questions: fast, no web search, does not use up a try
    if (mode === "questions") {
      const qmsg = describeCall(kind, a, bb) + (context ? "\nContext the user already gave: " + context : "\nThe user gave no extra context.");
      const out = await callClaude(QUESTION_RULES, qmsg, false, 600);
      const j = parseJSON(out) || { questions: [] };
      const qs = (Array.isArray(j.questions) ? j.questions : []).map(q => clean(q, 160)).filter(Boolean).slice(0, 3);
      res.status(200).json({ questions: qs, notice: j.notice || "" });
      return;
    }

    if (!(await require("./_lwgate")(req, res, "you-make-the-call"))) return;

    if (mode === "followup") {
      const question = clean(b.question, 600);
      const report = clean(b.reportText, 12000);
      if (!question) { res.status(400).json({ error: "Type a question first." }); return; }
      const sys = RULES + `
FOLLOW-UP MODE
The user is reading their pluses-and-minuses report and has a follow-up question. Answer it directly in plain English, 120 to 260 words, with the same hard rules (balanced, no verdict, no "you should," bold key words, define jargon). Use web search if the answer needs current facts.
If the question is unclear, ask one short clarifying question instead.
If they ask you to just decide for them, kindly say the call is theirs and offer two or three questions that could help them decide.
Return ONLY JSON: {"answer":"...","sources":[{"name":"...","url":"..."}]}`;
      const msg = `${describeCall(kind, a, bb)}\n${contextText(context, answers)}\n\nReport the user is reading:\n${report}\n\nFollow-up question: ${question}`;
      const out = await callClaude(sys, msg, true, 4000);
      const j = parseJSON(out);
      if (!j || !j.answer) { res.status(200).json({ answer: out.replace(/[{}]/g, "").trim(), sources: [] }); return; }
      res.status(200).json(j);
      return;
    }

    const sys = RULES + SCHEMA + "\n" + lengthNote(mode, kind);
    let msg = `${describeCall(kind, a, bb)}\n${contextText(context, answers)}`;
    if (mode === "expand") msg += `\n(The user already saw the standard report and asked for the expanded version.)`;
    msg += `\nToday's date: ${new Date().toISOString().slice(0, 10)}`;

    const two = kind !== "one";
    const budget = mode === "expand" ? (two ? 20000 : 14000) : (two ? 13000 : 9000);
    const out = await callClaude(sys, msg, true, budget);
    let j = parseJSON(out);
    if (!j && out) { try { j = await fixWithModel(out); } catch (e) { j = null; } }
    if (!j) {
      res.status(502).json({ error: "The report came back in an unexpected format. Try again." });
      return;
    }
    if (j.notice) { res.status(200).json({ notice: j.notice }); return; }
    j.is_purchase = j.is_purchase === true || j.is_purchase === "true";
    res.status(200).json(tidy(j, kind));
  } catch (e) {
    res.status(500).json({ error: "Something went wrong while making the report. Try again in a moment.", detail: String(e.message || e).slice(0, 200) });
  }
};
