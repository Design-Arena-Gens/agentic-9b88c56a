"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { scrapeRequestSchema, type ScrapePayload, type ScrapeSelector } from "@/lib/schema";

const defaultSelectors: ScrapeSelector[] = [
  {
    id: "page-title",
    name: "Page Title",
    selector: "title",
    attribute: "text",
    multiple: false,
    trim: true
  },
  {
    id: "main-headlines",
    name: "Headlines",
    selector: "h1",
    attribute: "text",
    multiple: true,
    trim: true
  },
  {
    id: "links",
    name: "Primary Links",
    selector: "a[href]",
    attribute: "href",
    multiple: true,
    trim: true
  }
];

type ScrapeResponse = {
  meta: {
    title: string | null;
    url: string;
    fetchedAt: string;
    matchedSelectors: number;
  };
  results: ScrapePayload[];
};

type HistoryItem = {
  id: string;
  url: string;
  executedAt: string;
  response: ScrapeResponse | null;
  error: string | null;
};

const ATTRIBUTES = [
  { label: "Text", value: "text" },
  { label: "HTML", value: "html" },
  { label: "href", value: "href" },
  { label: "src", value: "src" },
  { label: "content", value: "content" },
  { label: "data-*", value: "data-*" }
];

const EXAMPLES: { label: string; url: string; selectors: ScrapeSelector[] }[] = [
  {
    label: "Hacker News front page",
    url: "https://news.ycombinator.com/",
    selectors: [
      {
        id: "hn-title",
        name: "Top Story",
        selector: ".athing .titleline a",
        attribute: "text",
        multiple: false,
        trim: true
      },
      {
        id: "hn-links",
        name: "Story Links",
        selector: ".athing .titleline a",
        attribute: "href",
        multiple: true,
        trim: true
      },
      {
        id: "hn-scores",
        name: "Scores",
        selector: ".subtext .score",
        attribute: "text",
        multiple: true,
        trim: true
      }
    ]
  },
  {
    label: "MDN docs metadata",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
    selectors: [
      {
        id: "mdn-heading",
        name: "Page heading",
        selector: "#content h1",
        attribute: "text",
        multiple: false,
        trim: true
      },
      {
        id: "mdn-description",
        name: "Description",
        selector: "meta[name=description]",
        attribute: "content",
        multiple: false,
        trim: true
      },
      {
        id: "mdn-links",
        name: "Reference links",
        selector: "nav a[href]",
        attribute: "href",
        multiple: true,
        trim: true
      }
    ]
  }
];

const buildId = () => `selector-${Math.random().toString(36).slice(2, 10)}`;

export function ScraperDashboard() {
  const [url, setUrl] = useState("https://example.com");
  const [selectors, setSelectors] = useState<ScrapeSelector[]>(defaultSelectors);
  const [results, setResults] = useState<ScrapeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isPending, startTransition] = useTransition();

  const canSubmit = useMemo(() => {
    try {
      scrapeRequestSchema.parse({ url, selectors, followRedirects: true });
      return true;
    } catch {
      return false;
    }
  }, [url, selectors]);

  const upsertHistory = useCallback(
    (item: HistoryItem) => {
      setHistory((prev) => [item, ...prev].slice(0, 5));
    },
    [setHistory]
  );

  const handleSubmit = useCallback(() => {
    if (!canSubmit) {
      return;
    }
    startTransition(async () => {
      setError(null);
      setResults(null);
      const historyId = crypto.randomUUID?.() ?? `run-${Date.now()}`;
      const snapshot: HistoryItem = {
        id: historyId,
        url,
        executedAt: new Date().toISOString(),
        response: null,
        error: null
      };
      upsertHistory(snapshot);

      try {
        const response = await fetch("/api/scrape", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, selectors, followRedirects: true })
        });

        const payload = await response.json();
        if (!response.ok || !payload.success) {
          const message: string = payload.error ?? `Request failed (${response.status})`;
          setError(message);
          setHistory((prev) => [
            { ...snapshot, error: message },
            ...prev.filter((item) => item.id !== snapshot.id)
          ]);
          return;
        }

        setResults(payload.data);
        setHistory((prev) => [
          { ...snapshot, response: payload.data },
          ...prev.filter((item) => item.id !== snapshot.id)
        ]);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unexpected error";
        setError(message);
        setHistory((prev) => [
          { ...snapshot, error: message },
          ...prev.filter((item) => item.id !== snapshot.id)
        ]);
      }
    });
  }, [canSubmit, selectors, upsertHistory, url]);

  const handleSelectorChange = (id: string, field: keyof ScrapeSelector, value: string | boolean) => {
    setSelectors((prev) =>
      prev.map((selector) =>
        selector.id === id
          ? {
              ...selector,
              [field]: value
            }
          : selector
      )
    );
  };

  const addSelector = () => {
    setSelectors((prev) => [
      ...prev,
      {
        id: buildId(),
        name: `Field ${prev.length + 1}`,
        selector: "",
        attribute: "text",
        multiple: false,
        trim: true
      }
    ]);
  };

  const removeSelector = (id: string) => {
    setSelectors((prev) => prev.filter((selector) => selector.id !== id));
  };

  const loadExample = (index: number) => {
    const example = EXAMPLES[index];
    setUrl(example.url);
    setSelectors(example.selectors);
    setResults(null);
    setError(null);
  };

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6">
      <header className="rounded-3xl border border-slate-200 bg-white/70 p-6 shadow-sm backdrop-blur">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Agentic Web Scraper</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Configure selectors, launch targeted scrapes, and inspect the structured output.
              Requests run server-side with a desktop browser signature.
            </p>
          </div>
          <div className="flex gap-2">
            {EXAMPLES.map((example, index) => (
              <button
                key={example.label}
                onClick={() => loadExample(index)}
                className="rounded-full border border-primary/20 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition hover:border-primary/30 hover:bg-primary/20"
              >
                {example.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-sm backdrop-blur lg:col-span-3">
          <div>
            <label htmlFor="target-url" className="text-sm font-medium text-slate-700">
              Target URL
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="target-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm shadow-inner focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                type="url"
                autoComplete="off"
              />
              <button
                type="button"
                disabled={!canSubmit || isPending}
                onClick={handleSubmit}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-md transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isPending ? "Scraping…" : "Run"}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Extraction fields
              </h2>
              <button
                type="button"
                onClick={addSelector}
                className="text-sm font-medium text-primary hover:text-primary-dark"
              >
                + Add selector
              </button>
            </div>

            <div className="space-y-3">
              {selectors.map((selector) => (
                <div
                  key={selector.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-inner"
                >
                  <div className="flex flex-col gap-3 md:flex-row md:items-center">
                    <div className="flex-1">
                      <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Label
                      </label>
                      <input
                        value={selector.name}
                        onChange={(event) =>
                          handleSelectorChange(selector.id, "name", event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                        placeholder="Article headline"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        CSS selector
                      </label>
                      <input
                        value={selector.selector}
                        onChange={(event) =>
                          handleSelectorChange(selector.id, "selector", event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                        placeholder=".post h2 a"
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center">
                    <div className="flex-1">
                      <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Attribute
                      </label>
                      <select
                        value={selector.attribute ?? "text"}
                        onChange={(event) =>
                          handleSelectorChange(selector.id, "attribute", event.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40"
                      >
                        {ATTRIBUTES.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                      <input
                        type="checkbox"
                        checked={Boolean(selector.multiple)}
                        onChange={(event) =>
                          handleSelectorChange(selector.id, "multiple", event.target.checked)
                        }
                      />
                      Collect all matches
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                      <input
                        type="checkbox"
                        checked={selector.trim ?? true}
                        onChange={(event) =>
                          handleSelectorChange(selector.id, "trim", event.target.checked)
                        }
                      />
                      Trim whitespace
                    </label>
                    <button
                      type="button"
                      onClick={() => removeSelector(selector.id)}
                      className="text-xs font-semibold uppercase tracking-wide text-red-500 hover:text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-2">
          <div className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-sm backdrop-blur">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Result
            </h2>
            {isPending && (
              <p className="mt-3 text-sm text-slate-500">Scraping target…</p>
            )}
            {error && (
              <p className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-600">
                {error}
              </p>
            )}
            {results && (
              <div className="mt-4 space-y-4 text-sm">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="font-medium text-slate-700">{results.meta.title ?? "Untitled"}</p>
                  <p className="mt-1 text-xs text-slate-500">{results.meta.url}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Matched {results.meta.matchedSelectors} of {results.results.length} selectors ·
                    {" "}
                    {new Date(results.meta.fetchedAt).toLocaleString()}
                  </p>
                </div>
                <div className="space-y-3">
                  {results.results.map((item) => (
                    <div key={item.selector.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-slate-700">{item.selector.name}</p>
                        <span className="text-xs text-slate-400">
                          {item.matchedNodes} match{item.matchedNodes === 1 ? "" : "es"}
                        </span>
                      </div>
                      <pre className="mt-3 max-h-48 overflow-auto rounded-xl bg-slate-900/95 p-3 text-xs text-slate-100">
                        {JSON.stringify(item.value, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {!error && !results && !isPending && (
              <p className="mt-3 text-sm text-slate-500">
                Configure selectors and run the agent to inspect structured output.
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-sm backdrop-blur">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Recent runs
            </h2>
            <div className="mt-3 space-y-3 text-sm">
              {history.length === 0 && <p className="text-slate-500">No runs yet.</p>}
              {history.map((entry) => (
                <div key={entry.id} className="rounded-2xl border border-slate-200 bg-white p-3">
                  <p className="font-medium text-slate-700">{entry.url}</p>
                  <p className="text-xs text-slate-400">
                    {new Date(entry.executedAt).toLocaleString()}
                  </p>
                  {entry.error && (
                    <p className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-600">
                      {entry.error}
                    </p>
                  )}
                  {entry.response && (
                    <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-600">
                      Matched {entry.response.meta.matchedSelectors} selectors
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
