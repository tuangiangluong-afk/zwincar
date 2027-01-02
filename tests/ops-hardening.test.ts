import test from "node:test";
import assert from "node:assert/strict";
import {
    authenticateAdmin,
    createAdminSession,
    getAdminFromToken,
    isSuperAdmin,
} from "../src/lib/admin-auth.ts";
import { getDeliveryFeeForCity, type PartnerProfile } from "../src/lib/partner-store.ts";
import {
    createVendorSessionForAgency,
    getVendorFromToken,
    getVendorHubBookings,
} from "../src/lib/vendor-store.ts";
import { getBookingStore } from "../src/lib/booking-store.ts";
import type { BookingRecord } from "../src/lib/booking-engine.ts";
import { executeCopilotReadTool } from "../src/lib/copilot-tools.ts";
import {
    addCopilotMemoryNote,
    appendCopilotSessionMessages,
    getCopilotSessionHistory,
    listCopilotMemoryNotes,
} from "../src/lib/copilot-memory.ts";

test("RBAC: super_admin vs ops collaborator via ADMIN_TEAM_ACCOUNTS", async () => {
    const prev = process.env.ADMIN_TEAM_ACCOUNTS;
    process.env.ADMIN_TEAM_ACCOUNTS = "collab@zwincar.com:OpsPass2026!:ops:Yassine Ops";
    try {
        const superRes = await authenticateAdmin("locapartoo@gmail.com", "ZwinAdmin2026!");
        assert.ok(superRes, "Super admin should authenticate");
        assert.equal(isSuperAdmin(superRes.admin), true);

        const opsRes = await authenticateAdmin("collab@zwincar.com", "OpsPass2026!");
        assert.ok(opsRes, "Ops collaborator should authenticate");
        assert.equal(opsRes.admin.role, "ops");
        assert.equal(isSuperAdmin(opsRes.admin), false);

        const verified = getAdminFromToken(opsRes.token);
        assert.ok(verified);
        assert.equal(verified.email, "collab@zwincar.com");
        assert.equal(verified.role, "ops");

        const wrongPass = await authenticateAdmin("collab@zwincar.com", "WrongPass");
        assert.equal(wrongPass, null);

        const crafted = createAdminSession({
            id: "adm-test",
            email: "agent@zwincar.com",
            name: "Agent",
            role: "ops",
        });
        assert.equal(isSuperAdmin(getAdminFromToken(crafted)), false);
    } finally {
        if (prev === undefined) delete process.env.ADMIN_TEAM_ACCOUNTS;
        else process.env.ADMIN_TEAM_ACCOUNTS = prev;
    }
});

test("Partner delivery fee matrix computes home hub free and cross-city fees", () => {
    const imad: PartnerProfile = {
        id: "imad-1",
        name: "Imad Location Marrakech",
        citySlug: "marrakech",
        servedHubs: ["marrakech", "rabat", "nador"],
        managerName: "Imad",
        whatsappPhone: "+212600000001",
        preferredLang: "fr",
        status: "active",
        reliabilityScore: 5,
        totalBookingsHandled: 4,
        deliveryFees: [
            { citySlug: "rabat", deliveryMad: 800, returnMad: 800 },
            { citySlug: "nador", deliveryMad: 1500, returnMad: 1500 },
        ],
        defaultRates: [{ category: "Dacia Duster 4x4", dailyNetMad: 350 }],
        acceptsZeroDeposit: true,
        pisteAllowed: true,
        createdAt: new Date().toISOString(),
        source: "supabase",
    };

    const home = getDeliveryFeeForCity(imad, "marrakech");
    assert.deepEqual(home, { deliveryMad: 0, returnMad: 0, totalMad: 0, notes: "Hub d'origine (gratuit)" });

    const rabat = getDeliveryFeeForCity(imad, "rabat");
    assert.equal(rabat?.totalMad, 1600);

    const nador = getDeliveryFeeForCity(imad, "nador");
    assert.equal(nador?.totalMad, 3000);

    const unknown = getDeliveryFeeForCity(imad, "dakhla");
    assert.equal(unknown, null);
});

test("Vendor stateless session token works for Supabase-backed agencies", () => {
    const token = createVendorSessionForAgency({
        id: "supabase-agency-uuid-123",
        agencyName: "Imad Location Marrakech",
        cityHub: "marrakech",
        servedHubs: ["marrakech", "rabat"],
        preferredLang: "fr",
        iceNumber: "SUPABASE",
        rcNumber: "",
        address: "marrakech",
        fleetSizeEstimate: "5",
        managerName: "Imad",
        managerPhone: "+212699999999",
        dispatchPhone247: "+212699999999",
        managerEmail: "imad@example.com",
        status: "active",
        createdAt: new Date().toISOString(),
    });

    const decoded = getVendorFromToken(token);
    assert.ok(decoded, "Stateless vendor token should decode");
    assert.equal(decoded.id, "supabase-agency-uuid-123");
    assert.equal(decoded.agencyName, "Imad Location Marrakech");
});

test("Vendor portal isolation: assigned booking is visible ONLY to assigned partner (even cross-hub)", async () => {
    // Force memory store for isolated test
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
        const store = getBookingStore();
        assert.equal(store.kind, "memory");
        const now = new Date().toISOString();
        const ref = `ZW-ISO-${Date.now()}`;
        const record: BookingRecord = {
            ref,
            version: 1,
            status: "confirmed",
            locale: "en",
            createdAt: now,
            updatedAt: now,
            accessToken: "tok_iso_123",
            client: { fullName: "Test Client", email: "c@test.com", phone: "+33600000000", flightNumber: "LO164" },
            rental: {
                vehicleId: "dacia-duster-4x4",
                vehicleName: "Dacia Duster 4x4",
                vehicleCategory: "SUV & 4x4",
                vehicleImage: "",
                transmission: "Manuelle",
                pickupHub: "rabat",
                returnHub: "rabat",
                hubName: "Rabat",
                airportCode: "RBA",
                meetingPointDetail: "RBA Airport",
                pickupDate: "2027-02-23",
                pickupTime: "10:00",
                returnDate: "2027-03-11",
                returnTime: "10:00",
                days: 16,
            },
            quote: {
                days: 16,
                currency: "EUR",
                baseEur: 928,
                baseMad: 10208,
                extrasEur: 160,
                extrasMad: 1760,
                totalEur: 1088,
                totalMad: 11968,
                acompteEur: 218,
                acompteMad: 2398,
                balanceEur: 870,
                balanceMad: 9570,
                depositEur: 0,
                depositMad: 0,
                dailyRateEur: 58,
                dailyRateMad: 640,
                discountRate: 0,
                seasonMultiplier: 1,
                seasonLabel: "Standard",
                crossHub: false,
                youngDriver: false,
                hasZeroDeposit: true,
                upsells: ["franchise-zero"],
                lines: [],
            },
            paidEur: 218,
            events: [],
            lifecycleSent: [],
            assignedVendor: {
                id: "imad-uuid",
                name: "Imad Location Marrakech",
                phone: "+212689518479",
                lang: "ar",
                balanceMad: 9570,
                netCostMad: 7000,
                pisteAllowed: true,
                assignedAt: now,
            },
        };
        await store.create(record);

        // Imad (Marrakech hub) MUST see his Rabat booking because it's assigned to him
        const imadBookings = await getVendorHubBookings("marrakech", "imad-uuid", { phone: "+212689518479" });
        assert.ok(imadBookings.some((b) => b.ref === ref), "Assigned partner must see cross-hub booking");

        // Another Rabat partner MUST NOT see Imad's assigned booking
        const otherRabat = await getVendorHubBookings("rabat", "other-rabat-uuid", { phone: "+212611111111" });
        assert.equal(otherRabat.some((b) => b.ref === ref), false, "Other partner must NOT see assigned booking");

        // Demo agency MUST NOT see anything
        const demo = await getVendorHubBookings("rabat", "vnd-atlas-drive");
        assert.equal(demo.length, 0);
    } finally {
        if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
        if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    }
});

test("Copilot read tool calculate_official_quote uses booking-engine accurately", async () => {
    const res = (await executeCopilotReadTool(
        "calculate_official_quote",
        {
            vehicleQuery: "dacia-duster-4x4",
            pickupDate: "2027-01-03",
            pickupTime: "10:00",
            returnDate: "2027-01-07",
            returnTime: "20:00",
            pickupHub: "marrakech",
        },
        { isSuperAdmin: true }
    )) as { days?: number; standard?: { totalEur: number }; serenity?: { totalEur: number } };

    assert.equal(res.days, 5, "10:00 -> 20:00 over 4 days = 5 days billed");
    assert.ok((res.standard?.totalEur || 0) > 0);
    assert.ok((res.serenity?.totalEur || 0) > (res.standard?.totalEur || 0));
});

test("Copilot persistent memory & session history fallback cleanly", async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
        const key = `test:ctx:${Date.now()}`;
        await appendCopilotSessionMessages(
            key,
            [{ id: "m1", role: "user", text: "Test memory", createdAt: new Date().toISOString() }],
            "admin@test.com"
        );
        const hist = await getCopilotSessionHistory(key);
        assert.equal(hist.length, 1);
        assert.equal(hist[0].text, "Test memory");

        const note = await addCopilotMemoryNote({
            scope: "hub:agadir",
            content: "Hicham complet 14-21 janv 2027",
            createdBy: "admin@test.com",
        });
        const notes = await listCopilotMemoryNotes(10);
        assert.ok(notes.some((n) => n.id === note.id));
    } finally {
        if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
        if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    }
});

test("Copilot get_booking_context redacts KYC licenseNumber and rejects short queries", async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
        const shortRes = (await executeCopilotReadTool("get_booking_context", { query: "a" }, { isSuperAdmin: true })) as {
            count: number;
            error?: string;
        };
        assert.equal(shortRes.count, 0);
        assert.ok(shortRes.error);

        const store = getBookingStore();
        const now = new Date().toISOString();
        const ref = `ZW-KYC-${Date.now()}`;
        await store.create({
            ref,
            version: 1,
            status: "confirmed",
            locale: "fr",
            createdAt: now,
            updatedAt: now,
            accessToken: "secret_tok",
            client: { fullName: "KYC Test", email: "kyc@test.com", phone: "+33612345678" },
            rental: {
                vehicleId: "dacia-duster-4x4",
                vehicleName: "Dacia Duster 4x4",
                vehicleCategory: "SUV & 4x4",
                vehicleImage: "",
                transmission: "Manuelle",
                pickupHub: "marrakech",
                returnHub: "marrakech",
                hubName: "Marrakech",
                airportCode: "RAK",
                meetingPointDetail: "RAK",
                pickupDate: "2027-02-01",
                pickupTime: "10:00",
                returnDate: "2027-02-05",
                returnTime: "10:00",
                days: 4,
            },
            quote: {
                days: 4, currency: "EUR", baseEur: 232, baseMad: 2560, extrasEur: 0, extrasMad: 0,
                totalEur: 232, totalMad: 2560, acompteEur: 46, acompteMad: 506, balanceEur: 186, balanceMad: 2054,
                depositEur: 300, depositMad: 3300, dailyRateEur: 58, dailyRateMad: 640, discountRate: 0,
                seasonMultiplier: 1, seasonLabel: "Standard", crossHub: false, youngDriver: false,
                hasZeroDeposit: false, upsells: [], lines: [],
            },
            paidEur: 46,
            kyc: { uploadedAt: now, verified: true, driverAge: 43, licenseNumber: "SENSITIVE-32701497-M", licenseFile: "/api/attachments/x" },
            events: [],
            lifecycleSent: [],
        });

        const res = (await executeCopilotReadTool("get_booking_context", { query: ref }, { isSuperAdmin: true })) as {
            bookings: Array<{ kyc?: Record<string, unknown> }>;
        };
        assert.equal(res.bookings.length, 1);
        assert.equal(res.bookings[0].kyc?.verified, true);
        assert.equal(res.bookings[0].kyc?.driverAge, 43);
        assert.equal(res.bookings[0].kyc?.licenseNumber, undefined, "CRITICAL: licenseNumber must NEVER be sent to Gemini");
        assert.equal(res.bookings[0].kyc?.licenseFile, undefined, "CRITICAL: licenseFile must NEVER be sent to Gemini");
    } finally {
        if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
        if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    }
});
