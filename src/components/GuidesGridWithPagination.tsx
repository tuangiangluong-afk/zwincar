"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { Clock, ArrowRight, Calendar, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

interface GuideItem {
    slug: string;
    title: string;
    shortTitle: string;
    metaDescription: string;
    heroImage: string;
    publishedAt: string;
    updatedAt: string;
    readTimeMinutes: number;
    author: {
        name: string;
        role: string;
        avatar: string;
        bio?: string;
    };
    category: string;
}

interface GuidesGridWithPaginationProps {
    guides: GuideItem[];
    locale?: "fr" | "en" | "es" | "nl";
    itemsPerPage?: number;
}

const LABELS = {
    fr: { all: "Tous les Guides", minRead: "min de lecture", readGuide: "Lire le guide", read: "Lire", prev: "Précédent", next: "Suivant", dateLocale: "fr-FR", showing: (a: number, b: number, n: number) => `Affichage de ${a} à ${b} sur ${n} guides` },
    en: { all: "All Guides", minRead: "min read", readGuide: "Read guide", read: "Read Guide", prev: "Previous", next: "Next", dateLocale: "en-US", showing: (a: number, b: number, n: number) => `Showing ${a}–${b} of ${n} guides` },
    es: { all: "Todas las guías", minRead: "min de lectura", readGuide: "Leer la guía", read: "Leer", prev: "Anterior", next: "Siguiente", dateLocale: "es-ES", showing: (a: number, b: number, n: number) => `Mostrando ${a}–${b} de ${n} guías` },
    nl: { all: "Alle gidsen", minRead: "min leestijd", readGuide: "Lees de gids", read: "Lezen", prev: "Vorige", next: "Volgende", dateLocale: "nl-NL", showing: (a: number, b: number, n: number) => `${a}–${b} van ${n} gidsen` },
} as const;

export default function GuidesGridWithPagination({
    guides,
    locale = "fr",
    itemsPerPage = 8,
}: GuidesGridWithPaginationProps) {
    const L = LABELS[locale];
    const [selectedCategory, setSelectedCategory] = useState<string>("all");
    const [currentPage, setCurrentPage] = useState<number>(1);

    // Sort guides by publishedAt descending (most recent first)
    const sortedGuides = useMemo(() => {
        return [...guides].sort((a, b) => {
            const timeA = new Date(a.publishedAt || a.updatedAt || 0).getTime();
            const timeB = new Date(b.publishedAt || b.updatedAt || 0).getTime();
            return timeB - timeA;
        });
    }, [guides]);

    // Categories mapping
    const categories = useMemo(() => {
        const unique = Array.from(new Set(sortedGuides.map((g) => g.category)));
        return [
            { id: "all", label: L.all, count: sortedGuides.length },
            ...unique.map((cat) => ({
                id: cat,
                label: cat,
                count: sortedGuides.filter((g) => g.category === cat).length,
            })),
        ];
    }, [sortedGuides, L]);

    // Filtered guides (most recent first)
    const filteredGuides = useMemo(() => {
        if (selectedCategory === "all") return sortedGuides;
        return sortedGuides.filter((g) => g.category === selectedCategory);
    }, [sortedGuides, selectedCategory]);

    // Total pages
    const totalPages = Math.ceil(filteredGuides.length / itemsPerPage);

    // Current slice
    const paginatedGuides = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return filteredGuides.slice(start, start + itemsPerPage);
    }, [filteredGuides, currentPage, itemsPerPage]);

    const handleCategoryChange = (catId: string) => {
        setSelectedCategory(catId);
        setCurrentPage(1);
    };

    const handlePageChange = (newPage: number) => {
        setCurrentPage(newPage);
        const el = document.getElementById("guides-results-top");
        if (el) {
            el.scrollIntoView({ behavior: "smooth" });
        }
    };

    function formatDate(dateStr: string) {
        try {
            const d = new Date(dateStr);
            return d.toLocaleDateString(L.dateLocale, { day: "numeric", month: "short", year: "numeric" });
        } catch {
            return dateStr;
        }
    }

    const basePath = locale === "fr" ? "/guides" : `/${locale}/guides`;

    return (
        <div id="guides-results-top" className="space-y-8 scroll-mt-8">
            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-2 pb-2 overflow-x-auto scrollbar-none">
                {categories.map((cat) => (
                    <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleCategoryChange(cat.id)}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                            selectedCategory === cat.id
                                ? "bg-slate-900 text-white shadow-md scale-102"
                                : "bg-white text-slate-700 border border-[#ECE5D9] hover:border-[#C9572C] hover:text-[#C9572C]"
                        }`}
                    >
                        <span>{cat.label}</span>
                        <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                                selectedCategory === cat.id
                                    ? "bg-white/20 text-white"
                                    : "bg-slate-100 text-slate-600"
                            }`}
                        >
                            {cat.count}
                        </span>
                    </button>
                ))}
            </div>

            {/* Pagination Info Counter */}
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium px-1">
                <span>
                    {L.showing(
                        (currentPage - 1) * itemsPerPage + 1,
                        Math.min(currentPage * itemsPerPage, filteredGuides.length),
                        filteredGuides.length
                    )}
                </span>
                {totalPages > 1 && (
                    <span className="font-mono">
                        Page {currentPage} / {totalPages}
                    </span>
                )}
            </div>

            {/* Guides Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {paginatedGuides.map((guide) => (
                    <article
                        key={guide.slug}
                        className="group rounded-3xl bg-white border border-[#ECE5D9] overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between"
                    >
                        <div>
                            {/* Hero Image */}
                            <div className="relative h-52 w-full overflow-hidden bg-slate-100">
                                <Image
                                    src={guide.heroImage}
                                    alt={guide.shortTitle || guide.title}
                                    width={600}
                                    height={350}
                                    className="w-full h-52 object-cover group-hover:scale-105 transition-transform duration-500"
                                />
                                <div className="absolute top-4 left-4">
                                    <span className="px-3 py-1 rounded-full bg-slate-900/85 backdrop-blur-xs text-white text-[11px] font-bold uppercase tracking-wider shadow-sm">
                                        {guide.category}
                                    </span>
                                </div>
                            </div>

                            {/* Body */}
                            <div className="p-6 sm:p-7 space-y-3">
                                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 font-medium">
                                    <span className="flex items-center gap-1">
                                        <Clock size={13} />
                                        {guide.readTimeMinutes} {L.minRead}
                                    </span>
                                    <span>•</span>
                                    <span className="flex items-center gap-1">
                                        <Calendar size={13} className="text-slate-400" />
                                        {formatDate(guide.publishedAt)}
                                    </span>
                                </div>

                                <h3 className="text-xl font-black text-slate-900 group-hover:text-[#C9572C] transition-colors line-clamp-2 leading-tight">
                                    <Link href={`${basePath}/${guide.slug}`}>
                                        {guide.title}
                                    </Link>
                                </h3>

                                <p className="text-xs sm:text-sm text-slate-600 line-clamp-3 leading-relaxed">
                                    {guide.metaDescription}
                                </p>
                            </div>
                        </div>

                        {/* Author & CTA Footer */}
                        <div className="p-6 pt-0 border-t border-slate-100 mt-4 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-slate-200">
                                    <Image
                                        src={guide.author.avatar}
                                        alt={guide.author.name}
                                        width={32}
                                        height={32}
                                        className="w-8 h-8 object-cover"
                                    />
                                </div>
                                <div className="text-left">
                                    <div className="text-xs font-bold text-slate-900 line-clamp-1">
                                        {guide.author.name}
                                    </div>
                                    <div className="text-[10px] text-slate-500 line-clamp-1">
                                        {guide.author.role.split("&")[0]}
                                    </div>
                                </div>
                            </div>

                            <Link
                                href={`${basePath}/${guide.slug}`}
                                aria-label={`${L.readGuide} : ${guide.shortTitle || guide.title}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FAF7F2] text-[#C9572C] hover:bg-[#C9572C] hover:text-white transition-all text-xs font-bold shrink-0"
                            >
                                <span>{L.read}</span>
                                <ArrowRight size={13} />
                            </Link>
                        </div>
                    </article>
                ))}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 pt-8 border-t border-[#ECE5D9]">
                    <button
                        type="button"
                        onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold border border-[#ECE5D9] bg-white text-slate-700 hover:bg-[#FAF7F2] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                        <ChevronLeft size={14} />
                        <span>{L.prev}</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                            <button
                                key={page}
                                type="button"
                                onClick={() => handlePageChange(page)}
                                className={`w-9 h-9 rounded-xl text-xs font-bold font-mono transition cursor-pointer ${
                                    currentPage === page
                                        ? "bg-[#C9572C] text-white shadow-sm"
                                        : "bg-white text-slate-700 border border-[#ECE5D9] hover:bg-[#FAF7F2]"
                                }`}
                            >
                                {page}
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold border border-[#ECE5D9] bg-white text-slate-700 hover:bg-[#FAF7F2] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                        <span>{L.next}</span>
                        <ChevronRight size={14} />
                    </button>
                </div>
            )}
        </div>
    );
}
