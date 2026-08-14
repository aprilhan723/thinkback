import type { RiskArea } from "./domain.js";
import { deepFreeze } from "./runtime.js";

export const PRACTICE_CONTENT_VERSION = "fictional-company-practice-v1";

export const PRACTICE_QUESTION_IDS = [
  "understanding",
  "customer",
  "expectation",
  "countercase",
  "evidence",
  "review",
] as const;

export type PracticeQuestionId = (typeof PRACTICE_QUESTION_IDS)[number];

export interface PracticeSourceCard {
  readonly id: string;
  readonly title: string;
  readonly facts: readonly string[];
}

export interface PracticeQuestion {
  readonly id: PracticeQuestionId;
  readonly sectionLabel: string;
  readonly prompt: string;
  readonly helper: string;
  readonly interpretation: string;
  readonly radarArea: RiskArea;
}

export interface FictionalPracticeCase {
  readonly id: string;
  readonly contentVersion: typeof PRACTICE_CONTENT_VERSION;
  readonly title: string;
  readonly description: string;
  readonly sources: readonly PracticeSourceCard[];
  readonly questions: readonly PracticeQuestion[];
}

const sharedQuestions = (interpretations: Readonly<Record<PracticeQuestionId, string>>): PracticeQuestion[] => [
  {
    id: "understanding",
    sectionLabel: "Understanding",
    prompt: "How does this company make money?",
    helper: "Explain it in your own words. Avoid copying the case description.",
    interpretation: interpretations.understanding,
    radarArea: "understanding",
  },
  {
    id: "customer",
    sectionLabel: "Customer",
    prompt: "Who pays, and what are they paying for?",
    helper: "Use only what the case tells you. It is fine to name what remains unclear.",
    interpretation: interpretations.customer,
    radarArea: "understanding",
  },
  {
    id: "expectation",
    sectionLabel: "Expectation",
    prompt: "What would need to happen for the business to improve?",
    helper: "Describe a change you would want to observe, not a prediction.",
    interpretation: interpretations.expectation,
    radarArea: "expectations",
  },
  {
    id: "countercase",
    sectionLabel: "Countercase",
    prompt: "What is the strongest reason the business may not improve?",
    helper: "Choose the concern that most challenges your current explanation.",
    interpretation: interpretations.countercase,
    radarArea: "countercase",
  },
  {
    id: "evidence",
    sectionLabel: "Evidence",
    prompt: "Which fact or source matters most to your current view?",
    helper: "Name the fact and explain why it changes how you understand the case.",
    interpretation: interpretations.evidence,
    radarArea: "evidence",
  },
  {
    id: "review",
    sectionLabel: "Review",
    prompt: "What would you check next?",
    helper: "Choose one question or source that would reduce an important unknown.",
    interpretation: interpretations.review,
    radarArea: "evidence",
  },
];

const cases: FictionalPracticeCase[] = [
  {
    id: "mellow-cup-v1",
    contentVersion: PRACTICE_CONTENT_VERSION,
    title: "Mellow Cup",
    description: "A coffee membership business operating near university campuses.",
    sources: [
      {
        id: "company-update",
        title: "Company Update",
        facts: [
          "Mellow Cup operates 38 coffee shops near universities.",
          "Memberships grew 42% compared with the previous year.",
          "Five university areas produce 35% of company revenue—the money the company receives.",
        ],
      },
      {
        id: "unit-economics-note",
        title: "Unit Economics Note",
        facts: [
          "A $29 monthly membership includes one standard drink each day.",
          "Average visits per member fell 8% compared with the previous year.",
          "A delivery pilot increased order volume 24%, while gross margin—the share of sales left after direct product costs—fell 6 percentage points.",
        ],
      },
      {
        id: "customer-survey-summary",
        title: "Customer Survey Summary",
        facts: [
          "The case summary does not provide retention, customer-type, or satisfaction results.",
          "Those missing details remain open questions rather than facts to assume.",
        ],
      },
    ],
    questions: sharedQuestions({
      understanding: "One possible reading is that monthly memberships provide recurring revenue, while shops and the delivery pilot may add other sales. The case does not give enough detail to assume how much each channel contributes.",
      customer: "People near the university locations appear to pay for convenient drinks, including members paying $29 each month. The case does not say that every customer is a student or explain who uses delivery.",
      expectation: "Improvement could require membership growth to remain useful after considering visits, delivery to grow without continuing to weaken margin, and revenue to become less dependent on a few university areas.",
      countercase: "The strongest challenge may be that headline growth is hiding weaker use or economics: visits per member fell, delivery margin declined, and a small group of areas supplies a large share of revenue.",
      evidence: "The delivery margin change may matter more than order growth because it shows whether extra activity is becoming more or less economical. A different response could reasonably prioritize member visits or location concentration.",
      review: "A useful next check could be member retention and profit by membership, shop, and delivery channel. That would help separate customer growth from durable economics.",
    }),
  },
  {
    id: "luma-grid-v1",
    contentVersion: PRACTICE_CONTENT_VERSION,
    title: "LumaGrid",
    description: "An energy-optimization software company serving manufacturers.",
    sources: [
      {
        id: "annual-customer-update",
        title: "Annual Customer Update",
        facts: [
          "LumaGrid sells annual software contracts to manufacturing companies.",
          "The average contract is $84,000 per year.",
          "The renewal rate is 91%, meaning 91% of expiring contracts were renewed.",
        ],
      },
      {
        id: "sales-pipeline-brief",
        title: "Sales Pipeline Brief",
        facts: [
          "Twelve customers produce 78% of revenue—the money the company receives.",
          "The sales cycle, from first discussion to a signed contract, averages 11 months.",
          "Pilot customers report average electricity savings of 9%, but individual pilot results differ widely.",
        ],
      },
      {
        id: "competitive-market-note",
        title: "Competitive Market Note",
        facts: [
          "A large industrial software vendor now bundles a similar dashboard at no extra charge.",
          "The case does not say whether that dashboard delivers similar savings or service.",
        ],
      },
    ],
    questions: sharedQuestions({
      understanding: "LumaGrid receives annual contract payments from manufacturers for energy-optimization software. The case gives the average contract value, but it does not provide costs or profit.",
      customer: "Manufacturing companies pay for software intended to help optimize electricity use. The case does not identify the individual buyer inside each company or what support is included.",
      expectation: "Improvement could require renewals to remain durable, pilots to produce repeatable savings, new customers to reduce concentration, and the long sales process to lead to enough contracts.",
      countercase: "Customer concentration creates a strong challenge because losing even a few large customers could matter greatly. A free bundled alternative and uneven pilot results may make those relationships harder to protect.",
      evidence: "The 78% revenue concentration may matter most because it makes the business dependent on twelve customers. Others could reasonably prioritize renewals, pilot variation, or the bundled competitor.",
      review: "A useful next check could compare renewal and expansion behavior by customer, then examine why pilot savings vary. It would also help to learn how customers compare LumaGrid with the bundled alternative.",
    }),
  },
  {
    id: "orbit-wear-v1",
    contentVersion: PRACTICE_CONTENT_VERSION,
    title: "OrbitWear",
    description: "A consumer fitness-device company with hardware and subscription revenue.",
    sources: [
      {
        id: "product-economics-brief",
        title: "Product Economics Brief",
        facts: [
          "OrbitWear sells a fitness band for $179 and a subscription for $9 per month.",
          "Hardware gross margin—the share of sales left after direct costs—is 18%, while subscription gross margin is 76%.",
          "One retailer supplies 31% of device sales.",
        ],
      },
      {
        id: "subscription-retention-note",
        title: "Subscription Retention Note",
        facts: [
          "Forty-four percent of subscribers are still paying after 12 months.",
          "A planned software update has been delayed four months.",
          "The case does not provide retention results for different customer groups.",
        ],
      },
      {
        id: "customer-feedback-summary",
        title: "Customer Feedback Summary",
        facts: [
          "Customer reviews praise battery life.",
          "Reviews say the privacy settings are unclear.",
          "The summary does not measure how often either theme appears.",
        ],
      },
    ],
    questions: sharedQuestions({
      understanding: "OrbitWear receives one-time hardware revenue from the band and recurring revenue from subscriptions. Subscription margin is higher, so continued subscriptions may affect the mix of the business.",
      customer: "Consumers pay for a fitness device and may continue paying for subscription features. The case does not explain which features require the subscription or why customers cancel.",
      expectation: "Improvement could require more device buyers to remain subscribers, the delayed software update to deliver useful improvements, privacy settings to become clearer, and sales to rely less on one retailer.",
      countercase: "The strongest challenge may be that most subscribers do not remain after twelve months, while a delayed update and unclear privacy settings could make continued payment harder to justify.",
      evidence: "The 12-month subscription retention figure may matter most because subscriptions have much higher gross margin than hardware. Retailer concentration, software delay, and privacy feedback remain meaningful alternatives.",
      review: "A useful next check could examine why subscribers leave, which features drive renewal, and whether the delayed update addresses those reasons. Retailer terms and privacy-setting improvements are also open questions.",
    }),
  },
];

export const PRACTICE_CASES = deepFreeze(cases) as readonly FictionalPracticeCase[];

export function practiceCaseById(id: string): FictionalPracticeCase | null {
  return PRACTICE_CASES.find((practiceCase) => practiceCase.id === id) ?? null;
}
