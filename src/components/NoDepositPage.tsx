import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SchemaJSON from "@/components/SchemaJSON";
import { MOROCCAN_HUBS } from "@/lib/morocco-data";
import { ACOMPTE_RATE } from "@/lib/booking-engine";
import {
    NO_DEPOSIT_FIGURES,
    NATIONAL_NO_DEPOSIT_PATHS,
    PURCHASE_INTENTS,
    fillIntentText,
    isPartnerOnlyHub,
} from "@/lib/intent-data";
import type { Locale } from "@/lib/i18n";

/**
 * Page nationale « location voiture Maroc sans caution » (4 langues).
 * Répond à la requête mot pour mot dès la première phrase, avec les vrais chiffres du moteur de prix :
 * c'est ce paragraphe que Google et les assistants IA reprennent.
 */

const intent = PURCHASE_INTENTS.find((i) => i.id === "sans-caution")!;
const acompte = Math.round(ACOMPTE_RATE * 100);

type Copy = {
    breadcrumbHome: string;
    breadcrumb: string;
    h1: string;
    answer: string;
    updated: string;
    figures: { label: string; value: string; note: string }[];
    compareTitle: string;
    compareHead: [string, string, string];
    compareRows: [string, string, string][];
    stepsTitle: string;
    steps: string[];
    citiesTitle: string;
    citiesIntro: string;
    partnerTitle: string;
    partnerNote: string;
    checksTitle: string;
    checks: string[];
    faqTitle: string;
    faqs: { q: string; a: string }[];
    guidesTitle: string;
    guides: { href: string; label: string }[];
    cta: string;
    cityLabel: (name: string) => string;
};

const COPY: Record<Locale, Copy> = {
    fr: {
        breadcrumbHome: "Accueil",
        breadcrumb: "Location voiture Maroc sans caution",
        h1: "Location voiture au Maroc sans caution",
        answer:
            "Oui, on peut louer une voiture au Maroc sans caution. Chez ZwinCar, la caution est de 0 € avec l'option Franchise Zéro ({zeroEur} €/jour, {zeroMad} MAD), sans carte de crédit. Sans l'option, elle est de {depositEur} € ({depositMad} MAD) en espèces ou par carte de débit, rendue au retour du véhicule. Les prix commencent à {fromEur} €/jour ({fromMad} MAD), soit {fromZeroEur} €/jour avec 0 € de caution, kilométrage illimité, dans 7 villes : Marrakech, Agadir, Casablanca, Tanger, Fès, Rabat et Ouarzazate.",
        updated: "Chiffres issus du même moteur que nos devis en ligne, mis à jour à chaque changement de tarif.",
        figures: [
            { label: "Caution avec Franchise Zéro", value: "0 €", note: "option à {zeroEur} €/jour ({zeroMad} MAD)" },
            { label: "Caution sans l'option", value: "{depositEur} €", note: "en espèces ou carte de débit, rendue au retour" },
            { label: "Carte de crédit", value: "Jamais exigée", note: "débit, espèces (MAD ou €) acceptés" },
            { label: "Prix", value: "dès {fromEur} €/jour", note: "{fromZeroEur} €/jour avec 0 € de caution" },
        ],
        compareTitle: "ZwinCar ou comptoir classique : ce qui change pour la caution",
        compareHead: ["", "ZwinCar", "Comptoir classique (le plus souvent)"],
        compareRows: [
            ["Carte de crédit au nom du conducteur", "Non exigée", "Exigée"],
            ["Forme de la caution", "0 € avec Franchise Zéro, sinon {depositEur} € en espèces ou débit", "Empreinte bloquée sur la carte de crédit"],
            ["Paiement", "{acompte} % en ligne, solde à la remise des clés (espèces ou débit)", "Au comptoir, par carte de crédit"],
            ["Kilométrage", "Illimité", "Variable selon le loueur"],
        ],
        stepsTitle: "Comment louer sans caution, en 3 étapes",
        steps: [
            "Réservez en ligne et payez {acompte} % d'acompte par carte (débit accepté).",
            "Ajoutez l'option Franchise Zéro ({zeroEur} €/jour) : la caution passe à 0 €.",
            "Récupérez la voiture à l'aéroport et réglez le solde en espèces ou par carte de débit.",
        ],
        citiesTitle: "Location sans caution par ville",
        citiesIntro: "Dans nos 7 villes en direct, la caution est de 0 € avec la Franchise Zéro :",
        partnerTitle: "Villes partenaires",
        partnerNote:
            "À Nador, Essaouira, Tétouan, Oujda et Dakhla, la location passe par des loueurs partenaires : la caution dépend de leurs conditions. Demandez-en le montant et la forme par écrit avant de payer.",
        checksTitle: "Avant de signer, partout au Maroc : 4 vérifications",
        checks: [
            "Faites confirmer par écrit : 0 DH de caution, aucune empreinte bancaire, aucun dépôt en espèces.",
            "Méfiez-vous du « sans caution » qui se transforme en chèque de garantie ou en dépôt en espèces à l'arrivée.",
            "Demandez ce que l'assurance exclut. Chez ZwinCar, la Franchise Zéro exclut pneus, jantes, vitres, dessous de caisse, perte des clés, erreur de carburant et hors route.",
            "Filmez le tour complet de la voiture au départ (jantes, pare-chocs, pare-brise, jauge, compteur) et vérifiez que chaque rayure figure sur l'état des lieux.",
        ],
        faqTitle: "Questions fréquentes",
        faqs: [
            {
                q: "Peut-on louer une voiture au Maroc sans caution ?",
                a: "Oui. Dans les 7 villes où ZwinCar loue en direct, la caution est de 0 € avec l'option Franchise Zéro ({zeroEur} €/jour). Sans cette option, elle est de {depositEur} € en espèces ou carte de débit, rendue au retour. Dans les villes desservies par un partenaire, le montant dépend du loueur.",
            },
            {
                q: "Peut-on louer une voiture au Maroc sans carte de crédit ?",
                a: "Oui. L'acompte de {acompte} % se paie en ligne avec n'importe quelle carte, débit compris, et le solde se règle à la remise des clés en espèces (dirhams ou euros) ou par carte de débit.",
            },
            {
                q: "Combien coûte une location sans caution au Maroc ?",
                a: "Dès {fromEur} €/jour pour la voiture en saison standard, plus {zeroEur} €/jour pour la Franchise Zéro : dès {fromZeroEur} €/jour avec 0 € de caution. Remise de 10 % dès 7 jours.",
            },
            {
                q: "Qu'est-ce que la Franchise Zéro ne couvre pas ?",
                a: "Selon nos CGV : pneus et crevaisons, jantes, bris de glace (vitres et rétroviseurs), dessous de caisse, perte des clés, erreur de carburant et dégâts causés hors route goudronnée.",
            },
            {
                q: "Dans quelles villes la caution est-elle de 0 € ?",
                a: "À Marrakech, Agadir, Casablanca, Tanger, Fès, Rabat et Ouarzazate. À Nador, Essaouira, Tétouan, Oujda et Dakhla, la caution dépend du loueur partenaire.",
            },
        ],
        guidesTitle: "Pour aller plus loin",
        guides: [
            { href: "/guides/caution-voiture-maroc-sans-carte-credit", label: "Caution voiture au Maroc sans carte de crédit" },
            { href: "/guides/arnaque-caution-restitution-voiture-maroc", label: "Arnaques à la caution : comment les éviter" },
            { href: "/prix-location-voiture-maroc", label: "Prix d'une location de voiture au Maroc" },
        ],
        cta: "Choisissez votre ville d'arrivée pour voir les voitures et le devis avec 0 € de caution :",
        cityLabel: (name) => `Location voiture ${name} sans caution`,
    },
    en: {
        breadcrumbHome: "Home",
        breadcrumb: "Car rental Morocco without deposit",
        h1: "Car rental in Morocco without deposit",
        answer:
            "Yes, you can rent a car in Morocco without a deposit. At ZwinCar the deposit is €0 with the Zero Excess option (€{zeroEur}/day, {zeroMad} MAD), and no credit card is needed. Without the option, the deposit is €{depositEur} ({depositMad} MAD) in cash or by debit card, returned when you bring the car back. Prices start at €{fromEur}/day ({fromMad} MAD), or €{fromZeroEur}/day with a €0 deposit, with unlimited mileage, in 7 cities: Marrakech, Agadir, Casablanca, Tangier, Fès, Rabat and Ouarzazate.",
        updated: "Figures come from the same engine as our online quotes and are updated whenever rates change.",
        figures: [
            { label: "Deposit with Zero Excess", value: "€0", note: "option at €{zeroEur}/day ({zeroMad} MAD)" },
            { label: "Deposit without the option", value: "€{depositEur}", note: "cash or debit card, returned at drop-off" },
            { label: "Credit card", value: "Never required", note: "debit cards and cash (MAD or €) accepted" },
            { label: "Price", value: "from €{fromEur}/day", note: "€{fromZeroEur}/day with a €0 deposit" },
        ],
        compareTitle: "ZwinCar vs a classic rental desk: what changes for the deposit",
        compareHead: ["", "ZwinCar", "Classic desk (usually)"],
        compareRows: [
            ["Credit card in the driver's name", "Not required", "Required"],
            ["Deposit", "€0 with Zero Excess, otherwise €{depositEur} in cash or debit", "Hold blocked on the credit card"],
            ["Payment", "{acompte}% online, balance at key handover (cash or debit)", "At the desk, by credit card"],
            ["Mileage", "Unlimited", "Depends on the company"],
        ],
        stepsTitle: "How to rent with no deposit, in 3 steps",
        steps: [
            "Book online and pay a {acompte}% down-payment by card (debit accepted).",
            "Add the Zero Excess option (€{zeroEur}/day): the deposit drops to €0.",
            "Collect the car at the airport and pay the balance in cash or by debit card.",
        ],
        citiesTitle: "No-deposit car rental by city",
        citiesIntro: "In our 7 direct cities, the deposit is €0 with Zero Excess:",
        partnerTitle: "Partner cities",
        partnerNote:
            "In Nador, Essaouira, Tétouan, Oujda and Dakhla, rentals go through partner agencies and the deposit depends on their terms. Ask for the amount and form of the deposit in writing before paying.",
        checksTitle: "Before you sign, anywhere in Morocco: 4 checks",
        checks: [
            "Get it in writing: 0 MAD deposit, no card hold, no cash deposit.",
            "Watch out for a 'no deposit' offer that turns into a guarantee cheque or a cash deposit on arrival.",
            "Ask what the insurance excludes. At ZwinCar, Zero Excess excludes tyres, rims, glass, underbody, lost keys, wrong fuel and off-road damage.",
            "Film a full walk-around of the car at pickup (rims, bumpers, windscreen, fuel gauge, odometer) and check every existing scratch is on the handover sheet.",
        ],
        faqTitle: "Frequently asked questions",
        faqs: [
            {
                q: "Can I rent a car in Morocco without a deposit?",
                a: "Yes. In the 7 cities where ZwinCar rents directly, the deposit is €0 with the Zero Excess option (€{zeroEur}/day). Without it, the deposit is €{depositEur} in cash or by debit card, returned at drop-off. In cities served by a partner, the amount depends on the agency.",
            },
            {
                q: "Can I rent a car in Morocco without a credit card?",
                a: "Yes. The {acompte}% down-payment is paid online with any card, debit included, and the balance is paid at key handover in cash (dirhams or euros) or by debit card.",
            },
            {
                q: "How much does a no-deposit car rental cost in Morocco?",
                a: "From €{fromEur}/day for the car in standard season, plus €{zeroEur}/day for Zero Excess: from €{fromZeroEur}/day with a €0 deposit. 10% off from 7 days.",
            },
            {
                q: "What does Zero Excess not cover?",
                a: "Per our T&Cs: tyres and punctures, rims, glass (windows and mirrors), underbody, lost keys, wrong fuel, and damage caused off paved roads.",
            },
            {
                q: "In which cities is the deposit €0?",
                a: "Marrakech, Agadir, Casablanca, Tangier, Fès, Rabat and Ouarzazate. In Nador, Essaouira, Tétouan, Oujda and Dakhla, the deposit depends on the partner agency.",
            },
        ],
        guidesTitle: "Read next",
        guides: [
            { href: "/en/guides/morocco-car-rental-no-credit-card-debit-cards", label: "Renting in Morocco with no credit card: debit cards explained" },
            { href: "/en/guides/car-rental-deposit-damage-scams-morocco", label: "Deposit and damage scams: how to avoid them" },
            { href: "/en/car-rental-prices-morocco", label: "Car rental prices in Morocco" },
        ],
        cta: "Pick your arrival city to see cars and a quote with a €0 deposit:",
        cityLabel: (name) => `Car rental ${name} no deposit`,
    },
    es: {
        breadcrumbHome: "Inicio",
        breadcrumb: "Alquiler de coche en Marruecos sin fianza",
        h1: "Alquiler de coche en Marruecos sin fianza",
        answer:
            "Sí, se puede alquilar un coche en Marruecos sin fianza. En ZwinCar la fianza es de 0 € con la opción Franquicia Cero ({zeroEur} €/día, {zeroMad} MAD), sin tarjeta de crédito. Sin la opción, es de {depositEur} € ({depositMad} MAD) en efectivo o con tarjeta de débito, devuelta al entregar el coche. Los precios empiezan en {fromEur} €/día ({fromMad} MAD), o {fromZeroEur} €/día con 0 € de fianza, con kilometraje ilimitado, en 7 ciudades: Marrakech, Agadir, Casablanca, Tánger, Fez, Rabat y Ouarzazate.",
        updated: "Cifras calculadas con el mismo motor que nuestros presupuestos online, actualizadas con cada cambio de tarifa.",
        figures: [
            { label: "Fianza con Franquicia Cero", value: "0 €", note: "opción a {zeroEur} €/día ({zeroMad} MAD)" },
            { label: "Fianza sin la opción", value: "{depositEur} €", note: "en efectivo o débito, devuelta al entregar" },
            { label: "Tarjeta de crédito", value: "Nunca exigida", note: "débito y efectivo (MAD o €) aceptados" },
            { label: "Precio", value: "desde {fromEur} €/día", note: "{fromZeroEur} €/día con 0 € de fianza" },
        ],
        compareTitle: "ZwinCar o mostrador clásico: qué cambia con la fianza",
        compareHead: ["", "ZwinCar", "Mostrador clásico (lo habitual)"],
        compareRows: [
            ["Tarjeta de crédito a nombre del conductor", "No exigida", "Exigida"],
            ["Fianza", "0 € con Franquicia Cero; si no, {depositEur} € en efectivo o débito", "Retención bloqueada en la tarjeta de crédito"],
            ["Pago", "{acompte} % online, saldo al recoger las llaves (efectivo o débito)", "En el mostrador, con tarjeta de crédito"],
            ["Kilometraje", "Ilimitado", "Según la empresa"],
        ],
        stepsTitle: "Cómo alquilar sin fianza, en 3 pasos",
        steps: [
            "Reserve online y pague un anticipo del {acompte} % con tarjeta (débito aceptado).",
            "Añada la opción Franquicia Cero ({zeroEur} €/día): la fianza baja a 0 €.",
            "Recoja el coche en el aeropuerto y pague el saldo en efectivo o con tarjeta de débito.",
        ],
        citiesTitle: "Alquiler sin fianza por ciudad",
        citiesIntro: "En nuestras 7 ciudades directas, la fianza es de 0 € con la Franquicia Cero:",
        partnerTitle: "Ciudades con socios",
        partnerNote:
            "En Nador, Essaouira, Tetuán, Uchda y Dajla, el alquiler pasa por agencias asociadas y la fianza depende de sus condiciones. Pida el importe y la forma de la fianza por escrito antes de pagar.",
        checksTitle: "Antes de firmar, en todo Marruecos: 4 comprobaciones",
        checks: [
            "Pida por escrito: 0 MAD de fianza, sin retención en tarjeta, sin depósito en efectivo.",
            "Desconfíe del «sin fianza» que se convierte en un cheque de garantía o un depósito en efectivo al llegar.",
            "Pregunte qué excluye el seguro. En ZwinCar, la Franquicia Cero excluye neumáticos, llantas, lunas, bajos, pérdida de llaves, error de combustible y fuera de asfalto.",
            "Grabe en vídeo toda la vuelta al coche al recogerlo (llantas, parachoques, parabrisas, combustible, cuentakilómetros) y compruebe que cada arañazo figura en el acta.",
        ],
        faqTitle: "Preguntas frecuentes",
        faqs: [
            {
                q: "¿Se puede alquilar un coche en Marruecos sin fianza?",
                a: "Sí. En las 7 ciudades donde ZwinCar alquila directamente, la fianza es de 0 € con la opción Franquicia Cero ({zeroEur} €/día). Sin ella, es de {depositEur} € en efectivo o con tarjeta de débito, devuelta al entregar el coche. En las ciudades atendidas por un socio, el importe depende de la agencia.",
            },
            {
                q: "¿Se puede alquilar un coche en Marruecos sin tarjeta de crédito?",
                a: "Sí. El anticipo del {acompte} % se paga online con cualquier tarjeta, también de débito, y el saldo al recoger las llaves en efectivo (dírhams o euros) o con tarjeta de débito.",
            },
            {
                q: "¿Cuánto cuesta un alquiler sin fianza en Marruecos?",
                a: "Desde {fromEur} €/día por el coche en temporada estándar, más {zeroEur} €/día de Franquicia Cero: desde {fromZeroEur} €/día con 0 € de fianza. 10 % de descuento desde 7 días.",
            },
            {
                q: "¿Qué no cubre la Franquicia Cero?",
                a: "Según nuestras CGV: neumáticos y pinchazos, llantas, lunas (cristales y retrovisores), bajos, pérdida de llaves, error de combustible y daños fuera de carreteras asfaltadas.",
            },
            {
                q: "¿En qué ciudades la fianza es de 0 €?",
                a: "En Marrakech, Agadir, Casablanca, Tánger, Fez, Rabat y Ouarzazate. En Nador, Essaouira, Tetuán, Uchda y Dajla, la fianza depende de la agencia asociada.",
            },
        ],
        guidesTitle: "Para saber más",
        guides: [
            { href: "/es/guides/alquiler-coche-marruecos-sin-tarjeta-credito-2026", label: "Alquilar en Marruecos sin tarjeta de crédito" },
            { href: "/es/guides/estafas-fianza-danos-falsos-alquiler-coche-marruecos", label: "Estafas con la fianza: cómo evitarlas" },
            { href: "/es/guides/pagar-alquiler-coche-marruecos-efectivo-tarjeta-euros-dirhams", label: "Pagar en efectivo, con tarjeta, en euros o dírhams" },
        ],
        cta: "Elija su ciudad de llegada para ver los coches y un presupuesto con 0 € de fianza:",
        cityLabel: (name) => `Alquiler coche ${name} sin fianza`,
    },
    nl: {
        breadcrumbHome: "Home",
        breadcrumb: "Auto huren in Marokko zonder borg",
        h1: "Auto huren in Marokko zonder borg",
        answer:
            "Ja, u kunt in Marokko een auto huren zonder borg. Bij ZwinCar is de borg € 0 met de optie Nul Eigen Risico (€ {zeroEur}/dag, {zeroMad} MAD), zonder creditcard. Zonder de optie is de borg € {depositEur} ({depositMad} MAD) contant of met betaalpas, terug bij het inleveren van de auto. Prijzen vanaf € {fromEur}/dag ({fromMad} MAD), of € {fromZeroEur}/dag met € 0 borg, met onbeperkt aantal kilometers, in 7 steden: Marrakech, Agadir, Casablanca, Tanger, Fès, Rabat en Ouarzazate.",
        updated: "Bedragen uit dezelfde rekenmotor als onze online offertes, bijgewerkt bij elke tariefwijziging.",
        figures: [
            { label: "Borg met Nul Eigen Risico", value: "€ 0", note: "optie van € {zeroEur}/dag ({zeroMad} MAD)" },
            { label: "Borg zonder de optie", value: "€ {depositEur}", note: "contant of met betaalpas, terug bij inleveren" },
            { label: "Creditcard", value: "Nooit nodig", note: "betaalpas en contant (MAD of €) geaccepteerd" },
            { label: "Prijs", value: "vanaf € {fromEur}/dag", note: "€ {fromZeroEur}/dag met € 0 borg" },
        ],
        compareTitle: "ZwinCar of een klassieke balie: wat verandert er aan de borg",
        compareHead: ["", "ZwinCar", "Klassieke balie (meestal)"],
        compareRows: [
            ["Creditcard op naam van de bestuurder", "Niet nodig", "Verplicht"],
            ["Borg", "€ 0 met Nul Eigen Risico, anders € {depositEur} contant of met betaalpas", "Blokkade op de creditcard"],
            ["Betaling", "{acompte}% online, rest bij de sleuteloverdracht (contant of betaalpas)", "Aan de balie, met creditcard"],
            ["Kilometers", "Onbeperkt", "Verschilt per verhuurder"],
        ],
        stepsTitle: "Zo huurt u zonder borg, in 3 stappen",
        steps: [
            "Boek online en betaal {acompte}% aanbetaling per kaart (betaalpas geaccepteerd).",
            "Voeg de optie Nul Eigen Risico toe (€ {zeroEur}/dag): de borg zakt naar € 0.",
            "Haal de auto op de luchthaven op en betaal het restbedrag contant of met betaalpas.",
        ],
        citiesTitle: "Auto huren zonder borg per stad",
        citiesIntro: "In onze 7 eigen steden is de borg € 0 met Nul Eigen Risico:",
        partnerTitle: "Partnersteden",
        partnerNote:
            "In Nador, Essaouira, Tetouan, Oujda en Dakhla huurt u via partnerverhuurders en hangt de borg af van hun voorwaarden. Vraag het bedrag en de vorm van de borg schriftelijk op vóór betaling.",
        checksTitle: "Voordat u tekent, overal in Marokko: 4 controles",
        checks: [
            "Laat schriftelijk bevestigen: 0 MAD borg, geen kaartblokkade, geen contante borg.",
            "Pas op voor 'zonder borg' dat bij aankomst verandert in een garantiecheque of contante borg.",
            "Vraag wat de verzekering uitsluit. Bij ZwinCar sluit Nul Eigen Risico banden, velgen, ruiten, onderkant, verloren sleutels, verkeerde brandstof en onverhard uit.",
            "Film bij het ophalen de hele auto rondom (velgen, bumpers, voorruit, brandstof, kilometerteller) en controleer dat elke kras op het overdrachtsformulier staat.",
        ],
        faqTitle: "Veelgestelde vragen",
        faqs: [
            {
                q: "Kan ik in Marokko een auto huren zonder borg?",
                a: "Ja. In de 7 steden waar ZwinCar rechtstreeks verhuurt, is de borg € 0 met de optie Nul Eigen Risico (€ {zeroEur}/dag). Zonder de optie is de borg € {depositEur} contant of met betaalpas, terug bij het inleveren. In steden met een partner hangt het bedrag af van de verhuurder.",
            },
            {
                q: "Kan ik in Marokko een auto huren zonder creditcard?",
                a: "Ja. De aanbetaling van {acompte}% betaalt u online met elke kaart, ook een betaalpas, en het restbedrag bij de sleuteloverdracht contant (dirham of euro) of met betaalpas.",
            },
            {
                q: "Wat kost auto huren zonder borg in Marokko?",
                a: "Vanaf € {fromEur}/dag voor de auto in het standaardseizoen, plus € {zeroEur}/dag voor Nul Eigen Risico: vanaf € {fromZeroEur}/dag met € 0 borg. 10% korting vanaf 7 dagen.",
            },
            {
                q: "Wat dekt Nul Eigen Risico niet?",
                a: "Volgens onze voorwaarden: banden en lekke banden, velgen, glasschade (ruiten en spiegels), onderkant, verloren sleutels, verkeerde brandstof en schade buiten verharde wegen.",
            },
            {
                q: "In welke steden is de borg € 0?",
                a: "In Marrakech, Agadir, Casablanca, Tanger, Fès, Rabat en Ouarzazate. In Nador, Essaouira, Tetouan, Oujda en Dakhla hangt de borg af van de partnerverhuurder.",
            },
        ],
        guidesTitle: "Verder lezen",
        guides: [
            { href: "/nl/guides/auto-huren-marokko-zonder-creditcard-2026", label: "Auto huren in Marokko zonder creditcard" },
            { href: "/nl/guides/borgfraude-valse-schade-autohuur-marokko-voorkomen", label: "Borgfraude en valse schade voorkomen" },
        ],
        cta: "Kies uw aankomststad voor de auto's en een offerte met € 0 borg:",
        cityLabel: (name) => `Auto huren ${name} zonder borg`,
    },
};

function fill(text: string, locale: Locale): string {
    return fillIntentText(text, "", locale).replace(/\{acompte\}/g, String(acompte));
}

function cityHref(locale: Locale, hubSlug: string): string {
    return locale === "fr" ? `/maroc/${hubSlug}/${intent.slugs.fr}` : `/${locale}/${hubSlug}/${intent.slugs[locale]}`;
}

export function noDepositFaqs(locale: Locale): { q: string; a: string }[] {
    return COPY[locale].faqs.map((f) => ({ q: fill(f.q, locale), a: fill(f.a, locale) }));
}

export default function NoDepositPage({ locale }: { locale: Locale }) {
    const c = COPY[locale];
    const faqs = noDepositFaqs(locale);
    const homeUrl = locale === "fr" ? "https://zwincar.com" : `https://zwincar.com/${locale}`;
    const directHubs = MOROCCAN_HUBS.filter((h) => !isPartnerOnlyHub(h.slug));
    const partnerHubs = MOROCCAN_HUBS.filter((h) => isPartnerOnlyHub(h.slug));

    const th = "text-left font-semibold text-slate-700 px-3 py-2 border-b border-[#E7DFD5]";
    const td = "px-3 py-2 border-b border-[#F0EAE1] align-top";
    const chip =
        "px-3 py-1.5 rounded-xl bg-white border border-[#E7DFD5] hover:border-slate-400 text-xs font-medium text-slate-700 transition";

    return (
        <div className="min-h-screen bg-[#FAF7F2] text-[#12161E]">
            <SchemaJSON
                type="FAQPage"
                faqs={faqs}
                breadcrumbItems={[
                    { name: c.breadcrumbHome, item: homeUrl },
                    { name: c.breadcrumb, item: `https://zwincar.com${NATIONAL_NO_DEPOSIT_PATHS[locale]}` },
                ]}
            />
            <Header locale={locale} localeAlternates={NATIONAL_NO_DEPOSIT_PATHS} />
            <main className="container mx-auto px-4 max-w-4xl py-10 space-y-10">
                <header className="space-y-3">
                    <h1 className="text-3xl sm:text-4xl font-black tracking-tight">{c.h1}</h1>
                    {/* Réponse directe en tête : c'est ce paragraphe que les moteurs extraient. */}
                    <p data-speakable className="text-base text-slate-700 leading-relaxed">
                        {fill(c.answer, locale)}
                    </p>
                    <p className="text-xs text-slate-500">{c.updated}</p>
                </header>

                <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {c.figures.map((f) => (
                        <div key={f.label} className="rounded-2xl bg-white border border-[#E7DFD5] p-4">
                            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">{f.label}</div>
                            <div className="text-2xl font-black text-slate-900">{fill(f.value, locale)}</div>
                            <div className="text-xs text-slate-600">{fill(f.note, locale)}</div>
                        </div>
                    ))}
                </section>

                <section className="space-y-3">
                    <h2 className="text-xl font-bold">{c.compareTitle}</h2>
                    <div className="overflow-x-auto rounded-2xl bg-white border border-[#E7DFD5]">
                        <table className="w-full text-sm">
                            <thead>
                                <tr>
                                    {c.compareHead.map((h, i) => (
                                        <th key={i} className={th}>
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {c.compareRows.map((row) => (
                                    <tr key={row[0]}>
                                        <td className={`${td} font-semibold`}>{row[0]}</td>
                                        <td className={td}>{fill(row[1], locale)}</td>
                                        <td className={`${td} text-slate-600`}>{fill(row[2], locale)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                <section className="space-y-3">
                    <h2 className="text-xl font-bold">{c.stepsTitle}</h2>
                    <ol className="list-decimal pl-6 space-y-1 text-slate-700">
                        {c.steps.map((s) => (
                            <li key={s}>{fill(s, locale)}</li>
                        ))}
                    </ol>
                </section>

                <section className="space-y-3">
                    <h2 className="text-xl font-bold">{c.citiesTitle}</h2>
                    <p className="text-slate-700">{c.citiesIntro}</p>
                    <div className="flex flex-wrap gap-2">
                        {directHubs.map((h) => (
                            <Link key={h.slug} href={cityHref(locale, h.slug)} className={chip}>
                                {c.cityLabel(h.name)} ({h.airportCode})
                            </Link>
                        ))}
                    </div>
                    <h3 className="text-base font-bold pt-2">{c.partnerTitle}</h3>
                    <p className="text-sm text-slate-600">{c.partnerNote}</p>
                    <div className="flex flex-wrap gap-2">
                        {partnerHubs.map((h) => (
                            <Link key={h.slug} href={cityHref(locale, h.slug)} className={chip}>
                                {h.name} ({h.airportCode})
                            </Link>
                        ))}
                    </div>
                </section>

                <section className="space-y-3">
                    <h2 className="text-xl font-bold">{c.checksTitle}</h2>
                    <ul className="list-disc pl-6 space-y-1 text-slate-700">
                        {c.checks.map((s) => (
                            <li key={s}>{fill(s, locale)}</li>
                        ))}
                    </ul>
                </section>

                <section className="space-y-3">
                    <h2 className="text-xl font-bold">{c.faqTitle}</h2>
                    <div className="space-y-3">
                        {faqs.map((f) => (
                            <div key={f.q} className="rounded-2xl bg-white border border-[#E7DFD5] p-4">
                                <h3 className="font-bold text-slate-900">{f.q}</h3>
                                <p className="text-sm text-slate-700 leading-relaxed mt-1">{f.a}</p>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="space-y-3">
                    <h2 className="text-xl font-bold">{c.guidesTitle}</h2>
                    <ul className="list-disc pl-6 space-y-1">
                        {c.guides.map((g) => (
                            <li key={g.href}>
                                <Link href={g.href} className="text-[#C9572C] underline underline-offset-2">
                                    {g.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className="rounded-2xl bg-white border border-[#E7DFD5] p-5 space-y-3">
                    <p className="font-bold text-slate-900">{c.cta}</p>
                    <div className="flex flex-wrap gap-2">
                        {directHubs.map((h) => (
                            <Link
                                key={h.slug}
                                href={`${cityHref(locale, h.slug)}#vehicles`}
                                className="inline-flex items-center rounded-xl bg-[#C9572C] px-4 py-2.5 text-sm font-bold text-white hover:opacity-90"
                            >
                                {h.name} ({h.airportCode})
                            </Link>
                        ))}
                    </div>
                </section>
            </main>
            <Footer locale={locale} />
        </div>
    );
}

const META: Record<Locale, { title: string; description: string }> = {
    fr: {
        title: "Location Voiture Maroc Sans Caution, Sans Carte de Crédit",
        description:
            "Caution 0 € avec la Franchise Zéro ({zeroEur} €/jour), sinon {depositEur} € en espèces ou débit. Aucune carte de crédit. Dès {fromEur} €/jour dans 7 villes du Maroc.",
    },
    en: {
        title: "Car Rental Morocco Without Deposit: €0, No Credit Card",
        description:
            "€0 deposit with Zero Excess (€{zeroEur}/day), otherwise €{depositEur} in cash or debit. No credit card needed. From €{fromEur}/day in 7 Moroccan cities, unlimited mileage.",
    },
    es: {
        title: "Alquiler Coche Marruecos Sin Fianza ni Tarjeta de Crédito",
        description:
            "Fianza de 0 € con la Franquicia Cero ({zeroEur} €/día); si no, {depositEur} € en efectivo o débito. Sin tarjeta de crédito. Desde {fromEur} €/día en 7 ciudades.",
    },
    nl: {
        title: "Auto Huren Marokko Zonder Borg of Creditcard | ZwinCar",
        description:
            "€ 0 borg met Nul Eigen Risico (€ {zeroEur}/dag), anders € {depositEur} contant of met betaalpas. Geen creditcard nodig. Vanaf € {fromEur}/dag in 7 steden.",
    },
};

export function noDepositMetadata(locale: Locale) {
    const base = "https://zwincar.com";
    const url = `${base}${NATIONAL_NO_DEPOSIT_PATHS[locale]}`;
    const title = META[locale].title;
    const description = fill(META[locale].description, locale);
    return {
        title: { absolute: title },
        description,
        alternates: {
            canonical: url,
            languages: {
                fr: `${base}${NATIONAL_NO_DEPOSIT_PATHS.fr}`,
                en: `${base}${NATIONAL_NO_DEPOSIT_PATHS.en}`,
                es: `${base}${NATIONAL_NO_DEPOSIT_PATHS.es}`,
                nl: `${base}${NATIONAL_NO_DEPOSIT_PATHS.nl}`,
                "x-default": `${base}${NATIONAL_NO_DEPOSIT_PATHS.en}`,
            },
        },
        openGraph: { title, description, url },
    };
}
