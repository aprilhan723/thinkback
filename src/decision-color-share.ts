import { DECISION_COLORS, type DecisionColor } from "./domain.js";
import type { DecisionColorScore } from "./decision-color.js";

export interface DecisionColorShareContent {
  readonly productName: string;
  readonly eyebrow: string;
  readonly colorNames: Readonly<Record<DecisionColor, string>>;
  readonly tagline: string;
  readonly altText: string;
  readonly qualifier: string;
  readonly nativeTitle: string;
  readonly nativeText: string;
  readonly publicReference: string | null;
}

export interface DecisionColorShareDistributionItem {
  readonly color: DecisionColor;
  readonly name: string;
  readonly count: number;
  readonly total: number;
  readonly percentage: number;
}

export interface DecisionColorShareCard {
  readonly productName: string;
  readonly eyebrow: string;
  readonly primaryColor: DecisionColor | null;
  readonly primaryName: string | null;
  readonly secondaryColor: DecisionColor | null;
  readonly secondaryName: string | null;
  readonly tagline: string;
  readonly distribution: readonly DecisionColorShareDistributionItem[];
  readonly qualifier: string;
  readonly publicReference: string | null;
  readonly altText: string;
  readonly nativeTitle: string;
  readonly nativeText: string;
}

export interface DecisionColorShareNavigator {
  readonly share?: (data: DecisionColorNativeShareData) => Promise<void>;
  readonly canShare?: (data: DecisionColorNativeShareData) => boolean;
}

export interface DecisionColorNativeShareData {
  readonly title: string;
  readonly text: string;
  readonly url?: string;
  readonly files?: readonly unknown[];
}

export type DecisionColorNativeShareResult = "shared_file" | "shared_text" | "unsupported" | "cancelled";

const SHARE_COLORS: Readonly<Record<DecisionColor, string>> = Object.freeze({
  coral: "#a54539",
  indigo: "#46538c",
  amber: "#7b5a19",
  sage: "#3f6755",
});

function requireText(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw new Error(`DECISION_COLOR_SHARE_${label}_REQUIRED`);
  return trimmed;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function roundedPercentage(value: number): number {
  return Math.round(value * 1_000) / 10;
}

interface FittedSvgText {
  readonly text: string;
  readonly fontSize: number;
}

function estimatedGlyphUnits(value: string): number {
  return [...value].reduce((total, character) => {
    if (/\s/u.test(character)) return total + 0.34;
    if (/[MW@#%&]/u.test(character)) return total + 0.9;
    if (/[ilI1|.,'`]/u.test(character)) return total + 0.28;
    if ((character.codePointAt(0) ?? 0) > 0xff) return total + 1;
    return total + 0.58;
  }, 0);
}

function fitSvgText(value: string, preferredSize: number, minimumSize: number, maxWidth: number): FittedSvgText {
  const trimmed = value.trim();
  const characters = [...trimmed];
  const maximumUnits = maxWidth / minimumSize;
  const ellipsis = "…";
  const ellipsisUnits = estimatedGlyphUnits(ellipsis);
  let units = 0;
  let visibleLength = 0;
  for (const character of characters) {
    const nextUnits = units + estimatedGlyphUnits(character);
    if (nextUnits + ellipsisUnits > maximumUnits) break;
    units = nextUnits;
    visibleLength += 1;
  }
  const wasTruncated = visibleLength < characters.length;
  const visible = wasTruncated
    ? `${characters.slice(0, visibleLength).join("").trimEnd()}${ellipsis}`
    : trimmed;
  const visibleUnits = Math.max(estimatedGlyphUnits(visible), 1);
  const fontSize = Math.max(minimumSize, Math.min(preferredSize, maxWidth / visibleUnits));
  return { text: escapeXml(visible), fontSize: Math.round(fontSize * 10) / 10 };
}

export function safeDecisionColorLandingReference(publicLandingUrl: string | null): string | null {
  if (publicLandingUrl === null || publicLandingUrl.trim() === "") return null;
  try {
    const url = new URL(publicLandingUrl);
    if (url.protocol !== "https:" || url.username !== "" || url.password !== "" || url.search !== "") return null;
    return url.href;
  } catch {
    return null;
  }
}

export function createDecisionColorShareCard(score: DecisionColorScore, content: DecisionColorShareContent): DecisionColorShareCard {
  if (!score.isComplete || score.primaryColor === null) throw new Error("DECISION_COLOR_SHARE_RESULT_INCOMPLETE");
  const productName = requireText(content.productName, "PRODUCT_NAME");
  const eyebrow = requireText(content.eyebrow, "EYEBROW");
  const tagline = requireText(content.tagline, "TAGLINE");
  const altText = requireText(content.altText, "ALT_TEXT");
  const qualifier = requireText(content.qualifier, "QUALIFIER");
  const nativeTitle = requireText(content.nativeTitle, "NATIVE_TITLE");
  const nativeText = requireText(content.nativeText, "NATIVE_TEXT");
  const publicReference = safeDecisionColorLandingReference(content.publicReference);
  const hasMultipleLeaders = score.leadingColors.length > 2;
  const primaryColor = hasMultipleLeaders ? null : score.primaryColor;
  const rankedSecondary = score.secondaryColor;
  const secondaryColor = !hasMultipleLeaders && rankedSecondary && score.rawColorCounts[rankedSecondary] > 0 ? rankedSecondary : null;
  const distribution = DECISION_COLORS.map((color) => ({
    color,
    name: requireText(content.colorNames[color], `COLOR_${color.toUpperCase()}`),
    count: score.rawColorCounts[color],
    total: score.answeredCount,
    percentage: roundedPercentage(score.normalizedColorScores[color]),
  }));
  return {
    productName,
    eyebrow,
    primaryColor,
    primaryName: primaryColor ? content.colorNames[primaryColor] : null,
    secondaryColor,
    secondaryName: secondaryColor ? content.colorNames[secondaryColor] : null,
    tagline,
    distribution,
    qualifier,
    publicReference,
    altText,
    nativeTitle,
    nativeText,
  };
}

export function renderDecisionColorShareCardSvg(card: DecisionColorShareCard): string {
  const names = card.primaryName
    ? card.secondaryName ? `${card.primaryName} + ${card.secondaryName}` : card.primaryName
    : card.tagline;
  const brand = fitSvgText(card.productName, 24, 16, 1016);
  const eyebrow = fitSvgText(card.eyebrow, 18, 14, 1016);
  const headline = fitSvgText(names, 48, 28, 1016);
  const tagline = card.primaryName ? fitSvgText(card.tagline, 25, 17, 1016) : null;
  const qualifier = fitSvgText(card.qualifier, 19, 14, 1016);
  const rows = card.distribution.map((item, index) => {
    const y = 278 + index * 58;
    const width = Math.max(0, Math.min(620, Math.round(item.percentage * 6.2)));
    return `<g>
      <text x="92" y="${y}" class="label">${escapeXml(item.name)}</text>
      <text x="1108" y="${y}" text-anchor="end" class="value">${item.count}/${item.total} · ${item.percentage}%</text>
      <rect x="92" y="${y + 14}" width="1016" height="22" rx="11" fill="#e8e2d8"/>
      <rect x="92" y="${y + 14}" width="${width * 1.6387}" height="22" rx="11" fill="${SHARE_COLORS[item.color]}"/>
      <rect x="92" y="${y + 14}" width="${width * 1.6387}" height="22" rx="11" fill="url(#pattern-${item.color})"/>
    </g>`;
  }).join("\n");
  const referenceText = card.publicReference ? fitSvgText(card.publicReference, 16, 12, 1016) : null;
  const reference = referenceText
    ? `<text x="1108" y="584" text-anchor="end" class="reference" style="font-size:${referenceText.fontSize}px">${referenceText.text}</text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title description">
  <title id="title">${escapeXml(card.altText)}</title>
  <desc id="description">${escapeXml(card.qualifier)}</desc>
  <defs>
    <pattern id="pattern-coral" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M-3 3L3-3M0 12L12 0M9 15L15 9" stroke="#fff" stroke-opacity=".36" stroke-width="3"/></pattern>
    <pattern id="pattern-indigo" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 0L14 14M14 0L0 14" stroke="#fff" stroke-opacity=".28" stroke-width="2"/></pattern>
    <pattern id="pattern-amber" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M3 0V12M9 0V12" stroke="#fff" stroke-opacity=".3" stroke-width="2"/></pattern>
    <pattern id="pattern-sage" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2" fill="#fff" fill-opacity=".38"/><circle cx="11" cy="11" r="2" fill="#fff" fill-opacity=".38"/></pattern>
    <style>
      .brand{font:700 24px ui-sans-serif,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;fill:#3f6755}.eyebrow{font:700 18px ui-sans-serif,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;fill:#6d6b63}.headline{font:600 48px Georgia,serif;fill:#25241f}.tagline{font:400 25px ui-sans-serif,system-ui,sans-serif;fill:#56564f}.label,.value{font:700 20px ui-sans-serif,system-ui,sans-serif;fill:#25241f}.qualifier{font:700 19px ui-sans-serif,system-ui,sans-serif;fill:#25241f}.reference{font:500 16px ui-sans-serif,system-ui,sans-serif;fill:#56564f}
    </style>
  </defs>
  <rect width="1200" height="630" rx="34" fill="#f7f3ec"/>
  <rect x="34" y="34" width="1132" height="562" rx="25" fill="#fffdf9" stroke="#d7d0c5" stroke-width="2"/>
  <text x="92" y="90" class="brand" style="font-size:${brand.fontSize}px">${brand.text}</text>
  <text x="92" y="132" class="eyebrow" style="font-size:${eyebrow.fontSize}px">${eyebrow.text}</text>
  <text x="92" y="192" class="headline" style="font-size:${headline.fontSize}px">${headline.text}</text>
  ${tagline ? `<text x="92" y="232" class="tagline" style="font-size:${tagline.fontSize}px">${tagline.text}</text>` : ""}
  ${rows}
  <text x="92" y="552" class="qualifier" style="font-size:${qualifier.fontSize}px">${qualifier.text}</text>
  ${reference}
</svg>`;
}

export async function shareDecisionColorCardNatively(
  navigatorApi: DecisionColorShareNavigator,
  card: DecisionColorShareCard,
  file: unknown | null,
): Promise<DecisionColorNativeShareResult> {
  if (typeof navigatorApi.share !== "function") return "unsupported";
  const baseData: DecisionColorNativeShareData = card.publicReference
    ? { title: card.nativeTitle, text: card.nativeText, url: card.publicReference }
    : { title: card.nativeTitle, text: card.nativeText };
  let data = baseData;
  let result: DecisionColorNativeShareResult = "shared_text";
  if (file !== null && typeof navigatorApi.canShare === "function") {
    const fileData = { ...baseData, files: [file] };
    try {
      if (navigatorApi.canShare(fileData)) {
        data = fileData;
        result = "shared_file";
      }
    } catch {
      // Some browsers throw for file types they cannot share. Text remains a safe fallback.
    }
  }
  try {
    await navigatorApi.share(data);
    return result;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    if (typeof error === "object" && error !== null && "name" in error && error.name === "AbortError") return "cancelled";
    throw error;
  }
}
