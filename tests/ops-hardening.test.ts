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
} from "../src/lib/vendor-store.ts";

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
