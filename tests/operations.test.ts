import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { normalizeFlightNumber, quoteBooking, type BookingRecord } from "../src/lib/booking-engine.ts";
import { renderLifecycleEmail, emailDataFromRecord } from "../src/lib/lifecycle.ts";
import { readiness, upcomingItems } from "../src/lib/ops-digest.ts";
import { createVendorSession, getVendorHubBookings, getVendorPhoneForHub, vendorTokenCanAccessBooking } from "../src/lib/vendor-store.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

function record(overrides: Partial<BookingRecord> = {}): BookingRecord {
    const q = quoteBooking({
        vehicle: { id: "dacia-sandero-stepway", name: "Dacia Sandero Stepway", dailyPriceEur: 32, dailyPriceMad: 350, transmission: "Manuelle", seats: 5 },
        pickupDate: "2026-03-10",
        pickupTime: "10:00",
        returnDate: "2026-03-13",
        returnTime: "10:00",
        pickupHub: "marrakech",
        returnHub: "marrakech",
        upsells: [],
    });
    return {
        ref: "ZW-OPS01",
        version: 1,
        status: "confirmed",
        locale: "fr",
        createdAt: "2026-03-01T10:00:00.000Z",
        updatedAt: "2026-03-01T10:00:00.000Z",
        accessToken: "b".repeat(48),
        client: { fullName: "Léa Martin", email: "lea@example.com", phone: "+33612345678" },
        rental: {
            vehicleId: "dacia-sandero-stepway",
            vehicleName: "Dacia Sandero Stepway",
            transmission: "Manuelle",
            pickupHub: "marrakech",
            hubName: "Marrakech",
            returnHub: "marrakech",
            airportCode: "RAK",
            meetingPointDetail: "Terminal 1 Arrivées, Parking P2",
            pickupDate: "2026-03-10",
            pickupTime: "10:00",
            returnDate: "2026-03-13",
            returnTime: "10:00",
            days: 3,
        },
        quote: q,
        paidEur: q.acompteEur,
        events: [],
        lifecycleSent: [],
        ...overrides,
    };
}

test("new-booking WhatsApp never goes to a demo agency's number", () => {
    const phone = getVendorPhoneForHub("marrakech");
    assert.ok(phone, "Marrakech a un loueur réel");
    assert.ok(!["+212661234567", "+212660112233"].includes(phone!), `numéro de démo : ${phone}`);
});

test("the public demo vendor account never sees or touches a real booking", async () => {
    const demoToken = createVendorSession("vnd-atlas-drive");
    assert.equal(vendorTokenCanAccessBooking(demoToken, "marrakech"), false);
    assert.deepEqual(await getVendorHubBookings("marrakech", "vnd-atlas-drive"), []);
    // Le vrai loueur du hub, lui, garde l'accès.
    assert.equal(vendorTokenCanAccessBooking(createVendorSession("vnd-sandalicar"), "marrakech"), true);
});

test("flight numbers are normalised and junk is refused", () => {
    assert.equal(normalizeFlightNumber("af 1234"), "AF1234");
    assert.equal(normalizeFlightNumber("TO-4560"), "TO4560");
    assert.equal(normalizeFlightNumber("3O123"), "3O123");
    assert.equal(normalizeFlightNumber("123456"), null);
    assert.equal(normalizeFlightNumber("bonjour"), null);
});

test("customer emails make no promise the product does not keep", () => {
    const src = read("src/lib/lifecycle.ts");
    for (const banned of [/suivi automatiquement/i, /tracked automatically/i, /LOYALTY10/, /photographi/i, /moins de 2 minutes/i, /within 2 minutes/i, /−10 %|-10 %|−10%/]) {
        assert.doesNotMatch(src, banned);
    }
});

test("J-7 email asks for a missing flight number and suggests activities; not once the flight is known", () => {
    const data = emailDataFromRecord(record());
    const j7 = renderLifecycleEmail("j7_prepare", "fr", data);
    assert.match(j7.text, /numéro de vol/);
    assert.match(j7.text, /À faire autour de Marrakech/);
    assert.match(j7.html, /getyourguide|tp\.media/);
    const withFlight = renderLifecycleEmail("j7_prepare", "fr", emailDataFromRecord(record({ client: { fullName: "Léa Martin", email: "lea@example.com", phone: "+33612345678", flightNumber: "AF1234" } })));
    assert.doesNotMatch(withFlight.text, /Il nous manque votre numéro de vol/);
    const rebook = renderLifecycleEmail("rebook_holiday", "en", data);
    assert.doesNotMatch(rebook.text, /promo=/);
});

test("ops readiness flags what is missing before a pickup", () => {
    const r = record();
    assert.deepEqual(readiness(r).missing, ["loueur non prévenu", "n° de vol manquant", "permis non reçu"]);
    const ready = record({
        client: { fullName: "Léa Martin", email: "lea@example.com", phone: "+33612345678", flightNumber: "AF1234" },
        kyc: { uploadedAt: "2026-03-05T10:00:00Z", verified: false, driverAge: 30, licenseNumber: "x", licenseFile: "x", passportFile: "x" } as BookingRecord["kyc"],
        events: [{ at: "2026-03-01T10:00:00Z", type: "vendor_alerted", actor: "system" }],
    });
    assert.deepEqual(readiness(ready).missing, []);

    const items = upcomingItems(
        [r, record({ ref: "ZW-UNPAID", status: "awaiting_payment" }), record({ ref: "ZW-CANCEL", status: "cancelled" })],
        "2026-03-10",
        "2026-03-17"
    );
    assert.deepEqual(items.map((i) => i.ref), ["ZW-OPS01"]);
});

test("vendor dashboard shows no fake flight status or fake customers to real vendors", () => {
    const page = read("src/app/vendor/dashboard/page.tsx");
    assert.doesNotMatch(page, /Atterrissage confirmé|Alexandre Martin|Thomas Leroy/);
    assert.match(page, /bData\.isDemo/);
    assert.doesNotMatch(page, /b\.status === "confirmed" \|\| b\.status === "awaiting_payment"/);
});
