/**
 * Emails du cycle de vie de la réservation, en 4 langues.
 *
 * C'est cette séquence qui porte le taux de conversion réel : rappel de voyage,
 * instructions de retrait, check-in, demande d'avis, relance de re-réservation.
 * Chaque email est identifié par une clé stable (`REF:type`) pour garantir un
 * envoi unique même si le cron tourne plusieurs fois.
 */

import type { BookingRecord, LifecycleEmailType, Locale } from "./booking-engine";
import { MOROCCAN_HUBS } from "./morocco-data.ts";
import { buildActivityUrl, experiencesForHub } from "./experiences.ts";

export interface EmailContent {
    subject: string;
    html: string;
    text: string;
}

export interface EmailData {
    ref: string;
    firstName: string;
    vehicleName: string;
    hubName: string;
    meetingPoint: string;
    pickupDate: string;
    pickupTime: string;
    returnDate: string;
    returnTime: string;
    days: number;
    balanceEur: number;
    balanceMad: number;
    depositEur: number;
    zeroDeposit: boolean;
    voucherUrl: string;
    whatsappUrl: string;
    reviewUrl: string;
    rebookUrl: string;
    /** Point de restitution (hub de retour). */
    returnPoint: string;
    flightNumber?: string;
    /** Activités proposées dans l'email J-7 (affiliation, lien partenaire). */
    activities: { title: Record<Locale, string>; url: string }[];
}

type Copy = {
    subject: string;
    heading: string;
    paragraphs: string[];
    cta?: { label: string; hrefKey: "voucherUrl" | "whatsappUrl" | "reviewUrl" | "rebookUrl" };
};

const COPY: Record<Locale, Record<LifecycleEmailType, Copy>> = {
    fr: {
        h1_unpaid: {
            subject: "Votre {{vehicle}} à {{hubName}} n'est pas encore bloqué",
            heading: "Il ne reste qu'une étape pour garantir votre véhicule",
            paragraphs: [
                "Bonjour {{firstName}}, votre demande pour le {{vehicle}} du {{pickupDate}} au {{returnDate}} est bien enregistrée, mais le véhicule n'est pas encore bloqué.",
                "Le véhicule est bloqué dès le paiement de l'acompte de 20 %. Une question ? Répondez à votre agent sur WhatsApp.",
            ],
            cta: { label: "Finaliser sur WhatsApp", hrefKey: "whatsappUrl" },
        },
        j7_prepare: {
            subject: "Votre {{vehicle}} vous attend dans 7 jours — préparez votre arrivée",
            heading: "J-7 : tout est prêt pour votre location au Maroc",
            paragraphs: [
                "Bonjour {{firstName}}, votre {{vehicle}} est réservé à {{hubName}} du {{pickupDate}} au {{returnDate}} ({{days}} jours).",
                "Pensez à vérifier votre permis (1 an minimum) et votre passeport. Le solde de {{balanceEur}} € se règle à la remise des clés, en espèces ou par carte de débit.",
                "Point de rencontre : {{meetingPoint}}.",
                "{{flightAsk}}",
            ],
            cta: { label: "Voir mon voucher", hrefKey: "voucherUrl" },
        },
        j3_flight: {
            subject: "Votre numéro de vol pour le retrait à {{hubName}}",
            heading: "Il nous manque votre numéro de vol",
            paragraphs: [
                "Bonjour {{firstName}}, votre {{vehicle}} vous attend le {{pickupDate}} à {{pickupTime}}.",
                "Indiquez votre numéro de vol sur votre voucher : l'agent saura à quelle heure vous attendre, même si votre vol a du retard.",
            ],
            cta: { label: "Ajouter mon numéro de vol", hrefKey: "voucherUrl" },
        },
        j1_pickup: {
            subject: "Demain : retrait de votre {{vehicle}} à {{hubName}}",
            heading: "J-1 : où et quand nous retrouver",
            paragraphs: [
                "Bonjour {{firstName}}, retrait le {{pickupDate}} à {{pickupTime}} — {{meetingPoint}}.",
                "Caution : {{depositLine}}. Cartes de débit et espèces acceptées.",
                "Pour gagner du temps sur place, ajoutez la photo de votre permis sur votre voucher. Un retard de vol ? Prévenez votre agent sur WhatsApp.",
            ],
            cta: { label: "Ouvrir mon voucher", hrefKey: "voucherUrl" },
        },
        j0_checkin: {
            subject: "C'est aujourd'hui — votre {{vehicle}} vous attend",
            heading: "Jour J : vos clés vous attendent",
            paragraphs: [
                "Bonjour {{firstName}}, rendez-vous à {{pickupTime}} — {{meetingPoint}}.",
                "Ayez sous la main : permis de conduire original, passeport ou CNI, et le solde de {{balanceEur}} € (ou {{balanceMad}} MAD).",
                "Un imprévu ? Écrivez à votre agent sur WhatsApp.",
            ],
            cta: { label: "Ouvrir WhatsApp", hrefKey: "whatsappUrl" },
        },
        jr_return: {
            subject: "Retour de votre {{vehicle}} aujourd'hui à {{returnTime}}",
            heading: "Jour du retour : les 3 points à vérifier",
            paragraphs: [
                "Bonjour {{firstName}}, retour prévu aujourd'hui à {{returnTime}} — {{returnPoint}}.",
                "Carburant : rendez le véhicule au même niveau qu'au départ. Une tolérance de 59 minutes s'applique sur l'heure de retour.",
                "Besoin de plus de temps ? Écrivez à votre agent sur WhatsApp avant l'heure prévue.",
            ],
            cta: { label: "Contacter mon agent", hrefKey: "whatsappUrl" },
        },
        j1_review: {
            subject: "Comment s'est passée votre location, {{firstName}} ?",
            heading: "Votre avis aide les prochains voyageurs",
            paragraphs: [
                "Bonjour {{firstName}}, merci d'avoir choisi ZwinCar pour votre {{vehicle}}.",
                "Un avis honnête, même critique, nous aide à garder les meilleures agences locales. Cela prend 30 secondes.",
                "Votre caution ({{depositLine}}) a été traitée au retour : contactez-nous si vous constatez un écart.",
            ],
            cta: { label: "Laisser un avis", hrefKey: "reviewUrl" },
        },
        rebook_business: {
            subject: "Un prochain déplacement à {{hubName}} ?",
            heading: "Votre voiture vous attend au prochain atterrissage",
            paragraphs: [
                "Bonjour {{firstName}}, si vous revenez à {{hubName}}, réservez en 2 minutes : même point de rencontre, même agent, caution 0 € possible.",
                "Annulation gratuite jusqu'à 48 h avant le retrait.",
            ],
            cta: { label: "Réserver à {{hubName}}", hrefKey: "rebookUrl" },
        },
        rebook_holiday: {
            subject: "Le Maroc l'an prochain, {{firstName}} ?",
            heading: "Vos dates de l'an dernier approchent",
            paragraphs: [
                "Bonjour {{firstName}}, l'an dernier vous rouliez en {{vehicle}} à partir du {{pickupDate}}.",
                "Si vous revenez aux mêmes dates, réservez tôt : les prix montent à l'approche des vacances. Annulation gratuite jusqu'à 48 h avant le retrait.",
            ],
            cta: { label: "Voir les prix à {{hubName}}", hrefKey: "rebookUrl" },
        },
    },
    en: {
        h1_unpaid: {
            subject: "Your {{vehicle}} in {{hubName}} is not locked in yet",
            heading: "One step left to secure your car",
            paragraphs: [
                "Hi {{firstName}}, your request for the {{vehicle}} from {{pickupDate}} to {{returnDate}} is saved, but the car is not locked in yet.",
                "The car is locked in as soon as the 20% deposit is paid. Any question? Reply to your agent on WhatsApp.",
            ],
            cta: { label: "Finish on WhatsApp", hrefKey: "whatsappUrl" },
        },
        j7_prepare: {
            subject: "Your {{vehicle}} is ready in 7 days — plan your arrival",
            heading: "7 days to go: your Morocco rental is confirmed",
            paragraphs: [
                "Hi {{firstName}}, your {{vehicle}} is booked at {{hubName}} from {{pickupDate}} to {{returnDate}} ({{days}} days).",
                "Please check your driving licence (held at least 1 year) and passport. The {{balanceEur}} € balance is paid when you collect the keys, in cash or by debit card.",
                "Meeting point: {{meetingPoint}}.",
                "{{flightAsk}}",
            ],
            cta: { label: "View my voucher", hrefKey: "voucherUrl" },
        },
        j3_flight: {
            subject: "Your flight number for pickup in {{hubName}}",
            heading: "We're missing your flight number",
            paragraphs: [
                "Hi {{firstName}}, your {{vehicle}} is waiting for you on {{pickupDate}} at {{pickupTime}}.",
                "Add your flight number on your voucher so the agent knows when to expect you, even if your flight is late.",
            ],
            cta: { label: "Add my flight number", hrefKey: "voucherUrl" },
        },
        j1_pickup: {
            subject: "Tomorrow: collecting your {{vehicle}} in {{hubName}}",
            heading: "Tomorrow: where and when to meet us",
            paragraphs: [
                "Hi {{firstName}}, pickup on {{pickupDate}} at {{pickupTime}} — {{meetingPoint}}.",
                "Deposit: {{depositLine}}. Debit cards and cash accepted.",
                "To save time on the spot, add a photo of your licence on your voucher. Flight delayed? Let your agent know on WhatsApp.",
            ],
            cta: { label: "Open my voucher", hrefKey: "voucherUrl" },
        },
        j0_checkin: {
            subject: "It's today — your {{vehicle}} is waiting",
            heading: "Pickup day: your keys are waiting",
            paragraphs: [
                "Hi {{firstName}}, see you at {{pickupTime}} — {{meetingPoint}}.",
                "Have with you: your original driving licence, passport or ID card, and the {{balanceEur}} € balance (or {{balanceMad}} MAD).",
                "Something came up? Message your agent on WhatsApp.",
            ],
            cta: { label: "Open WhatsApp", hrefKey: "whatsappUrl" },
        },
        jr_return: {
            subject: "Returning your {{vehicle}} today at {{returnTime}}",
            heading: "Return day: 3 things to check",
            paragraphs: [
                "Hi {{firstName}}, your return is due today at {{returnTime}} — {{returnPoint}}.",
                "Fuel: return the car with the same level as at pickup. A 59-minute grace period applies to the return time.",
                "Need more time? Message your agent on WhatsApp before the return time.",
            ],
            cta: { label: "Contact my agent", hrefKey: "whatsappUrl" },
        },
        j1_review: {
            subject: "How was your rental, {{firstName}}?",
            heading: "Your review helps the next travellers",
            paragraphs: [
                "Hi {{firstName}}, thank you for choosing ZwinCar for your {{vehicle}}.",
                "An honest review, even a critical one, helps us keep the best local agencies. It takes 30 seconds.",
                "Your deposit ({{depositLine}}) was settled at return: contact us if anything looks wrong.",
            ],
            cta: { label: "Leave a review", hrefKey: "reviewUrl" },
        },
        rebook_business: {
            subject: "Another trip to {{hubName}} coming up?",
            heading: "Your car is ready for your next landing",
            paragraphs: [
                "Hi {{firstName}}, if you're coming back to {{hubName}}, book in 2 minutes: same meeting point, same agent, €0 deposit option.",
                "Free cancellation up to 48 hours before pickup.",
            ],
            cta: { label: "Book in {{hubName}}", hrefKey: "rebookUrl" },
        },
        rebook_holiday: {
            subject: "Morocco again next year, {{firstName}}?",
            heading: "Last year's dates are coming up",
            paragraphs: [
                "Hi {{firstName}}, last year you drove a {{vehicle}} from {{pickupDate}}.",
                "If you're coming back on the same dates, book early: prices rise as the holidays get closer. Free cancellation up to 48 hours before pickup.",
            ],
            cta: { label: "See prices in {{hubName}}", hrefKey: "rebookUrl" },
        },
    },
    es: {
        h1_unpaid: {
            subject: "Su {{vehicle}} en {{hubName}} aún no está bloqueado",
            heading: "Solo queda un paso para asegurar su coche",
            paragraphs: [
                "Hola {{firstName}}, su solicitud del {{vehicle}} del {{pickupDate}} al {{returnDate}} está registrada, pero el coche aún no está bloqueado.",
                "El coche queda bloqueado en cuanto se paga el anticipo del 20 %. ¿Alguna pregunta? Responda a su agente por WhatsApp.",
            ],
            cta: { label: "Finalizar por WhatsApp", hrefKey: "whatsappUrl" },
        },
        j7_prepare: {
            subject: "Su {{vehicle}} le espera en 7 días — prepare su llegada",
            heading: "Faltan 7 días: su alquiler en Marruecos está confirmado",
            paragraphs: [
                "Hola {{firstName}}, su {{vehicle}} está reservado en {{hubName}} del {{pickupDate}} al {{returnDate}} ({{days}} días).",
                "Compruebe su permiso de conducir (mínimo 1 año) y su pasaporte. El saldo de {{balanceEur}} € se paga al recoger las llaves, en efectivo o con tarjeta de débito.",
                "Punto de encuentro: {{meetingPoint}}.",
                "{{flightAsk}}",
            ],
            cta: { label: "Ver mi bono", hrefKey: "voucherUrl" },
        },
        j3_flight: {
            subject: "Su número de vuelo para la recogida en {{hubName}}",
            heading: "Nos falta su número de vuelo",
            paragraphs: [
                "Hola {{firstName}}, su {{vehicle}} le espera el {{pickupDate}} a las {{pickupTime}}.",
                "Indique su número de vuelo en su bono: el agente sabrá a qué hora esperarle, aunque su vuelo se retrase.",
            ],
            cta: { label: "Añadir mi número de vuelo", hrefKey: "voucherUrl" },
        },
        j1_pickup: {
            subject: "Mañana: recogida de su {{vehicle}} en {{hubName}}",
            heading: "Mañana: dónde y cuándo encontrarnos",
            paragraphs: [
                "Hola {{firstName}}, recogida el {{pickupDate}} a las {{pickupTime}} — {{meetingPoint}}.",
                "Fianza: {{depositLine}}. Se aceptan tarjetas de débito y efectivo.",
                "Para ganar tiempo, añada la foto de su permiso en su bono. ¿Vuelo retrasado? Avise a su agente por WhatsApp.",
            ],
            cta: { label: "Abrir mi bono", hrefKey: "voucherUrl" },
        },
        j0_checkin: {
            subject: "Es hoy — su {{vehicle}} le espera",
            heading: "Día de recogida: sus llaves le esperan",
            paragraphs: [
                "Hola {{firstName}}, le esperamos a las {{pickupTime}} — {{meetingPoint}}.",
                "Lleve consigo: permiso de conducir original, pasaporte o DNI, y el saldo de {{balanceEur}} € (o {{balanceMad}} MAD).",
                "¿Algún imprevisto? Escriba a su agente por WhatsApp.",
            ],
            cta: { label: "Abrir WhatsApp", hrefKey: "whatsappUrl" },
        },
        jr_return: {
            subject: "Devolución de su {{vehicle}} hoy a las {{returnTime}}",
            heading: "Día de devolución: 3 puntos a revisar",
            paragraphs: [
                "Hola {{firstName}}, la devolución está prevista hoy a las {{returnTime}} — {{returnPoint}}.",
                "Combustible: devuelva el coche con el mismo nivel que en la recogida. Se aplica una tolerancia de 59 minutos sobre la hora de devolución.",
                "¿Necesita más tiempo? Escriba a su agente por WhatsApp antes de la hora prevista.",
            ],
            cta: { label: "Contactar a mi agente", hrefKey: "whatsappUrl" },
        },
        j1_review: {
            subject: "¿Qué tal su alquiler, {{firstName}}?",
            heading: "Su opinión ayuda a los próximos viajeros",
            paragraphs: [
                "Hola {{firstName}}, gracias por elegir ZwinCar para su {{vehicle}}.",
                "Una opinión sincera, incluso crítica, nos ayuda a quedarnos con las mejores agencias locales. Solo lleva 30 segundos.",
                "Su fianza ({{depositLine}}) se gestionó en la devolución: contáctenos si ve alguna diferencia.",
            ],
            cta: { label: "Dejar una opinión", hrefKey: "reviewUrl" },
        },
        rebook_business: {
            subject: "¿Otro viaje a {{hubName}}?",
            heading: "Su coche le espera en el próximo aterrizaje",
            paragraphs: [
                "Hola {{firstName}}, si vuelve a {{hubName}}, reserve en 2 minutos: mismo punto de encuentro, mismo agente, opción de fianza 0 €.",
                "Cancelación gratuita hasta 48 horas antes de la recogida.",
            ],
            cta: { label: "Reservar en {{hubName}}", hrefKey: "rebookUrl" },
        },
        rebook_holiday: {
            subject: "¿Marruecos el año que viene, {{firstName}}?",
            heading: "Se acercan sus fechas del año pasado",
            paragraphs: [
                "Hola {{firstName}}, el año pasado condujo un {{vehicle}} a partir del {{pickupDate}}.",
                "Si vuelve en las mismas fechas, reserve pronto: los precios suben al acercarse las vacaciones. Cancelación gratuita hasta 48 horas antes de la recogida.",
            ],
            cta: { label: "Ver precios en {{hubName}}", hrefKey: "rebookUrl" },
        },
    },
    nl: {
        h1_unpaid: {
            subject: "Uw {{vehicle}} in {{hubName}} is nog niet vastgelegd",
            heading: "Nog één stap om uw auto vast te leggen",
            paragraphs: [
                "Hallo {{firstName}}, uw aanvraag voor de {{vehicle}} van {{pickupDate}} tot {{returnDate}} is geregistreerd, maar de auto is nog niet vastgelegd.",
                "De auto wordt vastgelegd zodra de aanbetaling van 20% is betaald. Vragen? Antwoord uw agent via WhatsApp.",
            ],
            cta: { label: "Afronden via WhatsApp", hrefKey: "whatsappUrl" },
        },
        j7_prepare: {
            subject: "Uw {{vehicle}} staat over 7 dagen klaar — bereid uw aankomst voor",
            heading: "Nog 7 dagen: uw huurauto in Marokko is bevestigd",
            paragraphs: [
                "Hallo {{firstName}}, uw {{vehicle}} is geboekt in {{hubName}} van {{pickupDate}} tot {{returnDate}} ({{days}} dagen).",
                "Controleer uw rijbewijs (minimaal 1 jaar) en paspoort. Het saldo van {{balanceEur}} € betaalt u bij de sleuteloverdracht, contant of met een debetkaart.",
                "Ontmoetingspunt: {{meetingPoint}}.",
                "{{flightAsk}}",
            ],
            cta: { label: "Mijn voucher bekijken", hrefKey: "voucherUrl" },
        },
        j3_flight: {
            subject: "Uw vluchtnummer voor het ophalen in {{hubName}}",
            heading: "We missen uw vluchtnummer",
            paragraphs: [
                "Hallo {{firstName}}, uw {{vehicle}} staat klaar op {{pickupDate}} om {{pickupTime}}.",
                "Vul uw vluchtnummer in op uw voucher, zodat de agent weet wanneer u aankomt, ook als uw vlucht vertraagd is.",
            ],
            cta: { label: "Mijn vluchtnummer toevoegen", hrefKey: "voucherUrl" },
        },
        j1_pickup: {
            subject: "Morgen: ophalen van uw {{vehicle}} in {{hubName}}",
            heading: "Morgen: waar en wanneer we elkaar zien",
            paragraphs: [
                "Hallo {{firstName}}, ophalen op {{pickupDate}} om {{pickupTime}} — {{meetingPoint}}.",
                "Borg: {{depositLine}}. Debetkaarten en contant geld worden geaccepteerd.",
                "Bespaar tijd ter plaatse: voeg een foto van uw rijbewijs toe op uw voucher. Vlucht vertraagd? Laat het uw agent weten via WhatsApp.",
            ],
            cta: { label: "Mijn voucher openen", hrefKey: "voucherUrl" },
        },
        j0_checkin: {
            subject: "Het is vandaag — uw {{vehicle}} staat klaar",
            heading: "Ophaaldag: uw sleutels liggen klaar",
            paragraphs: [
                "Hallo {{firstName}}, tot straks om {{pickupTime}} — {{meetingPoint}}.",
                "Neem mee: uw originele rijbewijs, paspoort of identiteitskaart, en het saldo van {{balanceEur}} € (of {{balanceMad}} MAD).",
                "Iets onverwachts? Stuur uw agent een bericht via WhatsApp.",
            ],
            cta: { label: "WhatsApp openen", hrefKey: "whatsappUrl" },
        },
        jr_return: {
            subject: "Inleveren van uw {{vehicle}} vandaag om {{returnTime}}",
            heading: "Inleverdag: 3 punten om te controleren",
            paragraphs: [
                "Hallo {{firstName}}, het inleveren staat vandaag gepland om {{returnTime}} — {{returnPoint}}.",
                "Brandstof: lever de auto in met hetzelfde niveau als bij het ophalen. Er geldt een speling van 59 minuten op het inlevertijdstip.",
                "Meer tijd nodig? Stuur uw agent een bericht via WhatsApp vóór het inlevertijdstip.",
            ],
            cta: { label: "Mijn agent contacteren", hrefKey: "whatsappUrl" },
        },
        j1_review: {
            subject: "Hoe was uw huurperiode, {{firstName}}?",
            heading: "Uw review helpt de volgende reizigers",
            paragraphs: [
                "Hallo {{firstName}}, bedankt dat u ZwinCar koos voor uw {{vehicle}}.",
                "Een eerlijke review, ook een kritische, helpt ons de beste lokale verhuurders te behouden. Het kost 30 seconden.",
                "Uw borg ({{depositLine}}) is bij het inleveren afgehandeld: neem contact op als er iets niet klopt.",
            ],
            cta: { label: "Review schrijven", hrefKey: "reviewUrl" },
        },
        rebook_business: {
            subject: "Binnenkort weer naar {{hubName}}?",
            heading: "Uw auto staat klaar bij uw volgende landing",
            paragraphs: [
                "Hallo {{firstName}}, komt u terug naar {{hubName}}? Boek in 2 minuten: hetzelfde ontmoetingspunt, dezelfde agent, borg 0 € mogelijk.",
                "Gratis annuleren tot 48 uur voor het ophalen.",
            ],
            cta: { label: "Boeken in {{hubName}}", hrefKey: "rebookUrl" },
        },
        rebook_holiday: {
            subject: "Volgend jaar weer naar Marokko, {{firstName}}?",
            heading: "Uw data van vorig jaar komen eraan",
            paragraphs: [
                "Hallo {{firstName}}, vorig jaar reed u een {{vehicle}} vanaf {{pickupDate}}.",
                "Komt u op dezelfde data terug? Boek op tijd: de prijzen stijgen naarmate de vakantie nadert. Gratis annuleren tot 48 uur voor het ophalen.",
            ],
            cta: { label: "Prijzen in {{hubName}} bekijken", hrefKey: "rebookUrl" },
        },
    },
};

const LANG: Record<Locale, string> = { fr: "fr", en: "en", es: "es", nl: "nl" };

const FLIGHT_ASK: Record<Locale, string> = {
    fr: "Il nous manque votre numéro de vol : ajoutez-le sur votre voucher pour que l'agent sache à quelle heure vous attendre.",
    en: "We're missing your flight number: add it on your voucher so the agent knows when to expect you.",
    es: "Nos falta su número de vuelo: añádalo en su bono para que el agente sepa a qué hora esperarle.",
    nl: "We missen uw vluchtnummer: vul het in op uw voucher, zodat de agent weet wanneer u aankomt.",
};

const ACTIVITIES_TITLE: Record<Locale, (hub: string) => string> = {
    fr: (h) => `À faire autour de ${h} avec votre voiture`,
    en: (h) => `Things to do around ${h} with your car`,
    es: (h) => `Qué hacer cerca de ${h} con su coche`,
    nl: (h) => `Wat te doen rond ${h} met uw auto`,
};

const ACTIVITIES_NOTE: Record<Locale, string> = {
    fr: "Liens partenaire GetYourGuide.",
    en: "GetYourGuide partner links.",
    es: "Enlaces de socio GetYourGuide.",
    nl: "Partnerlinks GetYourGuide.",
};

function fill(template: string, data: EmailData): string {
    return template
        .replace(/\{\{firstName\}\}/g, data.firstName)
        .replace(/\{\{vehicle\}\}/g, data.vehicleName)
        .replace(/\{\{hubName\}\}/g, data.hubName)
        .replace(/\{\{days\}\}/g, String(data.days))
        .replace(/\{\{pickupDate\}\}/g, data.pickupDate)
        .replace(/\{\{returnDate\}\}/g, data.returnDate)
        .replace(/\{\{pickupTime\}\}/g, data.pickupTime)
        .replace(/\{\{returnTime\}\}/g, data.returnTime)
        .replace(/\{\{meetingPoint\}\}/g, data.meetingPoint)
        .replace(/\{\{returnPoint\}\}/g, data.returnPoint)
        .replace(/\{\{balanceEur\}\}/g, String(data.balanceEur))
        .replace(/\{\{balanceMad\}\}/g, String(data.balanceMad));
}

function depositLine(data: EmailData, locale: Locale): string {
    if (data.zeroDeposit) {
        return locale === "fr"
            ? "0 € (Franchise Zéro active)"
            : locale === "es"
              ? "0 € (Franquicia Cero activa)"
              : locale === "nl"
                ? "0 € (Eigen risico nul actief)"
                : "€0 (Zero-excess active)";
    }
    return `${data.depositEur} €`;
}

export function renderLifecycleEmail(type: LifecycleEmailType, locale: Locale, data: EmailData): EmailContent {
    const copy = COPY[locale][type];
    const subject = fill(copy.subject, data);
    const heading = fill(copy.heading, data);
    const paragraphs = copy.paragraphs
        .map((paragraph) =>
            fill(paragraph, data)
                .replace("{{depositLine}}", depositLine(data, locale))
                .replace("{{flightAsk}}", data.flightNumber ? "" : FLIGHT_ASK[locale])
        )
        .filter((p) => p.trim().length > 0);
    const ctaLabel = copy.cta ? fill(copy.cta.label, data) : "";
    const activities = type === "j7_prepare" ? data.activities : [];

    const href = copy.cta ? data[copy.cta.hrefKey] : data.voucherUrl;

    const html = `<!DOCTYPE html>
<html lang="${LANG[locale]}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px 12px;background:#FAF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#12161E;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #E7DFD5;border-radius:20px;overflow:hidden;">
    <tr><td style="background:#12161E;padding:24px;">
      <div style="color:#E58B24;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">ZwinCar • ${data.ref}</div>
      <div style="color:#ffffff;font-size:20px;font-weight:800;margin-top:8px;line-height:1.25;">${heading}</div>
    </td></tr>
    <tr><td style="padding:24px;">
      ${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#3D4657;">${p}</p>`).join("")}
      ${copy.cta ? `<p style="margin:22px 0 6px;"><a href="${href}" style="display:inline-block;background:#C9572C;color:#ffffff;text-decoration:none;padding:13px 22px;border-radius:12px;font-weight:700;font-size:14px;">${ctaLabel}</a></p>` : ""}
      ${activities.length > 0 ? `<div style="margin-top:22px;padding-top:16px;border-top:1px solid #E7DFD5;"><p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#12161E;">${ACTIVITIES_TITLE[locale](data.hubName)}</p>${activities.map((a) => `<p style="margin:0 0 6px;font-size:13px;"><a href="${a.url}" style="color:#C9572C;">${a.title[locale]}</a></p>`).join("")}<p style="margin:6px 0 0;font-size:11px;color:#8A93A3;">${ACTIVITIES_NOTE[locale]}</p></div>` : ""}
      <p style="margin:18px 0 0;font-size:12px;color:#8A93A3;">${data.ref} · ${data.pickupDate} → ${data.returnDate} · ${data.vehicleName}</p>
    </td></tr>
    <tr><td style="background:#FAF7F2;border-top:1px solid #E7DFD5;padding:16px 24px;font-size:11px;color:#8A93A3;">
      ZwinCar.com — ${locale === "fr" ? "Location de voiture au Maroc, sans caution abusive." : locale === "es" ? "Alquiler de coches en Marruecos sin fianza abusiva." : locale === "nl" ? "Autohuur in Marokko zonder onredelijke borg." : "Car rental in Morocco without abusive deposits."}
    </td></tr>
  </table>
</body></html>`;

    const text = [
        heading,
        "",
        ...paragraphs,
        "",
        copy.cta ? `${ctaLabel}: ${href}` : "",
        ...(activities.length > 0 ? ["", ACTIVITIES_TITLE[locale](data.hubName), ...activities.map((a) => `- ${a.title[locale]}: ${a.url}`)] : []),
        "",
        `${data.ref} — ZwinCar.com`,
    ].join("\n");

    return { subject, html, text };
}

export function emailDataFromRecord(record: BookingRecord, siteUrl = "https://zwincar.com"): EmailData {
    return {
        ref: record.ref,
        firstName: record.client.fullName.split(" ")[0] || record.client.fullName,
        vehicleName: record.rental.vehicleName,
        hubName: record.rental.hubName,
        meetingPoint: record.rental.meetingPointDetail ?? record.rental.hubName,
        pickupDate: record.rental.pickupDate,
        pickupTime: record.rental.pickupTime,
        returnDate: record.rental.returnDate,
        returnTime: record.rental.returnTime,
        days: record.rental.days,
        balanceEur: record.quote.balanceEur,
        balanceMad: record.quote.balanceMad,
        depositEur: record.quote.depositEur,
        zeroDeposit: record.quote.hasZeroDeposit,
        voucherUrl: `${siteUrl}/booking/${record.ref}?t=${record.accessToken}`,
        whatsappUrl: `https://wa.me/212720794046?text=${encodeURIComponent(`ZwinCar ${record.ref}`)}`,
        reviewUrl: `${siteUrl}/booking/${record.ref}/avis?t=${record.accessToken}&lang=${record.locale}`,
        rebookUrl: `${siteUrl}${hubPath(record.locale, record.rental.pickupHub)}?utm_source=lifecycle&utm_medium=email&utm_campaign=rebook`,
        returnPoint:
            record.rental.returnHub && record.rental.returnHub !== record.rental.pickupHub
                ? MOROCCAN_HUBS.find((h) => h.slug === record.rental.returnHub)?.meetingPointDetail ?? record.rental.returnHub
                : record.rental.meetingPointDetail ?? record.rental.hubName,
        flightNumber: record.client.flightNumber || undefined,
        activities: experiencesForHub(record.rental.pickupHub, 3).map((exp) => ({
            title: exp.title,
            url: buildActivityUrl(exp, `email-j7-${record.rental.pickupHub}`),
        })),
    };
}

function hubPath(locale: Locale, hub: string): string {
    return locale === "fr" ? `/maroc/${hub}` : `/${locale}/${hub}`;
}

export interface SendEmailResult {
    success: boolean;
    simulated?: boolean;
    id?: string;
    error?: string;
}

export async function sendEmail(
    to: string,
    content: EmailContent,
    options?: { bcc?: string[] }
): Promise<SendEmailResult> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL || "ZwinCar <hello@zwincar.com>";

    if (!apiKey) {
        return { success: true, simulated: true };
    }

    const payload: Record<string, unknown> = {
        from,
        to: [to],
        reply_to: "hello@zwincar.com",
        subject: content.subject,
        html: content.html,
        text: content.text,
    };
    if (options?.bcc?.length) {
        payload.bcc = options.bcc;
    }

    try {
        const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify(payload),
        });
        const data = (await response.json()) as { id?: string; message?: string };
        if (!response.ok) return { success: false, error: data?.message ?? "Erreur Resend" };
        return { success: true, id: data?.id };
    } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : "Erreur réseau" };
    }
}
