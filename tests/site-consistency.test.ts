import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { DEFAULT_STANDARD_DEPOSIT_EUR, MAD_PER_EUR, UNLIMITED_MILEAGE, UPSELLS } from "../src/lib/booking-engine.ts";
import { MOROCCAN_HUBS, UPSELL_OPTIONS } from "../src/lib/morocco-data.ts";
import { fleetFromEur, hubFromPriceEur, isPartnerPricedHub } from "../src/lib/price-index.ts";

// Ce que le site affirme doit être ce que le moteur applique (incidents de décembre 2026 :
// kilométrage « illimité » facturé au-delà de 250 km/j, prix « dès » sous le véhicule le moins cher,
// « modèle garanti » alors que la règle est modèle réservé ou équivalent).

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

function walk(dir: string): string[] {
    return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
        const rel = path.join(dir, e.name);
        if (e.isDirectory()) return walk(rel);
        return /\.(tsx?|json)$/.test(e.name) ? [rel] : [];
    });
}
const SITE_FILES = walk("src");

test("no page claims a guaranteed exact model (rule: booked model, else same-category equivalent, else upgrade)", () => {
    const re = /mod[eè]le (exact )?garanti\b|guaranteed (exact )?models?\b|exact model guarantee|modelos? (exacto )?garantizados?|gegarandeerde? (exact )?model/i;
    const offenders = SITE_FILES.filter((f) => re.test(read(f)));
    assert.deepStrictEqual(offenders, []);
});

test("mileage is unlimited in the engine and announced as such in the CGV", () => {
    assert.equal(UNLIMITED_MILEAGE, true);
    const cgv = read("src/components/CGVClientView.tsx");
    assert.match(cgv, /kilométrage illimité/);
    assert.match(cgv, /unlimited mileage/);
    const engine = read("src/lib/booking-engine.ts");
    assert.doesNotMatch(engine, /KM_PER_DAY|EXTRA_KM_PRICE/);
});

test("CGV deposit in dirhams matches the engine conversion", () => {
    const mad = DEFAULT_STANDARD_DEPOSIT_EUR * MAD_PER_EUR; // 3300
    const cgv = read("src/components/CGVClientView.tsx");
    const thousands = String(mad).slice(0, -3);
    const rest = String(mad).slice(-3);
    for (const sep of [" ", ",", "."]) assert.ok(cgv.includes(`${thousands}${sep}${rest} MAD`), `CGV: ${thousands}${sep}${rest} MAD`);
    assert.doesNotMatch(cgv, /3[ ,.]000 MAD\)/);
});

test("city 'from' prices are never below the cheapest vehicle in our own cities", () => {
    const from = fleetFromEur();
    const tips = read("src/lib/hub-local-i18n.ts");
    for (const hub of MOROCCAN_HUBS) {
        if (isPartnerPricedHub(hub.slug)) {
            assert.match(hub.taxiComparisonText, /partenaire/, `${hub.slug}: partner price must be labelled`);
            continue;
        }
        assert.equal(hubFromPriceEur(hub), from);
        for (const m of hub.taxiComparisonText.matchAll(/(\d+) €\/j/g)) {
            assert.ok(Number(m[1]) >= from, `${hub.slug}: ${m[0]} < ${from} €`);
        }
    }
    for (const m of tips.matchAll(/(?:from|desde|vanaf|From|Desde|Vanaf) €?(\d+) ?€?\/(?:day|día|dag)/g)) {
        assert.ok(Number(m[1]) >= from, `hub-local-i18n: ${m[0]} < ${from} €`);
    }
});

test("eSIM option has the same name in the engine and the catalogue", () => {
    const engine = UPSELLS.find((u) => u.id === "esim-maroc")!;
    const catalogue = UPSELL_OPTIONS.find((u: { id: string }) => u.id === "esim-maroc")!;
    assert.equal(catalogue.name, engine.label);
    assert.equal(catalogue.priceEur, engine.priceEur);
});

test("every piste policy states that off-road damage is not covered by the Zero-Excess option", () => {
    const data = read("src/lib/morocco-data.ts");
    for (const m of data.matchAll(/pistePolicy: "([^"]+)"/g)) {
        if (m[1] === "Asphalte uniquement") continue;
        assert.match(m[1], /non couverts par la Franchise Zéro/, m[1]);
    }
});

test("activity and hotel affiliate links: real tracking or none, every direct city covered in 4 languages", async () => {
    const { HUB_EXPERIENCES, buildActivityUrl, wrapTravelpayouts } = await import("../src/lib/experiences.ts");
    const { DEFAULT_HUB_DISTRIBUTION } = await import("../src/lib/affiliate.ts");
    for (const [slug, mode] of Object.entries(DEFAULT_HUB_DISTRIBUTION)) {
        if (mode === "affiliate") continue;
        const items = HUB_EXPERIENCES[slug] ?? [];
        assert.ok(items.length >= 2, `${slug}: au moins 2 activités`);
        for (const it of items) for (const l of ["fr", "en", "es", "nl"] as const) assert.ok(it.title[l] && it.tag[l] && it.duration[l], `${it.id} ${l}`);
    }
    // Pas d'identifiant d'affiliation bidon (aucune commission) dans le code.
    const fake = SITE_FILES.filter((f) => /aid=zwincar|pid=zwincar/.test(read(f)));
    assert.deepStrictEqual(fake, []);
    // Sans campagne configurée, lien direct ; avec, redirection Travelpayouts.
    assert.match(buildActivityUrl(HUB_EXPERIENCES.marrakech[0], "test"), /^https:\/\/(www\.getyourguide\.com|tp\.media)\//);
    assert.match(wrapTravelpayouts("https://x.test/", "1", "2", "s"), /^https:\/\/tp\.media\/r\?campaign_id=1&marker=\d+&p=2&trs=\d+&sub_id=s&u=/);
    const block = read("src/components/ExperiencesBlock.tsx");
    assert.match(block, /rel="sponsored nofollow/);
});
