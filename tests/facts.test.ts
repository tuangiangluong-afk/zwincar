import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { buildFacts, affiliateHubs } from "../scripts/export-facts.ts";
import { ACOMPTE_RATE, DEFAULT_STANDARD_DEPOSIT_EUR, UPSELLS } from "../src/lib/booking-engine.ts";

const facts = buildFacts();
const texts = facts.map((f) => f.text);

test("docs/facts/zwincar.json is in sync with the code (rerun node scripts/export-facts.ts)", () => {
    const onDisk = JSON.parse(fs.readFileSync(new URL("../docs/facts/zwincar.json", import.meta.url), "utf8"));
    assert.deepStrictEqual(
        onDisk.map((f: { text: string }) => f.text),
        texts
    );
});

test("every fact carries a source and a YYYY-MM-DD check date (AnswerShaper claim-guard format)", () => {
    for (const f of facts) {
        assert.ok(f.text.length > 5 && f.source.length > 5, JSON.stringify(f));
        assert.match(f.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
    }
    assert.equal(new Set(texts).size, texts.length, "duplicate fact");
});

test("core booking rules come from the engine", () => {
    assert.ok(texts.some((t) => t.startsWith(`acompte de ${Math.round(ACOMPTE_RATE * 100)} %`)));
    assert.ok(texts.some((t) => t.includes(`caution de ${DEFAULT_STANDARD_DEPOSIT_EUR} €`)));
    const fz = UPSELLS.find((u) => u.id === "franchise-zero")!;
    assert.ok(texts.some((t) => t.includes(`Franchise Zéro : ${fz.priceEur} €/jour`)));
});

test("facts never state a guaranteed exact model, a 15-20 % deposit or a mileage cap", () => {
    for (const t of texts) {
        assert.doesNotMatch(t, /mod[eè]le exact|15 ?- ?20 ?%|\d+ ?km ?(par jour|\/ ?jour)/i, t);
    }
    assert.ok(texts.some((t) => t.startsWith("kilométrage illimité")));
    assert.ok(texts.some((t) => t.includes("équivalent de même catégorie")));
});

test("affiliate hubs never get our own meeting point or deposit as a fact", () => {
    for (const h of affiliateHubs()) {
        assert.ok(!texts.some((t) => t.startsWith(`${h.name} : point de rendez-vous`)), h.name);
    }
});
