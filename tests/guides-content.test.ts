import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { VEHICLE_FLEET, MOROCCAN_HUBS } from "../src/lib/morocco-data.ts";

// Les guides générés (HighStory) doivent rester alignés sur la flotte et ne pointer que vers des pages existantes.
const ROOT = path.resolve(import.meta.dirname, "..");
const load = (f: string) => JSON.parse(fs.readFileSync(path.join(ROOT, "src/data", f), "utf8")) as {
    slug: string;
    sections: { heading: string; content: string }[];
    faqs: { question: string; answer: string }[];
    summaryDirectAnswer: string;
}[];
const GUIDES = [
    ...load("morocco-guides-fr.json"),
    ...load("morocco-guides-en.json"),
    ...load("morocco-guides-es.json"),
    ...load("morocco-guides-nl.json"),
    ...load("guides-airports-fr.json"),
    ...load("guides-airports-en.json"),
];
const text = (g: (typeof GUIDES)[number]) =>
    [g.summaryDirectAnswer, ...g.sections.flatMap((s) => [s.heading, s.content]), ...g.faqs.flatMap((f) => [f.question, f.answer])].join("\n");

const MANUAL = /\b(manuelle|manual|handgeschakeld|handbak)\b/i;
const AUTO = /\b(automatique|automatic|automática|automaat|automatisch)\b/i;

test("a fleet vehicle's gearbox and daily price in guide tables match the fleet", () => {
    const problems: string[] = [];
    for (const g of GUIDES) {
        for (const row of text(g).split("\n").filter((l) => l.trim().startsWith("|"))) {
            for (const v of VEHICLE_FLEET) {
                if (!row.includes(v.name)) continue;
                const cells = row.split("|").map((c) => c.trim());
                const cell = cells.find((c) => c.includes(v.name))!;
                const others = cells.filter((c) => c !== cell).join(" | ");
                const multi = VEHICLE_FLEET.filter((o) => o !== v && row.includes(o.name)).length > 0;
                if (multi) continue; // ligne qui regroupe plusieurs modèles : non vérifiable cellule par cellule
                if (v.transmission === "Automatique" && MANUAL.test(others) && !AUTO.test(others)) problems.push(`${g.slug}: ${v.name} annoncé manuel`);
                if (v.transmission === "Manuelle" && AUTO.test(others) && !MANUAL.test(others)) problems.push(`${g.slug}: ${v.name} annoncé automatique`);
                const price = others.match(/(?:€\s?(\d+)|(\d+)\s?€)\s?\/\s?(?:jour|day|día|dag)/i);
                if (price) {
                    const p = Number(price[1] ?? price[2]);
                    // standard ou remisé (10-25 %), jamais au-dessus du tarif haute saison
                    if (p > Math.ceil(v.dailyPriceEur * 1.35) || p < Math.floor(v.dailyPriceEur * 0.75 * 0.9)) problems.push(`${g.slug}: ${v.name} ${p} €/j (flotte ${v.dailyPriceEur})`);
                }
            }
        }
    }
    assert.deepStrictEqual(problems, []);
});

test("absolute zwincar.com links in guides point to routes that exist", () => {
    const hubs = MOROCCAN_HUBS.map((h) => h.slug).join("|");
    const cars = VEHICLE_FLEET.map((v) => v.id).join("|");
    const ok = new RegExp(`^/?$|^/(en|es|nl)/?$|^/maroc/(${hubs})(/(${cars}))?/?$|^/(en|es|nl)/(${hubs})(/(${cars}))?/?$|^/((en|es|nl)/)?guides(/[a-z0-9-]+)?/?$|^/cgv/?$|^/contact/?$`);
    const bad: string[] = [];
    for (const g of GUIDES) {
        for (const m of text(g).matchAll(/\]\((?:https?:\/\/(?:www\.)?zwincar\.com)?(\/[^)\s#?]*)?[^)]*\)/g)) {
            if (!m[0].includes("zwincar.com") && !m[0].startsWith("](/")) continue;
            const p = m[1] ?? "/";
            if (!ok.test(p)) bad.push(`${g.slug}: ${p}`);
        }
    }
    assert.deepStrictEqual(bad, []);
});
