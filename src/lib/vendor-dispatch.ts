export interface DispatchPayload {
    ref: string;
    clientName: string;
    clientPhone: string;
    clientEmail?: string;
    flightNumber?: string | null;
    vehicleName: string;
    hubName: string;
    airportCode?: string;
    meetingPointDetail?: string;
    pickupDate: string;
    pickupTime: string;
    returnDate: string;
    returnTime: string;
    days: number;
    balanceMad: number;
    balanceEur: number;
    hasZeroDeposit: boolean;
    depositEur: number;
}

export function buildPartnerDispatchMessage(
    b: DispatchPayload,
    lang: "fr" | "ar",
    partnerName?: string
): string {
    const first = partnerName?.split(" ")[0] || "";
    const airport = b.airportCode ? ` (${b.airportCode})` : "";
    const flight = b.flightNumber || (lang === "ar" ? "غير محدد" : "À confirmer");

    if (lang === "ar") {
        const deposit = b.hasZeroDeposit
            ? "0 درهم كوسيون / 0 فرانشيز (بدون بلوكاج فالكارط وبدون باسبور — غير صور الباسبور والبيرمي)"
            : `${b.depositEur} أورو كوسيون (ترجع للكليان عند الاسترجاع)`;

        return [
            `سلام ${first}، هاد الحجز تأكد وخلص الكليان لافونس ديالو:`,
            ``,
            `• رقم الملف: ${b.ref}`,
            `• السيارة: ${b.vehicleName}`,
            `• الكليان: ${b.clientName}`,
            `• الهاتف / واتساب: ${b.clientPhone || "غير محدد"}`,
            b.clientEmail ? `• الايميل: ${b.clientEmail}` : null,
            `• رقم الرحلة: ${flight}`,
            `• التسليم: ${b.hubName}${airport} — ${b.pickupDate} مع ${b.pickupTime}`,
            b.meetingPointDetail ? `• نقطة اللقاء: ${b.meetingPointDetail}` : null,
            `• الاسترجاع: ${b.returnDate} مع ${b.returnTime} (${b.days} أيام)`,
            `• الباقي كاش عند التسليم: ${b.balanceMad} درهم (~${b.balanceEur} أورو)`,
            `• الكوسيون: ${deposit}`,
            `• مهم: التأمين غير الطريق المعبدة (goudron) — أضرار الـ piste ما داخلاش.`,
            ``,
            `أكد ليا عفاك أنك حجزتي السيارة لهاد التواريخ. شكراً!`,
        ]
            .filter((line): line is string => line !== null)
            .join("\n");
    }

    const depositFr = b.hasZeroDeposit
        ? "0 € (Franchise Zéro — aucune empreinte, aucun passeport conservé)"
        : `${b.depositEur} € (caution standard remboursable au retour)`;

    return [
        `Salam ${first || ""},`,
        ``,
        `Nouvelle réservation confirmée ZwinCar à bloquer sur votre planning :`,
        ``,
        `• Dossier : ${b.ref}`,
        `• Véhicule : ${b.vehicleName}`,
        `• Client : ${b.clientName}`,
        `• Tél / WhatsApp : ${b.clientPhone || "Non renseigné"}`,
        b.clientEmail ? `• Email : ${b.clientEmail}` : null,
        `• N° de vol : ${flight}`,
        `• Remise : ${b.hubName}${airport} — ${b.pickupDate} à ${b.pickupTime}`,
        b.meetingPointDetail ? `• Point RDV : ${b.meetingPointDetail}` : null,
        `• Retour : ${b.returnDate} à ${b.returnTime} (${b.days} j)`,
        `• Solde cash à encaisser : ${b.balanceMad} MAD (~${b.balanceEur} €)`,
        `• Caution : ${depositFr}`,
        `• Note assurance : routes goudronnées couvertes — dommages piste exclus.`,
        ``,
        `Merci de nous confirmer le blocage du véhicule pour ces dates.`,
        `L'équipe ZwinCar – hello@zwincar.com`,
    ]
        .filter((line): line is string => line !== null)
        .join("\n");
}

export function buildPartnerWhatsAppUrl(phone: string, text: string): string {
    const clean = phone.replace(/[^0-9]/g, "");
    return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

export function agencyServesHub(
    agency: { cityHub: string; servedHubs?: string[] },
    hub: string
): boolean {
    const target = hub.toLowerCase();
    if (agency.servedHubs?.length) {
        return agency.servedHubs.some((h) => h.toLowerCase() === target);
    }
    return agency.cityHub.toLowerCase() === target;
}
