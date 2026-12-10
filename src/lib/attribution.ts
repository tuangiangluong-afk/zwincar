export interface BookingAttribution {
    source: string;
    referrer?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    landingPage?: string;
}

const STORAGE_KEY = "zwincar_attribution";

/**
 * Classifie l'origine d'une session à partir du referrer et de utm_source.
 */
export function classifySource(referrer?: string, utmSource?: string): string {
    const utm = (utmSource || "").trim().toLowerCase();
    const ref = (referrer || "").trim().toLowerCase();
    const combined = `${utm} ${ref}`;

    if (combined.includes("chatgpt.com") || combined.includes("chat.openai.com") || utm === "chatgpt") {
        return "ChatGPT";
    }
    if (combined.includes("perplexity.ai") || utm === "perplexity") {
        return "Perplexity";
    }
    if (combined.includes("claude.ai") || utm === "claude") {
        return "Claude";
    }
    if (combined.includes("gemini.google.com") || combined.includes("bard.google.com") || utm === "gemini") {
        return "Gemini";
    }
    if (combined.includes("copilot.microsoft.com") || utm === "copilot") {
        return "Copilot";
    }
    if (utm) return utmSource!.trim().slice(0, 60);

    if (!ref) return "Direct";
    try {
        const host = new URL(referrer!).hostname.replace(/^www\./, "").toLowerCase();
        if (host.includes("zwincar.com")) return "Direct";
        if (host === "google" || host.startsWith("google.") || host.includes(".google.")) return "Google";
        if (host.includes("bing.com")) return "Bing";
        if (host.includes("instagram.com") || host.includes("facebook.com") || host.includes("fb.com")) {
            return "Meta (FB/IG)";
        }
        if (host.includes("tiktok.com")) return "TikTok";
        if (host.includes("youtube.com") || host === "youtu.be") return "YouTube";
        return host.slice(0, 60) || "Direct";
    } catch {
        return "Direct";
    }
}

/**
 * Capture la source d'entrée (first-touch) sur le navigateur client.
 */
export function captureAttribution(): void {
    if (typeof window === "undefined") return;
    try {
        const params = new URLSearchParams(window.location.search);
        const utmSource = params.get("utm_source")?.trim() || undefined;
        const utmMedium = params.get("utm_medium")?.trim() || undefined;
        const utmCampaign = params.get("utm_campaign")?.trim() || undefined;
        const rawRef = document.referrer?.trim() || "";
        const isInternalRef = rawRef.toLowerCase().includes("zwincar.com") || rawRef.includes("localhost");
        const referrer = rawRef && !isInternalRef ? rawRef.slice(0, 300) : undefined;
        const landingPage = `${window.location.pathname}${window.location.search}`.slice(0, 200);

        const existingRaw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
        const existing: BookingAttribution | null = existingRaw ? JSON.parse(existingRaw) : null;

        // Ne remplace un premier touch que si on reçoit un nouveau UTM explicite ou si rien n'était stocké
        if (existing && !utmSource && !(existing.source === "Direct" && referrer)) {
            return;
        }

        const data: BookingAttribution = {
            source: classifySource(referrer ?? existing?.referrer, utmSource ?? existing?.utmSource),
            referrer: referrer ?? existing?.referrer,
            utmSource: utmSource ?? existing?.utmSource,
            utmMedium: utmMedium ?? existing?.utmMedium,
            utmCampaign: utmCampaign ?? existing?.utmCampaign,
            landingPage: existing?.landingPage || landingPage,
        };

        const serialized = JSON.stringify(data);
        localStorage.setItem(STORAGE_KEY, serialized);
        sessionStorage.setItem(STORAGE_KEY, serialized);
    } catch {
        // storage bloqué
    }
}

/**
 * Lit l'attribution enregistrée pour l'attacher à la création de réservation.
 */
export function getAttribution(): BookingAttribution | undefined {
    if (typeof window === "undefined") return undefined;
    try {
        const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw) as BookingAttribution;
        return {
            source: classifySource(document.referrer),
            landingPage: `${window.location.pathname}${window.location.search}`.slice(0, 200),
        };
    } catch {
        return undefined;
    }
}
