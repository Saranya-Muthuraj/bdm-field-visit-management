/**
 * Proposed outlet-type field visit checklists (max 5 questions per actual CSV outlet type).
 *
 * IMPORTANT: These checklists are proposed business workflow assumptions for an
 * Apple iPhone distributor's BDM counter visit, NOT official company SOPs.
 * Only the 4 actual `Type` values present in `outlets.csv` are defined.
 */

export const CHECKLIST_DISCLAIMER =
  "Proposed workflow assumption (not an official company checklist).";

export const ACTUAL_OUTLET_TYPES = Object.freeze([
  "General Trade",
  "Mobile Specialist",
  "Premium Reseller",
  "Multi-Yard",
]);

const CHECKLIST_DEFINITIONS = {
  "General Trade": [
    {
      key: "gt_stock_availability",
      topic: "Stock availability",
      question:
        "Are core iPhone models in stock at the counter today, or are fast-moving SKUs out of stock?",
      options: [
        "Full core range in stock",
        "Partial stock (key SKUs low)",
        "Out of stock",
        "Not checked",
      ],
    },
    {
      key: "gt_product_display",
      topic: "Product display",
      question:
        "Are Apple units and counter POSM/branding clearly visible to walk-in shoppers?",
      options: [
        "Visible and well placed",
        "Needs better counter placement",
        "No Apple display visible",
        "Not checked",
      ],
    },
    {
      key: "gt_sales_enquiries",
      topic: "Sales performance & customer enquiries",
      question:
        "How did this month's iPhone sales compare to last month, and what customer enquiries are coming in?",
      options: [
        "Growing demand",
        "Steady vs last month",
        "Slowing / low enquiries",
        "Owner unavailable",
      ],
    },
    {
      key: "gt_business_challenges",
      topic: "Business challenges",
      question:
        "What is holding back repeat orders (margin, credit/COD terms, local competition, or stock movement)?",
      options: [
        "No major blocker",
        "Margin / scheme expectation",
        "Credit / payment constraint",
        "Competition / slow sell-out",
      ],
    },
    {
      key: "gt_next_order",
      topic: "Next order requirements",
      question:
        "What iPhone models and unit quantities does the outlet require for its next order?",
      options: [
        "Order confirmed today",
        "Will order next week",
        "No order requirement yet",
        "Needs follow-up call",
      ],
    },
  ],
  "Mobile Specialist": [
    {
      key: "ms_stock_availability",
      topic: "Stock availability",
      question:
        "Which iPhone model and storage variants are adequately stocked vs. running short?",
      options: [
        "Healthy model & storage mix",
        "Short on high-demand variants",
        "Stock critically low",
        "Not checked",
      ],
    },
    {
      key: "ms_product_display",
      topic: "Product display",
      question:
        "Are live demo units, security fixtures, and Apple display norms properly maintained?",
      options: [
        "Display meets norms",
        "Minor display fix needed",
        "Display not as per norms",
        "Not checked",
      ],
    },
    {
      key: "ms_sales_enquiries",
      topic: "Sales performance & customer enquiries",
      question:
        "Which iPhone price tiers are converting best, and what customer enquiries are being lost?",
      options: [
        "Strong conversion across tiers",
        "Entry/mid tiers moving; Pro slow",
        "High enquiries, low conversion",
        "Sales slowing vs last month",
      ],
    },
    {
      key: "ms_business_challenges",
      topic: "Business challenges",
      question:
        "Are there open product complaints, scheme clarifications, or margin objections affecting sell-through?",
      options: [
        "No open issues",
        "Asked for better margin / scheme",
        "Open service or stock complaint",
        "Credit / cash-flow challenge",
      ],
    },
    {
      key: "ms_next_order",
      topic: "Next order requirements",
      question:
        "What replenishment mix and delivery timeline should be planned for the next order?",
      options: [
        "Replenishment order booked",
        "Pending owner sign-off",
        "Will order next week",
        "No immediate requirement",
      ],
    },
  ],
  "Premium Reseller": [
    {
      key: "pr_stock_availability",
      topic: "Stock availability",
      question:
        "Is flagship and Pro-tier iPhone inventory sufficient to avoid walk-out losses?",
      options: [
        "Full flagship availability",
        "Gaps in Pro / color variants",
        "Significant stock shortage",
        "Not checked",
      ],
    },
    {
      key: "pr_product_display",
      topic: "Product display",
      question:
        "Does the dedicated Apple experience zone and merchandising comply with brand display standards?",
      options: [
        "Fully compliant",
        "Display not as per norms",
        "Demo / fixture repair needed",
        "Not checked",
      ],
    },
    {
      key: "pr_sales_enquiries",
      topic: "Sales performance & customer enquiries",
      question:
        "How is store sell-through performing vs. last month, and what premium customer enquiries need support?",
      options: [
        "Outperforming last month",
        "Flat vs last month",
        "Soft footfall / enquiries",
        "Needs promo / EMI push",
      ],
    },
    {
      key: "pr_business_challenges",
      topic: "Business challenges",
      question:
        "Are store timing, staff readiness, allocation, or commercial terms creating friction?",
      options: [
        "No friction reported",
        "Margin / commercial support asked",
        "Allocation / SKU delay",
        "Store operations / staffing issue",
      ],
    },
    {
      key: "pr_next_order",
      topic: "Next order requirements",
      question:
        "What unit volume and launch/promo support are required for the upcoming order cycle?",
      options: [
        "Next cycle order committed",
        "Forecast shared; awaiting confirmation",
        "Deferred until stock clears",
        "Follow-up meeting scheduled",
      ],
    },
  ],
  "Multi-Yard": [
    {
      key: "my_stock_availability",
      topic: "Stock availability",
      question:
        "How is current iPhone stock balanced across the outlet's counters or branches?",
      options: [
        "Balanced across counters",
        "Uneven — key counters short",
        "Low across all counters",
        "Not checked",
      ],
    },
    {
      key: "my_product_display",
      topic: "Product display",
      question:
        "Is Apple product display consistent and visible across all active counters?",
      options: [
        "Consistent across counters",
        "Only main counter compliant",
        "Display not as per norms",
        "Not checked",
      ],
    },
    {
      key: "my_sales_enquiries",
      topic: "Sales performance & customer enquiries",
      question:
        "Which counters are driving monthly sales vs. losing momentum, and what enquiries are trending?",
      options: [
        "All counters active",
        "Mixed performance by counter",
        "Overall slowdown vs last month",
        "Owner / manager unavailable",
      ],
    },
    {
      key: "my_business_challenges",
      topic: "Business challenges",
      question:
        "What operational, owner-availability, or collection-remark follow-up blockers need resolution?",
      options: [
        "No blocker",
        "Owner alignment needed",
        "Collection follow-up pending",
        "Margin / credit terms challenge",
      ],
    },
    {
      key: "my_next_order",
      topic: "Next order requirements",
      question:
        "What consolidated multi-counter order quantities and delivery schedule are needed next?",
      options: [
        "Consolidated order confirmed",
        "Partial counter order",
        "Will confirm next week",
        "Hold pending issue resolution",
      ],
    },
  ],
};

/**
 * Return the proposed <= 5-item checklist for one of the 4 actual CSV outlet types.
 * Returns a clear unsupported result when the outlet type is unknown or empty.
 */
export function getChecklistForOutletType(outletType) {
  const raw = (outletType ?? "").trim();
  const matchedType = ACTUAL_OUTLET_TYPES.find(
    (t) => t.toLowerCase() === raw.toLowerCase()
  );

  if (!matchedType) {
    return {
      supported: false,
      status: "unsupported_outlet_type",
      outletType: raw || null,
      isProposedAssumption: true,
      disclaimer: CHECKLIST_DISCLAIMER,
      message:
        "Unsupported or unknown outlet type. Manual review is required; no checklist was assigned.",
      questions: [],
    };
  }

  return {
    supported: true,
    status: "supported",
    outletType: matchedType,
    isProposedAssumption: true,
    disclaimer: CHECKLIST_DISCLAIMER,
    questions: CHECKLIST_DEFINITIONS[matchedType].map((q) => ({
      ...q,
      options: [...q.options],
      allowsNote: true,
    })),
  };
}
