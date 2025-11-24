import { NextRequest, NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { scrapeRequestSchema, type ScrapePayload } from "@/lib/schema";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const request = scrapeRequestSchema.parse(payload);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(request.url, {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9"
      },
      redirect: request.followRedirects ? "follow" : "manual",
      cache: "no-store",
      signal: controller.signal
    }).finally(() => clearTimeout(timeout));

    if (!response.ok) {
      return NextResponse.json({
        success: false,
        error: `Upstream response (${response.status} ${response.statusText})`
      }, { status: response.status });
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    const results: ScrapePayload[] = request.selectors.map((selectorConfig) => {
      const nodes = $(selectorConfig.selector);

      if (!nodes.length) {
        return {
          selector: selectorConfig,
          value: null,
          matchedNodes: 0
        } satisfies ScrapePayload;
      }

      const computeValue = (node: cheerio.AnyNode): string | null => {
        const wrapped = $(node);
        const attribute = selectorConfig.attribute ?? "text";

        if (attribute === "text") {
          const text = wrapped.text();
          return selectorConfig.trim ?? true ? text.trim() : text;
        }

        if (attribute === "html") {
          const htmlContent = wrapped.html() ?? "";
          return selectorConfig.trim ?? true ? htmlContent.trim() : htmlContent;
        }

        if (attribute === "data-*") {
          const dataEntries = Object.entries(wrapped.data() as Record<string, unknown>);
          if (dataEntries.length === 0) {
            return null;
          }
          const serialised = Object.fromEntries(
            dataEntries.map(([key, value]) => [key, String(value)])
          );
          const json = JSON.stringify(serialised);
          return selectorConfig.trim ?? true ? json.trim() : json;
        }

        if (!("attribs" in node)) {
          return null;
        }

        const attrValue = wrapped.attr(attribute) ?? null;
        if (attrValue === null) {
          return null;
        }
        return selectorConfig.trim ?? true ? attrValue.trim() : attrValue;
      };

      if (selectorConfig.multiple) {
        const values: string[] = [];
        nodes.each((_, element) => {
          const value = computeValue(element);
          if (typeof value === "string") {
            values.push(value);
          }
        });
        return {
          selector: selectorConfig,
          value: values,
          matchedNodes: nodes.length
        } satisfies ScrapePayload;
      }

      const value = computeValue(nodes.first()[0]);
      return {
        selector: selectorConfig,
        value,
        matchedNodes: nodes.length
      } satisfies ScrapePayload;
    });

    return NextResponse.json({
      success: true,
      data: {
        meta: {
          title: $("title").text().trim() || null,
          url: request.url,
          fetchedAt: new Date().toISOString(),
          matchedSelectors: results.filter((item) => item.matchedNodes > 0).length
        },
        results
      }
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return NextResponse.json({
        success: false,
        error: "Timed out fetching target URL"
      }, { status: 504 });
    }

    if (error instanceof Error) {
      return NextResponse.json({
        success: false,
        error: error.message
      }, { status: 400 });
    }

    return NextResponse.json({
      success: false,
      error: "Unknown error"
    }, { status: 500 });
  }
}
