export const DECISION_STATES = Object.freeze(["undecided", "wait", "pass", "act"]);
export const REVIEW_OUTCOMES = Object.freeze(["supported", "challenged", "unresolved", "different"]);

export function receiptKey(receipt, index) {
  return typeof receipt?.id === "string" && receipt.id ? receipt.id : `legacy-${index}`;
}

export function updateReceiptByKey(receipts, targetKey, updates) {
  let validIndex = -1;
  return receipts.map((receipt) => {
    if (typeof receipt !== "object" || receipt === null || Array.isArray(receipt)) return receipt;
    validIndex += 1;
    return receiptKey(receipt, validIndex) === targetKey ? { ...receipt, ...updates } : receipt;
  });
}

export function isReceiptDue(receipt, todayKey) {
  return typeof receipt?.reviewDate === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(receipt.reviewDate)
    && receipt.reviewDate <= todayKey
    && !receipt.reflection;
}

export function firstDueReceiptKey(receipts, todayKey) {
  const index = receipts.findIndex((receipt) => isReceiptDue(receipt, todayKey));
  return index === -1 ? null : receiptKey(receipts[index], index);
}

export function dueDecisionSnapshots(snapshots, reviews, todayKey) {
  return snapshots.filter((snapshot) => {
    const reviewDate = snapshot?.immutablePayload?.reviewDateOptional;
    const review = reviews
      .filter((item) => item?.snapshotId === snapshot?.id)
      .sort((left, right) => String(right.updatedAt ?? "").localeCompare(String(left.updatedAt ?? "")))[0];
    return typeof reviewDate === "string" && reviewDate <= todayKey && !review?.completedAtOptional;
  });
}

export function decisionQuestionDestination(zone, draft) {
  if (zone === "unknown_business_model" && draft?.companyIdOptional) return Object.freeze({ route: "companies", recordId: draft.companyIdOptional });
  if (zone === "unknown_business_model" && draft?.practiceCaseIdOptional) return Object.freeze({ route: "practice", recordId: draft.practiceCaseIdOptional });
  const focusByZone = {
    evidence_fog: "decisionEvidenceTitle",
    borrowed_conviction: "decisionEvidenceTitle",
    fomo_heat: "decisionWhyNow",
    recovery_chase: "decisionWhyNow",
    horizon_clash: "decisionMoneyFitOptions",
    missing_countercase: "decisionBiggestConcern",
    overconfidence_gap: "decisionConfidenceOptions",
    information_pileup: "decisionMustHappen",
    thesis_drift: "decisionCoreBelief",
  };
  return Object.freeze({ focusId: focusByZone[zone] ?? "decisionDraftTitle" });
}

export function reviewOutcomeFor(receipt) {
  if (REVIEW_OUTCOMES.includes(receipt?.reviewOutcome)) return receipt.reviewOutcome;
  if (REVIEW_OUTCOMES.includes(receipt?.outcome)) return receipt.outcome;
  return "";
}

export function reviewOutcomeUpdate(code) {
  if (!REVIEW_OUTCOMES.includes(code)) throw new Error(`UNKNOWN_REVIEW_OUTCOME:${code}`);
  return Object.freeze({ reviewOutcome: code });
}

export function createReviewDraftStore() {
  const drafts = new Map();
  return Object.freeze({
    read(key, storedValue = "") { return drafts.has(key) ? drafts.get(key) : storedValue; },
    write(key, value) { drafts.set(key, value); },
    clear(key) { drafts.delete(key); },
  });
}

export function fieldIndexesBelowLength(values, minimumLength) {
  const indexes = [];
  values.forEach((value, index) => {
    if (String(value).trim().length < minimumLength) indexes.push(index);
  });
  return indexes;
}

export function isFormControlMeaningful(control) {
  if (control.type === "radio" || control.type === "checkbox") return control.checked !== control.defaultChecked;
  if (control.type === "range") return String(control.value) !== String(control.defaultValue);
  return String(control.value ?? "").trim() !== "";
}

export function nextTabIndex(currentIndex, key, count) {
  if (!Number.isInteger(currentIndex) || !Number.isInteger(count) || count < 1) return currentIndex;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === "ArrowRight") return (currentIndex + 1) % count;
  if (key === "ArrowLeft") return (currentIndex - 1 + count) % count;
  return currentIndex;
}
