import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAdminFromToken } from "@/lib/admin-auth.ts";
import { sendWhatsAppDirectText } from "@/lib/whatsapp.ts";
import { recordWhatsAppMessagePersistent } from "@/lib/whatsapp-chat-store.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
    try {
        const cookieStore = await cookies();
        const token = cookieStore.get("zwincar_admin_token")?.value;
        const admin = token ? getAdminFromToken(token) : null;

        const authHeader = request.headers.get("authorization");
        const configuredSecret = process.env.ADMIN_JWT_SECRET;
        const isHeaderAuthed = Boolean(
            configuredSecret && authHeader && authHeader.replace(/^Bearer\s+/i, "") === configuredSecret
        );

        if (!admin && !isHeaderAuthed) {
            return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
        }

        const body = await request.json();
        const { phone, message } = body;

        if (!phone || typeof phone !== "string" || !phone.trim()) {
            return NextResponse.json({ error: "Numéro de téléphone requis" }, { status: 400 });
        }

        if (!message || typeof message !== "string" || !message.trim()) {
            return NextResponse.json({ error: "Le message ne peut pas être vide" }, { status: 400 });
        }

        const cleanPhone = phone.trim();
        const cleanMessage = message.trim();

        // 1. Envoi officiel via Meta WhatsApp Cloud API
        const sendResult = await sendWhatsAppDirectText({
            toPhone: cleanPhone,
            message: cleanMessage,
        });

        if (!sendResult.success) {
            // Enregistre quand même le message en statut 'failed' pour garder l'historique
            await recordWhatsAppMessagePersistent({
                phone: cleanPhone,
                sender: "admin",
                text: cleanMessage,
                status: "failed",
            });

            const isAuthError = sendResult.errorCode === 190 || sendResult.error?.includes("Authentication");
            const userFriendlyError = isAuthError
                ? "Token Meta expiré (OAuth code 190). Veuillez renouveler votre WHATSAPP_ACCESS_TOKEN dans Meta Business Manager."
                : (sendResult.error || "Échec de l'envoi WhatsApp via Meta");

            return NextResponse.json(
                {
                    error: userFriendlyError,
                    errorCode: sendResult.errorCode,
                    details: sendResult.details,
                },
                { status: 502 }
            );
        }

        // 2. Enregistrement persistant dans Supabase
        const { thread, message: recordedMsg } = await recordWhatsAppMessagePersistent({
            phone: cleanPhone,
            sender: "admin",
            text: cleanMessage,
            messageId: sendResult.messageId,
            status: sendResult.simulated ? "sent" : "delivered",
        });

        return NextResponse.json({
            success: true,
            messageId: sendResult.messageId,
            simulated: sendResult.simulated || false,
            message: recordedMsg,
            thread,
        });
    } catch (err: unknown) {
        console.error("❌ [API /admin/whatsapp/send] Error:", err);
        return NextResponse.json(
            { error: "Internal server error", details: err instanceof Error ? err.message : String(err) },
            { status: 500 }
        );
    }
}
