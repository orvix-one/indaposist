/* Cobro sintético inicial: un abono parcial de Molinos Chiquitanos. Aceitera del Oriente queda sin cobros para reproducir el caso FIFO del relevamiento. */

import type { Collection } from "../domain/collection";

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842" viewBox="0 0 595 842"><rect width="595" height="842" fill="#fff"/><rect x="40" y="40" width="515" height="762" fill="none" stroke="#999"/><text x="297" y="380" font-family="sans-serif" font-size="26" text-anchor="middle" fill="#333">Comprobante de transferencia</text><text x="297" y="420" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#666">$us 4.000,00</text><text x="297" y="460" font-family="sans-serif" font-size="14" text-anchor="middle" fill="#999">Documento de ejemplo</text></svg>`;

export const seedCollections: Collection[] = [
  {
    id: "cob-001",
    customerId: "c2",
    receivedOn: "2026-11-25",
    amountCents: 400_000n,
    currency: "USD",
    method: "transfer",
    bank: "Banco Mercantil Santa Cruz",
    reference: "TRF-889120",
    receipt: {
      name: "transferencia-889120.svg",
      kind: "image",
      url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      sha256: "seed-cobro-001".padEnd(64, "0"),
      sizeBytes: svg.length,
      synthetic: true,
    },
    notes: "",
    applications: [{ dispatchId: "dsp-004", appliedCents: 400_000n }],
    recordedBy: "Lucía Méndez",
    recordedAt: "2026-11-25T11:00:00-04:00",
  },
];
