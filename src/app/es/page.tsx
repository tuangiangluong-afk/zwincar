import type { Metadata } from "next";
import HomePage from "@/components/HomePage";

export const revalidate = 604800; // 7 days ISR cache

export const metadata: Metadata = {
    title: "Alquiler Coche Marruecos Sin Fianza en Tarjeta • ZwinCar",
    description: "Alquile un coche en Marruecos sin bloqueo de fianza en tarjeta. Entrega directa en Marrakech, Casablanca, Agadir y Tánger. Modelo reservado o equivalente de la misma categoría.",
    alternates: {
        canonical: "https://zwincar.com/es",
        languages: {
            fr: "https://zwincar.com",
            "fr-FR": "https://zwincar.com",
            en: "https://zwincar.com/en",
            "en-US": "https://zwincar.com/en",
            "en-GB": "https://zwincar.com/en",
            es: "https://zwincar.com/es",
            "es-ES": "https://zwincar.com/es",
            nl: "https://zwincar.com/nl",
            "nl-NL": "https://zwincar.com/nl",
            "x-default": "https://zwincar.com/en",
        },
    },
};

export default function SpanishHomePage() {
    return <HomePage locale="es" />;
}
