/**
 * ZwinCar.com — Matrice d'Intentions pSEO & Contenu "Info Gain" Authentique
 * Spécifiquement conçu pour contrer les Doorway Pages et répondre aux intentions réelles
 * relevées sur Reddit (r/Morocco), forums de voyage et PAA Google.
 *
 * Les chiffres ({zeroEur}, {depositEur}, {fromEur}…) ne sont jamais écrits en dur : ils sortent du
 * moteur de réservation et du catalogue via fillIntentText, pour ne jamais diverger des vrais prix.
 */
import { UPSELLS, DEFAULT_STANDARD_DEPOSIT_EUR, MAD_PER_EUR } from "./booking-engine.ts";
import { VEHICLE_FLEET } from "./morocco-data.ts";
import { DEFAULT_HUB_DISTRIBUTION } from "./affiliate.ts";

export interface PurchaseIntent {
    id: string; // Ex: "sans-caution"
    slugs: {
        fr: string;
        en: string;
        es: string;
        nl: string;
    };
    titles: {
        fr: string;
        en: string;
        es: string;
        nl: string;
    };
    metaDescriptions: {
        fr: string;
        en: string;
        es: string;
        nl: string;
    };
    badge: {
        fr: string;
        en: string;
        es: string;
        nl: string;
    };
    headline: {
        fr: string;
        en: string;
        es: string;
        nl: string;
    };
    intro: {
        fr: string;
        en: string;
        es: string;
        nl: string;
    };
    // Information Gain Spécifique & Technique (Anti-Doorway)
    analysisTitle: {
        fr: string;
        en: string;
        es: string;
        nl: string;
    };
    analysisPoints: {
        title: { fr: string; en: string; es: string; nl: string };
        desc: { fr: string; en: string; es: string; nl: string };
    }[];
    practicalAdvice: {
        fr: string;
        en: string;
        es: string;
        nl: string;
    };
    faqs: {
        q: { fr: string; en: string; es: string; nl: string };
        a: { fr: string; en: string; es: string; nl: string };
    }[];
    // Type de filtre pour Client Component (serializable)
    filterType: "all" | "automatic" | "suv" | "7seats";
}

export const PURCHASE_INTENTS: PurchaseIntent[] = [
    {
        id: "sans-caution",
        slugs: {
            fr: "sans-caution",
            en: "no-deposit",
            es: "sin-fianza",
            nl: "zonder-borg",
        },
        // Les mots exacts des recherches (« sans caution », « no deposit », « sin fianza », « zonder borg »)
        // + « carte de crédit », qui ramène déjà des clics (Search Console, déc. 2026).
        titles: {
            fr: "Location Voiture {hub} Sans Caution ni CB | ZwinCar",
            en: "Car Rental {hub} No Deposit, No Credit Card | ZwinCar",
            es: "Alquiler Coche {hub} Sin Fianza ni Tarjeta | ZwinCar",
            nl: "Auto Huren {hub} Zonder Borg of Creditcard | ZwinCar",
        },
        metaDescriptions: {
            fr: "Caution 0 € à {hub} avec la Franchise Zéro ({zeroEur} €/jour), sinon {depositEur} € en espèces ou carte de débit. Aucune carte de crédit. Dès {fromEur} €/jour ({fromMad} MAD).",
            en: "€0 deposit in {hub} with Zero Excess (€{zeroEur}/day), otherwise €{depositEur} in cash or debit card. No credit card needed. From €{fromEur}/day ({fromMad} MAD).",
            es: "Fianza de 0 € en {hub} con la Franquicia Cero ({zeroEur} €/día); si no, {depositEur} € en efectivo o débito. Sin tarjeta de crédito. Desde {fromEur} €/día ({fromMad} MAD).",
            nl: "€ 0 borg in {hub} met Nul Eigen Risico (€ {zeroEur}/dag), anders € {depositEur} contant of met betaalpas. Geen creditcard nodig. Vanaf € {fromEur}/dag ({fromMad} MAD).",
        },
        badge: {
            fr: "Sans caution",
            en: "No deposit",
            es: "Sin fianza",
            nl: "Zonder borg",
        },
        headline: {
            fr: "Location voiture à {hub} sans caution : 0 € avec la Franchise Zéro",
            en: "Car rental in {hub} with no deposit: €0 with Zero Excess",
            es: "Alquiler de coche en {hub} sin fianza: 0 € con la Franquicia Cero",
            nl: "Auto huren in {hub} zonder borg: € 0 met Nul Eigen Risico",
        },
        intro: {
            fr: "Oui, vous pouvez louer à {hub} sans caution : elle est de 0 € avec l'option Franchise Zéro ({zeroEur} €/jour, {zeroMad} MAD). Sans l'option, la caution est de {depositEur} € ({depositMad} MAD) en espèces ou carte de débit, rendue au retour du véhicule. Aucune carte de crédit n'est exigée, à aucune étape. Prix dès {fromEur} €/jour ({fromMad} MAD), kilométrage illimité.",
            en: "Yes, you can rent a car in {hub} with no deposit: it is €0 with the Zero Excess option (€{zeroEur}/day, {zeroMad} MAD). Without the option, the deposit is €{depositEur} ({depositMad} MAD) in cash or by debit card, returned when you bring the car back. No credit card is required at any step. Prices from €{fromEur}/day ({fromMad} MAD), unlimited mileage.",
            es: "Sí, puede alquilar en {hub} sin fianza: es de 0 € con la opción Franquicia Cero ({zeroEur} €/día, {zeroMad} MAD). Sin la opción, la fianza es de {depositEur} € ({depositMad} MAD) en efectivo o con tarjeta de débito, devuelta al entregar el coche. No se exige tarjeta de crédito en ningún momento. Desde {fromEur} €/día ({fromMad} MAD), kilometraje ilimitado.",
            nl: "Ja, u kunt in {hub} een auto huren zonder borg: met de optie Nul Eigen Risico (€ {zeroEur}/dag, {zeroMad} MAD) is de borg € 0. Zonder de optie is de borg € {depositEur} ({depositMad} MAD) contant of met betaalpas, terug bij het inleveren van de auto. Er is op geen enkel moment een creditcard nodig. Vanaf € {fromEur}/dag ({fromMad} MAD), onbeperkt aantal kilometers.",
        },
        analysisTitle: {
            fr: "Pourquoi les comptoirs de {hub} demandent une carte de crédit",
            en: "Why rental desks in {hub} ask for a credit card",
            es: "Por qué los mostradores de {hub} piden tarjeta de crédito",
            nl: "Waarom verhuurbalies in {hub} om een creditcard vragen",
        },
        analysisPoints: [
            {
                title: {
                    fr: "Le piège de la mention « DEBIT » sur la carte",
                    en: "The 'DEBIT' label trap at the counter",
                    es: "La trampa de la palabra «DÉBITO» en la tarjeta",
                    nl: "De 'DEBIT'-valkuil aan de balie",
                },
                desc: {
                    fr: "Beaucoup de cartes européennes (Revolut, N26, Wise, cartes Visa et Mastercard de débit) ne permettent pas l'empreinte de caution que les comptoirs classiques exigent sur une carte de crédit au nom du conducteur. Chez ZwinCar, la caution n'est jamais une empreinte : 0 € avec la Franchise Zéro, sinon un dépôt en espèces ou par carte de débit.",
                    en: "Many European cards (Revolut, N26, Wise, Visa and Mastercard debit cards) cannot carry the deposit hold that classic desks require on a credit card in the driver's name. At ZwinCar the deposit is never a card hold: €0 with Zero Excess, otherwise a cash or debit-card deposit.",
                    es: "Muchas tarjetas europeas (Revolut, N26, Wise, tarjetas Visa y Mastercard de débito) no admiten la retención de fianza que los mostradores clásicos exigen en una tarjeta de crédito a nombre del conductor. En ZwinCar la fianza nunca es una retención: 0 € con la Franquicia Cero o, si no, un depósito en efectivo o con tarjeta de débito.",
                    nl: "Veel Europese kaarten (Revolut, N26, Wise, Visa- en Mastercard-betaalpassen) kunnen de borgblokkade niet dragen die klassieke balies op een creditcard op naam van de bestuurder eisen. Bij ZwinCar is de borg nooit een blokkade: € 0 met Nul Eigen Risico, anders een borg contant of met betaalpas.",
                },
            },
            {
                title: {
                    fr: "Ce que couvre la Franchise Zéro, et ce qu'elle ne couvre pas",
                    en: "What Zero Excess covers, and what it does not",
                    es: "Qué cubre la Franquicia Cero y qué no",
                    nl: "Wat Nul Eigen Risico dekt, en wat niet",
                },
                desc: {
                    fr: "Avec la Franchise Zéro, la caution tombe à 0 € et la franchise carrosserie et vol aussi. Restent exclus (CGV) : pneus et crevaisons, jantes, vitres et rétroviseurs, dessous de caisse, perte des clés, erreur de carburant et dégâts hors route goudronnée.",
                    en: "With Zero Excess the deposit and the bodywork and theft excess drop to €0. Still excluded (T&Cs): tyres and punctures, rims, windows and mirrors, underbody, lost keys, wrong fuel and damage off paved roads.",
                    es: "Con la Franquicia Cero la fianza y la franquicia por carrocería y robo bajan a 0 €. Siguen excluidos (CGV): neumáticos y pinchazos, llantas, cristales y retrovisores, bajos, pérdida de llaves, error de combustible y daños fuera del asfalto.",
                    nl: "Met Nul Eigen Risico zakken de borg en het eigen risico voor carrosserie en diefstal naar € 0. Blijven uitgesloten (voorwaarden): banden en lekke banden, velgen, ruiten en spiegels, onderkant, verloren sleutels, verkeerde brandstof en schade buiten verharde wegen.",
                },
            },
            {
                title: {
                    fr: "Moyens de paiement acceptés",
                    en: "Accepted payment methods",
                    es: "Medios de pago aceptados",
                    nl: "Geaccepteerde betaalmiddelen",
                },
                desc: {
                    fr: "Acompte de 20 % en ligne par carte (Stripe, débit accepté). Solde à la remise des clés en espèces (dirhams ou euros) ou par carte de débit. Caution éventuelle de {depositEur} € en espèces ou par carte de débit.",
                    en: "20% down-payment online by card (Stripe, debit accepted). Balance at key handover in cash (dirhams or euros) or by debit card. Optional €{depositEur} deposit in cash or by debit card.",
                    es: "Anticipo del 20 % online con tarjeta (Stripe, débito aceptado). Saldo al recoger las llaves en efectivo (dírhams o euros) o con tarjeta de débito. Fianza eventual de {depositEur} € en efectivo o con débito.",
                    nl: "20% aanbetaling online per kaart (Stripe, betaalpas geaccepteerd). Restbedrag bij de sleuteloverdracht contant (dirham of euro) of met betaalpas. Eventuele borg van € {depositEur} contant of met betaalpas.",
                },
            },
        ],
        practicalAdvice: {
            fr: "Conseil terrain : avant de partir, filmez le tour complet de la voiture (jantes, pare-chocs, pare-brise, jauge et compteur) et vérifiez que chaque rayure existante figure sur l'état des lieux signé avec l'agent à {hub}.",
            en: "Local tip: before driving off, film a full walk-around of the car (rims, bumpers, windscreen, fuel gauge and odometer) and check that every existing scratch is on the handover sheet you sign with the agent in {hub}.",
            es: "Consejo local: antes de salir, grabe un vídeo de toda la vuelta al coche (llantas, parachoques, parabrisas, nivel de combustible y cuentakilómetros) y compruebe que cada arañazo existente figura en el acta firmada con el agente en {hub}.",
            nl: "Lokale tip: film vóór vertrek de hele auto rondom (velgen, bumpers, voorruit, brandstofmeter en kilometerteller) en controleer dat elke bestaande kras op het overdrachtsformulier staat dat u met de medewerker in {hub} tekent.",
        },
        faqs: [
            {
                q: {
                    fr: "Peut-on louer une voiture à {hub} sans caution ?",
                    en: "Can I rent a car in {hub} with no deposit?",
                    es: "¿Se puede alquilar un coche en {hub} sin fianza?",
                    nl: "Kan ik in {hub} een auto huren zonder borg?",
                },
                a: {
                    fr: "Oui. Avec l'option Franchise Zéro ({zeroEur} €/jour), la caution est de 0 €. Sans l'option, elle est de {depositEur} € en espèces ou carte de débit, rendue au retour du véhicule.",
                    en: "Yes. With the Zero Excess option (€{zeroEur}/day) the deposit is €0. Without it, the deposit is €{depositEur} in cash or by debit card, returned when you bring the car back.",
                    es: "Sí. Con la opción Franquicia Cero ({zeroEur} €/día) la fianza es de 0 €. Sin ella, es de {depositEur} € en efectivo o con tarjeta de débito, devuelta al entregar el coche.",
                    nl: "Ja. Met de optie Nul Eigen Risico (€ {zeroEur}/dag) is de borg € 0. Zonder de optie is de borg € {depositEur} contant of met betaalpas, terug bij het inleveren.",
                },
            },
            {
                q: {
                    fr: "Faut-il une carte de crédit pour louer à {hub} ?",
                    en: "Do I need a credit card to rent a car in {hub}?",
                    es: "¿Necesito tarjeta de crédito para alquilar en {hub}?",
                    nl: "Heb ik een creditcard nodig om in {hub} te huren?",
                },
                a: {
                    fr: "Non. L'acompte de 20 % se paie en ligne avec n'importe quelle carte, débit compris. Le solde se règle à la remise des clés en espèces ou par carte de débit.",
                    en: "No. The 20% down-payment is paid online with any card, debit included. The balance is paid at key handover in cash or by debit card.",
                    es: "No. El anticipo del 20 % se paga online con cualquier tarjeta, también de débito. El saldo se abona al recoger las llaves en efectivo o con tarjeta de débito.",
                    nl: "Nee. De aanbetaling van 20% betaalt u online met elke kaart, ook een betaalpas. Het restbedrag betaalt u bij de sleuteloverdracht contant of met betaalpas.",
                },
            },
            {
                q: {
                    fr: "Combien coûte une location sans caution à {hub} ?",
                    en: "How much does a no-deposit rental cost in {hub}?",
                    es: "¿Cuánto cuesta un alquiler sin fianza en {hub}?",
                    nl: "Wat kost huren zonder borg in {hub}?",
                },
                a: {
                    fr: "Le prix de la voiture (dès {fromEur} €/jour en saison standard) plus {zeroEur} €/jour pour la Franchise Zéro, soit dès {fromZeroEur} €/jour avec 0 € de caution. Remise de 10 % dès 7 jours.",
                    en: "The car price (from €{fromEur}/day in standard season) plus €{zeroEur}/day for Zero Excess, so from €{fromZeroEur}/day with a €0 deposit. 10% off from 7 days.",
                    es: "El precio del coche (desde {fromEur} €/día en temporada estándar) más {zeroEur} €/día de Franquicia Cero, es decir, desde {fromZeroEur} €/día con 0 € de fianza. 10 % de descuento desde 7 días.",
                    nl: "De autoprijs (vanaf € {fromEur}/dag in het standaardseizoen) plus € {zeroEur}/dag voor Nul Eigen Risico, dus vanaf € {fromZeroEur}/dag met € 0 borg. 10% korting vanaf 7 dagen.",
                },
            },
        ],
        filterType: "all",
    },
    {
        id: "boite-automatique",
        slugs: {
            fr: "boite-automatique",
            en: "automatic",
            es: "cambio-automatico",
            nl: "automaat",
        },
        titles: {
            fr: "Location Voiture Automatique {hub} | ZwinCar",
            en: "Automatic Car Rental {hub} | ZwinCar",
            es: "Alquiler Coche Automático {hub} | ZwinCar",
            nl: "Autoverhuur Automaat {hub} | ZwinCar",
        },
        metaDescriptions: {
            fr: "Louez une voiture à boîte automatique garantie à {hub} (Clio 5 BVA, Tucson BVA). Conduite fluide dans les ronds-points et cols de montagne sans caler.",
            en: "Rent a guaranteed automatic car in {hub} (Clio 5 Auto, Tucson Auto). Effortless driving through Moroccan traffic, roundabouts, and mountain switchbacks.",
            es: "Alquile un coche automático garantizado en {hub} (Clio 5 BVA, Tucson BVA). Conducción relajada en rotondas y puertos de montaña sin calarse.",
            nl: "Huur een gegarandeerde automaat in {hub} (Clio 5 Automaat, Tucson Automaat). Zorgeloos rijden in druk stadsverkeer en over bergpassen.",
        },
        badge: {
            fr: "Transmission Automatique Garantie",
            en: "Guaranteed Automatic Gearbox",
            es: "Cambio Automático Garantizado",
            nl: "Gegarandeerde Automaat",
        },
        headline: {
            fr: "Voiture automatique à {hub} : zéro calage garanti",
            en: "Automatic Car Rental in {hub}: Stress-Free Drive",
            es: "Coche automático en {hub}: conducción sin calarse",
            nl: "Automaat huren in {hub}: zorgeloos rijden",
        },
        intro: {
            fr: "Au Maroc, 90% des parcs de location low-cost sont en boîte manuelle. Si vous réservez une automatique sur un comparateur international, vous risquez la mention 'ou similaire' et une vieille manuelle au comptoir. Sur ZwinCar, la transmission automatique est contractuellement garantie sur le modèle choisi.",
            en: "In Morocco, 90% of budget rental fleets are manual gearboxes. When booking an automatic on big broker sites, fine print often says 'or similar'—landing you with a manual car at 11 PM. On ZwinCar, your automatic transmission is strictly guaranteed on the booked car.",
            es: "En Marruecos, el 90% de las flotas de alquiler son manuales. Con los intermediarios corre el riesgo del 'o similar'. En ZwinCar garantizamos por contrato la transmisión automática en el vehículo elegido.",
            nl: "In Marokko heeft 90% van de huurauto's een handgeschakelde versnellingsbak. Bij grote brokers krijgt u vaak 'of vergelijkbaar'. Bij ZwinCar is de automatische transmissie contractueel gegarandeerd.",
        },
        analysisTitle: {
            fr: "Pourquoi l'automatique change tout pour rouler à {hub} ?",
            en: "Why an automatic car is essential for driving in {hub}",
            es: "¿Por qué un coche automático marca la diferencia en {hub}?",
            nl: "Waarom een automaat een enorm verschil maakt in {hub}",
        },
        analysisPoints: [
            {
                title: {
                    fr: "La gestion des carrefours et ronds-points marocains",
                    en: "Handling busy Moroccan roundabouts and city flow",
                    es: "El tráfico denso y las rotondas marroquíes",
                    nl: "Drukke rotondes en stadsverkeer zonder stress",
                },
                desc: {
                    fr: "Dans les centres urbains comme {hub}, la circulation dense (deux-roues, calèches, piétons) exige une attention constante. La boîte automatique libère votre pied gauche et supprime tout risque de caler au milieu d'un carrefour giratoire.",
                    en: "In lively city hubs like {hub}, mixed traffic (scooters, pedestrians, taxis) demands quick reactions. An automatic gearbox keeps you focused on the road with zero risk of stalling in a busy roundabout.",
                    es: "En ciudades activas como {hub}, el tráfico intenso requiere atención continua. El cambio automático le permite concentrarse en la vía sin preocuparse por el embrague.",
                    nl: "In levendige steden zoals {hub} vereist het verkeer (brommers, voetgangers, taxi's) uw volle aandacht. Een automaat zorgt voor rust en voorkomt afslaan.",
                },
            },
            {
                title: {
                    fr: "Cols de montagne et pentes de l'Atlas",
                    en: "Atlas Mountain switchbacks and steep inclines",
                    es: "Puertos de montaña y subidas del Atlas",
                    nl: "Bergpassen in de Atlas en steile hellingen",
                },
                desc: {
                    fr: "Que vous montiez le col du Tichka ou la vallée de l'Ourika, la gestion automatique des rapports évite de faire surchauffer l'embrayage dans les virages en épingle à cheveux et redémarrages en côte.",
                    en: "Whether crossing the Tizi n'Tichka pass or climbing through the Ourika valley, the automatic transmission prevents clutch burn and makes hill starts effortless.",
                    es: "Al cruzar el puerto de Tichka o valles del Atlas, la transmisión automática evita quemar el embrague en curvas cerradas y arranques en pendiente.",
                    nl: "Of u nu de Tizi n'Tichka pas oversteekt of door de bergen rijdt: een automaat voorkomt oververhitting van de koppeling bij steile hellingen.",
                },
            },
        ],
        practicalAdvice: {
            fr: "Nos modèles automatiques populaires à {hub} : Renault Clio 5 BVA (idéale pour la ville et les escapades côtières) et Hyundai Tucson BVA Luxe (SUV surélevé parfait pour les longs roadtrips).",
            en: "Our top automatic models in {hub}: Renault Clio 5 Automatic (compact for city and coastal trips) and Hyundai Tucson Auto (elevated SUV for long scenic roadtrips).",
            es: "Nuestros modelos automáticos más populares en {hub}: Renault Clio 5 Automático y Hyundai Tucson BVA Luxe.",
            nl: "Onze populairste automaten in {hub}: Renault Clio 5 Automaat (ideaal voor de stad) en Hyundai Tucson Automaat (hoge SUV voor lange rondreizen).",
        },
        faqs: [
            {
                q: {
                    fr: "Suis-je certain d'avoir une boîte automatique et non une manuelle ?",
                    en: "Is the automatic gearbox 100% guaranteed?",
                    es: "¿Está garantizada la caja automática al 100%?",
                    nl: "Is de automatische versnellingsbak 100% gegarandeerd?",
                },
                a: {
                    fr: "Oui. Une réservation en boîte automatique est toujours honorée avec une automatique : la voiture réservée, ou une équivalente de même catégorie, jamais une manuelle de substitution.",
                    en: "Yes. An automatic booking is always fulfilled with an automatic: the car you booked or a same-category equivalent, never a manual downgrade.",
                    es: "Sí. Una reserva automática siempre se cumple con un automático: el coche reservado o un equivalente de la misma categoría, nunca un manual de sustitución.",
                    nl: "Ja. Een automaatboeking wordt altijd met een automaat geleverd: de geboekte auto of een gelijkwaardige uit dezelfde categorie, nooit een handgeschakeld vervangend model.",
                },
            },
        ],
        filterType: "automatic",
    },
    {
        id: "suv-4x4",
        slugs: {
            fr: "suv-4x4",
            en: "suv-4x4",
            es: "suv-4x4",
            nl: "suv-4x4",
        },
        titles: {
            fr: "Location SUV & 4x4 {hub} Pistes Atlas | ZwinCar",
            en: "SUV & 4x4 Rental {hub} Atlas Trails | ZwinCar",
            es: "Alquiler SUV y 4x4 {hub} Pistas Atlas | ZwinCar",
            nl: "SUV & 4x4 Huren {hub} Atlas Pistes | ZwinCar",
        },
        metaDescriptions: {
            fr: "Louez un SUV ou 4x4 à {hub} (Dacia Duster 4x4, Hyundai Tucson). Garde au sol 21 cm, pistes carrossables et désert d'Agafay autorisés sans surcoût.",
            en: "Rent an SUV or 4x4 in {hub} (Dacia Duster 4x4, Hyundai Tucson). 21 cm ground clearance, unpaved gravel tracks and Agafay desert officially permitted.",
            es: "Alquile un SUV o 4x4 en {hub} (Dacia Duster 4x4, Hyundai Tucson). 21 cm de altura libre, pistas de tierra y desierto de Agafay autorizados.",
            nl: "Huur een SUV of 4x4 in {hub} (Dacia Duster 4x4, Hyundai Tucson). 21 cm bodemvrijheid, onverharde pistes en Agafay woestijn officieel toegestaan.",
        },
        badge: {
            fr: "Pistes Carrossables Autorisées",
            en: "Unpaved Tracks Authorized",
            es: "Pistas de Tierra Autorizadas",
            nl: "Onverharde Pistes Toegestaan",
        },
        headline: {
            fr: "Location SUV & 4x4 à {hub} : pistes autorisées",
            en: "SUV & 4x4 Rental in {hub}: 21 cm clearance",
            es: "Alquiler SUV y 4x4 en {hub}: pistas autorizadas",
            nl: "SUV & 4x4 huren in {hub}: toegestane pistes",
        },
        intro: {
            fr: "Les plus beaux spots du Maroc (bivouacs d'Agafay, kasbahs de l'Atlas, plages secrètes du Sud) nécessitent d'emprunter des pistes de graviers. Les loueurs low-cost interdisent formellement les routes non goudronnées dans leurs CGV pour confisquer les cautions. Sur ZwinCar, nos SUV Duster 4x4 et Tucson intègrent l'autorisation officielle des pistes carrossables.",
            en: "Morocco's most magical destinations (Agafay luxury camps, Atlas kasbahs, remote surf spots) require driving on gravel tracks. Traditional rental companies secretly ban unpaved roads to seize customer deposits. At ZwinCar, our Duster 4x4 and Tucson SUVs explicitly authorize unpaved accessible trails.",
            es: "Los rincones más bellos de Marruecos (campamentos de Agafay, kasbahs, calas del sur) requieren transitar por pistas de tierra. Las agencias low-cost prohíben las pistas para retener fianzas. En ZwinCar autorizamos oficialmente las pistas transitables.",
            nl: "De mooiste plekken in Marokko (Agafay woestijnkampen, Atlas kasba's, rustige stranden) liggen aan grindwegen. Veel verhuurders verbieden onverharde wegen stiekem. Bij ZwinCar zijn toegankelijke pistes officieel toegestaan.",
        },
        analysisTitle: {
            fr: "Pourquoi le Duster 4x4 est roi des roadtrips depuis {hub} ?",
            en: "Why the Duster 4x4 is king of road trips from {hub}",
            es: "¿Por qué el Duster 4x4 es el rey del roadtrip desde {hub}?",
            nl: "Waarom de Dacia Duster 4x4 koning is voor trips vanuit {hub}",
        },
        analysisPoints: [
            {
                title: {
                    fr: "Garde au sol de 210 mm : zéro choc sous le châssis",
                    en: "210 mm ground clearance: zero underbody damage",
                    es: "210 mm de altura libre: sin golpes en los bajos",
                    nl: "210 mm bodemvrijheid: geen schade aan de onderkant",
                },
                desc: {
                    fr: "Une berline classique touche sur les nids-de-poule et cailloux saillants. Avec 21 cm sous caisse et sabots de protection, le Duster passe partout sans angoisse de fissurer le carter d'huile.",
                    en: "Standard hatchbacks risk scraping bottom on potholes or rocks. With 21 cm ground clearance and protective skid plates, the Duster rolls over rough gravel with total peace of mind.",
                    es: "Los turismos bajos tocan fácilmente con piedras. Con 21 cm de altura libre y protecciones inferiores, el Duster supera cualquier bache con tranquilidad.",
                    nl: "Gewone sedans lopen snel schade op door steenslag of kuilen. Met 21 cm bodemvrijheid rijdt u met een gerust hart over onverharde wegen.",
                },
            },
            {
                title: {
                    fr: "Consommation diesel économique : 5,2 L / 100 km",
                    en: "Fuel-efficient diesel engine: ~5.2 L / 100 km",
                    es: "Motor diésel muy económico: 5,2 L / 100 km",
                    nl: "Zuinige dieselmotor: ca. 5,2 L / 100 km",
                },
                desc: {
                    fr: "Contrairement aux gros 4x4 énergivores (type Toyota Prado ou Land Cruiser), le Duster offre une autonomie de plus de 900 km par plein de gasoil pour traverser le Sud sans stress de station-service.",
                    en: "Unlike thirsty full-size 4x4s, the Duster's diesel engine delivers over 900 km on a single tank—vital when driving through vast remote desert stretches.",
                    es: "A diferencia de los grandes 4x4 pesados, el motor diésel del Duster rinde más de 900 km por depósito, ideal para grandes distancias en el sur.",
                    nl: "In tegenstelling tot zware dorstige 4x4's rijdt de Duster ruim 900 km op één tank diesel—ideaal voor lange trajecten door het zuiden.",
                },
            },
        ],
        practicalAdvice: {
            fr: "Pression des pneus recommandée : 2,1 bars sur autoroute, 1,8 bar sur piste caillouteuse pour adoucir le confort. Pensez à vérifier la roue de secours présente dans le coffre.",
            en: "Tire pressure tip: 2.1 bar for highway cruising, 1.8 bar on rocky tracks for optimal comfort. A full-size spare tire is checked and supplied in the trunk.",
            es: "Consejo de neumáticos: 2,1 bar en autopista y 1,8 bar en pista de tierra para mayor confort. Rueda de repuesto completa verificada en el maletero.",
            nl: "Bandenspanningstip: 2,1 bar op de snelweg, 1,8 bar op steenachtige pistes voor maximaal comfort. Een volwaardig reservewiel is aanwezig in de kofferbak.",
        },
        faqs: [
            {
                q: {
                    fr: "Puis-je rouler dans les dunes de Merzouga avec le Duster ?",
                    en: "Can I drive directly into sand dunes with the Duster?",
                    es: "¿Puedo conducir directamente en las dunas con el Duster?",
                    nl: "Mag ik direct door de zandduinen rijden met de Duster?",
                },
                a: {
                    fr: "Les pistes de sable tassé menant aux auberges et bivouacs sont 100% autorisées. En revanche, le franchissement libre de dunes vives (dune bashing) nécessite un équipement de désensablement lourd et un guide local pour éviter tout enlisement.",
                    en: "Packed sand tracks leading to luxury camps and desert hotels are 100% permitted. Pure off-road dune climbing ('dune bashing') is restricted, as it requires specialized recovery gear and a local guide.",
                    es: "Las pistas de arena firme que conducen a los campamentos y hoteles están 100% autorizadas. Subir dunas vírgenes requiere guía local y equipo de rescate especializado.",
                    nl: "Vaste zandpistes naar woestijnkampen en hotels zijn 100% toegestaan. Vrij duinrijden (dune bashing) vereist gespecialiseerd materiaal en een lokale gids.",
                },
            },
        ],
        filterType: "suv",
    },
    {
        id: "7-places",
        slugs: {
            fr: "7-places",
            en: "7-seater",
            es: "7-plazas",
            nl: "7-persoons",
        },
        titles: {
            fr: "Location Voiture 7 Places {hub} | ZwinCar",
            en: "7-Seater Car Rental {hub} Family | ZwinCar",
            es: "Alquiler Coche 7 Plazas {hub} | ZwinCar",
            nl: "7-Persoons Auto Huren {hub} | ZwinCar",
        },
        metaDescriptions: {
            fr: "Louez un véhicule 7 places spacieux à {hub} (Dacia Jogger 7). Évitez l'interdiction des petits taxis à 3 passagers. Sièges enfants ISOFIX disponibles.",
            en: "Rent a spacious 7-seater car in {hub} (Dacia Jogger 7). Overcome the 3-passenger taxi limit in Morocco. European ISOFIX child seats available.",
            es: "Alquile un monovolumen de 7 plazas en {hub} (Dacia Jogger 7). Evite el límite de 3 pasajeros en los taxis marroquíes. Sillas de niño ISOFIX.",
            nl: "Huur een ruime 7-persoons auto in {hub} (Dacia Jogger 7). Omzeil de 3-personen taxilimiet in Marokko. ISOFIX kinderzitjes beschikbaar.",
        },
        badge: {
            fr: "Spacieux Famille & Groupe",
            en: "Spacious Family & Group",
            es: "Espacioso Familias y Grupos",
            nl: "Ruim voor Families & Groepen",
        },
        headline: {
            fr: "Location 7 places à {hub} : voyagez en famille",
            en: "7-Seater Rental in {hub}: Family Travel",
            es: "Alquiler 7 plazas en {hub}: viaje en familia",
            nl: "7-persoons auto huren in {hub}: voor families",
        },
        intro: {
            fr: "Au Maroc, la législation sur les 'Petits Taxis' est inflexible : ils ont l'interdiction absolue de transporter plus de 3 passagers. Pour une famille de 4 ou 5 personnes, chaque déplacement nécessite deux taxis distincts ! Louer un Dacia Jogger 7 places vous permet de voyager réunis, d'installer vos sièges bébé ISOFIX et de diviser vos coûts de transport par deux.",
            en: "In Morocco, local law strictly forbids city taxis ('Petits Taxis') from carrying more than 3 passengers. A family of 4 or 5 is forced to hail two separate cabs for every outing! Renting a 7-seater Dacia Jogger keeps the whole family together with ISOFIX car seats and cuts local transport bills in half.",
            es: "En Marruecos la ley prohíbe a los taxis urbanos llevar más de 3 pasajeros. Una familia de 4 o 5 personas se ve obligada a tomar dos taxis cada vez. Alquilar un 7 plazas permite viajar juntos y ahorrar considerablemente.",
            nl: "In Marokko verbiedt de wet stadstaxi's om meer dan 3 passagiers te vervoeren. Een gezin van 4 of 5 moet telkens twee taxi's nemen! Een 7-persoons Dacia Jogger houdt het hele gezin gezellig bij elkaar.",
        },
        analysisTitle: {
            fr: "Configuration bagages & modularité pour votre séjour à {hub}",
            en: "Luggage space & modular seating for family trips in {hub}",
            es: "Espacio de equipaje y modularidad para familias en {hub}",
            nl: "Bagageruimte en flexibele zitplaatsen in {hub}",
        },
        analysisPoints: [
            {
                title: {
                    fr: "Configuration 7 sièges vs 5 sièges modulable",
                    en: "7-seat mode vs 5-seat huge trunk mode",
                    es: "Modo 7 plazas vs modo 5 plazas con gran maletero",
                    nl: "7-zits configuratie versus 5-zits met enorme kofferbak",
                },
                desc: {
                    fr: "En configuration 5 places, le coffre offre plus de 700 litres (jusqu'à 4 grandes valises + poussette). En configuration 7 places, les deux sièges d'appoint arrière accueillent confortablement deux adolescents ou adultes de gabarit moyen.",
                    en: "In 5-seat mode, the trunk expands to over 700 liters (fitting 4 large suitcases + stroller). In 7-seat mode, the third row comfortably accommodates two teenagers or medium-build adults.",
                    es: "En modo 5 plazas el maletero supera los 700 litros (4 maletas grandes + carrito). En modo 7 plazas, la tercera fila acomoda perfectamente a dos adultos o niños.",
                    nl: "In 5-persoons opstelling biedt de kofferbak ruim 700 liter (4 grote koffers + kinderwagen). In 7-persoons opstelling biedt de achterste rij comfortabel plek aan twee passagiers.",
                },
            },
            {
                title: {
                    fr: "Sièges enfants et bébés homologués ISOFIX",
                    en: "Certified ISOFIX child and infant seats",
                    es: "Sillas de bebé y niño homologadas ISOFIX",
                    nl: "Gecertificeerde ISOFIX kinder- en babyzitjes",
                },
                desc: {
                    fr: "Inutile d'encombrer l'avion avec vos sièges auto. Nous installons avant votre arrivée à {hub} des sièges homologués norme européenne ECE R129 propres et vérifiés.",
                    en: "No need to haul bulky child seats through airport terminals. We pre-install clean, European ECE R129-certified car seats before your arrival in {hub}.",
                    es: "Evite cargar sillas de coche en el avión. Instalamos previamente en {hub} sillas homologadas con normativa europea ECE R129, limpias y revisadas.",
                    nl: "U hoeft geen zware autostoeltjes mee te sjouwen in het vliegtuig. Wij installeren schone, ECE R129 goedgekeurde stoeltjes vooraf in {hub}.",
                },
            },
        ],
        practicalAdvice: {
            fr: "Pour les transferts aéroport avec 7 passagers et 7 grandes valises, demandez notre option barres de toit ou réservez un transfert bagages dédié le premier jour jusqu'au Riad.",
            en: "For airport arrival with 7 passengers plus 7 large bags, request our roof-rack option or a small dedicated luggage transfer for check-in day at your riad.",
            es: "Para llegadas de 7 pasajeros con 7 maletas grandes, consulte nuestra opción de barras de techo o un traslado de maletas directo al Riad el primer día.",
            nl: "Reist u met 7 personen én 7 grote koffers vanaf de luchthaven? Vraag naar dakdragers of laat koffers rechtstreeks naar uw verblijf brengen.",
        },
        faqs: [
            {
                q: {
                    fr: "Faut-il un permis spécial pour conduire un 7 places au Maroc ?",
                    en: "Do I need a special driver's license for a 7-seater in Morocco?",
                    es: "¿Se necesita un permiso especial para conducir un 7 plazas en Marruecos?",
                    nl: "Heb ik een speciaal rijbewijs nodig voor een 7-persoons auto in Marokko?",
                },
                a: {
                    fr: "Non, un permis B standard (permis de conduire français, européen ou international) délivré depuis plus de 2 ans est amplement suffisant jusqu'à 9 places assises.",
                    en: "No, a standard category B driver's license (European, UK, US, or international) held for at least 2 years is valid for all passenger vehicles up to 9 seats.",
                    es: "No, el permiso de conducir estándar B (europeo o internacional) con más de 2 años de antigüedad es suficiente para vehículos de hasta 9 plazas.",
                    nl: "Nee, een standaard B-rijbewijs (Europees of internationaal) dat minimaal 2 jaar in bezit is, is geldig voor voertuigen tot 9 personen.",
                },
            },
        ],
        filterType: "7seats",
    },
    {
        id: "livraison-riad",
        slugs: {
            fr: "livraison-riad",
            en: "riad-delivery",
            es: "entrega-riad",
            nl: "riad-bezorging",
        },
        titles: {
            fr: "Location Voiture {hub} Livraison Riad | ZwinCar",
            en: "Car Rental {hub} Riad Delivery | ZwinCar",
            es: "Alquiler Coche {hub} Entrega en Riad | ZwinCar",
            nl: "Autoverhuur {hub} Riad Bezorging | ZwinCar",
        },
        metaDescriptions: {
            fr: "Faites-vous livrer votre voiture devant la porte de votre Riad ou hôtel à {hub}. Évitez le retour à l'aéroport et garez-vous dans les parkings gardés.",
            en: "Get your car delivered directly to your Riad entrance or hotel in {hub}. Skip the trip back to the airport and learn where to park securely in the Medina.",
            es: "Reciba su coche en la puerta de su Riad u hotel en {hub}. Evite desplazarse al aeropuerto y aparque con seguridad junto a la Medina.",
            nl: "Laat uw huurauto direct bezorgen bij uw riad of hotel in {hub}. Bespaar een rit naar de luchthaven en parkeer veilig nabij de medina.",
        },
        badge: {
            fr: "Remise des Clés au Riad",
            en: "Riad & Hotel Handover",
            es: "Entrega Directa en Riad",
            nl: "Sleuteloverdracht bij Riad",
        },
        headline: {
            fr: "Livraison de votre voiture au Riad à {hub}",
            en: "Car Delivery directly to your Riad in {hub}",
            es: "Entrega directa de coche en su Riad en {hub}",
            nl: "Bezorging van uw huurauto bij uw Riad in {hub}",
        },
        intro: {
            fr: "Beaucoup de voyageurs passent leurs 2 premiers jours à pied dans la médina de {hub} avant de partir explorer l'Atlas ou la côte. Plutôt que de payer un taxi pour retourner à l'aéroport louer une voiture, notre agent local vous livre le véhicule propre au point carrossable le plus proche de votre riad ou à la réception de votre hôtel.",
            en: "Many travelers spend their first 2 days exploring the pedestrian medina of {hub} on foot before hitting the road. Instead of paying for a taxi back to the airport to pick up a car, our local agent delivers your vehicle right to the nearest accessible gate of your riad or hotel lobby.",
            es: "Muchos viajeros disfrutan los primeros días a pie por la medina de {hub}. En lugar de tomar un taxi al aeropuerto, nuestro agente le entrega el coche en la puerta más cercana a su riad o en la recepción de su hotel.",
            nl: "Veel reizigers verkennen eerst de autovrije medina van {hub} te voet. In plaats van een taxi terug naar het vliegveld te nemen, bezorgt onze lokale agent de auto bij de dichtstbijzijnde toegangspoort van uw riad.",
        },
        analysisTitle: {
            fr: "Gestion du stationnement et livraison en Médina à {hub}",
            en: "Medina car delivery & secure overnight parking in {hub}",
            es: "Gestión de aparcamiento y entrega en la Medina en {hub}",
            nl: "Bezorging en veilig parkeren bij de medina in {hub}",
        },
        analysisPoints: [
            {
                title: {
                    fr: "Point de rendez-vous aux portes historiques (Bab)",
                    en: "Handover at historic city gates ('Bab')",
                    es: "Punto de encuentro en las puertas históricas ('Bab')",
                    nl: "Ontmoetingspunt bij historische stadspoorten ('Bab')",
                },
                desc: {
                    fr: "Les ruelles de médina étant piétonnes, notre agent convient avec vous par WhatsApp de la porte la plus proche (ex: Bab Doukkala, Riad Laarous, Bab Taghzout). Vous signez le contrat sur place en 5 minutes.",
                    en: "Since medina alleyways are strictly pedestrian, our agent coordinates via WhatsApp at the closest accessible gate (e.g. Bab Doukkala, Place Riad Laarous). Digital contract signed in 5 minutes.",
                    es: "Al ser peatonales las callejuelas de la medina, coordinamos por WhatsApp en la puerta accesible más cercana (ej. Bab Doukkala). Contrato firmado en 5 minutos.",
                    nl: "Omdat de medina autovrij is, spreken we via WhatsApp af bij de dichtstbijzijnde stadspoort (bijv. Bab Doukkala). Digitaal contract binnen 5 minuten getekend.",
                },
            },
            {
                title: {
                    fr: "Parkings gardés de nuit officiels (20 à 30 MAD/nuit)",
                    en: "Official guarded overnight parking (20 to 30 MAD/night)",
                    es: "Aparcamientos vigilados oficiales (20 a 30 MAD/noche)",
                    nl: "Officiële bewaakte nachtparkings (20 tot 30 MAD/nacht)",
                },
                desc: {
                    fr: "Chaque porte de médina dispose d'un parking gardé 24h/24 avec gardien officiel en gilet. Le tarif habituel est de 20 à 30 dirhams (~2-3 €) par nuit. Conservez toujours vos clés avec vous.",
                    en: "Every city gate has a 24/7 guarded parking lot managed by an official parking attendant. Standard fee is 20 to 30 MAD (~€2-€3) per night. Always keep your car keys with you.",
                    es: "Cada puerta de la medina cuenta con aparcamiento vigilado 24h. La tarifa oficial es de 20 a 30 dirhams (~2-3 €) por noche. Guarde siempre las llaves consigo.",
                    nl: "Elke stadspoort beschikt over een 24/7 bewaakte parkeerplaats met officiële parkeerwacht. Het tarief is ca. 20 tot 30 dirham (~€2-€3) per nacht. Neem altijd uw autosleutels zelf mee.",
                },
            },
        ],
        practicalAdvice: {
            fr: "Indiquez simplement le nom et l'adresse de votre Riad lors de la réservation en ligne. Notre conciergerie WhatsApp vous contacte 24h avant pour caler l'horaire précis de livraison.",
            en: "Simply enter your Riad name and address when booking online. Our WhatsApp concierge will reach out 24 hours prior to confirm the exact delivery hour and meeting spot.",
            es: "Indique el nombre y dirección de su Riad al reservar. Nuestro equipo de WhatsApp le contactará 24 horas antes para confirmar la hora exacta y el punto de encuentro.",
            nl: "Vul eenvoudig de naam en het adres van uw riad in bij de boeking. Onze WhatsApp conciërge neemt 24 uur van tevoren contact op om het exacte bezorgtijdstip af te stemmen.",
        },
        faqs: [
            {
                q: {
                    fr: "La livraison au Riad ou à l'hôtel entraîne-t-elle des frais cachés ?",
                    en: "Is there an extra fee for riad or hotel delivery?",
                    es: "¿Tiene coste adicional la entrega en el Riad o el hotel?",
                    nl: "Zijn er extra kosten voor bezorging bij de riad of het hotel?",
                },
                a: {
                    fr: "Non, la livraison dans le périmètre urbain de {hub} est offerte ou proposée à tarif fixe transparent (affiché directement sur votre devis avant validation).",
                    en: "No, delivery within {hub} urban boundaries is either included or clearly displayed upfront with zero hidden charges at delivery.",
                    es: "No, la entrega dentro del perímetro urbano de {hub} está incluida o especificada de forma transparente antes de confirmar.",
                    nl: "Nee, bezorging binnen de stadsgrenzen van {hub} is inbegrepen of transparant vermeld zonder verrassingen achteraf.",
                },
            },
        ],
        filterType: "all",
    },
];

export function getPurchaseIntent(idOrSlug: string): PurchaseIntent | undefined {
    return PURCHASE_INTENTS.find(
        (intent) =>
            intent.id === idOrSlug ||
            intent.slugs.fr === idOrSlug ||
            intent.slugs.en === idOrSlug ||
            intent.slugs.es === idOrSlug ||
            intent.slugs.nl === idOrSlug
    );
}

type IntentLocale = "fr" | "en" | "es" | "nl";

const zeroExcess = UPSELLS.find((u) => u.id === "franchise-zero")!;
const cheapest = VEHICLE_FLEET.reduce((a, b) => (b.dailyPriceEur < a.dailyPriceEur ? b : a));

/** Chiffres officiels injectés dans les textes d'intention (même source que les devis). */
export const NO_DEPOSIT_FIGURES = {
    zeroEur: zeroExcess.priceEur,
    zeroMad: zeroExcess.priceMad,
    depositEur: DEFAULT_STANDARD_DEPOSIT_EUR,
    depositMad: DEFAULT_STANDARD_DEPOSIT_EUR * MAD_PER_EUR,
    fromEur: cheapest.dailyPriceEur,
    fromMad: cheapest.dailyPriceMad,
    fromZeroEur: cheapest.dailyPriceEur + zeroExcess.priceEur,
    cheapestName: cheapest.name,
};

function formatNumber(n: number, locale: IntentLocale): string {
    return n.toLocaleString(locale === "en" ? "en-GB" : locale === "nl" ? "nl-NL" : locale === "es" ? "es-ES" : "fr-FR").replace(/\u202f|\u00a0/g, " ");
}

/** Remplace {hub} et les chiffres officiels dans un texte d'intention. */
export function fillIntentText(text: string, hubName: string, locale: IntentLocale = "fr"): string {
    return text
        .replace(/\{hub\}/g, hubName)
        .replace(/\{(zeroEur|zeroMad|depositEur|depositMad|fromEur|fromMad|fromZeroEur)\}/g, (_, k: keyof typeof NO_DEPOSIT_FIGURES) =>
            formatNumber(NO_DEPOSIT_FIGURES[k] as number, locale)
        );
}

/** Villes servies uniquement par des partenaires : nos conditions (caution 0 €) ne s'y appliquent pas. */
export function isPartnerOnlyHub(hubSlug: string): boolean {
    return DEFAULT_HUB_DISTRIBUTION[hubSlug] === "affiliate";
}

type IntentCopy = Pick<PurchaseIntent, "titles" | "metaDescriptions" | "headline" | "intro" | "faqs">;

/**
 * Pages « sans caution » des villes en affiliation : même URL (elles ramènent déjà des clics),
 * mais un texte honnête : les conditions de caution sont celles du partenaire, à vérifier avant de payer.
 */
const PARTNER_NO_DEPOSIT: IntentCopy = {
    titles: {
        fr: "Location Voiture {hub} Sans Caution ? Nos Conseils",
        en: "Car Rental {hub} No Deposit: What to Check First",
        es: "Alquiler Coche {hub} Sin Fianza: Qué Comprobar",
        nl: "Auto Huren {hub} Zonder Borg: Wat Te Controleren",
    },
    metaDescriptions: {
        fr: "À {hub}, ZwinCar passe par des loueurs partenaires : la caution dépend du partenaire. Les questions à poser avant de payer, et nos villes à 0 € de caution.",
        en: "In {hub}, ZwinCar works through partner agencies, so the deposit depends on the partner. What to ask before paying, and our cities with a €0 deposit.",
        es: "En {hub}, ZwinCar trabaja con agencias asociadas: la fianza depende del socio. Qué preguntar antes de pagar y nuestras ciudades con fianza de 0 €.",
        nl: "In {hub} werkt ZwinCar met partnerverhuurders: de borg hangt af van de partner. Wat u vóór betaling vraagt, en onze steden met € 0 borg.",
    },
    headline: {
        fr: "Location voiture à {hub} sans caution : ce qu'il faut vérifier",
        en: "Car rental in {hub} with no deposit: what to check first",
        es: "Alquiler de coche en {hub} sin fianza: qué comprobar antes",
        nl: "Auto huren in {hub} zonder borg: wat u eerst controleert",
    },
    intro: {
        fr: "À {hub}, ZwinCar n'a pas encore d'agence en direct : la location passe par des loueurs partenaires, et la caution dépend de leurs conditions. Avant de payer, demandez par écrit le montant de la caution, s'il s'agit d'une empreinte de carte de crédit, d'un dépôt en espèces ou d'un chèque. La caution à 0 € avec la Franchise Zéro ({zeroEur} €/jour) est garantie dans nos 7 villes en direct : Marrakech, Agadir, Casablanca, Tanger, Fès, Rabat et Ouarzazate.",
        en: "ZwinCar has no direct agency in {hub} yet: rentals go through partner agencies, and the deposit depends on their terms. Before paying, ask in writing for the deposit amount and whether it is a credit-card hold, a cash deposit or a cheque. The €0 deposit with Zero Excess (€{zeroEur}/day) is guaranteed in our 7 direct cities: Marrakech, Agadir, Casablanca, Tangier, Fès, Rabat and Ouarzazate.",
        es: "ZwinCar aún no tiene agencia propia en {hub}: el alquiler pasa por agencias asociadas y la fianza depende de sus condiciones. Antes de pagar, pida por escrito el importe de la fianza y si es una retención en tarjeta de crédito, un depósito en efectivo o un cheque. La fianza de 0 € con la Franquicia Cero ({zeroEur} €/día) está garantizada en nuestras 7 ciudades directas: Marrakech, Agadir, Casablanca, Tánger, Fez, Rabat y Ouarzazate.",
        nl: "ZwinCar heeft in {hub} nog geen eigen vestiging: u huurt via partnerverhuurders, en de borg hangt af van hun voorwaarden. Vraag vóór betaling schriftelijk naar het borgbedrag en of het een creditcardblokkade, een contante borg of een cheque is. De borg van € 0 met Nul Eigen Risico (€ {zeroEur}/dag) is gegarandeerd in onze 7 eigen steden: Marrakech, Agadir, Casablanca, Tanger, Fès, Rabat en Ouarzazate.",
    },
    faqs: [
        {
            q: {
                fr: "Peut-on louer une voiture à {hub} sans caution ?",
                en: "Can I rent a car in {hub} with no deposit?",
                es: "¿Se puede alquilar un coche en {hub} sin fianza?",
                nl: "Kan ik in {hub} een auto huren zonder borg?",
            },
            a: {
                fr: "Cela dépend du loueur partenaire. À {hub}, ZwinCar ne fixe pas lui-même la caution : demandez-en le montant et la forme par écrit avant de payer. La caution à 0 € est garantie dans nos 7 villes en direct.",
                en: "It depends on the partner agency. In {hub}, ZwinCar does not set the deposit itself: ask for its amount and form in writing before paying. The €0 deposit is guaranteed in our 7 direct cities.",
                es: "Depende de la agencia asociada. En {hub}, ZwinCar no fija la fianza: pida su importe y forma por escrito antes de pagar. La fianza de 0 € está garantizada en nuestras 7 ciudades directas.",
                nl: "Dat hangt af van de partnerverhuurder. In {hub} bepaalt ZwinCar de borg niet zelf: vraag het bedrag en de vorm schriftelijk op vóór betaling. De borg van € 0 is gegarandeerd in onze 7 eigen steden.",
            },
        },
        {
            q: {
                fr: "Que demander à un loueur qui annonce « sans caution » ?",
                en: "What should I ask an agency advertising 'no deposit'?",
                es: "¿Qué preguntar a una agencia que anuncia «sin fianza»?",
                nl: "Wat vraag ik aan een verhuurder die 'zonder borg' adverteert?",
            },
            a: {
                fr: "Trois choses, par écrit : le montant exact de la caution (0 DH ?), s'il y a une empreinte de carte, un dépôt en espèces ou un chèque à laisser, et ce que l'assurance exclut (pneus, vitres, bas de caisse, pistes).",
                en: "Three things, in writing: the exact deposit amount (0 MAD?), whether a card hold, cash deposit or cheque is required, and what the insurance excludes (tyres, glass, underbody, dirt tracks).",
                es: "Tres cosas, por escrito: el importe exacto de la fianza (¿0 MAD?), si hay retención en tarjeta, depósito en efectivo o cheque, y qué excluye el seguro (neumáticos, cristales, bajos, pistas).",
                nl: "Drie dingen, schriftelijk: het exacte borgbedrag (0 MAD?), of er een kaartblokkade, contante borg of cheque nodig is, en wat de verzekering uitsluit (banden, ruiten, onderkant, onverharde wegen).",
            },
        },
    ],
};

/** Texte effectif d'une page d'intention pour un hub (variante honnête pour les villes partenaires). */
export function intentCopyForHub(intent: PurchaseIntent, hubSlug: string): IntentCopy {
    if (intent.id === "sans-caution" && isPartnerOnlyHub(hubSlug)) return PARTNER_NO_DEPOSIT;
    return intent;
}

/** URL de la page nationale « Maroc sans caution » par langue. */
export const NATIONAL_NO_DEPOSIT_PATHS: Record<IntentLocale, string> = {
    fr: "/location-voiture-maroc-sans-caution",
    en: "/en/car-rental-morocco-no-deposit",
    es: "/es/alquiler-coche-marruecos-sin-fianza",
    nl: "/nl/auto-huren-marokko-zonder-borg",
};
