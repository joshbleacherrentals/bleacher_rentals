"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import { ALLO_SAMPLE_MAX } from "../logic/sampleRequest";

type SampleResponse = { search: unknown; items: unknown[] };

const inputClass = "rounded border px-2 py-1.5 text-sm";

/** Dev Tools → Allô Sample: shows Allô's raw responses for the newest few calls or texts. */
export default function AlloSamplePage() {
  const [type, setType] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [size, setSize] = useState("1");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SampleResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pull = async () => {
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const query = new URLSearchParams({ size, type, contactNumber });
      const res = await fetch(`/api/dev/allo-sample?${query}`, { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? `Request failed with status ${res.status}.`);
      setResult(body as SampleResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl">
      <PageHeader
        title="Allô Sample"
        subtitle="Pulls the newest calls or texts from Allô and shows exactly what it sends back. Local only: it uses ALLO_API_KEY from .env.local."
      />

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          Type
          <select className={inputClass} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Calls and texts</option>
            <option value="CALL">Calls</option>
            <option value="SMS">Texts</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          Their phone number (optional)
          <input
            className={`${inputClass} w-48`}
            type="tel"
            placeholder="905-555-0100"
            value={contactNumber}
            onChange={(e) => setContactNumber(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-gray-600">
          How many
          <select className={inputClass} value={size} onChange={(e) => setSize(e.target.value)}>
            {Array.from({ length: ALLO_SAMPLE_MAX }, (_, i) => String(i + 1)).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <Button onClick={pull} disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Pull from Allô
        </Button>
      </div>

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

      {result && (
        <div className="mt-6 flex flex-col gap-6">
          {result.items.length === 0 && (
            <p className="text-sm text-gray-600">Allô found nothing.</p>
          )}
          {result.items.map((item, i) => (
            <JsonBlock
              key={i}
              title={`Item ${i + 1}: GET /v2/api/conversations/items/{id}?extend=transcript`}
              value={item}
            />
          ))}
          <JsonBlock
            title="Search: POST /v2/api/conversations/items/search"
            value={result.search}
          />
        </div>
      )}
    </div>
  );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  return (
    <section>
      <h2 className="mb-1 text-sm font-semibold text-gray-700">{title}</h2>
      <pre className="max-h-[32rem] overflow-auto rounded border bg-gray-50 p-4 text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
    </section>
  );
}
