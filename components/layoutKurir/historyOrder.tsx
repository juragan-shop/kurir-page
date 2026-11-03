"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import {
    CheckCircle2,
    Clock,
    MapPin,
    Package,
    PackageCheck,
    RefreshCw,
    StickyNote,
    User,
} from "lucide-react";

import useTheme from "@/hooks/useTheme";
import { cn } from "@/utils";
import { formatTanggalIndonesia } from "@/utils/formatterDate";

/* ------------------------------ Types ------------------------------ */

// Model data sama dengan ConfirmOrder: satu order = satu pelanggan = banyak barang.
type KurirHistoryItem = {
    id: string;
    namaBarang: string;
    jumlahBarang: number;
    catatanBarang: string | null;
    catatanPelanggan: string | null;
};

type KurirHistory = {
    id: string;
    namaPelanggan: string | null;
    alamatPelanggan: string | null;
    totalHarga: number; 
    ongkir: number;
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

const toText = (v: unknown) => (v == null || v === "" ? null : String(v));

const toNumber = (v: unknown): number => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) ? n : 0;
};

const jam = (iso: string) =>
    new Date(iso).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
    });

/** Ubah data dari backend menjadi KurirHistory. */
function normalizeHistory(payload: unknown): KurirHistory[] {
    const p = payload as { orders?: unknown[]; data?: unknown[] } | null;
    const raw = Array.isArray(payload) ? payload : (p?.orders ?? p?.data);

    if (!Array.isArray(raw)) {
        throw new Error("Format data riwayat tidak valid.");
    }

    return (raw as Record<string, unknown>[]).map((o) => {
        const items = Array.isArray(o.orderItems)
            ? (o.orderItems as Record<string, unknown>[])
            : [];

        return {
            id: String(o.id),
            namaPelanggan: toText(o.namaPelanggan),
            alamatPelanggan: toText(o.alamatPelanggan),
            totalHarga: toNumber(o.totalHarga),
            ongkir: toNumber(o.ongkir),
            kurirStatus: String(o.kurirStatus ?? "PENDING"),
            bendaharaStatus: toText(o.bendaharaStatus),
            createdAt: String(o.createdAt ?? ""),
            orderItems: items.map((i) => ({
                id: String(i.id),
                namaBarang: String(i.namaBarang ?? ""),
                jumlahBarang: toNumber(i.jumlahBarang),
                catatanBarang: toText(i.catatanBarang),
                catatanPelanggan: toText(i.catatanPelanggan),
            })),
        };
    });
}

/** Catatan pelanggan dari semua barang (unik, tanpa yang kosong). */
const getCustomerNotes = (items: KurirHistoryItem[]) =>
    Array.from(
        new Set(
            items
                .map((i) => i.catatanPelanggan?.trim())
                .filter((n): n is string => Boolean(n)),
        ),
    );

/** Total yang dibayar pelanggan = harga barang + ongkir. */
const getGrandTotal = (order: KurirHistory) => order.totalHarga + order.ongkir;

const byNewest = (a: KurirHistory, b: KurirHistory) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();



export default function HistoryOrder() {
    const { getToken } = useAuth();
    const { isDark } = useTheme();

    const [orders, setOrders] = useState<KurirHistory[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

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

    // Riwayat = pesanan yang sudah selesai diantar tapi belum di-approve bendahara.
    const visible = useMemo(
        () =>
            orders.filter(
                (order) =>
                    order.kurirStatus === "SELESAI" &&
                    order.bendaharaStatus?.trim().toLowerCase() !== "approved",
            ),
        [orders],
    );

    const totalNilai = useMemo(
        () => visible.reduce((sum, order) => sum + getGrandTotal(order), 0),
        [visible],
    );

    const totalOngkir = useMemo(
        () => visible.reduce((sum, order) => sum + order.ongkir, 0),
        [visible],
    );

    const card = isDark
        ? "bg-zinc-900 ring-1 ring-zinc-800"
        : "bg-white ring-1 ring-emerald-100 shadow-sm shadow-emerald-900/5";

    const muted = isDark ? "text-zinc-400" : "text-zinc-500";
    const divider = isDark ? "border-zinc-800" : "border-emerald-100";

    return (
        <section aria-labelledby="judul-riwayat" className="space-y-4">
            <div>
                <h2 id="judul-riwayat" className="text-xl font-bold tracking-tight">
                    Riwayat pengantaran
                </h2>

                <p className={cn("text-sm", muted)}>
                    Pesanan selesai diantar yang belum disetujui bendahara.
                </p>
            </div>

            {/* Ringkasan */}
            <div
                className={cn(
                    "grid grid-cols-2 divide-x rounded-2xl p-4",
                    card,
                    isDark ? "divide-zinc-800" : "divide-emerald-100",
                )}
            >
                <div className="pr-4">
                    <p className={cn("text-xs", muted)}>Jumlah pesanan</p>
                    <p className="mt-0.5 text-2xl font-bold">{visible.length}</p>
                </div>

                <div className="pl-4">
                    <p className={cn("text-xs", muted)}>Total nilai pesanan</p>
                    <p className="mt-0.5 truncate text-lg font-bold">
                        {rupiah.format(totalNilai)}
                    </p>
                    <p className={cn("truncate text-[11px]", muted)}>
                        Termasuk ongkir {rupiah.format(totalOngkir)}
                    </p>
                </div>
            </div>

            {/* Loading */}
            {loading && (
                <ul className="space-y-3" aria-busy="true" aria-label="Memuat riwayat">
                    {[0, 1, 2].map((i) => (
                        <li key={i} className={cn("h-40 animate-pulse rounded-2xl", card)} />
                    ))}
                </ul>
            )}

            {/* Error */}
            {!loading && error && (
                <div
                    role="alert"
                    className={cn(
                        "flex flex-col items-center gap-3 rounded-2xl p-6 text-center",
                        card,
                    )}
                >
                    <p className="text-sm">{error}</p>

                    <button
                        type="button"
                        onClick={() => void loadHistory()}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition active:scale-95"
                    >
                        <RefreshCw size={16} />
                        Coba lagi
                    </button>
                </div>
            )}

            {/* Kosong */}
            {!loading && !error && visible.length === 0 && (
                <div
                    className={cn(
                        "flex flex-col items-center gap-2 rounded-2xl px-6 py-10 text-center",
                        card,
                    )}
                >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
                        <PackageCheck size={24} />
                    </span>

                    <p className="font-semibold">Tidak ada pesanan menunggu persetujuan</p>

                    <p className={cn("text-sm", muted)}>
                        Semua pesanan sudah disetujui bendahara atau belum ada pesanan
                        yang selesai diantar.
                    </p>
                </div>
            )}

            {/* Daftar */}
            {!loading && !error && visible.length > 0 && (
                <ul className="space-y-3">
                    {visible.map((order) => {
                        const items = order.orderItems;
                        const totalQty = items.reduce((sum, i) => sum + i.jumlahBarang, 0);
                        const customerNotes = getCustomerNotes(items);

                        return (
                            <li key={order.id} className={cn("rounded-2xl p-4", card)}>
                                {/* Pelanggan + status */}
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="flex items-center gap-2 font-semibold">
                                            <User size={16} className="shrink-0 text-emerald-600" />
                                            <span className="truncate">
                                                {order.namaPelanggan || "Pelanggan tanpa nama"}
                                            </span>
                                        </p>

                                        <p className={cn("mt-1 text-xs", muted)}>ID: {order.id}</p>
                                    </div>

                                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600">
                                        <CheckCircle2 size={13} />
                                        Selesai
                                    </span>
                                </div>

                                {/* Alamat */}
                                <p className={cn("mt-3 flex items-start gap-2 text-sm", muted)}>
                                    <MapPin size={15} className="mt-0.5 shrink-0" />
                                    <span className="line-clamp-2">
                                        {order.alamatPelanggan || "Alamat tidak tersedia"}
                                    </span>
                                </p>

                                {/* Daftar barang */}
                                <div className="mt-3 space-y-2">
                                    <p className="flex items-center gap-2 text-xs font-semibold">
                                        <Package size={14} className="text-emerald-600" />
                                        Barang ({items.length})
                                    </p>

                                    {items.length === 0 ? (
                                        <p className={cn("text-sm", muted)}>
                                            Pesanan ini tidak punya barang.
                                        </p>
                                    ) : (
                                        <ul
                                            className={cn(
                                                "divide-y rounded-xl border",
                                                isDark
                                                    ? "divide-zinc-800 border-zinc-800"
                                                    : "divide-emerald-100 border-emerald-100",
                                            )}
                                        >
                                            {items.map((item) => (
                                                <li key={item.id} className="space-y-0.5 px-3 py-2">
                                                    <div className="flex items-start justify-between gap-3 text-sm">
                                                        <span className="font-medium">{item.namaBarang}</span>
                                                        <span className="shrink-0 font-semibold tabular-nums">
                                                            × {numberFormat.format(item.jumlahBarang)}
                                                        </span>
                                                    </div>

                                                    {item.catatanBarang && (
                                                        <p className={cn("text-xs", muted)}>
                                                            Catatan: {item.catatanBarang}
                                                        </p>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                {/* Catatan pelanggan */}
                                {customerNotes.length > 0 && (
                                    <div className={cn("mt-3 space-y-1.5 text-sm", muted)}>
                                        {customerNotes.map((note) => (
                                            <p key={note} className="flex items-start gap-2">
                                                <StickyNote size={14} className="mt-0.5 shrink-0" />
                                                <span>Pelanggan: {note}</span>
                                            </p>
                                        ))}
                                    </div>
                                )}

                                {/* Waktu, status bendahara, total */}
                                <div
                                    className={cn(
                                        "mt-3 flex flex-wrap items-end justify-between gap-3 border-t pt-3",
                                        divider,
                                    )}
                                >
                                    <div className="space-y-2">
                                        <p className={cn("flex items-center gap-1.5 text-xs", muted)}>
                                            <Clock size={13} className="shrink-0" />
                                            {formatTanggalIndonesia(new Date(order.createdAt))},{" "}
                                            {jam(order.createdAt)}
                                        </p>

                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-600">
                                            <Clock size={13} />
                                            Bendahara: {order.bendaharaStatus || "Pending"}
                                        </span>
                                    </div>

                                    <div className="shrink-0 text-right">
                                        <p className="font-bold">{rupiah.format(getGrandTotal(order))}</p>

                                        <p className={cn("text-[11px]", muted)}>
                                            Barang {rupiah.format(order.totalHarga)} + ongkir{" "}
                                            {rupiah.format(order.ongkir)}
                                        </p>

                                        <p className={cn("text-xs", muted)}>
                                            {numberFormat.format(totalQty)} barang
                                        </p>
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