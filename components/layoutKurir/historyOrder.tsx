"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import {
    CheckCircle2,
    ChevronDown,
    Clock,
    MapPin,
    Package,
    PackageCheck,
    ReceiptText,
    RefreshCw,
    Search,
    StickyNote,
} from "lucide-react";

import useTheme from "@/hooks/useTheme";
import { cn } from "@/utils";
import { formatTanggalIndonesia } from "@/utils/formatterDate";

type KurirHistoryItem = {
    id: string;
    namaBarang: string;
    jumlahBarang: number;
    hargaBarang: number;
    subTotal: number | null;
    catatanBarang: string | null;
    catatanPelanggan: string | null;
};

type KurirHistory = {
    id: string;
    namaPelanggan: string | null;
    alamatPelanggan: string | null;
    ongkir: number;
    utang: number;
    metodePembayaran: string | null;
    kurirStatus: string;
    bendaharaStatus: string | null;
    createdAt: string;
    orderItems: KurirHistoryItem[];
};

const rupiah = new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
});

const numberFormat = new Intl.NumberFormat("id-ID");

const toText = (value: unknown) =>
    value == null || value === "" ? null : String(value);

const toNumber = (value: unknown): number => {
    const result = Number(value ?? 0);
    return Number.isFinite(result) ? result : 0;
};

const toNullableNumber = (value: unknown): number | null => {
    if (value == null || value === "") return null;
    const result = Number(value);
    return Number.isFinite(result) ? result : null;
};

const formatWaktu = (iso: string) => {
    const date = new Date(iso);

    if (Number.isNaN(date.getTime())) return "-";

    const jam = date.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
    });

    return `${formatTanggalIndonesia(date)}, ${jam}`;
};

const formatMetode = (metode: string | null) => {
    if (!metode) return "-";

    const value = metode.trim().toUpperCase();

    if (value === "TRANSFER") return "Transfer";
    if (value === "CASH") return "Cash";

    return metode;
};

const normalizeHistory = (payload: unknown): KurirHistory[] => {
    const wrapper = payload as { orders?: unknown[]; data?: unknown[] } | null;
    const raw = Array.isArray(payload)
        ? payload
        : (wrapper?.orders ?? wrapper?.data);

    if (!Array.isArray(raw)) {
        throw new Error("Format data riwayat tidak valid.");
    }

    return (raw as Record<string, unknown>[]).map((order) => {
        const items = Array.isArray(order.orderItems)
            ? (order.orderItems as Record<string, unknown>[])
            : [];

        return {
            id: String(order.id),
            namaPelanggan: toText(order.namaPelanggan),
            alamatPelanggan: toText(order.alamatPelanggan),
            ongkir: toNumber(order.ongkir),
            utang: toNumber(order.utang),
            metodePembayaran: toText(order.metodePembayaran),
            kurirStatus: String(order.kurirStatus ?? "PENDING"),
            bendaharaStatus: toText(order.bendaharaStatus),
            createdAt: String(order.createdAt ?? ""),
            orderItems: items.map((item) => ({
                id: String(item.id),
                namaBarang: String(item.namaBarang ?? ""),
                jumlahBarang: toNumber(item.jumlahBarang),
                hargaBarang: toNumber(item.hargaBarang),
                subTotal: toNullableNumber(item.subTotal),
                catatanBarang: toText(item.catatanBarang),
                catatanPelanggan: toText(item.catatanPelanggan),
            })),
        };
    });
};

const getItemTotal = (item: KurirHistoryItem) =>
    item.subTotal ?? item.hargaBarang * item.jumlahBarang;

const getSubtotalBarang = (order: KurirHistory) =>
    order.orderItems.reduce((sum, item) => sum + getItemTotal(item), 0);

const getTotal = (order: KurirHistory) =>
    getSubtotalBarang(order) + order.ongkir;

const getSetoran = (order: KurirHistory) =>
    Math.max(0, getTotal(order) - order.utang);

const getCustomerNotes = (items: KurirHistoryItem[]) =>
    Array.from(
        new Set(
            items
                .map((item) => item.catatanPelanggan?.trim())
                .filter((note): note is string => Boolean(note)),
        ),
    );

const byNewest = (a: KurirHistory, b: KurirHistory) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();

const isMenungguBendahara = (order: KurirHistory) =>
    order.kurirStatus === "SELESAI" &&
    order.bendaharaStatus?.trim().toLowerCase() !== "approved";

const matchesQuery = (order: KurirHistory, query: string) => {
    if (!query) return true;

    return [
        order.namaPelanggan,
        order.alamatPelanggan,
        ...order.orderItems.map((item) => item.namaBarang),
    ].some((text) => text?.toLowerCase().includes(query));
};

export default function HistoryOrder() {
    const { getToken } = useAuth();
    const { isDark } = useTheme();

    const [orders, setOrders] = useState<KurirHistory[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [expanded, setExpanded] = useState<Set<string>>(new Set());

    const url = process.env.NEXT_PUBLIC_BACKEND_URL;

    const loadHistory = useCallback(async () => {
        if (!url) {
            setError("Alamat server belum diatur.");
            setLoading(false);
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const token = await getToken();

            if (!token) {
                throw new Error("Token autentikasi tidak tersedia.");
            }

            const response = await fetch(
                `${url.replace(/\/+$/, "")}/kurir/orderHistory`,
                {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        Accept: "application/json",
                    },
                    cache: "no-store",
                },
            );

            if (!response.ok) {
                throw new Error(`Gagal memuat riwayat: ${response.status}`);
            }

            setOrders(normalizeHistory(await response.json()).sort(byNewest));
        } catch (err) {
            console.error("Gagal memuat riwayat:", err);
            setError("Riwayat belum bisa dimuat. Periksa koneksi, lalu coba lagi.");
        } finally {
            setLoading(false);
        }
    }, [getToken, url]);

    useEffect(() => {
        void loadHistory();
    }, [loadHistory]);

    const toggleExpanded = (id: string) =>
        setExpanded((current) => {
            const next = new Set(current);

            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }

            return next;
        });

    const pending = useMemo(() => orders.filter(isMenungguBendahara), [orders]);

    const visible = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        return pending.filter((order) => matchesQuery(order, keyword));
    }, [pending, query]);

    const totalNilai = useMemo(
        () => pending.reduce((sum, order) => sum + getTotal(order), 0),
        [pending],
    );

    const card = isDark
        ? "bg-zinc-900 ring-1 ring-zinc-800"
        : "bg-white ring-1 ring-slate-200 shadow-sm shadow-slate-900/5";

    const muted = isDark ? "text-zinc-400" : "text-slate-500";
    const divider = isDark ? "border-zinc-800" : "border-slate-100";
    const soft = isDark ? "bg-zinc-800/60" : "bg-slate-50";

    return (
        <section aria-labelledby="judul-riwayat" className="mx-auto w-full max-w-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 id="judul-riwayat" className="text-2xl font-bold tracking-tight">
                        Riwayat pengantaran
                    </h2>
                    <p className={cn("text-base", muted)}>
                        Selesai diantar, menunggu persetujuan bendahara.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void loadHistory()}
                    disabled={loading}
                    aria-label="Muat ulang riwayat"
                    className={cn(
                        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition active:scale-95 disabled:opacity-60",
                        card,
                    )}
                >
                    <RefreshCw size={18} className={cn(loading && "animate-spin")} />
                </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <div className={cn("rounded-2xl p-4", card)}>
                    <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-lime-400 text-white shadow-md">
                        <ReceiptText size={17} />
                    </span>
                    <p className={cn("text-sm", muted)}>Jumlah pesanan</p>
                    <p className="mt-0.5 text-3xl font-bold leading-none">
                        {pending.length}
                    </p>
                </div>

                <div className={cn("min-w-0 rounded-2xl p-4", card)}>
                    <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-400 text-white shadow-md">
                        <Package size={17} />
                    </span>
                    <p className={cn("text-sm", muted)}>Total nilai pesanan</p>
                    <p className="mt-0.5 truncate text-xl font-bold leading-tight">
                        {rupiah.format(totalNilai)}
                    </p>
                </div>
            </div>

            <div className="relative">
                <Search
                    size={17}
                    className={cn(
                        "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2",
                        muted,
                    )}
                />
                <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Cari pelanggan, alamat, atau barang..."
                    className={cn(
                        "h-12 w-full rounded-xl pl-10 pr-3 text-base outline-none transition focus:ring-2 focus:ring-emerald-400/50",
                        card,
                    )}
                />
            </div>

            {loading && (
                <ul className="space-y-3" aria-busy="true" aria-label="Memuat riwayat">
                    {[0, 1, 2].map((i) => (
                        <li key={i} className={cn("h-44 animate-pulse rounded-2xl", card)} />
                    ))}
                </ul>
            )}

            {!loading && error && (
                <div
                    role="alert"
                    className={cn(
                        "flex flex-col items-center gap-3 rounded-2xl p-6 text-center",
                        card,
                    )}
                >
                    <p className="text-base">{error}</p>

                    <button
                        type="button"
                        onClick={() => void loadHistory()}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-base font-semibold text-white transition active:scale-95"
                    >
                        <RefreshCw size={16} />
                        Coba lagi
                    </button>
                </div>
            )}

            {!loading && !error && visible.length === 0 && (
                <div
                    className={cn(
                        "flex flex-col items-center gap-2 rounded-2xl px-6 py-12 text-center",
                        card,
                    )}
                >
                    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600">
                        <PackageCheck size={26} />
                    </span>

                    <p className="font-semibold">
                        {query
                            ? "Pesanan tidak ditemukan"
                            : "Tidak ada pesanan menunggu persetujuan"}
                    </p>

                    <p className={cn("text-base", muted)}>
                        {query
                            ? "Coba kata kunci lain."
                            : "Semua pesanan sudah disetujui bendahara atau belum ada yang selesai diantar."}
                    </p>
                </div>
            )}

            {!loading && !error && visible.length > 0 && (
                <ul className="space-y-4">
                    {visible.map((order) => {
                        const items = order.orderItems;
                        const isOpen = expanded.has(order.id);
                        const totalQty = items.reduce(
                            (sum, item) => sum + item.jumlahBarang,
                            0,
                        );
                        const customerNotes = getCustomerNotes(items);
                        const nama = order.namaPelanggan || "Pelanggan tanpa nama";

                        return (
                            <li
                                key={order.id}
                                className={cn("overflow-hidden rounded-2xl", card)}
                            >
                                <div className="space-y-3 p-4">
                                    <div className="flex items-start gap-3">
                                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 to-lime-400 text-lg font-bold text-white">
                                            {nama.charAt(0).toUpperCase()}
                                        </span>

                                        <div className="min-w-0 flex-1">
                                            <h3 className="truncate text-lg font-semibold">{nama}</h3>
                                            <p className={cn("flex items-center gap-1.5 text-sm", muted)}>
                                                <Clock size={13} className="shrink-0" />
                                                {formatWaktu(order.createdAt)}
                                            </p>
                                        </div>

                                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-600 ring-1 ring-amber-500/30">
                                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                            {order.bendaharaStatus || "Pending"}
                                        </span>
                                    </div>

                                    <p className={cn("flex items-start gap-2 text-base", muted)}>
                                        <MapPin size={15} className="mt-0.5 shrink-0" />
                                        <span className="line-clamp-2">
                                            {order.alamatPelanggan || "Alamat tidak tersedia"}
                                        </span>
                                    </p>

                                    {customerNotes.length > 0 && (
                                        <div className={cn("space-y-1 rounded-xl p-3 text-base", soft)}>
                                            {customerNotes.map((note) => (
                                                <p key={note} className="flex items-start gap-2">
                                                    <StickyNote
                                                        size={14}
                                                        className="mt-1 shrink-0 text-amber-500"
                                                    />
                                                    <span>{note}</span>
                                                </p>
                                            ))}
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        aria-expanded={isOpen}
                                        onClick={() => toggleExpanded(order.id)}
                                        className={cn(
                                            "flex h-11 w-full items-center justify-between rounded-xl px-3 text-base font-medium transition active:scale-[0.99]",
                                            soft,
                                        )}
                                    >
                                        <span className="flex items-center gap-2">
                                            <Package size={16} className="text-emerald-600" />
                                            {items.length} jenis barang · {numberFormat.format(totalQty)} item
                                        </span>
                                        <ChevronDown
                                            size={18}
                                            className={cn("transition-transform", isOpen && "rotate-180")}
                                        />
                                    </button>

                                    {isOpen && (
                                        <ul className={cn("divide-y rounded-xl border", divider)}>
                                            {items.length === 0 ? (
                                                <li className={cn("p-3 text-base", muted)}>
                                                    Pesanan ini tidak punya barang.
                                                </li>
                                            ) : (
                                                items.map((item) => (
                                                    <li key={item.id} className="space-y-0.5 px-3 py-2.5">
                                                        <div className="flex items-start justify-between gap-3 text-base">
                                                            <span className="font-medium">{item.namaBarang}</span>
                                                            <span className="shrink-0 font-semibold tabular-nums">
                                                                {rupiah.format(getItemTotal(item))}
                                                            </span>
                                                        </div>

                                                        <p className={cn("text-sm", muted)}>
                                                            {numberFormat.format(item.jumlahBarang)} ×{" "}
                                                            {rupiah.format(item.hargaBarang)}
                                                        </p>

                                                        {item.catatanBarang && (
                                                            <p className={cn("text-sm italic", muted)}>
                                                                Catatan: {item.catatanBarang}
                                                            </p>
                                                        )}
                                                    </li>
                                                ))
                                            )}
                                        </ul>
                                    )}
                                </div>

                                <div className={cn("space-y-1.5 border-t p-4 text-base", divider, soft)}>
                                    <div className="flex justify-between gap-4">
                                        <span className={muted}>Harga barang</span>
                                        <span className="tabular-nums">
                                            {rupiah.format(getSubtotalBarang(order))}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-4">
                                        <span className={muted}>Ongkir</span>
                                        <span className="tabular-nums">
                                            {rupiah.format(order.ongkir)}
                                        </span>
                                    </div>

                                    <div
                                        className={cn(
                                            "flex justify-between gap-4 border-t pt-1.5 font-medium",
                                            divider,
                                        )}
                                    >
                                        <span>Total pesanan</span>
                                        <span className="tabular-nums">
                                            {rupiah.format(getTotal(order))}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-4">
                                        <span className={muted}>Utang</span>
                                        <span className="tabular-nums text-amber-600">
                                            - {rupiah.format(order.utang)}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-4">
                                        <span className={muted}>Metode pembayaran</span>
                                        <span className="font-medium">
                                            {formatMetode(order.metodePembayaran)}
                                        </span>
                                    </div>

                                    <div
                                        className={cn(
                                            "flex items-center justify-between gap-4 border-t pt-2",
                                            divider,
                                        )}
                                    >
                                        <span className="flex items-center gap-1.5 font-semibold">
                                            <CheckCircle2 size={16} className="text-emerald-600" />
                                            Total harus distore
                                        </span>
                                        <span className="text-xl font-bold tabular-nums text-emerald-600">
                                            {rupiah.format(getSetoran(order))}
                                        </span>
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}