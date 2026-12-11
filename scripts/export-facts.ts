/**
 * ZwinCar — export des FAITS VALIDÉS pour la génération de contenu (HighStory, AnswerShaper).
 *
 * Chaque fait est calculé depuis le code qui fait foi (moteur de réservation, catalogue, CGV) :
 * si une règle change dans le code, on relance ce script et les faits suivent.
 *
 *   node scripts/export-facts.ts            -> écrit docs/facts/zwincar.json + docs/facts/zwincar-brief.md
 *   node scripts/export-facts.ts --check    -> échoue si les fichiers écrits ne sont plus à jour
 *
 * Format zwincar.json = format du garde-fou AnswerShaper (scripts/facts/<repoDir>.json) :
 *   { text, source, checkedAt }   text = formulation exacte autorisée dans un guide.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
    ACOMPTE_RATE,
    CROSS_HUB_FEE_EUR,
    DEFAULT_STANDARD_DEPOSIT_EUR,
    FREE_CANCEL_HOURS,
    GRACE_MINUTES,
    LATE_CHANGE_FEE_EUR,
    MAX_RENTAL_DAYS,
    PARTIAL_CANCEL_HOURS,
    SEASONS,
    UPSELLS,
    MAD_PER_EUR,
    UNLIMITED_MILEAGE,
    YOUNG_DRIVER_FEE_EUR,
    longStayDiscount,
} from "../src/lib/booking-engine.ts";
import { MOROCCAN_HUBS, VEHICLE_FLEET, ZWINCAR_PHONE } from "../src/lib/morocco-data.ts";
import { DEFAULT_HUB_DISTRIBUTION } from "../src/lib/affiliate.ts";
import { fleetFromEur, pricesByCategory } from "../src/lib/price-index.ts";

export interface Fact {
    text: string;
    source: string;
    checkedAt: string;
    topic: string;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "docs", "facts");
// Date de la dernière vérification humaine des règles ci-dessous (à mettre à jour quand on les revoit).
const CHECKED_AT = "2026-12-07";

const SRC = {
    engine: "zwincar/src/lib/booking-engine.ts (moteur de réservation, source de vérité des prix et règles)",
    fleet: "zwincar/src/lib/morocco-data.ts (catalogue VEHICLE_FLEET)",
    hubs: "zwincar/src/lib/morocco-data.ts (MOROCCAN_HUBS) + zwincar/src/lib/affiliate.ts (DEFAULT_HUB_DISTRIBUTION)",
    cgv: "https://zwincar.com/cgv (zwincar/src/components/CGVClientView.tsx)",
    legal: "https://zwincar.com/mentions-legales",
};

const pct = (r: number) => `${Math.round(r * 100)} %`;
const signedPct = (m: number) => `${m > 1 ? "+" : "-"}${Math.round(Math.abs(m - 1) * 100)} %`;
const MONTHS = ["", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const monthList = (ms: number[]) => ms.map((m) => MONTHS[m]).join(" et ");

/** Hubs où ZwinCar a un loueur signé : seuls ceux-là ont nos conditions (accueil, caution). */
export const directHubs = () => MOROCCAN_HUBS.filter((h) => DEFAULT_HUB_DISTRIBUTION[h.slug] !== "affiliate");
export const affiliateHubs = () => MOROCCAN_HUBS.filter((h) => DEFAULT_HUB_DISTRIBUTION[h.slug] === "affiliate");

export function buildFacts(): Fact[] {
    const f: Fact[] = [];
    const add = (topic: string, text: string, source: string) => f.push({ topic, text, source, checkedAt: CHECKED_AT });

    // Réservation et paiement
    add("paiement", `acompte de ${pct(ACOMPTE_RATE)} payé en ligne par carte (Stripe)`, SRC.engine);
    add("paiement", "le solde est réglé sur place à la remise des clés", SRC.engine);
    add("paiement", "les cartes de débit sont acceptées ; aucune carte de crédit n'est exigée", SRC.cgv);

    // Caution et Franchise Zéro
    const fz = UPSELLS.find((u) => u.id === "franchise-zero")!;
    add("caution", "caution de 0 € avec l'option Franchise Zéro", SRC.engine);
    add("caution", `option Franchise Zéro : ${fz.priceEur} €/jour (${fz.priceMad} MAD/jour)`, SRC.engine);
    add(
        "caution",
        `sans Franchise Zéro, caution de ${DEFAULT_STANDARD_DEPOSIT_EUR} € (${(DEFAULT_STANDARD_DEPOSIT_EUR * MAD_PER_EUR).toLocaleString("fr-FR").replace(/\u202f/g, " ")} MAD) en espèces ou par carte de débit, restituée au retour du véhicule`,
        `${SRC.engine} + ${SRC.cgv}`
    );

    // Annulation et modification
    add("annulation", `annulation gratuite jusqu'à ${FREE_CANCEL_HOURS} h avant la prise en charge : acompte remboursé en totalité`, SRC.engine);
    add("annulation", `entre ${FREE_CANCEL_HOURS} h et ${PARTIAL_CANCEL_HOURS} h avant la prise en charge : 50 % de l'acompte remboursé`, SRC.engine);
    add("annulation", `à moins de ${PARTIAL_CANCEL_HOURS} h ou en cas de non-présentation, l'acompte est conservé`, SRC.engine);
    add("annulation", "remboursement sur la carte sous 5 à 10 jours ouvrés selon la banque", SRC.engine);
    add("modification", `modification à moins de ${FREE_CANCEL_HOURS} h : frais de dossier de ${LATE_CHANGE_FEE_EUR} €`, SRC.engine);

    // Prix : remises et saisons
    for (const d of [7, 14, 21, 28]) add("prix", `remise longue durée de ${pct(longStayDiscount(d))} dès ${d} jours`, SRC.engine);
    for (const s of SEASONS) add("prix", `${s.label.replace(/\s*\(.*\)$/, "").toLowerCase()} (${monthList(s.months)}) : ${signedPct(s.multiplier)} sur le tarif standard`, SRC.engine);
    for (const c of pricesByCategory()) {
        add("prix", `catégorie ${c.category} : dès ${c.fromEur} €/jour en saison standard (${c.cheapest})`, `${SRC.fleet} + ${SRC.engine}`);
    }

    // Conducteur et options
    add("conducteur", "conducteur âgé d'au moins 21 ans, permis détenu depuis au moins 1 an", SRC.engine);
    add("conducteur", `supplément jeune conducteur (moins de 25 ans) : ${YOUNG_DRIVER_FEE_EUR} €/jour`, SRC.engine);
    for (const u of UPSELLS.filter((u) => u.id !== "franchise-zero")) {
        const price = u.priceEur === 0 ? "gratuit" : `${u.priceEur} €${u.type === "per_day" ? "/jour" : ""}`;
        add("options", `${u.label} : ${price}`, SRC.engine);
    }
    add("location", `retour dans une autre ville ZwinCar : ${CROSS_HUB_FEE_EUR} €`, SRC.engine);
    add("location", `tolérance de retard au retour : ${GRACE_MINUTES} minutes`, SRC.engine);
    add("location", `durée maximale d'une location en ligne : ${MAX_RENTAL_DAYS} jours`, SRC.engine);
    add("location", "carburant : restitution au même niveau qu'au départ", SRC.fleet);
    if (UNLIMITED_MILEAGE) add("location", "kilométrage illimité, aucun kilomètre facturé au retour", `${SRC.engine} + ${SRC.cgv}`);
    const asphaltOnly = VEHICLE_FLEET.filter((v) => v.pistePolicy === "Asphalte uniquement").map((v) => v.name);
    const tracksOk = VEHICLE_FLEET.filter((v) => v.pistePolicy !== "Asphalte uniquement").map((v) => v.name);
    add("location", `routes goudronnées uniquement : ${asphaltOnly.join(", ")}`, SRC.fleet);
    add("location", `pistes d'accès aux hébergements autorisées : ${tracksOk.join(", ")}`, SRC.fleet);
    add("location", "la Franchise Zéro ramène à 0 € la franchise carrosserie et vol ; exclusions : pneus et crevaisons, jantes, bris de glace (vitres et rétroviseurs), dessous de caisse, perte des clés, erreur de carburant, dommages hors route goudronnée", "https://zwincar.com/cgv (zwincar/src/components/CGVClientView.tsx)");
    add(
        "location",
        "le modèle réservé ; s'il est indisponible, un équivalent de même catégorie et même boîte, sinon un surclassement gratuit",
        SRC.cgv
    );

    // Flotte
    for (const v of VEHICLE_FLEET) {
        add(
            "flotte",
            `${v.name} : ${v.category}, ${v.seats} places, boîte ${v.transmission.toLowerCase()}, ${v.fuel}, dès ${v.dailyPriceEur} €/jour (${v.dailyPriceMad} MAD) en saison standard`,
            SRC.fleet
        );
    }

    // Villes et aéroports
    for (const h of directHubs()) {
        add("villes", `${h.name} : prise en charge à l'${h.airportName.replace(/^Aéroport/, "aéroport")} (${h.airportCode}), à ${h.airportDistanceKm} km du centre`, SRC.hubs);
        // Les parenthèses des points de rendez-vous portent des promesses (« en 3 min ») : on ne garde que le lieu.
        add("villes", `${h.name} : point de rendez-vous ${h.meetingPointDetail.replace(/\s*\([^)]*\)/g, "")}`, SRC.hubs);
    }
    add(
        "villes",
        `${directHubs().map((h) => h.name).join(", ")} : même grille tarifaire, dès ${fleetFromEur()} €/jour en saison standard`,
        `${SRC.fleet} + ${SRC.engine}`
    );
    add(
        "villes",
        `${affiliateHubs().map((h) => h.name).join(", ")} : réservation via un partenaire (affiliation), les conditions de livraison et de caution sont celles du partenaire`,
        `${SRC.hubs} + ${SRC.cgv}`
    );

    // Société et contact
    add("societe", "ZwinCar.com est exploitée par WELINK TECH (SIREN 984 800 136), Clichy, France", SRC.legal);
    add("societe", "le contrat de location est conclu sur place avec l'agence locale partenaire", SRC.cgv);
    add("contact", `WhatsApp ${ZWINCAR_PHONE}`, SRC.legal);
    add("contact", "email hello@zwincar.com", SRC.legal);

    return f;
}

/** Ce que les guides ne doivent jamais affirmer (contredit le code ou non sourcé). */
export const NEVER_CLAIM: string[] = [
    "« modèle exact garanti » ou « jamais d'équivalent » : la règle est modèle réservé, sinon équivalent de même catégorie, sinon surclassement",
    "un acompte autre que 20 % (pas « 15-20 % »)",
    "un plafond kilométrique : le kilométrage est illimité",
    "un prix « dès » propre à une ville : la grille est la même dans nos 7 villes",
    "des pourcentages « X % des voyageurs / des cas » sans source publique",
    "des prix de taxi, de parking, de péage ou de carburant présentés comme exacts : fourchette prudente ou rien",
    "des numéros d'articles de loi ou de décrets sans les avoir vérifiés",
    "des détails d'infrastructure aéroportuaire invérifiables (numéros d'allées, distances au mètre, nombre de guichets)",
    "nos conditions (accueil pancarte, caution 0 €) pour Nador, Essaouira, Tétouan, Oujda ou Dakhla : ce sont des villes en affiliation",
];

/** Contradictions trouvées dans le code : à trancher par l'équipe avant d'en faire des faits. */
export const OPEN_QUESTIONS: string[] = [];

export function buildBrief(facts: Fact[]): string {
    const byTopic = new Map<string, Fact[]>();
    for (const x of facts) byTopic.set(x.topic, [...(byTopic.get(x.topic) ?? []), x]);
    const lines = [
        "# ZwinCar — faits validés pour la rédaction",
        "",
        `Généré depuis le code par \`scripts/export-facts.ts\` (vérifié le ${CHECKED_AT}). Ne pas modifier à la main : changer le code, puis relancer le script.`,
        "",
        "Règle : tout chiffre, prix, délai ou condition ZwinCar d'un guide doit figurer ci-dessous mot pour mot. Sinon, pas de chiffre.",
        "",
        "## Faits validés",
    ];
    for (const [topic, list] of byTopic) {
        lines.push("", `### ${topic}`);
        for (const x of list) lines.push(`- ${x.text}`);
    }
    lines.push("", "## Ne jamais affirmer", ...NEVER_CLAIM.map((s) => `- ${s}`));
    if (OPEN_QUESTIONS.length) {
        lines.push("", "## Points ouverts (exclus des faits tant qu'ils ne sont pas tranchés)", ...OPEN_QUESTIONS.map((s) => `- ${s}`));
    }
    return lines.join("\n") + "\n";
}

function render() {
    const facts = buildFacts();
    return {
        json: JSON.stringify(facts.map(({ text, source, checkedAt }) => ({ text, source, checkedAt })), null, 2) + "\n",
        brief: buildBrief(facts),
    };
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const { json, brief } = render();
    const files: [string, string][] = [
        [path.join(OUT_DIR, "zwincar.json"), json],
        [path.join(OUT_DIR, "zwincar-brief.md"), brief],
    ];
    if (process.argv.includes("--check")) {
        const stale = files.filter(([p, c]) => !fs.existsSync(p) || fs.readFileSync(p, "utf8") !== c);
        if (stale.length) {
            console.error(`Faits périmés : ${stale.map(([p]) => path.relative(ROOT, p)).join(", ")}. Relancer node scripts/export-facts.ts`);
            process.exit(1);
        }
        console.log("Faits à jour.");
    } else {
        fs.mkdirSync(OUT_DIR, { recursive: true });
        for (const [p, c] of files) fs.writeFileSync(p, c);
        console.log(`${JSON.parse(json).length} faits écrits dans docs/facts/`);
    }
}
