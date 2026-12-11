import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { UPSELLS, DEFAULT_STANDARD_DEPOSIT_EUR } from "../src/lib/booking-engine.ts";
import { MOROCCAN_HUBS } from "../src/lib/morocco-data.ts";
import { clampTitle } from "../src/lib/seo-meta.ts";
import {
    PURCHASE_INTENTS,
    NATIONAL_NO_DEPOSIT_PATHS,
    NO_DEPOSIT_FIGURES,
    fillIntentText,
    intentCopyForHub,
    isPartnerOnlyHub,
} from "../src/lib/intent-data.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const ZERO_EUR = UPSELLS.find((u) => u.id === "franchise-zero")!.priceEur;
const LOCALES = ["fr", "en", "es", "nl"] as const;
const noDeposit = PURCHASE_INTENTS.find((i) => i.id === "sans-caution")!;

test("Zero-Excess price quoted in every guide matches the booking engine", () => {
    // Prix de l'option cité juste après son nom, hors supplément jeune conducteur et prix d'appel des courtiers.
    const option = /(Franchise Z[ée]ro|Zero[- ]Excess|Zero Deductible|Franquicia Cero|Nul[- ]Eigen[- ]Risico)[^.\n|]{0,60}?(?:€ ?(\d+)|(\d+)(?:[.,]00)? ?(?:€|euros?))\s?(?:\/|per |par |por )\s?(?:jour|day|dag|día|j\b)/gi;
    const files = fs.readdirSync(path.join(ROOT, "src/data")).filter((f) => /\.(json|ts)$/.test(f));
    const wrong: string[] = [];
    for (const f of files) {
        const s = read(`src/data/${f}`);
        for (const m of s.matchAll(option)) {
            const price = Number(m[2] ?? m[3]);
            const before = s.slice(Math.max(0, m.index! - 80), m.index!);
            if (/jeune|young|jonge|menores|courtier|broker|DiscoverCars|Rentalcars|piège|trap|valkuil|trampa/i.test(before + m[0])) continue;
            if (price !== ZERO_EUR) wrong.push(`${f}: ${m[0].slice(0, 90)}`);
        }
    }
    assert.deepEqual(wrong, [], `prix Franchise Zéro ≠ ${ZERO_EUR} €`);
});

test("no-deposit pages take their figures from the engine, never hardcoded", () => {
    const intro = fillIntentText(noDeposit.intro.en, "Agadir", "en");
    assert.match(intro, new RegExp(`€${ZERO_EUR}/day`));
    assert.match(intro, new RegExp(`€${DEFAULT_STANDARD_DEPOSIT_EUR}\\b`));
    assert.equal(NO_DEPOSIT_FIGURES.fromZeroEur, NO_DEPOSIT_FIGURES.fromEur + ZERO_EUR);
    for (const l of LOCALES) {
        for (const field of [noDeposit.titles, noDeposit.metaDescriptions, noDeposit.headline, noDeposit.intro]) {
            assert.doesNotMatch(fillIntentText(field[l], "Rabat", l), /\{|\}/, `placeholder non remplacé (${l})`);
        }
    }
    // Aucun montant d'option écrit en dur dans les sources des pages « sans caution ».
    for (const f of ["src/components/NoDepositPage.tsx"]) {
        assert.doesNotMatch(read(f), /\b\d+ ?€ ?\/ ?(jour|día)|€ ?\d+ ?\/ ?(day|dag)/, f);
    }
});

test("partner-only cities never promise our €0 deposit", () => {
    const partners = MOROCCAN_HUBS.filter((h) => isPartnerOnlyHub(h.slug));
    assert.deepEqual(partners.map((h) => h.slug).sort(), ["dakhla", "essaouira", "nador", "oujda", "tetouan"]);
    for (const h of partners) {
        const copy = intentCopyForHub(noDeposit, h.slug);
        for (const l of LOCALES) {
            const head = fillIntentText(copy.titles[l] + " " + copy.headline[l], h.name, l);
            assert.doesNotMatch(head, /0 €|€ ?0\b/, `${h.slug}/${l}`);
            // La réponse « peut-on louer sans caution ici ? » ne commence jamais par « oui ».
            assert.doesNotMatch(fillIntentText(copy.faqs[0].a[l], h.name, l), /^(Oui|Yes|Sí|Ja)\b/, `${h.slug}/${l}`);
            assert.doesNotMatch(fillIntentText(copy.intro[l], h.name, l), /^(Oui|Yes|Sí|Ja)\b/, `${h.slug}/${l}`);
        }
    }
    assert.equal(intentCopyForHub(noDeposit, "marrakech"), noDeposit);
});

test("no-deposit titles use the searched words and fit without being cut", () => {
    const words = { fr: /sans caution/i, en: /no deposit/i, es: /sin fianza/i, nl: /zonder borg/i };
    for (const h of MOROCCAN_HUBS) {
        for (const l of LOCALES) {
            const raw = fillIntentText(intentCopyForHub(noDeposit, h.slug).titles[l], h.name, l);
            assert.equal(clampTitle(raw), raw.trim(), `titre coupé : ${raw}`);
            assert.match(raw, words[l]);
        }
    }
});

test("national no-deposit pages exist in 4 languages and are in the sitemap and llms.txt", () => {
    for (const l of LOCALES) {
        const p = NATIONAL_NO_DEPOSIT_PATHS[l];
        assert.ok(fs.existsSync(path.join(ROOT, "src/app", p, "page.tsx")), `route manquante ${p}`);
    }
    // Les pages FR à la racine doivent être laissées passer par le proxy, sinon elles sont réécrites en 404.
    assert.ok(read("src/proxy.ts").includes(`path === "${NATIONAL_NO_DEPOSIT_PATHS.fr}"`), "proxy : page FR non autorisée");
    assert.match(read("src/app/sitemap.ts"), /NATIONAL_NO_DEPOSIT_PATHS/);
    assert.match(read("src/app/llms.txt/route.ts"), /NATIONAL_NO_DEPOSIT_PATHS/);
    const page = read("src/components/NoDepositPage.tsx");
    for (const h1 of [
        "Location voiture au Maroc sans caution",
        "Car rental in Morocco without deposit",
        "Alquiler de coche en Marruecos sin fianza",
        "Auto huren in Marokko zonder borg",
    ]) {
        assert.ok(page.includes(`h1: "${h1}"`), h1);
    }
});

test("T&Cs state the Zero-Excess price and exclusions, and no page sells glass or tyre cover", () => {
    const cgv = read("src/components/CGVClientView.tsx");
    for (const needle of [
        `${ZERO_EUR} €/jour`, "pneus et crevaisons", "dessous de caisse", "hors routes goudronnées",
        `€${ZERO_EUR}/day`, "tyres and punctures", "underbody", "off paved roads",
        `${ZERO_EUR} €/día`, "neumáticos y pinchazos",
        `€ ${ZERO_EUR}/dag`, "banden en lekke banden",
    ]) {
        assert.ok(cgv.includes(needle), `CGV : « ${needle} » manquant`);
    }
    const sources = ["src/lib/i18n.ts", "src/lib/morocco-data.ts", "src/components/CGVClientView.tsx"].map(read).join("\n");
    assert.doesNotMatch(sources, /Rachat total|Full Waiver|glass & tire waiver|bris de glace et pneus|Cobertura total de da|Volledige dekking voor krassen|100% (couvert|protected|cubierto|gedekt)/i);
});

test("no-deposit pages lead to a real quote: future dates, Zero Excess preselected, partners via affiliate", () => {
    const view = read("src/components/pSEO/IntentLandingView.tsx");
    assert.doesNotMatch(view, /useState\("20\d\d-\d\d-\d\d"\)/, "dates codées en dur");
    assert.match(view, /selectedUpsells = \["franchise-zero"/);
    assert.match(view, /isPartnerOnlyHub\(hub\.slug\)\) setIsAffiliateOpen\(true\)/);
    const page = read("src/components/NoDepositPage.tsx");
    assert.match(page, /cityHref\(locale, h\.slug\)\}#vehicles/);
    // La 1re réponse de la FAQ nationale borne l'offre aux villes en direct (une IA peut la citer seule).
    for (const scoped of ["Dans les 7 villes où ZwinCar loue en direct", "In the 7 cities where ZwinCar rents directly", "En las 7 ciudades donde ZwinCar alquila directamente", "In de 7 steden waar ZwinCar rechtstreeks verhuurt"]) {
        assert.ok(page.includes(scoped), scoped);
    }
});

test("no page claims automatic flight tracking or a delay guarantee", () => {
    const files = [
        "src/lib/i18n.ts", "src/lib/vs-data.ts", "src/components/HomePage.tsx", "src/components/pSEO/LocalizedPageRenderer.tsx",
        "src/app/contact/page.tsx", "src/app/offline/page.tsx", "src/app/mentions-legales/page.tsx",
    ];
    const claim = /suit votre vol|suivi (en direct|de vol|de retard)|vol est suivi|tracks? your flight|flight is tracked|tracked live|live flight|flight tracking|delay (monitoring|guarantee)|garantie retard|sigue su vuelo|seguimos su vuelo|monitoriza su vuelo|seguimiento de (vuelo|retrasos)|volgt uw vlucht|live gevolgd|monitors your flight|rastrea su vuelo|surveille votre vol|monitor(ing)? (your )?flight|vluchtvolging|vluchtmonitoring|vertragingsgarantie|À l'heure • |On Time • /i;
    for (const f of files) assert.doesNotMatch(read(f), claim, f);
});
