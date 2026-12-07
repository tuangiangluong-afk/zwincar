#!/usr/bin/env node
// Lance les 18 guides aéroport ZwinCar dans le moteur HighStory (workflow authority_article_aeo_v1).
// Le brief de faits validés (docs/facts/zwincar-brief.md) est passé en author_perspective :
// le rédacteur ne doit utiliser aucun chiffre ZwinCar absent de ce brief.
//
//   node scripts/launch-highstory-guides.mjs --dry-run        # affiche ce qui serait lancé
//   node scripts/launch-highstory-guides.mjs                  # lance les 18
//   node scripts/launch-highstory-guides.mjs --only fes-fr,ouarzazate-en
//
// Clés lues dans ../highstory/.env (HIGHSTORY_SUPABASE_URL / HIGHSTORY_SERVICE_ROLE_KEY,
// sinon SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). Workspace : ZWINCAR_WORKSPACE_ID,
// sinon recherche du brand_profile dont website_url contient "zwincar".
// Coût : 5000 crédits HighStory par article (tier aeo).

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const onlyArg = args[args.indexOf("--only") + 1];
const ONLY = args.includes("--only") && onlyArg ? new Set(onlyArg.split(",")) : null;

function loadEnv(file) {
    if (!fs.existsSync(file)) return {};
    const env = {};
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
        const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
    return env;
}
const env = { ...loadEnv(path.join(ROOT, "../highstory/.env")), ...process.env };
const URL = env.HIGHSTORY_SUPABASE_URL || env.SUPABASE_URL;
const KEY = env.HIGHSTORY_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

const BRIEF = fs.readFileSync(path.join(ROOT, "docs/facts/zwincar-brief.md"), "utf8");

const AIRPORTS = {
    marrakech: { code: "RAK", airport: "Marrakech Menara" },
    agadir: { code: "AGA", airport: "Agadir Al Massira" },
    casablanca: { code: "CMN", airport: "Casablanca Mohammed V" },
    fes: { code: "FEZ", airport: "Fès-Saïss" },
    rabat: { code: "RBA", airport: "Rabat-Salé" },
    ouarzazate: { code: "OZZ", airport: "Ouarzazate" },
};

const KEYWORDS = {
    fr: (a) => `location voiture aéroport ${a.airport} ${a.code}`,
    en: (a) => `car rental ${a.airport} airport ${a.code}`,
    es: (a) => `alquiler de coches aeropuerto ${a.airport} ${a.code}`,
    nl: (a) => `auto huren luchthaven ${a.airport} ${a.code}`,
};

// FR/EN : les 3 aéroports sans guide. ES/NL : les 6 aéroports directs.
const JOBS = [
    ...["fes", "rabat", "ouarzazate"].flatMap((hub) => ["fr", "en"].map((lang) => ({ hub, lang }))),
    ...["marrakech", "agadir", "casablanca", "fes", "rabat", "ouarzazate"].flatMap((hub) => ["es", "nl"].map((lang) => ({ hub, lang }))),
].filter((j) => !ONLY || ONLY.has(`${j.hub}-${j.lang}`));

function perspective(hub, lang) {
    const a = AIRPORTS[hub];
    return [
        `Guide pratique : louer une voiture à l'aéroport ${a.airport} (${a.code}) avec ZwinCar, langue de l'article : ${lang}.`,
        "Règles de rédaction impératives :",
        "- Tout chiffre, prix, délai, condition ou point de rendez-vous ZwinCar doit venir mot pour mot des faits ci-dessous. Si un fait manque, n'écris pas de chiffre.",
        "- Pas de numéro de parking, d'allée, de pourcentage de satisfaction, d'article de loi ou de statistique non sourcés.",
        "- Les prix tiers (taxi, péage, carburant) sont des ordres de grandeur, présentés comme tels, sans précision inventée.",
        "- Respecte la liste « Ne jamais affirmer ».",
        "",
        BRIEF,
    ].join("\n");
}

async function resolveWorkspace() {
    if (env.ZWINCAR_WORKSPACE_ID) return env.ZWINCAR_WORKSPACE_ID;
    const r = await fetch(`${URL}/rest/v1/brand_profiles?select=workspace_id,website_url&website_url=ilike.*zwincar*`, {
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
    });
    const rows = await r.json();
    if (!Array.isArray(rows) || rows.length !== 1) {
        throw new Error(`Workspace ZwinCar introuvable ou ambigu (${JSON.stringify(rows).slice(0, 300)}). Passe ZWINCAR_WORKSPACE_ID=...`);
    }
    return rows[0].workspace_id;
}

async function main() {
    console.log(`${JOBS.length} guides à lancer${DRY ? " (dry-run)" : ""}`);
    if (DRY) {
        for (const j of JOBS) console.log(`- ${j.hub}-${j.lang}: "${KEYWORDS[j.lang](AIRPORTS[j.hub])}"`);
        console.log(`author_perspective : ${perspective("fes", "fr").length} caractères (brief inclus)`);
        return;
    }
    if (!URL || !KEY) throw new Error("URL ou clé service HighStory manquante (../highstory/.env)");
    const workspace_id = await resolveWorkspace();
    console.log(`Workspace ZwinCar : ${workspace_id}`);

    const launched = [];
    for (const j of JOBS) {
        const a = AIRPORTS[j.hub];
        const body = {
            keyword: KEYWORDS[j.lang](a),
            workspace_id,
            language: j.lang,
            tier: "aeo",
            brand_url: "https://zwincar.com",
            source_pillar: `ZwinCar ${a.code} airport guide`,
            author_perspective: perspective(j.hub, j.lang),
        };
        const r = await fetch(`${URL}/functions/v1/generate-authority-article`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
            body: JSON.stringify(body),
        });
        const text = await r.text();
        let data = {};
        try { data = JSON.parse(text); } catch { /* réponse non JSON */ }
        if (r.ok && data.article_id) {
            console.log(`✅ ${j.hub}-${j.lang} → ${data.article_id}`);
            launched.push({ ...j, article_id: data.article_id, keyword: body.keyword });
        } else {
            console.log(`❌ ${j.hub}-${j.lang} → HTTP ${r.status} ${text.slice(0, 300)}`);
        }
    }
    const out = path.join(ROOT, "docs/facts/highstory-launch.json");
    fs.writeFileSync(out, JSON.stringify({ launchedAt: new Date().toISOString(), workspace_id, launched }, null, 2));
    console.log(`\n${launched.length}/${JOBS.length} lancés. IDs dans ${path.relative(ROOT, out)}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
