"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
    Users,
    Briefcase,
    Fuel,
    Cog,
    ShieldCheck,
    CheckCircle2,
    Calendar,
    MessageCircle,
    ArrowRight,
    X,
    Lock,
    ExternalLink,
    Zap,
} from "lucide-react";
import { VEHICLE_FLEET, VehicleModel, UPSELL_OPTIONS, MOROCCAN_HUBS, CityHub } from "@/lib/morocco-data";
import { DEFAULT_HUB_DISTRIBUTION, DEFAULT_VEHICLE_STOCK, isHubInAffiliateFallback } from "@/lib/affiliate";
import UpsellSelector from "@/components/UpsellSelector";
import { BookingCheckoutModal } from "@/components/BookingCheckoutModal";
import { AffiliateExitDrawer } from "@/components/AffiliateExitDrawer";

import { Locale, getTranslation } from "@/lib/i18n";
import { usePathname } from "next/navigation";
import { trackFunnelStep } from "@/lib/gtm";

interface VehicleCatalogProps {
    days?: number;
    pickupCity?: string;
    locale?: Locale;
}

export default function VehicleCatalog({
    days: propDays,
    pickupCity: propPickupCity,
    locale: propLocale,
}: VehicleCatalogProps) {
    const isNational = !propPickupCity;
    const pickupCity = propPickupCity || "Marrakech";
    const pathname = usePathname() || "";
    let activeLocale: Locale = propLocale || "fr";
    if (!propLocale) {
        if (pathname.startsWith("/en")) activeLocale = "en";
        else if (pathname.startsWith("/es")) activeLocale = "es";
        else if (pathname.startsWith("/nl")) activeLocale = "nl";
    }

    const t = getTranslation(activeLocale);
    const [selectedCategory, setSelectedCategory] = useState<string>("all");
    const [currency, setCurrency] = useState<"EUR" | "MAD" | "GBP" | "USD">("EUR");
    const [selectedVehicle, setSelectedVehicle] = useState<VehicleModel | null>(null);
    const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
    const [isAffiliateDrawerOpen, setIsAffiliateDrawerOpen] = useState(false);
    const [selectedUpsells, setSelectedUpsells] = useState<string[]>([
        "franchise-zero",
        "conducteur-additionnel",
    ]);

    // Hub resolution & distribution mode
    const currentHub: CityHub = MOROCCAN_HUBS.find((h) =>
        pickupCity.toLowerCase().includes(h.slug) ||
        h.name.toLowerCase().includes(pickupCity.toLowerCase())
    ) || MOROCCAN_HUBS[0];

    const hubMode = DEFAULT_HUB_DISTRIBUTION[currentHub.slug] || "direct";

    // Filter vehicles
    const filteredVehicles = VEHICLE_FLEET.filter((v) => {
        if (selectedCategory === "all") return true;
        if (selectedCategory === "auto") return v.transmission === "Automatique";
        if (selectedCategory === "suv") return v.category === "SUV & 4x4";
        if (selectedCategory === "citadine") return v.category === "Citadine" || v.category === "Compacte";
        if (selectedCategory === "family") return v.category === "Familiale & 7 Places";
        return true;
    });

    // Currency formatting
    const formatPrice = (eur: number, mad: number) => {
        switch (currency) {
            case "MAD":
                return `${mad} DH`;
            case "GBP":
                return `£${Math.round(eur * 0.85)}`;
            case "USD":
                return `$${Math.round(eur * 1.08)}`;
            case "EUR":
            default:
                return `${eur} €`;
        }
    };

    const handleSelectVehicle = (v: VehicleModel) => {
        const isAff = hubMode === "affiliate" || DEFAULT_VEHICLE_STOCK[v.id] === false;
        trackFunnelStep(isAff ? "open_affiliate_drawer" : "open_booking_modal", {
            hub: currentHub.slug,
            vehicleId: v.id,
            vehicleName: v.name,
            valueEur: v.dailyPriceEur,
            locale: activeLocale,
        });
        setSelectedVehicle(v);
        if (isAff) {
            setIsAffiliateDrawerOpen(true);
        } else {
            setIsBookingModalOpen(true);
        }
    };

    const handleToggleUpsell = (id: string) => {
        setSelectedUpsells((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    // Dates calculation: defaults to realistic 3-day short trip, hydrates from URL params on client
    const today = new Date();
    const defaultPickupObj = new Date(today);
    defaultPickupObj.setDate(today.getDate() + 2);
    const defaultReturnObj = new Date(today);
    defaultReturnObj.setDate(today.getDate() + 5);

    const [pickupDate, setPickupDate] = useState(defaultPickupObj.toISOString().split("T")[0]);
    const [returnDate, setReturnDate] = useState(defaultReturnObj.toISOString().split("T")[0]);
    const [pickupTime, setPickupTime] = useState("11:00");
    const [returnTime, setReturnTime] = useState("11:00");

    useEffect(() => {
        if (typeof window !== "undefined") {
            const params = new URLSearchParams(window.location.search);
            const p = params.get("pickupDate");
            const r = params.get("returnDate");
            const pt = params.get("pickupTime");
            const rt = params.get("returnTime");
            if (p) setPickupDate(p);
            if (r) setReturnDate(r);
            if (pt && /^([01]\d|2[0-3]):[0-5]\d$/.test(pt)) setPickupTime(pt);
            if (rt && /^([01]\d|2[0-3]):[0-5]\d$/.test(rt)) setReturnTime(rt);
        }
    }, []);

    let days = propDays;
    if (!days) {
        const d1 = new Date(pickupDate);
        const d2 = new Date(returnDate);
        const diffTime = Math.abs(d2.getTime() - d1.getTime());
        days = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    }

    // Split upsell accounting for modal
    let platformUpsellsEur = 0;
    let vendorUpsellsEur = 0;

    selectedUpsells.forEach((upsellId) => {
        const item = UPSELL_OPTIONS.find((u) => u.id === upsellId);
        if (!item) return;
        const costEur = item.type === "per_day" ? item.priceEur * days : item.priceEur;
        if (item.provider === "platform") {
            platformUpsellsEur += costEur;
        } else {
            vendorUpsellsEur += costEur;
        }
    });

    const platformUpsellsMad = platformUpsellsEur * 11;
    const vendorUpsellsMad = vendorUpsellsEur * 11;

    return (
        <section id="vehicle-catalog" className="py-16 bg-[#FAF7F2]">
            <div className="container mx-auto px-4 max-w-6xl">
                {/* Header & Controls Bar */}
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 pb-6 border-b border-[#E7DFD5]">
                    <div>
                        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C9572C] mb-2">
                            <ShieldCheck size={14} />
                            {activeLocale === "en"
                                ? "Real Fleet • Guaranteed Category"
                                : activeLocale === "es"
                                ? "Flota Real • Categoría Garantizada"
                                : activeLocale === "nl"
                                ? "Echte Vloot • Gegarandeerde Categorie"
                                : "Flotte Réelle • Catégorie Garantie"}
                        </div>
                        <h2 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                            {isNational ? (
                                activeLocale === "en"
                                    ? "Our Vehicle Fleet in Morocco"
                                    : activeLocale === "es"
                                    ? "Nuestra Flota de Vehículos en Marruecos"
                                    : activeLocale === "nl"
                                    ? "Onze Vloot Huurauto's in Marokko"
                                    : "Notre Flotte de Véhicules au Maroc"
                            ) : (
                                activeLocale === "en"
                                    ? `Vehicles available in ${pickupCity}`
                                    : activeLocale === "es"
                                    ? `Vehículos disponibles en ${pickupCity}`
                                    : activeLocale === "nl"
                                    ? `Beschikbare auto's in ${pickupCity}`
                                    : `Véhicules disponibles à ${pickupCity}`
                            )}
                        </h2>
                        <p className="text-sm text-slate-600 mt-1">
                            {!isNational && hubMode === "affiliate"
                                ? activeLocale === "en"
                                    ? "Booked models (or a same-category equivalent), climate-serviced and available at the airport via verified local partners."
                                    : activeLocale === "es"
                                    ? "Modelo reservado (o equivalente de la misma categoría), revisado para el clima local y disponibles en el aeropuerto con socios locales verificados."
                                    : activeLocale === "nl"
                                    ? "Geboekt model (of gelijkwaardig in dezelfde categorie), gecontroleerd voor lokaal klimaat en beschikbaar op de luchthaven via geverifieerde partners."
                                    : "Modèle réservé (ou équivalent de même catégorie), révisé pour le climat local et disponibles à l'aéroport via nos partenaires vérifiés."
                                : activeLocale === "en"
                                ? "Booked models (or a same-category equivalent), climate-serviced and delivered without wait at the airport (or riad in direct cities)."
                                : activeLocale === "es"
                                ? "Modelo reservado (o equivalente de la misma categoría), revisado para el clima local y entregados sin esperas en el aeropuerto (o riad en ciudades directas)."
                                : activeLocale === "nl"
                                ? "Geboekt model (of gelijkwaardig in dezelfde categorie), gecontroleerd voor lokaal klimaat en zonder wachttijd geleverd op de luchthaven (of riad in directe steden)."
                                : "Modèle réservé (ou équivalent de même catégorie), révisé pour le climat local et livrés sans attente à l'aéroport (ou au riad dans nos villes directes)."}
                        </p>
                    </div>

                    {/* Filter Pills & Currency Switch */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 w-full">
                        {/* Categories Horizontal Scroll on Mobile */}
                        <div className="flex items-center overflow-x-auto no-scrollbar py-1 -mx-4 px-4 sm:mx-0 sm:px-0">
                            <div className="inline-flex items-center gap-1 rounded-full bg-white p-1 border border-[#E7DFD5] shadow-xs text-xs shrink-0">
                                {[
                                    { id: "all", label: t.catalog.all },
                                    { id: "auto", label: t.catalog.automatic },
                                    { id: "suv", label: "SUV & 4x4" },
                                    {
                                        id: "citadine",
                                        label:
                                            activeLocale === "en"
                                                ? "City Cars"
                                                : activeLocale === "es"
                                                ? "Urbanos"
                                                : activeLocale === "nl"
                                                ? "Stadsauto's"
                                                : "Citadines",
                                    },
                                    {
                                        id: "family",
                                        label:
                                            activeLocale === "en"
                                                ? "7-Seaters"
                                                : activeLocale === "es"
                                                ? "7 Plazas"
                                                : activeLocale === "nl"
                                                ? "7 Zitplaatsen"
                                                : "7 Places",
                                    },
                                ].map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setSelectedCategory(tab.id)}
                                        className={`whitespace-nowrap px-3.5 py-1.5 rounded-full font-medium transition cursor-pointer text-xs shrink-0 ${
                                            selectedCategory === tab.id
                                                ? "bg-slate-900 text-white font-semibold shadow-xs"
                                                : "text-slate-600 hover:text-slate-900"
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Currency selector - Fully responsive, cleanly padded */}
                        <div className="flex items-center self-start sm:self-auto shrink-0">
                            <div className="inline-flex items-center gap-0.5 rounded-full bg-white p-1 border border-[#E7DFD5] shadow-xs text-xs font-semibold text-slate-700">
                                {([ "EUR", "MAD", "GBP", "USD" ] as const).map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        onClick={() => setCurrency(c)}
                                        className={`px-3 py-1 rounded-full cursor-pointer transition text-[11px] font-bold ${
                                            currency === c
                                                ? "bg-[#C9572C] text-white shadow-2xs"
                                                : "text-slate-600 hover:text-slate-900"
                                        }`}
                                    >
                                        {c === "MAD" ? "DH" : c}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Vehicles Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredVehicles.map((vehicle) => {
                        const totalEst = vehicle.dailyPriceEur * days;
                        const isAffiliate = isHubInAffiliateFallback(currentHub.slug) || DEFAULT_VEHICLE_STOCK[vehicle.id] === false;
                        const vehicleLocalUrl = `/${activeLocale === "fr" ? "maroc" : activeLocale}/${currentHub.slug}/${vehicle.id}`;

                        const categoryLabel = vehicle.category;
                        const depositBadge = activeLocale === "en"
                            ? "Deposit €300 or €0 (Zero Excess)"
                            : activeLocale === "es"
                            ? "Fianza 300€ o 0€ (Sin Franquicia)"
                            : activeLocale === "nl"
                            ? "Borg €300 of €0 (Geen Eigen Risico)"
                            : "Caution 300€ ou 0€ (Franchise Zéro)";

                        const seatsLabel = `${vehicle.seats} ${activeLocale === "en" ? "seats" : activeLocale === "es" ? "pl." : activeLocale === "nl" ? "zitpl." : "pl."}`;
                        const transLabel = vehicle.transmission === "Automatique" ? "Auto." : (activeLocale === "en" ? "Manual" : activeLocale === "es" ? "Man." : activeLocale === "nl" ? "Hand." : "Manu.");
                        const fuelLabel = vehicle.fuel === "Diesel" ? "Diesel" : (activeLocale === "en" ? "Petrol" : activeLocale === "es" ? "Gasolina" : activeLocale === "nl" ? "Benzine" : "Essence");
                        const highlightText = (activeLocale !== "fr" && vehicle.highlightEn) ? vehicle.highlightEn : vehicle.highlight;
                        const equivalentCategoryText = activeLocale === "en"
                            ? vehicle.equivalentCategoryEn
                            : activeLocale === "es"
                            ? vehicle.equivalentCategoryEs
                            : activeLocale === "nl"
                            ? vehicle.equivalentCategoryNl
                            : vehicle.equivalentCategoryFr;

                        return (
                            <div
                                key={vehicle.id}
                                className="group rounded-3xl bg-white border border-[#E7DFD5] hover:border-slate-400 p-5 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
                            >
                                <div>
                                    {/* Top badges */}
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-800">
                                            {categoryLabel}
                                        </span>
                                        {isAffiliate ? (
                                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800">
                                                {t.catalog.verifiedPartner}
                                            </span>
                                        ) : (
                                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E7DFD5] text-slate-700">
                                                {depositBadge}
                                            </span>
                                        )}
                                    </div>

                                    {/* Vehicle Image */}
                                    <Link
                                        href={vehicleLocalUrl}
                                        aria-label={`${vehicle.name} - ${currentHub.name}`}
                                        className="block relative w-full h-44 sm:h-48 rounded-2xl overflow-hidden bg-slate-50 mb-4 cursor-pointer"
                                    >
                                        <img
                                            src={vehicle.image}
                                            alt={vehicle.name}
                                            width={800}
                                            height={500}
                                            loading="lazy"
                                            decoding="async"
                                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                                        />
                                        <div className="absolute bottom-2 left-2 bg-[#12161E]/80 backdrop-blur-xs text-white text-[10px] font-semibold px-2 py-0.5 rounded-md">
                                            {transLabel}
                                        </div>
                                    </Link>

                                    {/* Title & Category Equivalent Notice */}
                                    <Link href={vehicleLocalUrl} aria-label={`${vehicle.name} - ${currentHub.name}`}>
                                        <h3 className="text-lg font-black text-slate-900 tracking-tight group-hover:text-[#C9572C] transition-colors">
                                            {vehicle.name}
                                        </h3>
                                    </Link>
                                    <p className="text-[11px] font-medium text-slate-500 mt-0.5 line-clamp-1">
                                        {equivalentCategoryText}
                                    </p>
                                    <div className="mt-1.5 flex items-center gap-1.5">
                                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full">
                                            <CheckCircle2 size={11} className="text-emerald-600 shrink-0" />
                                            <span>{t.catalog.freeUpgradeGuaranteed}</span>
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-2 line-clamp-2">
                                        {highlightText}
                                    </p>

                                    {/* Specs Pills */}
                                    <div className="grid grid-cols-4 gap-2 my-3 py-2.5 border-y border-slate-100 text-xs text-slate-600">
                                        <div className="flex flex-col items-center">
                                            <Users size={14} className="text-slate-400 mb-1" />
                                            <span className="font-semibold">{seatsLabel}</span>
                                        </div>
                                        <div className="flex flex-col items-center">
                                            <Briefcase size={14} className="text-slate-400 mb-1" />
                                            <span className="font-semibold">{vehicle.luggage} {t.catalog.luggage}</span>
                                        </div>
                                        <div className="flex flex-col items-center">
                                            <Cog size={14} className="text-slate-400 mb-1" />
                                            <span className="font-semibold">{transLabel}</span>
                                        </div>
                                        <div className="flex flex-col items-center">
                                            <Fuel size={14} className="text-slate-400 mb-1" />
                                            <span className="font-semibold">{fuelLabel}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Dual Price Display & Action Buttons */}
                                <div>
                                    {/* Clean, Non-Slop Pricing Block */}
                                    <div className="py-2.5 px-3 bg-[#FAF7F2] border border-[#ECE5D9] rounded-2xl mb-3 flex items-center justify-between">
                                        <div>
                                            <div className="flex flex-wrap items-baseline gap-1.5">
                                                <span className="text-2xl font-black text-slate-900 tracking-tight whitespace-nowrap">
                                                    {formatPrice(vehicle.dailyPriceEur, vehicle.dailyPriceMad)}
                                                </span>
                                                <span className="text-xs text-slate-500 font-medium">/ {t.bookingWidget.perDay}</span>
                                            </div>
                                            <div className="text-[11px] text-slate-500 font-medium mt-0.5 flex items-center gap-1">
                                                <span>{days}{activeLocale === "en" ? "d" : activeLocale === "es" ? "d" : activeLocale === "nl" ? "d" : "j"} : ~{formatPrice(totalEst, totalEst * 11)}</span>
                                                <span className="text-slate-300">•</span>
                                                <span className="text-emerald-700 font-semibold">
                                                    {isAffiliate
                                                        ? (activeLocale === "en"
                                                            ? "Airport pickup included"
                                                            : activeLocale === "es"
                                                            ? "Recogida en aeropuerto incluida"
                                                            : activeLocale === "nl"
                                                            ? "Luchthaven pickup inbegrepen"
                                                            : "Prise en charge aéroport incluse")
                                                        : t.catalog.freeDeliveryIncluded}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="text-right pl-2 border-l border-slate-200/60">
                                            <span className="text-[9px] uppercase font-bold tracking-wider text-slate-400 block">
                                                {isAffiliate
                                                    ? (activeLocale === "en" ? "Network Rate" : activeLocale === "es" ? "Tarifa Red" : activeLocale === "nl" ? "Netwerktarief" : "Tarif Réseau")
                                                    : (activeLocale === "en" ? "20% Deposit" : activeLocale === "es" ? "Anticipo 20%" : activeLocale === "nl" ? "20% Aanbetaling" : "Acompte 20%")}
                                            </span>
                                            <span className="text-sm font-black text-[#C9572C] font-mono">
                                                {isAffiliate
                                                    ? formatPrice(totalEst, totalEst * 11)
                                                    : formatPrice(Math.round(totalEst * 0.2), Math.round(totalEst * 0.2 * 11))}
                                            </span>
                                        </div>
                                    </div>

                                    {/* 2 Action Buttons: Direct Booking / Affiliate + Full SEO Product Page */}
                                    <div className="grid grid-cols-2 gap-2.5 items-center">
                                        {isAffiliate ? (
                                            <button
                                                type="button"
                                                onClick={() => handleSelectVehicle(vehicle)}
                                                className="h-11 px-3 rounded-2xl bg-slate-900 hover:bg-[#C9572C] text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-[0.98] whitespace-nowrap"
                                            >
                                                <ExternalLink size={14} className="shrink-0" />
                                                <span className="truncate">{t.catalog.checkAvailability}</span>
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => handleSelectVehicle(vehicle)}
                                                className="h-11 px-3 rounded-2xl bg-[#C9572C] hover:bg-[#B24922] text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-[0.98] whitespace-nowrap"
                                            >
                                                <Zap size={14} className="shrink-0" />
                                                <span className="truncate">{t.catalog.bookCar}</span>
                                            </button>
                                        )}

                                        <Link
                                            href={vehicleLocalUrl}
                                            aria-label={`${t.catalog.viewDetails} : ${vehicle.name}`}
                                            className="h-11 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
                                        >
                                            <span className="truncate">{t.catalog.viewDetails}</span>
                                            <ArrowRight size={14} className="shrink-0" />
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Modal de Réservation Instantanée avec Checkout Direct */}
            {isBookingModalOpen && selectedVehicle && (
                <BookingCheckoutModal
                    isOpen={isBookingModalOpen}
                    onClose={() => setIsBookingModalOpen(false)}
                    vehicle={selectedVehicle}
                    pickupHubSlug={currentHub.slug}
                    pickupDate={pickupDate}
                    returnDate={returnDate}
                    pickupTime={pickupTime}
                    returnTime={returnTime}
                    days={days}
                    selectedUpsells={selectedUpsells}
                    vendorUpsellsEur={vendorUpsellsEur}
                    vendorUpsellsMad={vendorUpsellsMad}
                    platformUpsellsEur={platformUpsellsEur}
                    platformUpsellsMad={platformUpsellsMad}
                    depositAcompteEur={Math.round((selectedVehicle.dailyPriceEur * days + vendorUpsellsEur) * 0.2) + platformUpsellsEur}
                    depositAcompteMad={(Math.round((selectedVehicle.dailyPriceEur * days + vendorUpsellsEur) * 0.2) + platformUpsellsEur) * 11}
                    balanceOnSiteEur={selectedVehicle.dailyPriceEur * days + vendorUpsellsEur - Math.round((selectedVehicle.dailyPriceEur * days + vendorUpsellsEur) * 0.2)}
                    balanceOnSiteMad={(selectedVehicle.dailyPriceEur * days + vendorUpsellsEur - Math.round((selectedVehicle.dailyPriceEur * days + vendorUpsellsEur) * 0.2)) * 11}
                    currency={currency === "MAD" ? "MAD" : "EUR"}
                    locale={activeLocale}
                />
            )}

            {/* Drawer de redirection Affiliation Partenaire (Fallback Haute Saison / Hors Stock) */}
            {isAffiliateDrawerOpen && selectedVehicle && (
                <AffiliateExitDrawer
                    isOpen={isAffiliateDrawerOpen}
                    onClose={() => setIsAffiliateDrawerOpen(false)}
                    vehicle={selectedVehicle}
                    hub={currentHub}
                    pickupDate={pickupDate}
                    returnDate={returnDate}
                    locale={activeLocale}
                />
            )}
        </section>
    );
}
